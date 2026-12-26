import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { toBase64 } from "../server/auth/password";
import { newSessionToken, pendingCookieName, sessionCookieName, sessionTokenHash } from "../server/auth/session";
import { hashTicket } from "../server/auth/ticket";
import { stepAt, totpAt } from "../server/auth/totp";
import { ACCOUNT_ROUTES, TWO_STEP_ROUTES, type Installation } from "../server/installation/Installation";
import { createFirstAdministratorInput, SETTINGS_TABLE, TICKET_TTL_MS, USERS_TABLE } from "../server/installation/setupStore";
import {
  PENDING_TABLE,
  SESSIONS_TABLE,
  TICKETS_TABLE,
  secondStepOperationInput,
  type SignInAttemptCounted,
  type SignInCompletion,
} from "../server/installation/signInStore";
import {
  ACCOUNT_CHECK_ROUTE_OF_PURPOSE,
  ACCOUNT_CHECK_TICKETS_TABLE,
  ACCOUNT_CHECK_TTL_MS,
  accountCheckInput,
  confirmTwoStepInput,
  RECOVERY_CODES_TABLE,
  renewRecoveryCodesInput,
  startTwoStepInput,
  turnOffTwoStepInput,
  TWO_STEP_SETUPS_TABLE,
  TWO_STEP_TABLE,
  twoStepStateInput,
  type AccountCheckCounted,
  type RecoveryCodesMade,
  type TwoStepStarted,
} from "../server/installation/twoStepStore";
import {
  BELOW_THRESHOLD_CLEAR_MS,
  CLEAR_AFTER_WAIT_MS,
  EMAIL_FREE_FAILURES,
  FIRST_WAIT_MS,
  SESSION_MAX_AGE_MS,
  SIGNIN_TICKET_TTL_MS,
} from "../shared/signin";
import { base32Decode, PENDING_SIGNIN_TTL_MS, TWO_STEP_SETUP_TTL_MS } from "../shared/twoStep";
import { gateInputFor, boundGateInput, noteSessionAccount } from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// Story 1.6, spec 1 (D-15, deferred-intake row 30): the deciding clock in the stores. Each of
// attempt, complete, accountCheck, startTwoStep, confirmTwoStep, turnOffTwoStep and
// renewRecoveryCodes takes one deciding reading, `Math.max(now, decidingClock())`, after its last
// await and uses it for every row it decides on and every expiry it writes, as secondStep does; the
// installation object passes the real clock to each; and raiseCount never moves a failure's time
// backward. Every key, secret, code and token is made at run time.

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const STEP = 30 * SECOND;
const T0 = Date.UTC(2026, 10, 26, 12, 0, 0);
const EMAIL = "dana@acme.test";
const UNKNOWN = "unknown";

function stubFor(name: string) {
  return env.INSTALLATION.get(env.INSTALLATION.idFromName(`deciding-clock:${name}`));
}

type Outcome<T> = { ok: true; value: T } | { ok: false; code: string; retryAfterSeconds?: number };

async function refusedOr<T>(run: () => Promise<T> | T): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    const refusal = error as { code?: unknown; retryAfterSeconds?: number };
    // Only a refusal's string code counts; a DOMException's numeric code is an error, rethrown.
    if (typeof refusal.code !== "string") throw error;
    return refusal.retryAfterSeconds === undefined ? { ok: false, code: refusal.code } : { ok: false, code: refusal.code, retryAfterSeconds: refusal.retryAfterSeconds };
  }
}

function inObject<T>(name: string, run: (instance: Installation) => Promise<T> | T): Promise<Outcome<T>> {
  return runInDurableObject(stubFor(name), (instance: Installation) => refusedOr(() => run(instance)));
}

function valueOf<T>(outcome: Outcome<T>): T {
  if (!outcome.ok) throw new Error(`refused: ${outcome.code}`);
  return outcome.value;
}

function query<T extends Record<string, SqlStorageValue>>(name: string, sql: string, ...bindings: unknown[]): Promise<T[]> {
  return runInDurableObject(stubFor(name), (_instance, state) => state.storage.sql.exec<T>(sql, ...bindings).toArray());
}

const countsOf = (name: string) => runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.counts());
const emailFailures = async (name: string) => (await countsOf(name)).byEmail.map((row) => row.failures);
const sessionCount = async (name: string) => (await query<{ n: number }>(name, `SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE}`))[0]!.n;
const setupRows = (name: string) => query<{ expires_at: number }>(name, `SELECT expires_at FROM ${TWO_STEP_SETUPS_TABLE}`);
const twoStepRows = (name: string) => query<{ last_step: number; turned_on_at: number }>(name, `SELECT last_step, turned_on_at FROM ${TWO_STEP_TABLE}`);
const recoveryRows = (name: string) =>
  query<{ code_hash: string; made_at: number }>(name, `SELECT code_hash, made_at FROM ${RECOVERY_CODES_TABLE} ORDER BY code_hash`);

/**
 * Seeds an active administrator and a live session signed in at `signedInAt` and last used at
 * `lastUsedAt` (by default its sign-in; story 1.6 spec 2a's idle limit); answers the session cookie.
 */
async function signedInAccount(name: string, signedInAt: number, lastUsedAt = signedInAt): Promise<{ id: string; cookies: Record<string, string> }> {
  const id = crypto.randomUUID();
  const random = (bytes: number) => toBase64(crypto.getRandomValues(new Uint8Array(bytes)));
  const token = newSessionToken();
  const tokenHash = await sessionTokenHash(token);
  const cookies = await runInDurableObject(stubFor(name), (instance: Installation, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
         password_key_length, password_salt, password_hash, created_at)
       VALUES (?, ?, 'Dana Admin', 'administrator', 1, 'scrypt', 131072, 8, 1, 32, ?, ?, ?)`,
      id,
      EMAIL,
      random(16),
      random(32),
      new Date(signedInAt).toISOString(),
    );
    state.storage.sql.exec(
      `INSERT OR IGNORE INTO ${SETTINGS_TABLE} (id, installation_name, public_address, set_up_at) VALUES (1, 'Acme Security', 'https://survey.acme.test', ?)`,
      new Date(signedInAt).toISOString(),
    );
    state.storage.sql.exec(
      `INSERT INTO ${SESSIONS_TABLE} (token_hash, user_id, signed_in_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
      tokenHash,
      id,
      signedInAt,
      lastUsedAt,
      signedInAt + SESSION_MAX_AGE_MS,
    );
    return { [sessionCookieName(instance.signIn.identifier())]: token };
  });
  noteSessionAccount(token, id);
  return { id, cookies };
}

