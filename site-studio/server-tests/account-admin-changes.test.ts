import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTES, ROUTE_LIST } from "../shared/routes";
import { callObject } from "../server/objects/call";
import { INSTALLATION_NAME } from "../server/env";
import { clearSessionCookieLine } from "../server/auth/session";
import type { Installation } from "../server/installation/Installation";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import {
  ADDRESS_FAILURES_TABLE,
  EMAIL_FAILURES_TABLE,
  MARKER_FAILURES_TABLE,
  PENDING_TABLE,
  SESSION_DETAILS_TABLE,
  SESSION_ROTATIONS_TABLE,
  SESSIONS_DEACTIVATED_TABLE,
  SESSIONS_TABLE,
  TICKETS_TABLE,
} from "../server/installation/signInStore";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import {
  ACCOUNT_CHECK_TICKETS_TABLE,
  ACCOUNT_PASSWORD_TICKETS_TABLE,
  RECOVERY_CODES_TABLE,
  TWO_STEP_SETUPS_TABLE,
  TWO_STEP_TABLE,
} from "../server/installation/twoStepStore";
import {
  GATE_PASSWORD,
  gateAccountOn,
  gateAdministrator,
  gateInputFor,
  get,
  insertMembership,
  post,
  projectCreatedBy,
  refusalOf,
  signedIn,
  signIn,
  signOut,
  startedByRoutes,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
  type Wrap,
} from "./signin-helpers";

// The administrator's rename, email change and sign out everywhere (story 1.10, spec 2; D-10, D-11,
// D-12, D-13, D-14, D-16). Three administratorOnly changes beside story 1.9's, each bound to the
// page's account, counted, origin-checked and never retried after a bare reset, answering the bare
// entry. The rename and the email change carry the version the page read and raise it; sign out
// everywhere carries none. The email change and sign out everywhere end everything the account has
// in flight through `SignInStore.endAllSessions`, keeping no hash and touching no tombstone; for a
// deactivated account they end nothing. Owns criterion 10; supports 5, 6 and 8; deferred rows A1,
// A4 and B7. Every value is made up for the test; the one password is the shared test one.

// Written out, so the tests fail one by one (not at load) before the routes exist.
const RENAME_PATH = "/api/v1/accounts/name";
const EMAIL_PATH = "/api/v1/accounts/email";
const SIGN_OUT_PATH = "/api/v1/accounts/sign-out";

type RequestOptions = { accountId?: string; cookies?: Record<string, string>; origin?: string | null; header?: string | null };

function send(who: GateBrowser, path: string, body: Record<string, unknown>, options: RequestOptions = {}) {
  return post(
    who.installed.env,
    path,
    { accountId: options.accountId ?? who.accountId, ...body },
    { cookies: options.cookies ?? who.cookies, origin: options.origin, header: options.header },
  );
}

function rename(who: GateBrowser, userId: string, name: string, version: number, options: RequestOptions = {}) {
  return send(who, RENAME_PATH, { userId, name, version }, options);
}

function changeEmail(who: GateBrowser, userId: string, email: string, version: number, options: RequestOptions = {}) {
  return send(who, EMAIL_PATH, { userId, email, version }, options);
}

function signOutEverywhere(who: GateBrowser, userId: string, options: RequestOptions = {}) {
  return send(who, SIGN_OUT_PATH, { userId }, options);
}

function deactivate(admin: GateBrowser, userId: string, version: number) {
  return post(admin.installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId, version }, { cookies: admin.cookies });
}

/** The status and refusal code (and field) of a reply, or its status and body when it answered. */
async function answer(response: Response): Promise<{ status: number; code?: string; field?: string; body?: unknown }> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  const error = await refusalOf(response, []);
  return error.field === undefined ? { status: response.status, code: error.code } : { status: response.status, code: error.code, field: error.field };
}

function call(installed: Installed, operation: string, input: unknown) {
  return callObject(installed.env.INSTALLATION, installed.env.INSTALLATION.idFromName(INSTALLATION_NAME), operation, input);
}

