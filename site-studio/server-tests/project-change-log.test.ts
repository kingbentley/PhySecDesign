import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { ROUTE_LIST, ROUTES } from "../shared/routes";
import { sha256Hex } from "../server/auth/session";
import type { Installation } from "../server/installation/Installation";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import {
  activityOf,
  addBuilding,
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
  saved,
  SECOND,
  store,
  uuid,
  worldOf,
  type World,
  withheld,
} from "./project-change-helpers";
import { gateAccountOn, get, insertMembership, operationIdAt, post, type Wrap } from "./signin-helpers";
import { bearer, everything, logged, query, send, tokenOf } from "./token-helpers";

// What follows a change to a project (story 2.1): its entry in the project's change log, where a name came from, and the
// last activity both lists show. Tokens and cookies are compared as booleans, never printed.

let world: World;
beforeAll(async () => {
  world = await worldOf("log");
}, 120_000);

const refsOf = async ({ installed }: World, accountId: string) =>
  (await query<{ ref: string }>(installed, `SELECT ref FROM ${SESSIONS_TABLE} WHERE user_id = ? ORDER BY signed_in_at`, accountId)).map(({ ref }) => ref);

describe("the change log (E01-REQ-18, 19, 20, 32)", { timeout: 120_000 }, () => {
  it("holds who, their name then, the session's reference, the time and the values before and after; renaming and removing the member leave it", async () => {
    const { installed, admin } = world;
    const mia = await gateAccountOn(installed, { email: "mia@acme.test", name: "Mia Member" });
    const p = await opened(world, "Logged");
    await insertMembership(installed, { projectId: p.id, accountId: mia.accountId, role: "editor" });
    const [from, operationId] = [Date.now(), operationIdAt()];
    const annexe = addBuilding("Annexe");
    await saved(change(mia, p.id, [annexe, rename("floor", p.floor, "Lobby")], { operationId }));
    const [ref] = await refsOf(world, mia.accountId);
    expect(ref).toMatch(/^[0-9a-f]{32}$/);
    const by = { source: "member", ref: mia.accountId };
    const log = await logOf(p.id);
    expect(log).toEqual([
      {
        id: 1,
        operation_id: operationId,
        at: expect.any(Number),
        account_id: mia.accountId,
        account_name: "Mia Member",
        session_ref: ref,
        via: null,
        changes: [
          { item: "building", before: null, after: { id: annexe.id, version: 1, name: { value: "Annexe", ...by } } },
          { item: "floor", before: null, after: { id: annexe.floor.id, version: 1, name: { value: "Ground floor", ...by }, buildingId: annexe.id } },
          { item: "floor", before: p.floor, after: { ...p.floor, version: 2, name: { value: "Lobby", ...by } } },
        ],
      },
    ]);
    expect(log[0]!.at).toBeGreaterThanOrEqual(from);
    expect(log[0]!.at).toBeLessThanOrEqual(Date.now());

    const asAdmin = (path: string, body: object) => post(installed.env, path, { accountId: admin.accountId, ...body }, { cookies: admin.cookies });
    const [account] = await query<{ version: number }>(installed, `SELECT version FROM ${USERS_TABLE} WHERE id = ?`, mia.accountId);
    expect((await asAdmin(ROUTES.accountRename.path, { userId: mia.accountId, name: "Mia Married", version: account!.version })).status).toBe(200);
    expect(await logOf(p.id)).toEqual(log);
    expect((await asAdmin(ROUTES.projectMemberRemove.path, { projectId: p.id, memberId: mia.accountId, version: 1 })).status).toBe(200);
    expect(await logOf(p.id)).toEqual(log);
    expect((await refusal(change(mia, p.id, [addBuilding("After leaving")]))).code).toBe("access_changed");
    expect((await read(admin, p.id)).buildings[1]!.name).toEqual({ value: "Annexe", ...by });
  });

  it("a session keeps its reference when its token is replaced, and no two sessions share one", async () => {
    const { installed } = world;
    const rae = await gateAccountOn(installed, { email: "rae@acme.test", name: "Rae Rotated" });
    const hashes = () => query<{ token_hash: string }>(installed, `SELECT token_hash FROM ${SESSIONS_TABLE} WHERE user_id = ?`, rae.accountId).then((rows) => JSON.stringify(rows));
    const [before, hashBefore] = [await refsOf(world, rae.accountId), await hashes()];
    expect(before).toHaveLength(1);
    expect((await post(installed.env, ROUTES.signOutOthers.path, { accountId: rae.accountId }, { cookies: rae.cookies })).status).toBe(200);
    expect((await hashes()) === hashBefore, "the token was replaced").toBe(false);
    expect(await refsOf(world, rae.accountId)).toEqual(before);
    const [counted] = await query<{ sessions: number; refs: number }>(installed, `SELECT COUNT(*) AS sessions, COUNT(DISTINCT ref) AS refs FROM ${SESSIONS_TABLE}`);
    expect(counted!.sessions).toBeGreaterThan(3);
    expect(counted!.refs).toBe(counted!.sessions);
  });

  it("an agent's change names its token and no session, and its name is the agent's; a member's rename makes it the member's", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "By an agent");
    const token = await tokenOf(editor, { name: "Survey agent" });
    const annexe = addBuilding("Annexe");
    const { buildings } = await saved(agentChange(installed, token, p.id, [annexe]));
    const agent = { source: "agent", ref: token.id };
    // The token's own reply names no reference (story 2.27).
    expect(buildings[0]!.name).toEqual(withheld({ value: "Annexe", ...agent }));
    expect(await logOf(p.id)).toMatchObject([{ account_id: editor.accountId, account_name: "Eve Editor", session_ref: null, via: { tokenId: token.id, tokenName: "Survey agent" } }]);
    const contents = await read(editor, p.id);
    expect([contents.buildings[1]!.name, contents.floors[1]!.name]).toEqual([{ value: "Annexe", ...agent }, { value: "Ground floor", ...agent }]);
    await saved(change(editor, p.id, [rename("building", buildings[0]!, "East wing")]));
    expect((await read(editor, p.id)).buildings[1]!.name).toEqual({ value: "East wing", source: "member", ref: editor.accountId });
    await saved(agentChange(installed, token, p.id, [rename("building", { id: annexe.id, version: 2 }, "West wing")]));
    expect((await read(editor, p.id)).buildings[1]!.name).toEqual({ value: "West wing", ...agent });
  });

  it("no session or access token, cookie value or hash of one is in the store, a reply or the console; the session's reference is in the store alone", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "Secrets");
    const token = await tokenOf(editor);
    const lines: string[] = [];
    const replies = await logged(lines, async () => [
      await (await change(editor, p.id, [addBuilding("Annexe")])).text(),
      await (await agentChange(installed, token, p.id, [addBuilding("Store")])).text(),
      await (await change(editor, p.id, [rename("floor", { ...p.floor, version: 7 }, "Lobby")])).text(),
      await (await get(installed.env, `${ROUTES.project.path}?id=${p.id}`, { cookies: editor.cookies })).text(),
    ]);
    const cookies = Object.values(editor.cookies);
    expect(cookies.length).toBeGreaterThan(0);
    const stored = (await query<{ token_hash: string }>(installed, `SELECT token_hash FROM ${SESSIONS_TABLE} WHERE user_id = ?`, editor.accountId)).map((row) => row.token_hash);
    const secrets = [token.token, token.hash, ...stored, ...cookies, ...(await Promise.all(cookies.map((value) => sha256Hex(value))))];
    const [ref] = await refsOf(world, editor.accountId);
    const held = await store(p.id);
    for (const text of [held, ...replies, ...lines]) for (const secret of secrets) expect(text.includes(secret)).toBe(false);
    expect(held.includes(ref!)).toBe(true);
    for (const text of [...replies, ...lines]) expect(text.includes(ref!)).toBe(false);
  });
});

