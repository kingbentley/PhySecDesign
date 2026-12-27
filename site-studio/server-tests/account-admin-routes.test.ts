import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { USERS_TABLE } from "../server/installation/setupStore";
import {
  gateAccountOn,
  gateAdministrator,
  get,
  insertMembership,
  post,
  projectCreatedBy,
  refusalOf,
  signOut,
  type GateBrowser,
  type Installed,
  type Wrap,
} from "./signin-helpers";

// The accounts read and the role change through the router (story 1.9, spec 1; D-3, D-4, D-5, D-6,
// D-12): both administrator only, the role change bound to the page's account, counted, origin-checked
// and carrying the account's version (standing rule 1). Owns criteria 6 and 8; supports criteria 1
// and 11 (the role change and the last administrator's demotion) and deferred-intake rows A2 (the
// person's own rename raises the version), B1/B2 (the role change never retried after a bare reset).
// Spec 2 adds deactivation and reactivation at the end of the file. Every value is made up for the test.

const ACCOUNTS_PATH = ROUTES.accounts.path;
const ROLE_PATH = ROUTES.accountRole.path;

type Role = "administrator" | "standard";

interface Entry {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  version: number;
}

function accounts(who: GateBrowser, cookies = who.cookies) {
  return get(who.installed.env, ACCOUNTS_PATH, { cookies });
}

function setRole(
  who: GateBrowser,
  userId: string,
  role: Role,
  version: number,
  options: { accountId?: string; cookies?: Record<string, string>; origin?: string | null; header?: string | null } = {},
) {
  return post(
    who.installed.env,
    ROLE_PATH,
    { accountId: options.accountId ?? who.accountId, userId, role, version },
    { cookies: options.cookies ?? who.cookies, origin: options.origin, header: options.header },
  );
}

/** The status and refusal code of a reply, or its status and body when it answered. */
async function answer(response: Response): Promise<{ status: number; code?: string; body?: unknown }> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  return { status: response.status, code: (await refusalOf(response, [])).code };
}

/** Every account row, as stored. */
function userRows(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${USERS_TABLE} ORDER BY id`).toArray()));
}

/** One account's role, active state and version, as stored. */
function stateOf(installed: Installed, id: string) {
  return runInDurableObject(
    installed.stub,
    (_instance, state) => state.storage.sql.exec<{ role: string; active: number; version: number }>(`SELECT role, active, version FROM ${USERS_TABLE} WHERE id = ?`, id).toArray()[0] ?? null,
  );
}

function setInactive(installed: Installed, id: string) {
  return runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`, id));
}

function rename(who: GateBrowser, name: string) {
  return post(who.installed.env, ROUTES.accountName.path, { accountId: who.accountId, name }, { cookies: who.cookies });
}

function invite(who: GateBrowser, email: string) {
  return post(who.installed.env, ROUTES.invite.path, { accountId: who.accountId, email, name: "Invited Person", role: "standard" }, { cookies: who.cookies });
}

function projects(who: GateBrowser) {
  return get(who.installed.env, ROUTES.projects.path, { cookies: who.cookies });
}

interface Cast {
  admin: GateBrowser;
  /** A second administrator, so the cast's administrator is never the last one. */
  ada: GateBrowser;
  /** A standard account that is no member of any project. */
  sam: GateBrowser;
  /** A standard account that is an Editor of P. */
  eddie: GateBrowser;
  p: string;
}

let cast: Cast;

beforeAll(async () => {
  const admin = await gateAdministrator("account-admin-routes");
  const { installed } = admin;
  const ada = await gateAccountOn(installed, { email: "ada@acme.test", name: "Ada Admin", role: "administrator" });
  const sam = await gateAccountOn(installed, { email: "sam@acme.test", name: "Sam Standard" });
  const eddie = await gateAccountOn(installed, { email: "eddie@acme.test", name: "Eddie Editor" });
  const p = await projectCreatedBy(admin, "Head office");
  await insertMembership(installed, { projectId: p, accountId: eddie.accountId, role: "editor" });
  cast = { admin, ada, sam, eddie, p };
}, 120_000);

