import { runInDurableObject } from "cloudflare:test";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_RECOVERY_CODE_LENGTH } from "../shared/adminRecovery";
import { REFUSALS, type RefusalCode } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { normalisePassword, normaliseSetupCode } from "../shared/setup";
import { hashPassword, type PasswordHash } from "../server/auth/password";
import { sha256Hex } from "../server/auth/session";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import { AGENT_ACCESS_TABLE } from "../server/installation/agentAccessStore";
import type { Installation } from "../server/installation/Installation";
import { PASSWORD_RESETS_TABLE, prepareResetLink } from "../server/installation/resetLinkStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import { ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import { ACCOUNT_CHECK_TICKETS_TABLE, ACCOUNT_PASSWORD_TICKETS_TABLE, TWO_STEP_TABLE } from "../server/installation/twoStepStore";
import {
  GATE_PASSWORD,
  ORIGIN,
  TWO_STEP_RECOVERY_CODES_PATH,
  TWO_STEP_TURN_OFF_PATH,
  gateAccountOn,
  gateAdministrator,
  get,
  installationFor,
  jarFrom,
  post,
  readSession,
  refusalOf,
  seedAccount,
  signedIn,
  signIn,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
} from "./signin-helpers";

// Common passwords are refused (story 12.2, second part): changing a password in My account, using a
// reset link (an administrator's or an emailed one) and using an administrator recovery code. A refusal
// ends no session, counts no attempt and leaves the link or code usable; a password already in use keeps
// working. Every password, code and secret here is made up for the test or is an entry of the public list.

// The real hash, counted: a refused password must never reach it.
vi.mock("../server/auth/password", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../server/auth/password")>();
  return { ...actual, hashPassword: vi.fn(actual.hashPassword) };
});

const LINE = "This password is too easy to guess. Choose another.";
const fullWidth = (text: string) => Array.from(text, (character) => String.fromCharCode(character.charCodeAt(0) + 0xfee0)).join("");
const COMMON = "passwordpassword";
/** An entry of the list in several spellings, one repeated character, and runs of digits and letters. */
const REFUSED = [COMMON, "PASSWORDPASSWORD", fullWidth(COMMON), "aaaaaaaaaaaa", "123456789012", "lkjihgfedcba"];
/** More refusals in a row than wrong passwords, or recovery codes, are allowed before a wait. */
const MANY = [...REFUSED, ...REFUSED];
const SYMBOLS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const newPassword = () => `pw-${[...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;

beforeEach(() => vi.mocked(hashPassword).mockClear());

/** The refusal of a password too easy to guess: its code, the fixed line and the field, and nothing else. */
async function expectTooEasy(response: Response, field: "password" | "newPassword", label: string = field): Promise<void> {
  expect(response.status, label).toBe(400);
  expect(response.headers.getSetCookie(), label).toEqual([]);
  expect(await response.json(), label).toEqual({ error: { code: "password_too_common", message: LINE, field } });
}

async function expectRefusal(response: Response, code: RefusalCode, label: string): Promise<void> {
  expect(response.status, label).toBe(REFUSALS[code].status);
  expect((await refusalOf(response, [])).code, label).toBe(code);
}

function rows(installed: Installed, query: string, ...bindings: (string | number)[]): Promise<Record<string, SqlStorageValue>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

/** Every row of every table, as text. */
function everything(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const names = state.storage.sql
      .exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name")
      .toArray();
    return JSON.stringify(names.map(({ name }) => [name, state.storage.sql.exec(`SELECT * FROM "${name}" ORDER BY 1`).toArray()]));
  });
}

/** What a refusal must leave as it was: the accounts, two-step, sessions, tokens, links and every ticket and count. */
async function state(installed: Installed): Promise<string> {
  const tables = [USERS_TABLE, TWO_STEP_TABLE, ACCESS_TOKENS_TABLE, PASSWORD_RESETS_TABLE, "setup_failures", ACCOUNT_CHECK_TICKETS_TABLE, ACCOUNT_PASSWORD_TICKETS_TABLE];
  const read = await Promise.all(tables.map((table) => rows(installed, `SELECT * FROM ${table} ORDER BY 1`)));
  const sessions = await rows(installed, `SELECT token_hash, user_id FROM ${SESSIONS_TABLE} ORDER BY token_hash`);
  const signIns = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.counts());
  return JSON.stringify([read, sessions, signIns]);
}

async function allowAgents(installed: Installed): Promise<void> {
  await rows(installed, `INSERT INTO ${AGENT_ACCESS_TABLE} (id, version, enabled, max_days) VALUES (1, 2, 1, 365)`);
}

/** Makes an access token for the account through its route. */
async function token(who: GateBrowser, currentPassword = GATE_PASSWORD): Promise<string> {
  const response = await post(
    who.installed.env,
    ROUTES.accessTokenCreate.path,
    { accountId: who.accountId, name: "A made-up agent", kind: "read", projects: "all", expiresInDays: 30, currentPassword },
    { cookies: who.cookies },
  );
  expect(response.status, await response.clone().text()).toBe(200);
  return ((await response.json()) as { token: string }).token;
}

async function tokenWorks(installed: Installed, made: string): Promise<boolean> {
  const response = await handleRequest(new Request(ORIGIN + ROUTES.projects.path, { headers: { authorization: `Bearer ${made}` } }), installed.env);
  return response.status === 200;
}

const signedInStill = async (installed: Installed, cookies: Record<string, string>) =>
  (await get(installed.env, ROUTES.account.path, { cookies })).status === 200;

const signsIn = async (installed: Installed, email: string, password: string) => (await signIn(installed.env, email, password)).status === 200;

const change = (who: GateBrowser, newPasswordValue: string, currentPassword = GATE_PASSWORD) =>
  post(who.installed.env, ROUTES.accountPassword.path, { accountId: who.accountId, currentPassword, newPassword: newPasswordValue }, { cookies: who.cookies });

/** An administrator and a standard account, signed in, on an installation of the test's own. */
async function cast(name: string) {
  const admin = await gateAdministrator(`common-change:${name}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
  const person = await gateAccountOn(admin.installed, { email: "tess@acme.test", name: "Tess Standard" });
  return { admin, person, installed: admin.installed };
}

