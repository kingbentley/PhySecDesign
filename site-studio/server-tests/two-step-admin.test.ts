import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { isGatedClass, ROUTE_LIST, ROUTES, sessionReply, twoStepStateReply } from "../shared/routes";
import { accountDetailReply } from "../shared/accounts";
import { normaliseRecoveryCode } from "../shared/twoStep";
import { sha256Hex } from "../server/auth/session";
import { hashTicket } from "../server/auth/ticket";
import type { Env } from "../server/env";
import type { Installation } from "../server/installation/Installation";
import { GATE_TWO_STEP_TABLE, SETUP_ONLY_ROUTES } from "../server/installation/gate";
import { USERS_TABLE } from "../server/installation/setupStore";
import { EMAIL_FAILURES_TABLE, ADDRESS_FAILURES_TABLE, MARKER_FAILURES_TABLE, PENDING_TABLE, SESSIONS_TABLE } from "../server/installation/signInStore";
import {
  ACCOUNT_CHECK_TICKETS_TABLE,
  ACCOUNT_PASSWORD_TICKETS_TABLE,
  RECOVERY_CODES_TABLE,
  TWO_STEP_SETUPS_TABLE,
  TWO_STEP_TABLE,
} from "../server/installation/twoStepStore";
import { newDeploymentKey } from "./two-step-fixtures";
import {
  GATE_PASSWORD,
  SECOND_STEP_PATH,
  TWO_STEP_RECOVERY_CODES_PATH,
  TWO_STEP_TURN_OFF_PATH,
  gateAccountOn,
  gateAdministrator,
  gateInputFor,
  get,
  jarFrom,
  post,
  randomCode,
  readSession,
  refusalOf,
  signIn,
  signOut,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
  type Wrap,
} from "./signin-helpers";

// An administrator's two-step reset and requirement in the store and through the routes (story 1.11,
// spec 3; D-3, D-13, D-14, D-15, D-16, D-18, D-19's read fields, D-25, D-27, D-28). Owns criteria 9
// (old recovery codes refused after a two-step reset) and 19 (turning off while required is refused
// with the reason); supports 8 (the reset, then the password alone and the offer), 10 (requiring and
// removing), 11 (set-up-only sessions: the gate's refusal on every gated route but set-up's), 12 (the
// read fields) and 21 (the restore statement in the stores' headers). Every password and code is made
// up at run time; no secret or code is written anywhere.

const RESET_PATH = ROUTES.accountTwoStepReset.path;
const REQUIRE_PATH = ROUTES.accountTwoStepRequire.path;

type Answer = { status: number; code?: string; field?: string; body?: unknown };

async function answer(response: Response): Promise<Answer> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  const refusal = await refusalOf(response, []);
  return refusal.field === undefined ? { status: response.status, code: refusal.code } : { status: response.status, code: refusal.code, field: refusal.field };
}

function rows(installed: Installed, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

function exec(installed: Installed, query: string, ...bindings: unknown[]): Promise<void> {
  return runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(query, ...bindings));
}

interface RequestOptions {
  accountId?: string;
  cookies?: Record<string, string>;
  origin?: string | null;
  header?: string | null;
  env?: Env;
}

function reset(who: GateBrowser, userId: string, options: RequestOptions = {}) {
  return post(options.env ?? who.installed.env, RESET_PATH, { accountId: options.accountId ?? who.accountId, userId }, {
    cookies: options.cookies ?? who.cookies,
    origin: options.origin,
    header: options.header,
  });
}

function requireFor(who: GateBrowser, userId: string, required: boolean, version: number, options: RequestOptions = {}) {
  return post(options.env ?? who.installed.env, REQUIRE_PATH, { accountId: options.accountId ?? who.accountId, userId, required, version }, {
    cookies: options.cookies ?? who.cookies,
    origin: options.origin,
    header: options.header,
  });
}

async function versionOf(installed: Installed, accountId: string): Promise<number> {
  const [row] = await rows(installed, `SELECT version FROM ${USERS_TABLE} WHERE id = ?`, accountId);
  return Number(row!.version);
}

async function flags(installed: Installed, accountId: string): Promise<{ two_step_required: number; two_step_offer: number; version: number }> {
  const [row] = await rows(installed, `SELECT two_step_required, two_step_offer, version FROM ${USERS_TABLE} WHERE id = ?`, accountId);
  return { two_step_required: Number(row!.two_step_required), two_step_offer: Number(row!.two_step_offer), version: Number(row!.version) };
}

/** Every row of every table, as text, for "nothing written". */
function everything(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const tables = state.storage.sql
      .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name`)
      .toArray();
    return JSON.stringify(tables.map(({ name }) => [name, state.storage.sql.exec(`SELECT * FROM "${name}"`).toArray()]));
  });
}

/**
 * As `everything`, without the fields every counted route moves (story 1.6, D-1): a session's
 * `last_used_at`, and its details row's address and place. Each session's identity and lifetime, and
 * its details row's device, stay, so a refusal that ended a session is caught (pull request 23, review
 * round 1).
 */
async function stable(installed: Installed): Promise<string> {
  const tables = JSON.parse(await everything(installed)) as [string, Record<string, unknown>[]][];
  const kept: Record<string, string[]> = { [SESSIONS_TABLE]: ["last_used_at"], session_details: ["address", "city", "country"] };
  return JSON.stringify(tables.map(([name, rowsOf]) => {
    const moved = kept[name];
    if (!moved) return [name, rowsOf];
    return [name, rowsOf.map((row) => Object.fromEntries(Object.entries(row).filter(([column]) => !moved.includes(column))))];
  }));
}

/** The account's rows in each table a two-step reset deletes, counted. */
async function twoStepRowCounts(installed: Installed, accountId: string): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const [table, column] of [
    [TWO_STEP_TABLE, "account_id"],
    [TWO_STEP_SETUPS_TABLE, "account_id"],
    [RECOVERY_CODES_TABLE, "account_id"],
    [ACCOUNT_CHECK_TICKETS_TABLE, "account_id"],
    [ACCOUNT_PASSWORD_TICKETS_TABLE, "account_id"],
    [PENDING_TABLE, "user_id"],
  ] as const) {
    const [row] = await rows(installed, `SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`, accountId);
    counts[table] = Number(row!.n);
  }
  return counts;
}

async function sessionCount(installed: Installed, accountId: string): Promise<number> {
  const [row] = await rows(installed, `SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE} WHERE user_id = ?`, accountId);
  return Number(row!.n);
}

/** Deletes every sign-in failure count, so one test can try many codes without a wait. */
function clearFailures(installed: Installed): Promise<void> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    for (const table of [EMAIL_FAILURES_TABLE, ADDRESS_FAILURES_TABLE, MARKER_FAILURES_TABLE]) state.storage.sql.exec(`DELETE FROM ${table}`);
  });
}

async function failureState(installed: Installed): Promise<string> {
  return JSON.stringify([
    await rows(installed, `SELECT * FROM ${EMAIL_FAILURES_TABLE} ORDER BY email_key`),
    await rows(installed, `SELECT * FROM ${MARKER_FAILURES_TABLE} ORDER BY marker_id`),
    await rows(installed, `SELECT * FROM ${ADDRESS_FAILURES_TABLE}`),
  ]);
}

/** Every console line written while `work` runs (the installation object shares this isolate). */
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

/** The deployment key's log lines among `lines`, parsed. */
function keyEvents(lines: string[]): Record<string, unknown>[] {
  return lines.flatMap((line) => {
    try {
      const parsed = JSON.parse(line) as Record<string, unknown>;
      return typeof parsed.event === "string" && parsed.event.startsWith("deployment_key") ? [parsed] : [];
    } catch {
      return [];
    }
  });
}

/** Administrator Ann and standard Tess, both signed in. */
async function cast(name: string) {
  const ann = await gateAdministrator(`two-step-admin-${name}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
  const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
  return { ann, tess, installed: ann.installed };
}

