import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { TEST_ROUTES } from "../shared/testRoutes";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import {
  gateAccountOn,
  gateAdministrator,
  get,
  post,
  projectCreatedBy,
  refusalOf,
  signedIn,
  signIn,
  signOut,
  GATE_PASSWORD,
  type GateBrowser,
  type Installed,
  type Wrap,
  operationIdAt,
} from "./signin-helpers";

// The membership functions through the router (story 1.8, spec 3; D-1, D-3, D-8, D-9, D-10): the
// members read, add, role change and removal, each administrator only with the project in
// `projectId`; the changes bound to the page's account and versioned (standing rule 1). Criteria 3,
// 6 and 14, supporting criterion 7 (the adder from the gate's actor, name at the time), and
// deferred-intake rows 1, 11 (a change never retried after a bare reset) and 55 (a base version on
// every change). Every value is made up for the test.

const MEMBERS_PATH = ROUTES.projectMembers.path;
const ADD_PATH = ROUTES.projectMemberAdd.path;
const ROLE_PATH = ROUTES.projectMemberRole.path;
const REMOVE_PATH = ROUTES.projectMemberRemove.path;
const TEST_CHANGE_PATH = TEST_ROUTES!.testProjectChange.path;
const TEST_READ_PATH = TEST_ROUTES!.testProjectRead.path;

type Role = "editor" | "viewer";

function members(who: GateBrowser, projectId: string, cookies = who.cookies) {
  return get(who.installed.env, `${MEMBERS_PATH}?projectId=${encodeURIComponent(projectId)}`, { cookies });
}

function add(who: GateBrowser, projectId: string, memberId: string, role: Role, options: { accountId?: string; cookies?: Record<string, string> } = {}) {
  return post(who.installed.env, ADD_PATH, { accountId: options.accountId ?? who.accountId, projectId, memberId, role }, { cookies: options.cookies ?? who.cookies });
}

function setRole(
  who: GateBrowser,
  projectId: string,
  memberId: string,
  role: Role,
  version: number,
  options: { accountId?: string; cookies?: Record<string, string> } = {},
) {
  return post(who.installed.env, ROLE_PATH, { accountId: options.accountId ?? who.accountId, projectId, memberId, role, version }, { cookies: options.cookies ?? who.cookies });
}

function remove(who: GateBrowser, projectId: string, memberId: string, version: number, options: { accountId?: string; cookies?: Record<string, string> } = {}) {
  return post(who.installed.env, REMOVE_PATH, { accountId: options.accountId ?? who.accountId, projectId, memberId, version }, { cookies: options.cookies ?? who.cookies });
}

/** The status and refusal code of a reply, or its status and body when it answered. */
async function answer(response: Response): Promise<{ status: number; code?: string; body?: unknown }> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  return { status: response.status, code: (await refusalOf(response, [])).code };
}

