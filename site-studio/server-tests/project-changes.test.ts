import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { OPERATION_ID_AHEAD_MS } from "../shared/accessTokens";
import { BUILDINGS_MAX, FLOORS_MAX, itemNameField, itemNameKey } from "../shared/projectItems";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { ACCESS_TOKEN_OPERATIONS_TABLE } from "../server/objects/tokenOperations";
import { CHANGE_LOG_TABLE } from "../server/project-room/changeLog";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import {
  addBuilding,
  addFloor,
  agentChange,
  bodyOf,
  change,
  CHANGE,
  logOf,
  opened,
  read,
  refusal,
  rename,
  roomClock,
  roomOf,
  saved,
  SECOND,
  shown,
  store,
  uuid,
  worldOf,
  type World,
} from "./project-change-helpers";
import { gateAccountOn, insertMembership, operationIdAt, post, projectCreatedBy, type GateBrowser } from "./signin-helpers";
import { bearer, codeOf, DAY, logged, query, send, tokenOf, type Token } from "./token-helpers";

// Changing a project's buildings and floors (story 2.1; AD-5): the one route a page and an agent change them by, who may,
// and what the project's own store keeps or refuses. The change log and the lists' last activity are in
// project-change-log.test.ts.

let world: World;
beforeAll(async () => {
  world = await worldOf("shared");
}, 120_000);

describe("adding and renaming (E01-REQ-13, 14, 29)", { timeout: 120_000 }, () => {
  it("a building with its ground floor, a floor and two renames are kept for everyone, in order, across a restart; another project is unchanged", async () => {
    const { editor, viewer } = world;
    const [a, b] = [await opened(world, "Plant A"), await opened(world, "Plant B")];
    const other = await store(b.id);
    const by = { source: "member", ref: editor.accountId };
    const annexe = addBuilding("Annexe");
    expect(await saved(change(editor, a.id, [annexe]))).toEqual({
      buildings: [{ id: annexe.id, version: 1, name: { value: "Annexe", ...by } }],
      floors: [{ id: annexe.floor.id, version: 1, name: { value: "Ground floor", ...by }, buildingId: annexe.id }],
    });
    const level = addFloor(a.building.id, "  Level \u00a0 2 ");
    expect((await saved(change(editor, a.id, [level]))).floors).toEqual([{ id: level.id, version: 1, name: { value: "Level 2", ...by }, buildingId: a.building.id }]);
    expect((await saved(change(editor, a.id, [rename("building", a.building, "Main block")]))).buildings).toEqual([{ id: a.building.id, version: 2, name: { value: "Main block", ...by } }]);
    expect((await saved(change(editor, a.id, [rename("floor", a.floor, "Lobby")]))).floors).toEqual([{ id: a.floor.id, version: 2, name: { value: "Lobby", ...by }, buildingId: a.building.id }]);
    const expected = { buildings: [["Main block", 2], ["Annexe", 1]], floors: [["Lobby", 2], ["Ground floor", 1], ["Level 2", 1]] };
    expect(await shown(viewer, a.id)).toEqual(expected);
    await evictDurableObject(roomOf(a.id));
    expect(await shown(viewer, a.id)).toEqual(expected);
    expect(await store(b.id), "the other project").toBe(other);
  });

  it("a change may be a project's first request: its store is filled first, then changed", async () => {
    const { admin } = world;
    const id = await projectCreatedBy(admin, "Changed first");
    await saved(change(admin, id, [addBuilding("Annexe")]));
    expect(await shown(admin, id)).toEqual({ buildings: [["Building A", 1], ["Annexe", 1]], floors: [["Ground floor", 1], ["Ground floor", 1]] });
  });

  it("several changes in one operation: two floors exchange names, and a floor goes into the building added before it; one log entry", async () => {
    const { editor } = world;
    const p = await opened(world, "Exchange");
    const upper = addFloor(p.building.id, "Upper");
    await saved(change(editor, p.id, [upper]));
    const annexe = addBuilding("Annexe", "Upper");
    await saved(change(editor, p.id, [rename("floor", p.floor, "Upper"), rename("floor", { id: upper.id, version: 1 }, "Ground floor"), annexe, addFloor(annexe.id, "Roof")]));
    expect((await shown(editor, p.id)).floors).toEqual([["Upper", 2], ["Ground floor", 2], ["Upper", 1], ["Roof", 1]]);
    expect((await logOf(p.id)).map((entry) => entry.changes.length)).toEqual([1, 5]);
  });

  it("a building without its floor, no change, 101 changes, an unknown key, an identifier of another form or another action: refused by the route", async () => {
    const { editor } = world;
    const p = await opened(world, "Malformed");
    const before = await store(p.id);
    const { floor: _none, ...alone } = addBuilding("Alone");
    const cases: [string, unknown[], string][] = [
      ["no floor", [alone], "changes.0.floor"],
      ["none", [], "changes"],
      ["too many", Array.from({ length: 101 }, (_, n) => addFloor(p.building.id, `Level ${n}`)), "changes"],
      ["a source of its own", [{ ...addFloor(p.building.id, "Level 1"), source: "import" }], "changes.0"],
      ["an identifier of another form", [{ ...addFloor(p.building.id, "Level 1"), id: "level-1" }], "changes.0.id"],
      ["another action", [{ action: "delete", item: "floor", id: p.floor.id, version: 1 }], "changes.0.action"],
    ];
    for (const [what, changes, field] of cases) expect(await refusal(change(editor, p.id, changes)), what).toMatchObject({ code: "invalid_input", field });
    expect(await store(p.id)).toBe(before);
  });
});

