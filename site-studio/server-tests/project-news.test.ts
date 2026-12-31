import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { projectNewsReply, type ProjectNewsReply } from "../shared/projectItems";
import { ROUTES } from "../shared/routes";
import { IDLE_LIMIT_MS } from "../shared/signin";
import { ObjectBase } from "../server/objects/ObjectBase";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import { CHANGE_LOG_TABLE } from "../server/project-room/changeLog";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import {
  addBuilding,
  addWall,
  agentChange,
  change,
  logOf,
  opened,
  read,
  refusal,
  rename,
  roomOf,
  saved,
  store,
  uuid,
  withheld,
  worldOf,
  type World,
} from "./project-change-helpers";
import { gateAccountOn, get, insertMembership, post, projectCreatedBy, type GateBrowser } from "./signin-helpers";
import { bearer, query, send, tokenOf } from "./token-helpers";

// The check for what has changed (version 6 story 2.4, story 1; E04-REQ-04, 06, 07, 08): what a project's news holds, how
// it is cut into parts, that it is no use of the session, and that each answer names its account. Every request goes
// through the router and the access gate.

let world: World;
beforeAll(async () => {
  world = await worldOf("news");
}, 120_000);
afterEach(() => {
  vi.useRealTimers();
});

const newsPath = (projectId: string, since: number | string) => `${ROUTES.projectNews.path}?id=${projectId}&since=${since}`;
const ask = (who: GateBrowser, projectId: string, since: number | string) => get(who.installed.env, newsPath(projectId, since), { cookies: who.cookies });
async function news(who: GateBrowser, projectId: string, since: number): Promise<ProjectNewsReply> {
  const response = await ask(who, projectId, since);
  expect(response.status, await response.clone().text()).toBe(200);
  return projectNewsReply.parse(await response.json());
}