/** Every membership row of the installation, as stored. */
function memberRows(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${PROJECT_MEMBERS_TABLE} ORDER BY 1, 2`).toArray()));
}

/** One stored membership row. */
function rowOf(installed: Installed, projectId: string, accountId: string) {
  return runInDurableObject(
    installed.stub,
    (_instance, state) =>
      state.storage.sql
        .exec<{ role: string | null; version: number; added_by: string; added_by_name: string; added_via: string | null; added_at: number }>(
          `SELECT role, version, added_by, added_by_name, added_via, added_at FROM ${PROJECT_MEMBERS_TABLE} WHERE project_id = ? AND account_id = ?`,
          projectId,
          accountId,
        )
        .toArray()[0] ?? null,
  );
}

function rename(who: GateBrowser, name: string) {
  return post(who.installed.env, ROUTES.accountName.path, { accountId: who.accountId, name }, { cookies: who.cookies });
}

interface Cast {
  admin: GateBrowser;
  /** A standard account that is no member of P. */
  sam: GateBrowser;
  /** A Viewer of P, added through the route. */
  vera: GateBrowser;
  /** An Editor of P, added through the route. */
  eddie: GateBrowser;
  p: string;
}

let cast: Cast;

beforeAll(async () => {
  const admin = await gateAdministrator("membership-routes");
  const { installed } = admin;
  const sam = await gateAccountOn(installed, { email: "sam@acme.test", name: "Sam Standard" });
  const vera = await gateAccountOn(installed, { email: "vera@acme.test", name: "Vera Viewer" });
  const eddie = await gateAccountOn(installed, { email: "eddie@acme.test", name: "Eddie Editor" });
  const p = await projectCreatedBy(admin, "Head office");
  expect((await add(admin, p, vera.accountId, "viewer")).status).toBe(200);
  expect((await add(admin, p, eddie.accountId, "editor")).status).toBe(200);
  cast = { admin, sam, vera, eddie, p };
}, 120_000);

describe("the membership functions (story 1.8, criterion 3)", { timeout: 120_000 }, () => {
  it("an administrator adds a user as Viewer and another as Editor, changes a role and removes a user; each answers the member and its version", async () => {
    const { admin } = cast;
    const project = await projectCreatedBy(admin, "Criterion 3");
    const first = await gateAccountOn(admin.installed, { email: "first@acme.test", name: "First Person" });
    const second = await gateAccountOn(admin.installed, { email: "second@acme.test", name: "Second Person" });

    const before = Date.now();
    expect(await answer(await add(admin, project, first.accountId, "viewer"))).toEqual({
      status: 200,
      body: { member: { accountId: first.accountId, name: "First Person", email: "first@acme.test", role: "viewer", version: 1 } },
    });
    const after = Date.now();
    const added = await rowOf(admin.installed, project, first.accountId);
    expect(added).toMatchObject({ role: "viewer", version: 1, added_by: admin.accountId, added_by_name: "Dana Admin", added_via: null });
    expect(added!.added_at).toBeGreaterThanOrEqual(before);
    expect(added!.added_at).toBeLessThanOrEqual(after);
    expect(await answer(await add(admin, project, second.accountId, "editor"))).toMatchObject({ status: 200, body: { member: { role: "editor", version: 1 } } });

    // Viewer to Editor with version 1: version 2.
    expect(await answer(await setRole(admin, project, first.accountId, "editor", 1))).toEqual({
      status: 200,
      body: { member: { accountId: first.accountId, name: "First Person", email: "first@acme.test", role: "editor", version: 2 } },
    });
    // The same role again with version 2: success, version kept, nothing written.
    const rows = await memberRows(admin.installed);
    expect(await answer(await setRole(admin, project, first.accountId, "editor", 2))).toMatchObject({ status: 200, body: { member: { role: "editor", version: 2 } } });
    expect(await memberRows(admin.installed)).toBe(rows);
    // A role change keeps who added the member and when.
    expect(await rowOf(admin.installed, project, first.accountId)).toEqual({ ...added, role: "editor", version: 2 });

    // Removed with the current version: the row stays with no role and the next version.
    expect(await answer(await remove(admin, project, first.accountId, 2))).toEqual({ status: 200, body: { removed: true } });
    expect(await rowOf(admin.installed, project, first.accountId)).toMatchObject({ role: null, version: 3 });

    // The members read shows only the one with a role.
    const listed = (await answer(await members(admin, project))).body as { members: { accountId: string; role: string; version: number; addedAt: string }[] };
    expect(listed.members.map((member) => [member.accountId, member.role, member.version])).toEqual([[second.accountId, "editor", 1]]);
    expect(Date.parse(listed.members[0]!.addedAt)).toBe((await rowOf(admin.installed, project, second.accountId))!.added_at);
    // The read's whole member (story 1.9, D-7: `active` added): an active account is `active: true`.
    expect(listed.members).toEqual([
      { accountId: second.accountId, name: "Second Person", email: "second@acme.test", role: "editor", version: 1, addedAt: listed.members[0]!.addedAt, active: true },
    ]);
  });

  it("reads the members with a role, each with the current name and email, sorted by name with story 1.7's collator, then by email", async () => {
    const { admin } = cast;
    const project = await projectCreatedBy(admin, "Sorted");
    const people = [
      { email: "zoe@acme.test", name: "Zoe Zed" },
      { email: "eve@acme.test", name: "Eve Stone" },
      { email: "emile@acme.test", name: "Émile Roux" },
      { email: "anna2@acme.test", name: "Anna Able" },
      { email: "anna1@acme.test", name: "anna Able" },
      { email: "gone@acme.test", name: "Aaron Gone" },
    ];
    const accounts: GateBrowser[] = [];
    for (const person of people) accounts.push(await gateAccountOn(admin.installed, person));
    for (const account of accounts) expect((await add(admin, project, account.accountId, "viewer")).status).toBe(200);
    // A removed member is no member: not listed.
    expect((await remove(admin, project, accounts[5]!.accountId, 1)).status).toBe(200);

    const names = async () => ((await answer(await members(admin, project))).body as { members: { name: string; email: string }[] }).members.map((member) => [member.name, member.email]);
    // Letter case ignored (the two Annas tie and their emails decide), accents not: "Émile" before "Eve".
    expect(await names()).toEqual([
      ["anna Able", "anna1@acme.test"],
      ["Anna Able", "anna2@acme.test"],
      ["Émile Roux", "emile@acme.test"],
      ["Eve Stone", "eve@acme.test"],
      ["Zoe Zed", "zoe@acme.test"],
    ]);
    // The current name, not the name when added.
    expect((await rename(accounts[0]!, "Abe Zed")).status).toBe(200);
    expect((await names())[0]).toEqual(["Abe Zed", "zoe@acme.test"]);
  });

  it("refuses member_exists for a member with a role and account_not_found for an unknown account, writing nothing", async () => {
    const { admin, vera, p } = cast;
    const before = await memberRows(admin.installed);
    expect(await answer(await add(admin, p, vera.accountId, "editor"))).toEqual({ status: 409, code: "member_exists" });
    expect(await answer(await add(admin, p, crypto.randomUUID(), "viewer"))).toEqual({ status: 404, code: "account_not_found" });
    expect(await memberRows(admin.installed)).toBe(before);
    for (const code of ["member_exists", "account_not_found"] as const) {
      const response = code === "member_exists" ? await add(admin, p, vera.accountId, "viewer") : await add(admin, p, "no-such-account", "viewer");
      expect(await refusalOf(response, [])).toEqual({ code, message: REFUSALS[code].message });
    }
  });

  it("refuses membership_changed, writing nothing, for a change with an out-of-date version, on a removed row and on no row (row 55)", async () => {
    const { admin } = cast;
    const project = await projectCreatedBy(admin, "Stale");
    const person = await gateAccountOn(admin.installed, { email: "stale@acme.test", name: "Stale Page" });
    const gone = await gateAccountOn(admin.installed, { email: "gone-stale@acme.test", name: "Gone Stale" });
    const never = await gateAccountOn(admin.installed, { email: "never@acme.test", name: "Never Added" });
    expect((await add(admin, project, person.accountId, "viewer")).status).toBe(200);
    expect((await setRole(admin, project, person.accountId, "editor", 1)).status).toBe(200);
    expect((await add(admin, project, gone.accountId, "viewer")).status).toBe(200);
    expect((await remove(admin, project, gone.accountId, 1)).status).toBe(200);

    const before = await memberRows(admin.installed);
    const refusals = [
      // Version 1 after it became 2.
      await setRole(admin, project, person.accountId, "viewer", 1),
      await remove(admin, project, person.accountId, 1),
      await setRole(admin, project, person.accountId, "viewer", 3),
      // A removed row, with its current version or the one before.
      await setRole(admin, project, gone.accountId, "editor", 2),
      await remove(admin, project, gone.accountId, 2),
      await remove(admin, project, gone.accountId, 1),
      // No row.
      await setRole(admin, project, never.accountId, "editor", 1),
      await remove(admin, project, never.accountId, 1),
      await setRole(admin, project, crypto.randomUUID(), "editor", 1),
    ];
    for (const response of refusals) {
      expect(response.status).toBe(409);
      expect(await refusalOf(response, [])).toEqual({ code: "membership_changed", message: REFUSALS.membership_changed.message });
    }
    expect(await memberRows(admin.installed)).toBe(before);
    // A version that is not a positive whole number is not valid input.
    for (const version of [0, -1, 1.5, "2"]) {
      const response = await post(admin.installed.env, ROLE_PATH, { accountId: admin.accountId, projectId: project, memberId: person.accountId, role: "viewer", version }, { cookies: admin.cookies });
      expect((await answer(response)).code, String(version)).toBe("invalid_input");
    }
    // A role other than Editor or Viewer is not valid input.
    for (const role of ["owner", "administrator", null]) {
      const response = await post(admin.installed.env, ADD_PATH, { accountId: admin.accountId, projectId: project, memberId: never.accountId, role }, { cookies: admin.cookies });
      expect((await answer(response)).code, String(role)).toBe("invalid_input");
    }
    expect(await memberRows(admin.installed)).toBe(before);
  });

  it("reuses a removed row with the next version on an add, and refuses a change from a page holding a version from before the removal", async () => {
    const { admin } = cast;
    const second = await gateAccountOn(admin.installed, { email: "ada@acme.test", name: "Ada Admin", role: "administrator" });
    const project = await projectCreatedBy(admin, "Re-added");
    const person = await gateAccountOn(admin.installed, { email: "back@acme.test", name: "Back Again" });
    expect((await add(admin, project, person.accountId, "editor")).status).toBe(200);
    // Version 1 is what a page read before the removal.
    expect((await remove(admin, project, person.accountId, 1)).status).toBe(200);
    const before = Date.now();
    expect(await answer(await add(second, project, person.accountId, "viewer"))).toMatchObject({ status: 200, body: { member: { role: "viewer", version: 3 } } });
    // Reused: one row, with the second adder and the new time.
    const row = await rowOf(admin.installed, project, person.accountId);
    expect(row).toMatchObject({ role: "viewer", version: 3, added_by: second.accountId, added_by_name: "Ada Admin", added_via: null });
    expect(row!.added_at).toBeGreaterThanOrEqual(before);
    const rows = await memberRows(admin.installed);
    expect(await answer(await setRole(admin, project, person.accountId, "editor", 1))).toEqual({ status: 409, code: "membership_changed" });
    expect(await answer(await remove(admin, project, person.accountId, 1))).toEqual({ status: 409, code: "membership_changed" });
    expect(await memberRows(admin.installed)).toBe(rows);
    expect(await answer(await setRole(admin, project, person.accountId, "editor", 3))).toMatchObject({ status: 200, body: { member: { version: 4 } } });
  });
});

function setActive(admin: GateBrowser, path: string, userId: string, version: number) {
  return post(admin.installed.env, path, { accountId: admin.accountId, userId, version }, { cookies: admin.cookies });
}

describe("a deactivated account (story 1.9, spec 3; D-7, deferred row A4)", { timeout: 300_000 }, () => {
  it("refuses adding a deactivated account 409 account_deactivated with its message, before member_exists, writing nothing", async () => {
    const { admin } = cast;
    const p = await projectCreatedBy(admin, "Deactivated adds");
    const dee = await gateAccountOn(admin.installed, { email: "dee@acme.test", name: "Dee Deactivated" });
    const mo = await gateAccountOn(admin.installed, { email: "mo@acme.test", name: "Mo Member" });
    expect((await add(admin, p, mo.accountId, "viewer")).status).toBe(200);
    expect((await setActive(admin, ROUTES.accountDeactivate.path, dee.accountId, 1)).status).toBe(200);
    expect((await setActive(admin, ROUTES.accountDeactivate.path, mo.accountId, 1)).status).toBe(200);
    const before = await memberRows(admin.installed);
    for (const [label, memberId] of [
      ["never a member", dee.accountId],
      ["a member already", mo.accountId],
    ] as const) {
      for (const role of ["editor", "viewer"] as const) {
        const response = await add(admin, p, memberId, role);
        expect(response.status, `${label} as ${role}`).toBe(409);
        expect(await refusalOf(response, [])).toEqual({ code: "account_deactivated", message: REFUSALS.account_deactivated.message });
      }
    }
    expect(REFUSALS.account_deactivated).toEqual({ status: 409, message: "This account is deactivated. Reactivate it first. Nothing was changed." });
    expect(await memberRows(admin.installed)).toBe(before);
    // Reactivated, the never-added account can be added.
    expect((await setActive(admin, ROUTES.accountReactivate.path, dee.accountId, 2)).status).toBe(200);
    expect(await answer(await add(admin, p, dee.accountId, "viewer"))).toMatchObject({ status: 200, body: { member: { accountId: dee.accountId, version: 1 } } });
  });

  it("keeps an existing member's row through deactivation and reactivation; the read shows the member active: false, then true; reactivated, the person reads the project again", async () => {
    const { admin } = cast;
    const project = await projectCreatedBy(admin, "Kept rows");
    const ed = await gateAccountOn(admin.installed, { email: "ed@acme.test", name: "Ed Viewer" });
    const al = await gateAccountOn(admin.installed, { email: "al@acme.test", name: "Al Active" });
    expect((await add(admin, project, ed.accountId, "viewer")).status).toBe(200);
    expect((await add(admin, project, al.accountId, "editor")).status).toBe(200);
    const read = async () =>
      ((await answer(await members(admin, project))).body as { members: { accountId: string; role: string; version: number; active: boolean }[] }).members.map(
        (member) => [member.accountId, member.role, member.version, member.active],
      );
    const rows = await memberRows(admin.installed);
    expect(await read()).toEqual([
      [al.accountId, "editor", 1, true],
      [ed.accountId, "viewer", 1, true],
    ]);

    expect((await setActive(admin, ROUTES.accountDeactivate.path, ed.accountId, 1)).status).toBe(200);
    expect(await memberRows(admin.installed)).toBe(rows);
    // While deactivated, Ed's old session is refused and he cannot sign in.
    expect(await answer(await get(admin.installed.env, `${TEST_READ_PATH}?projectId=${project}`, { cookies: ed.cookies }))).toEqual({ status: 403, code: "access_changed" });
    expect((await signIn(admin.installed.env, ed.email, GATE_PASSWORD)).status).toBe(401);
    expect(await read()).toEqual([
      [al.accountId, "editor", 1, true],
      [ed.accountId, "viewer", 1, false],
    ]);

    expect((await setActive(admin, ROUTES.accountReactivate.path, ed.accountId, 2)).status).toBe(200);
    expect(await memberRows(admin.installed)).toBe(rows);
    expect(await read()).toEqual([
      [al.accountId, "editor", 1, true],
      [ed.accountId, "viewer", 1, true],
    ]);
    // Signed in again with the same password, Ed reads the project as its Viewer, and still cannot change it.
    const cookies = await signedIn(admin.installed.env, ed.email, GATE_PASSWORD);
    expect((await get(admin.installed.env, `${TEST_READ_PATH}?projectId=${project}`, { cookies })).status).toBe(200);
    expect(await answer(await post(admin.installed.env, TEST_CHANGE_PATH, { accountId: ed.accountId, projectId: project, operationId: operationIdAt() }, { cookies }))).toEqual({ status: 403, code: "access_changed" });
  });

  it("changes the role of an inactive member and removes one, given the version, as for an active member", async () => {
    const { admin } = cast;
    const project = await projectCreatedBy(admin, "Inactive changes");
    const ina = await gateAccountOn(admin.installed, { email: "ina@acme.test", name: "Ina Inactive" });
    expect((await add(admin, project, ina.accountId, "viewer")).status).toBe(200);
    expect((await setActive(admin, ROUTES.accountDeactivate.path, ina.accountId, 1)).status).toBe(200);
    expect(await answer(await setRole(admin, project, ina.accountId, "editor", 1))).toEqual({
      status: 200,
      body: { member: { accountId: ina.accountId, name: "Ina Inactive", email: "ina@acme.test", role: "editor", version: 2 } },
    });
    // An out-of-date version is still membership_changed.
    expect(await answer(await remove(admin, project, ina.accountId, 1))).toEqual({ status: 409, code: "membership_changed" });
    expect(await answer(await remove(admin, project, ina.accountId, 2))).toEqual({ status: 200, body: { removed: true } });
    expect(await rowOf(admin.installed, project, ina.accountId)).toMatchObject({ role: null, version: 3 });
  });
});

describe("who added a member (story 1.8, supporting criterion 7; D-8)", { timeout: 120_000 }, () => {
  it("records the adder from the gate's actor, with the name at the time; a later rename leaves it, and the next add records the new name", async () => {
    const admin = await gateAdministrator("membership-adder", undefined, { name: "Dana Before" });
    const project = await projectCreatedBy(admin);
    const first = await gateAccountOn(admin.installed, { email: "one@acme.test", name: "One" });
    const second = await gateAccountOn(admin.installed, { email: "two@acme.test", name: "Two" });
    expect((await add(admin, project, first.accountId, "viewer")).status).toBe(200);
    expect((await rename(admin, "Dana After")).status).toBe(200);
    expect((await add(admin, project, second.accountId, "viewer")).status).toBe(200);
    expect(await rowOf(admin.installed, project, first.accountId)).toMatchObject({ added_by: admin.accountId, added_by_name: "Dana Before", added_via: null });
    expect(await rowOf(admin.installed, project, second.accountId)).toMatchObject({ added_by: admin.accountId, added_by_name: "Dana After", added_via: null });
  });

  it("takes no adder from the body: an input naming one is not valid, and nothing is written", async () => {
    const { admin, sam, p } = cast;
    const before = await memberRows(admin.installed);
    for (const extra of [{ addedBy: sam.accountId }, { actor: { accountId: sam.accountId, name: "Sam Standard" } }, { via: "token" }]) {
      const response = await post(admin.installed.env, ADD_PATH, { accountId: admin.accountId, projectId: p, memberId: sam.accountId, role: "viewer", ...extra }, { cookies: admin.cookies });
      expect((await answer(response)).code).toBe("invalid_input");
    }
    expect(await memberRows(admin.installed)).toBe(before);
  });
});

describe("the next request (story 1.8, criterion 6)", { timeout: 120_000 }, () => {
  it("a role change decides that person's very next request through the gate, and a removal the one after it", async () => {
    const { admin } = cast;
    const project = await projectCreatedBy(admin, "Next request");
    const editor = await gateAccountOn(admin.installed, { email: "next@acme.test", name: "Nell Next" });
    expect((await add(admin, project, editor.accountId, "editor")).status).toBe(200);
    const testChange = () => post(editor.installed.env, TEST_CHANGE_PATH, { accountId: editor.accountId, projectId: project, operationId: operationIdAt() }, { cookies: editor.cookies });
    const testRead = () => get(editor.installed.env, `${TEST_READ_PATH}?projectId=${project}`, { cookies: editor.cookies });

    expect((await testChange()).status).toBe(200);
    expect((await setRole(admin, project, editor.accountId, "viewer", 1)).status).toBe(200);
    expect(await answer(await testChange())).toEqual({ status: 403, code: "access_changed" });
    expect((await setRole(admin, project, editor.accountId, "editor", 2)).status).toBe(200);
    expect((await testChange()).status).toBe(200);
    expect((await testRead()).status).toBe(200);
    expect((await remove(admin, project, editor.accountId, 3)).status).toBe(200);
    expect(await answer(await testRead())).toEqual({ status: 404, code: "project_not_found" });
    expect(await answer(await testChange())).toEqual({ status: 403, code: "access_changed" });
  });
});

describe("the removal's summary (story 1.19, build 14)", () => {
  it("says what the removal does to an access token that names the project, as wording.md gives it", () => {
    expect(ROUTES.projectMemberRemove.summary).toBe(
      "Removes a member from a project, given the version the page read, for a signed-in administrator and the account the page " +
        "shows. An access token of that account that names the project loses it for good.",
    );
  });
});

describe("the membership functions refused (story 1.8, criterion 14, D-3, D-9)", { timeout: 300_000 }, () => {
  /** Each of the four routes, as `who`, for `projectId`, with `who`'s own page account unless said. */
  function everyRoute(who: GateBrowser, projectId: string, memberId: string, options: { accountId?: string; cookies?: Record<string, string> } = {}) {
    return {
      projectMembers: () => members(who, projectId, options.cookies ?? who.cookies),
      projectMemberAdd: () => add(who, projectId, memberId, "editor", options),
      projectMemberRole: () => setRole(who, projectId, memberId, "editor", 1, options),
      projectMemberRemove: () => remove(who, projectId, memberId, 1, options),
    };
  }

  it("refuses a standard user, a Viewer and an Editor of the project included, administrator_only on each, for the project and for an unknown id alike, writing nothing (the role before the project)", async () => {
    const { admin, sam, vera, eddie, p } = cast;
    const before = await memberRows(admin.installed);
    const unknown = crypto.randomUUID();
    for (const who of [sam, vera, eddie]) {
      for (const projectId of [p, unknown]) {
        for (const [route, call] of Object.entries(everyRoute(who, projectId, sam.accountId))) {
          expect(await answer(await call()), `${who.name} ${route} ${projectId === p ? "P" : "unknown"}`).toEqual({ status: 403, code: "administrator_only" });
        }
      }
    }
    expect(await memberRows(admin.installed)).toBe(before);
  });

  it("refuses each without a session, and with an ended one, not_signed_in 401", async () => {
    const { admin, sam, p } = cast;
    const ended = await gateAccountOn(admin.installed, { email: "ended@acme.test", name: "Ended Session", role: "administrator" });
    expect((await signOut(ended.installed.env, { cookies: ended.cookies })).status).toBe(200);
    const before = await memberRows(admin.installed);
    for (const [what, who, cookies] of [
      ["no session", admin, {}],
      ["an ended session", ended, ended.cookies],
    ] as const) {
      for (const [route, call] of Object.entries(everyRoute(who, p, sam.accountId, { cookies }))) {
        expect(await answer(await call()), `${what} ${route}`).toEqual({ status: 401, code: "not_signed_in" });
      }
    }
    expect(await memberRows(admin.installed)).toBe(before);
  });

  it("refuses a change whose page shows another account account_changed, before the role, writing nothing", async () => {
    const { admin, sam, vera, p } = cast;
    const before = await memberRows(admin.installed);
    for (const [who, other] of [
      [admin, sam],
      [sam, admin],
    ] as const) {
      const routes = everyRoute(who, p, vera.accountId, { accountId: other.accountId });
      for (const route of ["projectMemberAdd", "projectMemberRole", "projectMemberRemove"] as const) {
        expect(await answer(await routes[route]()), `${who.name} ${route}`).toEqual({ status: 409, code: "account_changed" });
      }
    }
    expect(await memberRows(admin.installed)).toBe(before);
  });

  it("refuses an administrator project_not_found for an unknown project on each, writing nothing", async () => {
    const { admin, sam } = cast;
    const before = await memberRows(admin.installed);
    for (const [route, call] of Object.entries(everyRoute(admin, crypto.randomUUID(), sam.accountId))) {
      expect(await answer(await call()), route).toEqual({ status: 404, code: "project_not_found" });
    }
    expect(await memberRows(admin.installed)).toBe(before);
  });
});

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });

/** Fails the first call to `operation` as a bare reset would, after the object answered (a committed write). */
function resetOnce(operation: string): Wrap {
  let done = false;
  return async (name, _init, send) => {
    const response = await send();
    if (name !== operation || done) return response;
    done = true;
    await response.arrayBuffer();
    throw bareReset();
  };
}

async function quietly<T>(work: () => Promise<T>): Promise<T> {
  const log = console.error;
  console.error = () => {};
  try {
    return await work();
  } finally {
    console.error = log;
  }
}

describe("a bare reset (deferred-intake rows 1 and 11)", { timeout: 300_000 }, () => {
  /** An administrator on an installation that resets once on `operation`, a project, and a person to add. */
  async function prepared(operation: string) {
    const admin = await gateAdministrator(`membership-reset-${operation}`, resetOnce(operation));
    const project = await projectCreatedBy(admin);
    const person = await gateAccountOn(admin.installed, { email: "reset@acme.test", name: "Reset Person" });
    return { admin, project, person };
  }

  it("on addProjectMember is not retried: one call, the reply says it may have been saved, and the row is added once", async () => {
    const { admin, project, person } = await prepared("addProjectMember");
    const response = await quietly(() => add(admin, project, person.accountId, "viewer"));
    expect(response.status).toBe(500);
    expect((await refusalOf(response, [])).code).toBe("may_have_been_saved");
    expect(admin.installed.calls.get("addProjectMember")).toBe(1);
    expect(await rowOf(admin.installed, project, person.accountId)).toMatchObject({ role: "viewer", version: 1 });
  });

  it("on changeProjectMemberRole is not retried: one call, and the role changed once", async () => {
    const { admin, project, person } = await prepared("changeProjectMemberRole");
    expect((await add(admin, project, person.accountId, "viewer")).status).toBe(200);
    const response = await quietly(() => setRole(admin, project, person.accountId, "editor", 1));
    expect((await refusalOf(response, [])).code).toBe("may_have_been_saved");
    expect(admin.installed.calls.get("changeProjectMemberRole")).toBe(1);
    expect(await rowOf(admin.installed, project, person.accountId)).toMatchObject({ role: "editor", version: 2 });
  });

  it("on removeProjectMember is not retried: one call, and the member removed once", async () => {
    const { admin, project, person } = await prepared("removeProjectMember");
    expect((await add(admin, project, person.accountId, "viewer")).status).toBe(200);
    const response = await quietly(() => remove(admin, project, person.accountId, 1));
    expect((await refusalOf(response, [])).code).toBe("may_have_been_saved");
    expect(admin.installed.calls.get("removeProjectMember")).toBe(1);
    expect(await rowOf(admin.installed, project, person.accountId)).toMatchObject({ role: null, version: 2 });
  });

  it("on projectMembers is retried once and the read answers", async () => {
    const { admin, project, person } = await prepared("projectMembers");
    expect((await add(admin, project, person.accountId, "viewer")).status).toBe(200);
    expect(await answer(await members(admin, project))).toMatchObject({ status: 200, body: { members: [{ accountId: person.accountId, role: "viewer" }] } });
    expect(admin.installed.calls.get("projectMembers")).toBe(2);
  });
});