function check(instance: Installation, cookies: Record<string, string>, purpose: "turn_on" | "turn_off" | "fresh_codes", key: string, now: number, clock?: () => number) {
  const gate = boundGateInput(ACCOUNT_CHECK_ROUTE_OF_PURPOSE[purpose], cookies);
  return instance.twoStep.accountCheck(accountCheckInput.parse({ gate, address: UNKNOWN, purpose, deploymentKey: key }), ACCOUNT_ROUTES.accountCheck, now, clock);
}

function stateRead(instance: Installation, cookies: Record<string, string>, key: string, now: number, clock?: () => number) {
  return instance.twoStep.twoStepState(twoStepStateInput.parse({ gate: gateInputFor("twoStepState", cookies), deploymentKey: key }), TWO_STEP_ROUTES.twoStepState, now, clock);
}

function start(instance: Installation, cookies: Record<string, string>, ticket: string, key: string, now: number, clock?: () => number) {
  return instance.twoStep.startTwoStep(startTwoStepInput.parse({ gate: boundGateInput("twoStepStart", cookies), ticket, outcome: "success", deploymentKey: key }), TWO_STEP_ROUTES.startTwoStep, now, clock);
}

function confirm(instance: Installation, cookies: Record<string, string>, setupId: string, code: string, key: string, now: number, clock?: () => number) {
  return instance.twoStep.confirmTwoStep(confirmTwoStepInput.parse({ gate: boundGateInput("twoStepConfirm", cookies), setupId, code, deploymentKey: key }), TWO_STEP_ROUTES.confirmTwoStep, now, clock);
}

function turnOff(instance: Installation, cookies: Record<string, string>, ticket: string, now: number, clock?: () => number) {
  return instance.twoStep.turnOffTwoStep(turnOffTwoStepInput.parse({ gate: boundGateInput("twoStepTurnOff", cookies), ticket, outcome: "success" }), TWO_STEP_ROUTES.turnOffTwoStep, now, clock);
}

function renew(instance: Installation, cookies: Record<string, string>, ticket: string, code: string, key: string, now: number, clock?: () => number) {
  return instance.twoStep.renewRecoveryCodes(renewRecoveryCodesInput.parse({ gate: boundGateInput("twoStepRecoveryCodes", cookies), ticket, outcome: "success", code, deploymentKey: key }), TWO_STEP_ROUTES.renewRecoveryCodes, now, clock);
}

/** Starts a set-up at `at` (check and start, both at `at`); answers its identifier and secret. */
async function startedAt(name: string, cookies: Record<string, string>, key: string, at: number) {
  const ticket = valueOf(await inObject(name, (i) => check(i, cookies, "turn_on", key, at))).ticket;
  const started = valueOf(await inObject(name, (i) => start(i, cookies, ticket, key, at)));
  return { setupId: started.setupId, secret: base32Decode(started.secret)! };
}

/** A signed-in account with two-step verification turned on at `at`; its session last used at `lastUsedAt`. */
async function twoStepAccount(name: string, at: number, lastUsedAt = at) {
  const { id, cookies } = await signedInAccount(name, at, lastUsedAt);
  const key = newDeploymentKey();
  const { setupId, secret } = await startedAt(name, cookies, key, at);
  valueOf(await inObject(name, async (i) => confirm(i, cookies, setupId, await totpAt(secret, stepAt(at)), key, at)));
  return { id, cookies, key, secret };
}

/** A clock that answers a later time on every call and counts its calls. */
function countingClock(from: number) {
  let calls = 0;
  return {
    clock: () => {
      calls += 1;
      return from + calls;
    },
    calls: () => calls,
  };
}

type Counting = { emailKey: string; markerId: string | null; address: string };

/**
 * Raises the counts as a deciding step that read them at `at` does (countState, then raiseCounts),
 * reached by element access. Without a usable marker, `countAttempt` refuses the earlier failure:
 * with a stored failure later than `at`, the email's wait check refuses (the stored time plus a zero
 * wait is still after `at`). With a usable marker it does reach raiseCount (the row after these).
 */
function raiseAt(instance: Installation, counting: Counting, at: number): void {
  const store = instance.signIn as unknown as {
    countState: (input: Counting, now: number) => unknown;
    raiseCounts: (input: Counting, state: unknown, now: number) => unknown;
  };
  store.raiseCounts(counting, store.countState(counting, at), at);
}

describe("raiseCount: failures decided out of order (row 30)", () => {
  it("keeps the later failure time when the fifth failure is decided with an earlier time than the fourth, so the wait ends a minute after the later time", async () => {
    const name = "raise-out-of-order";
    const b = T0 + 40 * SECOND;
    const a = T0 + 10 * SECOND;
    await runInDurableObject(stubFor(name), async (instance: Installation) => {
      const emailKey = await instance.signIn.emailKey(EMAIL);
      const counting = { emailKey, markerId: null, address: UNKNOWN };
      for (let n = 0; n < EMAIL_FREE_FAILURES - 2; n += 1) instance.signIn.countAttempt(counting, T0);
      instance.signIn.countAttempt(counting, b);
      raiseAt(instance, counting, a);
    });
    const [row] = (await countsOf(name)).byEmail;
    expect(row!.failures).toBe(EMAIL_FREE_FAILURES);
    expect(row!.lastFailureAt).toBe(b);
    expect(row!.clearsAt).toBe(b + FIRST_WAIT_MS + CLEAR_AFTER_WAIT_MS);

    const probe = a + FIRST_WAIT_MS + 1;
    expect(probe).toBeLessThan(b + FIRST_WAIT_MS);
    const attempt = await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: UNKNOWN, cookies: {} }, probe));
    expect(attempt).toEqual({ ok: false, code: "signin_wait", retryAfterSeconds: Math.ceil((b + FIRST_WAIT_MS - probe) / SECOND) });
  });

  it("keeps the later failure time through the public countAttempt when a usable marker skips the email's wait, the clearing time computed from it", async () => {
    const name = "raise-out-of-order-marker";
    const b = T0 + 40 * SECOND;
    const a = T0 + 10 * SECOND;
    await runInDurableObject(stubFor(name), async (instance: Installation) => {
      const emailKey = await instance.signIn.emailKey(EMAIL);
      for (let n = 0; n < EMAIL_FREE_FAILURES - 2; n += 1) instance.signIn.countAttempt({ emailKey, markerId: null, address: UNKNOWN }, T0);
      // Each raise presents a marker with no failures of its own, so it is usable and the email's
      // wait is skipped (D-2 amended); the address is unknown, so no address wait applies.
      instance.signIn.countAttempt({ emailKey, markerId: "marker-b", address: UNKNOWN }, b);
      instance.signIn.countAttempt({ emailKey, markerId: "marker-a", address: UNKNOWN }, a);
    });
    const [row] = (await countsOf(name)).byEmail;
    expect(row).toMatchObject({ failures: EMAIL_FREE_FAILURES, lastFailureAt: b, clearsAt: b + FIRST_WAIT_MS + CLEAR_AFTER_WAIT_MS });
  });

  it("keeps the later failure time and its 24-hour clearing time below the threshold", async () => {
    const name = "raise-out-of-order-below";
    const b = T0 + 40 * SECOND;
    const a = T0 + 10 * SECOND;
    await runInDurableObject(stubFor(name), async (instance: Installation) => {
      const counting = { emailKey: await instance.signIn.emailKey(EMAIL), markerId: null, address: UNKNOWN };
      instance.signIn.countAttempt(counting, b);
      raiseAt(instance, counting, a);
    });
    const [row] = (await countsOf(name)).byEmail;
    expect(row).toMatchObject({ failures: 2, lastFailureAt: b, clearsAt: b + BELOW_THRESHOLD_CLEAR_MS });
  });
});