describe("what a check answers (E04-REQ-04)", { timeout: 120_000 }, () => {
  it("the operations after the number, in order, each with its number, time, maker and items as the log has them; the caller's account and role", async () => {
    const { installed, admin, editor, viewer } = world;
    const p = await opened(world, "News");
    expect((await read(editor, p.id)).sequence).toBe(0);
    expect(await news(editor, p.id, 0)).toMatchObject({ accountId: editor.accountId, role: "editor", sequence: 0, isMore: false, operations: [] });

    const annexe = addBuilding("Annexe");
    await saved(change(editor, p.id, [annexe]));
    await saved(change(admin, p.id, [rename("floor", p.floor, "Lobby")]));
    const token = await tokenOf(editor, { name: "Survey agent" });
    await saved(agentChange(installed, token, p.id, [addBuilding("Store")]));
    const log = await logOf(p.id);
    const all = await news(editor, p.id, 0);
    expect(all).toMatchObject({ accountId: editor.accountId, role: "editor", sequence: 3, isMore: false });
    expect(all.operations.map(({ sequence, at }) => [sequence, Date.parse(at)])).toEqual(log.map(({ id, at }) => [id, at]));
    expect(all.operations.map(({ by }) => by)).toEqual([
      { accountId: editor.accountId, name: "Eve Editor", tokenName: null },
      { accountId: admin.accountId, name: "Dana Admin", tokenName: null },
      { accountId: editor.accountId, name: "Eve Editor", tokenName: "Survey agent" },
    ]);
    // A new building with its first floor: both items, as the log has them.
    expect(all.operations[0]!.changed).toEqual({ buildings: [log[0]!.changes[0]!.after], floors: [log[0]!.changes[1]!.after], items: [] });
    expect(all.operations[1]!.changed).toEqual({ buildings: [], floors: [log[1]!.changes[0]!.after], items: [] });
    expect(all.operations.every(({ deleted }) => deleted.length === 0)).toBe(true);
    // A Viewer is told the same but who made it and who entered each text (story 2.27; project-news-told.test.ts).
    expect(await news(viewer, p.id, 0)).toMatchObject({ accountId: viewer.accountId, role: "viewer", operations: withheld(all.operations).map((operation) => ({ ...operation, by: null })) });
    expect((await news(editor, p.id, 2)).operations).toEqual(all.operations.slice(2));
    expect(await news(editor, p.id, 3)).toMatchObject({ sequence: 3, operations: [] });
    expect((await read(editor, p.id)).sequence).toBe(3);

    // A read-only token is answered for its owner, with the owner's role.
    const reader = await tokenOf(viewer, { kind: "read" });
    const asAgent = await send(installed, newsPath(p.id, 2), { method: "GET", authorization: bearer(reader) });
    expect(asAgent.status, await asAgent.clone().text()).toBe(200);
    expect(projectNewsReply.parse(await asAgent.json())).toMatchObject({ accountId: viewer.accountId, role: "viewer", operations: withheld(all.operations.slice(2)).map((operation) => ({ ...operation, by: null })) });
  });

  it("a deleted item by kind, identifier and the version that was deleted, its earlier changes left out; an operation of 100 changes whole", async () => {
    const { editor } = world;
    const p = await opened(world, "Deleted");
    const wall = addWall(p.floor.id);
    await saved(change(editor, p.id, [wall]));
    await saved(change(editor, p.id, [{ action: "change", item: "obstruction", id: wall.id, version: 1, values: { height: 4 } }]));
    await saved(change(editor, p.id, [{ action: "delete", item: "obstruction", id: wall.id, version: 2 }]));
    const [deleted, ...rest] = (await news(editor, p.id, 0)).operations;
    expect([rest, deleted!.sequence]).toEqual([[], 3]);
    expect(deleted).toMatchObject({ changed: { buildings: [], floors: [], items: [] }, deleted: [{ item: "obstruction", id: wall.id, version: 2 }] });

    const many = Array.from({ length: 100 }, () => addWall(p.floor.id));
    await saved(change(editor, p.id, many));
    const [whole] = (await news(editor, p.id, 3)).operations;
    expect(whole!.changed.items.map(({ id }) => id).sort()).toEqual(many.map(({ id }) => id).sort());
  });

  it("who may not read the project is refused as for a reading; a number that is none is invalid_input; nothing is written", async () => {
    const { installed, editor, outsider, admin } = world;
    const p = await opened(world, "Refused");
    const before = await store(p.id);
    const unread = await projectCreatedBy(admin, "Never opened");
    // The refusal of a session on the reading and the check names its account, so the page knows whose answer it is.
    for (const id of [p.id, unread, uuid()]) {
      for (const reply of [ask(outsider, id, 0), get(installed.env, `${ROUTES.project.path}?id=${id}`, { cookies: outsider.cookies })]) {
        expect(await refusal(reply)).toMatchObject({ code: "project_not_found", accountId: outsider.accountId });
      }
    }
    // No other route's refusal names it.
    const changing = await refusal(change(outsider, uuid(), [addBuilding("Nowhere")]));
    expect([changing.code, Object.hasOwn(changing, "accountId")]).toEqual(["project_not_found", false]);
    const elsewhere = await tokenOf(editor, { projects: [p.id] });
    const other = await send(installed, newsPath(unread, 0), { method: "GET", authorization: bearer(elsewhere) });
    // A token's refusal names nobody.
    for (const path of [newsPath(unread, 0), `${ROUTES.project.path}?id=${unread}`]) {
      const refused = await refusal(path === newsPath(unread, 0) ? other : send(installed, path, { method: "GET", authorization: bearer(elsewhere) }));
      expect([refused.code, Object.hasOwn(refused, "accountId")]).toEqual(["project_not_found", false]);
    }
    expect((await refusal(get(installed.env, newsPath(p.id, 0)))).code).toBe("not_signed_in");
    for (const query of ["", "&since=-1", "&since=1.5", "&since=two", "&since=", "&since=007", "&since=1e3"]) {
      const reply = await get(installed.env, `${ROUTES.projectNews.path}?id=${p.id}${query}`, { cookies: editor.cookies });
      expect((await refusal(reply)).code, query).toBe("invalid_input");
    }
    expect(await store(p.id)).toBe(before);
    expect(await runInDurableObject(roomOf(unread), (_room, state) => state.storage.sql.exec("SELECT name FROM sqlite_master WHERE name = 'room_project'").toArray().length === 0 || state.storage.sql.exec("SELECT * FROM room_project").toArray().length === 0)).toBe(true);
  });
});

