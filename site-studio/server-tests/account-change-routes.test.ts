import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { APP_HEADER, APP_HEADER_VALUE, getsSessionCookie, isOriginChecked, ROUTES } from "../shared/routes";
import { normalisePassword } from "../shared/setup";
import { markerCookieName } from "../server/auth/marker";
import { HASH_QUEUE_MAX_WAITING, hashPassword, hashQueue, type PasswordHash } from "../server/auth/password";
import { sessionCookieName } from "../server/auth/session";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import type { Installation } from "../server/installation/Installation";
import { SESSION_ROTATIONS_TABLE, SESSIONS_TABLE } from "../server/installation/signInStore";
import { ACCOUNT_PASSWORD_TICKETS_TABLE } from "../server/installation/twoStepStore";
import {
  fillBehindRunningHash,
  get,
  holdHashSlot,
  installationFor,
  jarFrom,
  ORIGIN,
  post,
  readSession,
  refusalOf,
  seedAccount,
  setCookiesOf,
  signedIn,
  signIn,
  TWO_STEP_PATH,
  turnedOnByRoutes,
  until,
  type Installed,
  type RequestOptions,
  type Wrap,
} from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// Story 1.6, spec 4b (D-5, D-7, D-8, D-9; C1 and C2 as ruled): the name, password and
// sign-out-others routes, through the router. Each test has its own installation object. Every
// password and address is made up for the test; the addresses are documentation addresses.

const NAME_PATH = "/api/v1/account/name";
const PASSWORD_PATH = "/api/v1/account/password";
const SIGN_OUT_OTHERS_PATH = "/api/v1/account/sessions/sign-out-others";
const ACCOUNT_PATH = "/api/v1/account";
const PASSWORD = "correct horse battery staple";
const WRONG = "not the right password at all";
const NEW_PASSWORD = "a brand new long password";
const OTHER_NEW_PASSWORD = "another brand new password";
const EMAIL = "dana@acme.test";
const OTHER_EMAIL = "robin@acme.test";

let hash: PasswordHash;

beforeAll(async () => {
  hash = await hashPassword(normalisePassword(PASSWORD));
});

interface Account {
  installed: Installed;
  accountId: string;
  identifier: string;
  cookies: Record<string, string>;
}

async function signedInAccount(name: string, wrap?: Wrap): Promise<Account> {
  const installed = installationFor(`account-change-routes:${name}`, wrap);
  const accountId = await seedAccount(installed.stub, { email: EMAIL, hash });
  const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
  const cookies = await signedIn(installed.env, EMAIL, PASSWORD);
  return { installed, accountId, identifier, cookies };
}

function changeName(account: Account, body: unknown, options: RequestOptions = {}) {
  return post(account.installed.env, NAME_PATH, body, { cookies: account.cookies, ...options });
}

function changePassword(account: Account, body: Record<string, unknown> = {}, options: RequestOptions = {}, target: Env = account.installed.env) {
  return post(target, PASSWORD_PATH, { accountId: account.accountId, currentPassword: PASSWORD, newPassword: NEW_PASSWORD, ...body }, { cookies: account.cookies, ...options });
}

function signOutOthers(account: Account, body: Record<string, unknown> = {}, options: RequestOptions = {}) {
  return post(account.installed.env, SIGN_OUT_OTHERS_PATH, { accountId: account.accountId, ...body }, { cookies: account.cookies, ...options });
}

function countsOf(installed: Installed) {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.counts());
}

async function emailFailures(installed: Installed): Promise<number> {
  return (await countsOf(installed)).byEmail[0]?.failures ?? 0;
}

function rows(installed: Installed, table: string): Promise<Record<string, SqlStorageValue>[]> {
  return runInDurableObject(installed.stub, (_i, state) => state.storage.sql.exec(`SELECT * FROM ${table}`).toArray());
}

function storedName(installed: Installed, accountId: string): Promise<string | undefined> {
  return runInDurableObject(installed.stub, (_i, state) =>
    state.storage.sql.exec<{ name: string }>("SELECT name FROM users WHERE id = ?", accountId).toArray()[0]?.name,
  );
}

function lastUses(installed: Installed): Promise<number[]> {
  return runInDurableObject(installed.stub, (_i, state) =>
    state.storage.sql.exec<{ last_used_at: number }>(`SELECT last_used_at FROM ${SESSIONS_TABLE} ORDER BY token_hash`).toArray().map((row) => row.last_used_at),
  );
}