describe("SignInStore.attempt decides with the deciding clock", () => {
  it("writes the ticket's expiry and raises the count from the deciding time, 5 minutes and 1 ms after the request's: completion succeeds 1 ms before that expiry and is refused at it", async () => {
    const name = "attempt-expiry";
    await signedInAccount(name, T0);
    const now = T0 + MINUTE;
    const decideAt = now + SIGNIN_TICKET_TTL_MS + 1;
    const attempt = () => inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: UNKNOWN, cookies: {} }, now, () => decideAt));
    const first = valueOf(await attempt());
    const [ticketRow] = await query<{ expires_at: number }>(name, `SELECT expires_at FROM ${TICKETS_TABLE} WHERE ticket = ?`, await hashTicket(first.ticket));
    expect(ticketRow!.expires_at).toBe(decideAt + SIGNIN_TICKET_TTL_MS);
    expect((await countsOf(name)).byEmail[0]!.lastFailureAt).toBe(decideAt);
    const expiry = decideAt + SIGNIN_TICKET_TTL_MS;

    const done = await inObject<SignInCompletion>(name, (i) => i.signIn.complete(first.ticket, "success", expiry - 1));
    expect(done).toMatchObject({ ok: true, value: { kind: "signedIn" } });

    const second = valueOf(await attempt());
    expect(await inObject(name, (i) => i.signIn.complete(second.ticket, "success", expiry))).toEqual({ ok: false, code: "signin_failed" });
  });
});

describe("SignInStore.complete decides with the deciding clock", () => {
  it("signs in when the deciding clock reads 1 ms before the ticket's expiry, and is signin_failed at the expiry, though the request began before it", async () => {
    for (const [suffix, offset] of [
      ["before", -1],
      ["at", 0],
    ] as const) {
      const name = `complete-expiry-${suffix}`;
      await signedInAccount(name, T0);
      const now = T0 + MINUTE;
      const { ticket } = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: UNKNOWN, cookies: {} }, now)));
      const expiry = now + SIGNIN_TICKET_TTL_MS;
      const sessionsBefore = await sessionCount(name);
      const outcome = await inObject<SignInCompletion>(name, (i) => i.signIn.complete(ticket, "success", expiry - 10 * SECOND, () => expiry + offset));
      if (offset === -1) {
        expect(outcome).toMatchObject({ ok: true, value: { kind: "signedIn", signedInAt: new Date(expiry - 1).toISOString() } });
        expect(await sessionCount(name)).toBe(sessionsBefore + 1);
        const newest = await query<{ signed_in_at: number }>(name, `SELECT signed_in_at FROM ${SESSIONS_TABLE} ORDER BY signed_in_at DESC LIMIT 1`);
        expect(newest[0]!.signed_in_at).toBe(expiry - 1);
      } else {
        expect(outcome).toEqual({ ok: false, code: "signin_failed" });
        expect(await sessionCount(name)).toBe(sessionsBefore);
      }
    }
  });

  it("writes the pending sign-in's expiry from the deciding time: the second step succeeds 1 ms before it and is second_step_expired at it", async () => {
    for (const [suffix, offset, expected] of [
      ["before", -1, "signedIn"],
      ["at", 0, "second_step_expired"],
    ] as const) {
      const name = `complete-pending-${suffix}`;
      const { key, secret } = await twoStepAccount(name, T0);
      const now = T0 + 2 * MINUTE;
      const decideAt = now + 2 * MINUTE;
      const { ticket } = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: UNKNOWN, cookies: {} }, now)));
      const pending = valueOf(await inObject<SignInCompletion>(name, (i) => i.signIn.complete(ticket, "success", now + 10 * SECOND, () => decideAt)));
      if (pending.kind !== "pending") throw new Error("expected a pending sign-in");
      const [row] = await query<{ expires_at: number }>(name, `SELECT expires_at FROM ${PENDING_TABLE}`);
      const expiry = decideAt + PENDING_SIGNIN_TTL_MS;
      expect(row!.expires_at).toBe(expiry);

      const at = expiry + offset;
      const code = await totpAt(secret, stepAt(at));
      const input = secondStepOperationInput.parse({
        cookies: { [pendingCookieName(pending.identifier)]: pending.pendingToken },
        address: UNKNOWN,
        method: "code",
        code,
        deploymentKey: key,
      });
      const outcome = await inObject(name, (i) => i.signIn.secondStep(input, at));
      if (expected === "signedIn") expect(outcome).toMatchObject({ ok: true, value: { kind: "signedIn" } });
      else expect(outcome).toEqual({ ok: false, code: "second_step_expired" });
    }
  });
});