describe("every kind of caller (INV-1, INV-4; E01-REQ-15, 20, 21, 34)", { timeout: 120_000 }, () => {
  it("only an Editor, an administrator and an Editor's read-and-draft token save; whoever is refused leaves the store, the log and the project's row as they were", async () => {
    const { installed, admin, editor, viewer, outsider } = world;
    const p = await opened(world, "Callers");
    const others = await opened(world, "Callers elsewhere");
    const removed = await gateAccountOn(installed, { email: "remy@acme.test", name: "Remy Removed" });
    await insertMembership(installed, { projectId: p.id, accountId: removed.accountId, role: null, version: 2 });
    const memberAdmin = await gateAccountOn(installed, { email: "ada@acme.test", name: "Ada Admin", role: "administrator" });
    await insertMembership(installed, { projectId: p.id, accountId: memberAdmin.accountId, role: "viewer" });

    const body = () => bodyOf(p.id, [addBuilding(`Annexe ${uuid()}`)]);
    const page = (who: GateBrowser | null, more: Record<string, unknown> = {}, options: { origin?: string; header?: null } = {}) =>
      post(installed.env, CHANGE.path, { ...body(), accountId: (who ?? editor).accountId, ...more }, { cookies: who?.cookies ?? {}, ...options });
    const agent = (token: Token, more: Record<string, unknown> = {}) => send(installed, CHANGE.path, { authorization: bearer(token), body: { ...body(), ...more } });
    const rows = async () => JSON.stringify(await query(installed, `SELECT * FROM ${PROJECTS_TABLE} ORDER BY id`));

    const refused: [string, () => Promise<Response>, string][] = [
      ["no session", () => page(null), "not_signed_in"],
      ["a non-member", () => page(outsider), "access_changed"],
      ["a removed member", () => page(removed), "access_changed"],
      ["a Viewer", () => page(viewer), "access_changed"],
      ["another origin", () => page(editor, {}, { origin: "https://elsewhere.acme.test" }), "origin_refused"],
      ["no app header", () => page(editor, {}, { header: null }), "origin_refused"],
      ["a page of another account", () => page(editor, { accountId: admin.accountId }), "account_changed"],
      ["a Viewer whose page shows the Editor", () => page(viewer, { accountId: editor.accountId }), "account_changed"],
      ["a page that names no account", () => page(editor, { accountId: undefined }), "invalid_input"],
      ["a request that names its actor", () => page(viewer, { actor: { accountId: editor.accountId, name: "Eve Editor", via: null } }), "invalid_input"],
      ["a request that names its role", () => page(viewer, { membership: "editor" }), "invalid_input"],
      ["an Editor's read-only token", async () => agent(await tokenOf(editor, { kind: "read" })), "token_read_only"],
      ["a Viewer's token", async () => agent(await tokenOf(viewer)), "access_changed"],
      ["a Viewer's read-only token", async () => agent(await tokenOf(viewer, { kind: "read" })), "token_read_only"],
      ["a non-member's token", async () => agent(await tokenOf(outsider)), "project_not_found"],
      ["a removed member's token", async () => agent(await tokenOf(removed)), "project_not_found"],
      ["an administrator's token without a membership", async () => agent(await tokenOf(admin)), "project_not_found"],
      ["an administrator's token with a Viewer's membership", async () => agent(await tokenOf(memberAdmin)), "access_changed"],
      ["an Editor's token for another project", async () => agent(await tokenOf(editor, { projects: [others.id] })), "project_not_found"],
      ["an expired token", async () => agent(await tokenOf(editor, { expiresAt: Date.now() - 1 })), "token_not_accepted"],
      ["a token that names an account", async () => agent(await tokenOf(editor), { accountId: editor.accountId }), "invalid_input"],
      ["a session and a token at once", async () => send(installed, CHANGE.path, { authorization: bearer(await tokenOf(editor)), cookies: editor.cookies, body: body(), fromApp: true }), "session_and_token"],
    ];
    const [before, rowsBefore] = [await store(p.id), await rows()];
    for (const [who, asks, code] of refused) {
      expect((await refusal(asks())).code, who).toBe(code);
      expect((await store(p.id)) === before, `${who}: the store is unchanged`).toBe(true);
      expect((await rows()) === rowsBefore, `${who}: the projects' rows are unchanged`).toBe(true);
    }
    const admitted: [string, () => Promise<Response>][] = [
      ["an Editor", () => page(editor)],
      ["an administrator without a membership", () => page(admin)],
      ["an administrator who is a Viewer member", () => page(memberAdmin)],
      ["an Editor's draft token", async () => agent(await tokenOf(editor))],
      ["an Editor's draft token for this project", async () => agent(await tokenOf(editor, { projects: [p.id] }))],
    ];
    for (const [index, [who, asks]] of admitted.entries()) {
      await saved(asks());
      expect((await logOf(p.id)).length, who).toBe(index + 1);
    }
  });

  it("a Viewer made Editor saves at the next request, and one made Viewer again is refused, a repeat of the saved change included", async () => {
    const { installed, viewer } = world;
    const p = await opened(world, "Roles");
    const body = bodyOf(p.id, [addBuilding("Annexe")], { accountId: viewer.accountId });
    const asks = () => post(installed.env, CHANGE.path, body, { cookies: viewer.cookies });
    expect(await codeOf(asks())).toBe("access_changed");
    await insertMembership(installed, { projectId: p.id, accountId: viewer.accountId, role: "editor", version: 2 });
    expect(await codeOf(asks())).toBe("ok");
    await insertMembership(installed, { projectId: p.id, accountId: viewer.accountId, role: "viewer", version: 3 });
    const response = await asks();
    expect((await response.clone().text()).includes("Annexe"), "the stored result is not shown").toBe(false);
    expect(await codeOf(response)).toBe("access_changed");
  });
});

