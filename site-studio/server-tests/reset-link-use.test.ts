import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTES, getsSessionCookie, isOriginChecked, secondStepReply, signInReply } from "../shared/routes";
import { normalisePassword } from "../shared/setup";
import { markerCookieName } from "../server/auth/marker";
import { hashPassword, HASH_QUEUE_MAX_WAITING, hashQueue } from "../server/auth/password";
import { sessionCookieName, sha256Hex } from "../server/auth/session";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import type { Installation } from "../server/installation/Installation";
import { PASSWORD_RESETS_TABLE, RESET_LINK_PRUNE_BATCH, RESET_LOOKS_PER_ADDRESS_PER_MINUTE } from "../server/installation/resetLinkStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { MARKER_FLOORS_TABLE, PENDING_TABLE, SESSIONS_TABLE, TICKETS_TABLE } from "../server/installation/signInStore";
import {
  ACCOUNT_CHECK_TICKETS_TABLE,
  ACCOUNT_PASSWORD_TICKETS_TABLE,
  RECOVERY_CODES_TABLE,
  TWO_STEP_SETUPS_TABLE,
  TWO_STEP_TABLE,
} from "../server/installation/twoStepStore";
import {
  GATE_PASSWORD,
  ORIGIN,
  SECOND_STEP_PATH,
  gateAccountOn,
  gateAdministrator,
  get,
  installationFor,
  jarFrom,
  post,
  randomCode,
  readSession,
  refusalOf,
  seedAccount,
  signedIn,
  signIn,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
  type Wrap,
} from "./signin-helpers";

// Using a password reset link (story 1.11, spec 2; D-4, D-5, D-6, D-7's referrer paths, D-8, D-14 on
// use, D-22 at use, D-24's prune on use). Owns criteria 3 (the current password works until the use),
// 5 (the use ends every session, clears the email's wait, old markers stop counting), 7 (two-step
// stays on), 14 (a link works once), 15 (origin and header) and 18 (a deactivated account's link is
// cancelled); supports 2 (the secret never in a row or the log) and 6 (the notice, once). Takes
// deferred rows R6 and R8 (the marker floor) and R7 (the busy queue); R3 (`hash_identity`) is in
// account-store.test.ts. Every password, secret and code is made up at run time.

const READ_PATH = ROUTES.resetLinkRead.path;
const USE_PATH = ROUTES.resetLinkUse.path;

/** A password no one chose: 39 characters, made at run time. */
function newPassword(): string {
  return `pw-${randomCode()}`;
}

type Answer = { status: number; code?: string; field?: string; body?: unknown };

async function answer(response: Response, entered: string[] = []): Promise<Answer> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  const refusal = await refusalOf(response, entered);
  return refusal.field === undefined ? { status: response.status, code: refusal.code } : { status: response.status, code: refusal.code, field: refusal.field };
}

function readLink(target: Env, secret: string, options: { origin?: string | null; header?: string | null; cookies?: Record<string, string>; address?: string } = {}) {
  return post(target, READ_PATH, { secret }, options);
}

function useLink(target: Env, secret: string, password: string, options: { origin?: string | null; header?: string | null; cookies?: Record<string, string>; address?: string } = {}) {
  return post(target, USE_PATH, { secret, password }, options);
}

function rows(installed: Installed, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

async function countOf(installed: Installed, table: string, where: string, ...bindings: unknown[]): Promise<number> {
  const [row] = await rows(installed, `SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...bindings);
  return Number(row!.n);
}

/** Every row of every table, as text: for "nothing written" and for "no secret in any row". */
function everything(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const tables = state.storage.sql
      .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name`)
      .toArray();
    return JSON.stringify(tables.map(({ name }) => [name, state.storage.sql.exec(`SELECT * FROM "${name}" ORDER BY 1`).toArray()]));
  });
}

/** Captures every console line written while `work` runs. */
async function logged<T>(work: () => Promise<T>): Promise<{ value: T; lines: string[] }> {
  const lines: string[] = [];
  const methods = ["log", "info", "warn", "error", "debug"] as const;
  const saved = methods.map((method) => console[method]);
  for (const method of methods) {
    console[method] = (...args: unknown[]) => {
      lines.push(args.map((arg) => (typeof arg === "string" ? arg : (JSON.stringify(arg) ?? String(arg)))).join(" "));
    };
  }
  try {
    return { value: await work(), lines };
  } finally {
    methods.forEach((method, index) => (console[method] = saved[index]!));
  }
}

/** Issues a reset link for `userId` through the issue route; answers the secret and link id. */
async function issued(admin: GateBrowser, userId: string): Promise<{ secret: string; linkId: string }> {
  const response = await post(admin.installed.env, ROUTES.accountResetLink.path, { accountId: admin.accountId, userId }, { cookies: admin.cookies });
  expect(response.status, await response.clone().text()).toBe(200);
  const body = (await response.json()) as { link: string; linkId: string };
  return { secret: body.link.slice(body.link.indexOf("#") + 1), linkId: body.linkId };
}

/** Uses a link with a new password, failing the test unless it answers `{}`; checks no cookie is set. */
async function used(target: Env, secret: string, password: string): Promise<void> {
  const response = await useLink(target, secret, password);
  expect(response.status, await response.clone().text()).toBe(200);
  expect(await response.json()).toEqual({});
  expect(response.headers.getSetCookie()).toEqual([]);
}

