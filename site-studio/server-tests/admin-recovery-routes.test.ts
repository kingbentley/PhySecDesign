import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ADMIN_RECOVERY_CODE_LENGTH,
  adminRecoveryReadReply,
  isWellFormedAdminRecoveryCode,
} from "../shared/adminRecovery";
import { REFUSALS } from "../shared/refusal";
import { getsSessionCookie, inputKeys, isOriginChecked, ROUTE_LIST, ROUTES, signInReply } from "../shared/routes";
import { normaliseSetupCode } from "../shared/setup";
import { HASH_QUEUE_MAX_WAITING, hashQueue } from "../server/auth/password";
import { sha256Hex } from "../server/auth/session";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import { ADMIN_RECOVERY_CURRENT_TABLE, ADMIN_RECOVERY_USED_TABLE } from "../server/installation/adminRecoveryStore";
import { TICKET_TTL_MS, USERS_TABLE } from "../server/installation/setupStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import {
  GATE_PASSWORD,
  ORIGIN,
  abortedWhileQueued,
  gateAccountOn,
  gateAdministrator,
  get,
  post,
  readSession,
  refusalOf,
  signIn,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
  type Wrap,
} from "./signin-helpers";

// The administrator recovery routes (story 1.13, spec 3; D-5, D-8, D-10, D-11, D-12, D-18, D-19).
// Owns criteria 7 (the code works once), 8 (a wrong or expired code is refused), 10 (origin and
// header) and 11 (no route issues a code); supports 3, 4, 5 (a use), 9 (the wait) and 12. Takes
// deferred rows I1 (a use while the account holds a live session) and I4 (the busy queue, uncounted).
// Each test has its own installation object and its own ADMIN_RECOVERY secret, made here at run time
// from a throwaway code kept in memory; no code, hash or password is printed or written to a file,
// and every console line written during a test is checked for the test's codes and hashes.

const READ_PATH = ROUTES.adminRecoveryRead.path;
const USE_PATH = ROUTES.adminRecoveryUse.path;
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
// The code's 32 symbols (D-2), for throwaway codes only. The generator itself lives in scripts/ (D-12).
const SYMBOLS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Every code and hash made in the running test, which no console line may contain. */
let secrets: string[] = [];
let lines: string[] = [];
const methods = ["log", "info", "warn", "error", "debug"] as const;
let saved: ((...args: unknown[]) => void)[] = [];

beforeEach(() => {
  secrets = [];
  lines = [];
  saved = methods.map((method) => console[method]);
  for (const method of methods) {
    console[method] = (...args: unknown[]) => {
      lines.push(args.map((arg) => (typeof arg === "string" ? arg : (JSON.stringify(arg) ?? String(arg)))).join(" "));
    };
  }
});

afterEach(() => {
  methods.forEach((method, index) => (console[method] = saved[index]!));
  // No secret in logs: the code, as entered or normalised, and its hash are in no runtime log line.
  const log = lines.join("\n");
  for (const value of secrets) expect(log.includes(value), "a code or hash reached the log").toBe(false);
});

/** A throwaway administrator recovery code of 24 symbols, made here, registered for the log check. */
function throwawayCode(): string {
  const code = [...crypto.getRandomValues(new Uint8Array(ADMIN_RECOVERY_CODE_LENGTH))].map((byte) => SYMBOLS[byte & 31]).join("");
  secrets.push(code, code.toLowerCase());
  return code;
}

/** The code as printed: six groups of four joined by dashes, here in lower case with spaces, as a person might retype it. */
function retyped(code: string): string {
  const grouped = code.match(/.{1,4}/g)!.join("-").toLowerCase();
  secrets.push(grouped);
  return ` ${grouped.replace(/-/g, " - ")} `;
}

interface Issued {
  code: string;
  codeHash: string;
  email: string;
  expiresAt: number;
  /** The ADMIN_RECOVERY value, as the command puts it (D-3). */
  text: string;
}

/** A secret for `email`, as the recovery command would put it, with its code. */
async function issue(email: string, expiresAt = Date.now() + 55 * MINUTE): Promise<Issued> {
  const code = throwawayCode();
  const codeHash = await sha256Hex(normaliseSetupCode(code));
  secrets.push(codeHash);
  return { code, codeHash, email, expiresAt, text: JSON.stringify({ v: 1, email, codeHash, expiresAt }) };
}

/** The installation's environment with this ADMIN_RECOVERY value (or none). */
function withSecret(installed: Installed, text: string | undefined): Env {
  return { ...installed.env, ADMIN_RECOVERY: text } as Env;
}

type Options = { origin?: string | null; header?: string | null; address?: string; cookies?: Record<string, string> };

function read(target: Env, code: string, options: Options = {}) {
  return post(target, READ_PATH, { code }, options);
}

function use(target: Env, code: string, password: string, options: Options = {}) {
  return post(target, USE_PATH, { code, password }, options);
}