describe("TwoStepStore.accountCheck decides with the deciding clock", () => {
  it("refuses with signin_wait, before counting, a wait that began between the request's time and the deciding clock, its seconds counted from the deciding time", async () => {
    const name = "check-wait";
    const { cookies } = await signedInAccount(name, T0);
    const key = newDeploymentKey();
    const now = T0 + 10 * SECOND;
    const failedAt = now + 5 * SECOND;
    const decideAt = now + 20 * SECOND;
    const outcome = await runInDurableObject(stubFor(name), async (instance: Installation) => {
      const store = instance.signIn;
      const emailKey = await store.emailKey(EMAIL);
      const counting = { emailKey, markerId: null, address: UNKNOWN };
      for (let n = 0; n < EMAIL_FREE_FAILURES - 1; n += 1) store.countAttempt(counting, T0);
      const original = store.countingInputs.bind(store);
      // While the counting inputs are made, another request's failure starts the first wait.
      store.countingInputs = async (...args: Parameters<typeof original>) => {
        const inputs = await original(...args);
        store.countAttempt(counting, failedAt);
        return inputs;
      };
      try {
        return await refusedOr(() => check(instance, cookies, "turn_on", key, now, () => decideAt));
      } finally {
        store.countingInputs = original;
      }
    });
    expect(outcome).toEqual({ ok: false, code: "signin_wait", retryAfterSeconds: Math.ceil((failedAt + FIRST_WAIT_MS - decideAt) / SECOND) });
    const [row] = (await countsOf(name)).byEmail;
    expect(row).toMatchObject({ failures: EMAIL_FREE_FAILURES, lastFailureAt: failedAt });
    expect(await query(name, `SELECT ticket FROM ${ACCOUNT_CHECK_TICKETS_TABLE}`)).toEqual([]);
  });

  it("writes the ticket's expiry and raises the count from the deciding time: start succeeds 1 ms before that expiry and is two_step_password_wrong at it", async () => {
    const name = "check-expiry";
    const { cookies } = await signedInAccount(name, T0);
    const key = newDeploymentKey();
    const now = T0 + MINUTE;
    const decideAt = now + 2 * MINUTE;
    const first = valueOf(await inObject(name, (i) => check(i, cookies, "turn_on", key, now, () => decideAt)));
    const second = valueOf(await inObject(name, (i) => check(i, cookies, "turn_on", key, now, () => decideAt)));
    const tickets = await query<{ expires_at: number }>(name, `SELECT expires_at FROM ${ACCOUNT_CHECK_TICKETS_TABLE}`);
    expect(tickets.map((row) => row.expires_at)).toEqual([decideAt + ACCOUNT_CHECK_TTL_MS, decideAt + ACCOUNT_CHECK_TTL_MS]);
    expect((await countsOf(name)).byEmail[0]!.lastFailureAt).toBe(decideAt);
    const expiry = decideAt + ACCOUNT_CHECK_TTL_MS;

    expect(await inObject(name, (i) => start(i, cookies, first.ticket, key, expiry - 1))).toMatchObject({ ok: true });
    expect(await inObject(name, (i) => start(i, cookies, second.ticket, key, expiry))).toEqual({ ok: false, code: "two_step_password_wrong" });
  });
});

describe("TwoStepStore.startTwoStep decides with the deciding clock", () => {
  it("starts a set-up when the deciding clock reads 1 ms before the ticket's expiry, and at the expiry is two_step_password_wrong, leaving the count raised and writing no set-up", async () => {
    for (const [suffix, offset] of [
      ["before", -1],
      ["at", 0],
    ] as const) {
      const name = `start-expiry-${suffix}`;
      const { cookies } = await signedInAccount(name, T0);
      const key = newDeploymentKey();
      const now = T0 + MINUTE;
      const { ticket } = valueOf(await inObject(name, (i) => check(i, cookies, "turn_on", key, now)));
      const expiry = now + ACCOUNT_CHECK_TTL_MS;
      const outcome = await inObject(name, (i) => start(i, cookies, ticket, key, expiry - 10 * SECOND, () => expiry + offset));
      if (offset === -1) {
        expect(outcome).toMatchObject({ ok: true });
        expect((await setupRows(name)).map((row) => row.expires_at)).toEqual([expiry - 1 + TWO_STEP_SETUP_TTL_MS]);
        expect(await emailFailures(name)).toEqual([]);
      } else {
        expect(outcome).toEqual({ ok: false, code: "two_step_password_wrong" });
        expect(await emailFailures(name)).toEqual([1]);
        expect(await setupRows(name)).toEqual([]);
        expect(await twoStepRows(name)).toEqual([]);
      }
    }
  });

  it("writes the set-up's expiry from the deciding time: confirm succeeds 1 ms before it and is two_step_setup_expired at it", async () => {
    for (const [suffix, offset, expected] of [
      ["before", -1, "on"],
      ["at", 0, "two_step_setup_expired"],
    ] as const) {
      const name = `start-setup-${suffix}`;
      const { cookies } = await signedInAccount(name, T0);
      const key = newDeploymentKey();
      const now = T0 + MINUTE;
      const decideAt = now + 2 * MINUTE;
      const { ticket } = valueOf(await inObject(name, (i) => check(i, cookies, "turn_on", key, now)));
      const started = valueOf(await inObject<TwoStepStarted>(name, (i) => start(i, cookies, ticket, key, now + 10 * SECOND, () => decideAt)));
      const expiry = decideAt + TWO_STEP_SETUP_TTL_MS;
      expect((await setupRows(name)).map((row) => row.expires_at)).toEqual([expiry]);
      const at = expiry + offset;
      const code = await totpAt(base32Decode(started.secret)!, stepAt(at));
      const outcome = await inObject(name, (i) => confirm(i, cookies, started.setupId, code, key, at));
      if (expected === "on") expect(outcome).toMatchObject({ ok: true });
      else expect(outcome).toEqual({ ok: false, code: "two_step_setup_expired" });
    }
  });
});

