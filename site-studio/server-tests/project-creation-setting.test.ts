import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import type { Installation } from "../server/installation/Installation";
import { mayCreateProject, type Admitted, type GateInput } from "../server/installation/gate";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { gateAccountOn, gateAdministrator, gateInputFor, get, post, refusalOf, type GateBrowser, type Installed } from "./signin-helpers";

// Projects created by standard users (story 1.15, spec 4; D-7, D-8, D-11; criteria 8 and 13; deferred
// I1, I12, I14, I15, I17). `projectCreate` is person only; the gate refuses a standard account
// `administrator_only` while the setting is off, in its deciding step, and the list's `canCreate`
// answers the same rule (`mayCreateProject`). A standard creator becomes the project's Editor through
// a membership row written in the creating step, which writes no entry of its own; the one
// `project_created` entry says so and carries no Administrative change mark. An administrator's
// creation adds no row and stays marked. Member changes stay administrator only. Turning the setting
// off changes no project or membership. Every name and address is made up for the test; no cookie
// value is printed.

const CREATE_PATH = ROUTES.projectCreate.path;
const SETTINGS_PATH = ROUTES.settingsSignIn.path;
const MEMBER_ADD_PATH = ROUTES.projectMemberAdd.path;

type MemberRow = { project_id: string; account_id: string; role: string | null; version: number; added_by: string; added_by_name: string; added_via: string | null; added_at: number };

/** Turns creation by standard users on or off through the Sign-in save, as `admin`, keeping the other values. */
async function setCreation(admin: GateBrowser, on: boolean): Promise<void> {
  const signIn = await runInDurableObject(admin.installed.stub, (instance: Installation) => instance.settings.read().signIn);
  const response = await post(
    admin.installed.env,
    SETTINGS_PATH,
    { accountId: admin.accountId, version: signIn.version, sessionIdleMinutes: signIn.sessionIdleMinutes, invitationDays: signIn.invitationDays, standardUsersCreate: on },
    { cookies: admin.cookies },
  );
  expect(response.status, await response.clone().text()).toBe(200);
}

function create(who: GateBrowser, name: string): Promise<Response> {
  return post(who.installed.env, CREATE_PATH, { accountId: who.accountId, name, scopeName: "Initial design" }, { cookies: who.cookies });
}

async function created(who: GateBrowser, name: string): Promise<string> {
  const response = await create(who, name);
  expect(response.status, await response.clone().text()).toBe(200);
  return ((await response.json()) as { project: { id: string } }).project.id;
}

async function refused(response: Response, code: string): Promise<void> {
  expect(response.status).toBe(REFUSALS[code as keyof typeof REFUSALS].status);
  expect((await refusalOf(response, [])).code).toBe(code);
}

async function listOf(who: GateBrowser): Promise<{ canCreate: boolean; projects: { id: string; name: string; role: string }[] }> {
  const response = await get(who.installed.env, ROUTES.projects.path, { cookies: who.cookies });
  expect(response.status).toBe(200);
  return (await response.json()) as { canCreate: boolean; projects: { id: string; name: string; role: string }[] };
}

function addMember(who: GateBrowser, projectId: string, memberId: string, role: "editor" | "viewer" = "viewer"): Promise<Response> {
  return post(who.installed.env, MEMBER_ADD_PATH, { accountId: who.accountId, projectId, memberId, role }, { cookies: who.cookies });
}

/** Every membership row, sorted. */
function memberRows(installed: Installed): Promise<MemberRow[]> {
  return runInDurableObject(installed.stub, (_instance, state) =>
    state.storage.sql.exec<MemberRow>(`SELECT * FROM ${PROJECT_MEMBERS_TABLE} ORDER BY project_id, account_id`).toArray(),
  );
}