describe("last activity (E01-REQ-22, 36)", { timeout: 120_000 }, () => {
  it("becomes the change's time in both lists; changes that finish out of order, and a repeat, leave the later time", async () => {
    const { installed, admin, editor } = world;
    const p = await opened(world, "Active");
    const [row] = await query<{ created_at: number }>(installed, `SELECT created_at FROM ${PROJECTS_TABLE} WHERE id = ?`, p.id);
    expect(await activityOf(admin, p.id), "opening is no activity").toBe(row!.created_at);
    const later = Date.now() + 40 * SECOND;
    const body = bodyOf(p.id, [addBuilding("Annexe")], { accountId: editor.accountId });
    const asks = () => post(installed.env, CHANGE.path, body, { cookies: editor.cookies });
    await roomClock(p.id, later);
    await saved(asks());
    expect(await activityOf(admin, p.id)).toBe(later);
    await roomClock(p.id, later - 30 * SECOND);
    await saved(change(editor, p.id, [addBuilding("Store")]));
    expect(await activityOf(admin, p.id), "an earlier change, noted later").toBe(later);
    await roomClock(p.id, later + 60 * SECOND);
    await saved(asks());
    expect(await activityOf(admin, p.id), "a repeat").toBe(later);
    await roomClock(p.id, null);
  });

  it("a write that fails, or is refused: the change is answered as saved, one line without personal data is logged, and the next opening, a Viewer's or a read-only token's, corrects both lists", async () => {
    let failing: "throws" | "refuses" | null = null;
    const wrap: Wrap = async (operation, _init, sent) => {
      if (operation !== "recordProjectActivity" || failing === null) return sent();
      if (failing === "throws") throw new Error("eve@acme.test could not be reached");
      return Response.json({ error: { code: "updating", message: "" } }, { status: 503 });
    };
    const failingWorld = await worldOf("activity-fails", wrap);
    const { installed, admin, editor, viewer } = failingWorld;
    const p = await opened(failingWorld, "Unrecorded");
    const path = `${ROUTES.project.path}?id=${p.id}`;
    const token = await tokenOf(viewer, { kind: "read" });
    const cases = [
      ["throws", () => get(installed.env, path, { cookies: viewer.cookies })],
      ["refuses", () => send(installed, path, { authorization: bearer(token) })],
    ] as const;
    let known = await activityOf(admin, p.id);
    for (const [index, [how, open]] of cases.entries()) {
      const at = Date.now() + (index + 1) * 10 * SECOND;
      await roomClock(p.id, at);
      failing = how;
      const lines: string[] = [];
      await logged(lines, () => saved(change(editor, p.id, [addBuilding(`Annexe ${how}`)])));
      expect(lines, how).toEqual([JSON.stringify(JSON.stringify({ event: "project_activity_not_recorded", project: p.id }))]);
      expect(await activityOf(admin, p.id), how).toBe(known);
      // An opening that cannot write it either still opens.
      expect(await logged([], async () => (await open()).status), how).toBe(200);
      failing = null;
      expect((await open()).status).toBe(200);
      expect(await activityOf(admin, p.id), `${how}, then opened`).toBe(at);
      known = at;
    }
    const before = await everything(installed);
    expect((await get(installed.env, path, { cookies: viewer.cookies })).status).toBe(200);
    expect((await everything(installed)) === before, "with nothing to correct, an opening writes nothing").toBe(true);
  });

  it("the operation keeps the later time and leaves an unknown project and every other alone", async () => {
    const { installed } = world;
    const [p, q] = [await opened(world, "Later"), await opened(world, "Beside")];
    const timeOf = async (projectId: string) => (await query<{ at: number }>(installed, `SELECT last_activity_at AS at FROM ${PROJECTS_TABLE} WHERE id = ?`, projectId))[0]!.at;
    const beside = await timeOf(q.id);
    const at = Date.now() + 5 * SECOND;
    for (const [projectId, when] of [[p.id, at], [p.id, at - 1], [uuid(), at + SECOND]] as const) {
      await runInDurableObject(installed.stub, (instance: Installation) => instance.projects.recordActivity(projectId, when));
    }
    expect([await timeOf(p.id), await timeOf(q.id)]).toEqual([at, beside]);
  });
});

