import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { APP_HEADER, APP_HEADER_VALUE, ROUTES } from "../shared/routes";
import { normalisePassword } from "../shared/setup";
import { IDLE_LIMIT_MS } from "../shared/signin";
import { hashPassword, type PasswordHash } from "../server/auth/password";
import { handleRequest } from "../server/index";
import { newSessionToken, pendingCookieName, sha256Hex } from "../server/auth/session";
import type { Env } from "../server/env";
import type { Installation } from "../server/installation/Installation";
import { PENDING_TABLE, PRUNE_BATCH, signInAttemptInput, SIGNIN_RUNS_TABLE } from "../server/installation/signInStore";
import {
  ORIGIN,
  installationFor,
  jarFrom,
  post,
  readSession,
  refusalOf,
  SECOND_STEP_PATH,
  seedAccount,
  setCookiesOf,
  SIGN_IN_PATH,
  signedIn,
  TWO_STEP_TURN_OFF_PATH,
  turnedOnByRoutes,
  type Installed,
  type RequestOptions,
} from "./signin-helpers";

// Leaving a second step (SCRUM-293, SCRUM-297): the leave ends only what its own password step made, and a sign-in
// or second-step request refused as invalid keeps a usable pending cookie.

const PASSWORD = "correct horse battery staple";
const EMAIL = "dana@acme.test";
const HOUR = 3_600_000;
const RUN = "a1".repeat(16);
const OTHER_RUN = "b2".repeat(16);

let hash: PasswordHash;

beforeAll(async () => {
  hash = await hashPassword(normalisePassword(PASSWORD));
});

async function twoStepAccount(name: string) {
  const installed = installationFor(`leave:${name}`);
  await seedAccount(installed.stub, { email: EMAIL, hash });
  const cookies = await signedIn(installed.env, EMAIL, PASSWORD);
  const on = await turnedOnByRoutes(installed.env, cookies, PASSWORD);
  const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
  return { installed, cookies, on, identifier };
}

/** The password step named `run`: answers the browser's jar holding the pending cookie. */
async function pendingSignIn(target: Env, run: string, jar: Record<string, string> = {}): Promise<Record<string, string>> {
  const response = await post(target, SIGN_IN_PATH, { email: EMAIL, password: PASSWORD, run }, { cookies: jar });
  expect(response.status, await response.clone().text()).toBe(200);
  return jarFrom(response, jar);
}

async function complete(target: Env, jar: Record<string, string>, code: string, run?: string) {
  const response = await post(target, SECOND_STEP_PATH, { method: "code", code, ...(run ? { run } : {}) }, { cookies: jar });
  expect(response.status, await response.clone().text()).toBe(200);
  return jarFrom(response, jar);
}

async function leave(target: Env, run: string, options: RequestOptions = {}) {
  const response = await post(target, ROUTES.leaveSignIn.path, { run }, options);
  expect(response.status, await response.clone().text()).toBe(200);
  expect(response.headers.getSetCookie()).toEqual([]);
  return response.json();
}

const isSignedIn = async (target: Env, cookies: Record<string, string>) =>
  ((await (await readSession(target, { cookies })).json()) as { signedIn: boolean }).signedIn;

const sql = <T extends Record<string, SqlStorageValue>>(installed: Installed, query: string, ...bindings: unknown[]) =>
  runInDurableObject(installed.stub, (_i, state) => state.storage.sql.exec<T>(query, ...bindings).toArray());

const everything = async (installed: Installed) => {
  const tables = ["sessions", PENDING_TABLE, SIGNIN_RUNS_TABLE, "activity_log", "signin_tickets"];
  return JSON.stringify(await Promise.all(tables.map((table) => sql(installed, `SELECT * FROM ${table} ORDER BY 1`))));
};

const signedOutEntries = async (installed: Installed) => (await sql(installed, "SELECT id FROM activity_log WHERE kind = 'signed_out'")).length;