function rows(installed: Installed, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

async function account(installed: Installed, userId: string): Promise<{ name: string; email: string; role: string; active: number; version: number }> {
  const [row] = await rows(installed, `SELECT name, email, role, active, version FROM ${USERS_TABLE} WHERE id = ?`, userId);
  return row as { name: string; email: string; role: string; active: number; version: number };
}

/**
 * Everything a store change could touch, as text, to show a change wrote nothing. A session's last
 * use is left out: the router records a counted request's use before the object decides (story 1.6's
 * D-1), so the acting administrator's moves whatever the object answers.
 */
async function snapshot(installed: Installed): Promise<string> {
  const tables = [
    USERS_TABLE,
    SESSIONS_TABLE,
    SESSION_DETAILS_TABLE,
    PENDING_TABLE,
    TICKETS_TABLE,
    SESSION_ROTATIONS_TABLE,
    SESSIONS_DEACTIVATED_TABLE,
    EMAIL_FAILURES_TABLE,
    ACCOUNT_CHECK_TICKETS_TABLE,
    ACCOUNT_PASSWORD_TICKETS_TABLE,
    TWO_STEP_SETUPS_TABLE,
    TWO_STEP_TABLE,
    RECOVERY_CODES_TABLE,
    INVITATIONS_TABLE,
    PROJECT_MEMBERS_TABLE,
  ];
  const out: Record<string, unknown> = {};
  for (const table of tables) out[table] = await rows(installed, `SELECT * FROM ${table} ORDER BY 1`);
  return JSON.stringify(out, (key, value) => (key === "last_used_at" ? undefined : value));
}

/** A live count of ten failures against `email`, well past the free ones. */
function countAgainst(installed: Installed, email: string): Promise<void> {
  return runInDurableObject(installed.stub, async (instance: Installation, state) => {
    const key = await instance.signIn.emailKey(email);
    const now = Date.now();
    state.storage.sql.exec(`INSERT INTO ${EMAIL_FAILURES_TABLE} (email_key, failures, last_failure_at, clears_at) VALUES (?, 10, ?, ?)`, key, now, now + 60 * 60_000);
  });
}

/** A presented cookie set's session hash, as the gate makes it. */
function hashOf(installed: Installed, cookies: Record<string, string>): Promise<string | null> {
  return runInDurableObject(installed.stub, async (instance: Installation) => (await instance.gate.identify(gateInputFor("testPersonOnly", cookies))).tokenHash);
}

/** A person-only request on a cookie set: the account read (`account`, GET), refused or answered by the gate. */
async function cookieAnswer(installed: Installed, cookies: Record<string, string>): Promise<{ status: number; code?: string }> {
  const response = await get(installed.env, ROUTES.account.path, { cookies });
  if (response.status === 200) {
    await response.arrayBuffer();
    return { status: 200 };
  }
  return { status: response.status, code: (await refusalOf(response, [])).code };
}

/** Everything of an account that ending its sessions removes, by table. */
async function inFlight(installed: Installed, userId: string, hashes: string[]) {
  const count = async (table: string, column: string) => Number((await rows(installed, `SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`, userId))[0]!.n);
  const details = await rows(installed, `SELECT token_hash FROM ${SESSION_DETAILS_TABLE}`);
  return {
    sessions: await count(SESSIONS_TABLE, "user_id"),
    details: details.filter((row) => hashes.includes(String(row.token_hash))).length,
    pending: await count(PENDING_TABLE, "user_id"),
    tickets: await count(TICKETS_TABLE, "user_id"),
    accountChecks: await count(ACCOUNT_CHECK_TICKETS_TABLE, "account_id"),
    passwordChecks: await count(ACCOUNT_PASSWORD_TICKETS_TABLE, "account_id"),
    setups: await count(TWO_STEP_SETUPS_TABLE, "account_id"),
  };
}

interface Scene {
  admin: GateBrowser;
  eve: GateBrowser;
  /** Eve's four old cookies: three live sessions and the tombstoned cookie a sign-in replaced. */
  old: { label: string; cookies: Record<string, string> }[];
}

/**
 * Administrator Ann and standard Eve, with everything an email change or sign out everywhere must
 * end: three live sessions, one of them just replaced by a sign-in on the same browser (leaving a
 * live 60-second tombstone), a pending second step written into its table, a sign-in ticket, an open
 * account check, an open password-change check and an unconfirmed two-step set-up.
 */
async function scene(name: string): Promise<Scene> {
  const admin = await gateAdministrator(`account-admin-changes-${name}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
  const { installed } = admin;
  const eve = await gateAccountOn(installed, { email: "eve@acme.test", name: "Eve Editor" });
  const second = await signedIn(installed.env, eve.email, GATE_PASSWORD);
  const replaced = await signedIn(installed.env, eve.email, GATE_PASSWORD);
  const third = await signedIn(installed.env, eve.email, GATE_PASSWORD, { cookies: replaced });

  await startedByRoutes(installed.env, eve.cookies, GATE_PASSWORD);
  const turnOn = await call(installed, "accountCheck", {
    gate: gateInputFor("twoStepStart", eve.cookies, { account: eve.accountId }),
    address: "unknown",
    purpose: "turn_on",
    deploymentKey: installed.env.DEPLOYMENT_KEY,
  });
  expect(turnOn.ok, JSON.stringify(turnOn)).toBe(true);
  const password = await call(installed, "accountCheck", {
    gate: gateInputFor("accountPassword", eve.cookies, { account: eve.accountId }),
    address: "unknown",
    purpose: "change_password",
    deploymentKey: installed.env.DEPLOYMENT_KEY,
  });
  expect(password.ok, JSON.stringify(password)).toBe(true);
  const attempt = await call(installed, "signInAttempt", { email: eve.email, address: "198.51.100.9", cookies: {} });
  expect(attempt.ok).toBe(true);
  await runInDurableObject(installed.stub, (_instance, state) =>
    void state.storage.sql.exec(
      `INSERT INTO ${PENDING_TABLE} (token_hash, user_id, email_key, address_failure_id, marker_id, hash_identity, presented_session_hash, expires_at)
         VALUES (?, ?, 'made-up-email-key', NULL, NULL, 'made-up.identity', NULL, ?)`,
      "7".repeat(64),
      eve.accountId,
      Date.now() + 5 * 60_000,
    ),
  );
  return {
    admin,
    eve,
    old: [
      { label: "the first session", cookies: eve.cookies },
      { label: "the second session", cookies: second },
      { label: "the replacing session", cookies: third },
      { label: "the tombstoned cookie", cookies: replaced },
    ],
  };
}

describe("the three routes' declarations (story 1.10, D-10, D-11, D-16; wording.md)", () => {
  it("are administratorOnly POSTs bound to the page's account, counted as use, with wording.md's summaries", () => {
    const byId = new Map(ROUTE_LIST.map((route) => [route.id, route]));
    const expected = [
      [
        "accountRename",
        RENAME_PATH,
        "Changes an account's name, given the version the page read, for a signed-in administrator and the account the page shows.",
      ],
      [
        "accountEmail",
        EMAIL_PATH,
        "Changes an account's email, given the version the page read, for a signed-in administrator and the account the page shows: every session it had ends; refuses an email another account holds or an invitation is waiting for.",
      ],
      ["accountSignOut", SIGN_OUT_PATH, "Ends every session of an account, for a signed-in administrator and the account the page shows."],
    ] as const;
    for (const [id, path, summary] of expected) {
      const route = byId.get(id);
      expect(route, id).toBeDefined();
      expect(route).toMatchObject({ id, method: "POST", path, class: "administratorOnly", bindsAccount: true, countsAsUse: true, summary });
    }
  });

  it("adds the two email refusals as wording.md gives them", () => {
    const refusals = REFUSALS as Record<string, { status: number; message: string }>;
    expect(refusals.account_email_taken).toEqual({ status: 409, message: "Another account already uses that email. Nothing was changed." });
    // Story 1.11 (D-21) rewords it now that Users can cancel the invitation.
    expect(refusals.account_email_invited).toEqual({ status: 409, message: "An invitation is waiting for that email. Cancel it in Users first. Nothing was changed." });
  });
});

describe("the administrator's rename (D-10; deferred row A1)", { timeout: 600_000 }, () => {
  it("renames at the current version, answering the bare entry with the version raised; the same name answers the entry and writes nothing", async () => {
    const admin = await gateAdministrator("account-admin-changes-rename", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const tess = await gateAccountOn(admin.installed, { email: "tess@acme.test", name: "Tess Standard" });
    expect(await answer(await rename(admin, tess.accountId, "  Tess Renamed  ", 1))).toEqual({
      status: 200,
      body: { id: tess.accountId, name: "Tess Renamed", email: "tess@acme.test", role: "standard", active: true, version: 2 },
    });
    const before = await snapshot(admin.installed);
    expect(await answer(await rename(admin, tess.accountId, "Tess Renamed", 2))).toEqual({
      status: 200,
      body: { id: tess.accountId, name: "Tess Renamed", email: "tess@acme.test", role: "standard", active: true, version: 2 },
    });
    expect(await snapshot(admin.installed)).toBe(before);
    // The rename ends nothing: Tess is still signed in.
    expect(await cookieAnswer(admin.installed, tess.cookies)).toEqual({ status: 200 });
  });

  it("refuses user_changed after the person renamed themselves, writing nothing", async () => {
    const admin = await gateAdministrator("account-admin-changes-rename-stale", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const tess = await gateAccountOn(admin.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const own = await post(admin.installed.env, ROUTES.accountName.path, { accountId: tess.accountId, name: "Tess Herself" }, { cookies: tess.cookies });
    expect(own.status, await own.clone().text()).toBe(200);
    const before = await snapshot(admin.installed);
    expect(await answer(await rename(admin, tess.accountId, "Tess Renamed", 1))).toEqual({ status: 409, code: "user_changed" });
    // The version is checked before the name: the name she now has, at the old version, is refused too.
    expect(await answer(await rename(admin, tess.accountId, "Tess Herself", 1))).toEqual({ status: 409, code: "user_changed" });
    expect(await snapshot(admin.installed)).toBe(before);
    expect(await account(admin.installed, tess.accountId)).toMatchObject({ name: "Tess Herself", version: 2 });
  });

  it("renames a deactivated account and the administrator themself; an unknown account is account_not_found", async () => {
    const admin = await gateAdministrator("account-admin-changes-rename-other", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const tess = await gateAccountOn(admin.installed, { email: "tess@acme.test", name: "Tess Standard" });
    expect((await deactivate(admin, tess.accountId, 1)).status).toBe(200);
    expect(await answer(await rename(admin, tess.accountId, "Tess Away", 2))).toMatchObject({ status: 200, body: { name: "Tess Away", active: false, version: 3 } });
    expect(await answer(await rename(admin, admin.accountId, "Ann Renamed", 1))).toMatchObject({ status: 200, body: { id: admin.accountId, name: "Ann Renamed", version: 2 } });
    expect(await answer(await rename(admin, crypto.randomUUID(), "Nobody", 1))).toEqual({ status: 404, code: "account_not_found" });
  });
});

describe("the administrator's email change (D-11, D-12, D-14; criteria 6 and 10; deferred rows A4 and B7)", { timeout: 600_000 }, () => {
  it("stores the normalised email with the version raised, ends every session, pending second step, ticket, account check and set-up, leaves the tombstones, and refuses each old cookie not_signed_in", async () => {
    const { admin, eve, old } = await scene("email");
    const { installed } = admin;
    const hashes = (await Promise.all(old.map((cookie) => hashOf(installed, cookie.cookies)))) as string[];
    expect(await inFlight(installed, eve.accountId, hashes)).toEqual({ sessions: 3, details: 3, pending: 1, tickets: 1, accountChecks: 1, passwordChecks: 1, setups: 1 });
    const rotations = await rows(installed, `SELECT * FROM ${SESSION_ROTATIONS_TABLE} ORDER BY old_hash, new_hash`);
    expect(rotations.some((row) => row.old_hash === hashes[3])).toBe(true);

    expect(await answer(await changeEmail(admin, eve.accountId, " New@Example.org ", 1))).toEqual({
      status: 200,
      body: { id: eve.accountId, name: "Eve Editor", email: "new@example.org", role: "standard", active: true, version: 2 },
    });
    expect(await account(installed, eve.accountId)).toMatchObject({ email: "new@example.org", version: 2 });
    expect(await inFlight(installed, eve.accountId, hashes)).toEqual({ sessions: 0, details: 0, pending: 0, tickets: 0, accountChecks: 0, passwordChecks: 0, setups: 0 });
    // No hash is kept and no tombstone is touched (D-11).
    expect(await rows(installed, `SELECT * FROM ${SESSIONS_DEACTIVATED_TABLE}`)).toEqual([]);
    expect(await rows(installed, `SELECT * FROM ${SESSION_ROTATIONS_TABLE} ORDER BY old_hash, new_hash`)).toEqual(rotations);
    for (const { label, cookies } of old) expect(await cookieAnswer(installed, cookies), label).toEqual({ status: 401, code: "not_signed_in" });
    // The administrator's own session is untouched.
    expect(await cookieAnswer(installed, admin.cookies)).toEqual({ status: 200 });
  });

  it("then signs in with the new email and the same password; the old email is signin_failed", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-signin", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const tess = await gateAccountOn(admin.installed, { email: "tess@acme.test", name: "Tess Standard" });
    expect((await changeEmail(admin, tess.accountId, "tess.new@acme.test", 1)).status).toBe(200);
    expect((await signIn(admin.installed.env, "tess.new@acme.test", GATE_PASSWORD)).status).toBe(200);
    expect(await answer(await signIn(admin.installed.env, "tess@acme.test", GATE_PASSWORD, { address: "198.51.100.20" }))).toEqual({ status: 401, code: "signin_failed" });
  });

  it("clears the old address's failure count, keeping the network address's and marker's, so a later holder of the address meets no wait", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-oldcount", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    await countAgainst(installed, "tess@acme.test");
    await runInDurableObject(installed.stub, (_instance, state) => {
      const later = Date.now() + 60 * 60_000;
      state.storage.sql.exec(`INSERT INTO ${ADDRESS_FAILURES_TABLE} (address, at, clears_at) VALUES ('198.51.100.40', ?, ?)`, Date.now(), later);
      state.storage.sql.exec(`INSERT INTO ${MARKER_FAILURES_TABLE} (marker_id, failures, last_failure_at, clears_at) VALUES ('made-up-marker', 3, ?, ?)`, Date.now(), later);
    });
    const kept = () => Promise.all([ADDRESS_FAILURES_TABLE, MARKER_FAILURES_TABLE].map((table) => rows(installed, `SELECT * FROM ${table}`)));
    const before = await kept();
    expect((await changeEmail(admin, tess.accountId, "tess.new@acme.test", 1)).status).toBe(200);
    expect(await rows(installed, `SELECT * FROM ${EMAIL_FAILURES_TABLE}`)).toEqual([]);
    expect(await kept()).toEqual(before);
    // The address's next holder signs in from a fresh network address at once.
    await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Second" });
  });

  it("clears neither address's count for any refusal, or for the address the account already has", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-counts-kept", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const sam = await gateAccountOn(installed, { email: "sam@acme.test", name: "Sam Standard" });
    const invited = await post(installed.env, ROUTES.invite.path, { accountId: admin.accountId, email: "ivy@acme.test", name: "Ivy Invited", role: "standard" }, { cookies: admin.cookies });
    expect(invited.status, await invited.clone().text()).toBe(200);
    await invited.arrayBuffer();
    for (const email of ["tess@acme.test", "tess.new@acme.test", "sam@acme.test", "ivy@acme.test"]) await countAgainst(installed, email);
    const counts = () => rows(installed, `SELECT * FROM ${EMAIL_FAILURES_TABLE} ORDER BY email_key`);
    const before = await counts();
    const cases: [string, () => Promise<Response>, string | number][] = [
      ["another version", () => changeEmail(admin, tess.accountId, "tess.new@acme.test", 2), "user_changed"],
      ["unknown account", () => changeEmail(admin, crypto.randomUUID(), "tess.new@acme.test", 1), "account_not_found"],
      ["taken", () => changeEmail(admin, tess.accountId, "sam@acme.test", 1), "account_email_taken"],
      ["invited", () => changeEmail(admin, tess.accountId, "ivy@acme.test", 1), "account_email_invited"],
      ["standard caller", () => changeEmail(sam, tess.accountId, "tess.new@acme.test", 1), "administrator_only"],
      ["signed out", () => changeEmail(admin, tess.accountId, "tess.new@acme.test", 1, { cookies: {} }), "not_signed_in"],
      ["the address she has", () => changeEmail(admin, tess.accountId, "tess@acme.test", 1), 200],
    ];
    for (const [what, change, expected] of cases) {
      const result = await answer(await change());
      expect(result.code ?? result.status, what).toBe(expected);
      expect(await counts(), what).toEqual(before);
    }
  });

  it("refuses user_changed when the stored email is not the one the old address's key was made for, writing nothing", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-overtaken", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    await countAgainst(installed, "tess@acme.test");
    const counts = await rows(installed, `SELECT * FROM ${EMAIL_FAILURES_TABLE}`);
    // The stored email changes while the keys are being made, the version left as the request has it.
    await runInDurableObject(installed.stub, (instance: Installation, state) => {
      const make = instance.signIn.emailKey.bind(instance.signIn);
      instance.signIn.emailKey = (email) => {
        state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET email = 'tess.other@acme.test' WHERE id = ?`, tess.accountId);
        return make(email);
      };
    });
    expect(await answer(await changeEmail(admin, tess.accountId, "tess.new@acme.test", 1))).toEqual({ status: 409, code: "user_changed" });
    expect(await account(installed, tess.accountId)).toMatchObject({ email: "tess.other@acme.test", version: 1 });
    expect(await rows(installed, `SELECT * FROM ${EMAIL_FAILURES_TABLE}`)).toEqual(counts);
  });

  it("clears the new address's failure counts, so a first sign-in with it is not held by a wait recorded against it before", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-prelock", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const tess = await gateAccountOn(admin.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const newEmail = "tess.new@acme.test";
    // Ten failures recorded against the new address before the change, well past the free ones.
    await runInDurableObject(admin.installed.stub, async (instance: Installation, state) => {
      const key = await instance.signIn.emailKey(newEmail);
      const now = Date.now();
      state.storage.sql.exec(`INSERT INTO ${EMAIL_FAILURES_TABLE} (email_key, failures, last_failure_at, clears_at) VALUES (?, 10, ?, ?)`, key, now, now + 60 * 60_000);
    });
    expect(await answer(await signIn(admin.installed.env, newEmail, GATE_PASSWORD, { address: "198.51.100.30" }))).toEqual({ status: 429, code: "signin_wait" });
    expect((await changeEmail(admin, tess.accountId, newEmail, 1)).status).toBe(200);
    expect(await rows(admin.installed, `SELECT * FROM ${EMAIL_FAILURES_TABLE}`)).toEqual([]);
    expect((await signIn(admin.installed.env, newEmail, GATE_PASSWORD, { address: "198.51.100.31" })).status).toBe(200);
  });

  it("refuses an account check begun before the change and completed after not_signed_in, changing nothing (deferred row B7)", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-check", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const gate = gateInputFor("accountPassword", tess.cookies, { account: tess.accountId });
    const check = await call(installed, "accountCheck", { gate, address: "unknown", purpose: "change_password", deploymentKey: installed.env.DEPLOYMENT_KEY });
    expect(check.ok, JSON.stringify(check)).toBe(true);
    const { ticket } = (check as { value: { ticket: string } }).value;
    const turnOn = await call(installed, "accountCheck", {
      gate: gateInputFor("twoStepStart", tess.cookies, { account: tess.accountId }),
      address: "unknown",
      purpose: "turn_on",
      deploymentKey: installed.env.DEPLOYMENT_KEY,
    });
    expect(turnOn.ok, JSON.stringify(turnOn)).toBe(true);
    const [stored] = await rows(installed, `SELECT password_algorithm, password_n, password_r, password_p, password_key_length, password_salt, password_hash FROM ${USERS_TABLE} WHERE id = ?`, tess.accountId);

    expect((await changeEmail(admin, tess.accountId, "tess.new@acme.test", 1)).status).toBe(200);
    const after = await snapshot(installed);
    // The password change completed with the old address the Worker read: the session is gone, so the gate refuses.
    const completed = await call(installed, "changePassword", {
      gate,
      ticket,
      outcome: "success",
      email: "tess@acme.test",
      newPasswordHash: {
        algorithm: stored!.password_algorithm,
        n: stored!.password_n,
        r: stored!.password_r,
        p: stored!.password_p,
        keyLength: stored!.password_key_length,
        salt: stored!.password_salt,
        hash: stored!.password_hash,
      },
    });
    expect(completed).toMatchObject({ ok: false, status: 401, body: { error: { code: "not_signed_in" } } });
    const started = await call(installed, "startTwoStep", {
      gate: gateInputFor("twoStepStart", tess.cookies, { account: tess.accountId }),
      ticket: (turnOn as { value: { ticket: string } }).value.ticket,
      outcome: "success",
      deploymentKey: installed.env.DEPLOYMENT_KEY,
    });
    expect(started).toMatchObject({ ok: false, status: 401, body: { error: { code: "not_signed_in" } } });
    expect(await snapshot(installed)).toBe(after);
    expect(await rows(installed, `SELECT account_id FROM ${TWO_STEP_SETUPS_TABLE}`)).toEqual([]);
  });

  it("refuses a sign-in whose password step was done before the change and completed after signin_failed", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-signin-flight", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const attempt = await call(installed, "signInAttempt", { email: tess.email, address: "198.51.100.40", cookies: {} });
    expect(attempt.ok).toBe(true);
    const { ticket } = (attempt as { value: { ticket: string } }).value;
    expect((await changeEmail(admin, tess.accountId, "tess.new@acme.test", 1)).status).toBe(200);
    expect(await call(installed, "completeSignIn", { ticket, outcome: "success" })).toMatchObject({ ok: false, status: 401, body: { error: { code: "signin_failed" } } });
    expect(Number((await rows(installed, `SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE} WHERE user_id = ?`, tess.accountId))[0]!.n)).toBe(0);
  });

  it("refuses an email an active account holds, then a deactivated one's in another case with spaces, account_email_taken on email, writing nothing and keeping the sessions (criterion 10)", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-taken", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
    const dora = await gateAccountOn(installed, { email: "dora@acme.test", name: "Dora Deactivated" });
    expect((await deactivate(admin, dora.accountId, 1)).status).toBe(200);
    const before = await snapshot(installed);
    for (const email of [otto.email, "  DORA@Acme.TEST "]) {
      const response = await changeEmail(admin, tess.accountId, email, 1);
      expect(response.status, email).toBe(409);
      expect(await refusalOf(response, [email.trim(), email.trim().toLowerCase()]), email).toEqual({
        code: "account_email_taken",
        message: "Another account already uses that email. Nothing was changed.",
        field: "email",
      });
    }
    expect(await snapshot(installed)).toBe(before);
    expect(await cookieAnswer(installed, tess.cookies)).toEqual({ status: 200 });
  });

  it("refuses a live invitation's email account_email_invited on email, writing nothing; an expired invitation's succeeds (criterion 10)", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-invited", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const invited = await post(installed.env, ROUTES.invite.path, { accountId: admin.accountId, email: "ivy@acme.test", name: "Ivy Invited", role: "standard" }, { cookies: admin.cookies });
    expect(invited.status, await invited.clone().text()).toBe(200);
    await invited.arrayBuffer();
    const before = await snapshot(installed);
    const response = await changeEmail(admin, tess.accountId, "Ivy@acme.test", 1);
    expect(response.status).toBe(409);
    expect(await refusalOf(response, ["ivy@acme.test", "Ivy@acme.test"])).toEqual({
      code: "account_email_invited",
      message: "An invitation is waiting for that email. Cancel it in Users first. Nothing was changed.",
      field: "email",
    });
    expect(await snapshot(installed)).toBe(before);
    expect(await cookieAnswer(installed, tess.cookies)).toEqual({ status: 200 });

    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${INVITATIONS_TABLE} SET expires_at = ?`, Date.now() - 1));
    expect(await answer(await changeEmail(admin, tess.accountId, "ivy@acme.test", 1))).toMatchObject({ status: 200, body: { email: "ivy@acme.test", version: 2 } });
  });

  it("allows a cancelled invitation's email: its sender's deactivation cancelled it, unexpired", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-cancelled", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Admin", role: "administrator" });
    const invited = await post(installed.env, ROUTES.invite.path, { accountId: otto.accountId, email: "ivy@acme.test", name: "Ivy Invited", role: "standard" }, { cookies: otto.cookies });
    expect(invited.status, await invited.clone().text()).toBe(200);
    await invited.arrayBuffer();
    expect((await deactivate(admin, otto.accountId, 1)).status).toBe(200);
    const [invitation] = await rows(installed, `SELECT expires_at, cancelled_at FROM ${INVITATIONS_TABLE}`);
    expect(invitation!.cancelled_at).not.toBeNull();
    expect(Number(invitation!.expires_at)).toBeGreaterThan(Date.now());
    expect(await answer(await changeEmail(admin, tess.accountId, "ivy@acme.test", 1))).toMatchObject({ status: 200, body: { email: "ivy@acme.test", version: 2 } });
  });

  it("answers the same address in another case with success, writing nothing and ending nothing", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-same", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    await runInDurableObject(installed.stub, async (instance: Installation, state) => {
      const key = await instance.signIn.emailKey("tess@acme.test");
      state.storage.sql.exec(`INSERT INTO ${EMAIL_FAILURES_TABLE} (email_key, failures, last_failure_at, clears_at) VALUES (?, 1, ?, ?)`, key, Date.now(), Date.now() + 60_000);
    });
    const before = await snapshot(installed);
    expect(await answer(await changeEmail(admin, tess.accountId, " TESS@acme.test", 1))).toEqual({
      status: 200,
      body: { id: tess.accountId, name: "Tess Standard", email: "tess@acme.test", role: "standard", active: true, version: 1 },
    });
    expect(await snapshot(installed)).toBe(before);
    expect(await cookieAnswer(installed, tess.cookies)).toEqual({ status: 200 });
  });

  it("refuses user_changed at another version and account_not_found for an unknown account, writing nothing", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-version", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const before = await snapshot(installed);
    expect(await answer(await changeEmail(admin, tess.accountId, "tess.new@acme.test", 2))).toEqual({ status: 409, code: "user_changed" });
    // The version is checked before the email: the email she has, at another version, is refused too.
    expect(await answer(await changeEmail(admin, tess.accountId, "tess@acme.test", 2))).toEqual({ status: 409, code: "user_changed" });
    expect(await answer(await changeEmail(admin, crypto.randomUUID(), "tess.new@acme.test", 1))).toEqual({ status: 404, code: "account_not_found" });
    expect(await snapshot(installed)).toBe(before);
  });

  it("writes a deactivated account's email with the version raised, ending nothing: its kept hashes stay and its old cookies are still access_changed", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-deactivated", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    expect((await deactivate(admin, tess.accountId, 1)).status).toBe(200);
    const kept = await rows(installed, `SELECT * FROM ${SESSIONS_DEACTIVATED_TABLE} ORDER BY token_hash`);
    expect(kept).toHaveLength(1);
    expect(await answer(await changeEmail(admin, tess.accountId, "tess.new@acme.test", 2))).toEqual({
      status: 200,
      body: { id: tess.accountId, name: "Tess Standard", email: "tess.new@acme.test", role: "standard", active: false, version: 3 },
    });
    expect(await rows(installed, `SELECT * FROM ${SESSIONS_DEACTIVATED_TABLE} ORDER BY token_hash`)).toEqual(kept);
    expect(await cookieAnswer(installed, tess.cookies)).toEqual({ status: 403, code: "access_changed" });
  });

  it("leaves two-step, the password, memberships and the invitations the person sent unchanged (D-14)", async () => {
    const admin = await gateAdministrator("account-admin-changes-email-unchanged", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Admin", role: "administrator" });
    // Otto has two-step verification on with recovery codes, a membership and an invitation he sent.
    await turnedOnByRoutes(installed.env, otto.cookies, GATE_PASSWORD);
    const projectId = await projectCreatedBy(admin, "Head office");
    await insertMembership(installed, { projectId, accountId: otto.accountId, role: "editor" });
    const invited = await post(installed.env, ROUTES.invite.path, { accountId: otto.accountId, email: "ivy@acme.test", name: "Ivy Invited", role: "standard" }, { cookies: otto.cookies });
    expect(invited.status, await invited.clone().text()).toBe(200);
    await invited.arrayBuffer();
    const columns = `id, name, role, active, password_salt, password_hash, created_at`;
    const kept = async () => ({
      user: await rows(installed, `SELECT ${columns} FROM ${USERS_TABLE} WHERE id = ?`, otto.accountId),
      twoStep: await rows(installed, `SELECT * FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, otto.accountId),
      recoveryCodes: await rows(installed, `SELECT * FROM ${RECOVERY_CODES_TABLE} ORDER BY 1, 2`),
      memberships: await rows(installed, `SELECT * FROM ${PROJECT_MEMBERS_TABLE} ORDER BY 1, 2`),
      invitations: await rows(installed, `SELECT * FROM ${INVITATIONS_TABLE}`),
    });
    const before = await kept();
    expect(before.twoStep).toHaveLength(1);
    expect(before.recoveryCodes.length).toBeGreaterThan(0);
    expect(before.memberships).toHaveLength(1);
    expect(before.invitations).toHaveLength(1);
    expect((await changeEmail(admin, otto.accountId, "otto.new@acme.test", 1)).status).toBe(200);
    expect(await kept()).toEqual(before);
  });
});