describe("changed underneath (E01-REQ-16)", { timeout: 120_000 }, () => {
  it("two renames from one version: the later is refused with the current version and value, and writes nothing", async () => {
    const { editor, admin } = world;
    const p = await opened(world, "Stale");
    await saved(change(admin, p.id, [rename("floor", p.floor, "Lobby")]));
    const before = await store(p.id);
    expect(await refusal(change(editor, p.id, [rename("floor", p.floor, "Reception")]))).toEqual({
      code: "item_changed",
      message: REFUSALS.item_changed.message,
      field: "changes.0.version",
      current: [{ item: "floor", id: p.floor.id, version: 2, name: { value: "Lobby", source: "member", ref: admin.accountId } }],
    });
    // A version not reached yet is no more the current one.
    expect((await refusal(change(editor, p.id, [rename("floor", { ...p.floor, version: 3 }, "Reception")]))).code).toBe("item_changed");
    expect(await store(p.id)).toBe(before);
    await saved(change(editor, p.id, [rename("floor", { ...p.floor, version: 2 }, "Reception")]));
  });

  it("sent at once: one is saved and one refused", async () => {
    const { editor, admin } = world;
    const p = await opened(world, "Stale at once");
    const codes = await Promise.all([editor, admin].map((who) => refusalOrOk(change(who, p.id, [rename("building", p.building, `By ${who.name}`)]))));
    expect(codes.sort()).toEqual(["item_changed", "ok"]);
    expect((await logOf(p.id)).length).toBe(1);
  });

  it("one operation of two items with one stale, in either order: neither changes, with no log entry and no stored result; every stale item is answered", async () => {
    const { editor } = world;
    const p = await opened(world, "Pair");
    await saved(change(editor, p.id, [rename("floor", p.floor, "Lobby")]));
    const before = await store(p.id);
    const pair = [rename("building", p.building, "Main block"), rename("floor", p.floor, "Reception")];
    expect(await refusal(change(editor, p.id, pair))).toMatchObject({ code: "item_changed", field: "changes.1.version", current: [{ id: p.floor.id, version: 2 }] });
    expect(await refusal(change(editor, p.id, [...pair].reverse()))).toMatchObject({ code: "item_changed", field: "changes.0.version", current: [{ id: p.floor.id, version: 2 }] });
    const both = [rename("building", { ...p.building, version: 9 }, "Main block"), rename("floor", p.floor, "Reception")];
    expect(await refusal(change(editor, p.id, both))).toMatchObject({ current: [{ item: "building", version: 1 }, { item: "floor", version: 2 }] });
    expect(await store(p.id)).toBe(before);
  });
});