describe("POST /api/v1/session/leave-sign-in", { timeout: 120_000 }, () => {
  it("after the second step ends that run's session with one signed_out entry, leaves every other session and pending sign-in, and answers the same on a repeat", async () => {
    const { installed, cookies, on } = await twoStepAccount("after");
    const left = await complete(installed.env, await pendingSignIn(installed.env, RUN), await on.codes.next());
    const otherPending = await pendingSignIn(installed.env, OTHER_RUN);
    expect(await isSignedIn(installed.env, left)).toBe(true);
    const entries = await signedOutEntries(installed);

    expect(await leave(installed.env, RUN, { cookies })).toEqual({ sessionEnded: true });
    expect(await isSignedIn(installed.env, left)).toBe(false);
    expect(await isSignedIn(installed.env, cookies)).toBe(true);
    expect(await signedOutEntries(installed)).toBe(entries + 1);
    expect(await leave(installed.env, RUN)).toEqual({ sessionEnded: true });
    expect(await signedOutEntries(installed)).toBe(entries + 1);
    // The other run's pending sign-in still completes.
    expect(await isSignedIn(installed.env, await complete(installed.env, otherPending, await on.codes.next()))).toBe(true);
  });

  it("before the second step deletes the run's pending sign-in only, so the code is then refused as expired and no session is made", async () => {
    const { installed, on } = await twoStepAccount("before");
    const jar = await pendingSignIn(installed.env, RUN);
    const sessions = (await sql(installed, "SELECT token_hash FROM sessions")).length;
    expect(await leave(installed.env, RUN)).toEqual({ sessionEnded: false });
    const refused = await post(installed.env, SECOND_STEP_PATH, { method: "code", code: await on.codes.next() }, { cookies: jar });
    expect((await refusalOf(refused, [])).code).toBe("second_step_expired");
    expect((await sql(installed, "SELECT token_hash FROM sessions")).length).toBe(sessions);
  });

  // Two tabs share one cookie jar: each has its own run, and the pending cookie is the later password step's.
  async function twoTabs(name: string) {
    const account = await twoStepAccount(name);
    const tab1 = await pendingSignIn(account.installed.env, RUN);
    const jar = await pendingSignIn(account.installed.env, OTHER_RUN, tab1);
    const count = async () => (await sql(account.installed, "SELECT token_hash FROM sessions")).length;
    const sessions = await count();
    const code = await account.on.codes.next();
    const reply = await post(account.installed.env, SECOND_STEP_PATH, { method: "code", code, run: RUN }, { cookies: jar });
    return { ...account, jar, reply, count, sessions };
  }

  it("a code sent with another tab's pending cookie makes no session, so leaving in the tab that sent it misses none, and the other tab can still finish", async () => {
    const { installed, on, jar, reply, count, sessions } = await twoTabs("two-tabs-first");
    expect(await leave(installed.env, RUN)).toEqual({ sessionEnded: false });
    expect(await count(), "no session is left alive that no tab shows").toBe(sessions);
    const refusal = await refusalOf(reply, []);
    expect(refusal.code).toBe("second_step_expired");
    expect(refusal, "the field that marks another tab's run stays on the server").not.toHaveProperty("field");
    expect(reply.headers.getSetCookie(), "the other tab's pending cookie is kept").toEqual([]);
    expect((await sql(installed, `SELECT token_hash FROM ${PENDING_TABLE}`)).length).toBe(1);
    expect(await isSignedIn(installed.env, await complete(installed.env, jar, await on.codes.next(), OTHER_RUN))).toBe(true);
  });

  it("leaving in the tab whose cookie another tab's code was sent with ends no session", async () => {
    const { installed, count, sessions } = await twoTabs("two-tabs-second");
    expect(await leave(installed.env, OTHER_RUN)).toEqual({ sessionEnded: false });
    expect(await count()).toBe(sessions);
  });

  it("a refused run counts nothing and uses no code", async () => {
    const { installed, on } = await twoStepAccount("not-owned");
    const jar = await pendingSignIn(installed.env, RUN);
    const code = await on.codes.next();
    const before = await everything(installed);
    for (const sent of [code, "000000"]) {
      const refused = await post(installed.env, SECOND_STEP_PATH, { method: "code", code: sent, run: OTHER_RUN }, { cookies: jar });
      expect((await refusalOf(refused, [sent])).code).toBe("second_step_expired");
    }
    expect(await everything(installed)).toBe(before);
    expect(await isSignedIn(installed.env, await complete(installed.env, jar, code, RUN))).toBe(true);
  });

  it("ends a session past its idle limit but still stored, with no signed_out entry", async () => {
    const { installed, on } = await twoStepAccount("idle");
    const done = await complete(installed.env, await pendingSignIn(installed.env, RUN), await on.codes.next(), RUN);
    await sql(installed, "UPDATE sessions SET last_used_at = last_used_at - ?", IDLE_LIMIT_MS + 1000);
    const stored = (await sql(installed, "SELECT token_hash FROM sessions")).length;
    const entries = await signedOutEntries(installed);
    expect(await leave(installed.env, RUN)).toEqual({ sessionEnded: true });
    expect((await sql(installed, "SELECT token_hash FROM sessions")).length).toBe(stored - 1);
    expect(await signedOutEntries(installed)).toBe(entries);
    expect(await isSignedIn(installed.env, done)).toBe(false);
  });

  it("expired runs go with the bounded prune of a sign-in attempt, and a live one stays", async () => {
    const { installed } = await twoStepAccount("pruned");
    await pendingSignIn(installed.env, RUN);
    for (let index = 0; index < PRUNE_BATCH + 5; index += 1) {
      await sql(installed, `INSERT INTO ${SIGNIN_RUNS_TABLE} (run_hash, pending_hash, session_hash, expires_at) VALUES (?, 'gone', NULL, ?)`, `old-${index}`, Date.now() - 1000);
    }
    await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.attempt(signInAttemptInput.parse({ email: EMAIL, address: "203.0.113.7", cookies: {} }), Date.now()));
    const left = (await sql(installed, `SELECT run_hash FROM ${SIGNIN_RUNS_TABLE}`)).map((row) => row.run_hash as string);
    expect(left.filter((hashed) => hashed.startsWith("old-")).length).toBe(5);
    expect(left).toContain(await sha256Hex(RUN));
  });

  it("answers false and writes nothing for an unknown run and for a run past its hour, and is refused from another origin", async () => {
    const { installed, on } = await twoStepAccount("unknown");
    const done = await complete(installed.env, await pendingSignIn(installed.env, RUN), await on.codes.next());
    const before = await everything(installed);
    expect(await leave(installed.env, OTHER_RUN)).toEqual({ sessionEnded: false });
    const foreign = await post(installed.env, ROUTES.leaveSignIn.path, { run: RUN }, { origin: "https://elsewhere.test" });
    expect((await refusalOf(foreign, [])).code).toBe("origin_refused");
    expect(await everything(installed)).toBe(before);
    await sql(installed, `UPDATE ${SIGNIN_RUNS_TABLE} SET expires_at = ?`, Date.now() - 1);
    const expired = await everything(installed);
    expect(await leave(installed.env, RUN)).toEqual({ sessionEnded: false });
    expect(await everything(installed)).toBe(expired);
    expect(await isSignedIn(installed.env, done)).toBe(true);
  });

  it("stores only the run's SHA-256, keeps it an hour from the password step and again from the completion, and a run sent again reaches its newest pending sign-in only", async () => {
    const { installed, on } = await twoStepAccount("stored");
    type Row = { run_hash: string; pending_hash: string; session_hash: string | null; expires_at: number };
    const rows = () => sql<Row>(installed, `SELECT * FROM ${SIGNIN_RUNS_TABLE}`);
    const first = await pendingSignIn(installed.env, RUN);
    const started = Date.now();
    const second = await pendingSignIn(installed.env, RUN);
    const [row, ...rest] = await rows();
    expect(rest).toEqual([]);
    expect(row!.run_hash).toBe(await sha256Hex(RUN));
    expect(JSON.stringify(row)).not.toContain(RUN);
    expect(row!.session_hash).toBeNull();
    expect(row!.expires_at).toBeGreaterThanOrEqual(started + HOUR);
    expect(row!.expires_at).toBeLessThanOrEqual(Date.now() + HOUR);

    await sql(installed, `UPDATE ${SIGNIN_RUNS_TABLE} SET expires_at = ?`, Date.now() + 1000 * 60);
    const completing = Date.now();
    await complete(installed.env, second, await on.codes.next());
    const [completed] = await rows();
    expect(completed!.session_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(completed!.expires_at).toBeGreaterThanOrEqual(completing + HOUR);
    // The first pending sign-in, never presented again, is not the run's.
    expect(await leave(installed.env, RUN)).toEqual({ sessionEnded: true });
    expect((await sql(installed, `SELECT token_hash FROM ${PENDING_TABLE}`)).map((found) => found.token_hash)).toEqual([
      await sha256Hex(Object.values(first)[0]!),
    ]);
  });
});