/** Moves every session's last use back a minute (ruling 7: through the object, before the request). */
async function agedLastUses(installed: Installed): Promise<number[]> {
  await runInDurableObject(installed.stub, (_i, state) => {
    state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET last_used_at = last_used_at - 60000`);
  });
  return lastUses(installed);
}

async function signedInStatus(installed: Installed, cookies: Record<string, string>): Promise<boolean> {
  const response = await readSession(installed.env, { cookies });
  return ((await response.json()) as { signedIn: boolean }).signedIn;
}

/** A sign-in's status: 200 for a right password, 401 otherwise. */
async function signInStatus(installed: Installed, password: string): Promise<number> {
  const response = await signIn(installed.env, EMAIL, password);
  await response.arrayBuffer();
  return response.status;
}

/** Holds the hash queue full (holdHashSlot plus 20 waiting) until released. */
function fullQueue() {
  const release = holdHashSlot();
  const waiting = Array.from({ length: HASH_QUEUE_MAX_WAITING }, () => hashQueue.run(async () => undefined));
  return async () => {
    await release();
    await Promise.all(waiting);
  };
}

/** Counts the hash queue's runs while `work` runs. */
async function queueRuns<T>(work: () => Promise<T>): Promise<{ runs: number; result: T }> {
  const original = hashQueue.run;
  let runs = 0;
  hashQueue.run = function (this: typeof hashQueue, ...args: Parameters<typeof original>) {
    runs += 1;
    return original.apply(this, args);
  } as typeof original;
  try {
    const result = await work();
    return { runs, result };
  } finally {
    hashQueue.run = original;
  }
}

/**
 * Runs `work` with `atStart` called as the first hash queue task of it starts (the current
 * password's check), inside that task, before the hash runs.
 */
async function whileCheckRuns<T>(atStart: () => void, work: () => Promise<T>): Promise<T> {
  const original = hashQueue.run;
  hashQueue.run = function (this: typeof hashQueue, task: () => Promise<unknown>, signal?: AbortSignal) {
    hashQueue.run = original;
    return original.call(
      this,
      () => {
        atStart();
        return task();
      },
      signal,
    );
  } as typeof original;
  try {
    return await work();
  } finally {
    hashQueue.run = original;
  }
}

function cookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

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

/** Runs `work` with every console line kept in `lines` instead of printed. */
async function logged<T>(lines: string[], work: () => Promise<T>): Promise<T> {
  const methods = ["log", "info", "warn", "error", "debug"] as const;
  const saved = methods.map((method) => console[method]);
  for (const method of methods) {
    console[method] = (...args: unknown[]) => {
      lines.push(args.map((arg) => (typeof arg === "string" ? arg : (JSON.stringify(arg) ?? String(arg)))).join(" "));
    };
  }
  try {
    return await work();
  } finally {
    methods.forEach((method, index) => (console[method] = saved[index]!));
  }
}

/** The new session cookie a reply sets: a different value under the same name. */
function rotatedCookies(account: Account, response: Response): Record<string, string> {
  const name = sessionCookieName(account.identifier);
  const set = setCookiesOf(response).filter((cookie) => cookie.name === name);
  expect(set).toHaveLength(1);
  expect(set[0]!.value).not.toBe(account.cookies[name]);
  expect(set[0]!.value.length).toBeGreaterThan(0);
  return jarFrom(response, account.cookies);
}

describe("the three account-changing routes (story 1.6, D-8, standing rules 2, 7 and 13)", { timeout: 120_000 }, () => {
  const cases = [
    ["name", NAME_PATH, (a: Account) => ({ accountId: a.accountId, name: "Dana Renamed" })],
    ["password", PASSWORD_PATH, (a: Account) => ({ accountId: a.accountId, currentPassword: PASSWORD, newPassword: NEW_PASSWORD })],
    ["sign out others", SIGN_OUT_OTHERS_PATH, (a: Account) => ({ accountId: a.accountId })],
  ] as const;

  it("are declared POST, person only with the page binding (so origin-checked and getting the session cookie), and counted as use", () => {
    for (const [id, path] of [
      ["accountName", NAME_PATH],
      ["accountPassword", PASSWORD_PATH],
      ["signOutOthers", SIGN_OUT_OTHERS_PATH],
    ] as const) {
      const route = ROUTES[id];
      expect([route.method, route.path], id).toEqual(["POST", path]);
      expect([route.class, route.bindsAccount], id).toEqual(["personOnly", true]);
      expect(isOriginChecked(route), id).toBe(true);
      expect(getsSessionCookie(route), id).toBe(true);
      expect(route.countsAsUse, id).toBe(true);
    }
  });

  it("refuse each without Origin or without the app's header with origin_refused, changing and recording nothing (Origin; standing rule 13)", async () => {
    const account = await signedInAccount("origin");
    const other = await signedIn(account.installed.env, EMAIL, PASSWORD);
    for (const [what, path, body] of cases) {
      for (const options of [{ origin: null }, { header: null }, { origin: "https://elsewhere.acme.test" }] as RequestOptions[]) {
        const aged = await agedLastUses(account.installed);
        const countsBefore = await countsOf(account.installed);
        account.installed.calls.clear();
        const response = await post(account.installed.env, path, body(account), { cookies: account.cookies, ...options });
        expect(response.status, what).toBe(403);
        expect(await refusalOf(response, [PASSWORD, NEW_PASSWORD]), what).toEqual({ code: "origin_refused", message: REFUSALS.origin_refused.message });
        expect(response.headers.getSetCookie(), what).toEqual([]);
        expect([...account.installed.calls.keys()], what).toEqual([]);
        expect(await lastUses(account.installed), what).toEqual(aged);
        expect(await countsOf(account.installed), what).toEqual(countsBefore);
      }
    }
    expect(await storedName(account.installed, account.accountId)).toBe("Dana Admin");
    expect(await signInStatus(account.installed, PASSWORD)).toBe(200);
    expect(await signedInStatus(account.installed, other)).toBe(true);
    expect(await signedInStatus(account.installed, account.cookies)).toBe(true);
  });

  it("refuse each without a session with 401 not_signed_in, counting, hashing and setting nothing (No session)", async () => {
    const account = await signedInAccount("no-session");
    const countsBefore = await countsOf(account.installed);
    for (const cookies of [{}, { [sessionCookieName(account.identifier)]: "A".repeat(43) }]) {
      for (const [what, path, body] of cases) {
        account.installed.calls.clear();
        const { runs, result: response } = await queueRuns(() => post(account.installed.env, path, body(account), { cookies }));
        expect(response.status, what).toBe(401);
        expect((await refusalOf(response, [PASSWORD, NEW_PASSWORD])).code, what).toBe("not_signed_in");
        expect(response.headers.getSetCookie(), what).toEqual([]);
        expect(runs, what).toBe(0);
        expect(account.installed.calls.get("accountCheck"), what).toBeUndefined();
      }
    }
    expect(await countsOf(account.installed)).toEqual(countsBefore);
    expect(await storedName(account.installed, account.accountId)).toBe("Dana Admin");
    expect(await signInStatus(account.installed, PASSWORD)).toBe(200);
  });

  it("refuse an accountId that is missing, empty or over 100 characters as invalid_input naming accountId, before anything is called", async () => {
    const account = await signedInAccount("account-id");
    for (const [what, path, body] of cases) {
      for (const accountId of [undefined, "", "a".repeat(101)]) {
        const sent: Record<string, unknown> = { ...body(account) };
        if (accountId === undefined) delete sent.accountId;
        else sent.accountId = accountId;
        account.installed.calls.clear();
        const response = await post(account.installed.env, path, sent, { cookies: account.cookies });
        expect(response.status, what).toBe(400);
        expect((await refusalOf(response, [PASSWORD, NEW_PASSWORD])).field, what).toBe("accountId");
        expect([...account.installed.calls.keys()], what).toEqual([]);
      }
    }
  });
});

describe("POST /api/v1/account/name (story 1.6, D-8)", { timeout: 60_000 }, () => {
  it("stores a trimmed name and answers it, recording the use; the session read names it", async () => {
    const account = await signedInAccount("name");
    const [aged] = await agedLastUses(account.installed);
    const response = await changeName(account, { accountId: account.accountId, name: "  Dana Renamed  " });
    // A counted use (D-1): the router moved the session's last use forward.
    expect((await lastUses(account.installed))[0]!).toBeGreaterThan(aged!);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ name: "Dana Renamed" });
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(await storedName(account.installed, account.accountId)).toBe("Dana Renamed");
    const session = await readSession(account.installed.env, { cookies: account.cookies });
    expect(await session.json()).toMatchObject({ signedIn: true, name: "Dana Renamed", accountId: account.accountId });
  });

  it("refuses an empty name and one of 81 characters as invalid_input naming name, changing nothing (Name)", async () => {
    const account = await signedInAccount("name-rules");
    for (const name of ["", "   ", "a".repeat(81)]) {
      const response = await changeName(account, { accountId: account.accountId, name });
      expect(response.status).toBe(400);
      expect(await refusalOf(response, name.trim() ? [name] : [])).toEqual({ code: "invalid_input", message: REFUSALS.invalid_input.message, field: "name" });
    }
    expect((await changeName(account, { accountId: account.accountId, name: "a".repeat(80) })).status).toBe(200);
    expect(await storedName(account.installed, account.accountId)).toBe("a".repeat(80));
  });

  it("with another account's accountId is refused 409 account_changed and changes nothing (Name, wrong account)", async () => {
    const account = await signedInAccount("name-wrong-account");
    const otherId = await seedAccount(account.installed.stub, { email: OTHER_EMAIL, hash, name: "Robin Other" });
    const response = await changeName(account, { accountId: otherId, name: "Taken Over" });
    expect(response.status).toBe(409);
    expect(await refusalOf(response, ["Taken Over"])).toEqual({ code: "account_changed", message: REFUSALS.account_changed.message });
    expect(await storedName(account.installed, account.accountId)).toBe("Dana Admin");
    expect(await storedName(account.installed, otherId)).toBe("Robin Other");
  });
});

describe("POST /api/v1/account/password (story 1.6, D-5, criterion 3)", { timeout: 180_000 }, () => {
  it("with the right current password changes it: the old one is refused at sign-in, the new one accepted, the other sessions signed out, this one kept under a new cookie and a fresh marker (Password, success; criterion 3)", async () => {
    const account = await signedInAccount("success");
    const others = [await signedIn(account.installed.env, EMAIL, PASSWORD), await signedIn(account.installed.env, EMAIL, PASSWORD)];
    const response = await changePassword(account);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ sessionsEnded: 2 });
    // The ticket consumed and the check's count cleared (review round 1).
    expect(await rows(account.installed, ACCOUNT_PASSWORD_TICKETS_TABLE)).toEqual([]);
    expect(await emailFailures(account.installed)).toBe(0);
    const names = setCookiesOf(response).map((cookie) => cookie.name).sort();
    expect(names).toEqual([markerCookieName(account.identifier), sessionCookieName(account.identifier)].sort());
    const fresh = rotatedCookies(account, response);
    expect(fresh[markerCookieName(account.identifier)]).not.toBe(account.cookies[markerCookieName(account.identifier)]);

    for (const cookies of others) expect(await signedInStatus(account.installed, cookies)).toBe(false);
    expect(await signedInStatus(account.installed, fresh)).toBe(true);
    expect(await signInStatus(account.installed, PASSWORD)).toBe(401);
    expect(await signInStatus(account.installed, NEW_PASSWORD)).toBe(200);
  });

  it("with a wrong current password is refused 403 account_password_wrong, counted, with one hash run and the password unchanged (Password, wrong current; criterion 3)", async () => {
    const account = await signedInAccount("wrong");
    const other = await signedIn(account.installed.env, EMAIL, PASSWORD);
    const before = await emailFailures(account.installed);
    account.installed.calls.clear();
    const { runs, result: response } = await queueRuns(() => changePassword(account, { currentPassword: WRONG }));
    expect(response.status).toBe(403);
    expect(await refusalOf(response, [WRONG, NEW_PASSWORD])).toEqual({ code: "account_password_wrong", message: REFUSALS.account_password_wrong.message });
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(runs).toBe(1);
    expect(account.installed.calls.get("changePassword")).toBe(1);
    expect(await emailFailures(account.installed)).toBe(before + 1);
    expect(await rows(account.installed, ACCOUNT_PASSWORD_TICKETS_TABLE)).toEqual([]);
    expect(await signedInStatus(account.installed, other)).toBe(true);
    expect(await signedInStatus(account.installed, account.cookies)).toBe(true);
    expect(await signInStatus(account.installed, NEW_PASSWORD)).toBe(401);
    expect(await signInStatus(account.installed, PASSWORD)).toBe(200);
  });

  it("refuses a new password of 11 or 129 characters, or equal to the email, as invalid_input naming newPassword before anything is counted; five equal-to-email refusals raise no count (Password, rules; criterion 3)", async () => {
    const account = await signedInAccount("rules");
    const countsBefore = await countsOf(account.installed);
    // Five equal the email once letter case and NFKC are applied (the fourth has a full-width "ｄ").
    const tries = ["a".repeat(11), "a".repeat(129), EMAIL, "Dana@Acme.Test", EMAIL.toUpperCase(), "ｄana@acme.test", "dana@ACME.test"];
    account.installed.calls.clear();
    for (const newPassword of tries) {
      const response = await changePassword(account, { newPassword });
      expect(response.status, newPassword).toBe(400);
      expect(await refusalOf(response, [PASSWORD, newPassword]), newPassword).toEqual({
        code: "invalid_input",
        message: REFUSALS.invalid_input.message,
        field: "newPassword",
      });
    }
    // Five of the seven are equal to the email, each read against the account's own email.
    expect(account.installed.calls.get("accountProfile")).toBe(5);
    expect(account.installed.calls.get("accountCheck")).toBeUndefined();
    expect(account.installed.calls.get("changePassword")).toBeUndefined();
    expect(await countsOf(account.installed)).toEqual(countsBefore);
    expect(await signInStatus(account.installed, PASSWORD)).toBe(200);
  });

  it("refuses a new password equal to the email once spaces around it are ignored, naming newPassword before anything is counted; a spaced new password that is not the email is kept as typed (SCRUM-312)", async () => {
    const account = await signedInAccount("rules-spaced");
    const countsBefore = await countsOf(account.installed);
    const tries = [`  ${EMAIL}  `, ` ${EMAIL.toUpperCase()}`, "Dana@Acme.Test\t ", ` ${EMAIL}　`];
    account.installed.calls.clear();
    for (const newPassword of tries) {
      const response = await changePassword(account, { newPassword });
      expect(response.status, JSON.stringify(newPassword)).toBe(400);
      expect(await refusalOf(response, [PASSWORD, newPassword]), JSON.stringify(newPassword)).toEqual({
        code: "invalid_input",
        message: REFUSALS.invalid_input.message,
        field: "newPassword",
      });
    }
    expect(account.installed.calls.get("accountProfile")).toBe(tries.length);
    expect(account.installed.calls.get("accountCheck")).toBeUndefined();
    expect(account.installed.calls.get("changePassword")).toBeUndefined();
    expect(await countsOf(account.installed)).toEqual(countsBefore);
    // Spaces around a new password that is not the email stay part of it.
    const spaced = `  ${NEW_PASSWORD}  `;
    expect((await changePassword(account, { newPassword: spaced })).status).toBe(200);
    expect(await signInStatus(account.installed, NEW_PASSWORD)).toBe(401);
    expect(await signInStatus(account.installed, spaced)).toBe(200);
  });

  it("refuses a current password that is empty or over 1024 units as invalid_input naming currentPassword, counting nothing", async () => {
    const account = await signedInAccount("current-rules");
    const countsBefore = await countsOf(account.installed);
    for (const currentPassword of ["", "a".repeat(1025)]) {
      const response = await changePassword(account, { currentPassword });
      expect(response.status).toBe(400);
      expect((await refusalOf(response, currentPassword ? [currentPassword] : [])).field).toBe("currentPassword");
    }
    expect(await countsOf(account.installed)).toEqual(countsBefore);
  });

  it("with a full hash queue is refused 503 signin_busy before anything is counted (Password, busy; criterion 3)", async () => {
    const account = await signedInAccount("busy");
    const countsBefore = await countsOf(account.installed);
    account.installed.calls.clear();
    const release = fullQueue();
    let response: Response;
    try {
      expect(hashQueue.hasRoom()).toBe(false);
      response = await changePassword(account);
    } finally {
      await release();
    }
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("5");
    expect(await refusalOf(response, [PASSWORD, NEW_PASSWORD])).toEqual({ code: "signin_busy", message: REFUSALS.signin_busy.message });
    // Only the router's counted use: no profile read, no check, no completion.
    expect([...account.installed.calls.entries()]).toEqual([["recordUse", 1]]);
    expect(await countsOf(account.installed)).toEqual(countsBefore);
    expect(await signInStatus(account.installed, PASSWORD)).toBe(200);
  });

  it("with the queue filled after the current password was let through: 503 signin_busy, the count raised, the password unchanged and the ticket consumed (Password, busy second hash; C2)", async () => {
    const account = await signedInAccount("busy-second");
    const other = await signedIn(account.installed.env, EMAIL, PASSWORD);
    const before = await emailFailures(account.installed);
    account.installed.calls.clear();
    // The queue is filled as the current password's check starts running: scrypt may hold the
    // isolate while it runs, so no timer could see it running. The fill relies on the request
    // asking for its next hash only after a microtask the first waiter's refill runs in first
    // (`fillBehindRunningHash`).
    let filled: ReturnType<typeof fillBehindRunningHash> | null = null;
    let response: Response;
    try {
      response = await whileCheckRuns(() => (filled = fillBehindRunningHash()), () => changePassword(account));
    } finally {
      if (filled) await (filled as ReturnType<typeof fillBehindRunningHash>).release();
    }
    expect(filled).not.toBeNull();
    expect((filled as unknown as ReturnType<typeof fillBehindRunningHash>).startedWith).toMatchObject({ active: 1, waiting: 0 });
    expect(response.status).toBe(503);
    expect(await refusalOf(response, [PASSWORD, NEW_PASSWORD])).toEqual({ code: "signin_busy", message: REFUSALS.signin_busy.message });
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(account.installed.calls.get("accountCheck")).toBe(1);
    // The ticket completed as a failure: consumed, the count left raised.
    expect(account.installed.calls.get("changePassword")).toBe(1);
    expect(await rows(account.installed, ACCOUNT_PASSWORD_TICKETS_TABLE)).toEqual([]);
    expect(await emailFailures(account.installed)).toBe(before + 1);
    expect(await signedInStatus(account.installed, other)).toBe(true);
    expect(await signInStatus(account.installed, NEW_PASSWORD)).toBe(401);
    expect(await signInStatus(account.installed, PASSWORD)).toBe(200);
  });

  it("runs exactly two hashes through the queue for a change: the current password's check and the new hash (Password, two runs)", async () => {
    const account = await signedInAccount("two-runs");
    const { runs, result: response } = await queueRuns(() => changePassword(account));
    expect(response.status, await response.clone().text()).toBe(200);
    expect(runs).toBe(2);
    expect(await signInStatus(account.installed, NEW_PASSWORD)).toBe(200);
  });

  it("succeeds with two-step verification off, with no deployment key, and with a key that does not match, passing no key to its check (Password, two-step off / no key / key mismatch)", async () => {
    const recorded: { operation: string; input: Record<string, unknown> | null }[] = [];
    const wrap: Wrap = (operation, init, send) => {
      recorded.push({ operation, input: JSON.parse(String(init?.body ?? "null")) });
      return send();
    };
    // Two-step off, no key.
    const off = await signedInAccount("off-no-key", wrap);
    let response = await changePassword(off, {}, {}, { ...off.installed.env, DEPLOYMENT_KEY: null } as unknown as Env);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await signInStatus(off.installed, NEW_PASSWORD)).toBe(200);

    // Two-step on (a fingerprint stored), then no key and a key that does not match.
    const on = await signedInAccount("on-keys", wrap);
    await turnedOnByRoutes(on.installed.env, on.cookies, PASSWORD);
    response = await changePassword(on, {}, {}, { ...on.installed.env, DEPLOYMENT_KEY: null } as unknown as Env);
    expect(response.status, await response.clone().text()).toBe(200);
    const afterFirst = { ...on, cookies: jarFrom(response, on.cookies) };
    const mismatched = { ...on.installed.env, DEPLOYMENT_KEY: newDeploymentKey() } as Env;
    const state = await get(mismatched, TWO_STEP_PATH, { cookies: afterFirst.cookies });
    expect(((await state.json()) as { availability: string }).availability).toBe("key_mismatch");
    response = await changePassword(afterFirst, { currentPassword: NEW_PASSWORD, newPassword: OTHER_NEW_PASSWORD }, {}, mismatched);
    expect(response.status, await response.clone().text()).toBe(200);

    const checks = recorded.filter((call) => call.operation === "accountCheck" && call.input?.purpose === "change_password");
    expect(checks).toHaveLength(3);
    for (const check of checks) expect(check.input).not.toHaveProperty("deploymentKey");
    for (const call of recorded.filter((entry) => entry.operation === "changePassword" || entry.operation === "accountProfile")) {
      expect(call.input).not.toHaveProperty("deploymentKey");
    }
  });

  it("a second change sent on the same cookie while the first is in flight answers not_signed_in, and the password is the first change's (Second change in flight)", async () => {
    const account = await signedInAccount("in-flight");
    const first = changePassword(account);
    await until(() => (account.installed.calls.get("accountCheck") ?? 0) >= 1, "the first change's check");
    const second = changePassword(account, { newPassword: OTHER_NEW_PASSWORD });
    const replies = await Promise.all([first, second]);
    const statuses = replies.map((reply) => reply.status).sort();
    expect(statuses).toEqual([200, 401]);
    const winner = replies.findIndex((reply) => reply.status === 200);
    const loser = replies[1 - winner]!;
    expect(await refusalOf(loser, [PASSWORD, NEW_PASSWORD, OTHER_NEW_PASSWORD])).toEqual({ code: "not_signed_in", message: REFUSALS.not_signed_in.message });
    // No ticket is left either way: the second, sent while the first was in flight, meets the
    // rotated-away session at its profile read before it is counted (scrypt holds the isolate, so its
    // reads run after the first completes), or, if it was counted, its ticket is consumed or deleted
    // by the first's success; that count is D-5's accepted cost.
    expect(account.installed.calls.get("accountCheck") ?? 0).toBeGreaterThanOrEqual(1);
    expect(await rows(account.installed, ACCOUNT_PASSWORD_TICKETS_TABLE)).toEqual([]);
    const kept = winner === 0 ? NEW_PASSWORD : OTHER_NEW_PASSWORD;
    const lost = winner === 0 ? OTHER_NEW_PASSWORD : NEW_PASSWORD;
    expect(await signInStatus(account.installed, lost)).toBe(401);
    expect(await signInStatus(account.installed, kept)).toBe(200);

    // A double submit after the first reply, on the old cookie, meets the rotated-away session too.
    const again = await changePassword(account, { currentPassword: kept, newPassword: lost });
    expect(again.status).toBe(401);
    expect((await refusalOf(again, [kept, lost])).code).toBe("not_signed_in");
    expect(await signInStatus(account.installed, kept)).toBe(200);
  });

  it("with another account's accountId is refused 409 account_changed before counting, changing nothing", async () => {
    const account = await signedInAccount("password-wrong-account");
    const otherId = await seedAccount(account.installed.stub, { email: OTHER_EMAIL, hash, name: "Robin Other" });
    const countsBefore = await countsOf(account.installed);
    const response = await changePassword(account, { accountId: otherId });
    expect(response.status).toBe(409);
    expect((await refusalOf(response, [PASSWORD, NEW_PASSWORD])).code).toBe("account_changed");
    expect(await countsOf(account.installed)).toEqual(countsBefore);
    expect(await signInStatus(account.installed, PASSWORD)).toBe(200);
  });

  it("with another account's accountId and a new password equal to the session's own email is refused 409 account_changed, not a password-field error (pull request 14, review round 1)", async () => {
    const account = await signedInAccount("password-wrong-account-email");
    const otherId = await seedAccount(account.installed.stub, { email: OTHER_EMAIL, hash, name: "Robin Other" });
    const countsBefore = await countsOf(account.installed);
    // The page shows Robin; the cookie is Dana's, and the new password equals Dana's email.
    const response = await changePassword(account, { accountId: otherId, newPassword: EMAIL });
    expect(response.status).toBe(409);
    expect((await refusalOf(response, [PASSWORD, EMAIL])).code).toBe("account_changed");
    expect(await countsOf(account.installed)).toEqual(countsBefore);
    // The page's own account with that password still gets the field error.
    const own = await changePassword(account, { newPassword: EMAIL });
    expect(own.status).toBe(400);
    expect(await refusalOf(own, [PASSWORD, EMAIL])).toMatchObject({ code: "invalid_input", field: "newPassword" });
  });
});

describe("POST /api/v1/account/sessions/sign-out-others (story 1.6, D-7, criterion 7)", { timeout: 120_000 }, () => {
  it("ends both other sessions: their next session read is signed out with the cookie cleared and their next two-step read not_signed_in; the current one works under a new cookie (Sign out others; criterion 7)", async () => {
    const account = await signedInAccount("others");
    const others = [await signedIn(account.installed.env, EMAIL, PASSWORD), await signedIn(account.installed.env, EMAIL, PASSWORD)];
    const response = await signOutOthers(account);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ sessionsEnded: 2 });
    expect(setCookiesOf(response).map((cookie) => cookie.name)).toEqual([sessionCookieName(account.identifier)]);
    const fresh = rotatedCookies(account, response);

    for (const cookies of others) {
      const read = await readSession(account.installed.env, { cookies });
      expect(await read.json()).toMatchObject({ signedIn: false });
      const cleared = setCookiesOf(read).filter((cookie) => cookie.name === sessionCookieName(account.identifier));
      expect(cleared).toHaveLength(1);
      expect(cleared[0]!.attributes["max-age"]).toBe("0");
      const twoStep = await get(account.installed.env, TWO_STEP_PATH, { cookies });
      expect(twoStep.status).toBe(401);
      expect((await refusalOf(twoStep, [])).code).toBe("not_signed_in");
    }
    expect(await signedInStatus(account.installed, fresh)).toBe(true);
    const listed = await get(account.installed.env, ACCOUNT_PATH, { cookies: fresh });
    expect(((await listed.json()) as { sessions: unknown[] }).sessions).toHaveLength(1);
    // The password is unchanged.
    expect(await signInStatus(account.installed, PASSWORD)).toBe(200);
  });

  it("with another account's accountId is refused 409 account_changed and ends nothing", async () => {
    const account = await signedInAccount("others-wrong-account");
    const other = await signedIn(account.installed.env, EMAIL, PASSWORD);
    const otherId = await seedAccount(account.installed.stub, { email: OTHER_EMAIL, hash, name: "Robin Other" });
    const response = await signOutOthers(account, { accountId: otherId });
    expect(response.status).toBe(409);
    expect((await refusalOf(response, [])).code).toBe("account_changed");
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(await signedInStatus(account.installed, other)).toBe(true);
    expect(await signedInStatus(account.installed, account.cookies)).toBe(true);
  });
});

describe("the rotation and the tombstone through the routes (story 1.6, D-5, D-7, C1)", { timeout: 180_000 }, () => {
  const rotations = [
    ["a password change", (account: Account) => changePassword(account)],
    ['"Sign out everywhere else"', (account: Account) => signOutOthers(account)],
  ] as const;

  for (const [what, rotate] of rotations) {
    it(`after ${what} the old cookie's next request is refused and the new cookie works (Rotation)`, async () => {
      const account = await signedInAccount(`rotation-${what.length}`);
      const response = await rotate(account);
      expect(response.status, await response.clone().text()).toBe(200);
      const fresh = rotatedCookies(account, response);

      const stale = await changeName(account, { accountId: account.accountId, name: "Stale Tab" });
      expect(stale.status).toBe(401);
      expect((await refusalOf(stale, ["Stale Tab"])).code).toBe("not_signed_in");
      const staleRead = await get(account.installed.env, ACCOUNT_PATH, { cookies: account.cookies });
      expect(staleRead.status).toBe(401);
      expect(await storedName(account.installed, account.accountId)).toBe("Dana Admin");

      const renamed = await changeName({ ...account, cookies: fresh }, { accountId: account.accountId, name: "Fresh Tab" });
      expect(renamed.status, await renamed.clone().text()).toBe(200);
      expect(await storedName(account.installed, account.accountId)).toBe("Fresh Tab");
    });

    it(`the session read on the old cookie within 60 seconds after ${what} answers signed out without clearing it; after 60 seconds it clears it again (Tombstone through the read; C1 test 2)`, async () => {
      const account = await signedInAccount(`tombstone-${what.length}`);
      const response = await rotate(account);
      expect(response.status, await response.clone().text()).toBe(200);
      const fresh = rotatedCookies(account, response);

      const within = await readSession(account.installed.env, { cookies: account.cookies });
      expect(within.status).toBe(200);
      expect(await within.json()).toMatchObject({ signedIn: false });
      expect(within.headers.getSetCookie()).toEqual([]);
      expect(await signedInStatus(account.installed, fresh)).toBe(true);

      // The tombstone's 60 seconds pass: moved back through the object, not waited for.
      await runInDurableObject(account.installed.stub, (_instance: Installation, state) => {
        state.storage.sql.exec(`UPDATE ${SESSION_ROTATIONS_TABLE} SET until = ?`, Date.now() - 1);
      });
      const after = await readSession(account.installed.env, { cookies: account.cookies });
      expect(await after.json()).toMatchObject({ signedIn: false });
      const cleared = setCookiesOf(after).filter((cookie) => cookie.name === sessionCookieName(account.identifier));
      expect(cleared).toHaveLength(1);
      expect(cleared[0]!.attributes["max-age"]).toBe("0");
      expect(await signedInStatus(account.installed, fresh)).toBe(true);
    });
  }
});