describe("much to tell (E04-REQ-06)", { timeout: 120_000 }, () => {
  /**
   * Adds `count` entries straight into the log, each of `buildings` buildings with a name of 400 characters, of one or more
   * bytes each. The buildings are put into the store too: a check tells only of what is there (story 2.27).
   */
  const entries = (projectId: string, count: number, buildings = 1, letter = "x") =>
    runInDurableObject(roomOf(projectId), (_room, state) => {
      const made: number[] = [];
      for (let n = 0; n < count; n += 1) {
        // About 500 bytes a building.
        const changes = Array.from({ length: buildings }, () => ({
          item: "building",
          before: null,
          after: { id: uuid(), version: 1, name: { value: letter.repeat(400), source: "member", ref: "r" } },
        }));
        for (const { after } of changes) {
          state.storage.sql.exec("INSERT INTO buildings (id, version, position, name, name_source, name_ref) VALUES (?, 1, 2, 'x', 'member', 'r')", after.id);
        }
        const [row] = state.storage.sql
          .exec<{ id: number }>(
            `INSERT INTO ${CHANGE_LOG_TABLE} (operation_id, at, account_id, account_name, session_ref, via, changes) VALUES ('o', 1, 'a', 'A', 's', NULL, ?) RETURNING id`,
            JSON.stringify(changes),
          )
          .toArray();
        made.push(row!.id);
      }
      return made;
    });
  const numbers = (part: ProjectNewsReply) => part.operations.map(({ sequence }) => sequence);
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, n) => from + n);

  it("250 operations come in three parts of at most 100, none twice or missing; what is added between two comes in a later one", async () => {
    const { editor } = world;
    const p = await opened(world, "Many");
    await entries(p.id, 250);
    const first = await news(editor, p.id, 0);
    expect([numbers(first), first.sequence, first.isMore]).toEqual([range(1, 100), 100, true]);
    const second = await news(editor, p.id, first.sequence);
    expect([numbers(second), second.isMore]).toEqual([range(101, 200), true]);
    await entries(p.id, 60);
    const third = await news(editor, p.id, second.sequence);
    expect([numbers(third), third.isMore]).toEqual([range(201, 300), true]);
    const fourth = await news(editor, p.id, third.sequence);
    expect([numbers(fourth), fourth.sequence, fourth.isMore]).toEqual([range(301, 310), 310, false]);
    // Exactly as many as a part holds: no more to come.
    expect((await news(editor, p.id, 210)).isMore).toBe(false);
  });

  it("the size of a part is counted in bytes, not characters", async () => {
    const { editor } = world;
    const p = await opened(world, "Wide");
    // Each about 270,000 characters and 750,000 bytes: two are over 1 MB, though under it in characters.
    await entries(p.id, 2, 500, "\u9632");
    const first = await news(editor, p.id, 0);
    expect([numbers(first), first.isMore]).toEqual([[1], true]);
    expect(numbers(await news(editor, p.id, 1))).toEqual([2]);
  });

  it("about 1 MB of them end a part, and an operation larger than that comes alone", async () => {
    const { editor } = world;
    const p = await opened(world, "Large");
    await entries(p.id, 1);
    await entries(p.id, 1, 2200);
    await entries(p.id, 3, 700);
    const parts: number[][] = [];
    for (let since = 0, isMore = true; isMore; ) {
      const part = await news(editor, p.id, since);
      parts.push(numbers(part));
      [since, isMore] = [part.sequence, part.isMore];
    }
    expect(parts).toEqual([[1], [2], [3, 4], [5]]);
  });
});