async function issuedLink(admin: GateBrowser, userId: string): Promise<string> {
  const response = await post(admin.installed.env, ROUTES.accountResetLink.path, { accountId: admin.accountId, userId }, { cookies: admin.cookies });
  expect(response.status, await response.clone().text()).toBe(200);
  const { link } = (await response.json()) as { link: string };
  return link.slice(link.indexOf("#") + 1);
}

async function emailedLink(installed: Installed, userId: string): Promise<string> {
  const link = await prepareResetLink();
  await runInDurableObject(installed.stub, (instance: Installation) => instance.resetLinks.issueByEmail(userId, Date.now(), link));
  return link.secret;
}

const useLink = (installed: Installed, secret: string, password: string) => post(installed.env, ROUTES.resetLinkUse.path, { secret, password });

/** A recovery code for `email`, made up here, with its use through the environment whose secret holds it. */
async function recoveryFor(installed: Installed, email: string, expiresAt = Date.now() + 55 * 60_000) {
  const code = [...crypto.getRandomValues(new Uint8Array(ADMIN_RECOVERY_CODE_LENGTH))].map((byte) => SYMBOLS[byte & 31]).join("");
  const text = JSON.stringify({ v: 1, email, codeHash: await sha256Hex(normaliseSetupCode(code)), expiresAt });
  const env = { ...installed.env, ADMIN_RECOVERY: text } as Env;
  return {
    read: () => post(env, ROUTES.adminRecoveryRead.path, { code }),
    use: (password: string, typed = code) => post(env, ROUTES.adminRecoveryUse.path, { code: typed, password }),
  };
}

