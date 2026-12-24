import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { expect } from "vitest";
import type { ChangedItems, ItemChange } from "../shared/projectItems";
import { projectReply, type AllProjectsReply, type ProjectReply, type ProjectsReply } from "../shared/projects";
import { ROUTES } from "../shared/routes";
import { CHANGE_LOG_TABLE, type LoggedChange } from "../server/project-room/changeLog";
import type { ProjectRoom } from "../server/project-room/ProjectRoom";
import { gateAccountOn, gateAdministrator, get, insertMembership, operationIdAt, post, projectCreatedBy, type GateBrowser, type Installed, type Wrap } from "./signin-helpers";
import { bearer, send, setAgentAccess, type Token } from "./token-helpers";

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

export async function read(who: GateBrowser, projectId: string): Promise<ProjectReply> {
  const response = await get(who.installed.env, `${ROUTES.project.path}?id=${projectId}`, { cookies: who.cookies });
  expect(response.status, await response.clone().text()).toBe(200);
  return projectReply.parse(await response.json());
}

/** A project of the world's with an Editor and a Viewer, opened, so its store is filled. */
export async function opened({ admin, editor, viewer }: World, name: string) {
  const id = await projectCreatedBy(admin, name);
  await insertMembership(admin.installed, { projectId: id, accountId: editor.accountId, role: "editor" });
  await insertMembership(admin.installed, { projectId: id, accountId: viewer.accountId, role: "viewer" });
  const contents = await read(editor, id);
  return { id, building: contents.buildings[0]!, floor: contents.floors[0]! };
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
