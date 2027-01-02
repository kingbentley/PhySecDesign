import { env } from "cloudflare:workers";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { markerCookieName } from "../server/auth/marker";
import { toBase64 } from "../server/auth/password";
import { newSessionToken, pendingCookieName, sessionCookieName, sessionTokenHash, sha256Hex } from "../server/auth/session";
import { hashTicket } from "../server/auth/ticket";
import { stepAt, totpAt } from "../server/auth/totp";
import { accountProfileInput, changeNameInput, changePasswordInput } from "../server/installation/accountStore";
import { ADMIN_RECOVERY_CURRENT_TABLE, ADMIN_RECOVERY_REPLACED_TABLE, ADMIN_RECOVERY_USED_TABLE } from "../server/installation/adminRecoveryStore";
import { ACCOUNT_ROUTES, TWO_STEP_ROUTES, accountSessionsInput, endOtherSessionsInput, type Installation } from "../server/installation/Installation";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import {
  MARKER_FLOORS_TABLE,
  PENDING_TABLE,
  recordUseInput,
  secondStepOperationInput,
  SESSION_DETAILS_TABLE,
  SESSION_ROTATION_TTL_MS,
  SESSION_ROTATIONS_TABLE,
  SESSIONS_TABLE,
  SIGNIN_TABLES,
  TICKETS_TABLE,
  type SignInCompletion,
} from "../server/installation/signInStore";
import {
  ACCOUNT_CHECK_ROUTE_OF_PURPOSE,
  ACCOUNT_CHECK_TICKETS_TABLE,
  ACCOUNT_PASSWORD_TICKETS_TABLE,
  accountCheckInput,
  confirmTwoStepInput,
  startTwoStepInput,
  TWO_STEP_PRUNE_BATCH,
  TWO_STEP_TABLE,
  TWO_STEP_TABLES,
  turnOffTwoStepInput,
  type AccountCheckPurpose,
} from "../server/installation/twoStepStore";
import type { ObjectBase } from "../server/objects/ObjectBase";
import { callObject } from "../server/objects/call";
import { REFUSALS } from "../shared/refusal";
import { IDLE_LIMIT_MS, MARKER_MAX_AGE_MS, SESSION_MAX_AGE_MS } from "../shared/signin";
import { base32Decode } from "../shared/twoStep";
import { tableExists } from "./helpers";
import { gateInputFor, boundGateInput, noteSessionAccount } from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// Story 1.6, spec 3 (D-5, D-6, D-7 and D-8 store side): the account's profile read, the name
// change, and the password change as a counted account check with its own ticket table, which ends
// the account's other sessions, pending sign-ins and tickets, rotates the current session through
// spec 2b's helper (with its 60-second tombstone) and sets the account's marker floor. The object
// never receives a password: the Worker checks it and passes the outcome and the new hash. Every
// key, secret, code, token and hash is made at run time.

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// A 30-second step boundary, for the two-step rows. Only the store's methods called with an explicit
// time may use it: a call through the object (`callObject`) reads the real clock, so it presents
// rows seeded at `Date.now()`, never at T0 (as invitation-store.test.ts's `withAdministrator` says).
const T0 = Date.UTC(2026, 10, 26, 12, 0, 0);
const ADDRESS = "198.51.100.60";
const EMAIL = "dana@acme.test";
const OTHER_EMAIL = "bo@acme.test";
const CLIENT = { device: "Firefox on Linux", address: "192.0.2.1", city: "Leeds", country: "GB" };
const NO_TICKET = "0".repeat(64);

// Story 1.5's schema of the account-check ticket table, as every installation since then has it.
const STORY_1_5_ACCOUNT_CHECK_TICKETS = `CREATE TABLE ${ACCOUNT_CHECK_TICKETS_TABLE} (
     ticket TEXT PRIMARY KEY,
     account_id TEXT NOT NULL,
     session_hash TEXT NOT NULL,
     email_key TEXT NOT NULL,
     address_failure_id INTEGER,
     marker_id TEXT,
     hash_identity TEXT NOT NULL,
     purpose TEXT NOT NULL CHECK (purpose IN ('turn_on', 'turn_off', 'fresh_codes')),
     expires_at INTEGER NOT NULL
   )`;

function idFor(name: string) {
  return env.INSTALLATION.idFromName(`account-store:${name}`);
}

function stubFor(name: string) {
  return env.INSTALLATION.get(idFor(name));
}

function randomBase64(bytes: number) {
  return toBase64(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** A hash as the Worker makes it, with random salt and value: nothing here is a password's. */
function newHash() {
  return { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: randomBase64(16), hash: randomBase64(32) };
}

type Outcome<T> = { ok: true; value: T } | { ok: false; code: string };

async function refusedOr<T>(run: () => Promise<T> | T): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code !== "string") throw error;
    return { ok: false, code };
  }
}

function inObject<T>(name: string, run: (instance: Installation, state: DurableObjectState) => Promise<T> | T): Promise<Outcome<T>> {
  return runInDurableObject(stubFor(name), (instance: Installation, state) => refusedOr(() => run(instance, state)));
}

function valueOf<T>(outcome: Outcome<T>): T {
  if (!outcome.ok) throw new Error(`refused: ${outcome.code}`);
  return outcome.value;
}

async function sql<T extends Record<string, SqlStorageValue>>(name: string, query: string, ...bindings: unknown[]): Promise<T[]> {
  return runInDurableObject(stubFor(name), (_instance, state) => state.storage.sql.exec<T>(query, ...bindings).toArray());
}

const identifierOf = (name: string) => runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.identifier());

async function seedUser(name: string, email = EMAIL, displayName = "Dana Admin"): Promise<string> {
  const id = crypto.randomUUID();
  const hash = newHash();
  await runInDurableObject(stubFor(name), (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
         password_key_length, password_salt, password_hash, created_at)
       VALUES (?, ?, ?, 'administrator', 1, 'scrypt', 131072, 8, 1, 32, ?, ?, ?)`,
      id,
      email,
      displayName,
      hash.salt,
      hash.hash,
      new Date(T0).toISOString(),
    );
    state.storage.sql.exec(
      `INSERT OR IGNORE INTO ${SETTINGS_TABLE} (id, installation_name, public_address, set_up_at) VALUES (1, 'Acme Security', 'https://survey.acme.test', ?)`,
      new Date(T0).toISOString(),
    );
  });
  return id;
}

/** Stores a session straight in the tables, with the times and details given (none: no details row). */
async function seedSession(name: string, userId: string, times: { signedInAt: number; lastUsedAt?: number }, details: typeof CLIENT | null = CLIENT) {
  const token = newSessionToken();
  const hash = await sessionTokenHash(token);
  await sql(
    name,
    `INSERT INTO ${SESSIONS_TABLE} (token_hash, user_id, signed_in_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
    hash,
    userId,
    times.signedInAt,
    times.lastUsedAt ?? times.signedInAt,
    times.signedInAt + SESSION_MAX_AGE_MS,
  );
  if (details) {
    await sql(
      name,
      `INSERT INTO ${SESSION_DETAILS_TABLE} (token_hash, device, address, city, country) VALUES (?, ?, ?, ?, ?)`,
      hash,
      details.device,
      details.address,
      details.city,
      details.country,
    );
  }
  const cookies = { [sessionCookieName(await identifierOf(name))]: token };
  noteSessionAccount(token, userId);
  return { cookies, hash, token };
}

/** Signs in at `now` through the store; answers the completion, the browser's cookies (session and marker) and the session's hash. */
async function signInAt(name: string, now: number, email = EMAIL) {
  const done = valueOf(
    await inObject<SignInCompletion>(name, async (i) => {
      const attempt = await i.signIn.attempt({ email, address: ADDRESS, cookies: {} }, now);
      return i.signIn.complete(attempt.ticket, "success", now);
    }),
  );
  if (done.kind !== "signedIn") throw new Error("expected a session");
  noteSessionAccount(done.sessionToken, done.account.id);
  return {
    done,
    cookies: { [sessionCookieName(done.identifier)]: done.sessionToken, [markerCookieName(done.identifier)]: done.marker },
    hash: await sessionTokenHash(done.sessionToken),
  };
}

function checkAt(
  name: string,
  cookies: Record<string, string>,
  now: number,
  options: { purpose?: string; accountId?: string; address?: string; deploymentKey?: string | null; decidingClock?: (state: DurableObjectState) => number } = {},
) {
  // Story 1.8 (spec 5): the gate input of the purpose's route; the page's account is its page
  // binding, which every such route declares (SCRUM-298): the session's own unless the test says.
  const purpose = (options.purpose ?? "change_password") as AccountCheckPurpose;
  const route = ACCOUNT_CHECK_ROUTE_OF_PURPOSE[purpose];
  const gate = gateInputFor(route, cookies, { account: options.accountId ?? boundGateInput(route, cookies).account });
  const input: Record<string, unknown> = { gate, address: options.address ?? "unknown", purpose };
  if (options.deploymentKey !== undefined) input.deploymentKey = options.deploymentKey;
  return inObject(name, (i, state) =>
    i.twoStep.accountCheck(accountCheckInput.parse(input), ACCOUNT_ROUTES.accountCheck, now, options.decidingClock ? () => options.decidingClock!(state) : undefined),
  );
}

function changeAt(
  name: string,
  input: { cookies: Record<string, string>; accountId: string; ticket: string; outcome?: "success" | "failure"; email?: string; newPasswordHash?: ReturnType<typeof newHash> },
  now: number,
  decidingClock?: () => number,
) {
  return inObject(name, (i) =>
    i.account.changePassword(
      changePasswordInput.parse({
        gate: gateInputFor("accountPassword", input.cookies, { account: input.accountId }),
        ticket: input.ticket,
        outcome: input.outcome ?? "success",
        email: input.email ?? EMAIL,
        newPasswordHash: input.newPasswordHash ?? newHash(),
      }),
      ACCOUNT_ROUTES.changePassword,
      now,
      decidingClock,
    ),
  );
}

/** A counted check and a successful completion on `cookies` at `now` (the Worker found the current password right). */
async function changePasswordAt(
  name: string,
  cookies: Record<string, string>,
  accountId: string,
  now: number,
  options: { email?: string; decidingClock?: () => number; checkOnly?: () => Promise<void> } = {},
) {
  const ticket = valueOf(await checkAt(name, cookies, now, { accountId })).ticket;
  await options.checkOnly?.();
  const newPasswordHash = newHash();
  const changed = valueOf(await changeAt(name, { cookies, accountId, ticket, email: options.email, newPasswordHash }, now, options.decidingClock));
  const sessionCookies = { ...cookies, [sessionCookieName(changed.identifier)]: changed.sessionToken };
  return { changed, newPasswordHash, cookies: sessionCookies, freshMarker: { ...sessionCookies, [markerCookieName(changed.identifier)]: changed.marker } };
}

function nameAt(name: string, cookies: Record<string, string>, accountId: string, newName: string, now: number) {
  return inObject(name, (i) =>
    i.account.changeName(changeNameInput.parse({ gate: gateInputFor("accountName", cookies, { account: accountId }), name: newName }), ACCOUNT_ROUTES.changeName, now),
  );
}

function profileAt(name: string, cookies: Record<string, string>, now: number) {
  return inObject(name, (i) => i.account.accountProfile(accountProfileInput.parse({ gate: gateInputFor("account", cookies) }), ACCOUNT_ROUTES.accountProfile, now));
}

function infoAt(name: string, cookies: Record<string, string>, now: number) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.sessionInfo(cookies, now));
}