describe("changing a password in My account", { timeout: 120_000 }, () => {
  it("refuses a common password more often than a password may be wrong: nothing counted or hashed, no session ended, the old one signs in; then changes (E02-REQ-01, 10)", async () => {
    const { person, installed } = await cast("account");
    const second = await signedIn(installed.env, person.email, GATE_PASSWORD);
    await allowAgents(installed);
    const made = await token(person);
    const checks = installed.calls.get("accountCheck");
    vi.mocked(hashPassword).mockClear();
    const before = await state(installed);
    for (const password of MANY) await expectTooEasy(await change(person, password), "newPassword", password);
    // With a wrong current password the new one is told of, and no attempt is counted.
    for (let attempt = 0; attempt < 7; attempt += 1) await expectTooEasy(await change(person, COMMON, "not the current password"), "newPassword", `wrong current ${attempt}`);
    expect(installed.calls.get("accountCheck")).toBe(checks);
    expect(installed.calls.get("changePassword")).toBeUndefined();
    expect(hashPassword).not.toHaveBeenCalled();
    expect(await state(installed)).toBe(before);
    expect(await signedInStill(installed, person.cookies)).toBe(true);
    expect(await signedInStill(installed, second)).toBe(true);
    expect(await tokenWorks(installed, made)).toBe(true);
    expect(await signsIn(installed, person.email, GATE_PASSWORD)).toBe(true);
    const password = newPassword();
    const changed = await change(person, password);
    expect(changed.status, await changed.clone().text()).toBe(200);
    expect(await signsIn(installed, person.email, password)).toBe(true);
  });

  it("keeps the earlier refusals: 11 characters or the email are refused as before (E02-REQ-07)", async () => {
    const { person } = await cast("account-rules");
    for (const password of ["aaaaaaaaaaa", person.email.toUpperCase()]) {
      expect(await refusalOf(await change(person, password), []), password).toMatchObject({ code: "invalid_input", field: "newPassword" });
    }
  });

  it("tells an ended session and another account's page instead (E02-REQ-13)", async () => {
    const { admin, person, installed } = await cast("account-gone");
    await expectRefusal(
      await post(installed.env, ROUTES.accountPassword.path, { accountId: admin.accountId, currentPassword: GATE_PASSWORD, newPassword: COMMON }, { cookies: person.cookies }),
      "account_changed",
      "another account",
    );
    await rows(installed, `DELETE FROM ${SESSIONS_TABLE} WHERE user_id = ?`, person.accountId);
    await expectRefusal(await change(person, COMMON), "not_signed_in", "ended session");
  });
});

describe("using a reset link", { timeout: 120_000 }, () => {
  it.each(["issued", "emailed"] as const)("refuses a common password with an %s link, which stays usable, everything as it was; another password then changes it (E02-REQ-01, 11)", async (source) => {
    const { admin, person, installed } = await cast(`reset-${source}`);
    await allowAgents(installed);
    const made = await token(person);
    const secret = source === "issued" ? await issuedLink(admin, person.accountId) : await emailedLink(installed, person.accountId);
    vi.mocked(hashPassword).mockClear();
    const before = await state(installed);
    for (const password of MANY) await expectTooEasy(await useLink(installed, secret, password), "password", password);
    expect(installed.calls.get("useResetLink")).toBeUndefined();
    expect(hashPassword).not.toHaveBeenCalled();
    expect(await state(installed)).toBe(before);
    expect(await signedInStill(installed, person.cookies)).toBe(true);
    expect(await tokenWorks(installed, made)).toBe(true);
    expect(await signsIn(installed, person.email, GATE_PASSWORD)).toBe(true);
    const password = newPassword();
    const used = await useLink(installed, secret, password);
    expect(used.status, await used.clone().text()).toBe(200);
    expect(await signsIn(installed, person.email, password)).toBe(true);
    expect(await signedInStill(installed, person.cookies)).toBe(false);
    expect(await tokenWorks(installed, made)).toBe(false);
  });

  it("tells a link that no longer works instead: used, expired, cancelled or unknown (E02-REQ-13)", async () => {
    const { admin, person, installed } = await cast("reset-gone");
    const used = await issuedLink(admin, person.accountId);
    expect((await useLink(installed, used, newPassword())).status).toBe(200);
    vi.mocked(hashPassword).mockClear();
    await expectRefusal(await useLink(installed, used, COMMON), "reset_link_unusable", "used");
    for (const [column, code] of [["expires_at", "reset_link_unusable"], ["cancelled_at", "reset_link_cancelled"]] as const) {
      const secret = await issuedLink(admin, person.accountId);
      await rows(installed, `UPDATE ${PASSWORD_RESETS_TABLE} SET ${column} = ? WHERE secret_hash = ?`, Date.now() - 1000, await sha256Hex(secret));
      await expectRefusal(await useLink(installed, secret, COMMON), code, column);
    }
    await expectRefusal(await useLink(installed, "A".repeat(43), COMMON), "reset_link_unusable", "unknown");
    expect(hashPassword).not.toHaveBeenCalled();
  });
});