/** What the gate decides for `routeId` and this browser's session, through `decide` itself: "admitted" or the refusal's code. */
function decided(who: GateBrowser, routeId: string): Promise<string> {
  const route = ROUTE_LIST.find((candidate) => candidate.id === routeId)!;
  const gate = gateInputFor(routeId, who.cookies, {
    project: typeof route.projectField === "string" ? crypto.randomUUID() : null,
    account: route.bindsAccount === true ? who.accountId : null,
  });
  return runInDurableObject(who.installed.stub, async (instance) => {
    const caller = await instance.gate.identify(gate);
    try {
      instance.gate.decide(caller, Date.now(), [routeId]);
      return "admitted";
    } catch (error) {
      return (error as { code?: string }).code ?? "thrown";
    }
  });
}

async function sessionOf(who: GateBrowser): Promise<Record<string, unknown>> {
  const response = await readSession(who.installed.env, { cookies: who.cookies });
  expect(response.status).toBe(200);
  const body = (await response.json()) as Record<string, unknown>;
  expect(sessionReply.safeParse(body).success, JSON.stringify(body)).toBe(true);
  return body;
}

describe("the declarations, wording and schema (D-13, D-15, D-16, D-25; wording.md)", () => {
  it("declare the reset and the requirement as administratorOnly POSTs bound to the page's account, counted as use, answering the detail entry, with wording.md's summaries", () => {
    expect(ROUTES.accountTwoStepReset).toMatchObject({
      id: "accountTwoStepReset",
      method: "POST",
      path: "/api/v1/accounts/two-step/reset",
      class: "administratorOnly",
      bindsAccount: true,
      countsAsUse: true,
      summary:
        "Resets an account's two-step verification, for a signed-in administrator and the account the page shows: its authenticator and recovery codes stop working.",
    });
    expect(ROUTES.accountTwoStepRequire).toMatchObject({
      id: "accountTwoStepRequire",
      method: "POST",
      path: "/api/v1/accounts/two-step/require",
      class: "administratorOnly",
      bindsAccount: true,
      countsAsUse: true,
      summary:
        "Requires two-step verification for an account, or removes the requirement, given the version the page read, for a signed-in administrator and the account the page shows.",
    });
    expect(ROUTES.accountTwoStepReset.reply).toBe(accountDetailReply);
    expect(ROUTES.accountTwoStepRequire.reply).toBe(accountDetailReply);
    expect(Object.keys((ROUTES.accountTwoStepReset.input as unknown as { shape: object }).shape).sort()).toEqual(["accountId", "userId"]);
    expect(Object.keys((ROUTES.accountTwoStepRequire.input as unknown as { shape: object }).shape).sort()).toEqual(["accountId", "required", "userId", "version"]);
    // The amended summaries (wording.md).
    expect(ROUTES.twoStepState.summary).toContain("whether an administrator requires two-step verification for the account");
    expect(ROUTES.session.summary).toContain("whether the signed-in account must set up two-step verification before anything else");
    expect(ROUTES.accounts.summary).toContain("its two-step requirement");
    expect(ROUTES.accountDetail.summary).toContain("the two-step requirement");
  });

  it("add the three refusals as wording.md gives them", () => {
    const refusals = REFUSALS as Record<string, { status: number; message: string }>;
    expect(refusals.two_step_setup_required).toEqual({
      status: 403,
      message: "Set up two-step verification to continue. An administrator requires it for your account.",
    });
    expect(refusals.two_step_required).toEqual({
      status: 409,
      message: "An administrator requires two-step verification for your account, so it cannot be turned off. Nothing was changed.",
    });
    expect(refusals.two_step_self_required).toEqual({
      status: 409,
      message: "Turn on two-step verification for your own account in My account first. Nothing was changed.",
    });
  });

  it("allow exactly set-up's routes and the use ping to a confined session, and name the two-step table the gate reads as the two-step store does", () => {
    expect([...SETUP_ONLY_ROUTES].sort()).toEqual(["sessionUse", "twoStepConfirm", "twoStepStart", "twoStepState"]);
    expect(GATE_TWO_STEP_TABLE).toBe(TWO_STEP_TABLE);
  });

  it("creates users.two_step_required as INTEGER NOT NULL DEFAULT 0, checked to 0 or 1", async () => {
    const { ann, installed } = await cast("schema");
    const columns = await rows(installed, `PRAGMA table_info(${USERS_TABLE})`);
    expect(columns.find((column) => column.name === "two_step_required")).toMatchObject({ type: "INTEGER", notnull: 1, dflt_value: "0" });
    expect((await flags(installed, ann.accountId)).two_step_required).toBe(0);
    await expect(exec(installed, `UPDATE ${USERS_TABLE} SET two_step_required = 2 WHERE id = ?`, ann.accountId)).rejects.toThrow();
  });

  it("states the restore statement (D-25) in the headers of the stores that hold the new records", () => {
    const sources = import.meta.glob<string>(["../server/installation/accountAdminStore.ts", "../server/installation/twoStepStore.ts", "../server/installation/setupStore.ts"], {
      query: "?raw",
      import: "default",
      eager: true,
    });
    expect(Object.keys(sources)).toHaveLength(3);
    for (const [path, text] of Object.entries(sources)) {
      const header = text
        .split(/\r?\n/)
        .filter((line) => line.startsWith("//"))
        .join(" ");
      expect(header, path).toContain("D-25");
      expect(header, path).toMatch(/revision\s+(?:\/\/\s+)?restore/);
    }
  });
});