/** Administrator Ann and standard Tess, signed in, on an installation of the test's own. */
async function cast(name: string, wrap?: Wrap) {
  const ann = await gateAdministrator(`reset-use-${name}`, wrap, { name: "Ann Admin", email: "ann@acme.test" });
  const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
  return { ann, tess, installed: ann.installed };
}

/** Counts five failed attempts for the email with no marker and no known address, so its wait applies (story 1.3). */
async function emailWait(installed: Installed, email: string): Promise<void> {
  await runInDurableObject(installed.stub, async (instance: Installation) => {
    for (let n = 0; n < 5; n += 1) await instance.signIn.attempt({ email, address: "unknown", cookies: {} }, Date.now());
  });
}

/** Stores one row of each kind the use ends for the account: a pending second step, a sign-in ticket, an account check, a password ticket and a set-up. */
async function seedBegun(installed: Installed, userId: string): Promise<void> {
  const hex = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const later = Date.now() + 5 * 60_000;
  await runInDurableObject(installed.stub, (_instance, state) => {
    const sql = state.storage.sql;
    sql.exec(
      `INSERT INTO ${PENDING_TABLE} (token_hash, user_id, email_key, address_failure_id, marker_id, hash_identity, presented_session_hash, expires_at)
       VALUES (?, ?, ?, NULL, NULL, 'x.y', NULL, ?)`,
      hex(),
      userId,
      hex(),
      later,
    );
    sql.exec(
      `INSERT INTO ${TICKETS_TABLE} (ticket, user_id, email_key, address_failure_id, marker_id, hash_identity, presented_session_hash, expires_at)
       VALUES (?, ?, ?, NULL, NULL, 'x.y', NULL, ?)`,
      hex(),
      userId,
      hex(),
      later,
    );
    sql.exec(
      `INSERT INTO ${ACCOUNT_CHECK_TICKETS_TABLE} (ticket, account_id, session_hash, email_key, address_failure_id, marker_id, hash_identity, purpose, expires_at)
       VALUES (?, ?, ?, ?, NULL, NULL, 'x.y', 'turn_on', ?)`,
      hex(),
      userId,
      hex(),
      hex(),
      later,
    );
    sql.exec(
      `INSERT INTO ${ACCOUNT_PASSWORD_TICKETS_TABLE} (ticket, account_id, session_hash, email_key, address_failure_id, marker_id, hash_identity, expires_at)
       VALUES (?, ?, ?, ?, NULL, NULL, 'x.y', ?)`,
      hex(),
      userId,
      hex(),
      hex(),
      later,
    );
    sql.exec(`INSERT INTO ${TWO_STEP_SETUPS_TABLE} (account_id, setup_id, secret_ciphertext, expires_at) VALUES (?, ?, 'c', ?)`, userId, hex(), later);
  });
}

async function begunOf(installed: Installed, userId: string) {
  return {
    sessions: await countOf(installed, SESSIONS_TABLE, "user_id = ?", userId),
    pending: await countOf(installed, PENDING_TABLE, "user_id = ?", userId),
    signInTickets: await countOf(installed, TICKETS_TABLE, "user_id = ?", userId),
    checkTickets: await countOf(installed, ACCOUNT_CHECK_TICKETS_TABLE, "account_id = ?", userId),
    passwordTickets: await countOf(installed, ACCOUNT_PASSWORD_TICKETS_TABLE, "account_id = ?", userId),
    setups: await countOf(installed, TWO_STEP_SETUPS_TABLE, "account_id = ?", userId),
  };
}

async function noticeColumns(installed: Installed, userId: string) {
  const [row] = await rows(installed, `SELECT reset_notice_by, reset_notice_at, two_step_offer FROM ${USERS_TABLE} WHERE id = ?`, userId);
  return row!;
}

/** A gated read with these cookies: the account read, which answers `not_signed_in` without a live session. */
function accountRead(target: Env, cookies: Record<string, string>) {
  return get(target, ROUTES.account.path, { cookies });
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

describe("the declarations and wording (D-4, D-8; wording.md)", () => {
  it("declare the read and the use as public, app-origin-only POSTs that get no session cookie, with wording.md's summaries", () => {
    expect(ROUTES.resetLinkRead).toMatchObject({
      id: "resetLinkRead",
      method: "POST",
      path: "/api/v1/reset-links/read",
      class: "public",
      appOriginOnly: true,
      summary: "Reads a password reset link by its secret, for the reset page: who issued it, if an administrator did, the installation's name, the account's email and name. Writes nothing.",
    });
    expect(ROUTES.resetLinkUse).toMatchObject({
      id: "resetLinkUse",
      method: "POST",
      path: "/api/v1/reset-links/use",
      class: "public",
      appOriginOnly: true,
      summary:
        "Sets a new password with a password reset link, once: ends every session of the account, revokes its access tokens, clears its " +
        "sign-in wait and leaves two-step verification as it was. Signs nobody in.",
    });
    for (const route of [ROUTES.resetLinkRead, ROUTES.resetLinkUse]) {
      expect(isOriginChecked(route), route.id).toBe(true);
      expect(getsSessionCookie(route), route.id).toBe(false);
      expect(route.countsAsUse, route.id).toBeUndefined();
    }
  });

  it("add reset_link_unusable as wording.md gives it", () => {
    expect((REFUSALS as Record<string, unknown>).reset_link_unusable).toEqual({
      status: 410,
      message: "This reset link no longer works. It may have been used, or it expired. Ask an administrator for a new one.",
    });
  });

  it("let the sign-in and second-step replies carry the notice and the offer, and nothing else new", () => {
    const at = new Date().toISOString();
    for (const body of [{}, { passwordReset: { by: "Ann", at } }, { offerTwoStep: true }, { passwordReset: { by: "Ann", at }, offerTwoStep: true }].map((extra) => ({ name: "Tess", accountId: "a1", ...extra }))) {
      expect(signInReply.parse(body)).toEqual(body);
      expect(secondStepReply.parse(body)).toEqual(body);
    }
    expect(signInReply.safeParse({ secondStep: true, passwordReset: { by: "Ann", at } }).success).toBe(false);
    expect(signInReply.safeParse({ name: "Tess", accountId: "a1", offerTwoStep: false }).success).toBe(false);
    expect(secondStepReply.safeParse({ name: "Tess", accountId: "a1", passwordReset: { by: "Ann" } }).success).toBe(false);
  });
});

describe("the reset page's referrer policy (D-7)", () => {
  it("answers /reset and /reset/ with Referrer-Policy: no-referrer, and /resets and /reset/other without it", async () => {
    const html = '<!doctype html><div id="root"></div>';
    const fakeEnv = { ...env, ASSETS: { fetch: async () => new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }) } } as unknown as Env;
    for (const path of ["/reset", "/reset/", "/reset?from=mail"]) {
      const response = await handleRequest(new Request(ORIGIN + path, { headers: { accept: "text/html" } }), fakeEnv);
      await response.arrayBuffer();
      expect(response.headers.get("referrer-policy"), path).toBe("no-referrer");
    }
    for (const path of ["/resets", "/reset/other", "/"]) {
      const response = await handleRequest(new Request(ORIGIN + path, { headers: { accept: "text/html" } }), fakeEnv);
      await response.arrayBuffer();
      expect(response.headers.get("referrer-policy"), path).toBeNull();
    }
  });
});