/** A password no one chose, made at run time. */
function newPassword(): string {
  const password = `pw-${[...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  secrets.push(password);
  return password;
}

type Answer = { status: number; code?: string; field?: string; body?: unknown };

/** The reply's status and either its body or its refusal's code and field, after checking no entered value is in a refusal. */
async function answer(response: Response, entered: string[] = []): Promise<Answer> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  const refusal = await refusalOf(response, entered);
  return refusal.field === undefined ? { status: response.status, code: refusal.code } : { status: response.status, code: refusal.code, field: refusal.field };
}

function rows(installed: Installed, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

async function countOf(installed: Installed, table: string, where = "1", ...bindings: unknown[]): Promise<number> {
  const [row] = await rows(installed, `SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...bindings);
  return Number(row!.n);
}

/** Counted attempts, in set-up's installation-wide table (D-5). */
function counted(installed: Installed): Promise<number> {
  return countOf(installed, "setup_failures");
}

/** Every row of every table, as text: for "nothing written". */
function everything(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const tables = state.storage.sql
      .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name`)
      .toArray();
    return JSON.stringify(tables.map(({ name }) => [name, state.storage.sql.exec(`SELECT * FROM "${name}" ORDER BY 1`).toArray()]));
  });
}

/** The accounts and their sessions, as text: for "no account changed". */
async function accounts(installed: Installed): Promise<string> {
  return JSON.stringify([await rows(installed, `SELECT * FROM ${USERS_TABLE} ORDER BY id`), await rows(installed, `SELECT * FROM ${SESSIONS_TABLE} ORDER BY 1`)]);
}

/** Administrator Ann, signed in, on an installation of the test's own. */
function administrator(name: string, wrap?: Wrap): Promise<GateBrowser> {
  return gateAdministrator(`admin-recovery-${name}`, wrap, { name: "Ann Admin", email: "ann@acme.test" });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Holds the first call to `operation` until the clock is past `at`, then sends it. */
function heldUntilPast(operation: string, at: () => number): Wrap {
  return async (name, _init, send) => {
    if (name === operation) while (Date.now() <= at()) await sleep(50);
    return send();
  };
}

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });

/** Fails the first call to `operation` as a bare reset would, after the object answered. */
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

/** Holds both uses until two have arrived, then sends them one after the other: two uses at once. */
function pairedUses(): Wrap {
  let arrived = 0;
  let open!: () => void;
  const both = new Promise<void>((resolve) => (open = resolve));
  let chain: Promise<unknown> = Promise.resolve();
  return async (name, _init, send) => {
    if (name !== "adminRecoveryUse") return send();
    arrived += 1;
    if (arrived === 2) open();
    await both;
    const sent = chain.then(() => send());
    chain = sent.catch(() => undefined);
    return sent;
  };
}

function fillHashQueue() {
  let release!: () => void;
  const running = new Promise<void>((resolve) => (release = resolve));
  const tasks = [hashQueue.run(() => running)];
  for (let index = 0; index < HASH_QUEUE_MAX_WAITING; index += 1) tasks.push(hashQueue.run(async () => undefined));
  return async () => {
    release();
    await Promise.all(tasks);
  };
}

describe("the declarations, wording and referrer policy (D-10, D-11; wording.md)", () => {
  it("declare the read and the use as public, app-origin-only POSTs that get no session cookie, with wording.md's summaries", () => {
    expect(ROUTES.adminRecoveryRead).toMatchObject({
      id: "adminRecoveryRead",
      method: "POST",
      path: "/api/v1/admin-recovery/read",
      class: "public",
      appOriginOnly: true,
      summary:
        "Checks an administrator recovery code, counted as an attempt, and answers the account it names, the installation's name and the code's expiry. Changes no account.",
    });
    expect(ROUTES.adminRecoveryUse).toMatchObject({
      id: "adminRecoveryUse",
      method: "POST",
      path: "/api/v1/admin-recovery/use",
      class: "public",
      appOriginOnly: true,
      summary:
        "Sets a new password with an administrator recovery code, once: resets the account's two-step verification, ends every session of the account, revokes its access tokens and clears its sign-in wait. Signs nobody in.",
    });
    for (const route of [ROUTES.adminRecoveryRead, ROUTES.adminRecoveryUse]) {
      expect(isOriginChecked(route), route.id).toBe(true);
      expect(getsSessionCookie(route), route.id).toBe(false);
      expect(route.countsAsUse, route.id).toBeUndefined();
    }
    // The code only in a JSON body: the inputs are the code, and the code and the password.
    expect(inputKeys(ROUTES.adminRecoveryRead.input)).toEqual(["code"]);
    expect(inputKeys(ROUTES.adminRecoveryUse.input)).toEqual(["code", "password"]);
  });

  it("add the eight admin_recovery refusals with wording.md's statuses and messages", () => {
    const refusals = REFUSALS as Record<string, { status: number; message: string }>;
    expect(Object.keys(refusals).filter((code) => code.startsWith("admin_recovery")).sort()).toEqual([
      "admin_recovery_account_unusable",
      "admin_recovery_clock",
      "admin_recovery_code_wrong",
      "admin_recovery_expired",
      "admin_recovery_not_issued",
      "admin_recovery_replaced",
      "admin_recovery_used",
      "admin_recovery_wait",
    ]);
    expect(refusals.admin_recovery_not_issued).toEqual({
      status: 409,
      message:
        "No administrator recovery code is live for this installation: none was issued, or the last one was used or has expired. Run the recovery command for a new one; if you have just run it, wait a minute and try again.",
    });
    expect(refusals.admin_recovery_clock).toEqual({
      status: 409,
      message: "This administrator recovery code has expired, or was made on a computer whose clock is wrong. Run the recovery command again for a new one; if this happens again, check that computer's clock.",
    });
    expect(refusals.admin_recovery_replaced).toEqual({ status: 409, message: "This installation is still taking up a new administrator recovery code. Try again in a minute." });
    // The page composes the wait's duration (‹time›, as `waitWording`), as it does for `setup_wait`.
    expect(refusals.admin_recovery_wait).toEqual({
      status: 429,
      message: "Too many attempts with an administrator recovery code. Wait before trying again, or run the recovery command again for a new code.",
    });
    expect(refusals.admin_recovery_code_wrong).toEqual({
      status: 403,
      message: "That administrator recovery code is not correct. Check it and try again. If you have just run the recovery command, wait a minute and use only the newest code.",
    });
    expect(refusals.admin_recovery_used).toEqual({ status: 410, message: "This administrator recovery code has already been used. Run the recovery command again for a new one." });
    expect(refusals.admin_recovery_expired).toEqual({ status: 410, message: "This administrator recovery code has expired. Run the recovery command again for a new one." });
    expect(refusals.admin_recovery_account_unusable).toEqual({
      status: 409,
      message:
        "This administrator recovery code names an account that is not an active administrator of this installation. Run the recovery command again with an administrator's email address.",
    });
  });

  it("Referrer: answers /recover and /recover/ with Referrer-Policy: no-referrer, and /recovery, /recover/other and / without it", async () => {
    const html = '<!doctype html><div id="root"></div>';
    const fakeEnv = { ...env, ASSETS: { fetch: async () => new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }) } } as unknown as Env;
    for (const path of ["/recover", "/recover/", "/recover?from=terminal"]) {
      const response = await handleRequest(new Request(ORIGIN + path, { headers: { accept: "text/html" } }), fakeEnv);
      await response.arrayBuffer();
      expect(response.headers.get("referrer-policy"), path).toBe("no-referrer");
    }
    for (const path of ["/recovery", "/recover/other", "/"]) {
      const response = await handleRequest(new Request(ORIGIN + path, { headers: { accept: "text/html" } }), fakeEnv);
      await response.arrayBuffer();
      expect(response.headers.get("referrer-policy"), path).toBeNull();
    }
  });

  it("No issuing route: only the two routes mention administrator recovery, and neither reply declares a code, hash, ticket or account id (D-12)", () => {
    const mentions = (text: string) => /admin[\s_-]?recovery|administrator recovery/i.test(text);
    expect(ROUTE_LIST.filter((route) => mentions(`${route.id} ${route.path} ${route.summary}`)).map((route) => route.id).sort()).toEqual([
      "adminRecoveryRead",
      "adminRecoveryUse",
    ]);
    expect(inputKeys(ROUTES.adminRecoveryRead.reply)).toEqual(["name", "email", "installationName", "expiresAt"]);
    expect(inputKeys(ROUTES.adminRecoveryUse.reply)).toEqual([]);
    for (const route of [ROUTES.adminRecoveryRead, ROUTES.adminRecoveryUse]) {
      for (const key of inputKeys(route.reply)) expect(["code", "codeHash", "fingerprint", "ticket", "accountId", "id"], `${route.id}.${key}`).not.toContain(key);
    }
  });
});

describe("reading and using a code (D-6, D-9, D-11; criteria 3, 4, 5, 7, 11; deferred I1)", { timeout: 300_000 }, () => {
  it("Read: a code typed in lower case with spaces and dashes answers the account, the installation and the expiry, counted once, changing no account; its ticket expires in 5 minutes; no code, hash or id in the reply", async () => {
    const ann = await administrator("read");
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const before = await accounts(ann.installed);
    ann.installed.calls.clear();
    const start = Date.now();
    const response = await read(target, retyped(issued.code));
    expect(response.headers.getSetCookie()).toEqual([]);
    const text = await response.text();
    expect(response.status, text).toBe(200);
    const body = JSON.parse(text) as Record<string, unknown>;
    expect(body).toEqual({ name: "Ann Admin", email: "ann@acme.test", installationName: "Acme Security", expiresAt: new Date(issued.expiresAt).toISOString() });
    expect(adminRecoveryReadReply.parse(body)).toEqual(body);
    // No issuing route: nothing in the reply is the code, its hash, the account's id or any 24-symbol value.
    for (const value of [issued.code, issued.codeHash, ann.accountId]) expect(text).not.toContain(value);
    for (const value of Object.values(body)) expect(isWellFormedAdminRecoveryCode(normaliseSetupCode(String(value)))).toBe(false);
    expect([...ann.installed.calls.keys()]).toEqual(["adminRecoveryAttempt", "adminRecoveryInfo"]);
    expect(await counted(ann.installed)).toBe(1);
    expect(await accounts(ann.installed)).toBe(before);
    const [ticket] = await rows(ann.installed, "SELECT expires_at FROM setup_tickets");
    expect(Number(ticket!.expires_at)).toBeGreaterThanOrEqual(start + TICKET_TTL_MS);
    expect(Number(ticket!.expires_at)).toBeLessThanOrEqual(Date.now() + TICKET_TTL_MS);
    expect(TICKET_TTL_MS).toBe(5 * MINUTE);
  });

  it("Use and Signed-in administrator (I1): the account holds a live session and two-step is on; the use answers {} and sets no cookie; the old cookie is not signed in; the new password signs in without a second step and is offered two-step set-up", async () => {
    const ann = await administrator("use");
    await turnedOnByRoutes(ann.installed.env, ann.cookies, GATE_PASSWORD);
    expect(await (await readSession(ann.installed.env, { cookies: ann.cookies })).json()).toMatchObject({ signedIn: true });
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const password = newPassword();
    ann.installed.calls.clear();
    const response = await use(target, issued.code, password, { cookies: ann.cookies });
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({});
    expect(response.headers.getSetCookie()).toEqual([]);
    expect([...ann.installed.calls.keys()]).toEqual(["adminRecoveryAttempt", "adminRecoveryInfo", "adminRecoveryUse"]);
    expect(await countOf(ann.installed, ADMIN_RECOVERY_USED_TABLE, "fingerprint = ?", issued.codeHash)).toBe(1);

    const old = await get(ann.installed.env, ROUTES.account.path, { cookies: ann.cookies });
    expect((await answer(old)).code).toBe("not_signed_in");
    expect((await signIn(ann.installed.env, ann.email, GATE_PASSWORD)).status).toBe(401);
    const signedIn = await signIn(ann.installed.env, ann.email, password);
    expect(signedIn.status).toBe(200);
    const body = await signedIn.json();
    expect(body).toEqual({ name: "Ann Admin", accountId: expect.any(String), offerTwoStep: true });
    expect(signInReply.parse(body)).toEqual(body);
  });

  it("Twice and Spent: after a use, the same code's read and use answer admin_recovery_not_issued, uncounted, writing nothing, with the secret unchanged (criterion 7)", async () => {
    const ann = await administrator("twice");
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    expect((await use(target, issued.code, newPassword())).status).toBe(200);
    const before = await everything(ann.installed);
    expect(await counted(ann.installed)).toBe(0);
    expect(await answer(await read(target, issued.code), [issued.code])).toEqual({ status: 409, code: "admin_recovery_not_issued" });
    const password = newPassword();
    expect(await answer(await use(target, issued.code, password), [issued.code, password])).toEqual({ status: 409, code: "admin_recovery_not_issued" });
    expect(await everything(ann.installed)).toBe(before);
  });

  it("Twice at once: two uses of one code at the same time give one success and one admin_recovery_used (criterion 7)", async () => {
    const ann = await administrator("at-once", pairedUses());
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const [first, second] = [newPassword(), newPassword()];
    const answers = await Promise.all([use(target, issued.code, first), use(target, issued.code, second)]);
    const outcomes = await Promise.all(answers.map((response, index) => answer(response, [issued.code, index === 0 ? first : second])));
    expect(outcomes.map((outcome) => outcome.status).sort()).toEqual([200, 410]);
    expect(outcomes.find((outcome) => outcome.status === 410)!.code).toBe("admin_recovery_used");
    expect(ann.installed.calls.get("adminRecoveryUse")).toBe(2);
    expect(await countOf(ann.installed, ADMIN_RECOVERY_USED_TABLE)).toBe(1);
  });
});

describe("refusals (D-4, D-5, D-8, D-19; criteria 8, 9, 10, 12; deferred I4)", { timeout: 300_000 }, () => {
  it("Wrong: a wrong code is counted and answers admin_recovery_code_wrong on read and use; its attempt's ticket never reaches the info or the use, and no password is hashed or written", async () => {
    const ann = await administrator("wrong");
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const before = await accounts(ann.installed);
    const wrong = throwawayCode();
    ann.installed.calls.clear();
    expect(await answer(await read(target, wrong), [wrong])).toEqual({ status: 403, code: "admin_recovery_code_wrong" });
    expect(await counted(ann.installed)).toBe(1);
    const password = newPassword();
    // No hash runs for the wrong code: the queue's peak stays at what is running now (nothing).
    hashQueue.resetPeak();
    expect(hashQueue.stats().active).toBe(0);
    expect(await answer(await use(target, wrong, password), [wrong, password])).toEqual({ status: 403, code: "admin_recovery_code_wrong" });
    expect(await counted(ann.installed)).toBe(2);
    // Each unmatched attempt was given a ticket by the object (it answers before it knows the code
    // was wrong), yet nothing after the attempt ran: no info, no hash, no use.
    expect(await countOf(ann.installed, "setup_tickets")).toBe(2);
    expect([...ann.installed.calls.entries()]).toEqual([["adminRecoveryAttempt", 2]]);
    expect(hashQueue.stats().peakActive).toBe(0);
    expect(await accounts(ann.installed)).toBe(before);
    expect(await countOf(ann.installed, ADMIN_RECOVERY_USED_TABLE)).toBe(0);
  });

  it("Expired: a code whose expiry passes after its attempt and before its info answers admin_recovery_expired; a code already seen and expired answers admin_recovery_not_issued, uncounted; no account changes", async () => {
    let expiresAt = 0;
    const ann = await administrator("expired", heldUntilPast("adminRecoveryInfo", () => expiresAt));
    const issued = await issue(ann.email, Date.now() + 4 * SECOND);
    expiresAt = issued.expiresAt;
    const target = withSecret(ann.installed, issued.text);
    const before = await accounts(ann.installed);
    expect(await answer(await read(target, issued.code), [issued.code])).toEqual({ status: 410, code: "admin_recovery_expired" });
    expect(await counted(ann.installed)).toBe(1);
    // Seen and now past its expiry: "no live code" (D-4), whichever route, not counted.
    const written = await everything(ann.installed);
    expect(await answer(await read(target, issued.code), [issued.code])).toEqual({ status: 409, code: "admin_recovery_not_issued" });
    expect(await answer(await use(target, issued.code, newPassword()), [issued.code])).toEqual({ status: 409, code: "admin_recovery_not_issued" });
    expect(await everything(ann.installed)).toBe(written);
    expect(await accounts(ann.installed)).toBe(before);
  });

  it("Expires during hash: a code read live whose expiry passes before the object's use is refused admin_recovery_expired, writing nothing of the use", async () => {
    let expiresAt = 0;
    const ann = await administrator("expires-during", heldUntilPast("adminRecoveryUse", () => expiresAt));
    const issued = await issue(ann.email, Date.now() + 4 * SECOND);
    expiresAt = issued.expiresAt;
    const target = withSecret(ann.installed, issued.text);
    const before = await accounts(ann.installed);
    const password = newPassword();
    expect(await answer(await use(target, issued.code, password), [issued.code, password])).toEqual({ status: 410, code: "admin_recovery_expired" });
    expect(ann.installed.calls.get("adminRecoveryUse")).toBe(1);
    expect(await accounts(ann.installed)).toBe(before);
    expect(await countOf(ann.installed, ADMIN_RECOVERY_USED_TABLE)).toBe(0);
    expect((await signIn(ann.installed.env, ann.email, GATE_PASSWORD)).status).toBe(200);
  });

  it("Not issued: no ADMIN_RECOVERY, an empty one, one that is not JSON, one with v 2 or another key answer admin_recovery_not_issued on read and use without asking the object", async () => {
    const ann = await administrator("not-issued");
    const issued = await issue(ann.email);
    const parsed = JSON.parse(issued.text) as Record<string, unknown>;
    ann.installed.calls.clear();
    const password = newPassword();
    for (const text of [undefined, "", "not json", issued.text.slice(0, -1), JSON.stringify({ ...parsed, v: 2 }), JSON.stringify({ ...parsed, extra: 1 })]) {
      const target = withSecret(ann.installed, text);
      expect(await answer(await read(target, issued.code), [issued.code]), String(text?.length)).toEqual({ status: 409, code: "admin_recovery_not_issued" });
      expect(await answer(await use(target, issued.code, password), [issued.code, password])).toEqual({ status: 409, code: "admin_recovery_not_issued" });
    }
    expect(ann.installed.calls.size).toBe(0);
  });

  it("Shape: a code of 23 symbols, one of only dashes, one of 257 characters or one with a symbol outside the set answers invalid_input naming code, uncounted, without asking the object", async () => {
    const ann = await administrator("shape");
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    ann.installed.calls.clear();
    const password = newPassword();
    for (const code of [issued.code.slice(1), "----", "A".repeat(257), `${issued.code.slice(1)}0`, `${issued.code}A`, ""]) {
      expect(await answer(await read(target, code), []), code.slice(0, 8)).toEqual({ status: 400, code: "invalid_input", field: "code" });
      expect(await answer(await use(target, code, password), [password])).toEqual({ status: 400, code: "invalid_input", field: "code" });
    }
    expect(ann.installed.calls.size).toBe(0);
    expect(await counted(ann.installed)).toBe(0);
  });

  it("Older code after a rerun: the earlier printed code, once the secret holds a newer one, is counted and answers admin_recovery_code_wrong", async () => {
    const ann = await administrator("rerun");
    const first = await issue(ann.email);
    expect((await read(withSecret(ann.installed, first.text), first.code)).status).toBe(200);
    const newer = await issue(ann.email, first.expiresAt + 2 * MINUTE);
    expect(await answer(await read(withSecret(ann.installed, newer.text), first.code), [first.code])).toEqual({ status: 403, code: "admin_recovery_code_wrong" });
    // The newer code was first seen by that attempt, which reset the counts, then counted it (D-5).
    expect(await counted(ann.installed)).toBe(1);
    const [current] = await rows(ann.installed, `SELECT fingerprint FROM ${ADMIN_RECOVERY_CURRENT_TABLE}`);
    expect(current!.fingerprint).toBe(newer.codeHash);
  });

  it("Rollout: an old Worker copy still holding the previous, live current code, given the new code, counts it and answers admin_recovery_code_wrong", async () => {
    const ann = await administrator("rollout");
    const previous = await issue(ann.email);
    const oldCopy = withSecret(ann.installed, previous.text);
    expect((await read(oldCopy, previous.code)).status).toBe(200);
    const fresh = await issue(ann.email, previous.expiresAt + MINUTE);
    expect(await answer(await read(oldCopy, fresh.code), [fresh.code])).toEqual({ status: 403, code: "admin_recovery_code_wrong" });
    expect(await counted(ann.installed)).toBe(2);
  });

  it("Clock: a secret whose expiry is 2 hours ahead answers admin_recovery_clock on read and use, uncounted, writing nothing", async () => {
    const ann = await administrator("clock");
    const issued = await issue(ann.email, Date.now() + 2 * HOUR);
    const target = withSecret(ann.installed, issued.text);
    const before = await everything(ann.installed);
    expect(await answer(await read(target, issued.code), [issued.code])).toEqual({ status: 409, code: "admin_recovery_clock" });
    expect(await answer(await use(target, issued.code, newPassword()), [issued.code])).toEqual({ status: 409, code: "admin_recovery_clock" });
    expect(await everything(ann.installed)).toBe(before);
  });

  it("Wait and Correct during a wait (D-19): a sixth wrong attempt from one address answers admin_recovery_wait with Retry-After, uncounted; the right code from that address is still read and used", async () => {
    const ann = await administrator("wait");
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const address = "198.51.100.13";
    for (let n = 0; n < 5; n += 1) {
      const wrong = throwawayCode();
      expect((await answer(await read(target, wrong, { address }), [wrong])).code).toBe("admin_recovery_code_wrong");
    }
    const wrong = throwawayCode();
    const waited = await read(target, wrong, { address });
    const retryAfter = Number(waited.headers.get("retry-after"));
    const refusal = await refusalOf(waited, [wrong]);
    expect(waited.status).toBe(429);
    expect(refusal.code).toBe("admin_recovery_wait");
    expect(retryAfter).toBeGreaterThan(0);
    expect(refusal.retryAfterSeconds).toBe(retryAfter);
    expect(await counted(ann.installed)).toBe(5);

    expect((await read(target, issued.code, { address })).status).toBe(200);
    const password = newPassword();
    const used = await use(target, issued.code, password, { address });
    expect(used.status, await used.clone().text()).toBe(200);
    expect((await signIn(ann.installed.env, ann.email, password)).status).toBe(200);
  });

  it("Busy, uncounted (I4): with the hash queue full the use answers signin_busy before asking the object, writing nothing", async () => {
    const ann = await administrator("busy");
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const before = await everything(ann.installed);
    ann.installed.calls.clear();
    const password = newPassword();
    const release = fillHashQueue();
    let response: Response;
    try {
      expect(hashQueue.hasRoom()).toBe(false);
      response = await use(target, issued.code, password);
    } finally {
      await release();
    }
    expect(await answer(response, [issued.code, password])).toEqual({ status: 503, code: "signin_busy" });
    expect(ann.installed.calls.size).toBe(0);
    expect(await everything(ann.installed)).toBe(before);
  });

  it("Account: a secret naming a standard user is counted and answers admin_recovery_account_unusable on read and use, changing no account", async () => {
    const ann = await administrator("account");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const issued = await issue(tess.email);
    const target = withSecret(ann.installed, issued.text);
    const before = await accounts(ann.installed);
    expect(await answer(await read(target, issued.code), [issued.code])).toEqual({ status: 409, code: "admin_recovery_account_unusable" });
    const password = newPassword();
    expect(await answer(await use(target, issued.code, password), [issued.code, password])).toEqual({ status: 409, code: "admin_recovery_account_unusable" });
    expect(await counted(ann.installed)).toBe(2);
    expect(ann.installed.calls.get("adminRecoveryUse")).toBeUndefined();
    expect(await accounts(ann.installed)).toBe(before);
  });

  it("Weak password: with the correct, live code, one equal to the secret's email (ignoring case and spaces) or too short or too long answers invalid_input naming password, uncounted, writing nothing, after only the attempt's call", async () => {
    const ann = await administrator("weak");
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const weak = ["ann@acme.test", " ANN@Acme.test ", "short", "x".repeat(129)];
    // The schema holds no password rule (only present and bounded): each breaks the handler's rules
    // (passwordRules with the secret's email), checked only after the code matched and answered by
    // the attempt only once the code is live. First a code never seen, which stays not current.
    const before = await everything(ann.installed);
    ann.installed.calls.clear();
    for (const password of weak) {
      expect(await answer(await use(target, issued.code, password), [issued.code])).toEqual({ status: 400, code: "invalid_input", field: "password" });
    }
    expect([...ann.installed.calls.entries()]).toEqual([["adminRecoveryAttempt", weak.length]]);
    expect(await everything(ann.installed)).toBe(before);
    // Then the same code once current (read once, counted once): still refused, still uncounted.
    expect((await read(target, issued.code)).status).toBe(200);
    expect(await counted(ann.installed)).toBe(1);
    const current = await everything(ann.installed);
    ann.installed.calls.clear();
    for (const password of weak) {
      expect(await answer(await use(target, issued.code, password), [issued.code])).toEqual({ status: 400, code: "invalid_input", field: "password" });
    }
    expect([...ann.installed.calls.entries()]).toEqual([["adminRecoveryAttempt", weak.length]]);
    expect(await everything(ann.installed)).toBe(current);
    // The refused passwords left nothing behind: the same code then works with a good password.
    const password = newPassword();
    expect((await use(target, issued.code, password)).status).toBe(200);
    expect((await signIn(ann.installed.env, ann.email, password)).status).toBe(200);
  });

  it("No email probe with a spent code (D-8; PR 25 round 2): a used, an expired and a replaced code answer the same refusal for a password equal to the email and for a good one, after one attempt call each, uncounted, writing nothing", async () => {
    /** Each password with `code` under `target`: the same answer, one attempt call each, nothing counted or written. */
    async function probe(installed: Installed, target: Env, code: string, expected: Answer, label: string) {
      const passwords = ["ann@acme.test", " ANN@Acme.test ", "short", newPassword()];
      const before = await everything(installed);
      installed.calls.clear();
      for (const [index, password] of passwords.entries()) {
        expect(await answer(await use(target, code, password), [code, password]), `${label}: password ${index}`).toEqual(expected);
      }
      expect([...installed.calls.entries()], label).toEqual([["adminRecoveryAttempt", passwords.length]]);
      expect(await everything(installed), label).toBe(before);
    }

    const ann = await administrator("spent-probe");
    // Used: the code worked once, then every password answers "no live code".
    const used = await issue(ann.email);
    const usedTarget = withSecret(ann.installed, used.text);
    expect((await use(usedTarget, used.code, newPassword())).status).toBe(200);
    await probe(ann.installed, usedTarget, used.code, { status: 409, code: "admin_recovery_not_issued" }, "used");

    // Replaced: an earlier code read live, then a newer one read; an old Worker copy still holding the
    // earlier secret is given the earlier code.
    const earlier = await issue(ann.email, used.expiresAt + MINUTE);
    const earlierTarget = withSecret(ann.installed, earlier.text);
    expect((await read(earlierTarget, earlier.code)).status).toBe(200);
    const newer = await issue(ann.email, earlier.expiresAt + MINUTE);
    expect((await read(withSecret(ann.installed, newer.text), newer.code)).status).toBe(200);
    await probe(ann.installed, earlierTarget, earlier.code, { status: 409, code: "admin_recovery_replaced" }, "replaced");

    // Expired, never seen: past its expiry when first presented.
    const stale = await issue(ann.email, Date.now() - MINUTE);
    await probe(ann.installed, withSecret(ann.installed, stale.text), stale.code, { status: 409, code: "admin_recovery_clock" }, "expired, never seen");

    // Expired after it was seen, on an installation of its own (here a code expiring before the
    // current one would be refused as replaced): read live, then past its expiry.
    const bea = await administrator("spent-probe-expired");
    const brief = await issue(bea.email, Date.now() + 3 * SECOND);
    const briefTarget = withSecret(bea.installed, brief.text);
    expect((await read(briefTarget, brief.code)).status).toBe(200);
    while (Date.now() <= brief.expiresAt) await sleep(50);
    await probe(bea.installed, briefTarget, brief.code, { status: 409, code: "admin_recovery_not_issued" }, "expired after seen");
  });

  it("No email probe (D-8): with a wrong code, a password equal to the secret's email, a weak one and a good one each answer the same counted admin_recovery_code_wrong, one attempt each, and no password is hashed", async () => {
    const ann = await administrator("probe");
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const before = await accounts(ann.installed);
    ann.installed.calls.clear();
    hashQueue.resetPeak();
    const passwords = ["ann@acme.test", " ANN@Acme.test ", "short", "x".repeat(129), newPassword()];
    for (const [index, password] of passwords.entries()) {
      const wrong = throwawayCode();
      // Each from its own address, so no per-address wait answers instead of the comparison.
      const address = `198.51.100.${40 + index}`;
      expect(await answer(await use(target, wrong, password, { address }), [wrong, password])).toEqual({ status: 403, code: "admin_recovery_code_wrong" });
      expect(await counted(ann.installed)).toBe(index + 1);
    }
    expect([...ann.installed.calls.entries()]).toEqual([["adminRecoveryAttempt", passwords.length]]);
    expect(hashQueue.stats().peakActive).toBe(0);
    expect(await accounts(ann.installed)).toBe(before);
    // The schema's own refusal (an empty or over-long password) comes before the code is compared,
    // uncounted, and is the same for a wrong code and the right one: it depends on nothing secret.
    for (const password of ["", "x".repeat(1025)]) {
      const wrong = throwawayCode();
      expect(await answer(await use(target, wrong, password), [wrong])).toEqual({ status: 400, code: "invalid_input", field: "password" });
      expect(await answer(await use(target, issued.code, password), [issued.code])).toEqual({ status: 400, code: "invalid_input", field: "password" });
    }
    expect(await counted(ann.installed)).toBe(passwords.length);
  });

  it("Origin: the read and the use without the app's header, and from another origin, answer origin_refused, nothing counted or written (criterion 10)", async () => {
    const ann = await administrator("origin");
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const before = await everything(ann.installed);
    ann.installed.calls.clear();
    const password = newPassword();
    for (const options of [{ header: null }, { origin: "https://elsewhere.example" }]) {
      expect(await answer(await read(target, issued.code, options), [issued.code])).toEqual({ status: 403, code: "origin_refused" });
      expect(await answer(await use(target, issued.code, password, options), [issued.code, password])).toEqual({ status: 403, code: "origin_refused" });
    }
    expect(ann.installed.calls.size).toBe(0);
    expect(await everything(ann.installed)).toBe(before);
  });

  it("Bare reset: the info, which writes nothing, is sent again once after a bare reset and the read answers", async () => {
    const ann = await administrator("reset-info", resetOnce("adminRecoveryInfo"));
    const issued = await issue(ann.email);
    const response = await read(withSecret(ann.installed, issued.text), issued.code);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(ann.installed.calls.get("adminRecoveryAttempt")).toBe(1);
    expect(ann.installed.calls.get("adminRecoveryInfo")).toBe(2);
    expect(await counted(ann.installed)).toBe(1);
  });

  it("Aborted while queued: a use whose request is aborted while its hash waits answers signin_busy after its counted attempt, never reaching the object's use; the code still works", async () => {
    const ann = await administrator("aborted");
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const before = await accounts(ann.installed);
    const password = newPassword();
    const response = await abortedWhileQueued(target, USE_PATH, { code: issued.code, password });
    expect(await answer(response, [issued.code, password])).toEqual({ status: 503, code: "signin_busy" });
    expect(ann.installed.calls.get("adminRecoveryUse")).toBeUndefined();
    expect(await counted(ann.installed)).toBe(1);
    expect(await accounts(ann.installed)).toBe(before);
    expect((await read(target, issued.code)).status).toBe(200);
  });

  it("Bare reset: neither the read's attempt nor the use's attempt or use is sent again after a bare reset, and what they wrote stands", async () => {
    const reads = await administrator("reset-read", resetOnce("adminRecoveryAttempt"));
    const readCode = await issue(reads.email);
    const readResponse = await read(withSecret(reads.installed, readCode.text), readCode.code);
    expect(readResponse.status).toBeGreaterThanOrEqual(500);
    expect(reads.installed.calls.get("adminRecoveryAttempt")).toBe(1);
    expect(reads.installed.calls.get("adminRecoveryInfo")).toBeUndefined();
    expect(await counted(reads.installed)).toBe(1);

    const attempts = await administrator("reset-attempt", resetOnce("adminRecoveryAttempt"));
    const attemptCode = await issue(attempts.email);
    const attemptResponse = await use(withSecret(attempts.installed, attemptCode.text), attemptCode.code, newPassword());
    expect(attemptResponse.status).toBeGreaterThanOrEqual(500);
    expect(attempts.installed.calls.get("adminRecoveryAttempt")).toBe(1);
    expect(attempts.installed.calls.get("adminRecoveryUse")).toBeUndefined();

    const uses = await administrator("reset-use", resetOnce("adminRecoveryUse"));
    const useCode = await issue(uses.email);
    const password = newPassword();
    const useResponse = await use(withSecret(uses.installed, useCode.text), useCode.code, password);
    expect(useResponse.status).toBeGreaterThanOrEqual(500);
    expect(uses.installed.calls.get("adminRecoveryUse")).toBe(1);
    expect(await countOf(uses.installed, ADMIN_RECOVERY_USED_TABLE, "fingerprint = ?", useCode.codeHash)).toBe(1);
    expect((await signIn(uses.installed.env, uses.email, password)).status).toBe(200);
  });
});