describe("the password change's second hash when the client goes away or the completion fails (review round 1)", { timeout: 120_000 }, () => {
  it("aborted while the new hash waits in the queue: 503 signin_busy, the ticket completed as a failure, the count raised, the password unchanged", async () => {
    const account = await signedInAccount("abort-second");
    const before = await emailFailures(account.installed);
    account.installed.calls.clear();
    // A hold queued behind the current password's check, so the new hash then waits behind it.
    let releaseHold!: () => void;
    let hold: Promise<unknown> | null = null;
    let holding = false;
    const controller = new AbortController();
    const headers = { "content-type": "application/json", origin: ORIGIN, [APP_HEADER]: APP_HEADER_VALUE, cookie: cookieHeader(account.cookies) };
    const body = JSON.stringify({ accountId: account.accountId, currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    let response: Response;
    try {
      response = await whileCheckRuns(
        () =>
          (hold = hashQueue.run(() => {
            holding = true;
            return new Promise<void>((resolve) => (releaseHold = resolve));
          })),
        async () => {
          const pending = handleRequest(new Request(ORIGIN + PASSWORD_PATH, { method: "POST", headers, body, signal: controller.signal }), account.installed.env);
          // The hold has the slot (the check is done) and one request waits: the new hash.
          await until(() => holding && hashQueue.stats().waiting === 1, "the new hash to wait behind the hold");
          controller.abort();
          return pending;
        },
      );
    } finally {
      if (hold) {
        releaseHold();
        await hold;
      }
    }
    expect(response.status).toBe(503);
    expect(await refusalOf(response, [PASSWORD, NEW_PASSWORD])).toEqual({ code: "signin_busy", message: REFUSALS.signin_busy.message });
    expect(account.installed.calls.get("changePassword")).toBe(1);
    expect(await rows(account.installed, ACCOUNT_PASSWORD_TICKETS_TABLE)).toEqual([]);
    expect(await emailFailures(account.installed)).toBe(before + 1);
    expect(await signInStatus(account.installed, NEW_PASSWORD)).toBe(401);
    expect(await signInStatus(account.installed, PASSWORD)).toBe(200);
  });

  it("a failure completion that throws after a busy second hash still answers 503 signin_busy, and its log line holds no password or cookie", async () => {
    const wrap: Wrap = async (name, init, send) => {
      if (name === "changePassword") throw new Error("changePassword call failed for the test");
      return send(init);
    };
    const account = await signedInAccount("busy-throws", wrap);
    const lines: string[] = [];
    let filled: ReturnType<typeof fillBehindRunningHash> | null = null;
    let response: Response;
    try {
      response = await logged(lines, () => whileCheckRuns(() => (filled = fillBehindRunningHash()), () => changePassword(account)));
    } finally {
      if (filled) await (filled as ReturnType<typeof fillBehindRunningHash>).release();
    }
    expect(response.status).toBe(503);
    expect((await refusalOf(response, [PASSWORD, NEW_PASSWORD])).code).toBe("signin_busy");
    expect(lines.some((line) => line.startsWith("changePassword failed:"))).toBe(true);
    for (const line of lines) {
      for (const value of [PASSWORD, NEW_PASSWORD, ...Object.values(account.cookies)]) expect(line).not.toContain(value);
    }
    expect(await signInStatus(account.installed, PASSWORD)).toBe(200);
  });
});

describe("a bare reset on the account-changing routes (review round 1; SPEC.md, Constraints)", { timeout: 120_000 }, () => {
  it("on the password route's profile read is retried once, and the change succeeds", async () => {
    const account = await signedInAccount("reset-profile", resetOnce("accountProfile"));
    account.installed.calls.clear();
    const response = await changePassword(account);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(account.installed.calls.get("accountProfile")).toBe(2);
    expect(await signInStatus(account.installed, NEW_PASSWORD)).toBe(200);
  });

  for (const [operation, send] of [
    ["changeName", (account: Account) => changeName(account, { accountId: account.accountId, name: "Dana Renamed" })],
    ["changePassword", (account: Account) => changePassword(account)],
    ["endOtherSessions", (account: Account) => signOutOthers(account)],
  ] as const) {
    it(`on ${operation} is not retried: one call, and the reply says it may have been saved`, async () => {
      const account = await signedInAccount(`reset-${operation}`, resetOnce(operation));
      account.installed.calls.clear();
      const response = await logged([], () => send(account));
      expect(response.status).toBe(500);
      expect((await refusalOf(response, [PASSWORD, NEW_PASSWORD])).code).toBe("may_have_been_saved");
      expect(response.headers.getSetCookie()).toEqual([]);
      expect(account.installed.calls.get(operation)).toBe(1);
    });
  }

  it("on accountCheck is not retried: one call, answered updating, and the password is not changed", async () => {
    const account = await signedInAccount("reset-accountCheck", resetOnce("accountCheck"));
    account.installed.calls.clear();
    const response = await logged([], () => changePassword(account));
    expect(response.status).toBe(503);
    expect((await refusalOf(response, [PASSWORD, NEW_PASSWORD])).code).toBe("updating");
    expect([account.installed.calls.get("accountCheck"), account.installed.calls.get("changePassword")]).toEqual([1, undefined]);
    expect(await signInStatus(account.installed, PASSWORD)).toBe(200);
  });
});

describe('"Sign out everywhere else" with no other session (review round 1)', { timeout: 60_000 }, () => {
  it("answers sessionsEnded 0 and still gives this session a new cookie", async () => {
    const account = await signedInAccount("no-others");
    const response = await signOutOthers(account);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ sessionsEnded: 0 });
    const fresh = rotatedCookies(account, response);
    expect(await signedInStatus(account.installed, fresh)).toBe(true);
  });
});