/** An attempt with these cookies at `now`, for the marker rows: a ticket, or the refusal. */
function attemptAt(name: string, cookies: Record<string, string>, now: number, decidingClock?: (state: DurableObjectState) => number) {
  return inObject(name, (i, state) =>
    i.signIn.attempt({ email: EMAIL, address: "unknown", cookies }, now, decidingClock ? () => decidingClock(state) : undefined),
  );
}

/** Five failures for the email with no marker and no known address: the email's wait applies from `now`. */
async function emailWaitFrom(name: string, now: number) {
  for (let n = 0; n < 5; n += 1) valueOf(await attemptAt(name, {}, now));
  expect(await attemptAt(name, {}, now)).toMatchObject({ ok: false, code: "signin_wait" });
}

async function userRow(name: string, id: string) {
  return (await sql<{ name: string; password_salt: string; password_hash: string; email: string }>(name, `SELECT name, email, password_salt, password_hash FROM ${USERS_TABLE} WHERE id = ?`, id))[0]!;
}

async function sessionRow(name: string, hash: string) {
  return (
    (await sql<{ user_id: string; signed_in_at: number; last_used_at: number; expires_at: number }>(
      name,
      `SELECT user_id, signed_in_at, last_used_at, expires_at FROM ${SESSIONS_TABLE} WHERE token_hash = ?`,
      hash,
    ))[0] ?? null
  );
}

async function detailsOf(name: string, hash: string) {
  return (await sql(name, `SELECT device, address, city, country FROM ${SESSION_DETAILS_TABLE} WHERE token_hash = ?`, hash))[0] ?? null;
}

async function rotationOf(name: string, hash: string): Promise<number | null> {
  return (await sql<{ until: number }>(name, `SELECT until FROM ${SESSION_ROTATIONS_TABLE} WHERE old_hash = ?`, hash))[0]?.until ?? null;
}

async function floorOf(name: string, accountId: string): Promise<number | null> {
  return (await sql<{ not_before: number }>(name, `SELECT not_before FROM ${MARKER_FLOORS_TABLE} WHERE account_id = ?`, accountId))[0]?.not_before ?? null;
}