/** "ok", or the refusal's code. */
async function refusalOrOk(reply: Promise<Response>): Promise<string> {
  const response = await reply;
  return response.status === 200 ? "ok" : (await refusal(response)).code;
}

describe("sent twice (E01-REQ-17)", { timeout: 120_000 }, () => {
  it("in turn, also after the item was changed again, and ten at once: one change, one entry, equal replies", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "Twice");
    const text = async (body: unknown) => {
      const response = await post(installed.env, CHANGE.path, body, { cookies: editor.cookies });
      return `${response.status} ${await response.text()}`;
    };
    const annexe = addBuilding("Annexe");
    const once = bodyOf(p.id, [annexe], { accountId: editor.accountId });
    const first = await text(once);
    expect(first.startsWith("200 ")).toBe(true);
    await saved(change(editor, p.id, [rename("building", { id: annexe.id, version: 1 }, "Renamed since")]));
    expect(await text(once)).toBe(first);
    const atOnce = bodyOf(p.id, [addFloor(p.building.id, "Level 2")], { accountId: editor.accountId });
    const replies = await Promise.all(Array.from({ length: 10 }, () => text(atOnce)));
    expect(new Set(replies).size).toBe(1);
    expect(replies[0]!.startsWith("200 ")).toBe(true);
    expect((await logOf(p.id)).length).toBe(3);
    expect((await read(editor, p.id)).floors.filter(({ name }) => name.value === "Level 2")).toHaveLength(1);
  });

  it("the same identifier with another body: operation_reused; from another account, the account's token or in another project: an operation of its own", async () => {
    const { installed, editor, admin } = world;
    const [p, q] = [await opened(world, "Reused"), await opened(world, "Reused elsewhere")];
    const operationId = operationIdAt();
    const annexe = addBuilding("Annexe");
    await saved(change(editor, p.id, [annexe], { operationId }));
    const before = await store(p.id);
    expect((await refusal(change(editor, p.id, [{ ...annexe, name: "Other" }], { operationId }))).code).toBe("operation_reused");
    // Another caller's same request is judged by itself: the building is there already.
    expect(await refusal(change(admin, p.id, [annexe], { operationId }))).toMatchObject({ code: "item_exists", field: "changes.0.id" });
    expect(await store(p.id)).toBe(before);
    await saved(change(admin, p.id, [addBuilding("By the administrator")], { operationId }));
    await saved(agentChange(installed, await tokenOf(editor), p.id, [addBuilding("By an agent")], { operationId }));
    await saved(change(editor, q.id, [annexe], { operationId }));
  });

  it("an identifier over 24 hours old, over 5 minutes ahead or missing: refused of a session too, also by the store's own clock", async () => {
    const { editor } = world;
    const p = await opened(world, "Ages");
    const before = await store(p.id);
    const at = (time: number) => change(editor, p.id, [addBuilding("Annexe")], { operationId: operationIdAt(time) });
    expect((await refusal(at(Date.now() - DAY - 2 * SECOND))).code).toBe("operation_expired");
    expect((await refusal(at(Date.now() + OPERATION_ID_AHEAD_MS + 30 * SECOND))).code).toBe("operation_from_future");
    expect(await refusal(change(editor, p.id, [addBuilding("Annexe")], { operationId: undefined }))).toMatchObject({ code: "invalid_input", field: "operationId" });
    await roomClock(p.id, Date.now() + DAY + 60 * SECOND);
    expect((await refusal(at(Date.now()))).code, "expired by the store's clock").toBe("operation_expired");
    await roomClock(p.id, null);
    expect(await store(p.id)).toBe(before);
  });

  it("a stored result goes at the first change later than 24 hours after its identifier's time", async () => {
    const { editor } = world;
    const p = await opened(world, "Kept");
    const old = operationIdAt(Date.now() - DAY + 20 * SECOND);
    await saved(change(editor, p.id, [addBuilding("Annexe")], { operationId: old }));
    const results = () =>
      runInDurableObject(roomOf(p.id), (_room: ProjectRoom, state) =>
        state.storage.sql.exec<{ operation_id: string }>(`SELECT operation_id FROM ${ACCESS_TOKEN_OPERATIONS_TABLE}`).toArray().map((row) => row.operation_id),
      );
    expect(await results()).toEqual([old]);
    await roomClock(p.id, Date.now() + 60 * SECOND);
    const fresh = operationIdAt();
    await saved(change(editor, p.id, [addBuilding("Store")], { operationId: fresh }));
    await roomClock(p.id, null);
    expect(await results()).toEqual([fresh]);
  });

  it("the store's reply lost to a restart: the server asks again and answers the first result; one change", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "Lost reply");
    const real = installed.env.PROJECT_ROOM;
    let asked = 0;
    const losing = {
      idFromName: (name: string) => real.idFromName(name),
      get: (id: DurableObjectId) => ({
        fetch: async (input: string, init?: RequestInit) => {
          const response = await real.get(id).fetch(input, init);
          asked += 1;
          if (asked > 1) return response;
          await response.arrayBuffer();
          throw Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });
        },
      }),
    };
    const env = { ...installed.env, PROJECT_ROOM: losing } as unknown as typeof installed.env;
    await saved(post(env, CHANGE.path, bodyOf(p.id, [addBuilding("Annexe")], { accountId: editor.accountId }), { cookies: editor.cookies }));
    expect(asked).toBe(2);
    expect((await logOf(p.id)).length).toBe(1);
    expect((await read(editor, p.id)).buildings).toHaveLength(2);
  });
});