describe("using an administrator recovery code", { timeout: 120_000 }, () => {
  it("refuses a common password with a live, correct code more often than codes may be tried: nothing counted or hashed, everything as it was; another password then recovers (E02-REQ-01, 12)", async () => {
    const { admin, installed } = await cast("recovery");
    await allowAgents(installed);
    const made = await token(admin);
    const { cookies } = await turnedOnByRoutes(installed.env, admin.cookies, GATE_PASSWORD);
    const recovery = await recoveryFor(installed, admin.email);
    vi.mocked(hashPassword).mockClear();
    const before = await state(installed);
    for (const password of MANY) await expectTooEasy(await recovery.use(password), "password", password);
    expect(installed.calls.get("adminRecoveryUse")).toBeUndefined();
    expect(hashPassword).not.toHaveBeenCalled();
    expect(await state(installed)).toBe(before);
    expect(await signedInStill(installed, cookies)).toBe(true);
    expect(await tokenWorks(installed, made)).toBe(true);
    const password = newPassword();
    const used = await recovery.use(password);
    expect(used.status, await used.clone().text()).toBe(200);
    expect(await signedInStill(installed, cookies)).toBe(false);
    expect(await tokenWorks(installed, made)).toBe(false);
    // Two-step verification is off now, so the password alone signs in.
    expect(await signsIn(installed, admin.email, password)).toBe(true);
  });

  it("keeps the present refusal for 11 or 129 times one character and for the email, uncounted (E02-REQ-12)", async () => {
    const { admin, installed } = await cast("recovery-rules");
    const recovery = await recoveryFor(installed, admin.email);
    const before = await state(installed);
    for (const password of ["a".repeat(11), "a".repeat(129), admin.email, admin.email.toUpperCase()]) {
      const response = await recovery.use(password);
      expect(response.status, password).toBe(400);
      expect(await refusalOf(response, []), password).toMatchObject({ code: "invalid_input", field: "password" });
    }
    expect(await state(installed)).toBe(before);
  });

  it("answers a wrong code with a common password as with any password, and counts it (E02-REQ-12)", async () => {
    const { admin, installed } = await cast("recovery-wrong");
    const recovery = await recoveryFor(installed, admin.email);
    const wrong = "2".repeat(ADMIN_RECOVERY_CODE_LENGTH);
    const counted = async () => Number((await rows(installed, "SELECT COUNT(*) AS n FROM setup_failures"))[0]!.n);
    const bodies: unknown[] = [];
    for (const password of [COMMON, newPassword()]) {
      const before = await counted();
      const response = await recovery.use(password, wrong);
      expect(response.status).toBe(REFUSALS.admin_recovery_code_wrong.status);
      bodies.push(await response.json());
      expect(await counted()).toBe(before + 1);
    }
    expect(bodies[0]).toEqual(bodies[1]);
    expect(bodies[0]).toMatchObject({ error: { code: "admin_recovery_code_wrong" } });
  });

  it("tells a used or expired code instead, and a live code whose account is no longer an active administrator of the password first (E02-REQ-13)", async () => {
    const { admin, person, installed } = await cast("recovery-gone");
    // Expired before it was ever presented, and expired after it was seen: each has its own refusal.
    await expectRefusal(await (await recoveryFor(installed, admin.email, Date.now() - 1000)).use(COMMON), "admin_recovery_clock", "expired, never seen");
    const expiresAt = Date.now() + 8_000;
    const short = await recoveryFor(installed, admin.email, expiresAt);
    expect((await short.read()).status, "seen while it is live").toBe(200);
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, expiresAt - Date.now() + 100)));
    await expectRefusal(await short.use(COMMON), "admin_recovery_not_issued", "expired");

    const recovery = await recoveryFor(installed, admin.email);
    expect((await recovery.use(newPassword())).status).toBe(200);
    await expectRefusal(await recovery.use(COMMON), "admin_recovery_not_issued", "used");

    const stranded = await recoveryFor(installed, person.email, Date.now() + 56 * 60_000);
    vi.mocked(hashPassword).mockClear();
    await expectTooEasy(await stranded.use(COMMON), "password");
    await expectRefusal(await stranded.use(newPassword()), "admin_recovery_account_unusable", "at the next use");
    expect(hashPassword).not.toHaveBeenCalled();
  });
});