describe("reading a reset link (D-4; criterion 3)", { timeout: 300_000 }, () => {
  it("Read: answers the issuer's name at issue, the installation's name, the account's email and name, writes nothing, and the secret is in no row or log line", async () => {
    const { ann, tess, installed } = await cast("read");
    const { secret } = await issued(ann, tess.accountId);
    // The issuer's name is the one stored at issue: a rename after it does not change the read.
    await rows(installed, `UPDATE ${USERS_TABLE} SET name = 'Ann Renamed' WHERE id = ?`, ann.accountId);
    const before = await everything(installed);
    const { value: response, lines } = await logged(() => readLink(installed.env, secret));
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ issuerName: "Ann Admin", installationName: expect.any(String), email: "tess@acme.test", name: "Tess Standard" });
    const after = await everything(installed);
    expect(after).toBe(before);
    expect(after).not.toContain(secret);
    expect(lines.join("\n")).not.toContain(secret);
  });

  it("Password still works: an issued, unused link leaves the old password signing in", async () => {
    const { ann, tess, installed } = await cast("still-works");
    await issued(ann, tess.accountId);
    const response = await signIn(installed.env, tess.email, GATE_PASSWORD);
    expect(response.status, await response.clone().text()).toBe(200);
  });

  it("Bare reset: the read is retried once after a bare reset", async () => {
    const { ann, tess, installed } = await cast("read-retry", resetOnce("resetLinkInfo"));
    const { secret } = await issued(ann, tess.accountId);
    installed.calls.clear();
    const response = await readLink(installed.env, secret);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(installed.calls.get("resetLinkInfo")).toBe(2);
  });
});