async function countOf(name: string, table: string, where = "1 = 1", ...bindings: unknown[]): Promise<number> {
  return (await sql<{ n: number }>(name, `SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...bindings))[0]!.n;
}

async function orphanedDetails(name: string): Promise<string[]> {
  return (
    await sql<{ token_hash: string }>(name, `SELECT token_hash FROM ${SESSION_DETAILS_TABLE} WHERE token_hash NOT IN (SELECT token_hash FROM ${SESSIONS_TABLE})`)
  ).map((row) => row.token_hash);
}

/**
 * The activity log's two tables (story 1.14), in every snapshot below, so each refusal checked here
 * is checked for writing no entry too (story 1.14's whole-story review, #9).
 */
const ACTIVITY_TABLES = ["activity_log", "activity_failure_accounts"];

/** Every account, sign-in, two-step and activity-log table, for "nothing changed". */
function everything(name: string) {
  return runInDurableObject(stubFor(name), (_instance, state) =>
    JSON.stringify(
      [USERS_TABLE, ...SIGNIN_TABLES, ...TWO_STEP_TABLES, ...ACTIVITY_TABLES].map((table) => state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray()),
    ),
  );
}

/** Everything but the password tickets, for a refused completion, which consumes its ticket whatever follows. */
function everythingButPasswordTickets(name: string) {
  return runInDurableObject(stubFor(name), (_instance, state) =>
    JSON.stringify(
      [USERS_TABLE, ...SIGNIN_TABLES, ...TWO_STEP_TABLES.filter((table) => table !== ACCOUNT_PASSWORD_TICKETS_TABLE), ...ACTIVITY_TABLES].map((table) =>
        state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray(),
      ),
    ),
  );
}

/** Stores one row of each kind a change ends for the account: a pending sign-in, a sign-in ticket and a two-step account-check ticket. */
async function seedBegun(name: string, userId: string, expiresAt: number) {
  const hex = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  await sql(
    name,
    `INSERT INTO ${PENDING_TABLE} (token_hash, user_id, email_key, address_failure_id, marker_id, hash_identity, presented_session_hash, expires_at)
     VALUES (?, ?, ?, NULL, NULL, 'x.y', NULL, ?)`,
    hex(),
    userId,
    hex(),
    expiresAt,
  );
  await sql(
    name,
    `INSERT INTO ${TICKETS_TABLE} (ticket, user_id, email_key, address_failure_id, marker_id, hash_identity, presented_session_hash, expires_at)
     VALUES (?, ?, ?, NULL, NULL, 'x.y', NULL, ?)`,
    hex(),
    userId,
    hex(),
    expiresAt,
  );
  await sql(
    name,
    `INSERT INTO ${ACCOUNT_CHECK_TICKETS_TABLE} (ticket, account_id, session_hash, email_key, address_failure_id, marker_id, hash_identity, purpose, expires_at)
     VALUES (?, ?, ?, ?, NULL, NULL, 'x.y', 'turn_off', ?)`,
    hex(),
    userId,
    hex(),
    hex(),
    expiresAt,
  );
}

async function begunOf(name: string, userId: string) {
  return {
    pending: await countOf(name, PENDING_TABLE, "user_id = ?", userId),
    signInTickets: await countOf(name, TICKETS_TABLE, "user_id = ?", userId),
    checkTickets: await countOf(name, ACCOUNT_CHECK_TICKETS_TABLE, "account_id = ?", userId),
    passwordTickets: await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE, "account_id = ?", userId),
  };
}

/** Turns two-step verification on for the account through a session made for the purpose; answers the secret. */
async function turnOnTwoStep(name: string, userId: string, key: string, at: number) {
  const setup = await seedSession(name, userId, { signedInAt: at });
  const ticket = valueOf(await checkAt(name, setup.cookies, at, { purpose: "turn_on", deploymentKey: key })).ticket;
  const started = valueOf(
    await inObject(name, (i) => i.twoStep.startTwoStep(startTwoStepInput.parse({ gate: boundGateInput("twoStepStart", setup.cookies), ticket, outcome: "success", deploymentKey: key }), TWO_STEP_ROUTES.startTwoStep, at)),
  );
  const secret = base32Decode(started.secret)!;
  const code = await totpAt(secret, stepAt(at));
  valueOf(
    await inObject(name, (i) => i.twoStep.confirmTwoStep(confirmTwoStepInput.parse({ gate: boundGateInput("twoStepConfirm", setup.cookies), setupId: started.setupId, code, deploymentKey: key }), TWO_STEP_ROUTES.confirmTwoStep, at)),
  );
  return { secret };
}

/** The issue time a marker was signed with: its expiry less a year. */
function markerIssuedAt(marker: string): number {
  return Number(marker.split(".")[3]) - MARKER_MAX_AGE_MS;
}

describe("the password change (criterion 4, CA-16; D-5)", () => {
  it("ends every other session of the account with its details, its pending sign-ins and tickets, and keeps the current one under a new token; answers the live others only (criterion 4)", async () => {
    const name = "change";
    const a = await seedUser(name);
    const b = await seedUser(name, OTHER_EMAIL, "Bo Standard");
    const now = T0 + 2 * DAY;
    const s1 = await seedSession(name, a, { signedInAt: now - DAY, lastUsedAt: now - HOUR });
    const s2 = await seedSession(name, a, { signedInAt: now - 2 * HOUR, lastUsedAt: now - MINUTE }, { ...CLIENT, device: "Safari on iPhone" });
    // Idle: deleted with the others, not counted.
    const s3 = await seedSession(name, a, { signedInAt: now - 2 * DAY, lastUsedAt: now - IDLE_LIMIT_MS });
    const s4 = await seedSession(name, b, { signedInAt: now - HOUR }, { ...CLIENT, device: "Edge on Windows" });
    await seedBegun(name, a, now + HOUR);
    await seedBegun(name, b, now + HOUR);
    // An unused password ticket of A's other session, and one of B's.
    valueOf(await checkAt(name, s2.cookies, now, { accountId: a }));
    valueOf(await checkAt(name, s4.cookies, now, { accountId: b }));
    const bBefore = await begunOf(name, b);
    expect(bBefore).toEqual({ pending: 1, signInTickets: 1, checkTickets: 1, passwordTickets: 1 });
    const bUser = await userRow(name, b);
    const s1Before = (await sessionRow(name, s1.hash))!;

    const ticket = valueOf(await checkAt(name, s1.cookies, now, { accountId: a, address: ADDRESS })).ticket;
    const decideAt = now + 7;
    const newPasswordHash = newHash();
    const changed = valueOf(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket, newPasswordHash }, now, () => decideAt));

    // Only S2 was live of A's others.
    expect(changed.sessionsEnded).toBe(1);
    expect(changed.identifier).toBe(await identifierOf(name));
    // The new hash, in story 1.2's columns.
    const [stored] = await sql(
      name,
      `SELECT password_algorithm, password_n, password_r, password_p, password_key_length, password_salt, password_hash FROM ${USERS_TABLE} WHERE id = ?`,
      a,
    );
    expect(stored).toEqual({
      password_algorithm: "scrypt",
      password_n: 131_072,
      password_r: 8,
      password_p: 1,
      password_key_length: 32,
      password_salt: newPasswordHash.salt,
      password_hash: newPasswordHash.hash,
    });
    // The current session stays, under the new token, with its times and details kept (CA-16, CA-47).
    const newHashOfSession = await sessionTokenHash(changed.sessionToken);
    expect(await sessionRow(name, newHashOfSession)).toEqual(s1Before);
    expect(await detailsOf(name, newHashOfSession)).toEqual(CLIENT);
    expect(await sessionRow(name, s1.hash)).toBeNull();
    // S2 and S3 gone with their details; B's session untouched.
    for (const gone of [s2, s3]) {
      expect(await sessionRow(name, gone.hash)).toBeNull();
      expect(await detailsOf(name, gone.hash)).toBeNull();
    }
    expect(await sessionRow(name, s4.hash)).not.toBeNull();
    expect(await countOf(name, SESSIONS_TABLE, "user_id = ?", a)).toBe(1);
    expect(await orphanedDetails(name)).toEqual([]);
    // A's pending sign-ins, sign-in tickets, account-check tickets and other password tickets are gone; B's stay.
    expect(await begunOf(name, a)).toEqual({ pending: 0, signInTickets: 0, checkTickets: 0, passwordTickets: 0 });
    expect(await begunOf(name, b)).toEqual(bBefore);
    expect(await userRow(name, b)).toEqual(bUser);
    // The counts the check raised are cleared (its address failure row and A's email count); B's
    // email count, raised by B's own check, stays.
    expect(await countOf(name, "signin_address_failures", "address = ?", ADDRESS)).toBe(0);
    const keyOf = (email: string) => runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.emailKey(email));
    expect(await countOf(name, "signin_email_failures", "email_key = ?", await keyOf(EMAIL))).toBe(0);
    expect(await countOf(name, "signin_email_failures", "email_key = ?", await keyOf(OTHER_EMAIL))).toBe(1);
    // The marker floor is the deciding time, and the fresh marker is signed with it, for A.
    expect(await floorOf(name, a)).toBe(decideAt);
    expect(await floorOf(name, b)).toBeNull();
    expect(markerIssuedAt(changed.marker)).toBe(decideAt);
    expect(changed.marker.split(".")[1]).toBe(a);
    // Signed in still, as A, on the new token.
    const identifier = await identifierOf(name);
    expect(await infoAt(name, { [sessionCookieName(identifier)]: changed.sessionToken }, decideAt + SECOND)).toMatchObject({ signedIn: true, account: { id: a } });
  });

  it("on an installation whose account_check_tickets was made with story 1.5's schema, succeeds without touching that table (finding 1)", async () => {
    const name = "old-installation";
    const a = await seedUser(name);
    // The table as story 1.5 created it, with its CHECK that has no change_password.
    const tableSql = () => sql<{ sql: string }>(name, `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`, ACCOUNT_CHECK_TICKETS_TABLE).then((rows) => rows[0]!.sql);
    await runInDurableObject(stubFor(name), (_instance, state) => {
      state.storage.sql.exec(`DROP TABLE ${ACCOUNT_CHECK_TICKETS_TABLE}`);
      state.storage.sql.exec(STORY_1_5_ACCOUNT_CHECK_TICKETS);
    });
    // A restart runs the stores' schemas again, as an update would.
    await evictDurableObject(stubFor(name));
    const before = await tableSql();
    expect(before).not.toContain("change_password");
    const s1 = await seedSession(name, a, { signedInAt: T0 });

    const ticket = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: a })).ticket;
    expect(await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE, "ticket = ?", await hashTicket(ticket))).toBe(1);
    expect(await countOf(name, ACCOUNT_CHECK_TICKETS_TABLE)).toBe(0);
    const newPasswordHash = newHash();
    valueOf(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket, newPasswordHash }, T0 + 2 * SECOND));
    expect((await userRow(name, a)).password_hash).toBe(newPasswordHash.hash);
    expect(await tableSql()).toBe(before);
  });

  it("succeeds with two-step verification off, with no deployment key, and under a key mismatch: neither plays a part (finding 5)", async () => {
    // Off, and no key given at all.
    const off = "two-step-off";
    const a = await seedUser(off);
    const s1 = await seedSession(off, a, { signedInAt: T0 });
    await changePasswordAt(off, s1.cookies, a, T0 + SECOND);
    // No key: a null key, on an installation that stores no fingerprint.
    const none = "no-key";
    const b = await seedUser(none);
    const t1 = await seedSession(none, b, { signedInAt: T0 });
    const ticketNone = valueOf(await checkAt(none, t1.cookies, T0 + SECOND, { accountId: b, deploymentKey: null })).ticket;
    valueOf(await changeAt(none, { cookies: t1.cookies, accountId: b, ticket: ticketNone }, T0 + 2 * SECOND));
    // A key mismatch, with two-step verification on (so turn on and fresh codes would be refused).
    const mismatch = "key-mismatch";
    const c = await seedUser(mismatch);
    await turnOnTwoStep(mismatch, c, newDeploymentKey(), T0);
    const u1 = await seedSession(mismatch, c, { signedInAt: T0 });
    expect(await checkAt(mismatch, u1.cookies, T0 + SECOND, { purpose: "fresh_codes", deploymentKey: newDeploymentKey() })).toEqual({ ok: false, code: "deployment_key_mismatch" });
    const ticketMismatch = valueOf(await checkAt(mismatch, u1.cookies, T0 + SECOND, { accountId: c, deploymentKey: newDeploymentKey() })).ticket;
    valueOf(await changeAt(mismatch, { cookies: u1.cookies, accountId: c, ticket: ticketMismatch }, T0 + 2 * SECOND));
    expect(await countOf(mismatch, TWO_STEP_TABLE, "account_id = ?", c)).toBe(1);
  });

  it("with a wrong current password (outcome failure) is account_password_wrong: nothing changed but the ticket, the counts left raised", async () => {
    const name = "wrong-current";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const s2 = await seedSession(name, a, { signedInAt: T0 });
    const ticket = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: a, address: ADDRESS })).ticket;
    const before = await everythingButPasswordTickets(name);
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket, outcome: "failure" }, T0 + 2 * SECOND)).toEqual({ ok: false, code: "account_password_wrong" });
    expect(await everythingButPasswordTickets(name)).toBe(before);
    expect(await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE)).toBe(0);
    expect((await sql<{ failures: number }>(name, `SELECT failures FROM signin_email_failures`))[0]?.failures).toBe(1);
    expect(await countOf(name, "signin_address_failures", "address = ?", ADDRESS)).toBe(1);
    expect(await sessionRow(name, s2.hash)).not.toBeNull();
    // The refusal is a 403 with wording.md's message.
    expect(REFUSALS.account_password_wrong).toEqual({ status: 403, message: "That password is not correct." });
  });

  it("with a missing, reused or expired ticket, or another account's, is account_password_wrong and changes nothing; a page showing another account is account_changed", async () => {
    const name = "ticket-faults";
    const a = await seedUser(name);
    const b = await seedUser(name, OTHER_EMAIL);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const before = await everything(name);
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket: NO_TICKET }, T0 + SECOND)).toEqual({ ok: false, code: "account_password_wrong" });
    expect(await everything(name)).toBe(before);
    // Expired: 5 minutes after the check.
    const expired = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: a })).ticket;
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket: expired }, T0 + SECOND + 5 * MINUTE)).toEqual({ ok: false, code: "account_password_wrong" });
    // Another account's ticket (B's check, on B's session) presented on A's session.
    const s4 = await seedSession(name, b, { signedInAt: T0 });
    const bTicket = valueOf(await checkAt(name, s4.cookies, T0 + 6 * MINUTE, { accountId: b })).ticket;
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket: bTicket }, T0 + 6 * MINUTE)).toEqual({ ok: false, code: "account_password_wrong" });
    // A's own ticket, from a page showing B (review round 1: account_changed is reachable).
    const other = valueOf(await checkAt(name, s1.cookies, T0 + 6 * MINUTE, { accountId: a })).ticket;
    expect(await changeAt(name, { cookies: s1.cookies, accountId: b, ticket: other }, T0 + 6 * MINUTE)).toEqual({ ok: false, code: "account_changed" });
    // Reused: consumed by the refusal above.
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket: other }, T0 + 6 * MINUTE)).toEqual({ ok: false, code: "account_password_wrong" });
    // Story 1.8 (D-2, D-9): the gate decides the page binding before the ticket's checks, so a page
    // showing another account with a missing ticket is account_changed (story 1.6 had the binding fourth).
    expect(await changeAt(name, { cookies: s1.cookies, accountId: b, ticket: NO_TICKET }, T0 + 6 * MINUTE)).toEqual({ ok: false, code: "account_changed" });
    const hashBefore = JSON.parse(before)[0];
    expect(await sql(name, `SELECT * FROM ${USERS_TABLE} ORDER BY 1`)).toEqual(hashBefore);
    expect(await sessionRow(name, s1.hash)).not.toBeNull();
  });

  it("with a ticket of another purpose (a turn_off ticket) is account_password_wrong and changes nothing", async () => {
    const name = "other-purpose";
    const a = await seedUser(name);
    const key = newDeploymentKey();
    await turnOnTwoStep(name, a, key, T0);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const turnOff = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { purpose: "turn_off" })).ticket;
    const before = await everything(name);
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket: turnOff }, T0 + 2 * SECOND)).toEqual({ ok: false, code: "account_password_wrong" });
    expect(await everything(name)).toBe(before);
  });

  it("a second change in flight on the same session completes on a rotated-away session: not_signed_in, the password the first change's, its count left raised", async () => {
    const name = "second-in-flight";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const first = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: a, address: ADDRESS })).ticket;
    const second = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: a, address: "198.51.100.61" })).ticket;
    const firstHash = newHash();
    valueOf(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket: first, newPasswordHash: firstHash }, T0 + 2 * SECOND));
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket: second }, T0 + 3 * SECOND)).toEqual({ ok: false, code: "not_signed_in" });
    expect((await userRow(name, a)).password_hash).toBe(firstHash.hash);
    // The second check's own count (its address failure row) stays raised and clears at its own time;
    // the first success already cleared the email's and the marker's (orchestrator ruling, 2026-11-26).
    expect(await countOf(name, "signin_address_failures", "address = ?", "198.51.100.61")).toBe(1);
    expect(await countOf(name, "signin_email_failures")).toBe(0);
    expect(await countOf(name, "signin_marker_failures")).toBe(0);
    expect(await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE)).toBe(0);
  });

  it("refuses not_signed_in when the presented session ended between the check and the completion (also for a wrong current password, the ticket consumed and the counts left raised), when the email changed since the check, and for a live session that is not the ticket's", async () => {
    const name = "gone-or-email";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const s2 = await seedSession(name, a, { signedInAt: T0 });
    // The email changed: the rule was checked against another email (finding 6).
    const ticket = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: a })).ticket;
    const before = await everythingButPasswordTickets(name);
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket, email: "dana.old@acme.test" }, T0 + 2 * SECOND)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await everythingButPasswordTickets(name)).toBe(before);
    // The session ended.
    const ticket2 = valueOf(await checkAt(name, s1.cookies, T0 + 3 * SECOND, { accountId: a })).ticket;
    valueOf(await inObject(name, (i) => i.signIn.endSession(s1.cookies)));
    const ended = await everythingButPasswordTickets(name);
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket: ticket2 }, T0 + 4 * SECOND)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await everythingButPasswordTickets(name)).toBe(ended);
    expect(await sessionRow(name, s2.hash)).not.toBeNull();
    // A wrong current password from a session ended meanwhile: not_signed_in (the session is checked
    // first, orchestrator ruling of 2026-11-26), the ticket consumed and the counts left raised.
    const ticketEnded = valueOf(await checkAt(name, s2.cookies, T0 + 4 * SECOND, { accountId: a, address: ADDRESS })).ticket;
    valueOf(await inObject(name, (i) => i.signIn.endSession(s2.cookies)));
    expect(await changeAt(name, { cookies: s2.cookies, accountId: a, ticket: ticketEnded, outcome: "failure" }, T0 + 5 * SECOND)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE, "ticket = ?", await hashTicket(ticketEnded))).toBe(0);
    expect(await countOf(name, "signin_address_failures", "address = ?", ADDRESS)).toBe(1);
    expect(await countOf(name, "signin_email_failures")).toBe(1);
    // The ticket's session must be the presented one: S5 cannot complete S3's check.
    const s3 = await seedSession(name, a, { signedInAt: T0 });
    const ticket3 = valueOf(await checkAt(name, s3.cookies, T0 + 5 * SECOND, { accountId: a })).ticket;
    const s5 = await seedSession(name, a, { signedInAt: T0 });
    expect(await changeAt(name, { cookies: s5.cookies, accountId: a, ticket: ticket3 }, T0 + 6 * SECOND)).toEqual({ ok: false, code: "not_signed_in" });
  });

  it("refuses its input with a password in it, a malformed or foreign new hash, or a check for change_password without accountId (invalid_input, naming at most a field)", async () => {
    const name = "inputs";
    const a = await seedUser(name);
    // Every call below goes through the object, which reads the real clock.
    const s1 = await seedSession(name, a, { signedInAt: Date.now() });
    const call = (operation: string, input: unknown) => callObject(env.INSTALLATION, idFor(name), operation, input);
    const good = { gate: gateInputFor("accountPassword", s1.cookies, { account: a }), ticket: NO_TICKET, outcome: "success", email: EMAIL, newPasswordHash: newHash() };
    const refused = async (operation: string, input: unknown) => {
      const result = await call(operation, input);
      expect(result.ok).toBe(false);
      return result.ok ? null : result.body.error;
    };
    // Neither password is repeated anywhere in the refusal (review round 1).
    const newPassword = randomBase64(12);
    const newRefusal = await refused("changePassword", { ...good, newPassword });
    expect(newRefusal).toMatchObject({ code: "invalid_input" });
    expect(JSON.stringify(newRefusal)).not.toContain(newPassword);
    const currentPassword = randomBase64(12);
    const currentRefusal = await refused("changePassword", { ...good, currentPassword });
    expect(currentRefusal).toMatchObject({ code: "invalid_input" });
    expect(JSON.stringify(currentRefusal)).not.toContain(currentPassword);
    expect(await refused("changePassword", { ...good, newPasswordHash: { ...newHash(), n: 16_384 } })).toMatchObject({ code: "invalid_input", field: "newPasswordHash.n" });
    expect(await refused("changePassword", { ...good, newPasswordHash: { ...newHash(), salt: randomBase64(8) } })).toMatchObject({ code: "invalid_input" });
    // Story 1.8 (spec 5): the page's account is the gate input's page binding, no longer an input.
    expect(await refused("accountCheck", { gate: gateInputFor("accountPassword", s1.cookies, { account: a }), address: "unknown", purpose: "change_password", accountId: a })).toMatchObject({
      code: "invalid_input",
    });
    expect(await refused("changeName", { gate: gateInputFor("accountName", s1.cookies, { account: a }), name: "Dana", password: randomBase64(12) })).toMatchObject({ code: "invalid_input" });
    // The refusals carry no value that was sent.
    const text = JSON.stringify(await refused("changePassword", { ...good, newPasswordHash: { ...good.newPasswordHash, n: 1 } }));
    expect(text).not.toContain(good.newPasswordHash.salt);
  });
});

describe("the account check for a password change (D-5, D-8)", () => {
  it("refuses account_changed when the page's account is not the session's, before anything is counted", async () => {
    const name = "check-account-changed";
    const a = await seedUser(name);
    const b = await seedUser(name, OTHER_EMAIL);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const before = await everything(name);
    expect(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: b, address: ADDRESS })).toEqual({ ok: false, code: "account_changed" });
    expect(await everything(name)).toBe(before);
    // The two-step routes are bound to the page's account too (SCRUM-298), so their check is refused alike.
    const turnOn = accountCheckInput.parse({ gate: gateInputFor("twoStepStart", s1.cookies, { account: b }), address: ADDRESS, purpose: "turn_on", deploymentKey: newDeploymentKey() });
    expect(await inObject(name, (i) => i.twoStep.accountCheck(turnOn, ACCOUNT_ROUTES.accountCheck, T0 + SECOND))).toEqual({ ok: false, code: "account_changed" });
    expect(await everything(name)).toBe(before);
  });

  it("refuses internal_error, counting nothing, a purpose checked on another purpose's route, and a route accountCheck does not accept (story 1.8, spec 5)", async () => {
    const name = "check-purpose-route";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const before = await everything(name);
    const check = (route: string, purpose: string, account: string | null) =>
      inObject(name, (i) =>
        i.twoStep.accountCheck(
          accountCheckInput.parse({ gate: gateInputFor(route, s1.cookies, { account }), address: ADDRESS, purpose, deploymentKey: newDeploymentKey() }),
          ACCOUNT_ROUTES.accountCheck,
          T0 + SECOND,
        ),
      );
    // A password-change ticket from another purpose's route, and the reverse.
    expect(await check("twoStepStart", "change_password", a)).toEqual({ ok: false, code: "internal_error" });
    expect(await check("twoStepTurnOff", "turn_on", a)).toEqual({ ok: false, code: "internal_error" });
    expect(await check("accountPassword", "turn_off", a)).toEqual({ ok: false, code: "internal_error" });
    // The confirm route checks no password; the name route is not an account check's.
    expect(await check("twoStepConfirm", "turn_on", a)).toEqual({ ok: false, code: "internal_error" });
    expect(await check("accountName", "change_password", a)).toEqual({ ok: false, code: "internal_error" });
    // Fresh codes on another route, and another purpose on the fresh-codes route (review of spec 5).
    expect(await check("twoStepStart", "fresh_codes", a)).toEqual({ ok: false, code: "internal_error" });
    expect(await check("twoStepRecoveryCodes", "turn_off", a)).toEqual({ ok: false, code: "internal_error" });
    // The password change's route without its page binding: the gate refuses the gate input.
    expect(await check("accountPassword", "change_password", null)).toEqual({ ok: false, code: "internal_error" });
    // A wiring fault is decided before the session: so even with no session it is internal_error.
    const noSession = await inObject(name, (i) =>
      i.twoStep.accountCheck(
        accountCheckInput.parse({ gate: gateInputFor("twoStepStart", {}, { account: a }), address: ADDRESS, purpose: "fresh_codes", deploymentKey: newDeploymentKey() }),
        ACCOUNT_ROUTES.accountCheck,
        T0 + SECOND,
      ),
    );
    expect(noSession).toEqual({ ok: false, code: "internal_error" });
    expect(await everything(name)).toBe(before);
    // Each purpose on its own route.
    expect(ACCOUNT_CHECK_ROUTE_OF_PURPOSE).toEqual({
      change_password: "accountPassword",
      turn_on: "twoStepStart",
      turn_off: "twoStepTurnOff",
      fresh_codes: "twoStepRecoveryCodes",
      // Story 1.19, build 3.
      create_access_token: "accessTokenCreate",
    });
  });

  it("counts exactly as a sign-in attempt: the email's wait applies (signin_wait, not counted), with no two-step or key condition", async () => {
    const name = "check-counted";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    await emailWaitFrom(name, T0 + SECOND);
    const before = await everything(name);
    const refused = await checkAt(name, s1.cookies, T0 + 2 * SECOND, { accountId: a });
    expect(refused).toEqual({ ok: false, code: "signin_wait" });
    expect(await everything(name)).toBe(before);
  });
});

describe("a change ends what was begun before it (deferred-intake row 9 (1))", () => {
  it("a sign-in counted before a change fails its completion afterwards (signin_failed), and the new hash is the one checked", async () => {
    const name = "signin-across";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const attempt = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: {} }, T0 + SECOND)));
    const { newPasswordHash } = await changePasswordAt(name, s1.cookies, a, T0 + 2 * SECOND);
    expect(await inObject(name, (i) => i.signIn.complete(attempt.ticket, "success", T0 + 3 * SECOND))).toEqual({ ok: false, code: "signin_failed" });
    // A sign-in after the change is given the new hash to check.
    const after = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: {} }, T0 + 4 * SECOND)));
    expect(after.passwordHash).toMatchObject({ salt: newPasswordHash.salt, hash: newPasswordHash.hash });
  });

  it("a second step pending before a change is gone afterwards: its pending row deleted and a right code refused second_step_expired", async () => {
    const name = "second-step-across";
    const a = await seedUser(name);
    const key = newDeploymentKey();
    const { secret } = await turnOnTwoStep(name, a, key, T0);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const pending = valueOf(
      await inObject(name, async (i) => {
        const attempt = await i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: {} }, T0 + 30 * SECOND);
        return i.signIn.complete(attempt.ticket, "success", T0 + 30 * SECOND);
      }),
    );
    if (pending.kind !== "pending") throw new Error("expected a pending sign-in");
    expect(await countOf(name, PENDING_TABLE, "user_id = ?", a)).toBe(1);
    await changePasswordAt(name, s1.cookies, a, T0 + 40 * SECOND);
    expect(await countOf(name, PENDING_TABLE, "user_id = ?", a)).toBe(0);
    const code = await totpAt(secret, stepAt(T0 + 60 * SECOND));
    const cookies = { [pendingCookieName(pending.identifier)]: pending.pendingToken };
    expect(
      await inObject(name, (i) => i.signIn.secondStep(secondStepOperationInput.parse({ cookies, address: ADDRESS, method: "code", code, deploymentKey: key }), T0 + 60 * SECOND)),
    ).toEqual({ ok: false, code: "second_step_expired" });
  });

  it("an account action checked before a change fails its completion afterwards (two_step_password_wrong), two-step verification left on", async () => {
    const name = "action-across";
    const a = await seedUser(name);
    await turnOnTwoStep(name, a, newDeploymentKey(), T0);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const turnOff = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { purpose: "turn_off" })).ticket;
    const changed = await changePasswordAt(name, s1.cookies, a, T0 + 2 * SECOND);
    // On the current session's new token: the ticket is gone, and was bound to the old hash and the old stored hash.
    expect(
      await inObject(name, (i) => i.twoStep.turnOffTwoStep(turnOffTwoStepInput.parse({ gate: gateInputFor("twoStepTurnOff", changed.cookies, { account: a }), ticket: turnOff, outcome: "success" }), TWO_STEP_ROUTES.turnOffTwoStep, T0 + 3 * SECOND)),
    ).toEqual({ ok: false, code: "two_step_password_wrong" });
    expect(await countOf(name, TWO_STEP_TABLE, "account_id = ?", a)).toBe(1);
  });
});

describe("markers on a password change (deferred-intake row 2, D-6)", () => {
  it("other browsers' markers from before the change stop counting (the email's wait applies), and the changing browser's fresh marker counts", async () => {
    const name = "markers";
    const a = await seedUser(name);
    const b2 = await signInAt(name, T0);
    const s1 = await signInAt(name, T0 + SECOND);
    const marker = (cookies: Record<string, string>) => ({ [markerCookieName(s1.done.identifier)]: cookies[markerCookieName(s1.done.identifier)]! });
    // Before the change B2's marker skips the email's wait.
    await emailWaitFrom(name, T0 + MINUTE);
    valueOf(await attemptAt(name, marker(b2.cookies), T0 + MINUTE + SECOND));
    const s1MarkerId = s1.done.marker.split(".")[2]!;
    expect(await countOf(name, "signin_marker_failures", "marker_id = ?", s1MarkerId)).toBe(0);
    // The change's check counts a failure on S1's marker; the success clears it (review round 1).
    const changed = await changePasswordAt(name, s1.cookies, a, T0 + 2 * MINUTE, {
      checkOnly: async () => {
        expect(await countOf(name, "signin_marker_failures", "marker_id = ?", s1MarkerId)).toBe(1);
      },
    });
    expect(await countOf(name, "signin_marker_failures", "marker_id = ?", s1MarkerId)).toBe(0);
    await emailWaitFrom(name, T0 + 3 * MINUTE);
    expect(await attemptAt(name, marker(b2.cookies), T0 + 3 * MINUTE + SECOND)).toMatchObject({ ok: false, code: "signin_wait" });
    // S1's own pre-change marker is below the floor too.
    expect(await attemptAt(name, marker(s1.cookies), T0 + 3 * MINUTE + SECOND)).toMatchObject({ ok: false, code: "signin_wait" });
    valueOf(await attemptAt(name, marker(changed.freshMarker), T0 + 3 * MINUTE + SECOND));
  });

  it("leaves another account's markers counting (review round 1)", async () => {
    const name = "markers-other-account";
    const a = await seedUser(name);
    await seedUser(name, OTHER_EMAIL, "Bo Standard");
    const bo = await signInAt(name, T0, OTHER_EMAIL);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    await changePasswordAt(name, s1.cookies, a, T0 + MINUTE);
    // Bo's email in a wait; Bo's marker from before A's change still skips it.
    const boAttempt = (cookies: Record<string, string>, at: number) =>
      inObject(name, (i) => i.signIn.attempt({ email: OTHER_EMAIL, address: "unknown", cookies }, at));
    for (let n = 0; n < 5; n += 1) valueOf(await boAttempt({}, T0 + 2 * MINUTE));
    expect(await boAttempt({}, T0 + 2 * MINUTE)).toMatchObject({ ok: false, code: "signin_wait" });
    valueOf(await boAttempt({ [markerCookieName(bo.done.identifier)]: bo.done.marker }, T0 + 2 * MINUTE + SECOND));
  });

  it("a second change raises the floor, and a change with an earlier deciding time never lowers it (review round 1)", async () => {
    const name = "marker-floor-twice";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const first = await changePasswordAt(name, s1.cookies, a, T0 + MINUTE);
    const firstFloor = (await floorOf(name, a))!;
    const second = await changePasswordAt(name, first.freshMarker, a, T0 + 2 * MINUTE);
    const secondFloor = (await floorOf(name, a))!;
    expect(secondFloor).toBeGreaterThan(firstFloor);
    expect(await countOf(name, MARKER_FLOORS_TABLE)).toBe(1);
    // A third change deciding at a time earlier than the floor (requests deciding out of order).
    const ticket = valueOf(await checkAt(name, second.cookies, T0 + 2 * MINUTE + SECOND, { accountId: a })).ticket;
    const third = valueOf(await changeAt(name, { cookies: second.cookies, accountId: a, ticket }, T0 + 90 * SECOND));
    expect(await floorOf(name, a)).toBe(secondFloor);
    // Its reply's marker is issued at the floor, not before it, so it counts in a sign-in attempt
    // while the email waits (pull request 14, review round 1).
    expect(markerIssuedAt(third.marker)).toBe(secondFloor);
    await emailWaitFrom(name, T0 + 3 * MINUTE);
    valueOf(await attemptAt(name, { [markerCookieName(third.identifier)]: third.marker }, T0 + 3 * MINUTE + SECOND));
  });

  it("a fresh marker whose issue time equals the floor counts (the deciding clock ahead of the request's time)", async () => {
    const name = "marker-at-floor";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const decideAt = T0 + MINUTE + 5 * SECOND;
    const changed = await changePasswordAt(name, s1.cookies, a, T0 + MINUTE, { decidingClock: () => decideAt });
    expect(await floorOf(name, a)).toBe(decideAt);
    expect(markerIssuedAt(changed.changed.marker)).toBe(decideAt);
    await emailWaitFrom(name, T0 + 2 * MINUTE);
    const fresh = { [markerCookieName(changed.changed.identifier)]: changed.changed.marker };
    valueOf(await attemptAt(name, fresh, T0 + 2 * MINUTE + SECOND));
  });

  it("the changing session's pre-change marker on an account check while the email waits is refused signin_wait; its fresh one is not", async () => {
    const name = "marker-own-session";
    const a = await seedUser(name);
    const s1 = await signInAt(name, T0);
    const changed = await changePasswordAt(name, s1.cookies, a, T0 + MINUTE);
    await emailWaitFrom(name, T0 + 2 * MINUTE);
    const preChange = { ...changed.cookies, [markerCookieName(s1.done.identifier)]: s1.done.marker };
    expect(await checkAt(name, preChange, T0 + 2 * MINUTE + SECOND, { accountId: a })).toEqual({ ok: false, code: "signin_wait" });
    valueOf(await checkAt(name, changed.freshMarker, T0 + 2 * MINUTE + SECOND, { accountId: a }));
  });

  it("is compared inside the deciding step: a floor written after the reads and before the deciding step makes the marker not count, in an account check and in a sign-in attempt", async () => {
    const name = "marker-deciding-step";
    const a = await seedUser(name);
    const s1 = await signInAt(name, T0);
    await emailWaitFrom(name, T0 + MINUTE);
    const at = T0 + MINUTE + SECOND;
    // Without a floor the marker counts in both.
    valueOf(await checkAt(name, s1.cookies, at, { accountId: a }));
    const markerOnly = { [markerCookieName(s1.done.identifier)]: s1.done.marker };
    valueOf(await attemptAt(name, markerOnly, at));
    // A change commits between the reads (the marker's signature) and the deciding step.
    const floorThen = (state: DurableObjectState) => {
      state.storage.sql.exec(`INSERT OR REPLACE INTO ${MARKER_FLOORS_TABLE} (account_id, not_before) VALUES (?, ?)`, a, at);
      return at;
    };
    expect(await checkAt(name, s1.cookies, at, { accountId: a, decidingClock: floorThen })).toEqual({ ok: false, code: "signin_wait" });
    await sql(name, `DELETE FROM ${MARKER_FLOORS_TABLE}`);
    expect(await attemptAt(name, markerOnly, at, floorThen)).toMatchObject({ ok: false, code: "signin_wait" });
  });
});

describe("the current session's token rotation on a password change (D-5, finding 4; C1 as ruled)", () => {
  it("refuses the old cookie in every operation; the new one is live with the same sign-in time and expiry; the session read on the old one within 60 s answers signed out without clearing", async () => {
    const name = "rotation";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0, lastUsedAt: T0 + HOUR });
    const before = (await sessionRow(name, s1.hash))!;
    const now = T0 + 2 * HOUR;
    const decideAt = now + 3;
    const changed = await changePasswordAt(name, s1.cookies, a, now, { decidingClock: () => decideAt });
    const newHashOfSession = await sessionTokenHash(changed.changed.sessionToken);
    expect(await sessionRow(name, newHashOfSession)).toEqual(before);
    expect(await rotationOf(name, s1.hash)).toBe(decideAt + SESSION_ROTATION_TTL_MS);

    const t = decideAt + SECOND;
    const old = s1.cookies;
    expect(await profileAt(name, old, t)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await nameAt(name, old, a, "Dana Renamed", t)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await checkAt(name, old, t, { accountId: a })).toEqual({ ok: false, code: "not_signed_in" });
    expect(
      await inObject(name, (i) => i.signIn.accountSessions(accountSessionsInput.parse({ gate: gateInputFor("account", old) }), ACCOUNT_ROUTES.accountSessions, t)),
    ).toEqual({ ok: false, code: "not_signed_in" });
    expect(
      await inObject(name, (i) =>
        i.signIn.endOtherSessions(endOtherSessionsInput.parse({ gate: gateInputFor("signOutOthers", old, { account: a }) }), ACCOUNT_ROUTES.endOtherSessions, t),
      ),
    ).toEqual({ ok: false, code: "not_signed_in" });
    expect(
      valueOf(await inObject(name, (i) => i.signIn.recordUse(recordUseInput.parse({ cookies: old, client: { address: null, city: null, country: null } }), t))),
    ).toMatchObject({ live: false });
    expect(await infoAt(name, old, t)).toMatchObject({ signedIn: false, clearSession: false });
    expect(await infoAt(name, old, decideAt + SESSION_ROTATION_TTL_MS)).toMatchObject({ signedIn: false, clearSession: true });
    // The new cookie works.
    expect(await infoAt(name, changed.cookies, t)).toMatchObject({ signedIn: true, account: { id: a } });
    valueOf(await profileAt(name, changed.cookies, t));
  });
});

describe("the account's profile and its name (D-8; CAP-1 store side)", () => {
  it("reads the presented account's identifier, name and email, writing nothing; not_signed_in without a live session", async () => {
    const name = "profile";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const before = await everything(name);
    expect(valueOf(await profileAt(name, s1.cookies, T0 + SECOND))).toEqual({ accountId: a, name: "Dana Admin", email: EMAIL });
    expect(await everything(name)).toBe(before);
    expect(await profileAt(name, {}, T0 + SECOND)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await profileAt(name, s1.cookies, T0 + IDLE_LIMIT_MS)).toEqual({ ok: false, code: "not_signed_in" });
  });

  it("stores a name of 1 to 80 characters after trimming, answers it, and the session read answers it; last write wins", async () => {
    const name = "name";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const s2 = await seedSession(name, a, { signedInAt: T0 });
    expect(valueOf(await nameAt(name, s1.cookies, a, "  Dana Renamed  ", T0 + SECOND))).toEqual({ name: "Dana Renamed" });
    expect((await userRow(name, a)).name).toBe("Dana Renamed");
    expect(await infoAt(name, s1.cookies, T0 + 2 * SECOND)).toMatchObject({ signedIn: true, account: { id: a, name: "Dana Renamed" } });
    const eighty = "N".repeat(80);
    expect(valueOf(await nameAt(name, s2.cookies, a, eighty, T0 + 3 * SECOND))).toEqual({ name: eighty });
    expect((await userRow(name, a)).name).toBe(eighty);
    // Empty after trimming, or longer than 80: refused naming the field, through the object.
    // Through the object, which reads the real clock: a session seeded at it.
    const current = await seedSession(name, a, { signedInAt: Date.now() });
    for (const bad of ["   ", "N".repeat(81)]) {
      const result = await callObject(env.INSTALLATION, idFor(name), "changeName", { gate: gateInputFor("accountName", current.cookies, { account: a }), name: bad });
      expect(result.ok ? null : result.body.error).toMatchObject({ code: "invalid_input", field: "name" });
    }
    expect((await userRow(name, a)).name).toBe(eighty);
  });

  it("raises the account's version by one with every rename to another name, taking no version; a save of the same name leaves it; other accounts keep theirs, and a password change does not raise it (story 1.9, D-3; deferred row A2)", async () => {
    const name = "name-version";
    const a = await seedUser(name);
    const b = await seedUser(name, OTHER_EMAIL, "Bo Standard");
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const versions = async () => (await sql<{ id: string; version: number }>(name, `SELECT id, version FROM ${USERS_TABLE} ORDER BY email`)).map((row) => [row.id, row.version]);
    const both = (first: number) => [
      [b, 1],
      [a, first],
    ];
    expect(await versions()).toEqual(both(1));
    valueOf(await nameAt(name, s1.cookies, a, "Dana Renamed", T0 + SECOND));
    expect(await versions()).toEqual(both(2));
    // A save of the name the account already has is no change of name (whole-story review, finding
    // 1): it answers the name as before and leaves the version.
    expect(valueOf(await nameAt(name, s1.cookies, a, "Dana Renamed", T0 + 2 * SECOND))).toEqual({ name: "Dana Renamed" });
    expect(await versions()).toEqual(both(2));
    // A refused rename writes nothing.
    expect(await nameAt(name, s1.cookies, b, "Someone Else", T0 + 3 * SECOND)).toEqual({ ok: false, code: "account_changed" });
    expect(await versions()).toEqual(both(2));
    // A password change is not a change of name, role or state (D-3).
    const changed = await changePasswordAt(name, s1.cookies, a, T0 + 4 * SECOND);
    expect(await versions()).toEqual(both(2));
    valueOf(await nameAt(name, changed.cookies, a, "Dana Again", T0 + 5 * SECOND));
    expect(await versions()).toEqual(both(3));
  });

  it("refuses account_changed when the page's account is not the session's, and not_signed_in without a live session, changing nothing", async () => {
    const name = "name-refused";
    const a = await seedUser(name);
    const b = await seedUser(name, OTHER_EMAIL, "Bo Standard");
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const before = await everything(name);
    expect(await nameAt(name, s1.cookies, b, "Someone Else", T0 + SECOND)).toEqual({ ok: false, code: "account_changed" });
    expect(await nameAt(name, {}, a, "Someone Else", T0 + SECOND)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await everything(name)).toBe(before);
    // Through the object, account_changed is a 409 with its message. The object reads the real clock,
    // so this step presents a session seeded at `Date.now()`; one seeded at T0 is past IDLE_LIMIT_MS
    // once the real clock is a day past T0.
    const current = await seedSession(name, a, { signedInAt: Date.now() });
    const unchanged = await everything(name);
    const result = await callObject(env.INSTALLATION, idFor(name), "changeName", { gate: gateInputFor("accountName", current.cookies, { account: b }), name: "Someone Else" });
    expect(result.ok ? null : { status: result.status, error: result.body.error }).toEqual({
      status: 409,
      error: { code: "account_changed", message: REFUSALS.account_changed.message },
    });
    expect(await everything(name)).toBe(unchanged);
  });
});

describe("the account operations on the gate (story 1.8, spec 5; D-2, D-9)", () => {
  it("refuses not_signed_in in the deciding step when the session ends while the new session token is made, changing nothing but the ticket (the decision after the await binds)", async () => {
    const name = "ended-during-hash";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const ticket = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: a, address: ADDRESS })).ticket;
    const before = await everythingButPasswordTickets(name);
    const hashBefore = (await userRow(name, a)).password_hash;
    // The deciding clock is read after the last await; the session ends just before it (as another
    // browser's sign-out everywhere else would, committed between the awaits).
    const refused = await inObject(name, (i, state) =>
      i.account.changePassword(
        changePasswordInput.parse({ gate: gateInputFor("accountPassword", s1.cookies, { account: a }), ticket, outcome: "success", email: EMAIL, newPasswordHash: newHash() }),
        ACCOUNT_ROUTES.changePassword,
        T0 + 2 * SECOND,
        () => {
          state.storage.sql.exec(`DELETE FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, s1.hash);
          return T0 + 2 * SECOND;
        },
      ),
    );
    expect(refused).toEqual({ ok: false, code: "not_signed_in" });
    expect((await userRow(name, a)).password_hash).toBe(hashBefore);
    expect(await floorOf(name, a)).toBeNull();
    expect(await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE, "ticket = ?", await hashTicket(ticket))).toBe(0);
    // Nothing else changed but the deleted session (and its count left raised).
    const after = JSON.parse(await everythingButPasswordTickets(name));
    const expected = JSON.parse(before);
    const sessionsIndex = 1 + SIGNIN_TABLES.indexOf(SESSIONS_TABLE);
    expected[sessionsIndex] = expected[sessionsIndex].filter((row: { token_hash: string }) => row.token_hash !== s1.hash);
    expect(after).toEqual(expected);
    expect(await countOf(name, "signin_address_failures", "address = ?", ADDRESS)).toBe(1);
  });

  it("each operation accepts only its own routes, and refuses another route's gate input, none, or the old cookies input, writing nothing", async () => {
    expect(ACCOUNT_ROUTES).toEqual({
      accountProfile: ["account", "accountPassword"],
      accountSessions: ["account"],
      changeName: ["accountName"],
      changePassword: ["accountPassword"],
      endOtherSessions: ["signOutOthers"],
      // Story 1.19, build 3: a new access token's check.
      accountCheck: ["accountPassword", "twoStepStart", "twoStepTurnOff", "twoStepRecoveryCodes", "accessTokenCreate"],
    });
    const name = "accepted-routes";
    const a = await seedUser(name);
    // Through the object, which reads the real clock.
    const s1 = await seedSession(name, a, { signedInAt: Date.now() });
    const call = (operation: string, input: unknown) => callObject(env.INSTALLATION, idFor(name), operation, input);
    const codeOf = async (operation: string, input: unknown) => {
      const result = await call(operation, input);
      return result.ok ? "ok" : result.body.error.code;
    };
    const before = await everything(name);
    const wrong = gateInputFor("projects", s1.cookies);
    // A route an operation does not accept, a gate input with no gate, and story 1.6's cookies input.
    const bodies: Array<[string, (gate: unknown) => Record<string, unknown>]> = [
      ["accountProfile", (gate) => ({ gate })],
      ["accountSessions", (gate) => ({ gate })],
      ["changeName", (gate) => ({ gate, name: "Dana Renamed" })],
      ["changePassword", (gate) => ({ gate, ticket: NO_TICKET, outcome: "success", email: EMAIL, newPasswordHash: newHash() })],
      ["endOtherSessions", (gate) => ({ gate })],
      ["accountCheck", (gate) => ({ gate, address: "unknown", purpose: "change_password" })],
    ];
    for (const [operation, body] of bodies) {
      expect(await codeOf(operation, body(wrong)), operation).toBe("internal_error");
      expect(await codeOf(operation, body(null)), operation).toBe("internal_error");
      expect(await codeOf(operation, { ...body(undefined), gate: undefined, cookies: s1.cookies }), operation).toBe("invalid_input");
    }
    // The profile's second route is the password change's; the others are each one another's.
    expect(await codeOf("accountProfile", { gate: gateInputFor("accountPassword", s1.cookies, { account: a }) })).toBe("ok");
    expect(await codeOf("accountSessions", { gate: gateInputFor("accountPassword", s1.cookies, { account: a }) })).toBe("internal_error");
    expect(await codeOf("changeName", { gate: gateInputFor("accountPassword", s1.cookies, { account: a }), name: "Dana Renamed" })).toBe("internal_error");
    expect(await codeOf("endOtherSessions", { gate: gateInputFor("accountName", s1.cookies, { account: a }) })).toBe("internal_error");
    expect(await everything(name)).toBe(before);
  });
});

