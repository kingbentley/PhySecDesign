import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { expect } from "vitest";
import type { ChangedItems, ItemChange } from "../shared/projectItems";
import { projectReply, type AllProjectsReply, type ProjectReply, type ProjectsReply } from "../shared/projects";
import { ROUTES } from "../shared/routes";
import type { SavedItem } from "../shared/savedItems";
import { CHANGE_LOG_TABLE, type LoggedChange } from "../server/project-room/changeLog";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import { gateAccountOn, gateAdministrator, get, insertMembership, operationIdAt, post, projectCreatedBy, type GateBrowser, type Installed, type Wrap } from "./signin-helpers";
import { bearer, send, setAgentAccess, tokenOf, type Token } from "./token-helpers";

// What the tests of changing a project's items share (story 2.1). Every request goes through the router and the
// access gate; a store is read whole, every table of it, so that a refusal can be shown to have changed nothing.

export const CHANGE = ROUTES.projectChange;
export const SECOND = 1000;
export const uuid = () => crypto.randomUUID();
export const roomOf = (projectId: string) => env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(projectId));

export interface World {
  installed: Installed;
  admin: GateBrowser;
  editor: GateBrowser;
  viewer: GateBrowser;
  outsider: GateBrowser;
}

export async function worldOf(name: string, wrap?: Wrap): Promise<World> {
  const admin = await gateAdministrator(`project-changes:${name}`, wrap);
  const { installed } = admin;
  const editor = await gateAccountOn(installed, { email: "eve@acme.test", name: "Eve Editor" });
  const viewer = await gateAccountOn(installed, { email: "vic@acme.test", name: "Vic Viewer" });
  const outsider = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Outsider" });
  await setAgentAccess(installed, true);
  return { installed, admin, editor, viewer, outsider };
}

/** `reply` as a caller who is not an Editor, signed in, is told it: no reference beside a text (story 2.27). */
export const withheld = <T>(reply: T): T => JSON.parse(JSON.stringify(reply, (key, value: unknown) => (key === "ref" ? null : value))) as T;

/** One reading, of the floor `floor` or of the first. */
export async function readFloor(who: GateBrowser, projectId: string, floor?: string): Promise<ProjectReply> {
  const response = await get(who.installed.env, `${ROUTES.project.path}?${new URLSearchParams(floor === undefined ? { id: projectId } : { id: projectId, floor })}`, { cookies: who.cookies });
  expect(response.status, await response.clone().text()).toBe(200);
  return projectReply.parse(await response.json());
}

/** The project whole: its first reading, and as `items` what it and a reading of each other floor hold (version 6 story 2.6). */
export async function read(who: GateBrowser, projectId: string): Promise<ProjectReply & { items: SavedItem[] }> {
  const first = await readFloor(who, projectId);
  const items = [...first.projectItems, ...first.floor!.items];
  for (const { id } of first.floors.slice(1)) items.push(...(await readFloor(who, projectId, id)).floor!.items);
  return { ...first, items };
}

/** A project of the world's with an Editor and a Viewer, opened, so its store is filled. */
export async function opened({ admin, editor, viewer }: World, name: string) {
  const id = await projectCreatedBy(admin, name);
  await insertMembership(admin.installed, { projectId: id, accountId: editor.accountId, role: "editor" });
  await insertMembership(admin.installed, { projectId: id, accountId: viewer.accountId, role: "viewer" });
  const contents = await read(editor, id);
  // The floor as a change answers it and the log holds it: without the number of devices, which a reading alone tells.
  const { devices: _, ...floor } = contents.floors[0]!;
  return { id, building: contents.buildings[0]!, floor };
}

/** Each building's and floor's name with its version, in the order shown. */
export async function shown(who: GateBrowser, projectId: string) {
  const { buildings, floors } = await read(who, projectId);
  return { buildings: buildings.map((item) => [item.name.value, item.version]), floors: floors.map((item) => [item.name.value, item.version]) };
}

export const bodyOf = (projectId: string, changes: readonly unknown[], more: Record<string, unknown> = {}) => ({ projectId, operationId: operationIdAt(), changes, ...more });
/** A page's change. */
export const change = (who: GateBrowser, projectId: string, changes: readonly unknown[], more: Record<string, unknown> = {}) =>
  post(who.installed.env, CHANGE.path, bodyOf(projectId, changes, { accountId: who.accountId, ...more }), { cookies: who.cookies });
