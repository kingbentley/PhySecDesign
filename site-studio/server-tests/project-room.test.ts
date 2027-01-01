import { env } from "cloudflare:workers";
import { evictDurableObject, listDurableObjectIds, runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { projectReply, type ProjectReply } from "../shared/projects";
import { isGatedClass, ROUTES, type RouteId } from "../shared/routes";
import type { Installation } from "../server/installation/Installation";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { callObject } from "../server/objects/call";
import { ACCESS_TOKEN_OPERATIONS_TABLE } from "../server/objects/tokenOperations";
import type { ProjectAdmission } from "../server/project-room/admission";
import { CHANGE_LOG_TABLE } from "../server/project-room/changeLog";
import { BUILDINGS_TABLE, FLOORS_TABLE, ROOM_PROJECT_TABLE, SCOPES_TABLE } from "../server/project-room/projectItems";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import { DELETED_ITEMS_TABLE, ITEMS_TABLE } from "../server/project-room/savedItems";
import { withheld } from "./project-change-helpers";
import { get, gateAccountOn, gateAdministrator, insertMembership, operationIdAt, PROJECT_STORE_ROUTES, projectCreatedBy, type GateBrowser } from "./signin-helpers";
import { bearer, codeOf, everything, query, send, setAgentAccess, tokenOf } from "./token-helpers";

// A project's own store (story 2.1): what opening a project reads from it, its one filling, who may open it,
// and that a refused request makes no store and fills none.

const roomOf = (projectId: string) => env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(projectId));

/** Whether the project's store exists at all, looked up without making it. */
async function roomExists(projectId: string): Promise<boolean> {
  const id = env.PROJECT_ROOM.idFromName(projectId);
  return (await listDurableObjectIds(env.PROJECT_ROOM)).some((found) => found.equals(id));
}

const ROOM_TABLES = [ROOM_PROJECT_TABLE, SCOPES_TABLE, BUILDINGS_TABLE, FLOORS_TABLE];

/** The tables only a change writes; opening leaves them empty. */
const CHANGE_TABLES = [CHANGE_LOG_TABLE, ACCESS_TOKEN_OPERATIONS_TABLE, ITEMS_TABLE, DELETED_ITEMS_TABLE];

/** The rows of the store's own tables, by table, and the names of every table it has. */
const roomRows = (projectId: string) =>
  runInDurableObject(roomOf(projectId), (_room: ProjectRoom, state) => ({
    rows: Object.fromEntries(ROOM_TABLES.map((table) => [table, state.storage.sql.exec(`SELECT * FROM ${table}`).toArray()])),
    tables: state.storage.sql
      .exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .toArray()
      .map(({ name }) => name)
      .filter((name) => !name.startsWith("_cf") && !name.startsWith("sqlite")),
  }));

const pathOf = (projectId: string) => `${ROUTES.project.path}?id=${projectId}`;

/** What an opening answers, but the time of the reading, which is checked here. */
async function opened(response: Response): Promise<Omit<ProjectReply, "serverTime">> {
  expect(response.status, await response.clone().text()).toBe(200);
  const { serverTime, ...contents } = projectReply.parse(await response.json());
  expect(Math.abs(Date.now() - Date.parse(serverTime))).toBeLessThan(60_000);
  return contents;
}

const open = async (who: GateBrowser, projectId: string) => opened(await get(who.installed.env, pathOf(projectId), { cookies: who.cookies }));

type ProjectRow = { scope_id: string; scope_started_at: number; created_at: number; last_activity_at: number };
const projectRow = async (who: GateBrowser, projectId: string) => (await query<ProjectRow>(who.installed, `SELECT * FROM ${PROJECTS_TABLE} WHERE id = ?`, projectId))[0]!;

let admin: GateBrowser;
let editor: GateBrowser;
let viewer: GateBrowser;
let outsider: GateBrowser;

beforeAll(async () => {
  admin = await gateAdministrator("project-room");
  editor = await gateAccountOn(admin.installed, { email: "eve@acme.test", name: "Eve Editor" });
  viewer = await gateAccountOn(admin.installed, { email: "vic@acme.test", name: "Vic Viewer" });
  outsider = await gateAccountOn(admin.installed, { email: "otto@acme.test", name: "Otto Outsider" });
  await setAgentAccess(admin.installed, true);
}, 120_000);