describe("ending other sessions and the password tickets (D-7)", () => {
  it("endOtherSessions also deletes the account's unused password tickets, and no other account's", async () => {
    const name = "end-others-password-tickets";
    const a = await seedUser(name);
    const b = await seedUser(name, OTHER_EMAIL);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const s4 = await seedSession(name, b, { signedInAt: T0 });
    valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: a }));
    valueOf(await checkAt(name, s4.cookies, T0 + SECOND, { accountId: b }));
    valueOf(
      await inObject(name, (i) =>
        i.signIn.endOtherSessions(endOtherSessionsInput.parse({ gate: gateInputFor("signOutOthers", s1.cookies, { account: a }) }), ACCOUNT_ROUTES.endOtherSessions, T0 + 2 * SECOND),
      ),
    );
    expect(await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE, "account_id = ?", a)).toBe(0);
    expect(await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE, "account_id = ?", b)).toBe(1);
  });
});

describe("review round 1 rows", () => {
  // Story 1.9 (D-2): the gate answers a live session of an inactive account access_changed; the
  // change happens between two requests here, not across an await inside one (D-2's exception).
  it("an account made inactive between the check and the completion is access_changed in every new operation (story 1.9, D-2)", async () => {
    const name = "inactive";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const ticket = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: a })).ticket;
    await sql(name, `UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`, a);
    const hashBefore = (await userRow(name, a)).password_hash;
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket }, T0 + 2 * SECOND)).toEqual({ ok: false, code: "access_changed" });
    expect((await userRow(name, a)).password_hash).toBe(hashBefore);
    expect(await checkAt(name, s1.cookies, T0 + 2 * SECOND, { accountId: a })).toEqual({ ok: false, code: "access_changed" });
    expect(await profileAt(name, s1.cookies, T0 + 2 * SECOND)).toEqual({ ok: false, code: "access_changed" });
    expect(await nameAt(name, s1.cookies, a, "Dana Renamed", T0 + 2 * SECOND)).toEqual({ ok: false, code: "access_changed" });
  });

  it("a two-step purpose's check (whose route has no page binding, story 1.8 spec 5) counts and writes an account-check ticket, not a password ticket", async () => {
    const name = "two-step-check-ticket";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const { ticket } = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { purpose: "turn_on", deploymentKey: newDeploymentKey() }));
    expect(await countOf(name, ACCOUNT_CHECK_TICKETS_TABLE, "ticket = ? AND purpose = 'turn_on'", await hashTicket(ticket))).toBe(1);
    expect(await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE)).toBe(0);
  });

  it("prunes at most 20 expired password tickets per write, in a check and in a refused completion, and leaves live ones", async () => {
    const name = "prune-password-tickets";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const seedExpired = (prefix: string) =>
      runInDurableObject(stubFor(name), (_instance, state) => {
        for (let index = 0; index < TWO_STEP_PRUNE_BATCH + 5; index += 1) {
          state.storage.sql.exec(
            `INSERT INTO ${ACCOUNT_PASSWORD_TICKETS_TABLE} (ticket, account_id, session_hash, email_key, hash_identity, expires_at) VALUES (?, 'gone', 'h', 'k', 'i', ?)`,
            `${prefix}${index.toString(16).padStart(63, "0")}`,
            T0 - index - 1,
          );
        }
      });
    await seedExpired("a");
    const live = valueOf(await checkAt(name, s1.cookies, T0, { accountId: a })).ticket;
    // Five expired and the new one.
    expect(await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE)).toBe(6);
    await seedExpired("b");
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket: NO_TICKET }, T0)).toEqual({ ok: false, code: "account_password_wrong" });
    expect(await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE)).toBe(5 + 25 - TWO_STEP_PRUNE_BATCH + 1);
    expect(await countOf(name, ACCOUNT_PASSWORD_TICKETS_TABLE, "ticket = ?", await hashTicket(live))).toBe(1);
  });
});