/** An agent's change. */
export const agentChange = (installed: Installed, token: Pick<Token, "token">, projectId: string, changes: readonly unknown[], more: Record<string, unknown> = {}) =>
  send(installed, CHANGE.path, { authorization: bearer(token), body: bodyOf(projectId, changes, more) });

export const addBuilding = (name: string, floor = "Ground floor") =>
  ({ action: "add", item: "building", id: uuid(), name, floor: { id: uuid(), name: floor } }) as const satisfies ItemChange;
export const addFloor = (buildingId: string, name: string) => ({ action: "add", item: "floor", id: uuid(), buildingId, name }) as const satisfies ItemChange;
export const rename = (item: "building" | "floor", { id, version }: { id: string; version: number }, name: string) =>
  ({ action: "rename", item, id, version, name }) as const satisfies ItemChange;

type NewObstruction = Extract<ItemChange, { action: "add"; item: "obstruction" }>;
/** A line of `points` points, each some ten metres north of the one before it. */
export const line = (points: number) => Array.from({ length: points }, (_, n) => ({ lat: 41.8898 + n * 0.0001, lng: -87.6366 }));
/** The outline of a square. */
export const SQUARE = [[0, 0], [0, 1], [1, 1], [1, 0]].map(([north, east]) => ({ lat: 41.8898 + north! * 0.0001, lng: -87.6366 + east! * 0.0001 }));
export const addWall = (floorId: string, values: Partial<NewObstruction["values"]> = {}): NewObstruction => ({
  action: "add",
  item: "obstruction",
  id: uuid(),
  floorId,
  values: { type: "wall", name: "Wall 1", points: line(2), height: 3, blocksViews: true, ...values },
});
type Named = Pick<SavedItem, "item" | "id" | "version">;
export const changeItem = ({ item, id, version }: Named, values: Record<string, unknown>) => ({ action: "change", item, id, version, values }) as const;
export const deleteItem = ({ item, id, version }: Named) => ({ action: "delete", item, id, version }) as const;

type Asks = (changes: readonly unknown[]) => Promise<Response>;
/**
 * Every kind of caller of the change route for a project, each as a function that sends changes: who is refused, with
 * the refusal's code, and who is admitted. The accounts and tokens are all made here, so none is made between two looks.
 */
export async function callersOf(world: World, projectId: string): Promise<{ refused: [string, Asks, string][]; admitted: [string, Asks][] }> {
  const { installed, admin, editor, viewer, outsider } = world;
  const others = await opened(world, `Elsewhere ${uuid()}`);
  const removed = await gateAccountOn(installed, { email: `remy.${uuid()}@acme.test`, name: "Remy Removed" });
  await insertMembership(installed, { projectId, accountId: removed.accountId, role: null, version: 2 });
  const memberAdmin = await gateAccountOn(installed, { email: `ada.${uuid()}@acme.test`, name: "Ada Admin", role: "administrator" });
  await insertMembership(installed, { projectId, accountId: memberAdmin.accountId, role: "viewer" });

  const page = (who: GateBrowser | null, more: Record<string, unknown> = {}, options: { origin?: string; header?: null } = {}): Asks => (changes) =>
    post(installed.env, CHANGE.path, { ...bodyOf(projectId, changes), accountId: (who ?? editor).accountId, ...more }, { cookies: who?.cookies ?? {}, ...options });
  const agent = (token: Token, more: Record<string, unknown> = {}): Asks => (changes) => agentChange(installed, token, projectId, changes, more);
  const both = await tokenOf(editor);

  return {
    refused: [
      ["no session", page(null), "not_signed_in"],
      ["a non-member", page(outsider), "access_changed"],
      ["a removed member", page(removed), "access_changed"],
      ["a Viewer", page(viewer), "access_changed"],
      ["another origin", page(editor, {}, { origin: "https://elsewhere.acme.test" }), "origin_refused"],
      ["no app header", page(editor, {}, { header: null }), "origin_refused"],
      ["a page of another account", page(editor, { accountId: admin.accountId }), "account_changed"],
      ["a Viewer whose page shows the Editor", page(viewer, { accountId: editor.accountId }), "account_changed"],
      ["a page that names no account", page(editor, { accountId: undefined }), "invalid_input"],
      ["a request that names its actor", page(viewer, { actor: { accountId: editor.accountId, name: "Eve Editor", via: null } }), "invalid_input"],
      ["a request that names its role", page(viewer, { membership: "editor" }), "invalid_input"],
      ["an Editor's read-only token", agent(await tokenOf(editor, { kind: "read" })), "token_read_only"],
      ["a Viewer's token", agent(await tokenOf(viewer)), "access_changed"],
      ["a Viewer's read-only token", agent(await tokenOf(viewer, { kind: "read" })), "token_read_only"],
      ["a non-member's token", agent(await tokenOf(outsider)), "project_not_found"],
      ["a removed member's token", agent(await tokenOf(removed)), "project_not_found"],
      ["an administrator's token without a membership", agent(await tokenOf(admin)), "project_not_found"],
      ["an administrator's token with a Viewer's membership", agent(await tokenOf(memberAdmin)), "access_changed"],
      ["an Editor's token for another project", agent(await tokenOf(editor, { projects: [others.id] })), "project_not_found"],
      ["an expired token", agent(await tokenOf(editor, { expiresAt: Date.now() - 1 })), "token_not_accepted"],
      ["a token that names an account", agent(await tokenOf(editor), { accountId: editor.accountId }), "invalid_input"],
      ["a session and a token at once", (changes) => send(installed, CHANGE.path, { authorization: bearer(both), cookies: editor.cookies, body: bodyOf(projectId, changes), fromApp: true }), "session_and_token"],
    ],
    admitted: [
      ["an Editor", page(editor)],
      ["an administrator without a membership", page(admin)],
      ["an administrator who is a Viewer member", page(memberAdmin)],
      ["an Editor's draft token", agent(await tokenOf(editor))],
      ["an Editor's draft token for this project", agent(await tokenOf(editor, { projects: [projectId] }))],
    ],
  };
}

