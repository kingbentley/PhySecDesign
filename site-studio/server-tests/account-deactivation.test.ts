import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { IDLE_LIMIT_MS } from "../shared/signin";
import { TEST_ROUTES } from "../shared/testRoutes";
import { newSessionToken, sessionCookieName } from "../server/auth/session";
import { hashTicket } from "../server/auth/ticket";
import { INSTALLATION_NAME } from "../server/env";
import { callObject } from "../server/objects/call";
import type { Installation } from "../server/installation/Installation";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import {
  ADDRESS_FAILURES_TABLE,
  EMAIL_FAILURES_TABLE,
  MARKER_FAILURES_TABLE,
  MARKER_FLOORS_TABLE,
  PENDING_TABLE,
  PRUNE_BATCH,
  SESSION_DETAILS_TABLE,
  SESSION_ROTATIONS_TABLE,
  SESSIONS_DEACTIVATED_TABLE,
  SESSIONS_TABLE,
  SIGNIN_TABLES,
  TICKETS_TABLE,
} from "../server/installation/signInStore";
import {
  ACCOUNT_CHECK_TICKETS_TABLE,
  ACCOUNT_PASSWORD_TICKETS_TABLE,
  RECOVERY_CODES_TABLE,
  TWO_STEP_SETUPS_TABLE,
  TWO_STEP_TABLE,
} from "../server/installation/twoStepStore";
import { tableExists } from "./helpers";
import {
  gateAccountOn,
  gateAdministrator,
  gateInputFor,
  get,
  insertMembership,
  jarFrom,
  post,
  projectCreatedBy,
  readSession,
  refusalOf,
  setCookiesOf,
  signedIn,
  signIn,
  signOut,
  startedByRoutes,
  turnedOnByRoutes,
  GATE_PASSWORD,
  TWO_STEP_CONFIRM_PATH,
  type GateBrowser,
  type Installed,
  operationIdAt,
} from "./signin-helpers";

// Deactivation and reactivation end everything in flight and decide the old cookies (story 1.9,
// spec 2; D-1, D-2, D-8): in the deactivating step the account's sessions, their details, its pending
// second steps, sign-in tickets, account checks and unconfirmed set-up are gone, the hash of each live
// session and live tombstone is kept until that cookie would have stopped working anyway, and its
// unused invitations are cancelled; each old cookie is then refused access_changed on every gated
// class while the account is inactive, and not_signed_in after reactivation, which revives nothing.
// Owns criteria 3, 4 and 10; deferred-intake rows A3, B3 (the deletions), B4 and C2. Every value is
// made up for the test.

const routes = TEST_ROUTES!;

/** The status and refusal code of a reply, or its status and body when it answered. */
async function answer(response: Response): Promise<{ status: number; code?: string; body?: unknown }> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  return { status: response.status, code: (await refusalOf(response, [])).code };
}

function call(installed: Installed, operation: string, input: unknown) {
  return callObject(installed.env.INSTALLATION, installed.env.INSTALLATION.idFromName(INSTALLATION_NAME), operation, input);
}

function deactivate(admin: GateBrowser, userId: string, version: number) {
  return post(admin.installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId, version }, { cookies: admin.cookies });
}

function reactivate(admin: GateBrowser, userId: string, version: number) {
  return post(admin.installed.env, ROUTES.accountReactivate.path, { accountId: admin.accountId, userId, version }, { cookies: admin.cookies });
}

/** A presented cookie set's session hash, as the gate makes it. */
function hashOf(installed: Installed, cookies: Record<string, string>): Promise<string | null> {
  return runInDurableObject(installed.stub, async (instance: Installation) => (await instance.gate.identify(gateInputFor("testPersonOnly", cookies))).tokenHash);
}