// Story 1.11, spec 2 (D-22, D-23; deferred row R3): the password ticket's `hash_identity` is compared
// with the stored hash's, and the person's own password change cancels the account's live reset links.
describe("story 1.11: the ticket's hash identity and the account's reset links (D-22, D-23)", () => {
  it("Ticket identity: a password ticket whose hash_identity differs from the stored hash's (a direct write) is account_password_wrong, writing nothing, the counts left as they are", async () => {
    const name = "ticket-identity";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const ticket = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: a })).ticket;
    await sql(name, `UPDATE ${ACCOUNT_PASSWORD_TICKETS_TABLE} SET hash_identity = 'another.identity' WHERE ticket = ?`, await hashTicket(ticket));
    const userBefore = await userRow(name, a);
    const countsBefore = await runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.counts());
    const sessionsBefore = await countOf(name, SESSIONS_TABLE, "user_id = ?", a);
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket }, T0 + 2 * SECOND)).toEqual({ ok: false, code: "account_password_wrong" });
    expect(await userRow(name, a)).toEqual(userBefore);
    expect(await runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.counts())).toEqual(countsBefore);
    expect(await countOf(name, SESSIONS_TABLE, "user_id = ?", a)).toBe(sessionsBefore);
    expect(await countOf(name, MARKER_FLOORS_TABLE, "account_id = ?", a)).toBe(0);
  });

  it("The stored hash replaced between the check and the change: the ticket keeps only a digest, and is account_password_wrong", async () => {
    const name = "ticket-replaced-hash";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const ticket = valueOf(await checkAt(name, s1.cookies, T0 + SECOND, { accountId: a })).ticket;
    const [user] = await sql<{ password_salt: string; password_hash: string }>(name, `SELECT password_salt, password_hash FROM ${USERS_TABLE} WHERE id = ?`, a);
    const [row] = await sql<{ hash_identity: string }>(name, `SELECT hash_identity FROM ${ACCOUNT_PASSWORD_TICKETS_TABLE} WHERE ticket = ?`, await hashTicket(ticket));
    expect(row!.hash_identity).toBe(await sha256Hex(`${user!.password_salt}.${user!.password_hash}`));
    await sql(name, `UPDATE ${USERS_TABLE} SET password_hash = ? WHERE id = ?`, randomBase64(32), a);
    const userBefore = await userRow(name, a);
    expect(await changeAt(name, { cookies: s1.cookies, accountId: a, ticket }, T0 + 2 * SECOND)).toEqual({ ok: false, code: "account_password_wrong" });
    expect(await userRow(name, a)).toEqual(userBefore);
  });

  it("Own password change: the account's live reset link is cancelled in the change's step; another account's link is not", async () => {
    const name = "own-change-cancels";
    const a = await seedUser(name);
    const b = await seedUser(name, OTHER_EMAIL, "Bo Other");
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    const issuer = { accountId: b, name: "Bo Other", via: null };
    const issue = (accountId: string) =>
      runInDurableObject(stubFor(name), async (instance: Installation) =>
        instance.resetLinks.issue(accountId, issuer, T0, { secret: "unused", secretHash: crypto.randomUUID(), linkId: crypto.randomUUID().slice(0, 22) }),
      );
    const own = await issue(a);
    const other = await issue(b);
    await changePasswordAt(name, s1.cookies, a, T0 + 2 * SECOND);
    const [ownRow] = await sql<{ cancelled_at: number | null; used_at: number | null }>(name, `SELECT cancelled_at, used_at FROM password_resets WHERE link_id = ?`, own.linkId);
    expect(ownRow).toEqual({ cancelled_at: T0 + 2 * SECOND, used_at: null });
    const [otherRow] = await sql<{ cancelled_at: number | null }>(name, `SELECT cancelled_at FROM password_resets WHERE link_id = ?`, other.linkId);
    expect(otherRow!.cancelled_at).toBeNull();
  });
});