export async function saved(reply: Response | Promise<Response>): Promise<ChangedItems> {
  const response = await reply;
  expect(response.status, await response.clone().text()).toBe(200);
  return CHANGE.reply.parse(await response.json());
}

export type RefusalReply = { code: string; message: string; field?: string; current?: unknown };
export async function refusal(reply: Response | Promise<Response>): Promise<RefusalReply> {
  const response = await reply;
  expect(response.status).not.toBe(200);
  return ((await response.json()) as { error: RefusalReply }).error;
}

/** Everything a project's store holds, as one text. */
export const store = (projectId: string) =>
  runInDurableObject(roomOf(projectId), (_room: ProjectRoom, state) => {
    const { sql } = state.storage;
    const tables = sql.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' ORDER BY name").toArray();
    return JSON.stringify(tables.map(({ name }) => [name, sql.exec(`SELECT * FROM ${name}`).toArray()]));
  });

type LogRow = { id: number; operation_id: string; at: number; account_id: string; account_name: string; session_ref: string | null; via: string | null; changes: string };
export async function logOf(projectId: string) {
  const rows = await runInDurableObject(roomOf(projectId), (_room: ProjectRoom, state) => state.storage.sql.exec<LogRow>(`SELECT * FROM ${CHANGE_LOG_TABLE} ORDER BY id`).toArray());
  return rows.map((row) => ({ ...row, via: row.via === null ? null : (JSON.parse(row.via) as unknown), changes: JSON.parse(row.changes) as LoggedChange[] }));
}

/** Sets the clock of a project's store, or gives it back the real one. */
export const roomClock = (projectId: string, at: number | null) => runInDurableObject(roomOf(projectId), (room: ProjectRoom) => void (room.clock = { now: () => at ?? Date.now() }));

/** A project's last activity, which both lists must show the same. `who` is an administrator. */
export async function activityOf(who: GateBrowser, projectId: string): Promise<number> {
  const list = async <T extends ProjectsReply | AllProjectsReply>(path: string) => (await (await get(who.installed.env, path, { cookies: who.cookies })).json()) as T;
  const [own, all] = [await list<ProjectsReply>(ROUTES.projects.path), await list<AllProjectsReply>(ROUTES.allProjects.path)];
  const times = [own, all].map(({ projects }) => Date.parse(projects.find(({ id }) => id === projectId)!.lastActivityAt));
  expect(times[1], "both lists show one time").toBe(times[0]);
  return times[0]!;
}