async function sharedProject(name: string, scopeName?: string): Promise<string> {
  const id = await projectCreatedBy(admin, name, scopeName);
  await insertMembership(admin.installed, { projectId: id, accountId: editor.accountId, role: "editor" });
  await insertMembership(admin.installed, { projectId: id, accountId: viewer.accountId, role: "viewer" });
  return id;
}

/** The reply every first opening gives, but its two made identifiers. */
const firstContents = (id: string, name: string, role: string, accountId: string, scopeId: string, scopeName = "Initial design") => {
  const item = (value: string) => ({ id: expect.any(String), version: 1, name: { value, source: "member", ref: role === "editor" ? admin.accountId : null } });
  return {
    id,
    name,
    role,
    scope: { id: scopeId, name: scopeName, state: "in_progress" },
    buildings: [item("Building A")],
    floors: [{ ...item("Ground floor"), buildingId: expect.any(String), devices: 0 }],
    projectItems: [],
    floor: { floorId: expect.any(String), items: [] },
    accountId,
    sequence: 0,
  };
};

describe("opening a project (E01-REQ-09, 10, 12)", { timeout: 120_000 }, () => {
  it("an Editor, a Viewer, an administrator who is no member and a read-only token each read the one building, floor and scope the store filled itself with", async () => {
    const id = await sharedProject("Head office", "Phase one");
    const { scope_id: scopeId } = await projectRow(admin, id);
    expect(await roomExists(id)).toBe(false);

    const first = await open(editor, id);
    expect(first).toEqual(firstContents(id, "Head office", "editor", editor.accountId, scopeId, "Phase one"));
    expect(first.floors[0]!.buildingId).toBe(first.buildings[0]!.id);
    expect(first.floor!.floorId).toBe(first.floors[0]!.id);
    const filled = await roomRows(id);

    expect(await open(editor, id)).toEqual(first);
    expect(await open(viewer, id)).toEqual({ ...withheld(first), role: "viewer", accountId: viewer.accountId });
    expect(await open(admin, id)).toEqual({ ...first, role: "editor", accountId: admin.accountId });
    const token = await tokenOf(viewer, { kind: "read" });
    expect(await opened(await send(admin.installed, pathOf(id), { authorization: bearer(token) }))).toEqual({ ...withheld(first), role: "viewer", accountId: viewer.accountId });
    expect(await roomRows(id)).toEqual(filled);
  });

  it("whoever opens it first fills it the same: a Viewer, a read-only token, an administrator who is no member", async () => {
    const read = await tokenOf(viewer, { kind: "read" });
    const firsts: [string, (id: string) => Promise<Response>, string, string][] = [
      ["a Viewer", (id) => get(admin.installed.env, pathOf(id), { cookies: viewer.cookies }), "viewer", viewer.accountId],
      ["a read-only token", (id) => send(admin.installed, pathOf(id), { authorization: bearer(read) }), "viewer", viewer.accountId],
      ["an administrator", (id) => get(admin.installed.env, pathOf(id), { cookies: admin.cookies }), "editor", admin.accountId],
    ];
    for (const [who, asks, role, accountId] of firsts) {
      const id = await sharedProject(`First by ${who}`);
      const { scope_id: scopeId } = await projectRow(admin, id);
      expect(await opened(await asks(id)), who).toEqual(firstContents(id, `First by ${who}`, role, accountId, scopeId));
    }
  });

  it("holds the scope as the installation wrote it, with who started it and when", async () => {
    const id = await sharedProject("Scope record");
    await open(viewer, id);
    const row = await projectRow(admin, id);
    expect((await roomRows(id)).rows[SCOPES_TABLE]).toEqual([
      {
        id: row.scope_id,
        name: "Initial design",
        state: "in_progress",
        started_by: admin.accountId,
        started_by_name: "Dana Admin",
        started_at: row.scope_started_at,
      },
    ]);
  });

  it("two first openings at once fill it once and answer the same", async () => {
    const id = await sharedProject("Two at once");
    const [one, two] = await Promise.all([open(editor, id), open(viewer, id)]);
    expect(two).toEqual({ ...withheld(one), role: "viewer", accountId: viewer.accountId });
    const { rows } = await roomRows(id);
    for (const table of ROOM_TABLES) expect(rows[table], table).toHaveLength(1);
  });

  it("keeps its contents and identifiers across a restart of the object", async () => {
    const id = await sharedProject("Restarted");
    const before = await open(editor, id);
    await evictDurableObject(roomOf(id));
    expect(await open(editor, id)).toEqual(before);
  });

  it("filling writes nothing in the installation: no activity entry, and the last activity stays the creation", async () => {
    const id = await sharedProject("Quiet");
    const row = await projectRow(admin, id);
    expect(row.last_activity_at).toBe(row.created_at);
    const before = await everything(admin.installed);
    await open(viewer, id);
    await open(editor, id);
    expect((await everything(admin.installed)) === before, "the installation's tables are unchanged").toBe(true);
    expect((await roomRows(id)).tables).toEqual(["_alarm_failures", "_alarm_schedule", "_meta", ...ROOM_TABLES, ...CHANGE_TABLES].sort());
    for (const table of CHANGE_TABLES) expect(await runInDurableObject(roomOf(id), (_room: ProjectRoom, state) => state.storage.sql.exec(`SELECT * FROM ${table}`).toArray()), table).toEqual([]);
  });

  it("two projects share no records", async () => {
    const [p, q] = [await sharedProject("Plant P"), await sharedProject("Quay Q", "Survey")];
    const [inP, inQ] = [await open(editor, p), await open(editor, q)];
    const ids = ({ scope, buildings, floors }: Awaited<ReturnType<typeof open>>) => [scope, ...buildings, ...floors].map((item) => item.id);
    expect(new Set([...ids(inP), ...ids(inQ)]).size).toBe(6);
    expect([inP.scope.name, inQ.scope.name]).toEqual(["Initial design", "Survey"]);
  });
});

