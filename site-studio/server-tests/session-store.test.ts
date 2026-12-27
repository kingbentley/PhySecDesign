import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { canonicalAddress, sessionPlace } from "../server/api/clientAddress";
import { deviceLabel } from "../server/auth/device";
import { toBase64 } from "../server/auth/password";
import { newSessionToken, pendingCookieName, sessionCookieName, sessionTokenHash } from "../server/auth/session";
import { stepAt, totpAt } from "../server/auth/totp";
import { ACCOUNT_ROUTES, TWO_STEP_ROUTES, INVITATION_ROUTES, type Installation } from "../server/installation/Installation";
import { acceptInvitationInput, invitationSecretHash } from "../server/installation/invitationStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import {
  PRUNE_BATCH,
  recordUseInput,
  secondStepOperationInput,
  SESSION_DETAILS_TABLE,
  SESSIONS_TABLE,
  SIGNIN_TABLES,
  sessionClientField,
  type SignInCompleted,
  type SignInCompletion,
} from "../server/installation/signInStore";
import { accountCheckInput, confirmTwoStepInput, startTwoStepInput, twoStepStateInput } from "../server/installation/twoStepStore";
import { callObject } from "../server/objects/call";
import { IDLE_LIMIT_MS, SESSION_MAX_AGE_MS } from "../shared/signin";
import { base32Decode } from "../shared/twoStep";
import { gateInputFor } from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// Sessions in the installation object for story 1.6, spec 2a (D-1 store side, D-2, D-3, D-4 store
// side): the 24-hour idle limit beside the 30-day limit, recording use, the `session_details` rows
// written with each new session and upserted by use, the one delete helper on every delete path,
// the idle prune, the bounded orphan sweep, and the address and place rules. Every key, secret,
// code and token is made at run time.

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// A 30-second step boundary, for the two-step rows.
const T0 = Date.UTC(2026, 10, 26, 12, 0, 0);
const ADDRESS = "198.51.100.40";
const EMAIL = "dana@acme.test";
const CLIENT = { device: "Firefox on Linux", address: "192.0.2.1", city: "Leeds", country: "GB" };

function idFor(name: string) {
  return env.INSTALLATION.idFromName(`session-store:${name}`);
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
function completed(name: string, email: string, now: number, options: { cookies?: Record<string, string>; client?: Client } = {}) {
  return inObject<SignInCompletion>(name, async (i) => {
    const attempt = await i.signIn.attempt({ email, address: ADDRESS, cookies: options.cookies ?? {} }, now);
    return i.signIn.complete(attempt.ticket, "success", now, undefined, options.client === undefined ? null : sessionClientField.parse(options.client));
  });
}

/** Signs in at `now`; answers the completion, the browser's session cookie and the session's hash. */
async function signInAt(name: string, now: number, options: { email?: string; cookies?: Record<string, string>; client?: Client } = {}) {
  const done = valueOf(await completed(name, options.email ?? EMAIL, now, options));
  if (done.kind !== "signedIn") throw new Error("expected a session");
  return { done, cookies: { [sessionCookieName(done.identifier)]: done.sessionToken }, hash: await sessionTokenHash(done.sessionToken) };
}

/** Stores a session straight in the sessions table, as one made before story 1.6 (no details row). */
async function olderSession(name: string, userId: string, signedInAt = T0) {
  const token = newSessionToken();
  const hash = await sessionTokenHash(token);
  await sql(
    name,
    `INSERT INTO ${SESSIONS_TABLE} (token_hash, user_id, signed_in_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
    hash,
    userId,
    signedInAt,
    signedInAt,
    signedInAt + SESSION_MAX_AGE_MS,
  );
  return { cookies: { [sessionCookieName(await identifierOf(name))]: token }, hash };
}

const useClient = (client: Partial<Client> = {}) => ({ address: "203.0.113.9", city: "York", country: "GB", ...client });

function recordUseAt(name: string, cookies: Record<string, string>, now: number, client: Partial<Client> = {}) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.recordUse(recordUseInput.parse({ cookies, client: useClient(client) }), now));
}

async function liveAt(name: string, cookies: Record<string, string>, now: number): Promise<boolean> {
  return runInDurableObject(stubFor(name), async (instance: Installation) => (await instance.signIn.sessionInfo(cookies, now)).signedIn);
}

async function infoAt(name: string, cookies: Record<string, string>, now: number) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.sessionInfo(cookies, now));
}

function liveAccountAt(name: string, hash: string, now: number) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.liveSessionAccount(hash, now));
}

async function lastUsedAt(name: string, hash: string): Promise<number | undefined> {
  return (await sql<{ last_used_at: number }>(name, `SELECT last_used_at FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, hash))[0]?.last_used_at;
}

async function detailsOf(name: string, hash: string) {
  return (await sql<Client & { token_hash: string }>(name, `SELECT device, address, city, country FROM ${SESSION_DETAILS_TABLE} WHERE token_hash = ?`, hash))[0] ?? null;
}

async function orphanedDetails(name: string): Promise<string[]> {
  return (
    await sql<{ token_hash: string }>(
      name,
      `SELECT token_hash FROM ${SESSION_DETAILS_TABLE} WHERE token_hash NOT IN (SELECT token_hash FROM ${SESSIONS_TABLE})`,
    )
  ).map((row) => row.token_hash);
}

/** An attempt for another email at `now`, which runs the sign-in store's prune and nothing else of note. */
function pruneAt(name: string, now: number) {
  return inObject(name, (i) => i.signIn.attempt({ email: "someone.else@acme.test", address: "unknown", cookies: {} }, now));
}

