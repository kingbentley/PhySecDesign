import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { toBase64 } from "../server/auth/password";
import { newSessionToken, pendingCookieName, sessionCookieName, sessionTokenHash } from "../server/auth/session";
import { stepAt, totpAt } from "../server/auth/totp";
import { ACCOUNT_ROUTES, TWO_STEP_ROUTES, accountSessionsInput, endOtherSessionsInput, INVITATION_ROUTES, type Installation } from "../server/installation/Installation";
import { acceptInvitationInput, invitationSecretHash } from "../server/installation/invitationStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import {
  PENDING_TABLE,
  recordUseInput,
  secondStepOperationInput,
  SESSION_DETAILS_TABLE,
  SESSION_ROTATION_TTL_MS,
  SESSION_ROTATIONS_TABLE,
  SESSIONS_TABLE,
  SIGNIN_TABLES,
  sessionClientField,
  TICKETS_TABLE,
  type SignInCompletion,
} from "../server/installation/signInStore";
import {
  ACCOUNT_CHECK_TICKETS_TABLE,
  accountCheckInput,
  confirmTwoStepInput,
  startTwoStepInput,
  TWO_STEP_TABLES,
  twoStepStateInput,
} from "../server/installation/twoStepStore";
import { callObject } from "../server/objects/call";
import { REFUSALS } from "../shared/refusal";
import { IDLE_LIMIT_MS, SESSION_MAX_AGE_MS } from "../shared/signin";
import { base32Decode } from "../shared/twoStep";
import { gateInputFor } from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// Story 1.6, spec 2b (D-4 order, D-7 and D-8 store side, collision C1 as ruled): the account's
// session list, ending the account's other sessions with the current session's token rotation, the
// 60-second `session_rotations` tombstone of every replaced or rotated-away hash, and the
// `account_changed` refusal. Built on spec 2a's helpers (the one delete helper, `recordUse`,
// `session_details`). Every key, secret, code and token is made at run time.

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// A 30-second step boundary, for the two-step rows.
const T0 = Date.UTC(2026, 10, 26, 12, 0, 0);
const ADDRESS = "198.51.100.40";
const EMAIL = "dana@acme.test";
const OTHER_EMAIL = "bo@acme.test";
const CLIENT = { device: "Firefox on Linux", address: "192.0.2.1", city: "Leeds", country: "GB" };

function idFor(name: string) {
  return env.INSTALLATION.idFromName(`session-list-store:${name}`);
}

function stubFor(name: string) {
  return env.INSTALLATION.get(idFor(name));
}

function randomBase64(bytes: number) {
  return toBase64(crypto.getRandomValues(new Uint8Array(bytes)));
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

function inObject<T>(name: string, run: (instance: Installation) => Promise<T> | T): Promise<Outcome<T>> {
  return runInDurableObject(stubFor(name), (instance: Installation) => refusedOr(() => run(instance)));
}

function valueOf<T>(outcome: Outcome<T>): T {
  if (!outcome.ok) throw new Error(`refused: ${outcome.code}`);
  return outcome.value;
}

async function sql<T extends Record<string, SqlStorageValue>>(name: string, query: string, ...bindings: unknown[]): Promise<T[]> {
  return runInDurableObject(stubFor(name), (_instance, state) => state.storage.sql.exec<T>(query, ...bindings).toArray());
}

const identifierOf = (name: string) => runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.identifier());

async function seedUser(name: string, email = EMAIL): Promise<string> {
  const id = crypto.randomUUID();
  await runInDurableObject(stubFor(name), (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
         password_key_length, password_salt, password_hash, created_at)
       VALUES (?, ?, 'Dana Admin', 'administrator', 1, 'scrypt', 131072, 8, 1, 32, ?, ?, ?)`,
      id,
      email,
      randomBase64(16),
      randomBase64(32),
      new Date(T0).toISOString(),
    );
    state.storage.sql.exec(
      `INSERT OR IGNORE INTO ${SETTINGS_TABLE} (id, installation_name, public_address, set_up_at) VALUES (1, 'Acme Security', 'https://survey.acme.test', ?)`,
      new Date(T0).toISOString(),
    );
  });
  return id;
}

type Client = { device: string | null; address: string | null; city: string | null; country: string | null };

/** A counted attempt completed as a success at `now`, with the client given. */
function completed(
  name: string,
  email: string,
  now: number,
  options: { cookies?: Record<string, string>; client?: Client; decidingClock?: () => number } = {},
) {
  return inObject<SignInCompletion>(name, async (i) => {
    const attempt = await i.signIn.attempt({ email, address: ADDRESS, cookies: options.cookies ?? {} }, now);
    return i.signIn.complete(
      attempt.ticket,
      "success",
      now,
      options.decidingClock,
      options.client === undefined ? null : sessionClientField.parse(options.client),
    );
  });
}

/** Signs in at `now`; answers the completion, the browser's session cookie and the session's hash. */
async function signInAt(
  name: string,
  now: number,
  options: { email?: string; cookies?: Record<string, string>; client?: Client; decidingClock?: () => number } = {},
) {
  const done = valueOf(await completed(name, options.email ?? EMAIL, now, options));
  if (done.kind !== "signedIn") throw new Error("expected a session");
  return { done, cookies: { [sessionCookieName(done.identifier)]: done.sessionToken }, hash: await sessionTokenHash(done.sessionToken) };
}

/** Stores a session straight in the tables, with the times and details given (none: no details row). */
async function seedSession(
  name: string,
  userId: string,
  times: { signedInAt: number; lastUsedAt?: number; expiresAt?: number },
  details?: Client,
) {
  const token = newSessionToken();
  const hash = await sessionTokenHash(token);
  await sql(
    name,
    `INSERT INTO ${SESSIONS_TABLE} (token_hash, user_id, signed_in_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
    hash,
    userId,
    times.signedInAt,
    times.lastUsedAt ?? times.signedInAt,
    times.expiresAt ?? times.signedInAt + SESSION_MAX_AGE_MS,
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
  return { cookies: { [sessionCookieName(await identifierOf(name))]: token }, hash, token };
}

function listAt(name: string, cookies: Record<string, string>, now: number, decidingClock?: () => number) {
  return inObject(name, (i) => i.signIn.accountSessions(accountSessionsInput.parse({ gate: gateInputFor("account", cookies) }), ACCOUNT_ROUTES.accountSessions, now, decidingClock));
}

function endOthersAt(name: string, cookies: Record<string, string>, accountId: string, now: number, decidingClock?: () => number) {
  return inObject(name, (i) =>
    i.signIn.endOtherSessions(
      endOtherSessionsInput.parse({ gate: gateInputFor("signOutOthers", cookies, { account: accountId }) }),
      ACCOUNT_ROUTES.endOtherSessions,
      now,
      decidingClock,
    ),
  );
}

function endSessionAt(name: string, cookies: Record<string, string>, now: number, decidingClock?: () => number) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.endSession(cookies, now, decidingClock));
}

/** The session cookie a rotation's or a sign-in's reply sets, as a cookie jar. */
function cookieOf(identifier: string, token: string) {
  return { [sessionCookieName(identifier)]: token };
}

function infoAt(name: string, cookies: Record<string, string>, now: number) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.sessionInfo(cookies, now));
}

function recordUseAt(name: string, cookies: Record<string, string>, now: number) {
  return runInDurableObject(stubFor(name), (instance: Installation) =>
    instance.signIn.recordUse(recordUseInput.parse({ cookies, client: { address: "203.0.113.9", city: "York", country: "GB" } }), now),
  );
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
  return (await sql<Client>(name, `SELECT device, address, city, country FROM ${SESSION_DETAILS_TABLE} WHERE token_hash = ?`, hash))[0] ?? null;
}

async function rotationOf(name: string, hash: string): Promise<number | null> {
  // The latest, when the hash was replaced more than once (one row per successor).
  return (await sql<{ until: number | null }>(name, `SELECT MAX(until) AS until FROM ${SESSION_ROTATIONS_TABLE} WHERE old_hash = ?`, hash))[0]?.until ?? null;
}

async function orphanedDetails(name: string): Promise<string[]> {
  return (
    await sql<{ token_hash: string }>(
      name,
      `SELECT token_hash FROM ${SESSION_DETAILS_TABLE} WHERE token_hash NOT IN (SELECT token_hash FROM ${SESSIONS_TABLE})`,
    )
  ).map((row) => row.token_hash);
}