describe("TwoStepStore.confirmTwoStep decides with the deciding clock", () => {
  it("turns two-step verification on when the deciding clock reads 1 ms before the set-up's expiry, dated then, and at the expiry is two_step_setup_expired, though the request began before it", async () => {
    for (const [suffix, offset] of [
      ["before", -1],
      ["at", 0],
    ] as const) {
      const name = `confirm-expiry-${suffix}`;
      const { cookies } = await signedInAccount(name, T0);
      const key = newDeploymentKey();
      const now = T0 + MINUTE;
      const { setupId, secret } = await startedAt(name, cookies, key, now);
      const expiry = now + TWO_STEP_SETUP_TTL_MS;
      const entry = expiry - 10 * SECOND;
      const code = await totpAt(secret, stepAt(entry));
      const outcome = await inObject(name, (i) => confirm(i, cookies, setupId, code, key, entry, () => expiry + offset));
      if (offset === -1) {
        expect(outcome).toMatchObject({ ok: true });
        expect((await twoStepRows(name)).map((row) => row.turned_on_at)).toEqual([expiry - 1]);
        const codes = await recoveryRows(name);
        expect(codes).toHaveLength(10);
        expect(new Set(codes.map((row) => row.made_at))).toEqual(new Set([expiry - 1]));
      } else {
        expect(outcome).toEqual({ ok: false, code: "two_step_setup_expired" });
        expect(await twoStepRows(name)).toEqual([]);
        expect(await recoveryRows(name)).toEqual([]);
      }
    }
  });
});

describe("TwoStepStore.turnOffTwoStep decides with the deciding clock", () => {
  it("turns two-step verification off when the deciding clock reads 1 ms before the ticket's expiry, and at the expiry is two_step_password_wrong, leaving it on and the count raised", async () => {
    for (const [suffix, offset] of [
      ["before", -1],
      ["at", 0],
    ] as const) {
      const name = `off-expiry-${suffix}`;
      const { cookies, key } = await twoStepAccount(name, T0);
      const now = T0 + MINUTE;
      const { ticket } = valueOf(await inObject(name, (i) => check(i, cookies, "turn_off", key, now)));
      const expiry = now + ACCOUNT_CHECK_TTL_MS;
      const codesBefore = await recoveryRows(name);
      const outcome = await inObject(name, (i) => turnOff(i, cookies, ticket, expiry - 10 * SECOND, () => expiry + offset));
      if (offset === -1) {
        expect(outcome).toEqual({ ok: true, value: { enabled: false } });
        expect(await twoStepRows(name)).toEqual([]);
      } else {
        expect(outcome).toEqual({ ok: false, code: "two_step_password_wrong" });
        expect(await twoStepRows(name)).toHaveLength(1);
        expect(await recoveryRows(name)).toEqual(codesBefore);
        expect(await emailFailures(name)).toEqual([1]);
      }
    }
  });
});

describe("TwoStepStore.renewRecoveryCodes decides with the deciding clock", () => {
  it("replaces the codes, dated at the deciding time, when the deciding clock reads 1 ms before the ticket's expiry, and at the expiry is two_step_password_wrong, replacing no code", async () => {
    for (const [suffix, offset] of [
      ["before", -1],
      ["at", 0],
    ] as const) {
      const name = `renew-expiry-${suffix}`;
      const { cookies, key, secret } = await twoStepAccount(name, T0);
      const now = T0 + MINUTE;
      const { ticket } = valueOf(await inObject(name, (i) => check(i, cookies, "fresh_codes", key, now)));
      const expiry = now + ACCOUNT_CHECK_TTL_MS;
      const entry = expiry - 10 * SECOND;
      const code = await totpAt(secret, stepAt(entry));
      const codesBefore = await recoveryRows(name);
      const stepsBefore = await twoStepRows(name);
      const outcome = await inObject(name, (i) => renew(i, cookies, ticket, code, key, entry, () => expiry + offset));
      if (offset === -1) {
        expect(outcome).toMatchObject({ ok: true });
        const codes = await recoveryRows(name);
        expect(codes).toHaveLength(10);
        expect(codes.map((row) => row.code_hash)).not.toEqual(codesBefore.map((row) => row.code_hash));
        expect(new Set(codes.map((row) => row.made_at))).toEqual(new Set([expiry - 1]));
      } else {
        expect(outcome).toEqual({ ok: false, code: "two_step_password_wrong" });
        expect(await recoveryRows(name)).toEqual(codesBefore);
        expect(await twoStepRows(name)).toEqual(stepsBefore);
        expect(await emailFailures(name)).toEqual([1]);
      }
    }
  });
});

describe("one deciding reading per operation", () => {
  it("reads the deciding clock exactly once in each of the eight operations, though it answers a later time on every call", async () => {
    const name = "one-reading";
    const { cookies } = await signedInAccount(name, T0);
    const key = newDeploymentKey();
    const now = T0 + MINUTE;
    const reads: Record<string, number> = {};
    const run = async <T>(label: string, at: number, operation: (instance: Installation, clock: () => number) => Promise<T>): Promise<T> => {
      const counting = countingClock(at);
      const value = valueOf(await inObject(name, (i) => operation(i, counting.clock)));
      reads[label] = counting.calls();
      return value;
    };

    const attempt = await run<SignInAttemptCounted>("attempt", now, (i, clock) => i.signIn.attempt({ email: EMAIL, address: UNKNOWN, cookies: {} }, now, clock));
    await run("complete", now, (i, clock) => i.signIn.complete(attempt.ticket, "success", now, clock));
    await run("twoStepState", now, (i, clock) => stateRead(i, cookies, key, now, clock));
    const on = await run<AccountCheckCounted>("accountCheck", now, (i, clock) => check(i, cookies, "turn_on", key, now, clock));
    const started = await run<TwoStepStarted>("startTwoStep", now, (i, clock) => start(i, cookies, on.ticket, key, now, clock));
    const secret = base32Decode(started.secret)!;
    const confirmCode = await totpAt(secret, stepAt(now));
    await run<RecoveryCodesMade>("confirmTwoStep", now, (i, clock) => confirm(i, cookies, started.setupId, confirmCode, key, now, clock));
    const later = now + 2 * STEP;
    const fresh = valueOf(await inObject(name, (i) => check(i, cookies, "fresh_codes", key, later)));
    const renewCode = await totpAt(secret, stepAt(later));
    await run<RecoveryCodesMade>("renewRecoveryCodes", later, (i, clock) => renew(i, cookies, fresh.ticket, renewCode, key, later, clock));
    const off = valueOf(await inObject(name, (i) => check(i, cookies, "turn_off", key, later)));
    await run("turnOffTwoStep", later, (i, clock) => turnOff(i, cookies, off.ticket, later, clock));

    expect(reads).toEqual({
      attempt: 1,
      complete: 1,
      twoStepState: 1,
      accountCheck: 1,
      startTwoStep: 1,
      confirmTwoStep: 1,
      renewRecoveryCodes: 1,
      turnOffTwoStep: 1,
    });
  });
});