/** Records use of the session every 23 hours from `from` while before `until`; each must find it live. */
async function useEvery23Hours(name: string, cookies: Record<string, string>, from: number, until: number) {
  let last = from;
  for (let at = from + 23 * HOUR; at < until; at += 23 * HOUR) {
    expect((await recordUseAt(name, cookies, at)).live, `use at ${(at - from) / HOUR} h`).toBe(true);
    last = at;
  }
  return last;
}

describe("the idle limit (D-2; criteria 8, 18)", () => {
  it("is 24 hours", () => {
    expect(IDLE_LIMIT_MS).toBe(24 * 60 * 60_000);
  });

  it("a session last used at t is live at t + 24 h − 1 ms and refused at t + 24 h by sessionInfo, which flags the cookie for clearing", async () => {
    const name = "idle-boundary-read";
    await seedUser(name);
    const { cookies } = await signInAt(name, T0);
    expect(await liveAt(name, cookies, T0 + IDLE_LIMIT_MS - 1)).toBe(true);
    expect(await infoAt(name, cookies, T0 + IDLE_LIMIT_MS)).toMatchObject({ signedIn: false, clearSession: true });
  });

  it("a session last used at t is live at t + 24 h − 1 ms and refused at t + 24 h by liveSessionAccount", async () => {
    const name = "idle-boundary-account";
    const userId = await seedUser(name);
    const { hash } = await signInAt(name, T0);
    expect((await liveAccountAt(name, hash, T0 + IDLE_LIMIT_MS - 1))?.id).toBe(userId);
    expect(await liveAccountAt(name, hash, T0 + IDLE_LIMIT_MS)).toBeNull();
  });

  it("with uses at t and t + 30 s, the session is live at t + 24 h + 29 s and refused at t + 24 h + 30 s", async () => {
    const name = "idle-two-uses";
    await seedUser(name);
    const { cookies, hash } = await signInAt(name, T0);
    expect((await recordUseAt(name, cookies, T0 + 30 * SECOND)).live).toBe(true);
    expect(await liveAt(name, cookies, T0 + IDLE_LIMIT_MS + 29 * SECOND)).toBe(true);
    expect((await liveAccountAt(name, hash, T0 + IDLE_LIMIT_MS + 29 * SECOND)) !== null).toBe(true);
    expect(await liveAt(name, cookies, T0 + IDLE_LIMIT_MS + 30 * SECOND)).toBe(false);
    expect(await liveAccountAt(name, hash, T0 + IDLE_LIMIT_MS + 30 * SECOND)).toBeNull();
  });

  it("is inherited by the operations that find the account by its session (two-step state, an invitation)", async () => {
    const name = "idle-inherited";
    const accountId = await seedUser(name);
    const { cookies } = await signInAt(name, T0);
    const key = newDeploymentKey();
    const state = (now: number) => inObject(name, (i) => i.twoStep.twoStepState(twoStepStateInput.parse({ gate: gateInputFor("twoStepState", cookies), deploymentKey: key }), TWO_STEP_ROUTES.twoStepState, now));
    const invite = (now: number) =>
      inObject(name, (i) => i.invitations.createInvitation({ email: `p${now}@acme.test`, name: "Pat Person", role: "standard", gate: gateInputFor("invite", cookies, { account: accountId }) }, INVITATION_ROUTES.createInvitation, now));
    expect((await state(T0 + IDLE_LIMIT_MS - 1)).ok).toBe(true);
    expect((await invite(T0 + IDLE_LIMIT_MS - 1)).ok).toBe(true);
    expect(await state(T0 + IDLE_LIMIT_MS)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await invite(T0 + IDLE_LIMIT_MS)).toEqual({ ok: false, code: "not_signed_in" });
  });

  it("the session read and an invitation decide with the deciding clock, read once after their cryptography (review round 1)", async () => {
    const name = "idle-deciding-clock";
    const accountId = await seedUser(name);
    const { cookies } = await signInAt(name, T0);
    let readings = 0;
    const atLimit = () => (readings += 1, T0 + IDLE_LIMIT_MS);
    // The request's time is before the limit; the deciding time is at it.
    const info = await runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.sessionInfo(cookies, T0 + IDLE_LIMIT_MS - 1, atLimit));
    expect(info).toMatchObject({ signedIn: false, clearSession: true });
    expect(readings).toBe(1);
    const invited = await inObject(name, (i) =>
      i.invitations.createInvitation({ email: "pat.clock@acme.test", name: "Pat Person", role: "standard", gate: gateInputFor("invite", cookies, { account: accountId }) }, INVITATION_ROUTES.createInvitation, T0 + IDLE_LIMIT_MS - 1, atLimit),
    );
    expect(invited).toEqual({ ok: false, code: "not_signed_in" });
    expect(readings).toBe(2);
    expect(await sql(name, `SELECT 1 FROM invitations`)).toHaveLength(0);
    // A deciding time before the request's is never used.
    expect(await runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.sessionInfo(cookies, T0 + IDLE_LIMIT_MS, () => T0))).toMatchObject({
      signedIn: false,
    });
    expect(
      await inObject(name, (i) => i.invitations.createInvitation({ email: "pat.early@acme.test", name: "Pat Person", role: "standard", gate: gateInputFor("invite", cookies, { account: accountId }) }, INVITATION_ROUTES.createInvitation, T0 + IDLE_LIMIT_MS, () => T0)),
    ).toEqual({ ok: false, code: "not_signed_in" });
    // A session still live at the deciding time succeeds.
    const fresh = await signInAt(name, T0 + 2 * DAY);
    expect(await runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.sessionInfo(fresh.cookies, T0 + 2 * DAY, () => T0 + 2 * DAY + MINUTE))).toMatchObject({
      signedIn: true,
    });
    expect(
      (await inObject(name, (i) => i.invitations.createInvitation({ email: "pat.live@acme.test", name: "Pat Person", role: "standard", gate: gateInputFor("invite", fresh.cookies, { account: accountId }) }, INVITATION_ROUTES.createInvitation, T0 + 2 * DAY, () => T0 + 2 * DAY + MINUTE))).ok,
    ).toBe(true);
  });
});