describe("resetting two-step verification (D-13, D-14, D-27; criteria 8, 9)", { timeout: 600_000 }, () => {
  it("Reset: deletes the authenticator, set-up, recovery codes, account checks and pending second steps; sets the offer; keeps sessions, password, version and the requirement; a second step under way answers second_step_expired", async () => {
    const { ann, tess, installed } = await cast("reset");
    const on = await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect(on.recoveryCodes).toHaveLength(10);
    // An unconfirmed set-up, an account check and a password ticket, written as their own operations would.
    await exec(installed, `INSERT INTO ${TWO_STEP_SETUPS_TABLE} (account_id, setup_id, secret_ciphertext, expires_at) VALUES (?, ?, 'v1.x.y', ?)`, tess.accountId, "a".repeat(32), Date.now() + 60_000);
    for (const table of [ACCOUNT_CHECK_TICKETS_TABLE, ACCOUNT_PASSWORD_TICKETS_TABLE]) {
      const purpose = table === ACCOUNT_CHECK_TICKETS_TABLE ? ", purpose" : "";
      const purposeValue = table === ACCOUNT_CHECK_TICKETS_TABLE ? ", 'turn_off'" : "";
      await exec(
        installed,
        `INSERT INTO ${table} (ticket, account_id, session_hash, email_key, address_failure_id, marker_id, hash_identity${purpose}, expires_at)
           VALUES (?, ?, 'h', 'k', NULL, NULL, 'i'${purposeValue}, ?)`,
        crypto.randomUUID().replace(/-/g, "").padEnd(64, "0"),
        tess.accountId,
        Date.now() + 60_000,
      );
    }
    // A second step under way, from another browser.
    const pending = await signIn(installed.env, tess.email, GATE_PASSWORD);
    expect(await pending.clone().json()).toEqual({ secondStep: true });
    const pendingJar = jarFrom(pending);
    expect(await twoStepRowCounts(installed, tess.accountId)).toEqual({
      [TWO_STEP_TABLE]: 1,
      [TWO_STEP_SETUPS_TABLE]: 1,
      [RECOVERY_CODES_TABLE]: 10,
      [ACCOUNT_CHECK_TICKETS_TABLE]: 1,
      [ACCOUNT_PASSWORD_TICKETS_TABLE]: 1,
      [PENDING_TABLE]: 1,
    });
    const sessionsBefore = await sessionCount(installed, tess.accountId);
    // A bystander with two-step on and a second step under way, whose rows the reset must not touch.
    const pat = await gateAccountOn(installed, { email: "pat@acme.test", name: "Pat Person" });
    await turnedOnByRoutes(installed.env, pat.cookies, GATE_PASSWORD);
    expect(await (await signIn(installed.env, pat.email, GATE_PASSWORD)).json()).toEqual({ secondStep: true });
    const patBefore = await twoStepRowCounts(installed, pat.accountId);
    expect(patBefore).toMatchObject({ [TWO_STEP_TABLE]: 1, [RECOVERY_CODES_TABLE]: 10, [PENDING_TABLE]: 1 });
    const [userBefore] = await rows(installed, `SELECT password_hash, password_salt, version, two_step_required FROM ${USERS_TABLE} WHERE id = ?`, tess.accountId);

    const done = await answer(await reset(ann, tess.accountId));
    expect(done.status, JSON.stringify(done)).toBe(200);
    expect(accountDetailReply.safeParse(done.body).success).toBe(true);
    expect(done.body).toMatchObject({ id: tess.accountId, twoStep: false, twoStepRequired: false, version: 1, resetLink: null, projects: [] });

    expect(await twoStepRowCounts(installed, tess.accountId)).toEqual({
      [TWO_STEP_TABLE]: 0,
      [TWO_STEP_SETUPS_TABLE]: 0,
      [RECOVERY_CODES_TABLE]: 0,
      [ACCOUNT_CHECK_TICKETS_TABLE]: 0,
      [ACCOUNT_PASSWORD_TICKETS_TABLE]: 0,
      [PENDING_TABLE]: 0,
    });
    expect((await flags(installed, tess.accountId)).two_step_offer).toBe(1);
    expect(await twoStepRowCounts(installed, pat.accountId)).toEqual(patBefore);
    const [userAfter] = await rows(installed, `SELECT password_hash, password_salt, version, two_step_required FROM ${USERS_TABLE} WHERE id = ?`, tess.accountId);
    expect(userAfter).toEqual(userBefore);
    expect(await sessionCount(installed, tess.accountId)).toBe(sessionsBefore);
    // Tess's open session is still signed in, and not confined (she is not required).
    expect(await sessionOf(tess)).toMatchObject({ signedIn: true, accountId: tess.accountId, twoStepSetupRequired: false });
    expect((await get(installed.env, ROUTES.projects.path, { cookies: tess.cookies })).status).toBe(200);
    // The second step under way fails.
    const step = await answer(await post(installed.env, SECOND_STEP_PATH, { method: "recovery", code: on.recoveryCodes[0]! }, { cookies: pendingJar }));
    expect(step).toEqual({ status: 401, code: "second_step_expired" });
  });

  it("Password alone and Old codes: after the reset the password alone signs in, answering offerTwoStep once; after turning on again, every old recovery code is refused second_step_recovery_code_wrong (criterion 9)", async () => {
    const { ann, tess, installed } = await cast("old-codes");
    const first = await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect((await answer(await reset(ann, tess.accountId))).status).toBe(200);
    // None of the old codes' hashes is stored any more (D-27).
    const oldHashes = await Promise.all(first.recoveryCodes.map((code) => sha256Hex(normaliseRecoveryCode(code)!)));
    const [{ n: kept }] = (await rows(installed, `SELECT COUNT(*) AS n FROM ${RECOVERY_CODES_TABLE} WHERE code_hash IN (${oldHashes.map(() => "?").join(", ")})`, ...oldHashes)) as [{ n: number }];
    expect(Number(kept)).toBe(0);

    const alone = await signIn(installed.env, tess.email, GATE_PASSWORD);
    expect(alone.status).toBe(200);
    expect(await alone.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String), offerTwoStep: true });
    expect((await flags(installed, tess.accountId)).two_step_offer).toBe(0);
    const again = await signIn(installed.env, tess.email, GATE_PASSWORD);
    expect(await again.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String) });

    // Turned on again: a new set, and each old code refused at the second step.
    const second = await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect(second.recoveryCodes.filter((code) => first.recoveryCodes.includes(code))).toEqual([]);
    const pending = await signIn(installed.env, tess.email, GATE_PASSWORD);
    expect(await pending.clone().json()).toEqual({ secondStep: true });
    const pendingJar = jarFrom(pending);
    for (const code of first.recoveryCodes) {
      await clearFailures(installed);
      expect(await answer(await post(installed.env, SECOND_STEP_PATH, { method: "recovery", code }, { cookies: pendingJar })), `old code ${first.recoveryCodes.indexOf(code) + 1}`).toEqual({
        status: 401,
        code: "second_step_recovery_code_wrong",
      });
    }
    // A new code still completes it; an offer flag is cleared but not answered, since two-step verification is on.
    await clearFailures(installed);
    await exec(installed, `UPDATE ${USERS_TABLE} SET two_step_offer = 1 WHERE id = ?`, tess.accountId);
    const completed = await post(installed.env, SECOND_STEP_PATH, { method: "recovery", code: second.recoveryCodes[0]! }, { cookies: pendingJar });
    expect(completed.status).toBe(200);
    expect(await completed.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String) });
    expect((await flags(installed, tess.accountId)).two_step_offer).toBe(0);
  });

  it("Reset, off: an account with no two-step row is refused two_step_off; Reset self: the administrator's own account is refused account_is_yours; an unknown account account_not_found; each writes nothing", async () => {
    const { ann, tess, installed } = await cast("reset-refused");
    const before = await stable(installed);
    expect(await answer(await reset(ann, tess.accountId))).toEqual({ status: 409, code: "two_step_off" });
    expect(await answer(await reset(ann, ann.accountId))).toEqual({ status: 403, code: "account_is_yours" });
    expect(await answer(await reset(ann, crypto.randomUUID()))).toEqual({ status: 404, code: "account_not_found" });
    expect(await stable(installed)).toBe(before);
    // On oneself with two-step on too.
    await turnedOnByRoutes(installed.env, ann.cookies, GATE_PASSWORD);
    const on = await stable(installed);
    expect(await answer(await reset(ann, ann.accountId))).toEqual({ status: 403, code: "account_is_yours" });
    expect(await stable(installed)).toBe(on);
  });

  it("allows a deactivated account's reset", async () => {
    const { ann, tess, installed } = await cast("reset-deactivated");
    await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    const deactivated = await post(installed.env, ROUTES.accountDeactivate.path, { accountId: ann.accountId, userId: tess.accountId, version: 1 }, { cookies: ann.cookies });
    expect(deactivated.status).toBe(200);
    const done = await answer(await reset(ann, tess.accountId));
    expect(done).toMatchObject({ status: 200, body: { id: tess.accountId, active: false, twoStep: false } });
  });

  it("Reset, required: a required account with two-step on is unrestricted, and after the reset its kept sessions are confined from their next request", async () => {
    const { ann, tess, installed } = await cast("reset-required");
    await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect((await answer(await requireFor(ann, tess.accountId, true, 1))).status).toBe(200);
    // Required, already on: nothing restricted.
    expect((await get(installed.env, ROUTES.projects.path, { cookies: tess.cookies })).status).toBe(200);
    expect(await sessionOf(tess)).toMatchObject({ twoStepSetupRequired: false });
    expect(await decided(tess, "account")).toBe("admitted");

    const done = await answer(await reset(ann, tess.accountId));
    expect(done).toMatchObject({ status: 200, body: { twoStep: false, twoStepRequired: true, version: 2 } });
    expect(await answer(await get(installed.env, ROUTES.projects.path, { cookies: tess.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(await sessionOf(tess)).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
  });

  it("Reset impossible (SCRUM-321): a required account is not reset while the key is missing or another one, writing nothing, so its recovery codes still sign it in; with the requirement removed, which needs no key, it is", async () => {
    const { ann, tess, installed } = await cast("reset-key");
    const { recoveryCodes } = await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect((await answer(await requireFor(ann, tess.accountId, true, 1))).status).toBe(200);
    const noKey = { ...installed.env, DEPLOYMENT_KEY: undefined } as unknown as Env;
    const otherKey = { ...installed.env, DEPLOYMENT_KEY: newDeploymentKey() } as unknown as Env;
    const before = await stable(installed);
    for (const env of [noKey, otherKey]) expect(await answer(await reset(ann, tess.accountId, { env }))).toEqual({ status: 503, code: "deployment_key_mismatch" });
    // The earlier refusals come first: an unknown account, one's own, and one with two-step off, required or not.
    expect(await answer(await reset(ann, crypto.randomUUID(), { env: noKey }))).toEqual({ status: 404, code: "account_not_found" });
    expect(await answer(await reset(ann, ann.accountId, { env: noKey }))).toEqual({ status: 403, code: "account_is_yours" });
    expect(await stable(installed)).toBe(before);
    const first = await signIn(noKey, tess.email, GATE_PASSWORD);
    const second = await post(noKey, SECOND_STEP_PATH, { method: "recovery", code: recoveryCodes[0] }, { cookies: jarFrom(first) });
    expect(second.status, "a recovery code still signs in").toBe(200);

    // The way out: no key is needed to remove the requirement, nor then to reset.
    expect(await answer(await requireFor(ann, tess.accountId, false, 2, { env: noKey }))).toMatchObject({ status: 200, body: { twoStepRequired: false } });
    expect(await answer(await reset(ann, tess.accountId, { env: noKey }))).toMatchObject({ status: 200, body: { twoStep: false } });
    const alone = await signIn(noKey, tess.email, GATE_PASSWORD);
    expect(await alone.json(), "signed in with the password alone").toMatchObject({ name: "Tess Standard" });
    expect(await sessionOf({ ...tess, cookies: jarFrom(alone) })).toMatchObject({ signedIn: true, twoStepSetupRequired: false });
    // Off now: that is said before the key.
    expect(await answer(await reset(ann, tess.accountId, { env: noKey }))).toEqual({ status: 409, code: "two_step_off" });
  });

  it("a confirmed set-up clears the offer a reset set, in a session kept open (D-14)", async () => {
    const { ann, tess, installed } = await cast("offer-cleared");
    await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect((await answer(await reset(ann, tess.accountId))).status).toBe(200);
    expect((await flags(installed, tess.accountId)).two_step_offer).toBe(1);
    await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect((await flags(installed, tess.accountId)).two_step_offer).toBe(0);
  });
});

describe("the requirement (D-3, D-15; criterion 10)", { timeout: 600_000 }, () => {
  it("Require, Require stale and Remove: the flag is set at the current version and the version raised; another version or the value already held is user_changed, writing nothing; removing clears it and raises the version", async () => {
    const { ann, tess, installed } = await cast("require");
    const set = await answer(await requireFor(ann, tess.accountId, true, 1));
    expect(set.status, JSON.stringify(set)).toBe(200);
    expect(accountDetailReply.safeParse(set.body).success).toBe(true);
    expect(set.body).toMatchObject({ id: tess.accountId, twoStep: false, twoStepRequired: true, version: 2 });
    expect(await flags(installed, tess.accountId)).toMatchObject({ two_step_required: 1, version: 2 });
    expect(await answer(await get(installed.env, ROUTES.projects.path, { cookies: tess.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });

    const before = await stable(installed);
    expect(await answer(await requireFor(ann, tess.accountId, false, 1))).toEqual({ status: 409, code: "user_changed" });
    expect(await answer(await requireFor(ann, tess.accountId, true, 2))).toEqual({ status: 409, code: "user_changed" });
    expect(await stable(installed)).toBe(before);

    const removed = await answer(await requireFor(ann, tess.accountId, false, 2));
    expect(removed).toMatchObject({ status: 200, body: { twoStepRequired: false, version: 3 } });
    // Removed: the confined session is admitted again from its next request.
    expect((await get(installed.env, ROUTES.projects.path, { cookies: tess.cookies })).status).toBe(200);
    expect(await sessionOf(tess)).toMatchObject({ twoStepSetupRequired: false });
    expect(await answer(await requireFor(ann, tess.accountId, false, 3))).toEqual({ status: 409, code: "user_changed" });
    expect(await answer(await requireFor(ann, crypto.randomUUID(), true, 1))).toEqual({ status: 404, code: "account_not_found" });
  });

  it("a reset link's use flags the set-up offer only when two-step is off and not required (D-4, D-14): a required account is not offered, it is confined instead", async () => {
    const { ann, tess, installed } = await cast("link-offer");
    expect((await answer(await requireFor(ann, tess.accountId, true, 1))).status).toBe(200);
    const issuedReply = await post(installed.env, ROUTES.accountResetLink.path, { accountId: ann.accountId, userId: tess.accountId }, { cookies: ann.cookies });
    expect(issuedReply.status, await issuedReply.clone().text()).toBe(200);
    const { link } = (await issuedReply.json()) as { link: string };
    const password = `pw-${randomCode()}`;
    const used = await post(installed.env, ROUTES.resetLinkUse.path, { secret: link.slice(link.indexOf("#") + 1), password });
    expect(used.status, await used.clone().text()).toBe(200);
    expect((await flags(installed, tess.accountId)).two_step_offer).toBe(0);
    const signedIn = await signIn(installed.env, tess.email, password);
    expect(signedIn.status).toBe(200);
    expect(await signedIn.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String), passwordReset: { by: "Ann Admin", at: expect.any(String) } });
    expect(await sessionOf({ ...tess, cookies: jarFrom(signedIn) })).toMatchObject({ twoStepSetupRequired: true });
  });

  it("Require impossible: without a deployment key a requirement on an account without two-step is deployment_key_missing; with another key than the stored one deployment_key_mismatch; each writes nothing; an account with two-step on, and removing, need no key", async () => {
    const { ann, tess, installed } = await cast("require-key");
    const pat = await gateAccountOn(installed, { email: "pat@acme.test", name: "Pat Person" });
    const noKey = { ...installed.env, DEPLOYMENT_KEY: undefined } as unknown as Env;
    const otherKey = { ...installed.env, DEPLOYMENT_KEY: newDeploymentKey() } as unknown as Env;
    // Nothing encrypted yet and no key: set-up is impossible.
    let before = await stable(installed);
    expect(await answer(await requireFor(ann, tess.accountId, true, 1, { env: noKey }))).toEqual({ status: 503, code: "deployment_key_missing" });
    // On oneself with two-step off, the key's refusal comes before two_step_self_required.
    expect(await answer(await requireFor(ann, ann.accountId, true, 1, { env: noKey }))).toEqual({ status: 503, code: "deployment_key_missing" });
    expect(await stable(installed)).toBe(before);
    // Once Tess turns on with the Worker's key, a fingerprint is stored: no key, or another one, is a mismatch for Pat.
    await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    before = await stable(installed);
    expect(await answer(await requireFor(ann, pat.accountId, true, 1, { env: noKey }))).toEqual({ status: 503, code: "deployment_key_mismatch" });
    expect(await answer(await requireFor(ann, pat.accountId, true, 1, { env: otherKey }))).toEqual({ status: 503, code: "deployment_key_mismatch" });
    expect(await stable(installed)).toBe(before);
    // Tess has two-step on: no set-up is needed, so the key is not asked.
    expect(await answer(await requireFor(ann, tess.accountId, true, 1, { env: noKey }))).toMatchObject({ status: 200, body: { twoStepRequired: true } });
    // Pat, required with the key, then the requirement removed without one.
    expect((await answer(await requireFor(ann, pat.accountId, true, 1))).status).toBe(200);
    // user_changed comes before the key's refusal: another version, or the value already held, without a key.
    expect(await answer(await requireFor(ann, pat.accountId, true, 1, { env: noKey }))).toEqual({ status: 409, code: "user_changed" });
    expect(await answer(await requireFor(ann, pat.accountId, true, 2, { env: otherKey }))).toEqual({ status: 409, code: "user_changed" });
    expect(await answer(await requireFor(ann, pat.accountId, false, 2, { env: noKey }))).toMatchObject({ status: 200, body: { twoStepRequired: false, version: 3 } });
  });

  it("Remove, no key line: removing a requirement once a fingerprint is stored logs no deployment_key line and leaves the once-only line for a real fault (whole-story review, finding 4)", async () => {
    const { ann, tess, installed } = await cast("remove-no-log");
    const pat = await gateAccountOn(installed, { email: "pat@acme.test", name: "Pat Person" });
    // Tess turns on with the Worker's key, so a fingerprint is stored; Pat is required with the key.
    await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect((await answer(await requireFor(ann, pat.accountId, true, 1))).status).toBe(200);
    const { value: removed, lines } = await logged(async () => answer(await requireFor(ann, pat.accountId, false, 2)));
    expect(removed).toMatchObject({ status: 200, body: { twoStepRequired: false, version: 3 } });
    expect(keyEvents(lines), "removing the requirement logs no key line").toEqual([]);
    // The once-only line is still there for a real fault.
    const fault = await logged(() => runInDurableObject(installed.stub, (instance: Installation) => instance.keyGuard.keyStatus(undefined)));
    expect(fault.value).toBe("missing");
    expect(keyEvents(fault.lines)).toEqual([{ event: "deployment_key_missing", object: "installation" }]);
  });

  it("Offer, required: after a two-step reset of a required account, the sign-in answers no offerTwoStep and clears the flag (whole-story review, finding 16; D-14)", async () => {
    const { ann, tess, installed } = await cast("offer-required");
    await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect((await answer(await requireFor(ann, tess.accountId, true, 1))).status).toBe(200);
    expect((await answer(await reset(ann, tess.accountId))).status).toBe(200);
    const signedIn = await signIn(installed.env, tess.email, GATE_PASSWORD);
    expect(signedIn.status).toBe(200);
    expect(await signedIn.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String) });
    expect((await flags(installed, tess.accountId)).two_step_offer).toBe(0);
    expect(await sessionOf({ ...tess, cookies: jarFrom(signedIn) })).toMatchObject({ twoStepSetupRequired: true });
  });

  it("Require self: on one's own account with two-step off two_step_self_required, writing nothing; with it on, allowed and nothing confined; a deactivated account is allowed", async () => {
    const { ann, tess, installed } = await cast("require-self");
    const before = await stable(installed);
    expect(await answer(await requireFor(ann, ann.accountId, true, 1))).toEqual({ status: 409, code: "two_step_self_required" });
    expect(await stable(installed)).toBe(before);
    await turnedOnByRoutes(installed.env, ann.cookies, GATE_PASSWORD);
    expect(await answer(await requireFor(ann, ann.accountId, true, 1))).toMatchObject({ status: 200, body: { id: ann.accountId, twoStep: true, twoStepRequired: true, version: 2 } });
    expect((await get(installed.env, ROUTES.accounts.path, { cookies: ann.cookies })).status).toBe(200);
    // Removing it from oneself is allowed.
    expect(await answer(await requireFor(ann, ann.accountId, false, 2))).toMatchObject({ status: 200, body: { twoStepRequired: false } });
    // A deactivated account.
    expect((await post(installed.env, ROUTES.accountDeactivate.path, { accountId: ann.accountId, userId: tess.accountId, version: 1 }, { cookies: ann.cookies })).status).toBe(200);
    expect(await answer(await requireFor(ann, tess.accountId, true, 2))).toMatchObject({ status: 200, body: { active: false, twoStepRequired: true, version: 3 } });
  });

  it("Read fields (criterion 12's data): required and off, the Users read and the detail answer twoStepRequired true and twoStep false; others false", async () => {
    const { ann, tess, installed } = await cast("read-fields");
    expect((await answer(await requireFor(ann, tess.accountId, true, 1))).status).toBe(200);
    const read = await answer(await get(installed.env, ROUTES.accounts.path, { cookies: ann.cookies }));
    expect(read.status).toBe(200);
    const accounts = (read.body as { accounts: { id: string; twoStep: boolean; twoStepRequired: boolean }[] }).accounts;
    expect(accounts.find((account) => account.id === tess.accountId)).toMatchObject({ twoStep: false, twoStepRequired: true });
    expect(accounts.find((account) => account.id === ann.accountId)).toMatchObject({ twoStep: false, twoStepRequired: false });
    const detail = await answer(await get(installed.env, `${ROUTES.accountDetail.path}?userId=${encodeURIComponent(tess.accountId)}`, { cookies: ann.cookies }));
    expect(detail).toMatchObject({ status: 200, body: { twoStep: false, twoStepRequired: true } });
    // My account's state read, allowed to the confined session (D-18).
    const state = await answer(await get(installed.env, ROUTES.twoStepState.path, { cookies: tess.cookies }));
    expect(state).toMatchObject({ status: 200, body: { enabled: false, required: true } });
    expect(twoStepStateReply.safeParse(state.body).success).toBe(true);
    const own = await answer(await get(installed.env, ROUTES.twoStepState.path, { cookies: ann.cookies }));
    expect(own).toMatchObject({ status: 200, body: { required: false } });
  });
});