/** Every project and membership row, as text, for "unchanged". */
function projectsAndMembers(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) =>
    JSON.stringify([
      state.storage.sql.exec(`SELECT * FROM ${PROJECTS_TABLE} ORDER BY id`).toArray(),
      state.storage.sql.exec(`SELECT * FROM ${PROJECT_MEMBERS_TABLE} ORDER BY project_id, account_id`).toArray(),
    ]),
  );
}

function entriesOf(installed: Installed): Promise<ActivityEntry[]> {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
}

/** The entries written after `before`, oldest first. */
async function since(installed: Installed, before: ActivityEntry[]): Promise<ActivityEntry[]> {
  const known = new Set(before.map((entry) => entry.id));
  return (await entriesOf(installed)).filter((entry) => !known.has(entry.id)).reverse();
}

const plainTime = (value: string) => `<${value}>`;

/** The gate's decision for `gate`, inside the object: the admitted answer or the refusal's code. */
function decided(installed: Installed, gate: GateInput): Promise<{ ok: true; admitted: Admitted } | { ok: false; code: string }> {
  return runInDurableObject(installed.stub, async (instance: Installation) => {
    const caller = await instance.gate.identify(gate);
    try {
      return { ok: true as const, admitted: instance.gate.decide(caller, Date.now(), [gate.route]) };
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      if (typeof code === "string") return { ok: false as const, code };
      throw error;
    }
  });
}

describe("the rule (D-7)", () => {
  it("mayCreateProject: an administrator always; a standard account only while the setting is on", () => {
    expect(mayCreateProject("administrator", false)).toBe(true);
    expect(mayCreateProject("administrator", true)).toBe(true);
    expect(mayCreateProject("standard", false)).toBe(false);
    expect(mayCreateProject("standard", true)).toBe(true);
  });

  it("projectCreate is person only, still bound to the page's account and counted as use", () => {
    expect(ROUTES.projectCreate.class).toBe("personOnly");
    expect(ROUTES.projectCreate.bindsAccount).toBe(true);
    expect(ROUTES.projectCreate.countsAsUse).toBe(true);
    // Member changes stay administrator only (D-8).
    for (const id of ["projectMemberAdd", "projectMemberRole", "projectMemberRemove", "projectMembers"] as const) {
      expect(ROUTES[id].class, id).toBe("administratorOnly");
    }
  });
});