describe("the 30-day limit with use (D-2; criteria 9, 19)", () => {
  it("a session used every 23 hours is live at 30 days − 1 ms and refused at 30 days after its sign-in", async () => {
    const name = "thirty-days-used";
    await seedUser(name);
    const { cookies, hash } = await signInAt(name, T0);
    const last = await useEvery23Hours(name, cookies, T0, T0 + SESSION_MAX_AGE_MS);
    expect(T0 + SESSION_MAX_AGE_MS - last).toBeLessThan(IDLE_LIMIT_MS);
    expect(await liveAt(name, cookies, T0 + SESSION_MAX_AGE_MS - 1)).toBe(true);
    expect(await liveAt(name, cookies, T0 + SESSION_MAX_AGE_MS)).toBe(false);
    expect(await liveAccountAt(name, hash, T0 + SESSION_MAX_AGE_MS)).toBeNull();
    // A use at 30 days does not extend it.
    expect((await recordUseAt(name, cookies, T0 + SESSION_MAX_AGE_MS)).live).toBe(false);
    expect(await lastUsedAt(name, hash)).toBe(last);
  });
});

describe("recording use (D-1 store side)", () => {
  it("moves last use on every call for a live session, never backward", async () => {
    const name = "use-moves";
    await seedUser(name);
    const { cookies, hash } = await signInAt(name, T0, { client: CLIENT });
    for (const at of [T0 + SECOND, T0 + SECOND + 1, T0 + 2 * SECOND]) {
      expect(await recordUseAt(name, cookies, at)).toEqual({ identifier: await identifierOf(name), live: true });
      expect(await lastUsedAt(name, hash)).toBe(at);
    }
    // Decided with an earlier time than the stored last use (two uses out of order): the later time is
    // kept, and so is that use's place (pull request 14, review round 1): the list never pairs the newer
    // time with the older use's address and place.
    expect(await detailsOf(name, hash)).toMatchObject({ address: "203.0.113.9", city: "York", country: "GB" });
    expect((await recordUseAt(name, cookies, T0 + SECOND, { address: "203.0.113.77", city: "Paris", country: "FR" })).live).toBe(true);
    expect(await lastUsedAt(name, hash)).toBe(T0 + 2 * SECOND);
    expect(await detailsOf(name, hash)).toEqual({ device: CLIENT.device, address: "203.0.113.9", city: "York", country: "GB" });
  });

  it("a use deciding at or after the stored last use replaces the place, also for a session made before story 1.6 with no details row (review round 1)", async () => {
    const name = "use-place-follows-newest";
    const userId = await seedUser(name);
    const { cookies, hash } = await signInAt(name, T0, { client: CLIENT });
    // At the stored time itself: replaced.
    expect((await recordUseAt(name, cookies, T0, { address: "203.0.113.20", city: "Bath", country: "GB" })).live).toBe(true);
    expect(await detailsOf(name, hash)).toEqual({ device: CLIENT.device, address: "203.0.113.20", city: "Bath", country: "GB" });
    expect((await recordUseAt(name, cookies, T0 + SECOND, { address: "203.0.113.21", city: "Paris", country: "FR" })).live).toBe(true);
    expect(await detailsOf(name, hash)).toEqual({ device: CLIENT.device, address: "203.0.113.21", city: "Paris", country: "FR" });
    // An older session: its first use writes its details row.
    const older = await olderSession(name, userId, T0);
    expect(await detailsOf(name, older.hash)).toBeNull();
    expect((await recordUseAt(name, older.cookies, T0 + SECOND)).live).toBe(true);
    expect(await detailsOf(name, older.hash)).toEqual({ device: null, address: "203.0.113.9", city: "York", country: "GB" });
    // An older session whose first recorded use decides before its stored last use still gets a
    // place, its time kept (review round 1's review layer).
    const early = await olderSession(name, userId, T0 + MINUTE);
    expect((await recordUseAt(name, early.cookies, T0 + SECOND)).live).toBe(true);
    expect(await lastUsedAt(name, early.hash)).toBe(T0 + MINUTE);
    expect(await detailsOf(name, early.hash)).toEqual({ device: null, address: "203.0.113.9", city: "York", country: "GB" });
  });

  it("decides with the deciding clock, read once after its cryptography", async () => {
    const name = "use-deciding-clock";
    await seedUser(name);
    const { cookies, hash } = await signInAt(name, T0);
    let readings = 0;
    // The request's time is before the limit; the deciding time is at it: refused, nothing written.
    const refused = await runInDurableObject(stubFor(name), (instance: Installation) =>
      instance.signIn.recordUse(recordUseInput.parse({ cookies, client: useClient() }), T0 + IDLE_LIMIT_MS - 1, () => (readings += 1, T0 + IDLE_LIMIT_MS)),
    );
    expect(refused.live).toBe(false);
    expect(readings).toBe(1);
    expect(await lastUsedAt(name, hash)).toBe(T0);
    // A deciding time before the request's is never used.
    const used = await runInDurableObject(stubFor(name), (instance: Installation) =>
      instance.signIn.recordUse(recordUseInput.parse({ cookies, client: useClient() }), T0 + MINUTE, () => T0),
    );
    expect(used.live).toBe(true);
    expect(await lastUsedAt(name, hash)).toBe(T0 + MINUTE);
  });

  it("never revives a session past the idle limit: nothing is written and it stays refused", async () => {
    const name = "use-never-revives";
    await seedUser(name);
    const { cookies, hash } = await signInAt(name, T0, { client: CLIENT });
    const detailsBefore = await detailsOf(name, hash);
    for (const at of [T0 + IDLE_LIMIT_MS, T0 + IDLE_LIMIT_MS + HOUR]) {
      expect((await recordUseAt(name, cookies, at, { address: "203.0.113.200" })).live).toBe(false);
      expect(await lastUsedAt(name, hash)).toBe(T0);
      expect(await detailsOf(name, hash)).toEqual(detailsBefore);
      expect(await infoAt(name, cookies, at)).toMatchObject({ signedIn: false, clearSession: true });
    }
  });

  it("answers not live, writing nothing, for an ended, unknown or absent session, or an inactive account", async () => {
    const name = "use-not-live";
    await seedUser(name);
    const { cookies } = await signInAt(name, T0);
    const identifier = await identifierOf(name);
    const everything = () => runInDurableObject(stubFor(name), (_instance, state) => SIGNIN_TABLES.map((table) => state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray()));
    const before = await everything();
    for (const presented of [{}, { [sessionCookieName(identifier)]: newSessionToken() }, { [sessionCookieName(identifier)]: "not a token" }]) {
      expect(await recordUseAt(name, presented, T0 + SECOND)).toEqual({ identifier, live: false });
    }
    await sql(name, `UPDATE ${USERS_TABLE} SET active = 0`);
    expect((await recordUseAt(name, cookies, T0 + SECOND)).live).toBe(false);
    expect(await everything()).toEqual(before);
  });

  it("reads do not count: the session read and the two-step state read leave last use as it was", async () => {
    const name = "reads-not-use";
    await seedUser(name);
    const { cookies, hash } = await signInAt(name, T0);
    const key = newDeploymentKey();
    await infoAt(name, cookies, T0 + HOUR);
    valueOf(await inObject(name, (i) => i.twoStep.twoStepState(twoStepStateInput.parse({ gate: gateInputFor("twoStepState", cookies), deploymentKey: key }), TWO_STEP_ROUTES.twoStepState, T0 + 2 * HOUR)));
    expect(await lastUsedAt(name, hash)).toBe(T0);
    expect(await liveAt(name, cookies, T0 + IDLE_LIMIT_MS)).toBe(false);
  });

  it("is an operation of the installation object, on the live clock", async () => {
    const name = "use-operation";
    await seedUser(name);
    const { cookies, hash } = await signInAt(name, Date.now());
    await sql(name, `UPDATE ${SESSIONS_TABLE} SET last_used_at = last_used_at - ?`, MINUTE);
    const before = (await lastUsedAt(name, hash))!;
    const result = await callObject(env.INSTALLATION, idFor(name), "recordUse", { cookies, client: useClient() });
    expect(result).toEqual({ ok: true, value: { identifier: await identifierOf(name), live: true } });
    expect((await lastUsedAt(name, hash))!).toBeGreaterThan(before);
    // The device is not the use's to set.
    const withDevice = await callObject(env.INSTALLATION, idFor(name), "recordUse", { cookies, client: { ...useClient(), device: "Chrome on Windows" } });
    expect(withDevice.ok ? null : withDevice.body.error.code).toBe("invalid_input");
  });
});