describe("the administrator's sign out everywhere (D-16)", { timeout: 600_000 }, () => {
  it("ends every session of a person (three, and a tombstoned cookie) and everything in flight, keeping the version and every tombstone", async () => {
    const { admin, eve, old } = await scene("sign-out");
    const { installed } = admin;
    const hashes = (await Promise.all(old.map((cookie) => hashOf(installed, cookie.cookies)))) as string[];
    const rotations = await rows(installed, `SELECT * FROM ${SESSION_ROTATIONS_TABLE} ORDER BY old_hash, new_hash`);
    expect(await answer(await signOutEverywhere(admin, eve.accountId))).toEqual({
      status: 200,
      body: { id: eve.accountId, name: "Eve Editor", email: "eve@acme.test", role: "standard", active: true, version: 1 },
    });
    expect(await inFlight(installed, eve.accountId, hashes)).toEqual({ sessions: 0, details: 0, pending: 0, tickets: 0, accountChecks: 0, passwordChecks: 0, setups: 0 });
    expect(await rows(installed, `SELECT * FROM ${SESSION_ROTATIONS_TABLE} ORDER BY old_hash, new_hash`)).toEqual(rotations);
    expect(await rows(installed, `SELECT * FROM ${SESSIONS_DEACTIVATED_TABLE}`)).toEqual([]);
    for (const { label, cookies } of old) expect(await cookieAnswer(installed, cookies), label).toEqual({ status: 401, code: "not_signed_in" });
    expect(await cookieAnswer(installed, admin.cookies)).toEqual({ status: 200 });
    // The password still works.
    expect((await signIn(installed.env, eve.email, GATE_PASSWORD)).status).toBe(200);
  });

  it("succeeds on a deactivated account, ending nothing: its kept hashes stay; an unknown account is account_not_found", async () => {
    const admin = await gateAdministrator("account-admin-changes-sign-out-deactivated", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    expect((await deactivate(admin, tess.accountId, 1)).status).toBe(200);
    const before = await snapshot(installed);
    expect(await answer(await signOutEverywhere(admin, tess.accountId))).toMatchObject({ status: 200, body: { id: tess.accountId, active: false, version: 2 } });
    expect(await snapshot(installed)).toBe(before);
    expect(await cookieAnswer(installed, tess.cookies)).toEqual({ status: 403, code: "access_changed" });
    expect(await answer(await signOutEverywhere(admin, crypto.randomUUID()))).toEqual({ status: 404, code: "account_not_found" });
  });
});

describe("acting on oneself (D-11, D-16)", { timeout: 600_000 }, () => {
  it("an administrator who signs themself out everywhere is signed out", async () => {
    const admin = await gateAdministrator("account-admin-changes-self-sign-out", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    expect(await answer(await signOutEverywhere(admin, admin.accountId))).toMatchObject({ status: 200, body: { id: admin.accountId, version: 1 } });
    expect(await cookieAnswer(admin.installed, admin.cookies)).toEqual({ status: 401, code: "not_signed_in" });
  });

  it("an administrator who changes their own email is signed out and signs in with the new one", async () => {
    const admin = await gateAdministrator("account-admin-changes-self-email", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    expect(await answer(await changeEmail(admin, admin.accountId, "ann.new@acme.test", 1))).toMatchObject({ status: 200, body: { email: "ann.new@acme.test", version: 2 } });
    expect(await cookieAnswer(admin.installed, admin.cookies)).toEqual({ status: 401, code: "not_signed_in" });
    expect((await signIn(admin.installed.env, "ann.new@acme.test", GATE_PASSWORD)).status).toBe(200);
  });

  // SCRUM-307: a change that ends the request's own session clears its cookie, as sign-out does.
  async function ownAdmin(name: string) {
    const admin = await gateAdministrator(`account-admin-changes-${name}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const identifier = await runInDurableObject(admin.installed.stub, (instance: Installation) => instance.signIn.identifier());
    return { admin, identifier, cleared: [clearSessionCookieLine(identifier)] };
  }
  const entry = (admin: GateBrowser, email: string, version: number) => ({ id: admin.accountId, name: "Ann Admin", email, role: "administrator", active: true, version });

  it("clears the session cookie with sign-out's own line when the person's own email change ends the session", async () => {
    const { admin, cleared } = await ownAdmin("own-email-cookie");
    const response = await changeEmail(admin, admin.accountId, "ann.new@acme.test", 1);
    expect(response.headers.getSetCookie()).toEqual(cleared);
    // The body is the bare entry: the object's extra field never reaches the page.
    expect(await response.json()).toEqual(entry(admin, "ann.new@acme.test", 2));
    const out = await signOut(admin.installed.env, { cookies: admin.cookies });
    expect(out.headers.getSetCookie()).toEqual(cleared);
  });

  it("clears the session cookie when the person signs themself out everywhere", async () => {
    const { admin, cleared } = await ownAdmin("own-sign-out-cookie");
    const response = await signOutEverywhere(admin, admin.accountId);
    expect(response.headers.getSetCookie()).toEqual(cleared);
    expect(await response.json()).toEqual(entry(admin, "ann@acme.test", 1));
  });

  it("sends no cookie for a change to another person, an unchanged own email or a refused change, and the session goes on", async () => {
    const { admin } = await ownAdmin("cookie-kept");
    const tess = await gateAccountOn(admin.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const changes: [string, () => Promise<Response>, number][] = [
      ["another's email", () => changeEmail(admin, tess.accountId, "tess.new@acme.test", 1), 200],
      ["another's sign out", () => signOutEverywhere(admin, tess.accountId), 200],
      ["own email unchanged", () => changeEmail(admin, admin.accountId, "ann@acme.test", 1), 200],
      ["a stale version", () => changeEmail(admin, admin.accountId, "ann.new@acme.test", 9), 409],
      ["an email in use", () => changeEmail(admin, admin.accountId, "tess.new@acme.test", 1), 409],
    ];
    for (const [label, change, status] of changes) {
      const response = await change();
      expect(response.status, label).toBe(status);
      expect(response.headers.getSetCookie(), label).toEqual([]);
      await response.arrayBuffer();
    }
    expect(await cookieAnswer(admin.installed, admin.cookies)).toEqual({ status: 200 });
  });

  it("clears nothing for a request on a cookie that a newer sign-in of the browser replaced", async () => {
    const { admin } = await ownAdmin("cookie-replaced");
    const newer = await signedIn(admin.installed.env, "ann@acme.test", GATE_PASSWORD, { cookies: admin.cookies });
    for (const change of [() => changeEmail(admin, admin.accountId, "ann.new@acme.test", 1), () => signOutEverywhere(admin, admin.accountId)]) {
      const response = await change();
      expect(response.headers.getSetCookie()).toEqual([]);
      expect(await answer(response)).toEqual({ status: 401, code: "not_signed_in" });
    }
    expect(await cookieAnswer(admin.installed, newer)).toEqual({ status: 200 });
  });

  it("keeps the cookie on the person's own deactivation, so the next request answers access_changed", async () => {
    const { admin } = await ownAdmin("own-deactivation-cookie");
    await gateAccountOn(admin.installed, { email: "ada@acme.test", name: "Ada Admin", role: "administrator" });
    const response = await deactivate(admin, admin.accountId, 1);
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toEqual([]);
    await response.arrayBuffer();
    expect(await cookieAnswer(admin.installed, admin.cookies)).toEqual({ status: 403, code: "access_changed" });
  });
});

describe("the refusals (criterion 8; standing rule 13)", { timeout: 600_000 }, () => {
  const changes: [string, (who: GateBrowser, userId: string, options?: RequestOptions) => Promise<Response>][] = [
    ["accountRename", (who, userId, options) => rename(who, userId, "Tess Renamed", 1, options)],
    ["accountEmail", (who, userId, options) => changeEmail(who, userId, "tess.new@acme.test", 1, options)],
    ["accountSignOut", (who, userId, options) => signOutEverywhere(who, userId, options)],
  ];

  it("refuses each for a standard user administrator_only, signed out not_signed_in, another page's account account_changed, writing nothing", async () => {
    const admin = await gateAdministrator("account-admin-changes-refusals", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const sam = await gateAccountOn(installed, { email: "sam@acme.test", name: "Sam Standard" });
    const before = await snapshot(installed);
    for (const [route, change] of changes) {
      expect(await answer(await change(sam, tess.accountId)), `${route} standard`).toEqual({ status: 403, code: "administrator_only" });
      expect(await answer(await change(admin, tess.accountId, { cookies: {} })), `${route} signed out`).toEqual({ status: 401, code: "not_signed_in" });
      expect(await answer(await change(admin, tess.accountId, { accountId: sam.accountId })), `${route} another account`).toEqual({ status: 409, code: "account_changed" });
    }
    expect(await snapshot(installed)).toBe(before);
  });

  it("refuses each without the app's header, or from another origin, origin_refused, writing nothing", async () => {
    const admin = await gateAdministrator("account-admin-changes-origin", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const before = await snapshot(installed);
    for (const [route, change] of changes) {
      for (const [how, options] of [
        ["no header", { header: null }],
        ["another origin", { origin: "https://elsewhere.test" }],
      ] as const) {
        expect(await answer(await change(admin, tess.accountId, options)), `${route} ${how}`).toEqual({ status: 403, code: "origin_refused" });
      }
    }
    expect(await snapshot(installed)).toBe(before);
    expect(installed.calls.get("renameAccount")).toBeUndefined();
    expect(installed.calls.get("changeAccountEmail")).toBeUndefined();
    expect(installed.calls.get("signAccountOut")).toBeUndefined();
  });

  it("refuses a malformed field invalid_input, writing nothing", async () => {
    const admin = await gateAdministrator("account-admin-changes-invalid", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = admin;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const before = await snapshot(installed);
    const cases: [string, string, Record<string, unknown>][] = [
      ["rename, empty name", RENAME_PATH, { userId: tess.accountId, name: "   ", version: 1 }],
      ["rename, no version", RENAME_PATH, { userId: tess.accountId, name: "Tess Renamed" }],
      ["email, not an email", EMAIL_PATH, { userId: tess.accountId, email: "not an email", version: 1 }],
      ["email, version 0", EMAIL_PATH, { userId: tess.accountId, email: "tess.new@acme.test", version: 0 }],
      ["sign out, no person", SIGN_OUT_PATH, {}],
      ["sign out, a version", SIGN_OUT_PATH, { userId: tess.accountId, version: 1 }],
    ];
    for (const [what, path, body] of cases) {
      const response = await send(admin, path, body);
      expect(response.status, what).toBe(400);
      expect((await refusalOf(response, ["not an email"])).code, what).toBe("invalid_input");
    }
    expect(await snapshot(installed)).toBe(before);
  });
});

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });

/** Fails the first call to `operation` as a bare reset would, after the object answered (a committed write). */
function resetOnce(operation: string): Wrap {
  let done = false;
  return async (name, _init, sendIt) => {
    const response = await sendIt();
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

describe("a bare reset (callObject)", { timeout: 600_000 }, () => {
  const cases: [string, (admin: GateBrowser, userId: string) => Promise<Response>, (installed: Installed, userId: string) => Promise<void>][] = [
    [
      "renameAccount",
      (admin, userId) => rename(admin, userId, "Tess Renamed", 1),
      async (installed, userId) => expect(await account(installed, userId)).toMatchObject({ name: "Tess Renamed", version: 2 }),
    ],
    [
      "changeAccountEmail",
      (admin, userId) => changeEmail(admin, userId, "tess.new@acme.test", 1),
      async (installed, userId) => expect(await account(installed, userId)).toMatchObject({ email: "tess.new@acme.test", version: 2 }),
    ],
    [
      "signAccountOut",
      (admin, userId) => signOutEverywhere(admin, userId),
      async (installed, userId) =>
        expect(Number((await rows(installed, `SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE} WHERE user_id = ?`, userId))[0]!.n)).toBe(0),
    ],
  ];
  for (const [operation, change, changed] of cases) {
    it(`on ${operation} is not retried: one call, the reply says it may have been saved, and the change was made once`, async () => {
      const admin = await gateAdministrator(`account-admin-changes-reset-${operation}`, resetOnce(operation), { name: "Ann Admin", email: "ann@acme.test" });
      const tess = await gateAccountOn(admin.installed, { email: "tess@acme.test", name: "Tess Standard" });
      const response = await quietly(() => change(admin, tess.accountId));
      expect(response.status).toBe(500);
      expect((await refusalOf(response, [])).code).toBe("may_have_been_saved");
      expect(admin.installed.calls.get(operation)).toBe(1);
      await changed(admin.installed, tess.accountId);
    });
  }
});