describe("projects created by standard users (criteria 8, 13)", { timeout: 120_000 }, () => {
  it("Off (default): a standard user's list answers canCreate false and their create is refused administrator_only, writing nothing and no entry", async () => {
    const admin = await gateAdministrator("creation:off");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    expect(await listOf(sam)).toEqual({ canCreate: false, projects: [], projectsTruncated: false });
    const before = await projectsAndMembers(admin.installed);
    const log = await entriesOf(admin.installed);
    await refused(await create(sam, "Head office"), "administrator_only");
    expect(await projectsAndMembers(admin.installed)).toBe(before);
    expect(await since(admin.installed, log)).toEqual([]);
    // The gate decides it, after the page binding: a standard page showing another account is account_changed.
    const other = await post(admin.installed.env, CREATE_PATH, { accountId: admin.accountId, name: "Head office", scopeName: "Initial design" }, { cookies: sam.cookies });
    await refused(other, "account_changed");
    expect(await decided(admin.installed, gateInputFor("projectCreate", sam.cookies, { account: sam.accountId }))).toEqual({ ok: false, code: "administrator_only" });
  });

  it("On (criterion 8): canCreate true; the create succeeds with an Editor row; the list answers it as editor; exactly one unmarked entry naming the Editor", async () => {
    const admin = await gateAdministrator("creation:on");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    await setCreation(admin, true);
    expect(await listOf(sam)).toEqual({ canCreate: true, projects: [], projectsTruncated: false });
    const log = await entriesOf(admin.installed);
    const startedAt = Date.now();
    const id = await created(sam, "  Sam's site  ");
    const rows = await memberRows(admin.installed);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ project_id: id, account_id: sam.accountId, role: "editor", version: 1, added_by: sam.accountId, added_by_name: "Sam Standard", added_via: null });
    const project = await runInDurableObject(admin.installed.stub, (_instance, state) =>
      state.storage.sql.exec<Record<string, string | number>>(`SELECT * FROM ${PROJECTS_TABLE} WHERE id = ?`, id).one(),
    );
    expect(project.created_by).toBe(sam.accountId);
    // The first work scope is the creator's too (story 2.1: E01-REQ-02, 03).
    expect(project).toMatchObject({
      scope_name: "Initial design",
      scope_state: "in_progress",
      scope_started_by: sam.accountId,
      scope_started_by_name: "Sam Standard",
      scope_started_at: project.created_at,
      last_activity_at: project.created_at,
    });
    // The row is written at the creation's deciding time.
    expect(rows[0]!.added_at).toBe(project.created_at);
    expect(project.created_at).toBeGreaterThanOrEqual(startedAt);
    const list = await listOf(sam);
    expect(list.canCreate).toBe(true);
    expect(list.projects).toEqual([expect.objectContaining({ id, name: "Sam's site", role: "editor" })]);
    const written = await since(admin.installed, log);
    expect(written.map((entry) => entry.kind)).toEqual(["project_created"]);
    expect(written[0]).toMatchObject({ project: { id, name: "Sam's site" }, detail: { creatorMadeEditor: true } });
    expect(written[0]!.actor).toMatchObject({ kind: "account", id: sam.accountId, name: "Sam Standard", email: "sam@acme.test" });
    expect(marksOf(written[0]!)).toEqual([]);
    expect(describeEntry(written[0]!, plainTime)).toEqual({ who: "Sam Standard", what: "Project created", detail: "Project: Sam's site. The creator became its Editor." });
  });

  it("Cannot add members (criterion 8), Editor works: the creator is refused a member add administrator_only and is admitted to their project as Editor", async () => {
    const admin = await gateAdministrator("creation:editor");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const tess = await gateAccountOn(admin.installed, { email: "tess@acme.test", name: "Tess Teammate" });
    await setCreation(admin, true);
    const id = await created(sam, "Sam's site");
    const before = await projectsAndMembers(admin.installed);
    const log = await entriesOf(admin.installed);
    await refused(await addMember(sam, id, tess.accountId), "administrator_only");
    expect(await projectsAndMembers(admin.installed)).toBe(before);
    expect(await since(admin.installed, log)).toEqual([]);
    // The project's record reads for them, and a draft change is admitted as Editor.
    const record = await get(admin.installed.env, `${ROUTES.project.path}?id=${encodeURIComponent(id)}`, { cookies: sam.cookies });
    expect(record.status).toBe(200);
    for (const route of ["project", "testProjectChange"]) {
      const decision = await decided(admin.installed, gateInputFor(route, sam.cookies, { project: id, account: route === "testProjectChange" ? sam.accountId : null }));
      expect(decision.ok, route).toBe(true);
      if (decision.ok) {
        expect(decision.admitted.membership, route).toBe("editor");
        expect(decision.admitted.membershipRow, route).toBe("editor");
      }
    }
    // Not a member of another standard user's project.
    expect(await decided(admin.installed, gateInputFor("project", tess.cookies, { project: id }))).toEqual({ ok: false, code: "project_not_found" });
  });

  it("Administrator: creates with the setting off or on, adding no membership row, the entry marked Administrative change", async () => {
    const admin = await gateAdministrator("creation:admin");
    expect((await listOf(admin)).canCreate).toBe(true);
    for (const on of [false, true]) {
      if (on) await setCreation(admin, true);
      const log = await entriesOf(admin.installed);
      const id = await created(admin, on ? "Plant on" : "Plant off");
      expect(await memberRows(admin.installed)).toEqual([]);
      const written = await since(admin.installed, log);
      expect(written.map((entry) => entry.kind)).toEqual(["project_created"]);
      expect(written[0]).toMatchObject({ project: { id }, detail: { viaAdministration: true } });
      expect(written[0]!.detail).not.toHaveProperty("creatorMadeEditor");
      expect(marksOf(written[0]!)).toEqual(["administrative"]);
      expect(describeEntry(written[0]!, plainTime).detail).toBe(`Project: ${on ? "Plant on" : "Plant off"}.`);
    }
  });

  it("Turned off (criterion 13): every project, Editor row and member is unchanged; the creators still open theirs as Editor; a new create is refused administrator_only", async () => {
    const admin = await gateAdministrator("creation:turned-off");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const una = await gateAccountOn(admin.installed, { email: "una@acme.test", name: "Una Standard" });
    const vic = await gateAccountOn(admin.installed, { email: "vic@acme.test", name: "Vic Viewer" });
    await setCreation(admin, true);
    const samsProject = await created(sam, "Sam's site");
    const unasProject = await created(una, "Una's site");
    // Members added by an administrator.
    expect((await addMember(admin, samsProject, vic.accountId, "viewer")).status).toBe(200);
    expect((await addMember(admin, unasProject, vic.accountId, "editor")).status).toBe(200);
    expect((await addMember(admin, unasProject, sam.accountId, "viewer")).status).toBe(200);
    const before = await projectsAndMembers(admin.installed);
    await setCreation(admin, false);
    expect(await projectsAndMembers(admin.installed)).toBe(before);
    for (const [who, own] of [[sam, samsProject], [una, unasProject]] as const) {
      const decision = await decided(admin.installed, gateInputFor("testProjectChange", who.cookies, { project: own, account: who.accountId }));
      expect(decision.ok && decision.admitted.membership, who.name).toBe("editor");
      const list = await listOf(who);
      expect(list.canCreate, who.name).toBe(false);
      expect(list.projects.find((project) => project.id === own)?.role, who.name).toBe("editor");
    }
    expect((await listOf(vic)).projects.map((project) => [project.id, project.role]).sort()).toEqual([[samsProject, "viewer"], [unasProject, "editor"]].sort());
    const log = await entriesOf(admin.installed);
    await refused(await create(sam, "Another site"), "administrator_only");
    expect(await projectsAndMembers(admin.installed)).toBe(before);
    expect(await since(admin.installed, log)).toEqual([]);
  });

  it("Turned off meanwhile: a list read with the setting on, then the setting turned off, then the create: refused administrator_only", async () => {
    const admin = await gateAdministrator("creation:meanwhile");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    await setCreation(admin, true);
    expect((await listOf(sam)).canCreate).toBe(true);
    await setCreation(admin, false);
    await refused(await create(sam, "Head office"), "administrator_only");
    expect((await listOf(sam)).canCreate).toBe(false);
  });

  it("Demoted (I15): an administrator demoted while the setting is on still creates, as a standard user, and becomes its Editor", async () => {
    const admin = await gateAdministrator("creation:demoted");
    const ada = await gateAccountOn(admin.installed, { email: "ada@acme.test", name: "Ada Admin", role: "administrator" });
    await setCreation(admin, true);
    await runInDurableObject(admin.installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET role = 'standard' WHERE id = ?`, ada.accountId));
    expect((await listOf(ada)).canCreate).toBe(true);
    const log = await entriesOf(admin.installed);
    const id = await created(ada, "Ada's site");
    expect(await memberRows(admin.installed)).toEqual([expect.objectContaining({ project_id: id, account_id: ada.accountId, role: "editor", version: 1 })]);
    const written = await since(admin.installed, log);
    expect(written).toHaveLength(1);
    expect(marksOf(written[0]!)).toEqual([]);
    expect(written[0]!.detail).toEqual({ creatorMadeEditor: true });
    // With the setting off again, the demoted administrator is refused as any standard user.
    await setCreation(admin, false);
    await refused(await create(ada, "Ada's second site"), "administrator_only");
  });
});