describe("session details (D-3, D-4)", () => {
  it("are in the sign-in tables, so the read-only checks cover them, with an index on last use for the idle prune", async () => {
    expect(SIGNIN_TABLES).toContain(SESSION_DETAILS_TABLE);
    const name = "details-table";
    const columns = await sql<{ name: string }>(name, `SELECT name FROM pragma_table_info('${SESSION_DETAILS_TABLE}') ORDER BY cid`);
    expect(columns.map((column) => column.name)).toEqual(["token_hash", "device", "address", "city", "country"]);
    const indexes = await sql<{ name: string }>(name, `SELECT name FROM pragma_index_list('${SESSIONS_TABLE}')`);
    const indexed = await Promise.all(
      indexes.map(async (index) => (await sql<{ name: string }>(name, `SELECT name FROM pragma_index_info('${index.name}')`)).map((column) => column.name).join(",")),
    );
    expect(indexed).toContain("last_used_at");
  });

  it("a sign-in with a client writes a details row with the device, canonical address and place", async () => {
    const name = "details-sign-in";
    await seedUser(name);
    const { hash } = await signInAt(name, T0, { client: { device: "Safari on iPhone", address: "2001:DB8:0:0:0:0:0:1%eth0", city: "Leeds", country: "GB" } });
    expect(await detailsOf(name, hash)).toEqual({ device: "Safari on iPhone", address: "2001:db8::1", city: "Leeds", country: "GB" });
  });

  it("a sign-in without a client still writes a details row, with nothing in it", async () => {
    const name = "details-no-client";
    await seedUser(name);
    const { hash } = await signInAt(name, T0);
    expect(await detailsOf(name, hash)).toEqual({ device: null, address: null, city: null, country: null });
  });

  it("the operations that write a session take the client in their input: completeSignIn and acceptInvitation", async () => {
    const name = "details-operations";
    const accountId = await seedUser(name);
    const call = (operation: string, input: unknown) => callObject(env.INSTALLATION, idFor(name), operation, input);
    const attempt = await call("signInAttempt", { email: EMAIL, address: ADDRESS, cookies: {} });
    if (!attempt.ok) throw new Error(attempt.body.error.code);
    const done = await call("completeSignIn", { ticket: (attempt.value as { ticket: string }).ticket, outcome: "success", client: CLIENT });
    if (!done.ok) throw new Error(done.body.error.code);
    const signedIn = done.value as SignInCompleted;
    expect(await detailsOf(name, await sessionTokenHash(signedIn.sessionToken))).toEqual(CLIENT);

    const cookies = { [sessionCookieName(signedIn.identifier)]: signedIn.sessionToken };
    const created = await call("createInvitation", { email: "pat@acme.test", name: "Pat Person", role: "standard", gate: gateInputFor("invite", cookies, { account: accountId }) });
    if (!created.ok) throw new Error(created.body.error.code);
    const passwordHash = { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: randomBase64(16), hash: randomBase64(32) };
    const accepted = await call("acceptInvitation", {
      secretHash: await invitationSecretHash((created.value as { secret: string }).secret),
      name: "Pat Person",
      passwordHash,
      cookies: {},
      client: { device: "Chrome on Android", address: "::ffff:192.0.2.7", city: null, country: "FR" },
    });
    if (!accepted.ok) throw new Error(accepted.body.error.code);
    const acceptedHash = await sessionTokenHash((accepted.value as { sessionToken: string }).sessionToken);
    expect(await detailsOf(name, acceptedHash)).toEqual({ device: "Chrome on Android", address: "192.0.2.7", city: null, country: "FR" });
    // The client is optional (spec 4a passes it).
    expect(acceptInvitationInput.safeParse({ secretHash: "a".repeat(64), name: "Pat Person", passwordHash, cookies: {} }).success).toBe(true);
  });

  it("stores an address or a place too long to be one as none, never refusing the sign-in (review round 1)", async () => {
    const name = "details-oversized";
    await seedUser(name);
    const call = (operation: string, input: unknown) => callObject(env.INSTALLATION, idFor(name), operation, input);
    const attempt = await call("signInAttempt", { email: EMAIL, address: ADDRESS, cookies: {} });
    if (!attempt.ok) throw new Error(attempt.body.error.code);
    const client = { device: "Chrome on Windows", address: "1".repeat(200), city: "x".repeat(5000), country: "GBR".repeat(100) };
    const done = await call("completeSignIn", { ticket: (attempt.value as { ticket: string }).ticket, outcome: "success", client });
    if (!done.ok) throw new Error(done.body.error.code);
    expect(await detailsOf(name, await sessionTokenHash((done.value as SignInCompleted).sessionToken))).toEqual({ device: "Chrome on Windows", address: null, city: null, country: null });
    expect(sessionClientField.parse({ device: null, address: "192.0.2.1", city: "y".repeat(81), country: "GB" })).toEqual({ device: null, address: "192.0.2.1", city: null, country: "GB" });
  });

  it("refuses a device that is not a label, so the raw header cannot be stored by mistake", async () => {
    const name = "details-device-checked";
    await seedUser(name);
    const call = (operation: string, input: unknown) => callObject(env.INSTALLATION, idFor(name), operation, input);
    const attempt = await call("signInAttempt", { email: EMAIL, address: ADDRESS, cookies: {} });
    if (!attempt.ok) throw new Error(attempt.body.error.code);
    const raw = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";
    const refused = await call("completeSignIn", { ticket: (attempt.value as { ticket: string }).ticket, outcome: "success", client: { ...CLIENT, device: raw } });
    expect(refused.ok ? null : refused.body.error.code).toBe("invalid_input");
    expect(sessionClientField.safeParse({ ...CLIENT, device: "x".repeat(61) }).success).toBe(false);
  });

  it("an older session (no row) gets a row at its first use, with device null and the use's address and place", async () => {
    const name = "details-older";
    const userId = await seedUser(name);
    const { cookies, hash } = await olderSession(name, userId);
    expect(await detailsOf(name, hash)).toBeNull();
    expect((await recordUseAt(name, cookies, T0 + MINUTE, { address: "192.0.2.33", city: "Paris", country: "FR" })).live).toBe(true);
    expect(await detailsOf(name, hash)).toEqual({ device: null, address: "192.0.2.33", city: "Paris", country: "FR" });
  });

  it("a use replaces the address and place and keeps the device", async () => {
    const name = "details-use";
    await seedUser(name);
    const { cookies, hash } = await signInAt(name, T0, { client: CLIENT });
    await recordUseAt(name, cookies, T0 + MINUTE, { address: "fe80::1%anything here", city: "Lyon", country: "FR" });
    expect(await detailsOf(name, hash)).toEqual({ device: CLIENT.device, address: "fe80::1", city: "Lyon", country: "FR" });
    await recordUseAt(name, cookies, T0 + 2 * MINUTE, { address: "not an address", city: "Lyon", country: "XX" });
    expect(await detailsOf(name, hash)).toEqual({ device: CLIENT.device, address: null, city: null, country: null });
  });
});