describe("using a reset link (D-4, D-5, D-24; criteria 3, 5, 14)", { timeout: 600_000 }, () => {
  it("Use: answers {} and sets no cookie; new hash, used_at set, every session, pending second step, ticket, account check and set-up gone; old cookies not signed in; old password refused, new one signs in; the secret in no row or log line", async () => {
    const { ann, tess, installed } = await cast("use");
    const second = await signedIn(installed.env, tess.email, GATE_PASSWORD);
    const third = await signedIn(installed.env, tess.email, GATE_PASSWORD);
    await seedBegun(installed, tess.accountId);
    expect(await begunOf(installed, tess.accountId)).toEqual({ sessions: 3, pending: 1, signInTickets: 1, checkTickets: 1, passwordTickets: 1, setups: 1 });
    const { secret, linkId } = await issued(ann, tess.accountId);
    const [hashBefore] = await rows(installed, `SELECT password_salt, password_hash, version, role, active FROM ${USERS_TABLE} WHERE id = ?`, tess.accountId);
    const annSessions = await countOf(installed, SESSIONS_TABLE, "user_id = ?", ann.accountId);
    const password = newPassword();

    const start = Date.now();
    const { value: response, lines } = await logged(() => useLink(installed.env, secret, password));
    const end = Date.now();
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({});
    expect(response.headers.getSetCookie()).toEqual([]);

    const [hashAfter] = await rows(installed, `SELECT password_salt, password_hash, version, role, active FROM ${USERS_TABLE} WHERE id = ?`, tess.accountId);
    expect(hashAfter!.password_hash).not.toBe(hashBefore!.password_hash);
    expect(hashAfter!.password_salt).not.toBe(hashBefore!.password_salt);
    // Version, role and state unchanged (the use edits no administrator field).
    expect([hashAfter!.version, hashAfter!.role, hashAfter!.active]).toEqual([hashBefore!.version, hashBefore!.role, hashBefore!.active]);
    const [link] = await rows(installed, `SELECT used_at, cancelled_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, linkId);
    expect(link!.cancelled_at).toBeNull();
    expect(Number(link!.used_at)).toBeGreaterThanOrEqual(start);
    expect(Number(link!.used_at)).toBeLessThanOrEqual(end);
    // Every row the old password opened is gone, and the use created no session.
    expect(await begunOf(installed, tess.accountId)).toEqual({ sessions: 0, pending: 0, signInTickets: 0, checkTickets: 0, passwordTickets: 0, setups: 0 });
    // Another account is untouched.
    expect(await countOf(installed, SESSIONS_TABLE, "user_id = ?", ann.accountId)).toBe(annSessions);

    for (const cookies of [tess.cookies, second, third]) {
      expect(await answer(await accountRead(installed.env, cookies))).toMatchObject({ status: 401, code: "not_signed_in" });
      expect(await (await readSession(installed.env, { cookies })).json()).toMatchObject({ signedIn: false });
    }
    expect(await answer(await signIn(installed.env, tess.email, GATE_PASSWORD), [GATE_PASSWORD])).toMatchObject({ code: "signin_failed" });
    expect((await signIn(installed.env, tess.email, password)).status).toBe(200);

    const all = await everything(installed);
    expect(all).not.toContain(secret);
    expect(all).not.toContain(password);
    expect(lines.join("\n")).not.toContain(secret);
    expect(lines.join("\n")).not.toContain(password);
  });

  it("Use: cancels the account's other live links and prunes at most RESET_LINK_PRUNE_BATCH expired rows", async () => {
    const { ann, tess, installed } = await cast("use-others");
    const { secret, linkId } = await issued(ann, tess.accountId);
    // A second live row for the account, written directly (issuing would cancel the first).
    const otherId = "o".repeat(22);
    const now = Date.now();
    await rows(
      installed,
      `INSERT INTO ${PASSWORD_RESETS_TABLE} (link_id, secret_hash, account_id, issuer_id, issuer_name, issuer_via, issued_at, expires_at)
       VALUES (?, ?, ?, ?, 'Ann Admin', NULL, ?, ?)`,
      otherId,
      await sha256Hex(randomCode()),
      tess.accountId,
      ann.accountId,
      now,
      now + 60 * 60_000,
    );
    for (let n = 0; n < RESET_LINK_PRUNE_BATCH + 3; n += 1) {
      await rows(
        installed,
        `INSERT INTO ${PASSWORD_RESETS_TABLE} (link_id, secret_hash, account_id, issuer_id, issuer_name, issuer_via, issued_at, expires_at)
         VALUES (?, ?, ?, ?, 'Ann Admin', NULL, ?, ?)`,
        `expired-${String(n).padStart(14, "0")}`,
        await sha256Hex(randomCode()),
        ann.accountId,
        ann.accountId,
        now - 2 * 24 * 60 * 60_000,
        now - 24 * 60 * 60_000 - n,
      );
    }
    await used(installed.env, secret, newPassword());
    const [other] = await rows(installed, `SELECT cancelled_at, used_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, otherId);
    expect(other!.cancelled_at).not.toBeNull();
    expect(other!.used_at).toBeNull();
    expect(await countOf(installed, PASSWORD_RESETS_TABLE, "link_id LIKE 'expired-%'")).toBe(3);
    expect(await countOf(installed, PASSWORD_RESETS_TABLE, "link_id = ?", linkId)).toBe(1);
  });

  it("Wait cleared and Marker floor: the email's wait from before is gone (the new password signs in at once); a marker issued before no longer skips the email's wait; the floor is the use's time", async () => {
    const { ann, tess, installed } = await cast("wait-marker");
    const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
    const oldMarker = { [markerCookieName(identifier)]: tess.cookies[markerCookieName(identifier)]! };
    expect(Object.values(oldMarker)[0]).toBeTruthy();
    // Before the use the marker skips the email's wait.
    await emailWait(installed, tess.email);
    expect(await answer(await signIn(installed.env, tess.email, GATE_PASSWORD), [GATE_PASSWORD])).toMatchObject({ status: 429, code: "signin_wait" });
    expect((await signIn(installed.env, tess.email, GATE_PASSWORD, { cookies: oldMarker })).status).toBe(200);
    // A wait again, then the use.
    await emailWait(installed, tess.email);
    const { secret } = await issued(ann, tess.accountId);
    const password = newPassword();
    const start = Date.now();
    await used(installed.env, secret, password);
    const end = Date.now();
    const [floor] = await rows(installed, `SELECT not_before FROM ${MARKER_FLOORS_TABLE} WHERE account_id = ?`, tess.accountId);
    expect(Number(floor!.not_before)).toBeGreaterThanOrEqual(start);
    expect(Number(floor!.not_before)).toBeLessThanOrEqual(end);
    // Wait cleared: no marker, the new password signs in at once.
    expect((await signIn(installed.env, tess.email, password)).status).toBe(200);
    // Marker floor: with a new wait, the old marker no longer skips it.
    await emailWait(installed, tess.email);
    expect(await answer(await signIn(installed.env, tess.email, password, { cookies: oldMarker }), [password])).toMatchObject({ status: 429, code: "signin_wait" });
  });

  it("Twice: a used link's read and use answer reset_link_unusable, writing nothing", async () => {
    const { ann, tess, installed } = await cast("twice");
    const { secret } = await issued(ann, tess.accountId);
    const first = newPassword();
    await used(installed.env, secret, first);
    const before = await everything(installed);
    const second = newPassword();
    expect(await answer(await readLink(installed.env, secret), [secret])).toEqual({ status: 410, code: "reset_link_unusable" });
    expect(await answer(await useLink(installed.env, secret, second), [secret, second])).toEqual({ status: 410, code: "reset_link_unusable" });
    expect(await everything(installed)).toBe(before);
    expect((await signIn(installed.env, tess.email, first)).status).toBe(200);
  });

  it("Expired: a link whose expiry has passed answers reset_link_unusable on read and use, writing nothing", async () => {
    const { ann, tess, installed } = await cast("expired");
    const { secret, linkId } = await issued(ann, tess.accountId);
    await rows(installed, `UPDATE ${PASSWORD_RESETS_TABLE} SET expires_at = ? WHERE link_id = ?`, Date.now() - 1, linkId);
    const before = await everything(installed);
    const password = newPassword();
    expect(await answer(await readLink(installed.env, secret), [secret])).toEqual({ status: 410, code: "reset_link_unusable" });
    expect(await answer(await useLink(installed.env, secret, password), [secret, password])).toEqual({ status: 410, code: "reset_link_unusable" });
    expect(await everything(installed)).toBe(before);
  });

  it("Cancelled: a link replaced by a newer one, or cancelled from Users, answers reset_link_cancelled on read and use, writing nothing", async () => {
    const { ann, tess, installed } = await cast("cancelled");
    const replaced = await issued(ann, tess.accountId);
    const newer = await issued(ann, tess.accountId);
    const cancelled = await post(installed.env, ROUTES.accountResetLinkCancel.path, { accountId: ann.accountId, linkId: newer.linkId }, { cookies: ann.cookies });
    expect(cancelled.status, await cancelled.clone().text()).toBe(200);
    const before = await everything(installed);
    for (const { secret } of [replaced, newer]) {
      const password = newPassword();
      expect(await answer(await readLink(installed.env, secret), [secret])).toEqual({ status: 410, code: "reset_link_cancelled" });
      expect(await answer(await useLink(installed.env, secret, password), [secret, password])).toEqual({ status: 410, code: "reset_link_cancelled" });
    }
    expect(await everything(installed)).toBe(before);
  });

  it("Order: a link cancelled and then past its expiry still answers reset_link_cancelled on read and use, until its row is pruned, writing nothing (D-8; whole-story review, finding 6)", async () => {
    const { ann, tess, installed } = await cast("cancelled-expired");
    const link = await issued(ann, tess.accountId);
    const cancelled = await post(installed.env, ROUTES.accountResetLinkCancel.path, { accountId: ann.accountId, linkId: link.linkId }, { cookies: ann.cookies });
    expect(cancelled.status, await cancelled.clone().text()).toBe(200);
    await rows(installed, `UPDATE ${PASSWORD_RESETS_TABLE} SET expires_at = ? WHERE link_id = ?`, Date.now() - 1, link.linkId);
    const before = await everything(installed);
    const password = newPassword();
    expect(await answer(await readLink(installed.env, link.secret), [link.secret])).toEqual({ status: 410, code: "reset_link_cancelled" });
    expect(await answer(await useLink(installed.env, link.secret, password), [link.secret, password])).toEqual({ status: 410, code: "reset_link_cancelled" });
    expect(await everything(installed)).toBe(before);
  });

  it("Deactivated: a deactivated account's link answers reset_link_cancelled on read and use, and so does a row left live by a direct write, writing nothing (criterion 18)", async () => {
    const { ann, tess, installed } = await cast("deactivated");
    const { secret, linkId } = await issued(ann, tess.accountId);
    const [row] = await rows(installed, `SELECT version FROM ${USERS_TABLE} WHERE id = ?`, tess.accountId);
    const off = await post(installed.env, ROUTES.accountDeactivate.path, { accountId: ann.accountId, userId: tess.accountId, version: row!.version }, { cookies: ann.cookies });
    expect(off.status, await off.clone().text()).toBe(200);
    let before = await everything(installed);
    let password = newPassword();
    expect(await answer(await readLink(installed.env, secret), [secret])).toEqual({ status: 410, code: "reset_link_cancelled" });
    expect(await answer(await useLink(installed.env, secret, password), [secret, password])).toEqual({ status: 410, code: "reset_link_cancelled" });
    expect(await everything(installed)).toBe(before);
    // The row live again by a direct write: the account's state alone still refuses it, on both routes alike.
    await rows(installed, `UPDATE ${PASSWORD_RESETS_TABLE} SET cancelled_at = NULL WHERE link_id = ?`, linkId);
    before = await everything(installed);
    password = newPassword();
    expect(await answer(await readLink(installed.env, secret), [secret])).toEqual({ status: 410, code: "reset_link_cancelled" });
    expect(await answer(await useLink(installed.env, secret, password), [secret, password])).toEqual({ status: 410, code: "reset_link_cancelled" });
    expect(await everything(installed)).toBe(before);
  });

  it("Weak password: one equal to the account's email, or too short, answers invalid_input naming password, writing nothing", async () => {
    const { ann, tess, installed } = await cast("weak");
    const { secret } = await issued(ann, tess.accountId);
    const before = await everything(installed);
    for (const password of ["TESS@acme.test", randomCode().slice(0, 5)]) {
      expect(await answer(await useLink(installed.env, secret, password), [secret, password])).toEqual({ status: 400, code: "invalid_input", field: "password" });
    }
    expect(await everything(installed)).toBe(before);
    expect((await readLink(installed.env, secret)).status).toBe(200);
  });

  it("Busy: with the hash queue full the use answers signin_busy before asking the object, writing nothing", async () => {
    const { ann, tess, installed } = await cast("busy");
    const { secret } = await issued(ann, tess.accountId);
    const before = await everything(installed);
    installed.calls.clear();
    const password = newPassword();
    const release = fillHashQueue();
    let response: Response;
    try {
      expect(hashQueue.hasRoom()).toBe(false);
      response = await useLink(installed.env, secret, password);
    } finally {
      await release();
    }
    expect(await answer(response, [secret, password])).toEqual({ status: 503, code: "signin_busy" });
    expect(installed.calls.size).toBe(0);
    expect(await everything(installed)).toBe(before);
  });

  it("Origin: the read and the use without the app's header, and from another origin, answer origin_refused, writing nothing (criterion 15)", async () => {
    const { ann, tess, installed } = await cast("origin");
    const { secret } = await issued(ann, tess.accountId);
    const before = await everything(installed);
    installed.calls.clear();
    const password = newPassword();
    for (const options of [{ header: null }, { origin: "https://elsewhere.example" }]) {
      expect(await answer(await readLink(installed.env, secret, options), [secret])).toMatchObject({ status: 403, code: "origin_refused" });
      expect(await answer(await useLink(installed.env, secret, password, options), [secret, password])).toMatchObject({ status: 403, code: "origin_refused" });
    }
    expect(installed.calls.size).toBe(0);
    expect(await everything(installed)).toBe(before);
  });

  it("Malformed: a secret of the wrong shape answers reset_link_unusable on read and use without asking the object", async () => {
    const installed = installationFor("reset-use-malformed");
    installed.calls.clear();
    const password = newPassword();
    for (const secret of ["A".repeat(42), "A".repeat(44), `${"A".repeat(42)}+`]) {
      expect(await answer(await readLink(installed.env, secret), [secret])).toEqual({ status: 410, code: "reset_link_unusable" });
      expect(await answer(await useLink(installed.env, secret, password), [secret, password])).toEqual({ status: 410, code: "reset_link_unusable" });
    }
    // Empty or longer than 256 characters: the input check refuses it naming the field, as an invitation's.
    for (const secret of ["", "A".repeat(257)]) {
      expect(await answer(await readLink(installed.env, secret), [])).toEqual({ status: 400, code: "invalid_input", field: "secret" });
      expect(await answer(await useLink(installed.env, secret, password), [password])).toEqual({ status: 400, code: "invalid_input", field: "secret" });
    }
    expect(installed.calls.size).toBe(0);
    // Unknown but well formed: the object is asked, and answers the same.
    const unknown = "B".repeat(43);
    expect(await answer(await readLink(installed.env, unknown), [unknown])).toEqual({ status: 410, code: "reset_link_unusable" });
    expect([...installed.calls.keys()]).toEqual(["resetLinkInfo"]);
  });

  it("Bare reset: the use is never sent again after a bare reset, and its write stands", async () => {
    const { ann, tess, installed } = await cast("use-retry", resetOnce("useResetLink"));
    const { secret, linkId } = await issued(ann, tess.accountId);
    installed.calls.clear();
    const password = newPassword();
    const log = console.error;
    console.error = () => {};
    let response: Response;
    try {
      response = await useLink(installed.env, secret, password);
    } finally {
      console.error = log;
    }
    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(installed.calls.get("useResetLink")).toBe(1);
    const [link] = await rows(installed, `SELECT used_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, linkId);
    expect(link!.used_at).not.toBeNull();
    expect((await signIn(installed.env, tess.email, password)).status).toBe(200);
  });

  it("Expires during hash: a link read live whose expiry passes before the step is refused reset_link_unusable, writing nothing", async () => {
    const { ann, tess, installed } = await cast("expires-during");
    const { secret, linkId } = await issued(ann, tess.accountId);
    const [link] = await rows(installed, `SELECT expires_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, linkId);
    const expiresAt = Number(link!.expires_at);
    const passwordHash = await hashPassword(normalisePassword(newPassword()));
    const secretHash = await sha256Hex(secret);
    const before = await everything(installed);
    const outcome = await runInDurableObject(installed.stub, async (instance: Installation) => {
      try {
        // Live at the request's time; the deciding clock, read inside the step, is past the expiry.
        await instance.resetLinks.use({ secretHash, passwordHash }, Date.now(), () => expiresAt);
        return "used";
      } catch (error) {
        return (error as { code?: string }).code ?? "thrown";
      }
    });
    expect(outcome).toBe("reset_link_unusable");
    expect(await everything(installed)).toBe(before);
  });
});