// Through the installation object's operations, on the real clock (as second-step-round1.test.ts
// does for secondStep): an awaited step is wrapped so that, once it resolves, `Date.now` answers a
// time past the expiry under test. The request's time was read before, so only a clock read at the
// deciding step can see it. Both are restored in `finally`.

type Run = (raw: unknown) => Promise<unknown>;

async function throughOperation(
  name: string,
  operation: string,
  raw: unknown,
  wrap: (instance: Installation, moveClock: () => void) => () => void,
  advanceBy: number,
): Promise<{ outcome: Outcome<unknown>; later: number }> {
  let later = 0;
  const outcome = await runInDurableObject(stubFor(name), async (instance: Installation) => {
    const realNow = Date.now;
    const moveClock = () => {
      later = realNow() + advanceBy;
      Date.now = () => later;
    };
    const restore = wrap(instance, moveClock);
    try {
      return await refusedOr(() => (instance.ops.get(operation)!.run as Run)(raw));
    } finally {
      Date.now = realNow;
      restore();
    }
  });
  return { outcome, later };
}


/**
 * Wraps the method `method` of `target`, reached by element access, so the clock moves once it
 * resolves. Each row wraps the last await of its operation that a test can reach.
 */
function after(target: object, method: string): (instance: Installation, moveClock: () => void) => () => void {
  return (_instance, moveClock) => {
    const holder = target as Record<string, (...args: unknown[]) => Promise<unknown>>;
    const own = Object.prototype.hasOwnProperty.call(holder, method);
    const original = holder[method]!;
    holder[method] = async function (this: unknown, ...args: unknown[]) {
      const value = await original.apply(this, args);
      moveClock();
      return value;
    };
    return () => {
      if (own) holder[method] = original;
      else delete holder[method];
    };
  };
}

/** Runs `operation` with `method` of the target `pick` chooses wrapped; answers the outcome and the moved time. */
async function throughWrapped(name: string, operation: string, raw: unknown, pick: (instance: Installation) => object, method: string, advanceBy: number) {
  return throughOperation(name, operation, raw, (instance, moveClock) => after(pick(instance), method)(instance, moveClock), advanceBy);
}

describe("the deciding clock through the installation object's operations (D-15)", () => {
  it("signInAttempt: the ticket's expiry and the count's time are written from the real clock read at the deciding step", async () => {
    const name = "op-attempt";
    await signedInAccount(name, Date.now());
    // The attempt's last await.
    const { outcome, later } = await throughWrapped(name, "signInAttempt", { email: EMAIL, address: UNKNOWN, cookies: {} }, (i) => i.signIn, "presentedPendingHash", 2 * MINUTE);
    expect(later).toBeGreaterThan(0);
    const { ticket } = valueOf(outcome as Outcome<SignInAttemptCounted>);
    const [row] = await query<{ expires_at: number }>(name, `SELECT expires_at FROM ${TICKETS_TABLE} WHERE ticket = ?`, await hashTicket(ticket));
    expect(row!.expires_at).toBe(later + SIGNIN_TICKET_TTL_MS);
    expect((await countsOf(name)).byEmail[0]!.lastFailureAt).toBe(later);
  });

  it("completeSignIn: a ticket that expires while the session is prepared is signin_failed", async () => {
    const name = "op-complete";
    await signedInAccount(name, Date.now());
    const { ticket } = valueOf(await inObject(name, (i) => i.signIn.attempt({ email: EMAIL, address: UNKNOWN, cookies: {} }, Date.now())));
    const sessionsBefore = await sessionCount(name);
    // The later await (the pending token's hash) is a module function, not reachable; prepareSession is.
    const { outcome, later } = await throughWrapped(name, "completeSignIn", { ticket, outcome: "success" }, (i) => i.signIn, "prepareSession", SIGNIN_TICKET_TTL_MS + MINUTE);
    expect(later).toBeGreaterThan(0);
    expect(outcome).toEqual({ ok: false, code: "signin_failed" });
    expect(await sessionCount(name)).toBe(sessionsBefore);
  });

  it("accountCheck: a session that ends while the counting inputs are made is not_signed_in, counting nothing", async () => {
    const name = "op-check";
    // Signed in so long ago that the session has one minute left; used just now, so it is not idle (story 1.6 spec 2a).
    const { cookies } = await signedInAccount(name, Date.now() - SESSION_MAX_AGE_MS + MINUTE, Date.now());
    const { outcome, later } = await throughWrapped(
      name,
      "accountCheck",
      { gate: boundGateInput("twoStepStart", cookies), address: UNKNOWN, purpose: "turn_on", deploymentKey: newDeploymentKey() },
      (i) => i.signIn,
      "countingInputs",
      2 * MINUTE,
    );
    // The wrapped step is reached only after the entry checks pass.
    expect(later).toBeGreaterThan(0);
    expect(outcome).toEqual({ ok: false, code: "not_signed_in" });
    expect(await emailFailures(name)).toEqual([]);
  });

  it("startTwoStep: a ticket that expires while the secret is encrypted is two_step_password_wrong, writing no set-up", async () => {
    const name = "op-start";
    const { cookies } = await signedInAccount(name, Date.now());
    const key = newDeploymentKey();
    const { ticket } = valueOf(await inObject(name, (i) => check(i, cookies, "turn_on", key, Date.now())));
    const { outcome, later } = await throughWrapped(
      name,
      "startTwoStep",
      { gate: boundGateInput("twoStepStart", cookies), ticket, outcome: "success", deploymentKey: key },
      (i) => i.keyGuard,
      "encrypt",
      ACCOUNT_CHECK_TTL_MS + MINUTE,
    );
    expect(later).toBeGreaterThan(0);
    expect(outcome).toEqual({ ok: false, code: "two_step_password_wrong" });
    expect(await setupRows(name)).toEqual([]);
  });

  it("confirmTwoStep: a set-up that expires while the secret is re-encrypted is two_step_setup_expired, turning nothing on", async () => {
    const name = "op-confirm";
    // The set-up was started so long ago that it has one minute left.
    const base = Date.now() - TWO_STEP_SETUP_TTL_MS + MINUTE;
    const { cookies } = await signedInAccount(name, base);
    const key = newDeploymentKey();
    const { setupId, secret } = await startedAt(name, cookies, key, base);
    const code = await totpAt(secret, stepAt(Date.now()));
    const { outcome, later } = await throughWrapped(name, "confirmTwoStep", { gate: boundGateInput("twoStepConfirm", cookies), setupId, code, deploymentKey: key }, (i) => i.keyGuard, "encrypt", 2 * MINUTE);
    // The re-encryption is reached only after the entry checks and the code's match.
    expect(later).toBeGreaterThan(0);
    expect(outcome).toEqual({ ok: false, code: "two_step_setup_expired" });
    expect(await twoStepRows(name)).toEqual([]);
  });

  it("turnOffTwoStep: a ticket that expires while the operation runs is two_step_password_wrong, leaving two-step verification on", async () => {
    const name = "op-off";
    const { cookies, key } = await twoStepAccount(name, Date.now() - 10 * MINUTE);
    const { ticket } = valueOf(await inObject(name, (i) => check(i, cookies, "turn_off", key, Date.now())));
    // Its only await.
    const { outcome, later } = await throughWrapped(name, "turnOffTwoStep", { gate: boundGateInput("twoStepTurnOff", cookies), ticket, outcome: "success" }, (i) => i.signIn, "presentedSession", ACCOUNT_CHECK_TTL_MS + MINUTE);
    expect(later).toBeGreaterThan(0);
    expect(outcome).toEqual({ ok: false, code: "two_step_password_wrong" });
    expect(await twoStepRows(name)).toHaveLength(1);
  });

  it("renewRecoveryCodes: a ticket that expires while the secret is decrypted is two_step_password_wrong, replacing no code", async () => {
    const name = "op-renew";
    const { cookies, key, secret } = await twoStepAccount(name, Date.now() - 10 * MINUTE);
    const { ticket } = valueOf(await inObject(name, (i) => check(i, cookies, "fresh_codes", key, Date.now())));
    const code = await totpAt(secret, stepAt(Date.now()));
    const codesBefore = await recoveryRows(name);
    const { outcome, later } = await throughWrapped(
      name,
      "renewRecoveryCodes",
      { gate: boundGateInput("twoStepRecoveryCodes", cookies), ticket, outcome: "success", code, deploymentKey: key },
      (i) => i.keyGuard,
      "decrypt",
      ACCOUNT_CHECK_TTL_MS + MINUTE,
    );
    expect(later).toBeGreaterThan(0);
    expect(outcome).toEqual({ ok: false, code: "two_step_password_wrong" });
    expect(await recoveryRows(name)).toEqual(codesBefore);
  });
});