describe("the record cannot be altered (version 6 story 2.4, E04-REQ-40)", { timeout: 300_000 }, () => {
  it("every declared route, called by an administrator, an Editor, a Viewer and an agent's token with an entry's number, leaves every entry as it was", async () => {
    const { installed, admin, editor, viewer } = world;
    const p = await opened(world, "Record");
    await saved(change(editor, p.id, [addBuilding("Kept")]));
    await saved(change(editor, p.id, [rename("floor", p.floor, "Lobby")]));
    const before = await logOf(p.id);
    expect(before.length).toBe(2);
    const agent = await tokenOf(editor, { projects: [p.id] });
    const sequence = before[0]!.id;
    const named = { id: p.id, projectId: p.id, sequence, entryId: sequence };
    // An input takes no field that it does not declare, so several are tried of each route.
    const inputs: Record<string, string>[] = [
      Object.fromEntries(Object.entries(named).map(([key, value]) => [key, String(value)])),
      { id: p.id }, { id: p.id, since: "0" }, { projectId: p.id }, { id: String(sequence) },
    ];
    const answered = new Set<string>();
    // Whoever is signed out on the way stays so: each is asked about every route all the same.
    for (const route of ROUTE_LIST) {
      for (const who of [viewer, agent, editor, admin]) {
        const isToken = "token" in who;
        for (const method of new Set<string>([route.method, "DELETE", "PUT", "PATCH"])) {
          for (const input of inputs) {
            const isRead = method === "GET";
            const reply = await send(installed, isRead ? `${route.path}?${new URLSearchParams(input)}` : route.path, {
              method,
              ...(isToken ? { authorization: bearer(who) } : { cookies: who.cookies, fromApp: true }),
              ...(isRead ? {} : { body: { ...input, accountId: isToken ? undefined : who.accountId, operationId: operationIdAt() } }),
            });
            if (reply.status === 200) answered.add(route.id);
          }
        }
      }
    }
    // The calls get through to the project.
    expect([...answered]).toEqual(expect.arrayContaining(["project", "projectNews"]));
    expect(await logOf(p.id)).toEqual(before);
  });
});