describe("a password already in use (E02-REQ-18)", { timeout: 120_000 }, () => {
  let commonHash: PasswordHash;
  beforeAll(async () => {
    commonHash = await hashPassword(normalisePassword(COMMON));
  });

  it("signs in, turns two-step verification on and off, makes fresh recovery codes and an access token, and changes to another password", async () => {
    const installed = installationFor("common-change:in-use");
    const email = "dana@acme.test";
    const accountId = await seedAccount(installed.stub, { email, hash: commonHash });
    const first = await signIn(installed.env, email, COMMON);
    expect(first.status).toBe(200);
    const who: GateBrowser = { installed, accountId, name: "Dana Admin", email, cookies: jarFrom(first) };
    await allowAgents(installed);
    await token(who, COMMON);

    const on = await turnedOnByRoutes(installed.env, who.cookies, COMMON);
    who.cookies = on.cookies;
    const fresh = await post(installed.env, TWO_STEP_RECOVERY_CODES_PATH, { accountId, password: COMMON, code: await on.codes.next() }, { cookies: who.cookies });
    expect(fresh.status, await fresh.clone().text()).toBe(200);
    const off = await post(installed.env, TWO_STEP_TURN_OFF_PATH, { accountId, password: COMMON }, { cookies: who.cookies });
    expect(off.status, await off.clone().text()).toBe(200);
    who.cookies = jarFrom(off, who.cookies);
    expect((await readSession(installed.env, { cookies: who.cookies })).status).toBe(200);

    const password = newPassword();
    const changed = await change(who, password, COMMON);
    expect(changed.status, await changed.clone().text()).toBe(200);
    expect(await signsIn(installed, email, password)).toBe(true);
  });
});

describe("a refused password (INV-1, INV-2)", { timeout: 120_000 }, () => {
  it("is in no reply, log line or stored row, the activity entries among them, in any letter case, and no outgoing request is made", async () => {
    // A run of 20 letters from q: it appears nowhere else.
    const refused = "qrstuvwxyzabcdefghij";
    const lines: string[] = [];
    const { admin, person, installed } = await cast("secrets");
    const secret = await issuedLink(admin, person.accountId);
    const recovery = await recoveryFor(installed, admin.email);
    for (const method of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation((...parts) => void lines.push(parts.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" ")));
    }
    const outside = vi.spyOn(globalThis, "fetch");
    try {
      for (const password of [refused, refused.toUpperCase()]) {
        for (const [response, field] of [
          [await change(person, password), "newPassword"],
          [await useLink(installed, secret, password), "password"],
          [await recovery.use(password), "password"],
        ] as const) {
          const whole = JSON.stringify([[...response.headers], await response.clone().text()]).toLowerCase();
          expect(whole.includes(refused)).toBe(false);
          await expectTooEasy(response, field);
        }
      }
      expect(outside).not.toHaveBeenCalled();
      expect(lines.join("\n").toLowerCase().includes(refused)).toBe(false);
      const stored = (await everything(installed)).toLowerCase();
      expect(stored.includes(refused)).toBe(false);
      // The search does find what is stored.
      expect(stored.includes(person.email)).toBe(true);
    } finally {
      vi.restoreAllMocks();
    }
  });
});