describe("every route that reaches a project's store refuses who may not reach it (INV-1, INV-2; E01-REQ-11)", { timeout: 120_000 }, () => {
  // That these are all such routes is pinned by invitation-routes.test.ts, which calls every route.
  const routes = Object.entries(PROJECT_STORE_ROUTES) as [RouteId, (projectId: string) => Record<string, unknown>][];

  it("the list is not empty, and each route on it is gated and names its project", () => {
    expect(routes.length).toBeGreaterThan(0);
    for (const [id] of routes) {
      expect(isGatedClass(ROUTES[id].class), id).toBe(true);
      expect((ROUTES[id] as { projectField?: string }).projectField, id).toEqual(expect.any(String));
    }
  });

  it("no session, a non-member, a token of a non-member, a token without the project and an administrator's token without a membership: refused, no call to a store, none made", async () => {
    const id = await sharedProject("Refused");
    const other = await sharedProject("Another");
    // A person's change to a project they are no member of is refused as a Viewer's is (story 1.8, D-3).
    const refusalOf = (routeId: RouteId, code: string, sent: object) => (ROUTES[routeId].class === "draftChange" && "cookies" in sent && code === "project_not_found" ? "access_changed" : code);
    const answered = async (routeId: RouteId, input: Record<string, unknown>, sent: { cookies?: Record<string, string>; authorization?: string; accountId?: string }) => {
      const route = ROUTES[routeId];
      const reading = route.method === "GET";
      const path = reading ? `${route.path}?${new URLSearchParams(input as Record<string, string>)}` : route.path;
      const asPage = sent.authorization === undefined;
      const body = "bindsAccount" in route && asPage ? { ...input, accountId: sent.accountId ?? outsider.accountId } : input;
      return codeOf(send(admin.installed, path, { cookies: sent.cookies, authorization: sent.authorization, ...(reading ? {} : { body }), fromApp: asPage }));
    };
    const removed = await gateAccountOn(admin.installed, { email: "remy@acme.test", name: "Remy Removed" });
    await insertMembership(admin.installed, { projectId: id, accountId: removed.accountId, role: null });
    const cases: [string, { cookies?: Record<string, string>; authorization?: string; accountId?: string }, string][] = [
      ["no session", {}, "not_signed_in"],
      ["a non-member", { cookies: outsider.cookies }, "project_not_found"],
      ["a removed member", { cookies: removed.cookies, accountId: removed.accountId }, "project_not_found"],
      ["a non-member's token", { authorization: bearer(await tokenOf(outsider)) }, "project_not_found"],
      ["an Editor's token for another project", { authorization: bearer(await tokenOf(editor, { projects: [other] })) }, "project_not_found"],
      ["an administrator's token without a membership", { authorization: bearer(await tokenOf(admin)) }, "project_not_found"],
      ["no such token", { authorization: "Bearer made-up" }, "token_not_accepted"],
    ];
    admin.installed.roomCalls.clear();
    for (const [routeId, inputOf] of routes) {
      for (const [who, sent, code] of cases) expect(await answered(routeId, inputOf(id), sent), `${routeId}: ${who}`).toBe(refusalOf(routeId, code, sent));
    }
    // An unknown project, asked for by an administrator, who may open every one.
    const unknown = crypto.randomUUID();
    for (const [routeId, inputOf] of routes) expect(await answered(routeId, inputOf(unknown), { cookies: admin.cookies, accountId: admin.accountId }), routeId).toBe("project_not_found");
    expect([...admin.installed.roomCalls.keys()]).toEqual([]);
    expect(await roomExists(id)).toBe(false);
    expect(await roomExists(unknown)).toBe(false);
    // The same lookup sees a store once a member opens the project.
    await open(editor, id);
    expect(await roomExists(id)).toBe(true);
  });

  it("a member removed after opening it is refused at the next request", async () => {
    const id = await sharedProject("Left");
    await open(viewer, id);
    await insertMembership(admin.installed, { projectId: id, accountId: viewer.accountId, role: null, version: 2 });
    expect(await codeOf(get(admin.installed.env, pathOf(id), { cookies: viewer.cookies }))).toBe("project_not_found");
  });

  it("only one place in the server finds a room, and only from the gate's answer; the room itself only checks that it is the one", () => {
    const sources = import.meta.glob<string>("../server/**/*.ts", { query: "?raw", import: "default", eager: true });
    const uses = Object.entries(sources).flatMap(([file, text]) =>
      text
        .split(/\r?\n/)
        .filter((line) => line.includes("PROJECT_ROOM"))
        .map((line) => [file, line.trim()]),
    );
    expect(uses).toEqual([
      ["../server/api/handlers.ts", "return { namespace: env.PROJECT_ROOM, id: env.PROJECT_ROOM.idFromName(admission.project.id) };"],
      ["../server/env.ts", "PROJECT_ROOM: DurableObjectNamespace<ProjectRoom>;"],
      ["../server/project-room/ProjectRoom.ts", "return this.ctx.id.equals(this.env.PROJECT_ROOM.idFromName(projectId));"],
    ]);
  });
});