describe("a sign-out on the rotated-away cookie ends the rotation's session (Kevin's decision of 2026-11-28; pull request 14, review round 1, finding 1)", { timeout: 120_000 }, () => {
  for (const kind of ["sign-out-others", "password"] as const) {
    it(`after ${kind === "password" ? "a password change" : "Sign out everywhere else"} commits, a sign-out presenting the old cookie leaves the cookie its late reply sets signed out`, async () => {
      const account = await signedInAccount(`successor-${kind}`);
      const response = kind === "password" ? await changePassword(account) : await signOutOthers(account);
      expect(response.status, await response.clone().text()).toBe(200);
      const late = rotatedCookies(account, response);
      // Another tab's sign-out, sent with the cookie the browser held before the reply arrived.
      const signOut = await post(account.installed.env, "/api/v1/session/sign-out", {}, { cookies: account.cookies });
      expect(signOut.status).toBe(200);
      // The reply's Set-Cookie, applied after it: that session is gone.
      const read = await readSession(account.installed.env, { cookies: late });
      expect(await read.json()).toMatchObject({ signedIn: false });
      expect((await get(account.installed.env, ACCOUNT_PATH, { cookies: late })).status).toBe(401);
      // Repeated (the route's one retry after a bare reset is the same call): still 200, nothing more
      // (finding 1's review: the sessions and tombstones are unchanged).
      const sessionsBefore = await rows(account.installed, SESSIONS_TABLE);
      const tombstonesBefore = await rows(account.installed, SESSION_ROTATIONS_TABLE);
      expect((await post(account.installed.env, "/api/v1/session/sign-out", {}, { cookies: account.cookies })).status).toBe(200);
      expect(await rows(account.installed, SESSIONS_TABLE)).toEqual(sessionsBefore);
      expect(await rows(account.installed, SESSION_ROTATIONS_TABLE)).toEqual(tombstonesBefore);
    });
  }
});