describe("the accounts read (story 1.9, D-4)", { timeout: 120_000 }, () => {
  it("answers every account, deactivated included, with its id, name, email, role, active state and version, sorted by name with story 1.7's collator, then by email", async () => {
    const admin = await gateAdministrator("account-admin-read", undefined, { name: "Dana Admin" });
    const people = [
      { email: "zoe@acme.test", name: "Zoe Zed" },
      { email: "eve@acme.test", name: "Eve Stone" },
      { email: "emile@acme.test", name: "Émile Roux" },
      { email: "anna2@acme.test", name: "Anna Able" },
      { email: "anna1@acme.test", name: "anna Able" },
    ];
    const made: GateBrowser[] = [];
    for (const person of people) made.push(await gateAccountOn(admin.installed, person));
    await setInactive(admin.installed, made[1]!.accountId);
    expect((await rename(made[0]!, "Zoë Zed")).status).toBe(200);

    const read = await answer(await accounts(admin));
    expect(read.status).toBe(200);
    const listed = (read.body as { accounts: Entry[] }).accounts;
    // Letter case ignored (the two Annas tie and their emails decide), accents not: "Émile" before "Eve".
    expect(listed.map((entry) => [entry.name, entry.email])).toEqual([
      ["anna Able", "anna1@acme.test"],
      ["Anna Able", "anna2@acme.test"],
      ["Dana Admin", "dana@acme.test"],
      ["Émile Roux", "emile@acme.test"],
      ["Eve Stone", "eve@acme.test"],
      ["Zoë Zed", "zoe@acme.test"],
    ]);
    // Story 1.10 (D-2) adds two-step, last sign-in and the project count; account-users-read.test.ts tests them.
    expect(listed.find((entry) => entry.email === "dana@acme.test")).toEqual({
      id: admin.accountId,
      name: "Dana Admin",
      email: "dana@acme.test",
      role: "administrator",
      active: true,
      version: 1,
      twoStep: false,
      twoStepRequired: false,
      // Story 1.16 (spec 1, D-3): required in effect, by the flag or the setting.
      twoStepRequiredEffective: false,
      lastSignedInAt: expect.any(String),
      projectCount: 0,
      // Story 1.19 (build 4b).
      activeTokens: 0,
    });
    expect(listed.find((entry) => entry.email === "eve@acme.test")).toMatchObject({ id: made[1]!.accountId, role: "standard", active: false, version: 1 });
    // Zoe's rename raised the version (D-3).
    expect(listed.find((entry) => entry.email === "zoe@acme.test")).toMatchObject({ version: 2 });
    for (const entry of listed) {
      expect(Object.keys(entry).sort()).toEqual([
        "active",
        // Story 1.19 (build 4b).
        "activeTokens",
        "email",
        "id",
        "lastSignedInAt",
        "name",
        "projectCount",
        "role",
        "twoStep",
        "twoStepRequired",
        // Story 1.16 (spec 1, D-3).
        "twoStepRequiredEffective",
        "version",
      ]);
    }
  });
});