function rows(installed: Installed, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

function keptRows(installed: Installed, userId: string) {
  return rows(installed, `SELECT token_hash, user_id, until FROM ${SESSIONS_DEACTIVATED_TABLE} WHERE user_id = ? ORDER BY token_hash`, userId);
}

/** Each gated request the old cookies are tried on (criteria 3, 9, 10): read, change, person only, an account change, the list, and the administrator-only read. */
function gatedRequests(who: GateBrowser, projectId: string, cookies: Record<string, string>): [string, () => Promise<Response>][] {
  const target = who.installed.env;
  return [
    ["testProjectRead", () => get(target, `${routes.testProjectRead.path}?projectId=${encodeURIComponent(projectId)}`, { cookies })],
    ["testProjectChange", () => post(target, routes.testProjectChange.path, { accountId: who.accountId, projectId, operationId: operationIdAt() }, { cookies })],
    ["testPersonOnly", () => post(target, routes.testPersonOnly.path, { accountId: who.accountId, projectId }, { cookies })],
    ["accountName", () => post(target, ROUTES.accountName.path, { accountId: who.accountId, name: "Eve Changed" }, { cookies })],
    ["projects", () => get(target, ROUTES.projects.path, { cookies })],
    ["accounts", () => get(target, ROUTES.accounts.path, { cookies })],
  ];
}

interface Scene {
  admin: GateBrowser;
  eve: GateBrowser;
  p: string;
  /** Eve's four old cookies: three live sessions and the tombstoned cookie a sign-in replaced. */
  old: { label: string; cookies: Record<string, string> }[];
  setupId: string;
  /** Two open turn-on checks and one open password-change check, made before the deactivation. */
  turnOnTickets: [string, string];
  invitationSecret: string;
}

/**
 * Administrator Eve, an Editor of P, with everything a deactivation must end: three live sessions,
 * one of them just replaced by a sign-in on the same browser (leaving a live tombstone), a fourth
 * browser past the password step of a two-step sign-in, a sign-in ticket, open account checks, an
 * unconfirmed two-step set-up and an unused invitation she sent. Her pending second step is written
 * straight into its table: she has two-step verification off, so that her set-up can be open.
 */
async function scene(name: string): Promise<Scene> {
  const admin = await gateAdministrator(`account-deactivation-${name}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
  const { installed } = admin;
  const eve = await gateAccountOn(installed, { email: "eve@acme.test", name: "Eve Editor", role: "administrator" });
  const p = await projectCreatedBy(admin, "Head office");
  await insertMembership(installed, { projectId: p, accountId: eve.accountId, role: "editor" });
  const second = await signedIn(installed.env, eve.email, GATE_PASSWORD);
  const replaced = await signedIn(installed.env, eve.email, GATE_PASSWORD);
  const third = await signedIn(installed.env, eve.email, GATE_PASSWORD, { cookies: replaced });

  const started = await startedByRoutes(installed.env, eve.cookies, GATE_PASSWORD);
  const check = async (purpose: "turn_on" | "change_password") => {
    // The password change's route carries the page binding (story 1.6).
    const gate = purpose === "turn_on" ? gateInputFor("twoStepStart", eve.cookies, { account: eve.accountId }) : gateInputFor("accountPassword", eve.cookies, { account: eve.accountId });
    const made = await call(installed, "accountCheck", { gate, address: "unknown", purpose, deploymentKey: installed.env.DEPLOYMENT_KEY });
    expect(made.ok, JSON.stringify(made)).toBe(true);
    return (made as { value: { ticket: string } }).value.ticket;
  };
  const turnOnTickets: [string, string] = [await check("turn_on"), await check("turn_on")];
  await check("change_password");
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
  const invited = await post(installed.env, ROUTES.invite.path, { accountId: eve.accountId, email: "ivy@acme.test", name: "Ivy Invited", role: "administrator" }, { cookies: eve.cookies });
  expect(invited.status, await invited.clone().text()).toBe(200);
  const { link } = (await invited.json()) as { link: string };

  return {
    admin,
    eve,
    p,
    old: [
      { label: "the first session", cookies: eve.cookies },
      { label: "the second session", cookies: second },
      { label: "the replacing session", cookies: third },
      { label: "the tombstoned cookie", cookies: replaced },
    ],
    setupId: started.setupId,
    turnOnTickets,
    invitationSecret: link.slice(link.indexOf("#") + 1),
  };
}

/** Everything of Eve's a deactivation must end, by table. */
async function inFlight(installed: Installed, userId: string, hashes: string[]) {
  const count = async (table: string, column: string) =>
    Number((await rows(installed, `SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`, userId))[0]!.n);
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

describe("deactivation ends everything in flight (story 1.9, criteria 3 and 10; D-1, D-2, D-8)", { timeout: 600_000 }, () => {
  it("ends every session, pending second step, sign-in ticket, account check and set-up in the deactivating step, keeps the four live hashes until each would have stopped working, and cancels the unused invitation", async () => {
    const { admin, eve, old } = await scene("everything");
    const { installed } = admin;
    const hashes = (await Promise.all(old.map((cookie) => hashOf(installed, cookie.cookies)))) as string[];
    expect(await inFlight(installed, eve.accountId, hashes)).toEqual({ sessions: 3, details: 3, pending: 1, tickets: 1, accountChecks: 2, passwordChecks: 1, setups: 1 });
    // What each kept hash's time must be: a session's idle end or its 30-day end, whichever is first;
    // the tombstone's own end or its successor's, whichever is first.
    const sessions = await rows(installed, `SELECT token_hash, last_used_at, expires_at FROM ${SESSIONS_TABLE} WHERE user_id = ?`, eve.accountId);
    const sessionUntil = new Map(sessions.map((row) => [String(row.token_hash), Math.min(Number(row.expires_at), Number(row.last_used_at) + IDLE_LIMIT_MS)]));
    const tombstone = (await rows(installed, `SELECT old_hash, until, new_hash FROM ${SESSION_ROTATIONS_TABLE} WHERE old_hash = ?`, hashes[3]))[0]!;
    expect(tombstone.new_hash).toBe(hashes[2]);
    const expected = [
      ...[hashes[0]!, hashes[1]!, hashes[2]!].map((hash) => ({ token_hash: hash, user_id: eve.accountId, until: sessionUntil.get(hash)! })),
      { token_hash: hashes[3]!, user_id: eve.accountId, until: Math.min(Number(tombstone.until), sessionUntil.get(hashes[2]!)!) },
    ].sort((a, b) => (a.token_hash < b.token_hash ? -1 : 1));

    const before = Date.now();
    expect(await answer(await deactivate(admin, eve.accountId, 1))).toEqual({
      status: 200,
      body: { id: eve.accountId, name: "Eve Editor", email: "eve@acme.test", role: "administrator", active: false, version: 2 },
    });
    expect(await inFlight(installed, eve.accountId, hashes)).toEqual({ sessions: 0, details: 0, pending: 0, tickets: 0, accountChecks: 0, passwordChecks: 0, setups: 0 });
    expect(await keptRows(installed, eve.accountId)).toEqual(expected);
    // Only hashes are kept: no column holds anything but the hash, the account and the time.
    expect(Object.keys((await rows(installed, `SELECT * FROM ${SESSIONS_DEACTIVATED_TABLE}`))[0]!).sort()).toEqual(["token_hash", "until", "user_id"]);
    // The invitation she sent is kept with its sender's name and role, marked cancelled in that step (D-8).
    const [invitation] = await rows(installed, `SELECT email, role, inviter_id, inviter_name, cancelled_at FROM ${INVITATIONS_TABLE}`);
    expect(invitation).toMatchObject({ email: "ivy@acme.test", role: "administrator", inviter_id: eve.accountId, inviter_name: "Eve Editor" });
    expect(Number(invitation!.cancelled_at)).toBeGreaterThanOrEqual(before);
    // The administrator's own session is untouched.
    expect((await answer(await get(installed.env, ROUTES.accounts.path, { cookies: admin.cookies }))).status).toBe(200);
  });

  it("refuses each old cookie, the tombstoned one included, access_changed 403 on its next request on every gated class, distinct from not_signed_in 401; the account check it completes is refused access_changed", async () => {
    const { admin, eve, p, old, turnOnTickets } = await scene("next-request");
    const { installed } = admin;
    expect((await deactivate(admin, eve.accountId, 1)).status).toBe(200);
    const usersBefore = JSON.stringify(await rows(installed, `SELECT * FROM ${USERS_TABLE} ORDER BY id`));
    for (const { label, cookies } of old) {
      for (const [route, request] of gatedRequests(eve, p, cookies)) {
        const response = await request();
        expect(response.status, `${label} on ${route}`).toBe(403);
        expect(await refusalOf(response, []), `${label} on ${route}`).toEqual({ code: "access_changed", message: REFUSALS.access_changed.message, accountId: eve.accountId });
      }
    }
    // Criterion 10: the same change without a cookie is not_signed_in, a different code, status and text.
    const signedOutChange = await post(installed.env, routes.testProjectChange.path, { accountId: eve.accountId, projectId: p, operationId: operationIdAt() }, { cookies: {} });
    expect(signedOutChange.status).toBe(401);
    expect(await refusalOf(signedOutChange, [])).toEqual({ code: "not_signed_in", message: REFUSALS.not_signed_in.message });
    // The rename was refused: nothing written.
    expect(JSON.stringify(await rows(installed, `SELECT * FROM ${USERS_TABLE} ORDER BY id`))).toBe(usersBefore);

    // The open account check, completed with an old cookie: its ticket is gone, and the answer is the gate's.
    const completed = await call(installed, "startTwoStep", {
      gate: gateInputFor("twoStepStart", eve.cookies, { account: eve.accountId }),
      ticket: turnOnTickets[0],
      outcome: "success",
      deploymentKey: installed.env.DEPLOYMENT_KEY,
    });
    expect(completed).toMatchObject({ ok: false, status: 403, body: { error: { code: "access_changed" } } });
    expect(await rows(installed, `SELECT ticket FROM ${ACCOUNT_CHECK_TICKETS_TABLE}`)).toEqual([]);
  });

  it("a completion presenting a deactivated session still consumes the ticket it presents, then is refused access_changed (D-2's earlyAdmitted)", async () => {
    const { admin, eve, turnOnTickets } = await scene("early-admitted");
    const { installed } = admin;
    // The ticket's row as made before the deactivation, written back after it, as if it had survived.
    const [ticketRow] = await rows(installed, `SELECT * FROM ${ACCOUNT_CHECK_TICKETS_TABLE} WHERE ticket = ?`, await hashTicket(turnOnTickets[0]!));
    expect((await deactivate(admin, eve.accountId, 1)).status).toBe(200);
    await runInDurableObject(installed.stub, (_instance, state) => {
      const columns = Object.keys(ticketRow!);
      state.storage.sql.exec(`INSERT INTO ${ACCOUNT_CHECK_TICKETS_TABLE} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`, ...Object.values(ticketRow!));
    });
    const completed = await call(installed, "startTwoStep", {
      gate: gateInputFor("twoStepStart", eve.cookies, { account: eve.accountId }),
      ticket: turnOnTickets[0],
      outcome: "success",
      deploymentKey: installed.env.DEPLOYMENT_KEY,
    });
    expect(completed).toMatchObject({ ok: false, status: 403, body: { error: { code: "access_changed" } } });
    expect(await rows(installed, `SELECT ticket FROM ${ACCOUNT_CHECK_TICKETS_TABLE} WHERE ticket = ?`, await hashTicket(turnOnTickets[0]!))).toEqual([]);
    expect(await rows(installed, `SELECT account_id FROM ${TWO_STEP_SETUPS_TABLE}`)).toEqual([]);
  });

  it("signs an old cookie out with success, ending nothing; the session read answers signed out and keeps the cookie, so a later reading still says access_changed, until the session would have ended by itself", async () => {
    const { admin, eve, old } = await scene("signout-read");
    const { installed } = admin;
    expect((await deactivate(admin, eve.accountId, 1)).status).toBe(200);
    const kept = await keptRows(installed, eve.accountId);
    // A plain session's cookie and the tombstoned one (whose tombstone still names a deleted successor).
    for (const cookie of [old[1]!, old[3]!]) {
      expect((await signOut(installed.env, { cookies: cookie.cookies })).status, cookie.label).toBe(200);
      expect(await keptRows(installed, eve.accountId), cookie.label).toEqual(kept);
    }

    const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
    const read = await readSession(installed.env, { cookies: old[0]!.cookies });
    expect(read.status).toBe(200);
    expect(setCookiesOf(read).find((cookie) => cookie.name === sessionCookieName(identifier))).toBeUndefined();
    expect(await read.json()).toEqual({ signedIn: false, installationName: "Acme Security", passwordResetByEmail: false });
    // The open page's reading of a project, after its reading of the session (version 6 story 2.3, E03-REQ-18).
    const project = await get(installed.env, `${ROUTES.project.path}?id=${crypto.randomUUID()}`, { cookies: old[0]!.cookies });
    expect((await refusalOf(project, [])).code).toBe("access_changed");
    // Past its own end the kept hash says nothing more: signed out, and cleared.
    await runInDurableObject(installed.stub, (_instance: Installation, state) => void state.storage.sql.exec(`UPDATE ${SESSIONS_DEACTIVATED_TABLE} SET until = 0 WHERE user_id = ?`, eve.accountId));
    const later = await readSession(installed.env, { cookies: old[0]!.cookies });
    expect(setCookiesOf(later).find((cookie) => cookie.name === sessionCookieName(identifier))).toMatchObject({ value: "", attributes: { "max-age": "0" } });
  });

  it("refuses the cancelled invitation's read and accept invitation_cancelled (story 1.11, D-8, D-9), before and after the sender's reactivation", async () => {
    const { admin, eve, invitationSecret } = await scene("invitation");
    const { installed } = admin;
    expect((await deactivate(admin, eve.accountId, 1)).status).toBe(200);
    const tryLink = async () => {
      const read = await post(installed.env, ROUTES.invitationRead.path, { secret: invitationSecret });
      expect((await refusalOf(read, [invitationSecret])).code).toBe("invitation_cancelled");
      const accepted = await post(installed.env, ROUTES.acceptInvite.path, { secret: invitationSecret, name: "Ivy Invited", password: "another made-up passphrase" });
      expect((await refusalOf(accepted, [invitationSecret])).code).toBe("invitation_cancelled");
    };
    await tryLink();
    expect((await reactivate(admin, eve.accountId, 2)).status).toBe(200);
    await tryLink();
    expect(Number((await rows(installed, `SELECT COUNT(*) AS n FROM ${USERS_TABLE} WHERE email = 'ivy@acme.test'`))[0]!.n)).toBe(0);
    expect((await rows(installed, `SELECT cancelled_at FROM ${INVITATIONS_TABLE}`))[0]!.cancelled_at).not.toBeNull();
  });
});

describe("reactivation (story 1.9, criterion 4; D-1, D-8)", { timeout: 600_000 }, () => {
  it("deletes the kept hashes, so each old cookie is not_signed_in 401 and the session read answers signed out; a fresh sign-in succeeds; nothing begun before completes", async () => {
    const { admin, eve, p, old, setupId, turnOnTickets } = await scene("reactivate");
    const { installed } = admin;
    expect((await deactivate(admin, eve.accountId, 1)).status).toBe(200);
    expect(await keptRows(installed, eve.accountId)).toHaveLength(4);
    expect(await answer(await reactivate(admin, eve.accountId, 2))).toEqual({
      status: 200,
      body: { id: eve.accountId, name: "Eve Editor", email: "eve@acme.test", role: "administrator", active: true, version: 3 },
    });
    expect(await keptRows(installed, eve.accountId)).toEqual([]);
    // No session was created.
    expect(Number((await rows(installed, `SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE} WHERE user_id = ?`, eve.accountId))[0]!.n)).toBe(0);

    for (const { label, cookies } of old) {
      for (const [route, request] of gatedRequests(eve, p, cookies)) {
        const response = await request();
        expect(response.status, `${label} on ${route}`).toBe(401);
        expect((await refusalOf(response, [])).code, `${label} on ${route}`).toBe("not_signed_in");
      }
      expect(await (await readSession(installed.env, { cookies })).json(), label).toEqual({ signedIn: false, installationName: "Acme Security", passwordResetByEmail: false });
    }

    // The same password signs in, and the new session works (still an Editor of P, and an administrator).
    const fresh = await signedIn(installed.env, eve.email, GATE_PASSWORD);
    expect((await post(installed.env, routes.testProjectChange.path, { accountId: eve.accountId, projectId: p, operationId: operationIdAt() }, { cookies: fresh })).status).toBe(200);

    // Begun before: the set-up opened before the deactivation cannot be confirmed, and the account check
    // opened before it is answered as a missing ticket is.
    const confirmed = await post(installed.env, TWO_STEP_CONFIRM_PATH, { accountId: eve.accountId, setupId, code: "000000" }, { cookies: fresh });
    expect(await answer(confirmed)).toEqual({ status: 409, code: "two_step_setup_expired" });
    const complete = (ticket: string) =>
      call(installed, "startTwoStep", { gate: gateInputFor("twoStepStart", fresh, { account: eve.accountId }), ticket, outcome: "success", deploymentKey: installed.env.DEPLOYMENT_KEY });
    const missing = await complete("a".repeat(64));
    expect(missing.ok).toBe(false);
    expect(await complete(turnOnTickets[1])).toEqual(missing);
    expect(Number((await rows(installed, `SELECT COUNT(*) AS n FROM ${TWO_STEP_SETUPS_TABLE}`))[0]!.n)).toBe(0);
  });

  it("an account already active, or already inactive, at the current version: success, nothing written, the version kept", async () => {
    const admin = await gateAdministrator("account-deactivation-same-state");
    const pat = await gateAccountOn(admin.installed, { email: "pat@acme.test", name: "Pat Person" });
    const users = () => rows(admin.installed, `SELECT * FROM ${USERS_TABLE} ORDER BY id`);
    const before = JSON.stringify(await users());
    expect(await answer(await reactivate(admin, pat.accountId, 1))).toMatchObject({ status: 200, body: { active: true, version: 1 } });
    expect(JSON.stringify(await users())).toBe(before);
    expect(await answer(await deactivate(admin, pat.accountId, 1))).toMatchObject({ status: 200, body: { active: false, version: 2 } });
    const deactivated = JSON.stringify(await users());
    const kept = await keptRows(admin.installed, pat.accountId);
    expect(await answer(await deactivate(admin, pat.accountId, 2))).toMatchObject({ status: 200, body: { active: false, version: 2 } });
    expect(JSON.stringify(await users())).toBe(deactivated);
    expect(await keptRows(admin.installed, pat.accountId)).toEqual(kept);
  });

  it("leaves the marker floors and the sign-in failure counts as they were, through the deactivation and again through the reactivation (D-8; whole-story review, finding 2)", async () => {
    const admin = await gateAdministrator("account-deactivation-floors-and-counts");
    const { installed } = admin;
    const pat = await gateAccountOn(installed, { email: "pat@acme.test", name: "Pat Person" });
    // A password change sets Pat's marker floor (story 1.6, D-6); it does not raise the version (D-3).
    const changed = await post(installed.env, ROUTES.accountPassword.path, { accountId: pat.accountId, currentPassword: GATE_PASSWORD, newPassword: "a brand new long password" }, { cookies: pat.cookies });
    expect(changed.status, await changed.clone().text()).toBe(200);
    // A wrong password from Pat's browser, with its new marker and a known address: the email's, the
    // marker's and the address's counts are raised.
    const wrong = await signIn(installed.env, pat.email, "not the password at all", { cookies: jarFrom(changed, pat.cookies), address: "203.0.113.7" });
    expect({ status: wrong.status, code: (await refusalOf(wrong, [])).code }).toEqual({ status: 401, code: "signin_failed" });
    const snapshot = async () => ({
      floors: await rows(installed, `SELECT * FROM ${MARKER_FLOORS_TABLE} ORDER BY account_id`),
      emailFailures: await rows(installed, `SELECT * FROM ${EMAIL_FAILURES_TABLE} ORDER BY 1`),
      addressFailures: await rows(installed, `SELECT * FROM ${ADDRESS_FAILURES_TABLE} ORDER BY 1`),
      markerFailures: await rows(installed, `SELECT * FROM ${MARKER_FAILURES_TABLE} ORDER BY 1`),
    });
    const before = await snapshot();
    expect(before.floors.map((row) => row.account_id)).toContain(pat.accountId);
    expect(before.emailFailures).not.toHaveLength(0);
    expect(before.addressFailures).not.toHaveLength(0);
    expect(before.markerFailures).not.toHaveLength(0);

    expect(await answer(await deactivate(admin, pat.accountId, 1))).toMatchObject({ status: 200, body: { active: false, version: 2 } });
    expect(await snapshot()).toEqual(before);
    expect(await answer(await reactivate(admin, pat.accountId, 2))).toMatchObject({ status: 200, body: { active: true, version: 3 } });
    expect(await snapshot()).toEqual(before);
  });
});

describe("the kept hashes in the gate (story 1.9, D-1, D-2)", { timeout: 300_000 }, () => {
  /** `identify` then `decide` for the project list's route (a read naming no project), inside the object, at `at`. */
  function decidedAt(installed: Installed, cookies: Record<string, string>, at: number): Promise<string> {
    return runInDurableObject(installed.stub, async (instance: Installation) => {
      const caller = await instance.gate.identify(gateInputFor("projects", cookies));
      try {
        instance.gate.decide(caller, at, ["projects"]);
        return "admitted";
      } catch (error) {
        return String((error as { code?: unknown }).code);
      }
    });
  }

  it("answers access_changed only before the kept time: not_signed_in at and after it, and for a session already idle at the deactivation, which is not kept", async () => {
    const admin = await gateAdministrator("account-deactivation-kept-time");
    const { installed } = admin;
    const pat = await gateAccountOn(installed, { email: "pat@acme.test", name: "Pat Person" });
    const idle = await signedIn(installed.env, pat.email, GATE_PASSWORD);
    const idleHash = (await hashOf(installed, idle))!;
    // The second session's last use is moved past the idle limit, so it is dead at the deactivation.
    await runInDurableObject(installed.stub, (_instance, state) =>
      void state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET last_used_at = ? WHERE token_hash = ?`, Date.now() - IDLE_LIMIT_MS - 1_000, idleHash),
    );
    expect((await deactivate(admin, pat.accountId, 1)).status).toBe(200);
    const kept = await keptRows(installed, pat.accountId);
    expect(kept.map((row) => row.token_hash)).toEqual([await hashOf(installed, pat.cookies)]);
    const until = Number(kept[0]!.until);
    expect(await decidedAt(installed, pat.cookies, until - 1)).toBe("access_changed");
    expect(await decidedAt(installed, pat.cookies, until)).toBe("not_signed_in");
    expect(await decidedAt(installed, idle, Date.now())).toBe("not_signed_in");
    // No cookie at all, and a well-formed cookie no session ever had, stay not_signed_in.
    expect(await decidedAt(installed, {}, Date.now())).toBe("not_signed_in");
    const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
    expect(await decidedAt(installed, { [sessionCookieName(identifier)]: newSessionToken() }, Date.now())).toBe("not_signed_in");
  });

  it("answers a kept hash of an account active again, by a direct write that left the row, not_signed_in: only an inactive account's kept hash is access_changed", async () => {
    const admin = await gateAdministrator("account-deactivation-active-again");
    const { installed } = admin;
    const pat = await gateAccountOn(installed, { email: "pat@acme.test", name: "Pat Person" });
    expect((await deactivate(admin, pat.accountId, 1)).status).toBe(200);
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET active = 1 WHERE id = ?`, pat.accountId));
    expect(await keptRows(installed, pat.accountId)).toHaveLength(1);
    expect(await decidedAt(installed, pat.cookies, Date.now())).toBe("not_signed_in");
  });
});

describe("the kept-hash table (story 1.9, D-1; deferred row B4)", { timeout: 120_000 }, () => {
  it("is created with the session tables, listed among them, with its indexes on until and user_id", async () => {
    const admin = await gateAdministrator("account-deactivation-table");
    expect(SIGNIN_TABLES).toContain(SESSIONS_DEACTIVATED_TABLE);
    const shape = await runInDurableObject(admin.installed.stub, (_instance, state) => ({
      exists: tableExists(state.storage.sql, SESSIONS_DEACTIVATED_TABLE),
      columns: state.storage.sql.exec<{ name: string; type: string; notnull: number; pk: number }>(`PRAGMA table_info(${SESSIONS_DEACTIVATED_TABLE})`).toArray(),
      indexes: state.storage.sql
        .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND name NOT LIKE 'sqlite_%' ORDER BY name`, SESSIONS_DEACTIVATED_TABLE)
        .toArray()
        .map((row) => row.name),
    }));
    expect(shape.exists).toBe(true);
    expect(shape.columns.map((column) => [column.name, column.type, column.notnull, column.pk])).toEqual([
      ["token_hash", "TEXT", 0, 1],
      ["user_id", "TEXT", 1, 0],
      ["until", "INTEGER", 1, 0],
    ]);
    expect(shape.indexes).toEqual(["sessions_deactivated_until", "sessions_deactivated_user_id"]);
    const invitationColumns = await rows(admin.installed, `PRAGMA table_info(${INVITATIONS_TABLE})`);
    expect(invitationColumns.find((column) => column.name === "cancelled_at")).toMatchObject({ type: "INTEGER", notnull: 0 });
  });

  it("is pruned with the sessions in bounded steps: a sign-in attempt deletes at most PRUNE_BATCH rows past their time, oldest first, and none still kept", async () => {
    const admin = await gateAdministrator("account-deactivation-prune");
    const { installed } = admin;
    const now = Date.now();
    await runInDurableObject(installed.stub, (_instance, state) => {
      for (let n = 0; n < PRUNE_BATCH + 5; n += 1) {
        state.storage.sql.exec(`INSERT INTO ${SESSIONS_DEACTIVATED_TABLE} (token_hash, user_id, until) VALUES (?, 'someone', ?)`, n.toString(16).padStart(64, "0"), now - 100_000 + n);
      }
      state.storage.sql.exec(`INSERT INTO ${SESSIONS_DEACTIVATED_TABLE} (token_hash, user_id, until) VALUES (?, 'someone', ?)`, "f".repeat(64), now + 3_600_000);
    });
    expect((await call(installed, "signInAttempt", { email: "nobody@acme.test", address: "198.51.100.10", cookies: {} })).ok).toBe(true);
    const left = await rows(installed, `SELECT token_hash FROM ${SESSIONS_DEACTIVATED_TABLE} ORDER BY until`);
    expect(left.map((row) => row.token_hash)).toEqual([...[PRUNE_BATCH, PRUNE_BATCH + 1, PRUNE_BATCH + 2, PRUNE_BATCH + 3, PRUNE_BATCH + 4].map((n) => n.toString(16).padStart(64, "0")), "f".repeat(64)]);
  });
});