describe("restore (standing rule 9)", () => {
  it("names, hashes, sessions, details, session rotations, password tickets and marker floors live only in the installation object, whose operations include none on the restore path, so a restore leaves them unchanged", async () => {
    const name = "restore";
    const a = await seedUser(name);
    const s1 = await seedSession(name, a, { signedInAt: T0 });
    await seedSession(name, a, { signedInAt: T0 });
    const changed = await changePasswordAt(name, s1.cookies, a, T0 + SECOND);
    valueOf(await nameAt(name, changed.cookies, a, "Dana Renamed", T0 + 2 * SECOND));
    valueOf(await checkAt(name, changed.cookies, T0 + 3 * SECOND, { accountId: a }));
    // Story 1.13 (D-16): the administrator recovery code's current, replaced and used fingerprints.
    await runInDurableObject(stubFor(name), (_instance, state) => {
      const fingerprint = () => [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      state.storage.sql.exec(`INSERT INTO ${ADMIN_RECOVERY_CURRENT_TABLE} (id, fingerprint, email, expires_at) VALUES (1, ?, ?, ?)`, fingerprint(), EMAIL, T0 + HOUR);
      state.storage.sql.exec(`INSERT INTO ${ADMIN_RECOVERY_REPLACED_TABLE} (fingerprint, replaced_at) VALUES (?, ?)`, fingerprint(), T0);
      state.storage.sql.exec(`INSERT INTO ${ADMIN_RECOVERY_USED_TABLE} (fingerprint, account_id, used_at) VALUES (?, ?, ?)`, fingerprint(), a, T0);
    });
    const tables = [
      USERS_TABLE,
      SESSIONS_TABLE,
      SESSION_DETAILS_TABLE,
      SESSION_ROTATIONS_TABLE,
      ACCOUNT_PASSWORD_TICKETS_TABLE,
      MARKER_FLOORS_TABLE,
      ADMIN_RECOVERY_CURRENT_TABLE,
      ADMIN_RECOVERY_REPLACED_TABLE,
      ADMIN_RECOVERY_USED_TABLE,
    ];
    const snapshot = () => runInDurableObject(stubFor(name), (_instance, state) => JSON.stringify(tables.map((table) => state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray())));
    // Each holds a row here.
    for (const table of tables) expect(await countOf(name, table), table).toBeGreaterThan(0);
    const before = await snapshot();

    const operations = await runInDurableObject(stubFor(name), (instance: Installation) => [...instance.ops.keys()].sort());
    expect(operations).toEqual([
      "acceptInvitation",
      // Story 1.19, build 3: the person's access tokens; installation records off the restore path.
      "accessTokens",
      "accountCheck",
      "accountDetail",
      "accountProfile",
      "accountSessions",
      "activityRead",
      "addProjectMember",
      "adminRecoveryAttempt",
      "adminRecoveryInfo",
      "adminRecoveryUse",
      "admit",
      // Story 1.19, build 5: the first decision on an access token's request, which writes its last use.
      "admitToken",
      // Story 1.17, spec 5: "Forgot password".
      "askPasswordReset",
      "cancelInvitation",
      "cancelResetLink",
      "changeAccountEmail",
      "changeAccountRole",
      "changeName",
      "changePassword",
      "changeProjectMemberRole",
      "completeSignIn",
      "confirmTwoStep",
      // Story 1.19, build 3: completing a new access token.
      "createAccessToken",
      "createFirstAdministrator",
      "createInvitation",
      "createProject",
      "deactivateAccount",
      "deploymentKeyState",
      "discardPending",
      // Story 1.17, spec 6: "Email it"; invitations and the Email group are installation records off the restore path.
      "emailInvitation",
      "endOtherSessions",
      "endSession",
      "invitationInfo",
      "issueResetLink",
      "listAccounts",
      "listAllProjects",
      "listProjects",
      // Version 6 story 2.7: the saved Google Maps key, read.
      "mapsGoogleKey",
      "projectMembers",
      "projectRecord",
      "reactivateAccount",
      // Story 2.1: a project's last activity, after its own store saved a change.
      "recordProjectActivity",
      "recordUse",
      "removeProjectMember",
      "renameAccount",
      "renewRecoveryCodes",
      "requireAccountTwoStep",
      "resetAccountTwoStep",
      "resetLinkInfo",
      // Story 1.19, build 3: ending an access token.
      "revokeAccessToken",
      // Story 1.19, build 4b: an administrator ending one.
      "revokeAccountToken",
      "secondStep",
      "sessionInfo",
      // Story 1.19, build 2: the agent-access save; settings are installation records off the restore path.
      "settingsAgentAccess",
      // Story 1.17, spec 1 (D-13): the Email group's save; settings are installation records off the restore path (D-16).
      "settingsEmail",
      // Story 1.17, spec 2: the test message; its settings are installation records off the restore path (D-16).
      "settingsEmailTest",
      // Story 1.15, spec 2 (D-2): the Installation group's save; settings are installation records off the restore path (D-16).
      "settingsInstallation",
      // Story 1.15, spec 5 (D-2, D-9): the Maps group's save and removal; settings are installation records off the restore path (D-16).
      "settingsMaps",
      // Story 1.15, spec 1 (D-2): the settings read; settings are installation records off the restore path (D-16).
      "settingsRead",
      // Story 1.15, spec 3 (D-2): the Sign-in group's save; settings are installation records off the restore path (D-16).
      "settingsSignIn",
      "setupAttempt",
      "setupState",
      "signAccountOut",
      "signInAttempt",
      "startTwoStep",
      "status",
      // Story 1.19, build 8: the draft-change test route's own operation, which only the test build has.
      "testChange",
      "turnOffTwoStep",
      "twoStepState",
      "useResetLink",
    ]);
    expect(operations.some((operation) => /restore|revision/i.test(operation))).toBe(false);
    expect(SIGNIN_TABLES).toContain(MARKER_FLOORS_TABLE);
    expect(TWO_STEP_TABLES).toContain(ACCOUNT_PASSWORD_TICKETS_TABLE);

    // Revisions belong to project rooms, which hold none of these tables; neither of their operations restores (story 2.1).
    const room = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(name));
    const roomState = await runInDurableObject(room as unknown as DurableObjectStub<Installation>, (instance: ObjectBase, state) => ({
      operations: [...instance.ops.keys()],
      tables: tables.filter((table) => tableExists(state.storage.sql, table)),
    }));
    expect(roomState).toEqual({ operations: ["readProject", "readNews", "changeItems"], tables: [] });

    // A restart leaves them as they were.
    await evictDurableObject(stubFor(name));
    expect(await snapshot()).toBe(before);
  });
});