describe("the role change (story 1.9, criterion 6, supporting criterion 1)", { timeout: 300_000 }, () => {
  it("a demotion decides that person's very next request: invite administrator_only, the list only their memberships without Create; promoted back, the next invite is admitted", async () => {
    const { admin, p } = cast;
    const bea = await gateAccountOn(admin.installed, { email: "bea@acme.test", name: "Bea Boss", role: "administrator" });
    const other = await projectCreatedBy(admin, "Not Bea's");
    await insertMembership(admin.installed, { projectId: p, accountId: bea.accountId, role: "viewer" });
    expect((await invite(bea, "before@acme.test")).status).toBe(200);

    expect(await answer(await setRole(admin, bea.accountId, "standard", 1))).toEqual({
      status: 200,
      body: { id: bea.accountId, name: "Bea Boss", email: "bea@acme.test", role: "standard", active: true, version: 2 },
    });
    expect(await stateOf(admin.installed, bea.accountId)).toEqual({ role: "standard", active: 1, version: 2 });
    // The very next request.
    expect(await answer(await invite(bea, "after@acme.test"))).toEqual({ status: 403, code: "administrator_only" });
    const list = (await answer(await projects(bea))).body as { canCreate: boolean; projects: { id: string; role: string }[] };
    expect(list.canCreate).toBe(false);
    expect(list.projects.map((project) => [project.id, project.role])).toEqual([[p, "viewer"]]);
    expect(list.projects.map((project) => project.id)).not.toContain(other);

    expect(await answer(await setRole(admin, bea.accountId, "administrator", 2))).toMatchObject({ status: 200, body: { role: "administrator", version: 3 } });
    expect((await invite(bea, "again@acme.test")).status).toBe(200);
    expect(((await answer(await projects(bea))).body as { canCreate: boolean }).canCreate).toBe(true);
  });

  it("a standard user promoted is admitted at once on an administrator-only request", async () => {
    const { admin } = cast;
    const stan = await gateAccountOn(admin.installed, { email: "stan@acme.test", name: "Stan Promoted" });
    expect(await answer(await invite(stan, "first@acme.test"))).toEqual({ status: 403, code: "administrator_only" });
    expect(await answer(await setRole(admin, stan.accountId, "administrator", 1))).toMatchObject({ status: 200, body: { role: "administrator", version: 2 } });
    expect((await invite(stan, "second@acme.test")).status).toBe(200);
    expect((await accounts(stan)).status).toBe(200);
  });

  it("refuses user_changed, writing nothing, for a version from before the person renamed themselves, and for the role the account already has at an old version; the same role at the current version succeeds and changes nothing", async () => {
    const { admin } = cast;
    const rae = await gateAccountOn(admin.installed, { email: "rae@acme.test", name: "Rae Rename" });
    // Rae renames themselves: version 2 (D-3, deferred row A2).
    expect((await rename(rae, "Rae Renamed")).status).toBe(200);
    expect(await stateOf(admin.installed, rae.accountId)).toEqual({ role: "standard", active: 1, version: 2 });

    const before = await userRows(admin.installed);
    for (const [role, version] of [
      ["administrator", 1],
      ["standard", 1],
      ["administrator", 3],
    ] as const) {
      const response = await setRole(admin, rae.accountId, role, version);
      expect(response.status, `${role} ${version}`).toBe(409);
      expect(await refusalOf(response, [])).toEqual({ code: "user_changed", message: REFUSALS.user_changed.message });
    }
    expect(await userRows(admin.installed)).toBe(before);

    // The role Rae already has, at the current version: success, nothing written, version kept.
    expect(await answer(await setRole(admin, rae.accountId, "standard", 2))).toEqual({
      status: 200,
      body: { id: rae.accountId, name: "Rae Renamed", email: "rae@acme.test", role: "standard", active: true, version: 2 },
    });
    expect(await userRows(admin.installed)).toBe(before);
  });

  it("changes the role of an inactive account, raising its version and leaving it inactive", async () => {
    const { admin } = cast;
    const dee = await gateAccountOn(admin.installed, { email: "dee@acme.test", name: "Dee Inactive", role: "administrator" });
    await setInactive(admin.installed, dee.accountId);
    expect(await answer(await setRole(admin, dee.accountId, "standard", 1))).toEqual({
      status: 200,
      body: { id: dee.accountId, name: "Dee Inactive", email: "dee@acme.test", role: "standard", active: false, version: 2 },
    });
    expect(await stateOf(admin.installed, dee.accountId)).toEqual({ role: "standard", active: 0, version: 2 });
  });

  it("refuses account_not_found for an unknown, well-formed account, writing nothing", async () => {
    const { admin } = cast;
    const before = await userRows(admin.installed);
    for (const userId of [crypto.randomUUID(), "no-such-account"]) {
      const response = await setRole(admin, userId, "standard", 1);
      expect(response.status).toBe(404);
      expect(await refusalOf(response, [userId])).toEqual({ code: "account_not_found", message: REFUSALS.account_not_found.message });
    }
    expect(await userRows(admin.installed)).toBe(before);
  });

  it("refuses a malformed version, account or role invalid_input naming the field, writing nothing", async () => {
    const { admin, sam } = cast;
    const before = await userRows(admin.installed);
    const body = { accountId: admin.accountId, userId: sam.accountId, role: "standard", version: 1 };
    const cases: [Record<string, unknown>, string][] = [
      [{ version: 0 }, "version"],
      [{ version: -1 }, "version"],
      [{ version: 1.5 }, "version"],
      [{ version: Number.MAX_SAFE_INTEGER + 1 }, "version"],
      [{ version: 1e300 }, "version"],
      [{ version: "1" }, "version"],
      [{ version: null }, "version"],
      [{ userId: "" }, "userId"],
      [{ userId: "x".repeat(101) }, "userId"],
      [{ userId: 7 }, "userId"],
      [{ role: "owner" }, "role"],
      [{ role: "Administrator" }, "role"],
      [{ role: "editor" }, "role"],
      [{ role: null }, "role"],
    ];
    for (const [change, field] of cases) {
      const response = await post(admin.installed.env, ROLE_PATH, { ...body, ...change }, { cookies: admin.cookies });
      expect(response.status, JSON.stringify(change)).toBe(400);
      expect(await refusalOf(response, []), JSON.stringify(change)).toMatchObject({ code: "invalid_input", field });
    }
    // A missing field, and an extra one naming another actor.
    for (const key of ["userId", "role", "version"] as const) {
      const { [key]: _left, ...without } = body;
      const response = await post(admin.installed.env, ROLE_PATH, without, { cookies: admin.cookies });
      expect(await refusalOf(response, []), key).toMatchObject({ code: "invalid_input", field: key });
    }
    const extra = await post(admin.installed.env, ROLE_PATH, { ...body, actor: admin.accountId }, { cookies: admin.cookies });
    expect((await refusalOf(extra, [])).code).toBe("invalid_input");
    expect(await userRows(admin.installed)).toBe(before);
  });
});