describe("two-step verification across deactivation (story 1.9, D-1, D-8; the orchestrator's ruling on set-ups, 2026-12-02)", { timeout: 300_000 }, () => {
  it("keeps a confirmed secret and its recovery codes through deactivation and reactivation, and the sign-in then still asks for the second step", async () => {
    const admin = await gateAdministrator("account-deactivation-two-step-on");
    const { installed } = admin;
    const pat = await gateAccountOn(installed, { email: "pat@acme.test", name: "Pat Person" });
    await turnedOnByRoutes(installed.env, pat.cookies, GATE_PASSWORD);
    const twoStepRows = () =>
      runInDurableObject(installed.stub, (_instance, state) =>
        JSON.stringify([
          state.storage.sql.exec(`SELECT * FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, pat.accountId).toArray(),
          state.storage.sql.exec(`SELECT * FROM ${RECOVERY_CODES_TABLE} WHERE account_id = ? ORDER BY code_hash`, pat.accountId).toArray(),
        ]),
      );
    const before = await twoStepRows();
    expect(JSON.parse(before)[0]).toHaveLength(1);
    expect(JSON.parse(before)[1]).toHaveLength(10);
    expect((await deactivate(admin, pat.accountId, 1)).status).toBe(200);
    expect(await twoStepRows()).toBe(before);
    expect((await reactivate(admin, pat.accountId, 2)).status).toBe(200);
    expect(await twoStepRows()).toBe(before);
    // The same password is answered with the second step, as before the deactivation (criterion 5 is spec 3's).
    const signedInAgain = await post(installed.env, ROUTES.signIn.path, { email: pat.email, password: GATE_PASSWORD });
    expect(signedInAgain.status).toBe(200);
    expect(await signedInAgain.json()).toMatchObject({ secondStep: true });
  });
});