describe("the address and place rules (D-4)", () => {
  it("rebuilds an address from its parsed value, or answers null", () => {
    const cases: [string | null | undefined, string | null][] = [
      ["192.0.2.1", "192.0.2.1"],
      [" 192.0.2.1 ", "192.0.2.1"],
      ["2001:DB8:0:0:0:0:0:1%eth0", "2001:db8::1"],
      ["fe80::1%anything here", "fe80::1"],
      ["not an address", null],
      ["", null],
      [null, null],
      [undefined, null],
      ["192.0.2.256", null],
      ["192.0.2.1%eth0", null],
      ["2001:db8:0000:0:1:0:0:1", "2001:db8::1:0:0:1"],
      ["2001:db8:0:0:1:0:0:1", "2001:db8::1:0:0:1"],
      ["2001:0db8:0001:0000:0000:0000:0000:0000", "2001:db8:1::"],
      ["2001:db8:0:1:1:1:1:1", "2001:db8:0:1:1:1:1:1"],
      ["::", "::"],
      ["::1", "::1"],
      ["0:0:0:0:0:0:0:1", "::1"],
      ["1:0:0:2:0:0:0:3", "1:0:0:2::3"],
      ["::ffff:192.0.2.1", "192.0.2.1"],
      ["2001:db8::1::2", null],
      ["1:2:3:4:5:6:7:8:9", null],
    ];
    for (const [input, expected] of cases) expect(canonicalAddress(input), String(input)).toBe(expected);
    // Never longer than the column's 45 characters.
    expect(canonicalAddress("1111:2222:3333:4444:5555:6666:7777:8888")!.length).toBeLessThanOrEqual(45);
  });

  it("keeps a country only as two capital letters other than XX and T1, and a city only with a valid country, at most 80 characters", () => {
    expect(sessionPlace("Leeds", "GB")).toEqual({ city: "Leeds", country: "GB" });
    expect(sessionPlace(null, "GB")).toEqual({ city: null, country: "GB" });
    expect(sessionPlace("Somewhere", "XX")).toEqual({ city: null, country: null });
    expect(sessionPlace("Somewhere", "T1")).toEqual({ city: null, country: null });
    expect(sessionPlace("Leeds", "gb")).toEqual({ city: null, country: null });
    expect(sessionPlace("Leeds", "GBR")).toEqual({ city: null, country: null });
    expect(sessionPlace("Leeds", null)).toEqual({ city: null, country: null });
    expect(sessionPlace("Leeds", undefined)).toEqual({ city: null, country: null });
    expect(sessionPlace(42, "GB")).toEqual({ city: null, country: "GB" });
    expect(sessionPlace("", "GB")).toEqual({ city: null, country: "GB" });
    expect(sessionPlace("é".repeat(80), "FR")).toEqual({ city: "é".repeat(80), country: "FR" });
    expect(sessionPlace("é".repeat(81), "FR")).toEqual({ city: null, country: "FR" });
  });
});