describe("the store's operations (E01-REQ-10, 28)", { timeout: 120_000 }, () => {
  const admissionOf = (projectId: string): ProjectAdmission => ({
    project: { id: projectId, name: "Made up" },
    actor: { accountId: "account-1", name: "Ana", via: null },
    membership: "editor",
    sessionRef: "0123456789abcdef0123456789abcdef",
    lastActivityAt: 1_700_000_000_000,
    scope: { id: crypto.randomUUID(), name: "Initial design", state: "in_progress", startedBy: "account-1", startedByName: "Ana", startedAt: 1_700_000_000_000 },
  });
  const ask = (projectId: string, operation: string, input: unknown) => callObject(env.PROJECT_ROOM, env.PROJECT_ROOM.idFromName(projectId), operation, input);
  const operationsOf = (projectId: string) => runInDurableObject(roomOf(projectId), (room: ProjectRoom) => [...room.ops.keys()]);
  /** Each operation's input beside the admission; an operation added later needs its entry here. */
  const INPUTS: Record<string, Record<string, unknown>> = {
    readProject: {},
    readNews: { since: 0 },
    changeItems: {
      operationId: operationIdAt(),
      requestHash: "0".repeat(64),
      changes: [{ action: "add", item: "building", id: crypto.randomUUID(), name: "Annexe", floor: { id: crypto.randomUUID(), name: "Lower floor" } }],
    },
  };

  it("each one, when it is the first request, fills the store", async () => {
    for (const operation of await operationsOf(crypto.randomUUID())) {
      const id = crypto.randomUUID();
      const admission = admissionOf(id);
      expect(INPUTS[operation], operation).toBeDefined();
      expect((await ask(id, operation, { admission, ...INPUTS[operation] })).ok, operation).toBe(true);
      const { rows } = await roomRows(id);
      expect(rows[SCOPES_TABLE], operation).toMatchObject([{ id: admission.scope.id }]);
      expect(rows[BUILDINGS_TABLE]![0], operation).toMatchObject({ name: "Building A", version: 1 });
      expect(rows[FLOORS_TABLE]![0], operation).toMatchObject({ name: "Ground floor", version: 1, building_id: rows[BUILDINGS_TABLE]![0]!.id });
      expect([rows[BUILDINGS_TABLE]!.length, rows[FLOORS_TABLE]!.length], operation).toEqual(operation === "changeItems" ? [2, 2] : [1, 1]);
    }
  });

  it("each one refuses a call without the gate's decision, or with a decision without a role, and fills nothing", async () => {
    const id = crypto.randomUUID();
    const { membership: _none, ...roleless } = admissionOf(id);
    for (const operation of await operationsOf(id)) {
      for (const input of [null, {}, { ...INPUTS[operation] }, { admission: null }, { admission: roleless, ...INPUTS[operation] }]) {
        expect(await ask(id, operation, input), operation).toMatchObject({ ok: false, body: { error: { code: "internal_error" } } });
      }
    }
    for (const rows of Object.values((await roomRows(id)).rows)) expect(rows).toEqual([]);
  });

  it("each one refuses a decision about another project, filled or not, and changes nothing", async () => {
    const id = crypto.randomUUID();
    // Not filled yet: the other project's decision writes nothing, and the right project opens afterwards.
    for (const operation of await operationsOf(id)) {
      expect(await ask(id, operation, { admission: admissionOf(crypto.randomUUID()), ...INPUTS[operation] }), operation).toMatchObject({ ok: false, body: { error: { code: "internal_error" } } });
    }
    for (const rows of Object.values((await roomRows(id)).rows)) expect(rows).toEqual([]);
    expect(await ask(id, "readProject", { admission: admissionOf(id) })).toMatchObject({ ok: true });
    const before = await roomRows(id);
    expect(before.rows[ROOM_PROJECT_TABLE]).toMatchObject([{ project_id: id }]);
    for (const operation of await operationsOf(id)) {
      expect(await ask(id, operation, { admission: admissionOf(crypto.randomUUID()), ...INPUTS[operation] }), operation).toMatchObject({ ok: false, body: { error: { code: "internal_error" } } });
    }
    expect(await roomRows(id)).toEqual(before);
  });

  it("neither kind of object has an operation that restores or replaces a work scope", async () => {
    const id = await sharedProject("Never restored");
    await open(editor, id);
    // The store's: the whole list, and each one leaves the filled scope as it is, even when the installation's
    // record passed with it says otherwise.
    const operations = await operationsOf(id);
    expect(operations).toEqual(["readProject", "readNews", "changeItems"]);
    const before = (await roomRows(id)).rows[SCOPES_TABLE];
    for (const operation of operations) {
      const admission = admissionOf(id);
      expect((await ask(id, operation, { admission: { ...admission, scope: { ...admission.scope, name: "Replaced" } }, ...INPUTS[operation] })).ok).toBe(true);
    }
    expect((await roomRows(id)).rows[SCOPES_TABLE]).toEqual(before);
    // The installation's: its whole list is pinned by account-store.test.ts, and the sweeps of signin-store,
    // invitation-store and two-step-store show that `createProject` alone writes the row that holds a scope.
    const inInstallation = await runInDurableObject(admin.installed.stub, (instance: Installation) => [...instance.ops.keys()]);
    expect([...inInstallation, ...operations].filter((operation) => /restore|revision|scope/i.test(operation))).toEqual([]);
    // In the source: a scope is inserted in one place in each, and no statement updates or deletes one.
    const sources = import.meta.glob<string>(["../server/project-room/*.ts", "../server/installation/*.ts"], { query: "?raw", import: "default", eager: true });
    const statements = Object.values(sources).join("\n");
    expect(statements.match(/INSERT INTO \$\{(?:SCOPES_TABLE|PROJECTS_TABLE)\}/g)).toHaveLength(2);
    // One statement updates a project's row, and sets its last activity alone.
    expect(statements.match(/UPDATE \$\{(?:SCOPES_TABLE|PROJECTS_TABLE)\}[^`]*/g)).toEqual(["UPDATE ${PROJECTS_TABLE} SET last_activity_at = ? WHERE id = ? AND last_activity_at < ?"]);
    expect(statements).not.toMatch(/(?:DELETE FROM|REPLACE INTO|DROP TABLE) \$\{(?:SCOPES_TABLE|PROJECTS_TABLE)\}/);
  });

  it("a change without an Editor's decision is a wiring fault: refused, and nothing of it written", async () => {
    const id = crypto.randomUUID();
    expect(await ask(id, "changeItems", { admission: { ...admissionOf(id), membership: "viewer" }, ...INPUTS.changeItems })).toMatchObject({ ok: false, body: { error: { code: "internal_error" } } });
    expect((await roomRows(id)).rows[BUILDINGS_TABLE]).toHaveLength(1);
  });
});