describe("no use of the session (E04-REQ-07, INV-4)", { timeout: 120_000 }, () => {
  const lastUsed = async (who: GateBrowser) =>
    (await query<{ last_used_at: number }>(who.installed, `SELECT last_used_at FROM ${SESSIONS_TABLE} WHERE user_id = ?`, who.accountId)).map((row) => row.last_used_at);

  it("50 checks leave the session's last use as it was, and checks that go on past the idle period end it at the time it would have ended without them", async () => {
    const { installed, admin } = world;
    const p = await opened(world, "Idle");
    const signedInAt = Date.now();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(signedInAt);
    const ida = await gateAccountOn(installed, { email: "ida@acme.test", name: "Ida Idle" });
    await insertMembership(admin.installed, { projectId: p.id, accountId: ida.accountId, role: "editor" });
    const [from] = await lastUsed(ida);
    expect(from).toBe(signedInAt);
    for (let n = 1; n <= 50; n += 1) {
      vi.setSystemTime(signedInAt + Math.floor((n * (IDLE_LIMIT_MS - 1000)) / 50));
      expect((await ask(ida, p.id, 0)).status).toBe(200);
    }
    expect(await lastUsed(ida)).toEqual([from]);
    vi.setSystemTime(signedInAt + IDLE_LIMIT_MS - 1);
    expect((await ask(ida, p.id, 0)).status).toBe(200);
    vi.setSystemTime(signedInAt + IDLE_LIMIT_MS);
    expect((await refusal(ask(ida, p.id, 0))).code).toBe("not_signed_in");
    expect(await lastUsed(ida)).toEqual([from]);
  });
});

describe("whose answer it is (E04-REQ-08, INV-4)", { timeout: 120_000 }, () => {
  it("a reading, a check, a save and a use of a deactivated account are each access_changed naming it; a Viewer's refused change names nobody", async () => {
    const { installed, admin, viewer } = world;
    const p = await opened(world, "Deactivated");
    const dee = await gateAccountOn(installed, { email: "dee@acme.test", name: "Dee Gone" });
    await insertMembership(installed, { projectId: p.id, accountId: dee.accountId, role: "editor" });
    expect((await read(dee, p.id)).accountId).toBe(dee.accountId);
    expect((await read(admin, p.id)).accountId).toBe(admin.accountId);
    const [account] = await query<{ version: number }>(installed, `SELECT version FROM ${USERS_TABLE} WHERE id = ?`, dee.accountId);
    const gone = await post(installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId: dee.accountId, version: account!.version }, { cookies: admin.cookies });
    expect(gone.status, await gone.clone().text()).toBe(200);
    const replies = [
      get(installed.env, `${ROUTES.project.path}?id=${p.id}`, { cookies: dee.cookies }),
      ask(dee, p.id, 0),
      change(dee, p.id, [addBuilding("Late")]),
      post(installed.env, ROUTES.sessionUse.path, {}, { cookies: dee.cookies }),
    ];
    for (const reply of replies) expect(await refusal(reply)).toMatchObject({ code: "access_changed", accountId: dee.accountId });
    const refused = await refusal(change(viewer, p.id, [addBuilding("Viewed")]));
    expect(refused.code).toBe("access_changed");
    expect(Object.hasOwn(refused, "accountId")).toBe(false);
  });
});