describe("set-up-only sessions (D-16; criterion 11)", { timeout: 600_000 }, () => {
  it("Set-up only: every gated route in shared/routes.ts is refused two_step_setup_required but set-up's and the use ping; the session read says so; sign-out works", async () => {
    const { ann, tess, installed } = await cast("setup-only");
    // Tess's session is open before the requirement (Already signed in).
    expect((await get(installed.env, ROUTES.projects.path, { cookies: tess.cookies })).status).toBe(200);
    expect((await answer(await requireFor(ann, tess.accountId, true, 1))).status).toBe(200);

    const admitted: string[] = [];
    for (const route of ROUTE_LIST.filter((candidate) => isGatedClass(candidate.class))) {
      const outcome = await decided(tess, route.id);
      if (outcome === "admitted") admitted.push(route.id);
      else expect(outcome, route.id).toBe("two_step_setup_required");
    }
    expect(admitted.sort()).toEqual(["sessionUse", "twoStepConfirm", "twoStepStart", "twoStepState"]);
    // The administrator, not required, is admitted as before.
    expect(await decided(ann, "accounts")).toBe("admitted");

    // Through the routes: a read, and the account actions with their password check sent, each
    // refused before any check is counted or any ticket made.
    const failuresBefore = await failureState(installed);
    expect(await answer(await get(installed.env, ROUTES.projects.path, { cookies: tess.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(await answer(await get(installed.env, ROUTES.account.path, { cookies: tess.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(await answer(await post(installed.env, TWO_STEP_TURN_OFF_PATH, { accountId: tess.accountId, password: GATE_PASSWORD }, { cookies: tess.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(await answer(await post(installed.env, TWO_STEP_RECOVERY_CODES_PATH, { accountId: tess.accountId, password: GATE_PASSWORD, code: String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0") }, { cookies: tess.cookies }))).toEqual({
      status: 403,
      code: "two_step_setup_required",
    });
    expect(await answer(await post(installed.env, ROUTES.signOutOthers.path, { accountId: tess.accountId }, { cookies: tess.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(
      await answer(await post(installed.env, ROUTES.accountPassword.path, { accountId: tess.accountId, currentPassword: GATE_PASSWORD, newPassword: `pw-${randomCode()}` }, { cookies: tess.cookies })),
    ).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(await twoStepRowCounts(installed, tess.accountId)).toMatchObject({ [ACCOUNT_CHECK_TICKETS_TABLE]: 0, [ACCOUNT_PASSWORD_TICKETS_TABLE]: 0 });
    expect(await failureState(installed)).toBe(failuresBefore);

    // Admitted: the state read, the use ping and the session read.
    expect(await answer(await get(installed.env, ROUTES.twoStepState.path, { cookies: tess.cookies }))).toMatchObject({ status: 200, body: { enabled: false, required: true } });
    expect(await answer(await post(installed.env, ROUTES.sessionUse.path, {}, { cookies: tess.cookies }))).toEqual({ status: 200, body: { signedIn: true } });
    expect(await sessionOf(tess)).toMatchObject({ signedIn: true, accountId: tess.accountId, twoStepSetupRequired: true });

    // A new sign-in completes with the password alone and its session is confined too.
    const fresh = await signIn(installed.env, tess.email, GATE_PASSWORD);
    expect(fresh.status).toBe(200);
    expect(await fresh.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String) });
    const freshJar = jarFrom(fresh);
    expect(await answer(await get(installed.env, ROUTES.projects.path, { cookies: freshJar }))).toEqual({ status: 403, code: "two_step_setup_required" });
    // Sign-out works.
    expect((await signOut(installed.env, { cookies: freshJar })).status).toBe(200);
    expect(await (await readSession(installed.env, { cookies: freshJar })).json()).toMatchObject({ signedIn: false });

    // Set up: the start (with its turn-on check) and the confirm are admitted; then nothing is restricted.
    // The session goes on under its new cookie (story 1.16, D-19).
    const { cookies } = await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect((await get(installed.env, ROUTES.projects.path, { cookies })).status).toBe(200);
    expect((await get(installed.env, ROUTES.account.path, { cookies })).status).toBe(200);
    expect(await sessionOf({ ...tess, cookies })).toMatchObject({ signedIn: true, twoStepSetupRequired: false });
  });

  it("a confined administrator is refused two_step_setup_required before administrator-only and page-binding checks, and cannot remove its own requirement", async () => {
    const { ann, installed } = await cast("confined-admin");
    const ada = await gateAccountOn(installed, { email: "ada@acme.test", name: "Ada Admin", role: "administrator" });
    expect(await decided(ada, "accounts")).toBe("admitted");
    expect((await answer(await requireFor(ann, ada.accountId, true, 1))).status).toBe(200);
    for (const route of ["accounts", "accountDetail", "accountTwoStepRequire", "accountTwoStepReset", "accountResetLink"]) expect(await decided(ada, route), route).toBe("two_step_setup_required");
    // Its own requirement, and with another page's account: the set-up refusal comes first.
    expect(await answer(await requireFor(ada, ada.accountId, false, 2))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(await answer(await requireFor(ada, ada.accountId, false, 2, { accountId: ann.accountId }))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(await flags(installed, ada.accountId)).toMatchObject({ two_step_required: 1, version: 2 });
  });

  it("an account not required answers twoStepSetupRequired false and is never refused (required with two-step on: \"Reset, required\")", async () => {
    const { ann, tess, installed } = await cast("not-confined");
    expect(await sessionOf(tess)).toMatchObject({ twoStepSetupRequired: false });
    expect(await sessionOf(ann)).toMatchObject({ twoStepSetupRequired: false });
    for (const route of ["projects", "account", "signOutOthers", "accountPassword"]) expect(await decided(tess, route), route).toBe("admitted");
  });
});

describe("turning off while required (D-18; criterion 19)", { timeout: 600_000 }, () => {
  it("Turn off required: the turn-off route is refused two_step_required with the right or a wrong password, counting nothing and writing nothing; once removed, turning off works", async () => {
    const { ann, tess, installed } = await cast("turn-off-required");
    await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect((await answer(await requireFor(ann, tess.accountId, true, 1))).status).toBe(200);
    const before = await stable(installed);
    for (const password of [GATE_PASSWORD, `pw-${randomCode()}`]) {
      expect(await answer(await post(installed.env, TWO_STEP_TURN_OFF_PATH, { accountId: tess.accountId, password }, { cookies: tess.cookies }))).toEqual({ status: 409, code: "two_step_required" });
    }
    // The router's counted use of the session moves its last use; nothing else changes.
    expect(await stable(installed)).toBe(before);
    expect(await twoStepRowCounts(installed, tess.accountId)).toMatchObject({ [TWO_STEP_TABLE]: 1, [RECOVERY_CODES_TABLE]: 10, [ACCOUNT_CHECK_TICKETS_TABLE]: 0 });

    // Remove: turning off is allowed again.
    expect((await answer(await requireFor(ann, tess.accountId, false, 2))).status).toBe(200);
    expect(await answer(await post(installed.env, TWO_STEP_TURN_OFF_PATH, { accountId: tess.accountId, password: GATE_PASSWORD }, { cookies: tess.cookies }))).toEqual({ status: 200, body: { enabled: false } });
  });

  it("turnOffTwoStep with a ticket made before the requirement is refused two_step_required before the ticket is consumed, the counts unchanged", async () => {
    const { ann, tess, installed } = await cast("turn-off-ticket");
    await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    const gate = gateInputFor("twoStepTurnOff", tess.cookies, { account: tess.accountId });
    const ticket = await runInDurableObject(installed.stub, async (instance) =>
      (await instance.twoStep.accountCheck({ gate, address: "unknown", purpose: "turn_off" }, ["twoStepTurnOff"], Date.now())).ticket,
    );
    expect((await answer(await requireFor(ann, tess.accountId, true, 1))).status).toBe(200);
    const failuresBefore = await failureState(installed);
    const outcome = await runInDurableObject(installed.stub, async (instance) => {
      try {
        await instance.twoStep.turnOffTwoStep({ gate, ticket, outcome: "success" }, ["twoStepTurnOff"], Date.now());
        return "turned off";
      } catch (error) {
        return (error as { code?: string }).code ?? "thrown";
      }
    });
    expect(outcome).toBe("two_step_required");
    expect(await rows(installed, `SELECT ticket FROM ${ACCOUNT_CHECK_TICKETS_TABLE} WHERE ticket = ?`, await hashTicket(ticket))).toHaveLength(1);
    expect(await twoStepRowCounts(installed, tess.accountId)).toMatchObject({ [TWO_STEP_TABLE]: 1, [RECOVERY_CODES_TABLE]: 10 });
    expect(await failureState(installed)).toBe(failuresBefore);
  });
});

describe("the refusals of both routes (standing rule 13; D-3)", { timeout: 600_000 }, () => {
  it("Refusals: a standard user administrator_only, signed out not_signed_in, another page's account account_changed, no header or another origin origin_refused, malformed invalid_input; each writes nothing", async () => {
    const { ann, tess, installed } = await cast("refusals");
    await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    const before = await stable(installed);
    const sends: [string, (options: RequestOptions) => Promise<Response>, (who: GateBrowser, options: RequestOptions) => Promise<Response>][] = [
      ["reset", (options) => reset(ann, tess.accountId, options), (who, options) => reset(who, ann.accountId, options)],
      ["require", (options) => requireFor(ann, tess.accountId, true, 1, options), (who, options) => requireFor(who, ann.accountId, true, 1, options)],
    ];
    for (const [what, byAnn, byOther] of sends) {
      expect(await answer(await byOther(tess, {})), what).toEqual({ status: 403, code: "administrator_only" });
      expect(await answer(await byAnn({ cookies: {} })), what).toEqual({ status: 401, code: "not_signed_in" });
      expect(await answer(await byAnn({ accountId: tess.accountId })), what).toEqual({ status: 409, code: "account_changed" });
      expect(await answer(await byAnn({ header: null })), what).toEqual({ status: 403, code: "origin_refused" });
      expect(await answer(await byAnn({ origin: "https://evil.example.test" })), what).toEqual({ status: 403, code: "origin_refused" });
    }
    expect(await answer(await post(installed.env, RESET_PATH, { accountId: ann.accountId }, { cookies: ann.cookies }))).toMatchObject({ status: 400, code: "invalid_input" });
    expect(await answer(await post(installed.env, REQUIRE_PATH, { accountId: ann.accountId, userId: tess.accountId, required: "yes", version: 1 }, { cookies: ann.cookies }))).toMatchObject({
      status: 400,
      code: "invalid_input",
      field: "required",
    });
    expect(await answer(await post(installed.env, REQUIRE_PATH, { accountId: ann.accountId, userId: tess.accountId, required: true }, { cookies: ann.cookies }))).toMatchObject({
      status: 400,
      code: "invalid_input",
      field: "version",
    });
    expect(await stable(installed)).toBe(before);
  });
});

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

async function quietly<T>(work: () => Promise<T>): Promise<T> {
  const log = console.error;
  console.error = () => {};
  try {
    return await work();
  } finally {
    console.error = log;
  }
}

describe("a bare reset (Constraints: never retried)", { timeout: 600_000 }, () => {
  it("on resetAccountTwoStep is not retried: one call, the reply says it may have been saved, and the reset was made once", async () => {
    const ann = await gateAdministrator("two-step-admin-bare-reset", resetOnce("resetAccountTwoStep"), { name: "Ann Admin", email: "ann@acme.test" });
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    await turnedOnByRoutes(ann.installed.env, tess.cookies, GATE_PASSWORD);
    const response = await quietly(() => reset(ann, tess.accountId));
    expect(response.status).toBe(500);
    expect((await refusalOf(response, [])).code).toBe("may_have_been_saved");
    expect(ann.installed.calls.get("resetAccountTwoStep")).toBe(1);
    expect((await twoStepRowCounts(ann.installed, tess.accountId))[TWO_STEP_TABLE]).toBe(0);
  });

  it("on requireAccountTwoStep is not retried: one call, the reply says it may have been saved, and the version was raised once", async () => {
    const ann = await gateAdministrator("two-step-admin-bare-require", resetOnce("requireAccountTwoStep"), { name: "Ann Admin", email: "ann@acme.test" });
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const response = await quietly(() => requireFor(ann, tess.accountId, true, 1));
    expect(response.status).toBe(500);
    expect((await refusalOf(response, [])).code).toBe("may_have_been_saved");
    expect(ann.installed.calls.get("requireAccountTwoStep")).toBe(1);
    expect(await versionOf(ann.installed, tess.accountId)).toBe(2);
  });
});