describe("a request refused invalid_input with a pending cookie (SCRUM-297)", { timeout: 120_000 }, () => {
  const invalid = [
    [SIGN_IN_PATH, { email: "" }],
    [SECOND_STEP_PATH, { method: "code", code: "x" }],
  ] as const;

  it("keeps a usable cookie and writes nothing, clears one naming nothing usable, and makes no call without one", async () => {
    const { installed, identifier } = await twoStepAccount("router");
    const jar = await pendingSignIn(installed.env, RUN);
    const name = pendingCookieName(identifier);
    const cleared = (response: Response) => setCookiesOf(response).map((cookie) => [cookie.name, cookie.value]);
    for (const [path, body] of invalid) {
      const before = await everything(installed);
      const kept = await post(installed.env, path, body, { cookies: jar });
      expect((await refusalOf(kept, [])).code).toBe("invalid_input");
      expect(cleared(kept)).toEqual([]);
      expect(await everything(installed)).toBe(before);

      const calls = installed.calls.get("discardPending") ?? 0;
      const none = await post(installed.env, path, body);
      expect(cleared(none)).toEqual([]);
      expect(installed.calls.get("discardPending") ?? 0).toBe(calls);

      const dead = await post(installed.env, path, body, { cookies: { [name]: newSessionToken() } });
      expect(cleared(dead)).toEqual([[name, ""]]);
    }
    // A live row the second step would refuse: the password was replaced.
    await sql(installed, `UPDATE ${PENDING_TABLE} SET hash_identity = 'replaced'`);
    const stale = await post(installed.env, SECOND_STEP_PATH, invalid[1][1], { cookies: jar });
    expect(cleared(stale)).toEqual([[name, ""]]);
  });

  it("clears a cookie naming an expired row or an inactive account's, and one sent with malformed JSON", async () => {
    const { installed, identifier } = await twoStepAccount("router-dead");
    const name = pendingCookieName(identifier);
    const cleared = (response: Response) => setCookiesOf(response).map((cookie) => [cookie.name, cookie.value]);
    const [path, body] = invalid[1];
    let jar = await pendingSignIn(installed.env, RUN);
    await sql(installed, `UPDATE ${PENDING_TABLE} SET expires_at = ?`, Date.now() - 1);
    expect(cleared(await post(installed.env, path, body, { cookies: jar }))).toEqual([[name, ""]]);
    jar = await pendingSignIn(installed.env, RUN);
    await sql(installed, "UPDATE users SET active = 0");
    expect(cleared(await post(installed.env, path, body, { cookies: jar }))).toEqual([[name, ""]]);
    for (const [route] of invalid) {
      const request = new Request(ORIGIN + route, {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN, [APP_HEADER]: APP_HEADER_VALUE, cookie: `${name}=${newSessionToken()}` },
        body: "{",
      });
      const malformed = await handleRequest(request, installed.env);
      expect((await refusalOf(malformed, [])).code).toBe("invalid_input");
      expect(cleared(malformed)).toEqual([[name, ""]]);
    }
  });

  it("looks at no pending cookie for a request from another origin", async () => {
    const { installed } = await twoStepAccount("router-origin");
    const jar = await pendingSignIn(installed.env, RUN);
    for (const [path, body] of invalid) {
      const foreign = await post(installed.env, path, body, { cookies: jar, origin: "https://elsewhere.test" });
      expect((await refusalOf(foreign, [])).code).toBe("origin_refused");
      expect(foreign.headers.getSetCookie()).toEqual([]);
    }
    expect(installed.calls.get("discardPending")).toBeUndefined();
  });

  it("turning two-step verification off deletes the account's pending second steps (SCRUM-297)", async () => {
    const { installed, cookies } = await twoStepAccount("turn-off");
    await pendingSignIn(installed.env, RUN);
    const accountId = ((await (await readSession(installed.env, { cookies })).json()) as { accountId: string }).accountId;
    expect((await sql(installed, `SELECT token_hash FROM ${PENDING_TABLE}`)).length).toBe(1);
    const off = await post(installed.env, TWO_STEP_TURN_OFF_PATH, { accountId, password: PASSWORD }, { cookies });
    expect(off.status, await off.clone().text()).toBe(200);
    expect((await sql(installed, `SELECT token_hash FROM ${PENDING_TABLE}`)).length).toBe(0);
  });
});