// What a check costs (E04-REQ-42): the rows that the store of each of the two objects it calls reports to have read and
// written for it. The figures are in cloudflare-limits.md; a check that comes to read many more is seen here.
describe("what a check costs in rows", { timeout: 120_000 }, () => {
  type Cursor = { rowsRead: number; rowsWritten: number };
  /** Keeps every cursor of the object's statements from now on, and answers a function that gives them back and sums them. */
  async function counted(stub: DurableObjectStub) {
    const cursors: Cursor[] = [];
    let restore = () => {};
    await runInDurableObject(stub, (_instance, state) => {
      const { sql } = state.storage;
      const exec = sql.exec.bind(sql);
      sql.exec = ((...args: Parameters<typeof exec>) => {
        const cursor = exec(...args);
        cursors.push(cursor);
        return cursor;
      }) as typeof sql.exec;
      restore = () => void (sql.exec = exec);
    });
    return () => {
      restore();
      return { statements: cursors.length, read: cursors.reduce((sum, { rowsRead }) => sum + rowsRead, 0), written: cursors.reduce((sum, { rowsWritten }) => sum + rowsWritten, 0) };
    };
  }

  it("with nothing new and with one operation: nothing is written, and the rows read stay few", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "Costs");
    for (let n = 1; n <= 20; n += 1) await saved(change(editor, p.id, [addWall(p.floor.id, { name: `Wall ${n}` })]));
    const { sequence } = await read(editor, p.id);
    await news(editor, p.id, sequence);
    const figures: Record<string, unknown> = {};
    for (const [what, since] of [["nothing new", sequence], ["one operation", sequence - 1]] as const) {
      const installation = await counted(installed.stub);
      const room = await counted(roomOf(p.id));
      const calls = vi.spyOn(ObjectBase.prototype, "fetch");
      const reply = await news(editor, p.id, since);
      // Two requests to Durable Objects for each check: the installation's gate, then the project's room.
      expect(calls.mock.calls.map(([request]) => new URL(request.url).pathname)).toEqual(["/projectRecord", "/readNews"]);
      calls.mockRestore();
      expect(reply.operations.length).toBe(sequence - since);
      figures[what] = { installation: installation(), room: room() };
    }
    console.log(`rows of a check: ${JSON.stringify(figures)}`);
    for (const { installation, room } of Object.values(figures) as { installation: { read: number; written: number }; room: { read: number; written: number } }[]) {
      expect([installation.written, room.written]).toEqual([0, 0]);
      expect(installation.read).toBeGreaterThan(0);
      expect(installation.read + room.read).toBeLessThan(30);
    }
  });

  // Each item of a part is asked for in the store, by its version (story 2.27): the most that one part can ask is what
  // about 1 MB of the log can name.
  it("a part of the smallest changes there can be: one row for each item of it, nothing written", async () => {
    const { editor } = world;
    const p = await opened(world, "Costs of a part");
    await runInDurableObject(roomOf(p.id), (_room, state) => {
      for (let n = 0; n < 100; n += 1) {
        const changes = Array.from({ length: 100 }, () => ({ item: "building", before: null, after: { id: uuid(), version: 1, name: { value: "x", source: "member", ref: "r" } } }));
        for (const { after } of changes) state.storage.sql.exec("INSERT INTO buildings (id, version, position, name, name_source, name_ref) VALUES (?, 1, 2, 'x', 'member', 'r')", after.id);
        state.storage.sql.exec(`INSERT INTO ${CHANGE_LOG_TABLE} (operation_id, at, account_id, account_name, session_ref, via, changes) VALUES ('o', 1, 'a', 'A', 's', NULL, ?)`, JSON.stringify(changes));
      }
    });
    // Asked of the room itself, where its cursors can be read: the log's read, the lookups and nothing else.
    const { reply, figures } = await runInDurableObject(roomOf(p.id), (instance, state) => {
      const { sql } = state.storage;
      const exec = sql.exec.bind(sql);
      const cursors: Cursor[] = [];
      sql.exec = ((...args: Parameters<typeof exec>) => (cursors.push(exec(...args)), cursors.at(-1)!)) as typeof sql.exec;
      const admission = {
        project: { id: p.id, name: "Costs of a part" }, membership: "editor", lastActivityAt: 1, sessionRef: "0123456789abcdef0123456789abcdef",
        actor: { accountId: editor.accountId, name: "Eve Editor", via: null }, scope: { id: uuid(), name: "s", state: "in_progress", startedBy: "a", startedByName: "A", startedAt: 1 },
      };
      const reply = (instance as ProjectRoom).ops.get("readNews")!.run({ admission, since: 0 }) as ProjectNewsReply;
      sql.exec = exec as typeof sql.exec;
      return { reply, figures: { statements: cursors.length, read: cursors.reduce((sum, { rowsRead }) => sum + rowsRead, 0), written: cursors.reduce((sum, { rowsWritten }) => sum + rowsWritten, 0) } };
    });
    const items = reply.operations.reduce((sum, { changed }) => sum + changed.buildings.length, 0);
    console.log(`rows of a part: ${JSON.stringify({ operations: reply.operations.length, items, ...figures })}`);
    expect([reply.isMore, figures.written]).toEqual([true, 0]);
    expect(items).toBeGreaterThan(5000);
    expect(figures.read).toBeLessThan(items * 2 + 200);
  });
});