describe("no details row without its session (D-3)", () => {
  it("a sign-in that presents a session removes that session's details", async () => {
    const name = "orphan-presented";
    await seedUser(name);
    const first = await signInAt(name, T0, { client: CLIENT });
    const second = await signInAt(name, T0 + MINUTE, { cookies: first.cookies, client: CLIENT });
    expect(await detailsOf(name, first.hash)).toBeNull();
    expect(await detailsOf(name, second.hash)).not.toBeNull();
    expect(await orphanedDetails(name)).toEqual([]);
  });

  it("an accepted invitation that presents a session removes that session's details", async () => {
    const name = "orphan-accept";
    const accountId = await seedUser(name);
    const first = await signInAt(name, T0, { client: CLIENT });
    const created = valueOf(await inObject(name, (i) => i.invitations.createInvitation({ email: "pat@acme.test", name: "Pat Person", role: "standard", gate: gateInputFor("invite", first.cookies, { account: accountId }) }, INVITATION_ROUTES.createInvitation, T0 + SECOND)));
    const passwordHash = { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: randomBase64(16), hash: randomBase64(32) };
    const input = acceptInvitationInput.parse({ secretHash: await invitationSecretHash(created.secret), name: "Pat Person", passwordHash, cookies: first.cookies, client: CLIENT });
    valueOf(await inObject(name, (i) => i.invitations.acceptInvitation(input, T0 + 2 * SECOND)));
    expect(await detailsOf(name, first.hash)).toBeNull();
    expect(await orphanedDetails(name)).toEqual([]);
  });

  it("a second step removes the details of the session presented at the password step and of the one presented at the second step", async () => {
    const name = "orphan-second-step";
    const userId = await seedUser(name);
    const key = newDeploymentKey();
    // Two-step verification turned on through a session made for the purpose.
    const setup = await olderSession(name, userId);
    const ticket = valueOf(
      await inObject(name, (i) =>
        i.twoStep.accountCheck(
          accountCheckInput.parse({ gate: gateInputFor("twoStepStart", setup.cookies, { account: userId }), address: "unknown", purpose: "turn_on", deploymentKey: key }),
          ACCOUNT_ROUTES.accountCheck,
          T0,
        ),
      ),
    ).ticket;
    const started = valueOf(await inObject(name, (i) => i.twoStep.startTwoStep(startTwoStepInput.parse({ gate: gateInputFor("twoStepStart", setup.cookies, { account: userId }), ticket, outcome: "success", deploymentKey: key }), TWO_STEP_ROUTES.startTwoStep, T0)));
    const secret = base32Decode(started.secret)!;
    const confirmCode = await totpAt(secret, stepAt(T0));
    valueOf(await inObject(name, (i) => i.twoStep.confirmTwoStep(confirmTwoStepInput.parse({ gate: gateInputFor("twoStepConfirm", setup.cookies, { account: userId }), setupId: started.setupId, code: confirmCode, deploymentKey: key }), TWO_STEP_ROUTES.confirmTwoStep, T0)));

    // The browser presents session A at the password step and session B at the second step; both
    // have details rows (made by a use, as for sessions made before story 1.6).
    const atPassword = await olderSession(name, userId);
    const atSecond = await olderSession(name, userId);
    expect((await recordUseAt(name, atPassword.cookies, T0 + SECOND)).live).toBe(true);
    expect((await recordUseAt(name, atSecond.cookies, T0 + SECOND)).live).toBe(true);
    const pending = valueOf(await completed(name, EMAIL, T0 + 30 * SECOND, { cookies: atPassword.cookies }));
    if (pending.kind !== "pending") throw new Error("expected a pending sign-in");
    const cookies = { ...atSecond.cookies, [pendingCookieName(pending.identifier)]: pending.pendingToken };
    const code = await totpAt(secret, stepAt(T0 + 30 * SECOND));
    const done = valueOf(
      await inObject(name, (i) =>
        i.signIn.secondStep(secondStepOperationInput.parse({ cookies, address: ADDRESS, method: "code", code, deploymentKey: key, client: CLIENT }), T0 + 30 * SECOND),
      ),
    );
    expect(await detailsOf(name, atPassword.hash)).toBeNull();
    expect(await detailsOf(name, atSecond.hash)).toBeNull();
    expect(await detailsOf(name, await sessionTokenHash(done.sessionToken))).toEqual(CLIENT);
    expect(await orphanedDetails(name)).toEqual([]);
  });

  it("sign-out removes the session's details", async () => {
    const name = "orphan-sign-out";
    await seedUser(name);
    const { cookies, hash } = await signInAt(name, T0, { client: CLIENT });
    expect((await callObject(env.INSTALLATION, idFor(name), "endSession", { cookies })).ok).toBe(true);
    expect(await detailsOf(name, hash)).toBeNull();
    expect(await orphanedDetails(name)).toEqual([]);
  });

  it("the 30-day prune removes the session's details", async () => {
    const name = "orphan-thirty-days";
    await seedUser(name);
    const { cookies, hash } = await signInAt(name, T0, { client: CLIENT });
    // Used every 23 hours, so at 30 days the session is not idle: only the 30-day prune removes it.
    await useEvery23Hours(name, cookies, T0, T0 + SESSION_MAX_AGE_MS);
    valueOf(await pruneAt(name, T0 + SESSION_MAX_AGE_MS));
    expect(await lastUsedAt(name, hash)).toBeUndefined();
    expect(await detailsOf(name, hash)).toBeNull();
    expect(await orphanedDetails(name)).toEqual([]);
  });

  it("the idle prune removes an idle session and its details, at the idle limit and not before", async () => {
    const name = "orphan-idle";
    await seedUser(name);
    const { hash } = await signInAt(name, T0, { client: CLIENT });
    valueOf(await pruneAt(name, T0 + IDLE_LIMIT_MS - 1));
    expect(await lastUsedAt(name, hash)).toBe(T0);
    valueOf(await pruneAt(name, T0 + IDLE_LIMIT_MS));
    expect(await lastUsedAt(name, hash)).toBeUndefined();
    expect(await detailsOf(name, hash)).toBeNull();
    expect(await orphanedDetails(name)).toEqual([]);
  });

  it("the idle prune is bounded: one call removes at most PRUNE_BATCH idle sessions, with their details", async () => {
    const name = "idle-prune-bounded";
    const userId = await seedUser(name);
    const hashes: string[] = [];
    for (let index = 0; index < PRUNE_BATCH + 5; index += 1) {
      const older = await olderSession(name, userId);
      await recordUseAt(name, older.cookies, T0 + SECOND);
      hashes.push(older.hash);
    }
    valueOf(await pruneAt(name, T0 + SECOND + IDLE_LIMIT_MS));
    expect((await sql(name, `SELECT token_hash FROM ${SESSIONS_TABLE}`)).length).toBe(5);
    expect((await sql(name, `SELECT token_hash FROM ${SESSION_DETAILS_TABLE}`)).length).toBe(5);
    expect(await orphanedDetails(name)).toEqual([]);
  });

  it("the prune's orphan sweep removes details rows with no session, at most PRUNE_BATCH per call", async () => {
    const name = "orphan-sweep";
    await seedUser(name);
    const live = await signInAt(name, T0, { client: CLIENT });
    for (let index = 0; index < PRUNE_BATCH + 3; index += 1) {
      await sql(name, `INSERT INTO ${SESSION_DETAILS_TABLE} (token_hash, device, address, city, country) VALUES (?, NULL, NULL, NULL, NULL)`, index.toString(16).padStart(64, "0"));
    }
    valueOf(await pruneAt(name, T0 + SECOND));
    // The first call looks at PRUNE_BATCH rows (the live session's among them), so some orphans are left.
    expect((await orphanedDetails(name)).length).toBeGreaterThanOrEqual(PRUNE_BATCH + 3 - PRUNE_BATCH);
    expect((await orphanedDetails(name)).length).toBeLessThan(PRUNE_BATCH + 3);
    valueOf(await pruneAt(name, T0 + 2 * SECOND));
    expect(await orphanedDetails(name)).toEqual([]);
    expect(await detailsOf(name, live.hash)).toEqual(CLIENT);
  });

  it("an attempt's work is the same with 1,000 live sessions and their details as with a few (A-14; review round 1)", async () => {
    const seedSessions = async (name: string, count: number) => {
      const userId = await seedUser(name);
      await runInDurableObject(stubFor(name), (_instance, state) => {
        for (let index = 0; index < count; index += 1) {
          const hash = index.toString(16).padStart(64, "0");
          state.storage.sql.exec(
            `INSERT INTO ${SESSIONS_TABLE} (token_hash, user_id, signed_in_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
            hash,
            userId,
            T0,
            T0,
            T0 + SESSION_MAX_AGE_MS,
          );
          state.storage.sql.exec(`INSERT INTO ${SESSION_DETAILS_TABLE} (token_hash, device, address, city, country) VALUES (?, 'Chrome on Linux', '192.0.2.1', NULL, NULL)`, hash);
        }
      });
    };
    const workOf = (name: string) => runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.lastWork());
    await seedSessions("work-few-sessions", PRUNE_BATCH + 5);
    await seedSessions("work-many-sessions", 1000);
    // Two attempts each, so the second sweeps a window after the first.
    for (const name of ["work-few-sessions", "work-many-sessions"]) valueOf(await pruneAt(name, T0 + SECOND));
    const first = [await workOf("work-few-sessions"), await workOf("work-many-sessions")];
    expect(first[1]).toEqual(first[0]);
    expect(first[1]!.rowsRead).toBeLessThan(100);
    for (const name of ["work-few-sessions", "work-many-sessions"]) valueOf(await pruneAt(name, T0 + 2 * SECOND));
    expect((await workOf("work-many-sessions")).rowsRead).toBeLessThan(100);
    expect((await sql("work-many-sessions", `SELECT token_hash FROM ${SESSIONS_TABLE}`)).length).toBe(1000);
  });
});

describe("the raw User-Agent (D-4)", () => {
  it("is in no table of the installation after a sign-in and a use with a distinctive User-Agent", async () => {
    const name = "raw-header";
    await seedUser(name);
    const userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 ZebraProbe/7.7.7";
    const device = deviceLabel(userAgent);
    expect(device).toBe("Chrome on Windows");
    const call = (operation: string, input: unknown) => callObject(env.INSTALLATION, idFor(name), operation, input);
    const attempt = await call("signInAttempt", { email: EMAIL, address: ADDRESS, cookies: {} });
    if (!attempt.ok) throw new Error(attempt.body.error.code);
    // The raw header as the device is refused; the label is stored.
    const raw = await call("completeSignIn", { ticket: (attempt.value as { ticket: string }).ticket, outcome: "success", client: { ...CLIENT, device: userAgent } });
    expect(raw.ok).toBe(false);
    const again = await call("signInAttempt", { email: EMAIL, address: ADDRESS, cookies: {} });
    if (!again.ok) throw new Error(again.body.error.code);
    const done = await call("completeSignIn", { ticket: (again.value as { ticket: string }).ticket, outcome: "success", client: { ...CLIENT, device } });
    if (!done.ok) throw new Error(done.body.error.code);
    const signedIn = done.value as SignInCompleted;
    const cookies = { [sessionCookieName(signedIn.identifier)]: signedIn.sessionToken };
    expect((await call("recordUse", { cookies, client: useClient() })).ok).toBe(true);

    const everything = await runInDurableObject(stubFor(name), (_instance, state) => {
      const tables = state.storage.sql
        .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'`)
        .toArray()
        .map((row) => row.name);
      return { tables, text: JSON.stringify(tables.map((table) => state.storage.sql.exec(`SELECT * FROM "${table}"`).toArray())) };
    });
    expect(everything.tables).toContain(SESSION_DETAILS_TABLE);
    expect(everything.text).toContain("Chrome on Windows");
    expect(everything.text).not.toContain("ZebraProbe");
    expect(everything.text).not.toContain("Mozilla");
  });
});

describe("the deciding clock through the installation object's operations (pull request 14, review round 1)", () => {
  /** Runs `operation` through `instance.ops` with the real clock moved `jump` ms on once the cookie's hash is made. */
  function runWithJump(name: string, operation: string, input: unknown, jump: number) {
    return runInDurableObject(stubFor(name), async (instance: Installation) => {
      const store = instance.signIn as unknown as { presentedSession: (...args: unknown[]) => Promise<unknown>; loadKeys: (...args: unknown[]) => Promise<unknown> };
      const realNow = Date.now;
      const originals = { presentedSession: store.presentedSession, loadKeys: store.loadKeys };
      const later = realNow() + jump;
      // Each wrapped step runs the real one, then moves the clock: only a reading taken after it sees the move.
      store.presentedSession = async (...args: unknown[]) => {
        const result = await originals.presentedSession.apply(store, args);
        Date.now = () => later;
        return result;
      };
      store.loadKeys = async (...args: unknown[]) => {
        const result = await originals.loadKeys.apply(store, args);
        if (operation === "endSession") Date.now = () => later;
        return result;
      };
      try {
        return await refusedOr(() => instance.ops.get(operation)!.run(input) as Promise<unknown>);
      } finally {
        Date.now = realNow;
        store.presentedSession = originals.presentedSession;
        store.loadKeys = originals.loadKeys;
      }
    });
  }

  it("sessionInfo and createInvitation read it after hashing: a session that goes idle meanwhile is signed out and invites nobody", async () => {
    const name = "operation-clock-read";
    const accountId = await seedUser(name);
    const { cookies } = await signInAt(name, Date.now());
    expect(await runWithJump(name, "sessionInfo", { cookies }, IDLE_LIMIT_MS + MINUTE)).toMatchObject({ ok: true, value: { signedIn: false } });
    expect(await runWithJump(name, "createInvitation", { email: "pat.op@acme.test", name: "Pat Person", role: "standard", gate: gateInputFor("invite", cookies, { account: accountId }) }, IDLE_LIMIT_MS + MINUTE)).toEqual({
      ok: false,
      code: "not_signed_in",
    });
    expect(await sql(name, "SELECT 1 FROM invitations")).toHaveLength(0);
  });

  it("endSession reads it after hashing: a sign-out whose deciding time is past the tombstone's until does not reach the successor", async () => {
    const name = "operation-clock-sign-out";
    const a = await seedUser(name);
    const current = await signInAt(name, Date.now());
    const rotated = await runInDurableObject(stubFor(name), (instance: Installation) =>
      instance.ops.get("endOtherSessions")!.run({ gate: gateInputFor("signOutOthers", current.cookies, { account: a }) }) as Promise<{ identifier: string; sessionToken: string }>,
    );
    const late = { [sessionCookieName(rotated.identifier)]: rotated.sessionToken };
    expect(await runWithJump(name, "endSession", { cookies: current.cookies }, 2 * MINUTE)).toMatchObject({ ok: true, value: { ended: false } });
    expect(await liveAt(name, late, Date.now())).toBe(true);
    // Without the jump, the same sign-out ends it.
    expect(await runWithJump(name, "endSession", { cookies: current.cookies }, 0)).toMatchObject({ ok: true, value: { ended: true } });
    expect(await liveAt(name, late, Date.now())).toBe(false);
  });
});