describe("the count of looks at links by address (SCRUM-322)", { timeout: 300_000 }, () => {
  const [HERE, THERE] = ["192.0.2.10", "198.51.100.20"];
  const UNKNOWN = "0".repeat(64);

  /** Looks at a link no one has `times` times from `address` at `at`, straight in the object: what each answered. */
  const looks = (installed: Installed, address: string | undefined, times: number, at = Date.now()) =>
    runInDurableObject(installed.stub, (instance: Installation) =>
      Array.from({ length: times }, () => {
        try {
          return instance.resetLinks.info(UNKNOWN, at, address);
        } catch (error) {
          const { code, retryAfterSeconds } = error as { code: string; retryAfterSeconds?: number };
          return retryAfterSeconds === undefined ? code : `${code} ${retryAfterSeconds}`;
        }
      }));

  it("Over the limit: the read and the use answer signin_wait with the seconds, for a live link and an unknown one alike, writing nothing and hashing nothing; another address and an unknown one go on", async () => {
    const { ann, tess, installed } = await cast("looks");
    const { secret } = await issued(ann, tess.accountId);
    const before = await everything(installed);
    expect(new Set(await looks(installed, HERE, RESET_LOOKS_PER_ADDRESS_PER_MINUTE))).toEqual(new Set(["reset_link_unusable"]));
    installed.calls.clear();
    const password = newPassword();
    for (const asked of [secret, "B".repeat(43)]) {
      for (const response of [await readLink(installed.env, asked, { address: HERE }), await useLink(installed.env, asked, password, { address: HERE })]) {
        const body = (await response.clone().json()) as { error: { retryAfterSeconds: number } };
        expect(body.error.retryAfterSeconds > 0 && body.error.retryAfterSeconds <= 60, "a wait of a minute at most").toBe(true);
        expect(response.headers.get("retry-after")).toBe(String(body.error.retryAfterSeconds));
        expect(await answer(response, [asked, password])).toEqual({ status: 429, code: "signin_wait" });
      }
    }
    expect([...installed.calls.keys()], "the use stops at its look").toEqual(["resetLinkInfo"]);
    // A malformed secret is still answered without the object, and so without the count.
    expect(await answer(await readLink(installed.env, "A".repeat(42), { address: HERE }))).toEqual({ status: 410, code: "reset_link_unusable" });
    expect((await readLink(installed.env, secret, { address: THERE })).status).toBe(200);
    expect((await readLink(installed.env, secret)).status, "no address known").toBe(200);
    expect(await everything(installed)).toBe(before);
    await used(installed.env, secret, password);
  });

  it("Each read and each use counts one look, a refused password's included", async () => {
    const { ann, tess, installed } = await cast("looks-counted");
    const { secret } = await issued(ann, tess.accountId);
    await looks(installed, HERE, RESET_LOOKS_PER_ADDRESS_PER_MINUTE - 2);
    expect((await readLink(installed.env, secret, { address: HERE })).status).toBe(200);
    expect(await answer(await useLink(installed.env, secret, "tess@acme.test", { address: HERE }))).toEqual({ status: 400, code: "invalid_input", field: "password" });
    expect(await answer(await readLink(installed.env, secret, { address: HERE }))).toEqual({ status: 429, code: "signin_wait" });
  });

  it("The unknown address is never refused, however it is given, so no one can keep everyone else out", async () => {
    const { installed } = await cast("looks-unknown");
    for (const address of ["unknown", undefined]) {
      expect(new Set(await looks(installed, address, RESET_LOOKS_PER_ADDRESS_PER_MINUTE * 2))).toEqual(new Set(["reset_link_unusable"]));
    }
  });

  it("The wait ends a minute after the look that makes room; a refused look does not lengthen it", async () => {
    const { installed } = await cast("looks-end");
    const start = Date.now();
    await looks(installed, HERE, 1, start);
    await looks(installed, HERE, RESET_LOOKS_PER_ADDRESS_PER_MINUTE - 1, start + 20_000);
    expect(await looks(installed, HERE, 3, start + 30_000)).toEqual(Array(3).fill("signin_wait 30"));
    expect(await looks(installed, HERE, 2, start + 60_000)).toEqual(["reset_link_unusable", "signin_wait 20"]);
  });

  it("A person with a genuine link who reloads the page 20 times and mistypes 20 passwords in one minute never meets it", async () => {
    const { ann, tess, installed } = await cast("looks-genuine");
    const { secret } = await issued(ann, tess.accountId);
    for (let time = 0; time < 20; time += 1) {
      expect((await readLink(installed.env, secret, { address: HERE })).status).toBe(200);
      expect((await useLink(installed.env, secret, "tess@acme.test", { address: HERE })).status).toBe(400);
    }
    expect((await useLink(installed.env, secret, newPassword(), { address: HERE })).status).toBe(200);
  });
});

