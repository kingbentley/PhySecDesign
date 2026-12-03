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
// Every value is made up for the test.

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
  return post(who.installed.env, ROUTES.invite.path, { email, name: "Invited Person", role: "standard" }, { cookies: who.cookies });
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
    expect(listed.find((entry) => entry.email === "dana@acme.test")).toEqual({
      id: admin.accountId,
      name: "Dana Admin",
      email: "dana@acme.test",
      role: "administrator",
      active: true,
      version: 1,
    });
    expect(listed.find((entry) => entry.email === "eve@acme.test")).toMatchObject({ id: made[1]!.accountId, role: "standard", active: false, version: 1 });
    // Zoe's rename raised the version (D-3).
    expect(listed.find((entry) => entry.email === "zoe@acme.test")).toMatchObject({ version: 2 });
    for (const entry of listed) expect(Object.keys(entry).sort()).toEqual(["active", "email", "id", "name", "role", "version"]);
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
  it("on changeAccountRole is not retried: one call, the error reaches the client, and the role changed once", async () => {
    const admin = await gateAdministrator("account-admin-reset-role", resetOnce("changeAccountRole"));
    const person = await gateAccountOn(admin.installed, { email: "reset@acme.test", name: "Reset Person" });
    const response = await quietly(() => setRole(admin, person.accountId, "administrator", 1));
    expect(response.status).toBe(500);
    expect((await refusalOf(response, [])).code).toBe("internal_error");
    expect(admin.installed.calls.get("changeAccountRole")).toBe(1);
    expect(await stateOf(admin.installed, person.accountId)).toEqual({ role: "administrator", active: 1, version: 2 });
  });

  it("on listAccounts is retried once and the read answers", async () => {
    const admin = await gateAdministrator("account-admin-reset-read", resetOnce("listAccounts"));
    expect(await answer(await accounts(admin))).toMatchObject({ status: 200, body: { accounts: [{ id: admin.accountId, version: 1 }] } });
    expect(admin.installed.calls.get("listAccounts")).toBe(2);
  });
});