async function countOf(name: string, table: string, where = "1 = 1", ...bindings: unknown[]): Promise<number> {
  return (await sql<{ n: number }>(name, `SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...bindings))[0]!.n;
}

/** Every sign-in and two-step table, for "nothing changed". */
function everything(name: string) {
  return runInDurableObject(stubFor(name), (_instance, state) =>
    JSON.stringify([...SIGNIN_TABLES, ...TWO_STEP_TABLES].map((table) => state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray())),
  );
}

/** An attempt for another email at `now`, which runs the sign-in store's prune and nothing else of note. */
function pruneAt(name: string, now: number) {
  return inObject(name, (i) => i.signIn.attempt({ email: "someone.else@acme.test", address: "unknown", cookies: {} }, now));
}

/** Turns two-step verification on for the account through a session made for the purpose; answers the secret and that session. */
async function turnOnTwoStep(name: string, userId: string, key: string, at: number) {
  const setup = await seedSession(name, userId, { signedInAt: at });
  const ticket = valueOf(
    await inObject(name, (i) =>
      i.twoStep.accountCheck(
        accountCheckInput.parse({ gate: gateInputFor("twoStepStart", setup.cookies, { account: userId }), address: "unknown", purpose: "turn_on", deploymentKey: key }),
        ACCOUNT_ROUTES.accountCheck,
        at,
      ),
    ),
  ).ticket;
  const started = valueOf(
    await inObject(name, (i) => i.twoStep.startTwoStep(startTwoStepInput.parse({ gate: gateInputFor("twoStepStart", setup.cookies, { account: userId }), ticket, outcome: "success", deploymentKey: key }), TWO_STEP_ROUTES.startTwoStep, at)),
  );
  const secret = base32Decode(started.secret)!;
  const code = await totpAt(secret, stepAt(at));
  valueOf(
    await inObject(name, (i) => i.twoStep.confirmTwoStep(confirmTwoStepInput.parse({ gate: gateInputFor("twoStepConfirm", setup.cookies, { account: userId }), setupId: started.setupId, code, deploymentKey: key }), TWO_STEP_ROUTES.confirmTwoStep, at)),
  );
  return { secret, setup };
}

describe("the account's session list (D-4 order; criterion 5, row 9 (2))", () => {
  it("lists only the presented account's sessions live under both limits, current first, then by last use, with device, canonical address and place", async () => {
    const name = "list";
    const a = await seedUser(name);
    const b = await seedUser(name, OTHER_EMAIL);
    const now = T0 + 40 * DAY;
    // Three live sessions of A: the current one (used least recently), and two others.
    const current = await seedSession(name, a, { signedInAt: now - 2 * DAY, lastUsedAt: now - 3 * HOUR }, CLIENT);
    const recent = await seedSession(name, a, { signedInAt: now - 5 * DAY, lastUsedAt: now - MINUTE }, { device: "Safari on iPhone", address: "2001:db8::1", city: null, country: "FR" });
    // No details row (a session made before story 1.6): listed with nothing known.
    const older = await seedSession(name, a, { signedInAt: now - 3 * DAY, lastUsedAt: now - 2 * HOUR });
    // Not listed: idle, past 30 days though used within 24 hours, and B's.
    await seedSession(name, a, { signedInAt: now - 3 * DAY, lastUsedAt: now - IDLE_LIMIT_MS }, CLIENT);
    await seedSession(name, a, { signedInAt: now - 31 * DAY, lastUsedAt: now - HOUR }, CLIENT);
    await seedSession(name, b, { signedInAt: now - DAY, lastUsedAt: now - SECOND }, CLIENT);

    const listed = valueOf(await listAt(name, current.cookies, now));
    expect(listed).toEqual({
      identifier: await identifierOf(name),
      accountId: a,
      sessions: [
        { current: true, device: "Firefox on Linux", lastUsedAt: new Date(now - 3 * HOUR).toISOString(), address: "192.0.2.1", city: "Leeds", country: "GB" },
        { current: false, device: "Safari on iPhone", lastUsedAt: new Date(now - MINUTE).toISOString(), address: "2001:db8::1", city: null, country: "FR" },
        // The page shows "Unknown device" and "Address not known" for these (wording.md, spec 6).
        { current: false, device: null, lastUsedAt: new Date(now - 2 * HOUR).toISOString(), address: null, city: null, country: null },
      ],
    });
    // No hash or token in the answer.
    const text = JSON.stringify(listed);
    for (const value of [current.hash, recent.hash, older.hash, current.token, recent.token, older.token]) expect(text).not.toContain(value);
  });

  it("orders sessions with the same last use by sign-in time, then by token hash, the same on every read", async () => {
    const name = "list-same-millisecond";
    const a = await seedUser(name);
    const now = T0 + DAY;
    const current = await seedSession(name, a, { signedInAt: now - 10 * HOUR, lastUsedAt: now - 5 * HOUR });
    const at = now - HOUR;
    await seedSession(name, a, { signedInAt: now - 2 * HOUR, lastUsedAt: at }, { ...CLIENT, device: "Edge on Windows" });
    // Two with the same last use and sign-in: ordered by token hash.
    const tiedA = await seedSession(name, a, { signedInAt: now - 4 * HOUR, lastUsedAt: at }, { ...CLIENT, device: "Chrome on Windows" });
    const tiedB = await seedSession(name, a, { signedInAt: now - 4 * HOUR, lastUsedAt: at }, { ...CLIENT, device: "Chrome on macOS" });
    const [first, second] = tiedA.hash < tiedB.hash ? ["Chrome on Windows", "Chrome on macOS"] : ["Chrome on macOS", "Chrome on Windows"];
    for (let read = 0; read < 3; read += 1) {
      const devices = valueOf(await listAt(name, current.cookies, now)).sessions.map((session) => session.device);
      expect(devices).toEqual([null, "Edge on Windows", first, second]);
    }
  });

  it("lists a session never used after its sign-in until 24 hours after its sign-in", async () => {
    const name = "list-orphaned";
    const a = await seedUser(name);
    const current = await signInAt(name, T0 + 20 * HOUR);
    // A session no browser holds any more: signed in at T0 and never used.
    await seedSession(name, a, { signedInAt: T0 }, CLIENT);
    expect(valueOf(await listAt(name, current.cookies, T0 + IDLE_LIMIT_MS - 1)).sessions).toHaveLength(2);
    expect(valueOf(await listAt(name, current.cookies, T0 + IDLE_LIMIT_MS)).sessions).toHaveLength(1);
  });

  it("is not_signed_in for an absent, unknown, malformed, ended or idle session, and access_changed for an inactive account's session (story 1.9, D-2), and writes nothing", async () => {
    const name = "list-not-signed-in";
    await seedUser(name);
    const { cookies } = await signInAt(name, T0);
    const identifier = await identifierOf(name);
    const before = await everything(name);
    for (const presented of [{}, { [sessionCookieName(identifier)]: newSessionToken() }, { [sessionCookieName(identifier)]: "not a token" }]) {
      expect(await listAt(name, presented, T0 + SECOND)).toEqual({ ok: false, code: "not_signed_in" });
    }
    expect(await listAt(name, cookies, T0 + IDLE_LIMIT_MS)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await everything(name)).toEqual(before);
    await sql(name, `UPDATE ${USERS_TABLE} SET active = 0`);
    expect(await listAt(name, cookies, T0 + SECOND)).toEqual({ ok: false, code: "access_changed" });
  });

  it("decides with the deciding clock, read once after its cryptography", async () => {
    const name = "list-deciding-clock";
    await seedUser(name);
    const { cookies } = await signInAt(name, T0);
    let readings = 0;
    const refused = await listAt(name, cookies, T0 + IDLE_LIMIT_MS - 1, () => ((readings += 1), T0 + IDLE_LIMIT_MS));
    expect(refused).toEqual({ ok: false, code: "not_signed_in" });
    expect(readings).toBe(1);
    // A deciding time before the request's is never used.
    expect(await listAt(name, cookies, T0 + IDLE_LIMIT_MS, () => T0)).toEqual({ ok: false, code: "not_signed_in" });
  });
});

describe("ending the account's other sessions (D-7 store side; criterion 7, row 19)", () => {
  it("leaves only the presented session; deletes the account's pending sign-in, sign-in ticket and account-check ticket; answers the live others only", async () => {
    const name = "end-others";
    const a = await seedUser(name);
    const b = await seedUser(name, OTHER_EMAIL);
    const key = newDeploymentKey();
    const { setup } = await turnOnTwoStep(name, a, key, T0);
    await turnOnTwoStep(name, b, key, T0);
    const now = T0 + HOUR;
    const current = await seedSession(name, a, { signedInAt: now - 2 * HOUR }, CLIENT);
    // The live other is the two-step set-up session; two more are dead rows: one idle, one past 30
    // days though used within 24 hours (review round 1).
    const idle = await seedSession(name, a, { signedInAt: now - 2 * DAY, lastUsedAt: now - IDLE_LIMIT_MS }, CLIENT);
    const expired = await seedSession(name, a, { signedInAt: now - 31 * DAY, lastUsedAt: now - HOUR }, CLIENT);
    const bSession = await seedSession(name, b, { signedInAt: now - HOUR }, CLIENT);
    // A pending sign-in (two-step on), a counted sign-in ticket and an unused account-check ticket, all A's.
    const pending = valueOf(await completed(name, EMAIL, now - MINUTE));
    expect(pending.kind).toBe("pending");
    valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: {} }, now - MINUTE)));
    valueOf(
      await inObject(name, (i) =>
        i.twoStep.accountCheck(
          accountCheckInput.parse({ gate: gateInputFor("twoStepTurnOff", current.cookies, { account: a }), address: "unknown", purpose: "turn_off", deploymentKey: key }),
          ACCOUNT_ROUTES.accountCheck,
          now - MINUTE,
        ),
      ),
    );
    // B's rows of each kind stay (review round 1): a pending sign-in, a sign-in ticket and an account-check ticket.
    expect(valueOf(await completed(name, OTHER_EMAIL, now - MINUTE)).kind).toBe("pending");
    valueOf(await inObject(name, (i) => i.signIn.attempt({ email: OTHER_EMAIL, address: ADDRESS, cookies: {} }, now - MINUTE)));
    valueOf(
      await inObject(name, (i) =>
        i.twoStep.accountCheck(
          accountCheckInput.parse({ gate: gateInputFor("twoStepTurnOff", bSession.cookies, { account: b }), address: "unknown", purpose: "turn_off", deploymentKey: key }),
          ACCOUNT_ROUTES.accountCheck,
          now - MINUTE,
        ),
      ),
    );
    expect(await countOf(name, PENDING_TABLE, "user_id = ?", a)).toBe(1);
    expect(await countOf(name, TICKETS_TABLE, "user_id = ?", a)).toBe(1);
    expect(await countOf(name, ACCOUNT_CHECK_TICKETS_TABLE, "account_id = ?", a)).toBe(1);
    const bRows = async () => [
      await countOf(name, PENDING_TABLE, "user_id = ?", b),
      await countOf(name, TICKETS_TABLE, "user_id = ?", b),
      await countOf(name, ACCOUNT_CHECK_TICKETS_TABLE, "account_id = ?", b),
    ];
    expect(await bRows()).toEqual([1, 1, 1]);

    const ended = valueOf(await endOthersAt(name, current.cookies, a, now));
    expect(ended.sessionsEnded).toBe(1);
    expect(ended.identifier).toBe(await identifierOf(name));
    const remaining = await sql<{ token_hash: string; user_id: string }>(name, `SELECT token_hash, user_id FROM ${SESSIONS_TABLE} ORDER BY user_id`);
    expect(remaining.filter((row) => row.user_id === a)).toEqual([{ token_hash: await sessionTokenHash(ended.sessionToken), user_id: a }]);
    expect(await sessionRow(name, setup.hash)).toBeNull();
    expect(await sessionRow(name, idle.hash)).toBeNull();
    expect(await sessionRow(name, expired.hash)).toBeNull();
    expect(await sessionRow(name, bSession.hash)).not.toBeNull();
    expect(await countOf(name, PENDING_TABLE, "user_id = ?", a)).toBe(0);
    expect(await countOf(name, TICKETS_TABLE, "user_id = ?", a)).toBe(0);
    expect(await countOf(name, ACCOUNT_CHECK_TICKETS_TABLE, "account_id = ?", a)).toBe(0);
    expect(await bRows()).toEqual([1, 1, 1]);
    // No details row without its session (D-3): the ended sessions' and the rotated-away hash's are gone.
    expect(await detailsOf(name, setup.hash)).toBeNull();
    expect(await detailsOf(name, idle.hash)).toBeNull();
    expect(await detailsOf(name, expired.hash)).toBeNull();
    expect(await detailsOf(name, current.hash)).toBeNull();
    expect(await orphanedDetails(name)).toEqual([]);
    // The list now holds the current session alone.
    const cookies = { [sessionCookieName(ended.identifier)]: ended.sessionToken };
    expect(valueOf(await listAt(name, cookies, now + SECOND)).sessions.map((session) => session.current)).toEqual([true]);
  });

  it("makes a sign-in counted before it fail at its completion", async () => {
    const name = "end-others-signin";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    const attempt = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: {} }, T0 + SECOND)));
    valueOf(await endOthersAt(name, current.cookies, a, T0 + 2 * SECOND));
    expect(await inObject(name, (i) => i.signIn.complete(attempt.ticket, "success", T0 + 3 * SECOND))).toEqual({ ok: false, code: "signin_failed" });
  });

  it("refuses account_changed and changes nothing when the page's account is not the session's", async () => {
    const name = "end-others-wrong-account";
    await seedUser(name);
    const b = await seedUser(name, OTHER_EMAIL);
    const current = await signInAt(name, T0, { client: CLIENT });
    await signInAt(name, T0 + SECOND);
    valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: {} }, T0 + 2 * SECOND)));
    const before = await everything(name);
    expect(await endOthersAt(name, current.cookies, b, T0 + 3 * SECOND)).toEqual({ ok: false, code: "account_changed" });
    expect(await endOthersAt(name, current.cookies, "not-an-account", T0 + 3 * SECOND)).toEqual({ ok: false, code: "account_changed" });
    expect(await everything(name)).toEqual(before);
    expect((await infoAt(name, current.cookies, T0 + 4 * SECOND)).signedIn).toBe(true);
  });

  it("is not_signed_in, changing nothing, without a live presented session", async () => {
    const name = "end-others-not-signed-in";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    await signInAt(name, T0 + SECOND);
    const identifier = await identifierOf(name);
    const before = await everything(name);
    for (const presented of [{}, { [sessionCookieName(identifier)]: newSessionToken() }]) {
      expect(await endOthersAt(name, presented, a, T0 + 2 * SECOND)).toEqual({ ok: false, code: "not_signed_in" });
    }
    expect(await endOthersAt(name, current.cookies, a, T0 + IDLE_LIMIT_MS)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await everything(name)).toEqual(before);
  });

  it("ends a session never used after its sign-in", async () => {
    const name = "end-others-orphaned";
    const a = await seedUser(name);
    const orphan = await seedSession(name, a, { signedInAt: T0 }, CLIENT);
    const current = await signInAt(name, T0 + HOUR);
    expect(valueOf(await endOthersAt(name, current.cookies, a, T0 + 2 * HOUR)).sessionsEnded).toBe(1);
    expect(await sessionRow(name, orphan.hash)).toBeNull();
    expect(await orphanedDetails(name)).toEqual([]);
  });

  it("answers 0 when there is no other session, and still rotates the presented one", async () => {
    const name = "end-others-alone";
    const a = await seedUser(name);
    const current = await signInAt(name, T0, { client: CLIENT });
    const ended = valueOf(await endOthersAt(name, current.cookies, a, T0 + SECOND));
    expect(ended.sessionsEnded).toBe(0);
    expect(ended.sessionToken).not.toBe(current.done.sessionToken);
    expect(await sessionRow(name, current.hash)).toBeNull();
  });
});

describe("the current session's token rotation (D-7, finding 4)", () => {
  it("refuses the old cookie; the new one is live with the same sign-in, last use and expiry, and the details move to the new hash", async () => {
    const name = "rotation";
    const a = await seedUser(name);
    const current = await signInAt(name, T0, { client: CLIENT });
    expect((await recordUseAt(name, current.cookies, T0 + HOUR)).live).toBe(true);
    const before = (await sessionRow(name, current.hash))!;
    const details = await detailsOf(name, current.hash);
    const ended = valueOf(await endOthersAt(name, current.cookies, a, T0 + 2 * HOUR));
    const newHash = await sessionTokenHash(ended.sessionToken);
    expect(newHash).not.toBe(current.hash);
    expect(await sessionRow(name, current.hash)).toBeNull();
    expect(await sessionRow(name, newHash)).toEqual(before);
    expect(before).toMatchObject({ signed_in_at: T0, last_used_at: T0 + HOUR, expires_at: T0 + SESSION_MAX_AGE_MS });
    expect(await detailsOf(name, newHash)).toEqual(details);
    expect(await detailsOf(name, current.hash)).toBeNull();
    expect(await orphanedDetails(name)).toEqual([]);
    const newCookies = { [sessionCookieName(ended.identifier)]: ended.sessionToken };
    expect((await infoAt(name, current.cookies, T0 + 2 * HOUR + SECOND)).signedIn).toBe(false);
    expect(await infoAt(name, newCookies, T0 + 2 * HOUR + SECOND)).toMatchObject({ signedIn: true, account: { id: a }, signedInAt: new Date(T0).toISOString() });
  });

  it("decides with the deciding clock, read once after its cryptography, and dates the tombstone from it", async () => {
    const name = "rotation-deciding-clock";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    let readings = 0;
    // The request's time is before the idle limit; the deciding time is at it: refused, nothing written.
    const before = await everything(name);
    expect(await endOthersAt(name, current.cookies, a, T0 + IDLE_LIMIT_MS - 1, () => ((readings += 1), T0 + IDLE_LIMIT_MS))).toEqual({ ok: false, code: "not_signed_in" });
    expect(readings).toBe(1);
    expect(await everything(name)).toEqual(before);
    valueOf(await endOthersAt(name, current.cookies, a, T0 + HOUR, () => T0 + HOUR + 5));
    expect(await rotationOf(name, current.hash)).toBe(T0 + HOUR + 5 + SESSION_ROTATION_TTL_MS);
    // A deciding time before the request's is never used.
    const other = await signInAt(name, T0 + 2 * HOUR);
    valueOf(await endOthersAt(name, other.cookies, a, T0 + 3 * HOUR, () => T0));
    expect(await rotationOf(name, other.hash)).toBe(T0 + 3 * HOUR + SESSION_ROTATION_TTL_MS);
  });

  it("is an operation of the installation object, on the live clock, as accountSessions is", async () => {
    const name = "rotation-operation";
    const a = await seedUser(name);
    const current = await signInAt(name, Date.now());
    const listed = await callObject(env.INSTALLATION, idFor(name), "accountSessions", { gate: gateInputFor("account", current.cookies) });
    expect(listed.ok && (listed.value as { sessions: unknown[] }).sessions).toHaveLength(1);
    const ended = await callObject(env.INSTALLATION, idFor(name), "endOtherSessions", { gate: gateInputFor("signOutOthers", current.cookies, { account: a }) });
    expect(ended.ok && (ended.value as { sessionsEnded: number }).sessionsEnded).toBe(0);
    const replayed = await callObject(env.INSTALLATION, idFor(name), "endOtherSessions", { gate: gateInputFor("signOutOthers", current.cookies, { account: a }) });
    expect(replayed.ok ? null : replayed.body.error.code).toBe("not_signed_in");
    const until = (await rotationOf(name, current.hash))!;
    expect(until - Date.now()).toBeGreaterThan(0);
    expect(until - Date.now()).toBeLessThanOrEqual(SESSION_ROTATION_TTL_MS);
    // Another account's identifier, through the object: a 409 with the wording's message (review round 1).
    const b = await seedUser(name, OTHER_EMAIL);
    if (!ended.ok) throw new Error("expected the end to succeed");
    const rotated = ended.value as { identifier: string; sessionToken: string };
    const changed = await callObject(env.INSTALLATION, idFor(name), "endOtherSessions", {
      gate: gateInputFor("signOutOthers", { [sessionCookieName(rotated.identifier)]: rotated.sessionToken }, { account: b }),
    });
    expect(changed.ok ? null : { status: changed.status, body: changed.body }).toEqual({
      status: 409,
      body: { error: { code: "account_changed", message: REFUSALS.account_changed.message } },
    });
  });

  it("refuses an input that is not one: no account, an empty or over-long one, or an unknown field (review round 1)", async () => {
    const name = "inputs";
    const a = await seedUser(name);
    const current = await signInAt(name, Date.now());
    const call = (operation: string, input: unknown) => callObject(env.INSTALLATION, idFor(name), operation, input);
    // Story 1.8 (spec 5): the account is the gate input's page binding; story 1.6's cookies input is
    // no longer one.
    const gate = gateInputFor("signOutOthers", current.cookies, { account: a });
    const inputs = [
      { cookies: current.cookies, accountId: a },
      { gate: { ...gate, account: "" } },
      { gate: { ...gate, account: "x".repeat(101) } },
      { gate, extra: 1 },
    ];
    for (const input of inputs) {
      const result = await call("endOtherSessions", input);
      expect(result.ok ? null : result.body.error.code).toBe("invalid_input");
    }
    const listed = await call("accountSessions", { gate: gateInputFor("account", current.cookies), accountId: a });
    expect(listed.ok ? null : listed.body.error.code).toBe("invalid_input");
    expect(await sessionRow(name, current.hash)).not.toBeNull();
  });
});

describe("the rotation helpers' guards (review round 1)", () => {
  it("refuse, writing nothing, to rotate a hash with no session or to keep a session of another account", async () => {
    const name = "rotation-guards";
    await seedUser(name);
    const b = await seedUser(name, OTHER_EMAIL);
    const current = await signInAt(name, T0);
    await signInAt(name, T0 + SECOND);
    const before = await everything(name);
    const run = (step: (instance: Installation) => unknown) =>
      runInDurableObject(stubFor(name), (instance: Installation, state) => {
        try {
          state.storage.transactionSync(() => step(instance));
          return "ran";
        } catch (error) {
          return (error as Error).message;
        }
      });
    expect(await run((i) => i.signIn.rotateSession("0".repeat(64), "1".repeat(64), T0 + 2 * SECOND))).toMatch(/no session/);
    expect(await run((i) => i.signIn.endOthersAndRotate(b, current.hash, "1".repeat(64), T0 + 2 * SECOND))).toMatch(/not the account/);
    expect(await everything(name)).toEqual(before);
  });
});

describe("the session_rotations tombstone (collision C1 as ruled)", () => {
  it("is a sign-in table holding hashes and times only, never a raw token", async () => {
    expect(SIGNIN_TABLES).toContain(SESSION_ROTATIONS_TABLE);
    expect(SESSION_ROTATION_TTL_MS).toBe(60_000);
    const name = "tombstone-no-token";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    const ended = valueOf(await endOthersAt(name, current.cookies, a, T0 + SECOND));
    const rows = await sql<Record<string, SqlStorageValue>>(name, `SELECT * FROM ${SESSION_ROTATIONS_TABLE}`);
    // The successor's hash too (Kevin's decision of 2026-11-28 on pull request 14's review round 1,
    // finding 1): a hash, never a token.
    expect(rows).toEqual([{ old_hash: current.hash, until: T0 + SECOND + SESSION_ROTATION_TTL_MS, new_hash: await sessionTokenHash(ended.sessionToken) }]);
    const text = JSON.stringify(rows);
    expect(text).not.toContain(current.done.sessionToken);
    expect(text).not.toContain(ended.sessionToken);
  });

  it("the session read on a rotated-away hash answers signed out without clearing until 60 s after the rotation, and clears from then (C1 test 1)", async () => {
    const name = "tombstone-read";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    const t = T0 + HOUR;
    valueOf(await endOthersAt(name, current.cookies, a, t));
    expect(await infoAt(name, current.cookies, t)).toMatchObject({ signedIn: false, clearSession: false });
    expect(await infoAt(name, current.cookies, t + 59_999)).toMatchObject({ signedIn: false, clearSession: false });
    expect(await infoAt(name, current.cookies, t + 60_000)).toMatchObject({ signedIn: false, clearSession: true });
    // Another dead cookie is still cleared at once.
    expect(await infoAt(name, { [sessionCookieName(await identifierOf(name))]: newSessionToken() }, t + SECOND)).toMatchObject({ signedIn: false, clearSession: true });
  });

  it("every other operation treats a rotated-away hash within 60 s as a dead session: no use written, nothing listed, nothing ended (C1 test 1)", async () => {
    const name = "tombstone-other-operations";
    const a = await seedUser(name);
    const key = newDeploymentKey();
    const current = await signInAt(name, T0, { client: CLIENT });
    const t = T0 + HOUR;
    const ended = valueOf(await endOthersAt(name, current.cookies, a, t));
    const newCookies = { [sessionCookieName(ended.identifier)]: ended.sessionToken };
    const before = await everything(name);
    const within = t + 30 * SECOND;
    expect(await recordUseAt(name, current.cookies, within)).toEqual({ identifier: ended.identifier, live: false });
    expect(await listAt(name, current.cookies, within)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await endOthersAt(name, current.cookies, a, within)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await inObject(name, (i) => i.twoStep.twoStepState(twoStepStateInput.parse({ gate: gateInputFor("twoStepState", current.cookies), deploymentKey: key }), TWO_STEP_ROUTES.twoStepState, within))).toEqual({
      ok: false,
      code: "not_signed_in",
    });
    // No use written, no session or details row for the old hash, and the new session untouched.
    expect(await everything(name)).toEqual(before);
    expect(await sessionRow(name, current.hash)).toBeNull();
    expect(await detailsOf(name, current.hash)).toBeNull();
    expect(valueOf(await listAt(name, newCookies, within)).sessions).toHaveLength(1);
  });

  it("is written for the presented session a sign-in completion replaces, 60 s after its deciding time", async () => {
    const name = "tombstone-completion";
    await seedUser(name);
    const first = await signInAt(name, T0);
    await signInAt(name, T0 + MINUTE, { cookies: first.cookies, decidingClock: () => T0 + MINUTE + 7 });
    expect(await rotationOf(name, first.hash)).toBe(T0 + MINUTE + 7 + SESSION_ROTATION_TTL_MS);
    expect(await sessionRow(name, first.hash)).toBeNull();
    expect(await infoAt(name, first.cookies, T0 + MINUTE + 8)).toMatchObject({ signedIn: false, clearSession: false });
  });

  it("is written for the presented session an accepted invitation replaces", async () => {
    const name = "tombstone-accept";
    const accountId = await seedUser(name);
    const first = await signInAt(name, T0, { client: CLIENT });
    const created = valueOf(
      await inObject(name, (i) => i.invitations.createInvitation({ email: "pat@acme.test", name: "Pat Person", role: "standard", gate: gateInputFor("invite", first.cookies, { account: accountId }) }, INVITATION_ROUTES.createInvitation, T0 + SECOND)),
    );
    const passwordHash = { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: randomBase64(16), hash: randomBase64(32) };
    const input = acceptInvitationInput.parse({ secretHash: await invitationSecretHash(created.secret), name: "Pat Person", passwordHash, cookies: first.cookies });
    valueOf(await inObject(name, (i) => i.invitations.acceptInvitation(input, T0 + 2 * SECOND)));
    expect(await rotationOf(name, first.hash)).toBe(T0 + 2 * SECOND + SESSION_ROTATION_TTL_MS);
    expect(await orphanedDetails(name)).toEqual([]);
  });

  it("is written for the sessions a second step replaces: the one presented at the password step and the one presented at the second step", async () => {
    const name = "tombstone-second-step";
    const userId = await seedUser(name);
    const key = newDeploymentKey();
    const { secret } = await turnOnTwoStep(name, userId, key, T0);
    const atPassword = await seedSession(name, userId, { signedInAt: T0 }, CLIENT);
    const atSecond = await seedSession(name, userId, { signedInAt: T0 }, CLIENT);
    const pending = valueOf(await completed(name, EMAIL, T0 + 30 * SECOND, { cookies: atPassword.cookies }));
    if (pending.kind !== "pending") throw new Error("expected a pending sign-in");
    const cookies = { ...atSecond.cookies, [pendingCookieName(pending.identifier)]: pending.pendingToken };
    const code = await totpAt(secret, stepAt(T0 + 30 * SECOND));
    const decideAt = T0 + 30 * SECOND + 9;
    valueOf(
      await inObject(name, (i) =>
        i.signIn.secondStep(secondStepOperationInput.parse({ cookies, address: ADDRESS, method: "code", code, deploymentKey: key, client: CLIENT }), T0 + 30 * SECOND, () => decideAt),
      ),
    );
    expect(await rotationOf(name, atPassword.hash)).toBe(decideAt + SESSION_ROTATION_TTL_MS);
    expect(await rotationOf(name, atSecond.hash)).toBe(decideAt + SESSION_ROTATION_TTL_MS);
    expect(await orphanedDetails(name)).toEqual([]);
  });

  it("written again for a hash that already has one adds a row naming the new successor, the later time is kept, and the sign-in succeeds (review round 1; finding 1's review)", async () => {
    const name = "tombstone-twice";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    const t = T0 + SECOND;
    const rotated = valueOf(await endOthersAt(name, current.cookies, a, t));
    const rotatedHash = await sessionTokenHash(rotated.sessionToken);
    expect(await rotationOf(name, current.hash)).toBe(t + SESSION_ROTATION_TTL_MS);
    // A sign-in in another tab still holding the rotated-away cookie completes 10 seconds later.
    const later = t + 10 * SECOND;
    const signedIn = valueOf(await completed(name, EMAIL, later, { cookies: current.cookies }));
    if (signedIn.kind !== "signedIn") throw new Error("expected a session");
    const signedInHash = await sessionTokenHash(signedIn.sessionToken);
    const rowsOf = () => sql<Record<string, SqlStorageValue>>(name, `SELECT * FROM ${SESSION_ROTATIONS_TABLE} WHERE old_hash = ? ORDER BY until, new_hash`, current.hash);
    // One row per successor: the rotation's and the sign-in's (finding 1's review).
    expect(await rowsOf()).toEqual([
      { old_hash: current.hash, until: t + SESSION_ROTATION_TTL_MS, new_hash: rotatedHash },
      { old_hash: current.hash, until: later + SESSION_ROTATION_TTL_MS, new_hash: signedInHash },
    ]);
    // The same pair written again at an earlier time never shortens its row (the private upsert,
    // reached directly: no caller writes the same pair twice).
    await runInDurableObject(stubFor(name), (instance: Installation, state) =>
      state.storage.transactionSync(() =>
        (instance.signIn as unknown as { replaceSession(oldHash: string, now: number, successorHash: string): void }).replaceSession(current.hash, t, signedInHash),
      ),
    );
    expect(await rowsOf()).toHaveLength(2);
    expect(await rotationOf(name, current.hash)).toBe(later + SESSION_ROTATION_TTL_MS);
  });

  it("is written for a presented cookie that names no stored session, so a read in flight on it does not clear the new cookie either", async () => {
    const name = "tombstone-dead-cookie";
    await seedUser(name);
    const token = newSessionToken();
    const cookies = { [sessionCookieName(await identifierOf(name))]: token };
    await signInAt(name, T0, { cookies });
    expect(await rotationOf(name, await sessionTokenHash(token))).toBe(T0 + SESSION_ROTATION_TTL_MS);
    expect(await infoAt(name, cookies, T0 + SECOND)).toMatchObject({ signedIn: false, clearSession: false });
    expect(await infoAt(name, cookies, T0 + SESSION_ROTATION_TTL_MS)).toMatchObject({ signedIn: false, clearSession: true });
  });

  it("is not written by a sign-in that presents no session", async () => {
    const name = "tombstone-none";
    await seedUser(name);
    await signInAt(name, T0);
    expect(await countOf(name, SESSION_ROTATIONS_TABLE)).toBe(0);
  });

  it("is deleted by the bounded prune at its time and not before", async () => {
    const name = "tombstone-prune";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    valueOf(await endOthersAt(name, current.cookies, a, T0 + SECOND));
    const until = (await rotationOf(name, current.hash))!;
    valueOf(await pruneAt(name, until - 1));
    expect(await rotationOf(name, current.hash)).toBe(until);
    valueOf(await pruneAt(name, until));
    expect(await rotationOf(name, current.hash)).toBeNull();
  });

  it("the prune of tombstones is bounded: one call removes at most PRUNE_BATCH", async () => {
    const name = "tombstone-prune-bounded";
    await seedUser(name);
    for (let n = 0; n < 25; n += 1) await sql(name, `INSERT INTO ${SESSION_ROTATIONS_TABLE} (old_hash, until, new_hash) VALUES (?, ?, ?)`, n.toString(16).padStart(64, "0"), T0 + n, "f".repeat(64));
    valueOf(await pruneAt(name, T0 + HOUR));
    expect(await countOf(name, SESSION_ROTATIONS_TABLE)).toBe(5);
  });
});

describe("account_changed (D-8)", () => {
  it("is a 409 with wording.md's message", () => {
    expect(REFUSALS.account_changed).toEqual({
      status: 409,
      message: "This page was showing a different account from the one now signed in. Nothing was changed.",
    });
  });
});

describe("a sign-out on a replaced or rotated-away cookie ends its successor (Kevin's decision of 2026-11-28; pull request 14, review round 1, finding 1)", () => {
  it("in the finding's order: the rotation commits, a sign-out presents the old token, and the late reply's cookie names no live session", async () => {
    const name = "successor-rotation";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    const t = T0 + HOUR;
    const rotated = valueOf(await endOthersAt(name, current.cookies, a, t));
    const late = cookieOf(rotated.identifier, rotated.sessionToken);
    expect((await infoAt(name, late, t + SECOND)).signedIn).toBe(true);
    // Another tab signs out with the cookie the browser still held.
    expect(await endSessionAt(name, current.cookies, t + 2 * SECOND)).toEqual({ identifier: rotated.identifier, ended: true });
    // The rotation's reply, arriving now, sets a cookie for a session that is gone.
    expect(await infoAt(name, late, t + 3 * SECOND)).toMatchObject({ signedIn: false, clearSession: true });
    expect(await sessionRow(name, await sessionTokenHash(rotated.sessionToken))).toBeNull();
    expect(await detailsOf(name, await sessionTokenHash(rotated.sessionToken))).toBeNull();
  });

  it("at or after the tombstone's until (60 s after the rotation) the sign-out no longer reaches the successor; the deciding clock decides", async () => {
    const name = "successor-after-until";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    const t = T0 + HOUR;
    const rotated = valueOf(await endOthersAt(name, current.cookies, a, t));
    const late = cookieOf(rotated.identifier, rotated.sessionToken);
    expect(await endSessionAt(name, current.cookies, t + SESSION_ROTATION_TTL_MS)).toEqual({ identifier: rotated.identifier, ended: false });
    expect((await infoAt(name, late, t + SESSION_ROTATION_TTL_MS + SECOND)).signedIn).toBe(true);
    // A second rotation; its tombstone decided by the deciding clock, read after the hash, never
    // earlier than the request's time.
    const u = t + 2 * MINUTE;
    const again = valueOf(await endOthersAt(name, late, a, u));
    const lateAgain = cookieOf(again.identifier, again.sessionToken);
    expect(await endSessionAt(name, late, u + SECOND, () => u + SESSION_ROTATION_TTL_MS)).toMatchObject({ ended: false });
    expect((await infoAt(name, lateAgain, u + 2 * SECOND)).signedIn).toBe(true);
    expect(await endSessionAt(name, late, u + SECOND, () => u - HOUR)).toMatchObject({ ended: true });
    expect((await infoAt(name, lateAgain, u + 2 * SECOND)).signedIn).toBe(false);
  });

  it("follows a chain of replacements up to 4 steps from the presented cookie, and no further", async () => {
    const rotations = async (name: string) => {
      const a = await seedUser(name);
      const first = await signInAt(name, T0);
      // Five rotations in a row, a second apart: c0 -> c1 -> c2 -> c3 -> c4 -> c5.
      const chain: Record<string, string>[] = [first.cookies];
      for (let n = 1; n <= 5; n += 1) {
        const rotated = valueOf(await endOthersAt(name, chain[n - 1]!, a, T0 + n * SECOND));
        chain.push(cookieOf(rotated.identifier, rotated.sessionToken));
      }
      return chain;
    };
    // From c1, c5 is 4 steps on: ended.
    const near = await rotations("successor-chain");
    expect(await endSessionAt("successor-chain", near[1]!, T0 + 6 * SECOND)).toMatchObject({ ended: true });
    expect((await infoAt("successor-chain", near[5]!, T0 + 7 * SECOND)).signedIn).toBe(false);
    // From c0, c5 is 5 steps on: past the bound, so it stays live.
    const far = await rotations("successor-chain-bound");
    expect(await endSessionAt("successor-chain-bound", far[0]!, T0 + 6 * SECOND)).toMatchObject({ ended: false });
    expect((await infoAt("successor-chain-bound", far[5]!, T0 + 7 * SECOND)).signedIn).toBe(true);
  });

  it("covers the replacements too: a sign-in that replaced the presented cookie, and a cookie that named no stored session", async () => {
    const name = "successor-sign-in";
    await seedUser(name);
    const first = await signInAt(name, T0);
    const replacing = await signInAt(name, T0 + MINUTE, { cookies: first.cookies });
    expect(await endSessionAt(name, first.cookies, T0 + MINUTE + SECOND)).toMatchObject({ ended: true });
    expect((await infoAt(name, replacing.cookies, T0 + MINUTE + 2 * SECOND)).signedIn).toBe(false);
    // A dead cookie the browser held when it signed in names that sign-in's session as its successor.
    const dead = { [sessionCookieName(await identifierOf(name))]: newSessionToken() };
    const after = await signInAt(name, T0 + 2 * MINUTE, { cookies: dead });
    expect(await endSessionAt(name, dead, T0 + 2 * MINUTE + SECOND)).toMatchObject({ ended: true });
    expect((await infoAt(name, after.cookies, T0 + 2 * MINUTE + 2 * SECOND)).signedIn).toBe(false);
  });

  it("is safe to repeat (the one retry after a bare reset): the second call ends nothing more and changes nothing", async () => {
    const name = "successor-repeat";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    const t = T0 + HOUR;
    valueOf(await endOthersAt(name, current.cookies, a, t));
    expect(await endSessionAt(name, current.cookies, t + SECOND)).toMatchObject({ ended: true });
    const before = await everything(name);
    expect(await endSessionAt(name, current.cookies, t + 2 * SECOND)).toMatchObject({ ended: false });
    expect(await everything(name)).toEqual(before);
  });

  it("only the sign-out reaches the successor: every other operation still treats the tombstoned token as dead, and the successor as untouched", async () => {
    const name = "successor-only-sign-out";
    const a = await seedUser(name);
    const key = newDeploymentKey();
    const current = await signInAt(name, T0, { client: CLIENT });
    const t = T0 + HOUR;
    const rotated = valueOf(await endOthersAt(name, current.cookies, a, t));
    const late = cookieOf(rotated.identifier, rotated.sessionToken);
    const within = t + 30 * SECOND;
    expect(await infoAt(name, current.cookies, within)).toMatchObject({ signedIn: false, clearSession: false });
    expect(await recordUseAt(name, current.cookies, within)).toMatchObject({ live: false });
    expect(await listAt(name, current.cookies, within)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await endOthersAt(name, current.cookies, a, within)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await inObject(name, (i) => i.twoStep.twoStepState(twoStepStateInput.parse({ gate: gateInputFor("twoStepState", current.cookies), deploymentKey: key }), TWO_STEP_ROUTES.twoStepState, within))).toEqual({
      ok: false,
      code: "not_signed_in",
    });
    expect((await infoAt(name, late, within)).signedIn).toBe(true);
    expect(valueOf(await listAt(name, late, within)).sessions).toHaveLength(1);
  });

  it("ends every successor of one cookie: a rotation and another tab's sign-in, both presenting it within the 60 s, are both ended (finding 1's review)", async () => {
    const name = "successor-fan-out";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    const t = T0 + HOUR;
    const rotated = valueOf(await endOthersAt(name, current.cookies, a, t));
    const rotatedCookie = cookieOf(rotated.identifier, rotated.sessionToken);
    // Another tab, still holding the rotated-away cookie, signs in 10 seconds later.
    const signedIn = await signInAt(name, t + 10 * SECOND, { cookies: current.cookies });
    expect((await infoAt(name, rotatedCookie, t + 11 * SECOND)).signedIn).toBe(true);
    expect((await infoAt(name, signedIn.cookies, t + 11 * SECOND)).signedIn).toBe(true);
    expect(await endSessionAt(name, current.cookies, t + 20 * SECOND)).toMatchObject({ ended: true });
    // Whichever reply the browser keeps last, it names no live session.
    expect((await infoAt(name, rotatedCookie, t + 21 * SECOND)).signedIn).toBe(false);
    expect((await infoAt(name, signedIn.cookies, t + 21 * SECOND)).signedIn).toBe(false);
    const before = await everything(name);
    expect(await endSessionAt(name, current.cookies, t + 22 * SECOND)).toMatchObject({ ended: false });
    expect(await everything(name)).toEqual(before);
  });

  it("covers the second step's replacements: a sign-out on the cookie presented at the password step, or at the second step, ends the session the second step started", async () => {
    for (const presented of ["atPassword", "atSecond"] as const) {
      const name = `successor-second-step-${presented}`;
      const userId = await seedUser(name);
      const key = newDeploymentKey();
      const { secret } = await turnOnTwoStep(name, userId, key, T0);
      const sessions = { atPassword: await seedSession(name, userId, { signedInAt: T0 }, CLIENT), atSecond: await seedSession(name, userId, { signedInAt: T0 }, CLIENT) };
      const pending = valueOf(await completed(name, EMAIL, T0 + 30 * SECOND, { cookies: sessions.atPassword.cookies }));
      if (pending.kind !== "pending") throw new Error("expected a pending sign-in");
      const cookies = { ...sessions.atSecond.cookies, [pendingCookieName(pending.identifier)]: pending.pendingToken };
      const code = await totpAt(secret, stepAt(T0 + 30 * SECOND));
      const done = valueOf(
        await inObject(name, (i) => i.signIn.secondStep(secondStepOperationInput.parse({ cookies, address: ADDRESS, method: "code", code, deploymentKey: key, client: CLIENT }), T0 + 30 * SECOND)),
      );
      if (done.kind !== "signedIn") throw new Error("expected a session");
      const started = cookieOf(done.identifier, done.sessionToken);
      expect((await infoAt(name, started, T0 + 31 * SECOND)).signedIn).toBe(true);
      expect(await endSessionAt(name, sessions[presented].cookies, T0 + 40 * SECOND)).toMatchObject({ ended: true });
      expect((await infoAt(name, started, T0 + 41 * SECOND)).signedIn, presented).toBe(false);
    }
  });

  it("covers an accepted invitation: a sign-out on the cookie it replaced ends the new account's session, the same browser's", async () => {
    const name = "successor-accept";
    const accountId = await seedUser(name);
    const first = await signInAt(name, T0, { client: CLIENT });
    const created = valueOf(
      await inObject(name, (i) => i.invitations.createInvitation({ email: "pat@acme.test", name: "Pat Person", role: "standard", gate: gateInputFor("invite", first.cookies, { account: accountId }) }, INVITATION_ROUTES.createInvitation, T0 + SECOND)),
    );
    const passwordHash = { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: randomBase64(16), hash: randomBase64(32) };
    const input = acceptInvitationInput.parse({ secretHash: await invitationSecretHash(created.secret), name: "Pat Person", passwordHash, cookies: first.cookies });
    const accepted = valueOf(await inObject(name, (i) => i.invitations.acceptInvitation(input, T0 + 2 * SECOND)));
    const patCookie = cookieOf(accepted.identifier, accepted.sessionToken);
    expect((await infoAt(name, patCookie, T0 + 3 * SECOND)).signedIn).toBe(true);
    expect(await endSessionAt(name, first.cookies, T0 + 4 * SECOND)).toMatchObject({ ended: true });
    expect((await infoAt(name, patCookie, T0 + 5 * SECOND)).signedIn).toBe(false);
  });
});

describe("a sign-out cancels the sign-ins in flight on the browser's cookie (pull request 14, review round 2, finding 7; D-5's C1 as amended)", () => {
  it("a sign-in started before the sign-out cannot complete after it: its ticket is gone, it answers signin_failed and writes no session", async () => {
    const name = "late-sign-in";
    await seedUser(name);
    const current = await signInAt(name, T0);
    const attempt = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: current.cookies }, T0 + MINUTE)));
    expect(await countOf(name, TICKETS_TABLE)).toBe(1);
    expect(await endSessionAt(name, current.cookies, T0 + MINUTE + SECOND)).toMatchObject({ ended: true });
    expect(await countOf(name, TICKETS_TABLE)).toBe(0);
    const sessionsBefore = await countOf(name, SESSIONS_TABLE);
    expect(await inObject(name, (i) => i.signIn.complete(attempt.ticket, "success", T0 + MINUTE + 2 * SECOND))).toEqual({ ok: false, code: "signin_failed" });
    expect(await countOf(name, SESSIONS_TABLE)).toBe(sessionsBefore);
    // A known limit (D-5's C1 as amended): the late attempt stays counted, as one failure.
    expect(valueOf(await inObject(name, (i) => i.signIn.counts())).byEmail.map((row) => row.failures)).toEqual([1]);
  });

  it("a second step whose password step presented the cookie cannot complete after the sign-out: its pending sign-in is gone, it answers second_step_expired", async () => {
    const name = "late-second-step";
    const userId = await seedUser(name);
    const key = newDeploymentKey();
    const { secret } = await turnOnTwoStep(name, userId, key, T0);
    const session = await seedSession(name, userId, { signedInAt: T0 }, CLIENT);
    const pending = valueOf(await completed(name, EMAIL, T0 + 30 * SECOND, { cookies: session.cookies }));
    if (pending.kind !== "pending") throw new Error("expected a pending sign-in");
    expect(await countOf(name, PENDING_TABLE)).toBe(1);
    expect(await endSessionAt(name, session.cookies, T0 + 31 * SECOND)).toMatchObject({ ended: true });
    expect(await countOf(name, PENDING_TABLE)).toBe(0);
    const cookies = { ...session.cookies, [pendingCookieName(pending.identifier)]: pending.pendingToken };
    const code = await totpAt(secret, stepAt(T0 + 30 * SECOND));
    const sessionsBefore = await countOf(name, SESSIONS_TABLE);
    expect(
      await inObject(name, (i) =>
        i.signIn.secondStep(secondStepOperationInput.parse({ cookies, address: ADDRESS, method: "code", code, deploymentKey: key, client: CLIENT }), T0 + 32 * SECOND),
      ),
    ).toEqual({ ok: false, code: "second_step_expired" });
    expect(await countOf(name, SESSIONS_TABLE)).toBe(sessionsBefore);
  });

  it("reaches the sign-ins bound to every cookie the sign-out reaches: the presented one when it was replaced, and the successor it ends", async () => {
    const name = "late-sign-in-chain";
    const a = await seedUser(name);
    const current = await signInAt(name, T0);
    const t = T0 + HOUR;
    // The rotation, then a sign-in sent on the rotated-away cookie (the presented one) and one on the
    // rotated cookie (the successor the walk ends).
    const rotated = valueOf(await endOthersAt(name, current.cookies, a, t + SECOND));
    const onOldAgain = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: current.cookies }, t + 2 * SECOND)));
    const onRotated = valueOf(
      await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: cookieOf(rotated.identifier, rotated.sessionToken) }, t + 3 * SECOND)),
    );
    expect(await countOf(name, TICKETS_TABLE)).toBe(2);
    expect(await endSessionAt(name, current.cookies, t + 4 * SECOND)).toMatchObject({ ended: true });
    expect(await countOf(name, TICKETS_TABLE)).toBe(0);
    for (const ticket of [onOldAgain.ticket, onRotated.ticket]) {
      expect(await inObject(name, (i) => i.signIn.complete(ticket, "success", t + 5 * SECOND))).toEqual({ ok: false, code: "signin_failed" });
    }
  });

  it("two sign-ins in flight on one cookie: the first completes, and a sign-out on the cookie it set cancels the second, bound to the cookie it replaced (finding 7's review)", async () => {
    const name = "late-sign-in-predecessor";
    await seedUser(name);
    const first = await signInAt(name, T0);
    const one = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: first.cookies }, T0 + MINUTE)));
    const two = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: first.cookies }, T0 + MINUTE)));
    const done = valueOf(await inObject(name, (i) => i.signIn.complete(one.ticket, "success", T0 + MINUTE + SECOND)));
    if (done.kind !== "signedIn") throw new Error("expected a session");
    const set = cookieOf(done.identifier, done.sessionToken);
    expect(await endSessionAt(name, set, T0 + MINUTE + 2 * SECOND)).toMatchObject({ ended: true });
    expect(await inObject(name, (i) => i.signIn.complete(two.ticket, "success", T0 + MINUTE + 3 * SECOND))).toEqual({ ok: false, code: "signin_failed" });
  });

  it("the pending sign-in of the pending cookie the browser presents goes too, whatever cookie its password step presented (finding 7's review)", async () => {
    const name = "late-second-step-other-cookie";
    const userId = await seedUser(name);
    const key = newDeploymentKey();
    const { secret } = await turnOnTwoStep(name, userId, key, T0);
    const atPassword = await seedSession(name, userId, { signedInAt: T0 }, CLIENT);
    const now = await seedSession(name, userId, { signedInAt: T0 }, CLIENT);
    const pending = valueOf(await completed(name, EMAIL, T0 + 30 * SECOND, { cookies: atPassword.cookies }));
    if (pending.kind !== "pending") throw new Error("expected a pending sign-in");
    const cookies = { ...now.cookies, [pendingCookieName(pending.identifier)]: pending.pendingToken };
    expect(await endSessionAt(name, cookies, T0 + 31 * SECOND)).toMatchObject({ ended: true });
    expect(await countOf(name, PENDING_TABLE)).toBe(0);
    const code = await totpAt(secret, stepAt(T0 + 30 * SECOND));
    expect(
      await inObject(name, (i) =>
        i.signIn.secondStep(secondStepOperationInput.parse({ cookies, address: ADDRESS, method: "code", code, deploymentKey: key, client: CLIENT }), T0 + 32 * SECOND),
      ),
    ).toEqual({ ok: false, code: "second_step_expired" });
  });

  it("leaves the sign-ins bound to other cookies, and a browser with no cookie, alone", async () => {
    const name = "late-sign-in-others";
    await seedUser(name);
    const mine = await signInAt(name, T0);
    const theirs = await signInAt(name, T0 + SECOND);
    const onTheirs = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: theirs.cookies }, T0 + MINUTE)));
    const bare = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: ADDRESS, cookies: {} }, T0 + MINUTE)));
    expect(await endSessionAt(name, mine.cookies, T0 + MINUTE + SECOND)).toMatchObject({ ended: true });
    expect(await countOf(name, TICKETS_TABLE)).toBe(2);
    expect(valueOf(await inObject(name, (i) => i.signIn.complete(onTheirs.ticket, "success", T0 + MINUTE + 2 * SECOND))).kind).toBe("signedIn");
    expect(valueOf(await inObject(name, (i) => i.signIn.complete(bare.ticket, "success", T0 + MINUTE + 2 * SECOND))).kind).toBe("signedIn");
  });
});

describe("a sign-out from a browser with no well-formed session cookie still cancels its pending sign-in (pull request 14, review round 3)", () => {
  // "Back to sign in" with a second step in flight, or the page going then, sends the sign-out
  // while the browser holds only its pending cookie (SignInPage.jsx, `endAbandonedSession`).
  for (const [label, sessionCookie] of [
    ["only a pending cookie", undefined],
    ["a malformed session cookie beside the pending one", "not-a-session-token"],
  ] as const) {
    it(`with ${label}: the sign-out answers ended: false, its pending sign-in is gone, and the second step then answers second_step_expired and writes no session`, async () => {
      const name = `pending-only-${sessionCookie === undefined ? "absent" : "malformed"}`;
      const userId = await seedUser(name);
      const key = newDeploymentKey();
      const { secret } = await turnOnTwoStep(name, userId, key, T0);
      const pending = valueOf(await completed(name, EMAIL, T0 + 30 * SECOND));
      if (pending.kind !== "pending") throw new Error("expected a pending sign-in");
      const cookies: Record<string, string> = { [pendingCookieName(pending.identifier)]: pending.pendingToken };
      if (sessionCookie !== undefined) cookies[sessionCookieName(pending.identifier)] = sessionCookie;
      expect(await countOf(name, PENDING_TABLE)).toBe(1);
      expect(await endSessionAt(name, cookies, T0 + 31 * SECOND)).toEqual({ identifier: pending.identifier, ended: false });
      expect(await countOf(name, PENDING_TABLE)).toBe(0);
      const code = await totpAt(secret, stepAt(T0 + 30 * SECOND));
      const sessionsBefore = await countOf(name, SESSIONS_TABLE);
      expect(
        await inObject(name, (i) =>
          i.signIn.secondStep(secondStepOperationInput.parse({ cookies, address: ADDRESS, method: "code", code, deploymentKey: key, client: CLIENT }), T0 + 32 * SECOND),
        ),
      ).toEqual({ ok: false, code: "second_step_expired" });
      expect(await countOf(name, SESSIONS_TABLE)).toBe(sessionsBefore);
    });
  }

  it("leaves another browser's pending sign-in alone, and a sign-out with no cookie at all changes nothing", async () => {
    const name = "pending-only-others";
    const userId = await seedUser(name);
    const key = newDeploymentKey();
    await turnOnTwoStep(name, userId, key, T0);
    const mine = valueOf(await completed(name, EMAIL, T0 + 30 * SECOND));
    const theirs = valueOf(await completed(name, EMAIL, T0 + 30 * SECOND));
    if (mine.kind !== "pending" || theirs.kind !== "pending") throw new Error("expected pending sign-ins");
    expect(await countOf(name, PENDING_TABLE)).toBe(2);
    expect(await endSessionAt(name, {}, T0 + 31 * SECOND)).toMatchObject({ ended: false });
    expect(await countOf(name, PENDING_TABLE)).toBe(2);
    expect(await endSessionAt(name, { [pendingCookieName(mine.identifier)]: mine.pendingToken }, T0 + 31 * SECOND)).toMatchObject({ ended: false });
    expect(await countOf(name, PENDING_TABLE)).toBe(1);
    expect(await countOf(name, PENDING_TABLE, "token_hash = ?", await sessionTokenHash(theirs.pendingToken))).toBe(1);
    // A malformed pending cookie names nothing, and deletes nothing.
    expect(await endSessionAt(name, { [pendingCookieName(mine.identifier)]: "not-a-pending-token" }, T0 + 31 * SECOND)).toMatchObject({ ended: false });
    expect(await countOf(name, PENDING_TABLE)).toBe(1);
  });

  it("a second step past its cryptography when the sign-out's delete lands decides on the deleted row: second_step_expired, no session (the round's review)", async () => {
    const name = "pending-only-interleaved";
    const userId = await seedUser(name);
    const key = newDeploymentKey();
    const { secret } = await turnOnTwoStep(name, userId, key, T0);
    const pending = valueOf(await completed(name, EMAIL, T0 + 30 * SECOND));
    if (pending.kind !== "pending") throw new Error("expected a pending sign-in");
    const cookies = { [pendingCookieName(pending.identifier)]: pending.pendingToken };
    const pendingHash = await sessionTokenHash(pending.pendingToken);
    const code = await totpAt(secret, stepAt(T0 + 30 * SECOND));
    const sessionsBefore = await countOf(name, SESSIONS_TABLE);
    // The deciding clock is read after the second step's awaits and before its deciding step: the
    // sign-out's one delete (the early path's statement) lands there.
    // The object's storage as the `sql` helper reaches it (`runInDurableObject`'s state).
    const outcome = await runInDurableObject(stubFor(name), (i: Installation, state) =>
      refusedOr(() =>
        i.signIn.secondStep(
          secondStepOperationInput.parse({ cookies, address: ADDRESS, method: "code", code, deploymentKey: key, client: CLIENT }),
          T0 + 32 * SECOND,
          () => {
            state.storage.sql.exec(`DELETE FROM ${PENDING_TABLE} WHERE token_hash = ?`, pendingHash);
            return T0 + 32 * SECOND;
          },
        ),
      ),
    );
    expect(outcome).toEqual({ ok: false, code: "second_step_expired" });
    expect(await countOf(name, SESSIONS_TABLE)).toBe(sessionsBefore);
  });
});