describe("the session check at the deciding time (review round 1)", () => {
  // The session, signed in at T0, ends at END: live at the request's time, ended at the deciding clock.
  const END = T0 + SESSION_MAX_AGE_MS;
  const checkAt = END - 2 * MINUTE;
  const entry = END - MINUTE;
  // Last used an hour before END, so the 30-day limit ends it, not the idle limit (story 1.6 spec 2a).
  const lastUse = END - 60 * MINUTE;

  it("twoStepState is not_signed_in when the session ends between the request's time and the deciding clock, and answers for it before (story 1.8, spec 6)", async () => {
    const name = "session-end-state";
    const { cookies } = await signedInAccount(name, T0, lastUse);
    const key = newDeploymentKey();
    expect(await inObject(name, (i) => stateRead(i, cookies, key, entry, () => END))).toEqual({ ok: false, code: "not_signed_in" });
    expect(valueOf(await inObject(name, (i) => stateRead(i, cookies, key, entry))).email).toBe(EMAIL);
  });

  it("startTwoStep is not_signed_in when the session ends between the request's time and the deciding clock, writing no set-up", async () => {
    const name = "session-end-start";
    const { cookies } = await signedInAccount(name, T0, lastUse);
    const key = newDeploymentKey();
    const { ticket } = valueOf(await inObject(name, (i) => check(i, cookies, "turn_on", key, checkAt)));
    expect(await inObject(name, (i) => start(i, cookies, ticket, key, entry, () => END))).toEqual({ ok: false, code: "not_signed_in" });
    expect(await setupRows(name)).toEqual([]);
    expect(await twoStepRows(name)).toEqual([]);
  });

  it("confirmTwoStep is not_signed_in when the session ends between the request's time and the deciding clock, turning nothing on", async () => {
    const name = "session-end-confirm";
    const { cookies } = await signedInAccount(name, T0, lastUse);
    const key = newDeploymentKey();
    const { setupId, secret } = await startedAt(name, cookies, key, checkAt);
    const code = await totpAt(secret, stepAt(entry));
    expect(await inObject(name, (i) => confirm(i, cookies, setupId, code, key, entry, () => END))).toEqual({ ok: false, code: "not_signed_in" });
    expect(await twoStepRows(name)).toEqual([]);
    expect(await recoveryRows(name)).toEqual([]);
  });

  it("confirmTwoStep is not_signed_in in the deciding step when the session is ended during its decryption, turning nothing on and keeping the set-up (story 1.8, spec 6: the decision after the await binds)", async () => {
    const name = "session-ended-during-confirm";
    const { cookies } = await signedInAccount(name, T0);
    const key = newDeploymentKey();
    const { setupId, secret } = await startedAt(name, cookies, key, T0 + MINUTE);
    const at = T0 + 2 * MINUTE;
    const code = await totpAt(secret, stepAt(at));
    const setupsBefore = await setupRows(name);
    const refused = await runInDurableObject(stubFor(name), async (i: Installation, state) => {
      const tokenHash = await sessionTokenHash(cookies[sessionCookieName(i.signIn.identifier())]!);
      return refusedOr(async () => {
        // Another request (a sign-out, say) ends the session while the set-up's secret is decrypted.
        const decrypt = i.keyGuard.decrypt;
        i.keyGuard.decrypt = async (...args: Parameters<typeof decrypt>) => {
          const plain = await decrypt.apply(i.keyGuard, args);
          state.storage.sql.exec(`DELETE FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, tokenHash);
          return plain;
        };
        try {
          return await confirm(i, cookies, setupId, code, key, at, () => at);
        } finally {
          i.keyGuard.decrypt = decrypt;
        }
      });
    });
    expect(refused).toEqual({ ok: false, code: "not_signed_in" });
    // The injected sign-out did end the session.
    expect(await sessionCount(name)).toBe(0);
    expect(await twoStepRows(name)).toEqual([]);
    expect(await recoveryRows(name)).toEqual([]);
    expect(await setupRows(name)).toEqual(setupsBefore);
  });

  it("turnOffTwoStep is not_signed_in when the session ends between the request's time and the deciding clock, leaving two-step verification on", async () => {
    const name = "session-end-off";
    const { cookies, key } = await twoStepAccount(name, T0, lastUse);
    const { ticket } = valueOf(await inObject(name, (i) => check(i, cookies, "turn_off", key, checkAt)));
    const codesBefore = await recoveryRows(name);
    const stepsBefore = await twoStepRows(name);
    expect(await inObject(name, (i) => turnOff(i, cookies, ticket, entry, () => END))).toEqual({ ok: false, code: "not_signed_in" });
    expect(await twoStepRows(name)).toEqual(stepsBefore);
    expect(await recoveryRows(name)).toEqual(codesBefore);
  });

  it("renewRecoveryCodes is not_signed_in when the session ends between the request's time and the deciding clock, replacing no code", async () => {
    const name = "session-end-renew";
    const { cookies, key, secret } = await twoStepAccount(name, T0, lastUse);
    const { ticket } = valueOf(await inObject(name, (i) => check(i, cookies, "fresh_codes", key, checkAt)));
    const code = await totpAt(secret, stepAt(entry));
    const codesBefore = await recoveryRows(name);
    const stepsBefore = await twoStepRows(name);
    expect(await inObject(name, (i) => renew(i, cookies, ticket, code, key, entry, () => END))).toEqual({ ok: false, code: "not_signed_in" });
    expect(await recoveryRows(name)).toEqual(codesBefore);
    expect(await twoStepRows(name)).toEqual(stepsBefore);
  });
});

// Story 1.13, spec 2 (D-6, review E2): the administrator recovery use through its registered
// operation, on the real clock: a code whose expiry passes while the email key is made is refused at
// the deciding step, writing nothing. The fingerprint and hashes are random values made here.
describe("the administrator recovery use's deciding clock (story 1.13, D-6)", () => {
  it("adminRecoveryUse: a code that expires during the email key's await is admin_recovery_expired, writing nothing", async () => {
    const name = "op-admin-recovery-use";
    const { id } = await signedInAccount(name, Date.now());
    const random = (bytes: number) => toBase64(crypto.getRandomValues(new Uint8Array(bytes)));
    const fingerprint = [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const code = { fingerprint, email: EMAIL, expiresAt: Date.now() + MINUTE };
    const { ticket } = valueOf(await inObject(name, (i) => i.adminRecovery.attempt({ ...code, address: UNKNOWN, matched: true }, Date.now())));
    const passwordHash = { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: random(16), hash: random(32) };
    const snapshot = () => query(name, `SELECT u.password_hash AS hash, (SELECT COUNT(*) FROM admin_recovery_used) AS used, (SELECT COUNT(*) FROM setup_tickets) AS tickets, (SELECT COUNT(*) FROM ${SESSIONS_TABLE}) AS sessions FROM ${USERS_TABLE} u WHERE u.id = ?`, id);
    const before = await snapshot();
    const { outcome, later } = await throughWrapped(name, "adminRecoveryUse", { ...code, ticket, passwordHash }, (i) => i.signIn, "emailKey", 2 * MINUTE);
    expect(later).toBeGreaterThan(code.expiresAt);
    expect(outcome).toEqual({ ok: false, code: "admin_recovery_expired" });
    expect(await snapshot()).toEqual(before);
  });
});

// SCRUM-279: hashing a ticket is awaited, so set-up's attempt and create and the recovery attempt take a deciding
// reading after it, as the others do.
describe("set-up's and administrator recovery's deciding clock (SCRUM-279)", () => {
  const hex = () => [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const later = T0 + 3 * SECOND;
  const ticketExpiries = (name: string) => query<{ expires_at: number }>(name, "SELECT expires_at FROM setup_tickets");

  it("SetupStore.attempt counts the attempt and dates its ticket at the deciding time, not the request's", async () => {
    const name = "setup-attempt";
    valueOf(await inObject(name, (i) => i.setup.attempt(UNKNOWN, hex(), T0, () => later)));
    expect(await ticketExpiries(name)).toEqual([{ expires_at: later + TICKET_TTL_MS }]);
    expect(valueOf(await inObject(name, (i) => i.setup.counts())).recent).toEqual([later]);
  });

  it("AdminRecoveryStore.attempt counts the attempt and dates its ticket at the deciding time, not the request's", async () => {
    const name = "recovery-attempt";
    await signedInAccount(name, T0);
    const code = { fingerprint: hex(), email: EMAIL, expiresAt: T0 + 30 * MINUTE };
    valueOf(await inObject(name, (i) => i.adminRecovery.attempt({ ...code, address: UNKNOWN, matched: true }, T0, () => later)));
    expect(await ticketExpiries(name)).toEqual([{ expires_at: later + TICKET_TTL_MS }]);
    expect(valueOf(await inObject(name, (i) => i.setup.counts())).recent).toEqual([later]);
  });

  it("SetupStore.createFirstAdministrator refuses a ticket that expires between the request's time and the deciding clock, making no account", async () => {
    const name = "setup-create";
    const fingerprint = hex();
    const { ticket } = valueOf(await inObject(name, (i) => i.setup.attempt(UNKNOWN, fingerprint, T0)));
    const random = (bytes: number) => toBase64(crypto.getRandomValues(new Uint8Array(bytes)));
    const input = createFirstAdministratorInput.parse({
      fingerprint,
      ticket,
      installationName: "Acme Security",
      publicAddress: "https://survey.acme.test",
      name: "Dana Admin",
      email: EMAIL,
      passwordHash: { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: random(16), hash: random(32) },
    });
    const expiry = T0 + TICKET_TTL_MS;
    expect(await inObject(name, (i) => i.setup.createFirstAdministrator(input, expiry - 1, () => expiry))).toEqual({ ok: false, code: "setup_code_wrong" });
    expect(await query(name, `SELECT id FROM ${USERS_TABLE}`)).toEqual([]);
    expect(await inObject(name, (i) => i.setup.createFirstAdministrator(input, expiry - 1))).toMatchObject({ ok: true });
  });
});