describe("the last administrator (story 1.9, supporting criterion 11; D-5, D-6)", { timeout: 300_000 }, () => {
  it("refuses the only active administrator's demotion of themself last_administrator, writing nothing; with a second active administrator it succeeds", async () => {
    const solo = await gateAdministrator("account-admin-last", undefined, { name: "Solo Admin" });
    const sam = await gateAccountOn(solo.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const before = await userRows(solo.installed);
    const response = await setRole(solo, solo.accountId, "standard", 1);
    expect(response.status).toBe(409);
    expect(await refusalOf(response, [])).toEqual({ code: "last_administrator", message: REFUSALS.last_administrator.message });
    expect(await userRows(solo.installed)).toBe(before);
    // The administrator role itself, at the current version, is no demotion: success, nothing written.
    expect(await answer(await setRole(solo, solo.accountId, "administrator", 1))).toMatchObject({ status: 200, body: { role: "administrator", version: 1 } });
    expect(await userRows(solo.installed)).toBe(before);

    // Sam promoted: now Solo may step down (D-6), and is standard from the next request.
    expect((await setRole(solo, sam.accountId, "administrator", 1)).status).toBe(200);
    expect(await answer(await setRole(solo, solo.accountId, "standard", 1))).toMatchObject({ status: 200, body: { role: "standard", version: 2 } });
    expect(await answer(await accounts(solo))).toEqual({ status: 403, code: "administrator_only" });
    // Sam is now the only active administrator.
    expect(await answer(await setRole(sam, sam.accountId, "standard", 2))).toEqual({ status: 409, code: "last_administrator" });
  });
});

describe("the read and the role change refused (story 1.9, criterion 8; standing rule 13)", { timeout: 300_000 }, () => {
  it("refuses a standard user, an Editor of a project included, administrator_only on the read and the role change, writing nothing", async () => {
    const { admin, sam, eddie } = cast;
    const before = await userRows(admin.installed);
    for (const who of [sam, eddie]) {
      expect(await answer(await accounts(who)), `${who.name} read`).toEqual({ status: 403, code: "administrator_only" });
      for (const [userId, role] of [
        [who.accountId, "administrator"],
        [admin.accountId, "standard"],
        [crypto.randomUUID(), "standard"],
      ] as const) {
        expect(await answer(await setRole(who, userId, role, 1)), `${who.name} ${role}`).toEqual({ status: 403, code: "administrator_only" });
      }
    }
    expect(await userRows(admin.installed)).toBe(before);
  });

  it("refuses each without a session, and with an ended one, not_signed_in 401", async () => {
    const { admin, sam } = cast;
    const ended = await gateAccountOn(admin.installed, { email: "ended@acme.test", name: "Ended Session", role: "administrator" });
    expect((await signOut(ended.installed.env, { cookies: ended.cookies })).status).toBe(200);
    const before = await userRows(admin.installed);
    for (const [what, who, cookies] of [
      ["no session", admin, {}],
      ["an ended session", ended, ended.cookies],
    ] as const) {
      expect(await answer(await accounts(who, cookies)), `${what} read`).toEqual({ status: 401, code: "not_signed_in" });
      expect(await answer(await setRole(who, sam.accountId, "administrator", 1, { cookies })), `${what} role`).toEqual({ status: 401, code: "not_signed_in" });
    }
    expect(await userRows(admin.installed)).toBe(before);
  });

  it("refuses a role change whose page shows another account account_changed, before the role, writing nothing", async () => {
    const { admin, sam } = cast;
    const before = await userRows(admin.installed);
    for (const [who, other] of [
      [admin, sam],
      [sam, admin],
    ] as const) {
      expect(await answer(await setRole(who, sam.accountId, "administrator", 1, { accountId: other.accountId })), who.name).toEqual({ status: 409, code: "account_changed" });
    }
    expect(await userRows(admin.installed)).toBe(before);
  });

  it("refuses a role change without the app's header, or from another origin, origin_refused, writing nothing", async () => {
    const { admin, sam } = cast;
    const before = await userRows(admin.installed);
    for (const [what, options] of [
      ["no header", { header: null }],
      ["a wrong header", { header: "0" }],
      ["another origin", { origin: "https://elsewhere.test" }],
      ["no origin", { origin: null }],
    ] as const) {
      const response = await setRole(admin, sam.accountId, "administrator", 1, options);
      expect(response.status, what).toBe(403);
      expect((await refusalOf(response, [])).code, what).toBe("origin_refused");
    }
    expect(await userRows(admin.installed)).toBe(before);
  });
});

describe("the account's version (story 1.9, D-3; deferred row A2)", { timeout: 120_000 }, () => {
  it("is raised by the person's own rename, so an administrator's page from before it is refused; the rename itself takes no version", async () => {
    const { admin } = cast;
    const ray = await gateAccountOn(admin.installed, { email: "ray@acme.test", name: "Ray Before" });
    const read = async () => ((await answer(await accounts(admin))).body as { accounts: Entry[] }).accounts.find((entry) => entry.id === ray.accountId)!;
    expect((await read()).version).toBe(1);
    expect((await rename(ray, "Ray After")).status).toBe(200);
    expect(await read()).toMatchObject({ name: "Ray After", version: 2 });
    expect((await rename(ray, "Ray Later")).status).toBe(200);
    expect((await read()).version).toBe(3);
    expect(await answer(await setRole(admin, ray.accountId, "administrator", 2))).toEqual({ status: 409, code: "user_changed" });
    expect(await answer(await setRole(admin, ray.accountId, "administrator", 3))).toMatchObject({ status: 200, body: { version: 4 } });
  });

  it("is left by a save of the name the account already has, so an administrator's role change from the earlier version still succeeds; a real rename still raises it (whole-story review, finding 1)", async () => {
    const { admin } = cast;
    const tess = await gateAccountOn(admin.installed, { email: "tess@acme.test", name: "Tess Same" });
    const read = async () => ((await answer(await accounts(admin))).body as { accounts: Entry[] }).accounts.find((entry) => entry.id === tess.accountId)!;
    expect((await read()).version).toBe(1);
    // The same name: the route answers it as before, and nothing changed, so the version is kept.
    expect(await answer(await rename(tess, "Tess Same"))).toEqual({ status: 200, body: { name: "Tess Same" } });
    expect(await read()).toMatchObject({ name: "Tess Same", version: 1 });
    expect(await answer(await setRole(admin, tess.accountId, "administrator", 1))).toMatchObject({ status: 200, body: { role: "administrator", version: 2 } });
    // A real rename still raises it, and the page from before it is refused.
    expect(await answer(await rename(tess, "Tess Changed"))).toEqual({ status: 200, body: { name: "Tess Changed" } });
    expect(await read()).toMatchObject({ name: "Tess Changed", version: 3 });
    expect(await answer(await setRole(admin, tess.accountId, "standard", 2))).toEqual({ status: 409, code: "user_changed" });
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

describe("a bare reset (deferred-intake rows B1 and B2)", { timeout: 300_000 }, () => {
  it("on changeAccountRole is not retried: one call, the reply says it may have been saved, and the role changed once", async () => {
    const admin = await gateAdministrator("account-admin-reset-role", resetOnce("changeAccountRole"));
    const person = await gateAccountOn(admin.installed, { email: "reset@acme.test", name: "Reset Person" });
    const response = await quietly(() => setRole(admin, person.accountId, "administrator", 1));
    expect(response.status).toBe(500);
    expect((await refusalOf(response, [])).code).toBe("may_have_been_saved");
    expect(admin.installed.calls.get("changeAccountRole")).toBe(1);
    expect(await stateOf(admin.installed, person.accountId)).toEqual({ role: "administrator", active: 1, version: 2 });
  });

  it("on listAccounts is retried once and the read answers", async () => {
    const admin = await gateAdministrator("account-admin-reset-read", resetOnce("listAccounts"));
    expect(await answer(await accounts(admin))).toMatchObject({ status: 200, body: { accounts: [{ id: admin.accountId, version: 1 }] } });
    expect(admin.installed.calls.get("listAccounts")).toBe(2);
  });
});

// Story 1.9, spec 2 (D-4, D-5, D-6, D-8): deactivation and reactivation through the router. Owns
// criteria 1, 11 and 12 (with the role change above); the deactivated account's old cookies are
// account-deactivation.test.ts's.

const DEACTIVATE_PATH = ROUTES.accountDeactivate.path;
const REACTIVATE_PATH = ROUTES.accountReactivate.path;

function setActive(
  who: GateBrowser,
  path: string,
  userId: string,
  version: number,
  options: { accountId?: string; cookies?: Record<string, string>; origin?: string | null; header?: string | null } = {},
) {
  return post(
    who.installed.env,
    path,
    { accountId: options.accountId ?? who.accountId, userId, version },
    { cookies: options.cookies ?? who.cookies, origin: options.origin, header: options.header },
  );
}

const STATE_PATHS = [
  ["deactivate", DEACTIVATE_PATH],
  ["reactivate", REACTIVATE_PATH],
] as const;

describe("deactivation and reactivation (story 1.9, criterion 1; D-4)", { timeout: 300_000 }, () => {
  it("each with the current version succeeds, raises the version and answers the account entry; the accounts read shows the result", async () => {
    const { admin } = cast;
    const dot = await gateAccountOn(admin.installed, { email: "dot@acme.test", name: "Dot Deactivated" });
    expect(await answer(await setActive(admin, DEACTIVATE_PATH, dot.accountId, 1))).toEqual({
      status: 200,
      body: { id: dot.accountId, name: "Dot Deactivated", email: "dot@acme.test", role: "standard", active: false, version: 2 },
    });
    expect(await stateOf(admin.installed, dot.accountId)).toEqual({ role: "standard", active: 0, version: 2 });
    const listed = async () => ((await answer(await accounts(admin))).body as { accounts: Entry[] }).accounts.find((entry) => entry.id === dot.accountId);
    expect(await listed()).toMatchObject({ active: false, version: 2 });
    expect(await answer(await setActive(admin, REACTIVATE_PATH, dot.accountId, 2))).toEqual({
      status: 200,
      body: { id: dot.accountId, name: "Dot Deactivated", email: "dot@acme.test", role: "standard", active: true, version: 3 },
    });
    expect(await listed()).toMatchObject({ active: true, version: 3 });
  });

  it("refuses user_changed, writing nothing, for an old version, a request for the state the account already has included", async () => {
    const { admin } = cast;
    const rex = await gateAccountOn(admin.installed, { email: "rex@acme.test", name: "Rex Stale" });
    expect((await rename(rex, "Rex Renamed")).status).toBe(200);
    const before = await userRows(admin.installed);
    for (const [what, path] of STATE_PATHS) {
      for (const version of [1, 3]) {
        const response = await setActive(admin, path, rex.accountId, version);
        expect(response.status, `${what} ${version}`).toBe(409);
        expect(await refusalOf(response, []), `${what} ${version}`).toEqual({ code: "user_changed", message: REFUSALS.user_changed.message });
      }
    }
    expect(await userRows(admin.installed)).toBe(before);
  });

  it("refuses account_not_found for an unknown, well-formed account, and a malformed account or version invalid_input naming the field, writing nothing", async () => {
    const { admin, sam } = cast;
    const before = await userRows(admin.installed);
    for (const [what, path] of STATE_PATHS) {
      const unknown = crypto.randomUUID();
      const response = await setActive(admin, path, unknown, 1);
      expect(response.status, what).toBe(404);
      expect(await refusalOf(response, [unknown]), what).toEqual({ code: "account_not_found", message: REFUSALS.account_not_found.message });
      const body = { accountId: admin.accountId, userId: sam.accountId, version: 1 };
      const cases: [Record<string, unknown>, string][] = [
        [{ version: 0 }, "version"],
        [{ version: 1.5 }, "version"],
        [{ version: Number.MAX_SAFE_INTEGER + 1 }, "version"],
        [{ version: "1" }, "version"],
        [{ userId: "" }, "userId"],
        [{ userId: "x".repeat(101) }, "userId"],
      ];
      for (const [change, field] of cases) {
        const malformed = await post(admin.installed.env, path, { ...body, ...change }, { cookies: admin.cookies });
        expect(malformed.status, `${what} ${JSON.stringify(change)}`).toBe(400);
        expect(await refusalOf(malformed, []), `${what} ${JSON.stringify(change)}`).toMatchObject({ code: "invalid_input", field });
      }
      for (const key of ["userId", "version"] as const) {
        const { [key]: _left, ...without } = body;
        expect(await refusalOf(await post(admin.installed.env, path, without, { cookies: admin.cookies }), []), `${what} without ${key}`).toMatchObject({ code: "invalid_input", field: key });
      }
      const extra = await post(admin.installed.env, path, { ...body, role: "standard" }, { cookies: admin.cookies });
      expect((await refusalOf(extra, [])).code, `${what} extra`).toBe("invalid_input");
    }
    expect(await userRows(admin.installed)).toBe(before);
  });

  it("refuses a standard user, an Editor of a project included, administrator_only; without a session or with an ended one not_signed_in; another page's account account_changed; writing nothing", async () => {
    const { admin, sam, eddie } = cast;
    const ended = await gateAccountOn(admin.installed, { email: "ended2@acme.test", name: "Ended Two", role: "administrator" });
    expect((await signOut(ended.installed.env, { cookies: ended.cookies })).status).toBe(200);
    const before = await userRows(admin.installed);
    for (const [what, path] of STATE_PATHS) {
      for (const who of [sam, eddie]) {
        for (const userId of [who.accountId, admin.accountId, crypto.randomUUID()]) {
          expect(await answer(await setActive(who, path, userId, 1)), `${what} by ${who.name}`).toEqual({ status: 403, code: "administrator_only" });
        }
      }
      expect(await answer(await setActive(admin, path, sam.accountId, 1, { cookies: {} })), `${what} signed out`).toEqual({ status: 401, code: "not_signed_in" });
      expect(await answer(await setActive(ended, path, sam.accountId, 1)), `${what} ended`).toEqual({ status: 401, code: "not_signed_in" });
      expect(await answer(await setActive(admin, path, sam.accountId, 1, { accountId: sam.accountId })), `${what} other page`).toEqual({ status: 409, code: "account_changed" });
    }
    expect(await userRows(admin.installed)).toBe(before);
  });

  it("refuses each without the app's header, or from another origin, origin_refused, writing nothing", async () => {
    const { admin, sam } = cast;
    const before = await userRows(admin.installed);
    for (const [what, path] of STATE_PATHS) {
      for (const [how, options] of [
        ["no header", { header: null }],
        ["a wrong header", { header: "0" }],
        ["another origin", { origin: "https://elsewhere.test" }],
        ["no origin", { origin: null }],
      ] as const) {
        const response = await setActive(admin, path, sam.accountId, 1, options);
        expect(response.status, `${what} ${how}`).toBe(403);
        expect((await refusalOf(response, [])).code, `${what} ${how}`).toBe("origin_refused");
      }
    }
    expect(await userRows(admin.installed)).toBe(before);
  });
});

describe("the last administrator and deactivation (story 1.9, criteria 11 and 12; D-5, D-6, CA-23)", { timeout: 300_000 }, () => {
  it("refuses the only active administrator's deactivation of themself last_administrator, writing nothing; with a second active administrator it succeeds, and their next request is access_changed", async () => {
    const solo = await gateAdministrator("account-admin-last-deactivate", undefined, { name: "Solo Admin" });
    const sam = await gateAccountOn(solo.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const before = await userRows(solo.installed);
    const response = await setActive(solo, DEACTIVATE_PATH, solo.accountId, 1);
    expect(response.status).toBe(409);
    expect(await refusalOf(response, [])).toEqual({ code: "last_administrator", message: REFUSALS.last_administrator.message });
    expect(await userRows(solo.installed)).toBe(before);

    // Sam promoted: Solo may now deactivate themself (D-6), and is refused on the next request.
    expect((await setRole(solo, sam.accountId, "administrator", 1)).status).toBe(200);
    expect(await answer(await setActive(solo, DEACTIVATE_PATH, solo.accountId, 1))).toMatchObject({ status: 200, body: { active: false, version: 2 } });
    expect(await answer(await accounts(solo))).toEqual({ status: 403, code: "access_changed" });
    // Sam, the only active administrator now, cannot deactivate themself.
    expect(await answer(await setActive(sam, DEACTIVATE_PATH, sam.accountId, 2))).toEqual({ status: 409, code: "last_administrator" });
  });

  for (const ending of ["deactivates", "demotes"] as const) {
    it(`counts neither an administrator deactivated through the route nor an unaccepted administrator invitation; once that administrator is reactivated, A ${ending} A (CA-23)`, async () => {
      const a = await gateAdministrator(`account-admin-ca23-${ending}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
      const dee = await gateAccountOn(a.installed, { email: "dee@acme.test", name: "Dee Admin", role: "administrator" });
      expect((await setActive(a, DEACTIVATE_PATH, dee.accountId, 1)).status).toBe(200);
      expect((await post(a.installed.env, ROUTES.invite.path, { accountId: a.accountId, email: "ivy@acme.test", name: "Ivy Invited", role: "administrator" }, { cookies: a.cookies })).status).toBe(200);
      const before = await userRows(a.installed);
      expect(await answer(await setRole(a, a.accountId, "standard", 1))).toEqual({ status: 409, code: "last_administrator" });
      expect(await answer(await setActive(a, DEACTIVATE_PATH, a.accountId, 1))).toEqual({ status: 409, code: "last_administrator" });
      expect(await userRows(a.installed)).toBe(before);

      // Reactivated, Dee counts again.
      expect(await answer(await setActive(a, REACTIVATE_PATH, dee.accountId, 2))).toMatchObject({ status: 200, body: { role: "administrator", active: true, version: 3 } });
      const ended = ending === "deactivates" ? await setActive(a, DEACTIVATE_PATH, a.accountId, 1) : await setRole(a, a.accountId, "standard", 1);
      expect(await answer(ended)).toMatchObject({ status: 200, body: { version: 2 } });
      expect(await stateOf(a.installed, dee.accountId)).toEqual({ role: "administrator", active: 1, version: 3 });
    });
  }
});

describe("a bare reset on deactivation and reactivation (deferred-intake rows B1 and B2)", { timeout: 300_000 }, () => {
  for (const [operation, path, from, to] of [
    ["deactivateAccount", DEACTIVATE_PATH, 1, 0],
    ["reactivateAccount", REACTIVATE_PATH, 0, 1],
  ] as const) {
    it(`on ${operation} is not retried: one call, the reply says it may have been saved, and the state changed once`, async () => {
      const admin = await gateAdministrator(`account-admin-reset-${operation}`, resetOnce(operation));
      const person = await gateAccountOn(admin.installed, { email: "reset@acme.test", name: "Reset Person" });
      if (from === 0) await setInactive(admin.installed, person.accountId);
      const response = await quietly(() => setActive(admin, path, person.accountId, 1));
      expect(response.status).toBe(500);
      expect((await refusalOf(response, [])).code).toBe("may_have_been_saved");
      expect(admin.installed.calls.get(operation)).toBe(1);
      expect(await stateOf(admin.installed, person.accountId)).toEqual({ role: "standard", active: to, version: 2 });
    });
  }
});