describe("whole or nothing (INV-3)", { timeout: 120_000 }, () => {
  it("a failure while the log entry or the kept result is written leaves nothing of the change, and the same request is then saved", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "Half way");
    const before = await store(p.id);
    const body = bodyOf(p.id, [addBuilding("Annexe"), rename("floor", p.floor, "Lobby")], { accountId: editor.accountId });
    const asks = () => post(installed.env, CHANGE.path, body, { cookies: editor.cookies });
    const run = (statement: string) => runInDurableObject(roomOf(p.id), (_room: ProjectRoom, state) => void state.storage.sql.exec(statement));
    for (const table of [CHANGE_LOG_TABLE, ACCESS_TOKEN_OPERATIONS_TABLE]) {
      await run(`CREATE TRIGGER made_to_fail BEFORE INSERT ON ${table} BEGIN SELECT RAISE(ABORT, 'made to fail'); END`);
      expect(await logged([], async () => (await asks()).status), table).toBe(500);
      await run("DROP TRIGGER made_to_fail");
      expect(await store(p.id), table).toBe(before);
    }
    await saved(asks());
    expect((await logOf(p.id)).length).toBe(1);
  });
});

describe("names and places (E01-REQ-30)", { timeout: 120_000 }, () => {
  it("the rule: white space is one space, NFC, 1 to 80 characters as people count them, something to see and no control character", () => {
    const stored = (name: string) => {
      const parsed = itemNameField.safeParse(name);
      return parsed.success ? parsed.data : null;
    };
    expect([stored("  Level \t\n 2\u00a0"), stored("Cafe\u0301"), stored("x".repeat(80)), stored("\u{1F3E2}".repeat(80))]).toEqual(["Level 2", "Caf\u00e9", "x".repeat(80), "\u{1F3E2}".repeat(80)]);
    const none: [string, string][] = [["empty", ""], ["spaces", " \u00a0\t"], ["81", "x".repeat(81)], ["unseen", "\u200b\u2060"], ["a control character", "Level\u00002"], ["a lone surrogate", "Level \ud800"]];
    for (const [what, name] of none) expect(stored(name), what).toBeNull();
    expect(stored(stored("  Level \t 2 ")!), "stored again the same").toBe("Level 2");
  });

  it("the comparison: letter case, form, white space and characters that show nothing do not make another name", () => {
    const same = (a: string, b: string) => itemNameKey(a) === itemNameKey(b);
    const equal: [string, string][] = [
      ["Level 2", "LEVEL  2"],
      ["Level 2", "Le\u200bvel 2"],
      ["Level 2", "Level \u200b 2"],
      ["Level 2", "\ufeffLevel 2\u2060"],
      ["Caf\u00e9", "CAFE\u0301"],
      ["Stra\u00dfe", "STRASSE"],
      ["\u039f\u0394\u039f\u03a3", "\u03bf\u03b4\u03bf\u03c3"],
    ];
    for (const [a, b] of equal) expect(same(a, b), `${a} / ${b}`).toBe(true);
    for (const [a, b] of [["Level 2", "Level 3"], ["Cafe", "Caf\u00e9"], ["Level 2", "Level2"]] as const) expect(same(a, b), `${a} / ${b}`).toBe(false);
  });

  it("empty, 81 characters, a repeated name, an unknown building or item: refused naming the field, repeating no value, nothing written", async () => {
    const { editor } = world;
    const [p, q] = [await opened(world, "Names"), await opened(world, "Names elsewhere")];
    const annexe = addBuilding("Annexe");
    await saved(change(editor, p.id, [annexe, addFloor(p.building.id, "Level 2")]));
    const before = await store(p.id);
    const long = "y".repeat(81);
    const cases: [string, unknown, keyof typeof REFUSALS, string][] = [
      ["an empty building name", addBuilding(" "), "invalid_input", "changes.0.name"],
      ["an empty ground floor", addBuilding("Store", ""), "invalid_input", "changes.0.floor.name"],
      ["an 81-character floor", addFloor(p.building.id, long), "invalid_input", "changes.0.name"],
      ["an 81-character rename", rename("building", p.building, long), "invalid_input", "changes.0.name"],
      ["a repeated building", addBuilding("aNNEXE "), "item_name_taken", "changes.0.name"],
      ["a building renamed to another's", rename("building", p.building, "ANNEXE"), "item_name_taken", "changes.0.name"],
      ["a repeated floor", addFloor(p.building.id, "lEVEL\u200b 2"), "item_name_taken", "changes.0.name"],
      ["a floor renamed to another's", rename("floor", p.floor, "LEVEL 2"), "item_name_taken", "changes.0.name"],
      ["a floor in no building", addFloor(uuid(), "Level 9"), "item_not_found", "changes.0.buildingId"],
      ["a floor in another project's building", addFloor(q.building.id, "Level 9"), "item_not_found", "changes.0.buildingId"],
      ["a floor in a floor", addFloor(p.floor.id, "Level 9"), "item_not_found", "changes.0.buildingId"],
      ["a rename of nothing", rename("floor", { id: uuid(), version: 1 }, "Level 9"), "item_not_found", "changes.0.id"],
      ["a rename of another project's floor", rename("floor", q.floor, "Level 9"), "item_not_found", "changes.0.id"],
      ["a building renamed as a floor", rename("floor", p.building, "Level 9"), "item_not_found", "changes.0.id"],
    ];
    for (const [what, asked, code, field] of cases) {
      const response = await change(editor, p.id, [asked]);
      const text = await response.clone().text();
      expect(await refusal(response), what).toEqual({ code, field, message: REFUSALS[code].message });
      for (const value of [long, "ANNEXE", "aNNEXE", "Level 9", "LEVEL", "lEVEL"]) expect(text.includes(value), `${what}: a value in the reply`).toBe(false);
    }
    expect((await refusal(change(editor, p.id, [addBuilding("Twin"), addBuilding("TWIN")]))).code, "twice in one operation").toBe("item_name_taken");
    expect(await store(p.id)).toBe(before);
    // Free where no sibling has it: another building's floor, and the item's own name in another letter case.
    await saved(change(editor, p.id, [addFloor(annexe.id, "Level 2"), rename("building", p.building, "BUILDING A")]));
  });

  it("an identifier the project already uses, for an item of either kind, its scope or itself, or twice in one operation: item_exists", async () => {
    const { editor } = world;
    const p = await opened(world, "Identifiers");
    const { scope } = await read(editor, p.id);
    const before = await store(p.id);
    const exists = (field: string) => ({ code: "item_exists", field });
    for (const [what, id] of [["a building", p.building.id], ["a floor", p.floor.id], ["the scope", scope.id], ["the project", p.id]] as const) {
      expect(await refusal(change(editor, p.id, [{ ...addFloor(p.building.id, "Level 2"), id }])), `a floor with the id of ${what}`).toMatchObject(exists("changes.0.id"));
      expect(await refusal(change(editor, p.id, [{ ...addBuilding("Annexe"), id }])), `a building with the id of ${what}`).toMatchObject(exists("changes.0.id"));
      expect(await refusal(change(editor, p.id, [{ ...addBuilding("Annexe"), floor: { id, name: "Ground floor" } }])), `a ground floor with the id of ${what}`).toMatchObject(exists("changes.0.floor.id"));
    }
    const id = uuid();
    expect(await refusal(change(editor, p.id, [{ ...addBuilding("Annexe"), id, floor: { id, name: "Ground floor" } }])), "a building and its floor").toMatchObject(exists("changes.0.floor.id"));
    expect(await refusal(change(editor, p.id, [rename("floor", p.floor, "Lobby"), rename("floor", p.floor, "Hall")])), "one item twice").toMatchObject({ code: "invalid_input", field: "changes.1.id" });
    expect(await store(p.id)).toBe(before);
  });

  it("no more buildings or floors than the workspace opens: one more is refused, a rename is not", async () => {
    const { editor } = world;
    const p = await opened(world, "Full");
    const refusedAt = async (asked: unknown) => {
      const before = await store(p.id);
      expect((await refusal(change(editor, p.id, [asked]))).code).toBe("item_limit");
      expect(await store(p.id)).toBe(before);
    };
    await saved(change(editor, p.id, Array.from({ length: BUILDINGS_MAX - 1 }, (_, n) => addBuilding(`Block ${n}`))));
    await refusedAt(addBuilding("One more"));
    // Each building has a floor, so 100 floors so far.
    for (let from = BUILDINGS_MAX; from < FLOORS_MAX; from += 75) await saved(change(editor, p.id, Array.from({ length: 75 }, (_, n) => addFloor(p.building.id, `Level ${from + n}`))));
    expect((await read(editor, p.id)).floors).toHaveLength(FLOORS_MAX);
    await refusedAt(addFloor(p.building.id, "One more"));
    await saved(change(editor, p.id, [rename("building", p.building, "Main block")]));
  });
});

describe("the route's place", () => {
  it("is a draft change bound to the page's account, that counts as use", () => {
    expect(CHANGE).toMatchObject({ class: "draftChange", projectField: "projectId", bindsAccount: true, countsAsUse: true });
  });
});