describe("a link cancelled while the Worker hashes (D-4, D-8)", { timeout: 300_000 }, () => {
  it("Cancelled during hash: a link read live and cancelled before the step (a newer link) is refused reset_link_cancelled, writing nothing of the use", async () => {
    const { ann, tess, installed } = await cast("cancelled-during");
    const { secret, linkId } = await issued(ann, tess.accountId);
    const passwordHash = await hashPassword(normalisePassword(newPassword()));
    const secretHash = await sha256Hex(secret);
    const outcome = await runInDurableObject(installed.stub, async (instance: Installation, state) => {
      try {
        // The deciding clock is read first inside the step: cancel the link there, as a newer
        // link committed between the Worker's read and the step would have.
        await instance.resetLinks.use({ secretHash, passwordHash }, Date.now(), () => {
          state.storage.sql.exec(`UPDATE ${PASSWORD_RESETS_TABLE} SET cancelled_at = ? WHERE link_id = ?`, Date.now(), linkId);
          return Date.now();
        });
        return "used";
      } catch (error) {
        return (error as { code?: string }).code ?? "thrown";
      }
    });
    expect(outcome).toBe("reset_link_cancelled");
    // The step rolled back, the cancel with it: nothing of the use is written and the old password still signs in.
    const [link] = await rows(installed, `SELECT used_at, cancelled_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, linkId);
    expect(link).toEqual({ used_at: null, cancelled_at: null });
    expect((await signIn(installed.env, tess.email, GATE_PASSWORD)).status).toBe(200);
  });
});

describe("two-step, the notice and the offer after a use (D-4, D-6, D-14; criteria 6, 7)", { timeout: 600_000 }, () => {
  it("Notice and Offer on use: the next sign-in with the password alone answers passwordReset { by, at } and offerTwoStep once, clearing both; a second sign-in has neither", async () => {
    const { ann, tess, installed } = await cast("notice");
    const { secret } = await issued(ann, tess.accountId);
    await rows(installed, `UPDATE ${USERS_TABLE} SET name = 'Ann Renamed' WHERE id = ?`, ann.accountId);
    const password = newPassword();
    const start = Date.now();
    await used(installed.env, secret, password);
    const end = Date.now();
    const stored = await noticeColumns(installed, tess.accountId);
    expect(stored.reset_notice_by).toBe("Ann Admin");
    expect(Number(stored.reset_notice_at)).toBeGreaterThanOrEqual(start);
    expect(Number(stored.reset_notice_at)).toBeLessThanOrEqual(end);
    expect(stored.two_step_offer).toBe(1);

    const first = await signIn(installed.env, tess.email, password);
    expect(first.status).toBe(200);
    const body = (await first.json()) as { name: string; passwordReset: { by: string; at: string }; offerTwoStep: boolean };
    expect(body).toEqual({ name: "Tess Standard", accountId: expect.any(String), passwordReset: { by: "Ann Admin", at: new Date(Number(stored.reset_notice_at)).toISOString() }, offerTwoStep: true });
    expect(signInReply.parse(body)).toEqual(body);
    expect(await noticeColumns(installed, tess.accountId)).toEqual({ reset_notice_by: null, reset_notice_at: null, two_step_offer: 0 });

    const again = await signIn(installed.env, tess.email, password);
    expect(await again.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String) });
  });

  it("Two-step kept, Notice pending, Notice with a code: two-step stays on; the password step answers only secondStep and keeps the notice; a code completes it with the notice once; recovery codes unchanged; no offer", async () => {
    const { ann, tess, installed } = await cast("two-step");
    const on = await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    const [twoStepBefore] = await rows(installed, `SELECT * FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, tess.accountId);
    const codesBefore = await rows(installed, `SELECT * FROM ${RECOVERY_CODES_TABLE} WHERE account_id = ? ORDER BY code_hash`, tess.accountId);
    expect(codesBefore.length).toBe(10);
    const { secret } = await issued(ann, tess.accountId);
    const password = newPassword();
    await used(installed.env, secret, password);
    expect(await rows(installed, `SELECT * FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, tess.accountId)).toEqual([twoStepBefore]);
    expect(await rows(installed, `SELECT * FROM ${RECOVERY_CODES_TABLE} WHERE account_id = ? ORDER BY code_hash`, tess.accountId)).toEqual(codesBefore);
    expect((await noticeColumns(installed, tess.accountId)).two_step_offer).toBe(0);

    const pending = await signIn(installed.env, tess.email, password);
    expect(pending.status).toBe(200);
    expect(await pending.json()).toEqual({ secondStep: true });
    expect((await noticeColumns(installed, tess.accountId)).reset_notice_by).toBe("Ann Admin");

    const jar = jarFrom(pending);
    const done = await post(installed.env, SECOND_STEP_PATH, { method: "code", code: await on.codes.next() }, { cookies: jar });
    expect(done.status, await done.clone().text()).toBe(200);
    const body = (await done.json()) as Record<string, unknown>;
    expect(body).toEqual({ name: "Tess Standard", accountId: expect.any(String), passwordReset: { by: "Ann Admin", at: expect.any(String) } });
    expect(secondStepReply.parse(body)).toEqual(body);
    expect(await noticeColumns(installed, tess.accountId)).toEqual({ reset_notice_by: null, reset_notice_at: null, two_step_offer: 0 });
    expect(await rows(installed, `SELECT * FROM ${RECOVERY_CODES_TABLE} WHERE account_id = ? ORDER BY code_hash`, tess.accountId)).toEqual(codesBefore);

    const again = await signIn(installed.env, tess.email, password);
    const done2 = await post(installed.env, SECOND_STEP_PATH, { method: "code", code: await on.codes.next() }, { cookies: jarFrom(again) });
    expect(await done2.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String) });
  });

  it("Notice, recovery code: a second step with a recovery code answers the notice once, then it is cleared", async () => {
    const { ann, tess, installed } = await cast("recovery");
    const on = await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    const { secret } = await issued(ann, tess.accountId);
    const password = newPassword();
    await used(installed.env, secret, password);
    const first = await signIn(installed.env, tess.email, password);
    const done = await post(installed.env, SECOND_STEP_PATH, { method: "recovery", code: on.recoveryCodes[0] }, { cookies: jarFrom(first) });
    expect(done.status, await done.clone().text()).toBe(200);
    expect(await done.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String), passwordReset: { by: "Ann Admin", at: expect.any(String) } });
    const second = await signIn(installed.env, tess.email, password);
    const done2 = await post(installed.env, SECOND_STEP_PATH, { method: "recovery", code: on.recoveryCodes[1] }, { cookies: jarFrom(second) });
    expect(await done2.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String) });
  });

  it("an account that never had a reset answers neither field, and its notice columns are null with no offer", async () => {
    const installed = installationFor("reset-use-plain");
    const hash = await hashPassword(normalisePassword(GATE_PASSWORD));
    const accountId = await seedAccount(installed.stub, { email: "plain@acme.test", hash, name: "Plain" });
    expect(await noticeColumns(installed, accountId)).toEqual({ reset_notice_by: null, reset_notice_at: null, two_step_offer: 0 });
    const response = await signIn(installed.env, "plain@acme.test", GATE_PASSWORD);
    expect(await response.json()).toEqual({ name: "Plain", accountId: expect.any(String) });
    // Its session cookie is set as before.
    const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
    expect(jarFrom(response)[sessionCookieName(identifier)]).toBeTruthy();
  });
});
