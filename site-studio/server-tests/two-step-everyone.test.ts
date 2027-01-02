import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ADMIN_RECOVERY_CODE_LENGTH } from "../shared/adminRecovery";
import { checkInput, isGatedClass, ROUTE_LIST, ROUTES, sessionReply, twoStepStateReply, type RouteDeclaration } from "../shared/routes";
import { accountDetailReply, accountsReply } from "../shared/accounts";
import type { ActivityEntry } from "../shared/activity";
import { REFUSALS } from "../shared/refusal";
import { settingsReadReply } from "../shared/settings";
import { normaliseSetupCode } from "../shared/setup";
import { EMAIL_FREE_FAILURES, MARKER_MAX_AGE_MS, MARKER_MAX_AGE_SECONDS } from "../shared/signin";
import { base32Decode, RECOVERY_CODE_COUNT } from "../shared/twoStep";
import { stepAt, totpAt } from "../server/auth/totp";
import { pendingCookieName, sha256Hex } from "../server/auth/session";
import { hashTicket } from "../server/auth/ticket";
import { toBase64 } from "../server/auth/password";
import type { Env } from "../server/env";
import { adminRecoveryAttemptInput, adminRecoveryUseInput } from "../server/installation/adminRecoveryStore";
import { SETUP_ONLY_ROUTES } from "../server/installation/gate";
import type { Installation } from "../server/installation/Installation";
import { INSTALLATION_SETTINGS_TABLE } from "../server/installation/settingsStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { ADDRESS_FAILURES_TABLE, EMAIL_FAILURES_TABLE, MARKER_FAILURES_TABLE, MARKER_FLOORS_TABLE, PENDING_TABLE, SESSIONS_TABLE, TICKETS_TABLE } from "../server/installation/signInStore";
import { ACCOUNT_CHECK_TICKETS_TABLE, RECOVERY_CODES_TABLE, TWO_STEP_SETUPS_TABLE, TWO_STEP_TABLE } from "../server/installation/twoStepStore";
import {
  TWO_STEP_RULE_INSTALLATION_SETTINGS_TABLE,
  TWO_STEP_RULE_TWO_STEP_TABLE,
  TWO_STEP_RULE_USERS_TABLE,
  twoStepOwedSql,
  twoStepRequiredSql,
} from "../server/installation/twoStepRule";
import {
  GATE_PASSWORD,
  ORIGIN,
  SECOND_STEP_PATH,
  TWO_STEP_CONFIRM_PATH,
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
  setCookiesOf,
  signIn,
  signedIn,
  startedByRoutes,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
  PROJECT_STORE_ROUTES,
  accountIdOf,
} from "./signin-helpers";
import { wrongCodeLive } from "./totp-codes";

// Story 1.16, spec 1 (D-1, D-2, D-3 data, D-4, D-6, D-7 export, D-9, D-10 data, D-19): the
// installation-wide setting "require two-step verification for everyone" in the store and the gate.
// Owns criteria 2, 3, 7, 8, 12, 13, 14 and 14a; supports 4, 5 and 15. No save of the setting exists
// yet (spec 2), so each test sets the column through the object's storage, as settings-store.test.ts
// does. Every password, code and hash is made up at run time; no secret is written anywhere.

type Answer = { status: number; code?: string; body?: unknown };

async function answer(response: Response): Promise<Answer> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  const refusal = await refusalOf(response, []);
  return { status: response.status, code: refusal.code };
}

/**
 * Only a reply's status and refusal code, for a check that expects a refusal: a reply that comes back 200 when
 * the gate is skipped could hold a link, a code, a key or a token, and a failed comparison prints what it compared.
 */
async function refused(response: Response): Promise<{ status: number; code?: string }> {
  if (response.status === 200) return { status: 200 };
  return { status: response.status, code: (await refusalOf(response, [])).code };
}

function rows(installed: Installed, query: string, ...bindings: SqlStorageValue[]): Promise<Record<string, SqlStorageValue>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

function exec(installed: Installed, query: string, ...bindings: SqlStorageValue[]): Promise<void> {
  return runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(query, ...bindings));
}

/** Sets the installation's setting directly, writing the row with the defaults when none is saved. */
function setEveryone(installed: Installed, on: boolean): Promise<void> {
  return exec(
    installed,
    `INSERT INTO ${INSTALLATION_SETTINGS_TABLE} (id, session_idle_minutes, invitation_days, standard_users_create, require_two_step)
       VALUES (1, 1440, 7, 0, ?)
     ON CONFLICT (id) DO UPDATE SET require_two_step = excluded.require_two_step`,
    on ? 1 : 0,
  );
}

function storedSetting(installed: Installed): Promise<boolean> {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.settings.requireTwoStep());
}

/** A `two_step` row written directly, as a turned-on account has one: the rule asks only whether it exists. */
function twoStepRowFor(installed: Installed, accountId: string): Promise<void> {
  return exec(
    installed,
    `INSERT INTO ${TWO_STEP_TABLE} (account_id, secret_ciphertext, last_step, turned_on_at) VALUES (?, ?, 0, ?)`,
    accountId,
    `v1.placeholder-${randomCode()}`,
    Date.now(),
  );
}

function setFlag(installed: Installed, accountId: string, on: boolean): Promise<void> {
  return exec(installed, `UPDATE ${USERS_TABLE} SET two_step_required = ? WHERE id = ?`, on ? 1 : 0, accountId);
}

function setOffer(installed: Installed, accountId: string, on: boolean): Promise<void> {
  return exec(installed, `UPDATE ${USERS_TABLE} SET two_step_offer = ? WHERE id = ?`, on ? 1 : 0, accountId);
}

async function offerOf(installed: Installed, accountId: string): Promise<number> {
  const [row] = await rows(installed, `SELECT two_step_offer FROM ${USERS_TABLE} WHERE id = ?`, accountId);
  return Number(row!.two_step_offer);
}

/** What the gate decides for `routeId` and this browser's session, through `decide` itself. */
function decided(who: GateBrowser, routeId: string): Promise<string> {
  const route = ROUTE_LIST.find((candidate) => candidate.id === routeId)!;
  const gate = gateInputFor(routeId, who.cookies, {
    project: typeof route.projectField === "string" ? crypto.randomUUID() : null,
    account: route.bindsAccount === true ? who.accountId : null,
  });
  return runInDurableObject(who.installed.stub, async (instance: Installation) => {
    const caller = await instance.gate.identify(gate);
    try {
      instance.gate.decide(caller, Date.now(), [routeId]);
      return "admitted";
    } catch (error) {
      return (error as { code?: string }).code ?? "thrown";
    }
  });
}

async function sessionOf(installed: Installed, cookies: Record<string, string>): Promise<Record<string, unknown>> {
  const response = await readSession(installed.env, { cookies });
  expect(response.status).toBe(200);
  const body = (await response.json()) as Record<string, unknown>;
  expect(sessionReply.safeParse(body).success, JSON.stringify(body)).toBe(true);
  return body;
}

async function stateOf(installed: Installed, cookies: Record<string, string>): Promise<{ enabled: boolean; required: boolean }> {
  const state = await answer(await get(installed.env, ROUTES.twoStepState.path, { cookies }));
  expect(state.status, JSON.stringify(state)).toBe(200);
  expect(twoStepStateReply.safeParse(state.body).success).toBe(true);
  return state.body as { enabled: boolean; required: boolean };
}

type UsersRead = {
  accounts: { id: string; twoStep: boolean; twoStepRequired: boolean; twoStepRequiredEffective: boolean; active: boolean }[];
  invitations: { email: string; twoStepRequiredEffective: boolean }[];
  requireTwoStepForEveryone: boolean;
};

async function usersRead(admin: GateBrowser): Promise<UsersRead> {
  const read = await answer(await get(admin.installed.env, ROUTES.accounts.path, { cookies: admin.cookies }));
  expect(read.status, JSON.stringify(read)).toBe(200);
  expect(accountsReply.safeParse(read.body).success, JSON.stringify(read.body)).toBe(true);
  return read.body as UsersRead;
}

async function detailOf(admin: GateBrowser, userId: string): Promise<Record<string, unknown>> {
  const read = await answer(await get(admin.installed.env, `${ROUTES.accountDetail.path}?userId=${encodeURIComponent(userId)}`, { cookies: admin.cookies }));
  expect(read.status, JSON.stringify(read)).toBe(200);
  expect(accountDetailReply.safeParse(read.body).success, JSON.stringify(read.body)).toBe(true);
  return read.body as Record<string, unknown>;
}

/**
 * The sign-in failure tables' rows as text, by table, for "counted nothing". The marker table's rows
 * hold marker identifiers, so a test compares two states only through `failuresChanged`, which names
 * tables and never prints a row.
 */
async function failureState(installed: Installed): Promise<Record<string, string>> {
  return {
    [EMAIL_FAILURES_TABLE]: JSON.stringify(await rows(installed, `SELECT * FROM ${EMAIL_FAILURES_TABLE} ORDER BY email_key`)),
    [MARKER_FAILURES_TABLE]: JSON.stringify(await rows(installed, `SELECT * FROM ${MARKER_FAILURES_TABLE} ORDER BY marker_id`)),
    [ADDRESS_FAILURES_TABLE]: JSON.stringify(await rows(installed, `SELECT * FROM ${ADDRESS_FAILURES_TABLE}`)),
  };
}

/** The failure tables whose rows differ now from `before`; empty when nothing was counted. */
async function failuresChanged(installed: Installed, before: Record<string, string>): Promise<string[]> {
  const after = await failureState(installed);
  return Object.keys(after).filter((table) => after[table] !== before[table]);
}

/** A password no one chose, made at run time. */
const runtimePassword = () => `pw-${randomCode()}`;

/** A hash as the Worker makes it, with random salt and value: nothing here is a password's. */
function madeUpHash() {
  const random = (n: number) => toBase64(crypto.getRandomValues(new Uint8Array(n)));
  return { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: random(16), hash: random(32) };
}

const SYMBOLS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Uses an administrator recovery code for `email` through the store, as the Worker would after matching it (story 1.13). */
async function recoveredInStore(installed: Installed, email: string): Promise<void> {
  const code = { fingerprint: await sha256Hex(randomCode()), email, expiresAt: Date.now() + 60 * 60 * 1000 };
  const address = "198.51.100.16";
  const outcome = await runInDurableObject(installed.stub, async (instance: Installation) => {
    const { ticket } = await instance.adminRecovery.attempt(adminRecoveryAttemptInput.parse({ address, matched: true, ...code }), Date.now());
    await instance.adminRecovery.use(adminRecoveryUseInput.parse({ ...code, ticket, passwordHash: madeUpHash(), address }), Date.now());
    return "used";
  });
  expect(outcome).toBe("used");
}

/** A throwaway recovery code for `email` and the ADMIN_RECOVERY value the command would make for it (story 1.13). */
async function recoveryFor(installed: Installed, email: string): Promise<{ code: string; target: Env }> {
  const code = [...crypto.getRandomValues(new Uint8Array(ADMIN_RECOVERY_CODE_LENGTH))].map((byte) => SYMBOLS[byte & 31]).join("");
  const codeHash = await sha256Hex(normaliseSetupCode(code));
  const text = JSON.stringify({ v: 1, email, codeHash, expiresAt: Date.now() + 55 * 60 * 1000 });
  return { code, target: { ...installed.env, ADMIN_RECOVERY: text } as Env };
}

/** Issues a reset link for `userId` as `admin` and uses it with a new password; answers the password. */
async function resetLinkUsed(admin: GateBrowser, userId: string): Promise<string> {
  const issued = await post(admin.installed.env, ROUTES.accountResetLink.path, { accountId: admin.accountId, userId }, { cookies: admin.cookies });
  expect(issued.status, await issued.clone().text()).toBe(200);
  const { link } = (await issued.json()) as { link: string };
  const password = runtimePassword();
  const used = await post(admin.installed.env, ROUTES.resetLinkUse.path, { secret: link.slice(link.indexOf("#") + 1), password });
  expect(used.status, await used.clone().text()).toBe(200);
  return password;
}

/** Administrator Ann with two-step on (a `two_step` row), so the setting never confines her. */
async function annOf(name: string): Promise<GateBrowser> {
  const ann = await gateAdministrator(`two-step-everyone-${name}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
  await twoStepRowFor(ann.installed, ann.accountId);
  return ann;
}

describe("the setting's column and the rule's module (D-1, D-2, D-7)", { timeout: 120_000 }, () => {
  it("names the tables the fragments read as the stores do, and exports the two fragments over a users alias", () => {
    expect(TWO_STEP_RULE_INSTALLATION_SETTINGS_TABLE).toBe(INSTALLATION_SETTINGS_TABLE);
    expect(TWO_STEP_RULE_TWO_STEP_TABLE).toBe(TWO_STEP_TABLE);
    expect(TWO_STEP_RULE_USERS_TABLE).toBe(USERS_TABLE);
    expect(twoStepRequiredSql("u")).toContain("u.two_step_required = 1");
    expect(twoStepRequiredSql("u")).toContain("require_two_step = 1");
    expect(twoStepOwedSql("u")).toContain(twoStepRequiredSql("u"));
    expect(twoStepOwedSql("u")).toContain(`NOT EXISTS`);
    // An alias that is not a plain name is refused, so no text reaches the statement.
    expect(() => twoStepRequiredSql("u; DROP TABLE users")).toThrow();
    expect(() => twoStepOwedSql("")).toThrow();
  });

  it("creates installation_settings.require_two_step as INTEGER NOT NULL DEFAULT 0, checked to 0 or 1, on a fresh installation (review R1-9)", async () => {
    const ann = await gateAdministrator("two-step-everyone-schema");
    const columns = await rows(ann.installed, `PRAGMA table_info(${INSTALLATION_SETTINGS_TABLE})`);
    expect(columns.find((column) => column.name === "require_two_step")).toMatchObject({ type: "INTEGER", notnull: 1, dflt_value: "0" });
    await setEveryone(ann.installed, true);
    await expect(exec(ann.installed, `UPDATE ${INSTALLATION_SETTINGS_TABLE} SET require_two_step = 2 WHERE id = 1`)).rejects.toThrow();
  });

  it("Default: with no saved row requireTwoStep() is false and the read's Sign-in group answers requireTwoStep false; a saved row answers its value", async () => {
    const ann = await gateAdministrator("two-step-everyone-default");
    expect(await rows(ann.installed, `SELECT * FROM ${INSTALLATION_SETTINGS_TABLE}`)).toEqual([]);
    expect(await storedSetting(ann.installed)).toBe(false);
    const read = await answer(await get(ann.installed.env, ROUTES.settings.path, { cookies: ann.cookies }));
    expect(read.status).toBe(200);
    expect(settingsReadReply.safeParse(read.body).success).toBe(true);
    expect((read.body as { signIn: Record<string, unknown> }).signIn).toMatchObject({ requireTwoStep: false });
    // The column set directly (an administrator with two-step reads it, since the setting would confine Ann otherwise).
    await twoStepRowFor(ann.installed, ann.accountId);
    await setEveryone(ann.installed, true);
    expect(await storedSetting(ann.installed)).toBe(true);
    const on = await answer(await get(ann.installed.env, ROUTES.settings.path, { cookies: ann.cookies }));
    expect((on.body as { signIn: Record<string, unknown> }).signIn).toMatchObject({ requireTwoStep: true, version: 1 });
  });
});

describe("six places agree (D-1; criterion 14)", { timeout: 600_000 }, () => {
  it("flag 0/1 x setting 0/1 x two_step row yes/no: the gate, the session read, the state read, Users and detail, takeNotices and both offer CASEs answer the one rule", async () => {
    const ann = await annOf("six-places");
    const installed = ann.installed;
    for (const setting of [false, true]) {
      // Four administrators per pass (the recovery path needs one), each with its own flag and row.
      const cast: { who: GateBrowser; flag: boolean; row: boolean }[] = [];
      for (const flag of [false, true]) {
        for (const row of [false, true]) {
          const label = `${setting ? 1 : 0}${flag ? 1 : 0}${row ? 1 : 0}`;
          const who = await gateAccountOn(installed, { email: `p${label}@acme.test`, name: `Person ${label}`, role: "administrator" });
          await setFlag(installed, who.accountId, flag);
          if (row) await twoStepRowFor(installed, who.accountId);
          cast.push({ who, flag, row });
        }
      }
      await setEveryone(installed, setting);
      const users = await usersRead(ann);
      expect(users.requireTwoStepForEveryone).toBe(setting);
      for (const { who, flag, row } of cast) {
        const what = `setting ${setting}, flag ${flag}, two-step row ${row}`;
        const required = flag || setting;
        const owed = required && !row;
        // 1. The gate.
        expect(await decided(who, "projects"), what).toBe(owed ? "two_step_setup_required" : "admitted");
        // 2. The session read.
        expect((await sessionOf(installed, who.cookies)).twoStepSetupRequired, what).toBe(owed);
        // 3. The state read (a set-up-only route, always admitted).
        expect((await stateOf(installed, who.cookies)).required, what).toBe(required);
        // 4. Users and the detail: the effective value, the account's own flag unchanged.
        const entry = users.accounts.find((account) => account.id === who.accountId)!;
        expect(entry, what).toMatchObject({ twoStepRequired: flag, twoStepRequiredEffective: required, twoStep: row });
        expect(await detailOf(ann, who.accountId), what).toMatchObject({ twoStepRequired: flag, twoStepRequiredEffective: required, requireTwoStepForEveryone: setting });
        // 5. takeNotices: the offer only for an account not required and without two-step; the flag cleared either way.
        await setOffer(installed, who.accountId, true);
        const notices = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.takeNotices(who.accountId));
        expect(notices.offerTwoStep === true, what).toBe(!required && !row);
        expect(await offerOf(installed, who.accountId), what).toBe(0);
        // 6a. A reset link's use sets the offer only for an account not required and without two-step.
        await resetLinkUsed(ann, who.accountId);
        expect(await offerOf(installed, who.accountId), `${what}, reset link`).toBe(!required && !row ? 1 : 0);
        // 6b. Recovery (which resets two-step) sets the offer only for an account not required.
        await setOffer(installed, who.accountId, false);
        await recoveredInStore(installed, who.email);
        expect(await offerOf(installed, who.accountId), `${what}, recovery`).toBe(required ? 0 : 1);
      }
      // The setting is still as set: no place wrote it.
      expect(await storedSetting(installed)).toBe(setting);
    }
  });
});

/** A minimal valid input for each gated route of shared/routes.ts, for the Worker sweep (review R1-6). */
function minimalInputs(who: GateBrowser): Record<string, Record<string, unknown>> {
  const accountId = who.accountId;
  const userId = crypto.randomUUID();
  const projectId = crypto.randomUUID();
  const linkId = "A".repeat(22);
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");
  return {
    sessionUse: {},
    invite: { accountId, email: "invited@acme.test", name: "Invited Person", role: "standard" },
    account: {},
    accountName: { accountId, name: "Renamed Person" },
    accountPassword: { accountId, currentPassword: GATE_PASSWORD, newPassword: runtimePassword() },
    signOutOthers: { accountId },
    accessTokens: {},
    accessTokenCreate: { accountId, name: "Sweep", kind: "read", projects: "all", expiresInDays: 1, currentPassword: GATE_PASSWORD },
    accessTokenRevoke: { accountId, tokenId: crypto.randomUUID() },
    twoStepState: {},
    twoStepStart: { accountId, password: GATE_PASSWORD },
    twoStepConfirm: { accountId, setupId: randomCode().slice(0, 32), code },
    twoStepTurnOff: { accountId, password: GATE_PASSWORD },
    twoStepRecoveryCodes: { accountId, password: GATE_PASSWORD, code },
    projects: {},
    projectCreate: { accountId, name: "Head office", scopeName: "Initial design" },
    project: { id: projectId },
    projectNews: { id: projectId, since: "0" },
    allProjects: {},
    projectChange: { ...PROJECT_STORE_ROUTES.projectChange!(projectId), accountId },
    projectMembers: { projectId },
    projectMemberAdd: { accountId, projectId, memberId: userId, role: "viewer" },
    projectMemberRole: { accountId, projectId, memberId: userId, role: "editor", version: 1 },
    projectMemberRemove: { accountId, projectId, memberId: userId, version: 1 },
    accounts: {},
    accountDetail: { userId },
    accountRole: { accountId, userId, role: "standard", version: 1 },
    accountDeactivate: { accountId, userId, version: 1 },
    accountReactivate: { accountId, userId, version: 1 },
    accountRename: { accountId, userId, name: "Renamed Person", version: 1 },
    accountEmail: { accountId, userId, email: "renamed@acme.test", version: 1 },
    accountSignOut: { accountId, userId },
    accountResetLink: { accountId, userId },
    accountResetLinkCancel: { accountId, linkId },
    invitationCancel: { accountId, linkId },
    accountTwoStepReset: { accountId, userId },
    accountTwoStepRequire: { accountId, userId, required: true, version: 1 },
    accountTokenRevoke: { accountId, userId, tokenId: crypto.randomUUID() },
    activity: {},
    settings: {},
    settingsInstallation: { accountId, version: 1, installationName: "Acme Security", publicAddress: ORIGIN },
    settingsSignIn: { accountId, version: 1, sessionIdleMinutes: 1440, invitationDays: 7, standardUsersCreate: false },
    mapsGoogleKey: {},
    settingsMaps: { accountId, version: 1, googleMapsKey: null },
    settingsEmail: { accountId, version: 1, service: "off" },
    settingsEmailTest: { accountId, version: 1 },
    settingsAgentAccess: { accountId, version: 1, enabled: true, maxDays: 30 },
    invitationEmail: { accountId, secret: "a".repeat(43) },
  };
}

function sent(who: GateBrowser, route: RouteDeclaration, input: Record<string, unknown>): Promise<Response> {
  if (route.method === "GET") {
    const query = new URLSearchParams(Object.entries(input).map(([key, value]) => [key, String(value)])).toString();
    return get(who.installed.env, query ? `${route.path}?${query}` : route.path, { cookies: who.cookies });
  }
  return post(who.installed.env, route.path, input, { cookies: who.cookies });
}

describe("the exact set under the setting (D-1, D-4; criteria 2, 3, 13)", { timeout: 600_000 }, () => {
  it("Exact set: with the setting on and the account's flag off, every gated route but set-up's and the use ping is refused two_step_setup_required, in decide and through the Worker", async () => {
    const ann = await annOf("exact-set");
    const cora = await gateAccountOn(ann.installed, { email: "cora@acme.test", name: "Cora Confined", role: "administrator" });
    await setEveryone(ann.installed, true);
    expect([...SETUP_ONLY_ROUTES].sort()).toEqual(["sessionUse", "twoStepConfirm", "twoStepStart", "twoStepState"]);

    const gated = ROUTE_LIST.filter((route) => isGatedClass(route.class));
    const admitted: string[] = [];
    for (const route of gated) {
      const outcome = await decided(cora, route.id);
      if (outcome === "admitted") admitted.push(route.id);
      else expect(outcome, route.id).toBe("two_step_setup_required");
    }
    expect(admitted.sort()).toEqual(["sessionUse", "twoStepConfirm", "twoStepStart", "twoStepState"]);
    // Ann, with two-step, is admitted as before.
    expect(await decided(ann, "settings")).toBe("admitted");

    // The same set through the Worker, each route with a minimal valid input and the app's header,
    // so an operation that skipped its gate call would answer something else (review R1-6).
    const inputs = minimalInputs(cora);
    expect(Object.keys(inputs).sort()).toEqual(gated.map((route) => route.id).sort());
    const failuresBefore = await failureState(ann.installed);
    for (const route of gated.filter((candidate) => !(SETUP_ONLY_ROUTES as readonly string[]).includes(candidate.id))) {
      const input = inputs[route.id]!;
      expect(checkInput(route.input, input).ok, `${route.id}'s input is valid`).toBe(true);
      expect(await refused(await sent(cora, route, input)), route.id).toEqual({ status: 403, code: "two_step_setup_required" });
    }
    expect(await failuresChanged(ann.installed, failuresBefore)).toEqual([]);
    // A confined administrator cannot reach Settings or Users (criterion 13): read before the set-up below,
    // which ends her confinement.
    for (const route of ["settings", "settingsSignIn", "accounts"]) expect(await decided(cora, route), route).toBe("two_step_setup_required");

    // The set-up-only routes do their work for her while confined: the whole set-up, with her own cookies.
    const succeeded: string[] = [];
    const succeeds = async (id: string, input: Record<string, unknown>): Promise<unknown> => {
      const route = ROUTE_LIST.find((candidate) => candidate.id === id)!;
      const response = await sent(cora, route, input);
      // The status and a refusal's code only: start's reply holds the secret and confirm's the recovery codes.
      expect(await refused(response.clone()), id).toEqual({ status: 200 });
      // An unreadable body fails the check below; the parser's own error would quote it.
      const body: unknown = await response.json().catch(() => undefined);
      expect(route.reply.safeParse(body).success, `${id}'s reply matches its declaration`).toBe(true);
      succeeded.push(id);
      return body;
    };
    const { required, enabled } = (await succeeds("twoStepState", inputs.twoStepState!)) as { required: boolean; enabled: boolean };
    expect({ required, enabled }).toEqual({ required: true, enabled: false });
    expect(((await succeeds("sessionUse", inputs.sessionUse!)) as { signedIn: boolean }).signedIn, "signed in, by the use ping").toBe(true);
    const started = (await succeeds("twoStepStart", inputs.twoStepStart!)) as { setupId: string; secret: string };
    const code = await totpAt(base32Decode(started.secret)!, stepAt(Date.now()));
    const confirmed = (await succeeds("twoStepConfirm", { accountId: cora.accountId, setupId: started.setupId, code })) as { recoveryCodes: string[] };
    // A count, so a failure prints no code.
    expect(confirmed.recoveryCodes.length, "recovery codes").toBe(RECOVERY_CODE_COUNT);
    // Every route of the set succeeded: one added to it later fails here until it is called above.
    expect(succeeded.sort()).toEqual([...SETUP_ONLY_ROUTES].sort());
    expect(await storedSetting(ann.installed)).toBe(true);
  });

  it("A session open before the save: its next gated request is refused, its session read says so, and it is still signed in", async () => {
    const ann = await annOf("open-before");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    expect((await get(ann.installed.env, ROUTES.projects.path, { cookies: tess.cookies })).status).toBe(200);
    const [{ n: before }] = (await rows(ann.installed, `SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE} WHERE user_id = ?`, tess.accountId)) as [{ n: number }];
    await setEveryone(ann.installed, true);
    expect(await refused(await get(ann.installed.env, ROUTES.projects.path, { cookies: tess.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(await sessionOf(ann.installed, tess.cookies)).toMatchObject({ signedIn: true, accountId: tess.accountId, twoStepSetupRequired: true });
    const [{ n: after }] = (await rows(ann.installed, `SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE} WHERE user_id = ?`, tess.accountId)) as [{ n: number }];
    expect(Number(after)).toBe(Number(before));
    // The use ping keeps it alive.
    expect(await answer(await post(ann.installed.env, ROUTES.sessionUse.path, {}, { cookies: tess.cookies }))).toEqual({ status: 200, body: { signedIn: true } });
  });

  it("Sign-in under the setting: the password alone completes, no offer is answered (the flag is cleared), and the session is confined", async () => {
    const ann = await annOf("sign-in");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    await setOffer(ann.installed, tess.accountId, true);
    await setEveryone(ann.installed, true);
    const signed = await signIn(ann.installed.env, tess.email, GATE_PASSWORD);
    expect(signed.status).toBe(200);
    expect(await signed.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String) });
    expect(await offerOf(ann.installed, tess.accountId)).toBe(0);
    const jar = jarFrom(signed);
    expect(await sessionOf(ann.installed, jar)).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
    expect(await refused(await get(ann.installed.env, ROUTES.account.path, { cookies: jar }))).toEqual({ status: 403, code: "two_step_setup_required" });
  });

  it("Acceptance under the setting: the account and session are created, the session is confined, and the state read answers required (supports criterion 4)", async () => {
    const ann = await annOf("accept");
    const invited = await post(ann.installed.env, ROUTES.invite.path, { accountId: ann.accountId, email: "nina@acme.test", name: "Nina New", role: "standard" }, { cookies: ann.cookies });
    expect(invited.status, await invited.clone().text()).toBe(200);
    const { link } = (await invited.json()) as { link: string };
    await setEveryone(ann.installed, true);
    // The live invitation is shown as required (D-13).
    expect((await usersRead(ann)).invitations.find((invitation) => invitation.email === "nina@acme.test")).toMatchObject({ twoStepRequiredEffective: true });
    const accepted = await post(ann.installed.env, ROUTES.acceptInvite.path, { secret: link.slice(link.indexOf("#") + 1), name: "Nina New", password: runtimePassword() });
    expect(accepted.status, await accepted.clone().text()).toBe(200);
    const jar = jarFrom(accepted);
    expect(await sessionOf(ann.installed, jar)).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
    expect(await refused(await get(ann.installed.env, ROUTES.projects.path, { cookies: jar }))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(await stateOf(ann.installed, jar)).toMatchObject({ enabled: false, required: true });
  });

  it("Set up, then free: a confined account that confirms set-up is admitted on every route from its next request", async () => {
    const ann = await annOf("set-up");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    await setEveryone(ann.installed, true);
    expect(await decided(tess, "projects")).toBe("two_step_setup_required");
    // The confirming session goes on under its new cookie (D-19, extended 2026-12-16).
    const free = { ...tess, cookies: (await turnedOnByRoutes(ann.installed.env, tess.cookies, GATE_PASSWORD)).cookies };
    for (const route of ["projects", "account", "signOutOthers", "accountPassword", "twoStepTurnOff"]) expect(await decided(free, route), route).toBe("admitted");
    // No gated route is refused for set-up any more: what remains is each route's own rule.
    for (const route of ROUTE_LIST.filter((candidate) => isGatedClass(candidate.class))) {
      const own = route.class === "administratorOnly" || route.id === "projectCreate" ? "administrator_only" : typeof route.projectField === "string" ? "project_not_found" : "admitted";
      expect(await decided(free, route.id), route.id).toBe(own);
    }
    expect((await get(ann.installed.env, ROUTES.projects.path, { cookies: free.cookies })).status).toBe(200);
    expect(await sessionOf(ann.installed, free.cookies)).toMatchObject({ signedIn: true, twoStepSetupRequired: false });
    expect(await stateOf(ann.installed, free.cookies)).toMatchObject({ enabled: true, required: true });
  });
});

/** The activity log as the read answers it, newest first. */
function entriesOf(installed: Installed): Promise<ActivityEntry[]> {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
}

function ofKind(entries: ActivityEntry[], kind: ActivityEntry["kind"]): ActivityEntry[] {
  return entries.filter((entry) => entry.kind === kind);
}

/** The session token a browser's cookies hold. Compared only as a boolean, so a failure prints no value. */
function tokenOf(cookies: Record<string, string>): string {
  const found = Object.entries(cookies).filter(([name]) => /^__Host-ssd-[0-9a-f]{32}$/.test(name));
  expect(found.length, "session cookies").toBe(1);
  return found[0]![1];
}

const tokenHashOf = (cookies: Record<string, string>) => sha256Hex(tokenOf(cookies));

const MARKER_COOKIE = /^__Host-ssd-m-[0-9a-f]{32}$/;

/**
 * Checks the cookies a confirm set: the marker's, with the session's before it when the token is new
 * (D-19, D-21), each with the attributes a sign-in gives it. By name and attribute, never by value.
 */
function expectConfirmCookies(confirm: Response, atSignIn: Response, kinds: ("session" | "marker")[]): void {
  const set = setCookiesOf(confirm);
  expect(set.map((cookie) => (MARKER_COOKIE.test(cookie.name) ? "marker" : "session"))).toEqual(kinds);
  const before = setCookiesOf(atSignIn);
  for (const cookie of set) expect(cookie.attributes).toEqual(before.find((other) => other.name === cookie.name)!.attributes);
  expect(set.at(-1)!.attributes).toEqual({ httponly: true, secure: true, samesite: "Lax", path: "/", "max-age": String(MARKER_MAX_AGE_SECONDS) });
}

/** Starts a set-up and confirms it, answering the confirm's reply as it came. */
async function confirmedBy(installed: Installed, cookies: Record<string, string>): Promise<Response> {
  const started = await startedByRoutes(installed.env, cookies, GATE_PASSWORD);
  return post(installed.env, TWO_STEP_CONFIRM_PATH, { accountId: await accountIdOf(installed.env, cookies), setupId: started.setupId, code: await totpAt(started.secret, stepAt(Date.now())) }, { cookies });
}

describe("other sessions and the confirming one's token when owed set-up is completed (D-19, extended 2026-12-16; D-21's marker cookie; criterion 14a)", { timeout: 600_000 }, () => {
  for (const source of ["the setting", "the account's own flag"] as const) {
    const bySetting = source === "the setting";
    const owe = (installed: Installed, accountId: string) => (bySetting ? setEveryone(installed, true) : setFlag(installed, accountId, true));

    it(`Other sessions end, New token, owed by ${source}: the confirm ends the account's other sessions, gives the confirming one a new token and a fresh marker in the cookies alone, and logs signed_out_elsewhere beside two_step_on`, async () => {
      const ann = await annOf(bySetting ? "others-end" : "others-end-flag");
      const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
      // Y: a second sign-in with the password alone.
      const signedInY = await signIn(ann.installed.env, tess.email, GATE_PASSWORD);
      expect(signedInY.status).toBe(200);
      const second = jarFrom(signedInY);
      await owe(ann.installed, tess.accountId);
      expect(await storedSetting(ann.installed)).toBe(bySetting);
      expect(await sessionOf(ann.installed, second)).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
      const times = await rows(ann.installed, `SELECT signed_in_at, expires_at FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, await tokenHashOf(tess.cookies));
      expect(times).toHaveLength(1);

      // X confirms.
      const response = await confirmedBy(ann.installed, tess.cookies);
      expect(response.status, "the confirm").toBe(200);
      const text = await response.clone().text();
      const jar = jarFrom(response, tess.cookies);
      const fresh = tokenOf(jar);
      const old = tokenOf(tess.cookies);
      expect(fresh === old, "the same token").toBe(false);
      // Two cookies are set: the session's and the marker's.
      expectConfirmCookies(response, signedInY, ["session", "marker"]);
      const marker = markerValueOf(jar);
      expect(marker === markerValueOf(tess.cookies), "the same marker").toBe(false);
      // The body holds the recovery codes and nothing else.
      expect(Object.keys(JSON.parse(text) as object)).toEqual(["recoveryCodes"]);
      for (const value of [fresh, old, marker, marker.split(".")[2]!]) expect(text.includes(value), "a token or marker in the reply body").toBe(false);

      // The new token is admitted; the old one opens nothing.
      expect((await get(ann.installed.env, ROUTES.projects.path, { cookies: jar })).status).toBe(200);
      expect(await sessionOf(ann.installed, jar)).toMatchObject({ signedIn: true, twoStepSetupRequired: false });
      expect(await refused(await get(ann.installed.env, ROUTES.projects.path, { cookies: tess.cookies }))).toEqual({ status: 401, code: "not_signed_in" });
      expect(await sessionOf(ann.installed, tess.cookies)).toMatchObject({ signedIn: false });
      // Y is signed out.
      expect(await refused(await get(ann.installed.env, ROUTES.projects.path, { cookies: second }))).toEqual({ status: 401, code: "not_signed_in" });
      expect(await sessionOf(ann.installed, second)).toMatchObject({ signedIn: false });
      // One session is left, with the confirming one's sign-in time and expiry: nothing was extended.
      expect(await rows(ann.installed, `SELECT signed_in_at, expires_at FROM ${SESSIONS_TABLE} WHERE user_id = ?`, tess.accountId)).toEqual(times);
      // Ann's session (another account) is untouched.
      expect((await get(ann.installed.env, ROUTES.accounts.path, { cookies: ann.cookies })).status).toBe(200);

      // The log: one of each entry, at one time, the account acting, and no token in any of it.
      const entries = await entriesOf(ann.installed);
      const elsewhere = ofKind(entries, "signed_out_elsewhere");
      const on = ofKind(entries, "two_step_on");
      expect(elsewhere).toHaveLength(1);
      expect(on).toHaveLength(1);
      expect(on[0]).toMatchObject({ actor: { id: tess.accountId, name: "Tess Standard", email: tess.email }, detail: {} });
      expect(elsewhere[0]).toEqual({ ...on[0], id: elsewhere[0]!.id, kind: "signed_out_elsewhere", detail: { sessionsEnded: true } });
      const log = JSON.stringify(entries);
      for (const value of [fresh, old, await sha256Hex(fresh), await sha256Hex(old), marker, marker.split(".")[2]!]) {
        expect(log.includes(value), "a token or marker in the log").toBe(false);
      }
    });

    it(`No other session, owed by ${source}: the confirming session still gets a new token, and no signed_out_elsewhere entry is written, a session already dead not counting`, async () => {
      const ann = await annOf(bySetting ? "others-none" : "others-none-flag");
      const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
      const dead = await signedIn(ann.installed.env, tess.email, GATE_PASSWORD);
      await exec(ann.installed, `UPDATE ${SESSIONS_TABLE} SET expires_at = ? WHERE token_hash = ?`, Date.now() - 1, await tokenHashOf(dead));
      await owe(ann.installed, tess.accountId);
      const on = await turnedOnByRoutes(ann.installed.env, tess.cookies, GATE_PASSWORD);
      expect(tokenOf(on.cookies) === tokenOf(tess.cookies), "the same token").toBe(false);
      expect(await decided({ ...tess, cookies: on.cookies }, "projects")).toBe("admitted");
      expect(await decided(tess, "projects")).toBe("not_signed_in");
      const entries = await entriesOf(ann.installed);
      expect(ofKind(entries, "two_step_on")).toHaveLength(1);
      expect(ofKind(entries, "signed_out_elsewhere")).toEqual([]);
    });
  }

  it("an account that did not owe set-up keeps its token and its other sessions when it turns two-step on: the fresh marker the one cookie set, and in the cookie alone, two_step_on the only entry", async () => {
    const ann = await annOf("others-kept");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const signedInSecond = await signIn(ann.installed.env, tess.email, GATE_PASSWORD);
    expect(signedInSecond.status).toBe(200);
    const second = jarFrom(signedInSecond);
    const response = await confirmedBy(ann.installed, tess.cookies);
    expect(response.status).toBe(200);
    expectConfirmCookies(response, signedInSecond, ["marker"]);
    const text = await response.clone().text();
    expect(Object.keys(JSON.parse(text) as object)).toEqual(["recoveryCodes"]);
    const jar = jarFrom(response, tess.cookies);
    expect(tokenOf(jar) === tokenOf(tess.cookies), "the same token").toBe(true);
    const marker = markerValueOf(jar);
    expect(marker === markerValueOf(tess.cookies), "the same marker").toBe(false);
    for (const cookies of [jar, tess.cookies, second]) {
      expect((await get(ann.installed.env, ROUTES.projects.path, { cookies })).status).toBe(200);
      expect(await sessionOf(ann.installed, cookies)).toMatchObject({ signedIn: true, twoStepSetupRequired: false });
    }
    const entries = await entriesOf(ann.installed);
    expect(ofKind(entries, "two_step_on")).toHaveLength(1);
    expect(ofKind(entries, "signed_out_elsewhere")).toEqual([]);
    const log = JSON.stringify(entries);
    for (const value of [marker, marker.split(".")[2]!]) {
      expect(text.includes(value), "a marker in the reply body").toBe(false);
      expect(log.includes(value), "a marker in the log").toBe(false);
    }
  });

  it("Owed midway: set-up started while not owed, the setting turned on before the code is sent; the confirm's own step decides, so the other session ends and the token is new", async () => {
    const ann = await annOf("others-midway");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const second = await signedIn(ann.installed.env, tess.email, GATE_PASSWORD);
    const started = await startedByRoutes(ann.installed.env, tess.cookies, GATE_PASSWORD);
    await setEveryone(ann.installed, true);
    const response = await post(ann.installed.env, TWO_STEP_CONFIRM_PATH, { accountId: tess.accountId, setupId: started.setupId, code: await totpAt(started.secret, stepAt(Date.now())) }, { cookies: tess.cookies });
    expect(response.status).toBe(200);
    const cookies = jarFrom(response, tess.cookies);
    expect(tokenOf(cookies) === tokenOf(tess.cookies), "the same token").toBe(false);
    expect(await decided({ ...tess, cookies }, "projects")).toBe("admitted");
    for (const old of [tess.cookies, second]) expect(await decided({ ...tess, cookies: old }, "projects")).toBe("not_signed_in");
    expect(ofKind(await entriesOf(ann.installed), "signed_out_elsewhere")).toHaveLength(1);
  });

  it("A refused confirm changes nothing: a wrong code while set-up is owed sets no cookie, keeps the token and the other sessions, and writes no entry", async () => {
    const ann = await annOf("others-refused");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const second = await signedIn(ann.installed.env, tess.email, GATE_PASSWORD);
    await setEveryone(ann.installed, true);
    const started = await startedByRoutes(ann.installed.env, tess.cookies, GATE_PASSWORD);
    const sessions = () => rows(ann.installed, `SELECT token_hash FROM ${SESSIONS_TABLE} WHERE user_id = ? ORDER BY token_hash`, tess.accountId);
    const before = JSON.stringify(await sessions());
    expect(await rows(ann.installed, `SELECT 1 FROM ${SESSIONS_TABLE} WHERE user_id = ?`, tess.accountId)).toHaveLength(2);
    const response = await post(ann.installed.env, TWO_STEP_CONFIRM_PATH, { accountId: tess.accountId, setupId: started.setupId, code: await wrongCodeLive(started.secret) }, { cookies: tess.cookies });
    expect(setCookiesOf(response).length, "cookies set").toBe(0);
    expect((await answer(response)).code).toBe("two_step_code_wrong");
    expect(JSON.stringify(await sessions()) === before, "the same sessions").toBe(true);
    for (const cookies of [tess.cookies, second]) expect(await sessionOf(ann.installed, cookies)).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
    const entries = await entriesOf(ann.installed);
    expect(ofKind(entries, "two_step_on")).toEqual([]);
    expect(ofKind(entries, "signed_out_elsewhere")).toEqual([]);
  });
});

/** What a browser holds after its sign-in, without its session: the marker cookie alone. */
function markerOf(cookies: Record<string, string>): Record<string, string> {
  const found = Object.entries(cookies).filter(([name]) => MARKER_COOKIE.test(name));
  expect(found.length, "marker cookies").toBe(1);
  return Object.fromEntries(found);
}

const markerValueOf = (cookies: Record<string, string>) => Object.values(markerOf(cookies))[0]!;

/** When a marker was issued: its expiry less its life. A time, not a secret. */
const issuedAt = (cookies: Record<string, string>) => Number(markerValueOf(cookies).split(".")[3]) - MARKER_MAX_AGE_MS;

const floorsOf = (installed: Installed) => rows(installed, `SELECT account_id, not_before FROM ${MARKER_FLOORS_TABLE} ORDER BY account_id`);

/** One sign-in attempt counted through the store with these cookies, as a wrong password would be: "counted" or the refusal. */
function attempted(installed: Installed, email: string, cookies: Record<string, string> = {}): Promise<string> {
  return runInDurableObject(installed.stub, async (instance: Installation) => {
    try {
      await instance.signIn.attempt({ email, address: "unknown", cookies }, Date.now());
      return "counted";
    } catch (error) {
      return (error as { code?: string }).code ?? "thrown";
    }
  });
}

/** Lengthens the wait already on the one waiting email to 15 minutes, so it outlasts the test on a slow machine. */
const longWait = (installed: Installed) => exec(installed, `UPDATE ${EMAIL_FAILURES_TABLE} SET failures = 9 WHERE failures >= ?`, EMAIL_FREE_FAILURES);

/** Puts the wait for other people's wrong attempts on `email`: without a marker it is refused from here on. */
async function emailWaits(installed: Installed, email: string): Promise<void> {
  for (let n = 0; n < EMAIL_FREE_FAILURES && (await attempted(installed, email)) === "counted"; n += 1);
  await longWait(installed);
  expect(await attempted(installed, email), "without a marker the email waits").toBe("signin_wait");
}

/**
 * Someone with the password signs in with these cookies and tries wrong codes until the wait: how many
 * codes were checked. The second step checks a code and counts its failure, then looks whether a wait
 * applies, so the code whose failure starts the wait is answered `signin_wait` although it was checked,
 * and it is counted here. Without a usable marker that is the failure that brings the email's count to
 * its limit. With one it is the failure that brings the marker's count to its limit: the marker then
 * counts as absent and the email's wait applies, its count having been raised by the same failures.
 * A code sent when a wait already applies is answered the same and not checked; the first code here
 * could be one only if the password step's own failure reached a limit, so call this with the count that
 * decides (the marker's, or the email's without one) well below it, or with the wait already on.
 * Nothing but `signin_wait` ends the count: a code accepted or a sign-in lost fails the test, and no
 * wait after twice the free failures answers `Infinity`, which no caller expects.
 */
async function codesChecked(installed: Installed, email: string, secret: Uint8Array, cookies: Record<string, string>): Promise<{ password: string; codes: number }> {
  const first = await signIn(installed.env, email, GATE_PASSWORD, { cookies });
  const wait = { status: REFUSALS.signin_wait.status, code: "signin_wait" };
  if (first.status !== 200) {
    expect(await refused(first), "the password step's refusal").toEqual(wait);
    return { password: wait.code, codes: 0 };
  }
  const jar = jarFrom(first, cookies);
  for (let codes = 1; codes <= 2 * EMAIL_FREE_FAILURES; codes += 1) {
    const tried = await post(installed.env, SECOND_STEP_PATH, { method: "code", code: await wrongCodeLive(secret) }, { cookies: jar });
    const outcome = await refused(tried);
    if (outcome.code === "second_step_code_wrong") continue;
    expect(outcome, `the reply to code ${codes}`).toEqual(wait);
    return { password: "right", codes };
  }
  return { password: "right", codes: Infinity };
}

/** A sign-in counted with this marker and not completed, as while its password is being checked: its ticket. */
function ticketWith(installed: Installed, email: string, marker: Record<string, string>): Promise<string> {
  return runInDurableObject(installed.stub, async (instance: Installation) => (await instance.signIn.attempt({ email, address: "unknown", cookies: marker }, Date.now())).ticket);
}

/**
 * A sign-in with this marker waiting for its second step while two-step is off, as one left from before
 * two-step was turned off is: the browser's cookies. A `two_step` row is there only for the first step.
 */
async function pendingWith(who: GateBrowser, marker: Record<string, string>): Promise<Record<string, string>> {
  await twoStepRowFor(who.installed, who.accountId);
  const first = await signIn(who.installed.env, who.email, GATE_PASSWORD, { cookies: marker });
  expect(first.status, "the first step").toBe(200);
  await exec(who.installed, `DELETE FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, who.accountId);
  return jarFrom(first, marker);
}

/** The marker identifiers the account's tickets and pending second steps hold, in order. Compared as text or counted, never shown. */
async function markersUnderWay(installed: Installed, accountId: string): Promise<SqlStorageValue[]> {
  const held = [
    ...(await rows(installed, `SELECT marker_id FROM ${TICKETS_TABLE} WHERE user_id = ? ORDER BY ticket`, accountId)),
    ...(await rows(installed, `SELECT marker_id FROM ${PENDING_TABLE} WHERE user_id = ? ORDER BY token_hash`, accountId)),
  ];
  return held.map((row) => row.marker_id!);
}

const heldCount = (markers: SqlStorageValue[]) => ({ rows: markers.length, withMarker: markers.filter((marker) => marker !== null).length });

describe("browser markers when two-step is turned on (D-21)", { timeout: 600_000 }, () => {
  for (const owed of [true, false]) {
    const what = owed ? "owed" : "not owed";
    const slug = owed ? "owed" : "free";
    /** Ann with two-step on, and Tess signed in with her password, owing set-up or not. */
    const cast = async (name: string) => {
      const ann = await annOf(`${name}-${slug}`);
      const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
      return { installed: ann.installed, tess, owe: () => setEveryone(ann.installed, owed) };
    };
    const confirmWith = async (tess: GateBrowser, setupId: string, code: string) =>
      post(tess.installed.env, TWO_STEP_CONFIRM_PATH, { accountId: tess.accountId, setupId, code }, { cookies: tess.cookies });
    const liveCode = (secret: Uint8Array) => totpAt(secret, stepAt(Date.now()));

    it(`Markers collected with the password alone, ${what}: each skips the email's wait before the confirm; after it none does, so none buys a guess at the code, and the confirming browser's fresh marker still skips the wait`, async () => {
      const { installed, tess, owe } = await cast("markers");
      const collected: Record<string, string>[] = [];
      for (let n = 0; n < 3; n += 1) collected.push(markerOf(await signedIn(installed.env, tess.email, GATE_PASSWORD)));
      const before = [...collected, markerOf(tess.cookies)];
      expect(new Set(before.map(markerValueOf)).size, "different markers").toBe(4);
      await owe();
      // The control: with the email waiting, each of them skips the wait.
      await emailWaits(installed, tess.email);
      for (const marker of before) expect(await attempted(installed, tess.email, marker), "a marker before the confirm").toBe("counted");
      expect(await floorsOf(installed)).toEqual([]);

      const started = await startedByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
      const response = await confirmWith(tess, started.setupId, await liveCode(started.secret));
      expect(response.status, "the confirm").toBe(200);
      const fresh = markerOf(jarFrom(response, tess.cookies));

      // Without a marker: the codes a password buys, then the wait, for the password too.
      const bought = { password: "right", codes: EMAIL_FREE_FAILURES - 1 };
      expect(await codesChecked(installed, tess.email, started.secret, {})).toEqual(bought);
      await longWait(installed);
      const none = { password: "signin_wait", codes: 0 };
      expect(await codesChecked(installed, tess.email, started.secret, {})).toEqual(none);
      for (const marker of before) expect(await codesChecked(installed, tess.email, started.secret, marker), "a marker from before the confirm").toEqual(none);
      // The fresh one skips the wait, so the refusals above are the floor's.
      expect(await codesChecked(installed, tess.email, started.secret, fresh), "the fresh marker").toEqual(bought);

      // The floor is Tess's alone, and the fresh marker is issued at it, under an identifier of its own.
      const floors = await floorsOf(installed);
      expect(floors.map((row) => row.account_id)).toEqual([tess.accountId]);
      expect(issuedAt(fresh)).toBe(Number(floors[0]!.not_before));
      const markerIds = [...before, fresh].map((marker) => markerValueOf(marker).split(".")[2]);
      expect(new Set(markerIds).size, "different marker identifiers").toBe(5);
    });

    it(`A refused confirm, ${what}: a wrong code, an expired set-up and a replaced one each set no cookie, leave the marker floor and the sign-ins under way as they were, and leave the earlier markers skipping the wait`, async () => {
      const { installed, tess, owe } = await cast("markers-refused");
      const other = markerOf(await signedIn(installed.env, tess.email, GATE_PASSWORD));
      // A ticket and a pending second step under way, each holding the other browser's marker.
      await pendingWith(tess, other);
      await ticketWith(installed, tess.email, other);
      const underWay = await markersUnderWay(installed, tess.accountId);
      expect(heldCount(underWay)).toEqual({ rows: 2, withMarker: 2 });
      await owe();
      // An old floor, so "unchanged" is seen on a row as well.
      await runInDurableObject(installed.stub, (instance: Installation) => void instance.signIn.setMarkerFloor(tess.accountId, 1));
      const refusedAs = async (code: string, response: Response) => {
        expect(setCookiesOf(response).length, `${code}: cookies set`).toBe(0);
        expect((await answer(response)).code).toBe(code);
        expect(await floorsOf(installed), code).toEqual([{ account_id: tess.accountId, not_before: 1 }]);
        expect(JSON.stringify(await markersUnderWay(installed, tess.accountId)) === JSON.stringify(underWay), `${code}: the markers under way as they were`).toBe(true);
      };
      const first = await startedByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
      await refusedAs("two_step_code_wrong", await confirmWith(tess, first.setupId, await wrongCodeLive(first.secret)));
      await exec(installed, `UPDATE ${TWO_STEP_SETUPS_TABLE} SET expires_at = ? WHERE account_id = ?`, Date.now() - 1, tess.accountId);
      await refusedAs("two_step_setup_expired", await confirmWith(tess, first.setupId, await liveCode(first.secret)));
      const replaced = await startedByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
      await startedByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
      await refusedAs("two_step_setup_expired", await confirmWith(tess, replaced.setupId, await liveCode(replaced.secret)));

      await emailWaits(installed, tess.email);
      for (const marker of [other, markerOf(tess.cookies)]) expect(await attempted(installed, tess.email, marker), "an earlier marker").toBe("counted");
    });

    it(`A floor already higher than the confirm's time, ${what}: it is kept, and the marker answered is issued at it, so it still skips the wait`, async () => {
      const { installed, tess, owe } = await cast("markers-higher");
      await owe();
      const higher = Date.now() + 60 * 60_000;
      await runInDurableObject(installed.stub, (instance: Installation) => void instance.signIn.setMarkerFloor(tess.accountId, higher));
      const response = await confirmedBy(installed, tess.cookies);
      expect(response.status, "the confirm").toBe(200);
      const fresh = markerOf(jarFrom(response, tess.cookies));
      expect(await floorsOf(installed)).toEqual([{ account_id: tess.accountId, not_before: higher }]);
      expect(issuedAt(fresh)).toBe(higher);
      await emailWaits(installed, tess.email);
      expect(await attempted(installed, tess.email, markerOf(tess.cookies)), "the marker from before").toBe("signin_wait");
      expect(await attempted(installed, tess.email, fresh), "the fresh marker").toBe("counted");
    });

    it(`A confirm whose step fails after the floor is set, ${what}: the floor, the sessions, two-step, the sign-ins under way and the earlier markers are as they were`, async () => {
      const { installed, tess, owe } = await cast("markers-rollback");
      const other = markerOf(await signedIn(installed.env, tess.email, GATE_PASSWORD));
      await pendingWith(tess, other);
      await ticketWith(installed, tess.email, other);
      const underWay = await markersUnderWay(installed, tess.accountId);
      expect(heldCount(underWay)).toEqual({ rows: 2, withMarker: 2 });
      await owe();
      const started = await startedByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
      // The floor's own write goes through, then the step throws.
      const written = await runInDurableObject(installed.stub, async (instance: Installation) => {
        const { signIn } = instance;
        const original = signIn.setMarkerFloor.bind(signIn);
        let calls = 0;
        signIn.setMarkerFloor = (accountId, at) => {
          original(accountId, at);
          calls += 1;
          throw new Error("made to fail after the floor");
        };
        try {
          const gate = gateInputFor("twoStepConfirm", tess.cookies, { account: tess.accountId });
          const { DEPLOYMENT_KEY: deploymentKey } = installed.env;
          const input = { gate, setupId: started.setupId, code: await liveCode(started.secret), deploymentKey };
          const failed = await instance.twoStep.confirmTwoStep(input, ["twoStepConfirm"], Date.now()).then(
            () => false,
            () => true,
          );
          return { calls, failed };
        } finally {
          signIn.setMarkerFloor = original;
        }
      });
      expect(written).toEqual({ calls: 1, failed: true });
      expect(JSON.stringify(await markersUnderWay(installed, tess.accountId)) === JSON.stringify(underWay), "the markers under way as they were").toBe(true);
      expect(await floorsOf(installed)).toEqual([]);
      expect(await rows(installed, `SELECT 1 FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, tess.accountId)).toHaveLength(0);
      expect(await rows(installed, `SELECT 1 FROM ${SESSIONS_TABLE} WHERE user_id = ?`, tess.accountId)).toHaveLength(2);
      await emailWaits(installed, tess.email);
      expect(await attempted(installed, tess.email, markerOf(tess.cookies)), "the marker from before").toBe("counted");
    });

    it(`Confirms at once, ${what}: of three sent together exactly one turns two-step on, and only it sets cookies`, async () => {
      const { installed, tess, owe } = await cast("markers-at-once");
      await owe();
      const started = await startedByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
      const code = await liveCode(started.secret);
      const replies = await Promise.all([1, 2, 3].map(() => confirmWith(tess, started.setupId, code)));
      const won = replies.filter((reply) => reply.status === 200);
      expect(won).toHaveLength(1);
      expect(setCookiesOf(won[0]!).length, "the winner's cookies").toBe(owed ? 2 : 1);
      for (const reply of replies.filter((other) => other.status !== 200)) {
        expect(setCookiesOf(reply).length, "a refused confirm's cookies").toBe(0);
        // Refused by the step it lost to, or, once an owed confirm replaced the token, by the gate.
        expect(["two_step_already_on", ...(owed ? ["not_signed_in"] : [])]).toContain((await answer(reply)).code);
      }
      const floors = await floorsOf(installed);
      expect(floors).toHaveLength(1);
      expect(issuedAt(jarFrom(won[0]!, tess.cookies))).toBe(Number(floors[0]!.not_before));
      expect(ofKind(await entriesOf(installed), "two_step_on")).toHaveLength(1);
    });
  }

  it("Sign-ins under way across a confirm that was not owed: a ticket and a pending second step, each holding a different earlier marker, both go on without it, and their wrong codes count against the email together: 5 are checked in all, not 4 for each marker", async () => {
    const ann = await annOf("markers-under-way");
    const { installed } = ann;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const [a, b] = [markerOf(await signedIn(installed.env, tess.email, GATE_PASSWORD)), markerOf(await signedIn(installed.env, tess.email, GATE_PASSWORD))];
    const pending = await pendingWith(tess, a);
    const ticket = await ticketWith(installed, tess.email, b);
    const before = await markersUnderWay(installed, tess.accountId);
    expect(heldCount(before)).toEqual({ rows: 2, withMarker: 2 });
    expect(before[0] === before[1], "the same marker").toBe(false);

    const on = await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    expect(heldCount(await markersUnderWay(installed, tess.accountId))).toEqual({ rows: 2, withMarker: 0 });

    // The ticket's password turns out right: the sign-in goes on to its second step.
    const completed = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.complete(ticket, "success", Date.now()));
    if (completed.kind !== "pending") throw new Error("The ticket did not go on to a second step.");
    const fromTicket = { [pendingCookieName(completed.identifier)]: completed.pendingToken };
    const tried = async (cookies: Record<string, string>) =>
      (await answer(await post(installed.env, SECOND_STEP_PATH, { method: "code", code: await wrongCodeLive(on.secret) }, { cookies }))).code;
    // Turn about. The set-up's right password cleared the email's count, the two first steps' failures
    // with it, so the email has all 5 of its free failures left: the fifth code is checked and starts the
    // wait, and the sixth is refused unchecked. (Without a sign-in under way it is 4: the first step of
    // the sign-in that follows the confirm is itself one of the 5.)
    const replies: (string | undefined)[] = [];
    for (let n = 0; n < 3; n += 1) replies.push(await tried(pending), await tried(fromTicket));
    expect(replies).toEqual([...Array<string>(4).fill("second_step_code_wrong"), "signin_wait", "signin_wait"]);
    expect(await rows(installed, `SELECT failures FROM ${EMAIL_FAILURES_TABLE}`), "the email's count: the codes checked").toEqual([{ failures: EMAIL_FREE_FAILURES }]);
    // Each marker's own count stays at its first step's one failure.
    expect(await rows(installed, `SELECT failures FROM ${MARKER_FAILURES_TABLE}`), "the markers' counts").toEqual([{ failures: 1 }, { failures: 1 }]);
  });

  it("Honest sign-ins under way across a confirm that was not owed: the pending second step completes with a code from the app and the ticket with a recovery code, each browser getting a new marker", async () => {
    const ann = await annOf("markers-honest");
    const { installed } = ann;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    const [a, b] = [markerOf(await signedIn(installed.env, tess.email, GATE_PASSWORD)), markerOf(await signedIn(installed.env, tess.email, GATE_PASSWORD))];
    const pending = await pendingWith(tess, a);
    const ticket = await ticketWith(installed, tess.email, b);
    const on = await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    const completed = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.complete(ticket, "success", Date.now()));
    if (completed.kind !== "pending") throw new Error("The ticket did not go on to a second step.");
    const fromTicket = { ...b, [pendingCookieName(completed.identifier)]: completed.pendingToken };

    const withCode = await post(installed.env, SECOND_STEP_PATH, { method: "code", code: await on.codes.next() }, { cookies: pending });
    expect(withCode.status, "the pending second step").toBe(200);
    const withRecovery = await post(installed.env, SECOND_STEP_PATH, { method: "recovery", code: on.recoveryCodes[0]! }, { cookies: fromTicket });
    expect(withRecovery.status, "the ticket's second step").toBe(200);
    const markerIdOf = (cookies: Record<string, string>) => markerValueOf(cookies).split(".")[2];
    for (const [old, jar] of [[a, jarFrom(withCode, pending)], [b, jarFrom(withRecovery, fromTicket)]] as const) {
      expect(await sessionOf(installed, jar)).toMatchObject({ signedIn: true });
      expect(markerIdOf(jar) === markerIdOf(old), "the old marker's identifier").toBe(false);
    }
  });
});

describe("turning off while required for everyone (criterion 7)", { timeout: 600_000 }, () => {
  it("Turn off refused: with the setting on and the flag off, the turn_off check and twoStepTurnOff are refused two_step_required before the password is counted", async () => {
    const ann = await annOf("turn-off");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    await turnedOnByRoutes(ann.installed.env, tess.cookies, GATE_PASSWORD);
    // A ticket made before the setting was turned on.
    const gate = gateInputFor("twoStepTurnOff", tess.cookies, { account: tess.accountId });
    const ticket = await runInDurableObject(ann.installed.stub, async (instance: Installation) =>
      (await instance.twoStep.accountCheck({ gate, address: "unknown", purpose: "turn_off" }, ["twoStepTurnOff"], Date.now())).ticket,
    );
    await setEveryone(ann.installed, true);
    const failuresBefore = await failureState(ann.installed);
    for (const password of [GATE_PASSWORD, runtimePassword()]) {
      expect(await refused(await post(ann.installed.env, TWO_STEP_TURN_OFF_PATH, { accountId: tess.accountId, password }, { cookies: tess.cookies }))).toEqual({ status: 409, code: "two_step_required" });
    }
    const check = await runInDurableObject(ann.installed.stub, async (instance: Installation) => {
      try {
        await instance.twoStep.accountCheck({ gate, address: "unknown", purpose: "turn_off" }, ["twoStepTurnOff"], Date.now());
        return "counted";
      } catch (error) {
        return (error as { code?: string }).code ?? "thrown";
      }
    });
    expect(check).toBe("two_step_required");
    const completion = await runInDurableObject(ann.installed.stub, async (instance: Installation) => {
      try {
        await instance.twoStep.turnOffTwoStep({ gate, ticket, outcome: "success" }, ["twoStepTurnOff"], Date.now());
        return "turned off";
      } catch (error) {
        return (error as { code?: string }).code ?? "thrown";
      }
    });
    expect(completion).toBe("two_step_required");
    expect(await failuresChanged(ann.installed, failuresBefore)).toEqual([]);
    // A count, so a failure prints no ticket.
    expect((await rows(ann.installed, `SELECT ticket FROM ${ACCOUNT_CHECK_TICKETS_TABLE} WHERE ticket = ?`, await hashTicket(ticket))).length, "the ticket's rows").toBe(1);
    expect(await rows(ann.installed, `SELECT 1 FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, tess.accountId)).toHaveLength(1);
    const [{ n: codes }] = (await rows(ann.installed, `SELECT COUNT(*) AS n FROM ${RECOVERY_CODES_TABLE} WHERE account_id = ?`, tess.accountId)) as [{ n: number }];
    expect(Number(codes)).toBe(10);
    expect(await stateOf(ann.installed, tess.cookies)).toMatchObject({ enabled: true, required: true });
  });
});

describe("an administrator's reset under the setting (criterion 8)", { timeout: 600_000 }, () => {
  it("Reset under the setting: succeeds; the account's open session is confined from its next request; its next sign-in is confined and offers nothing", async () => {
    const ann = await annOf("reset");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    await turnedOnByRoutes(ann.installed.env, tess.cookies, GATE_PASSWORD);
    await setEveryone(ann.installed, true);
    expect((await get(ann.installed.env, ROUTES.projects.path, { cookies: tess.cookies })).status).toBe(200);
    const done = await answer(await post(ann.installed.env, ROUTES.accountTwoStepReset.path, { accountId: ann.accountId, userId: tess.accountId }, { cookies: ann.cookies }));
    expect(done.status, JSON.stringify(done)).toBe(200);
    expect(accountDetailReply.safeParse(done.body).success).toBe(true);
    expect(done.body).toMatchObject({ twoStep: false, twoStepRequired: false, twoStepRequiredEffective: true, requireTwoStepForEveryone: true });
    expect(await refused(await get(ann.installed.env, ROUTES.projects.path, { cookies: tess.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    const signed = await signIn(ann.installed.env, tess.email, GATE_PASSWORD);
    expect(signed.status).toBe(200);
    expect(await signed.json()).toEqual({ name: "Tess Standard", accountId: expect.any(String) });
    expect(await sessionOf(ann.installed, jarFrom(signed))).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
  });
});

describe("a reset under the setting while the key cannot be used (SCRUM-321)", { timeout: 600_000 }, () => {
  it("is refused for the key, writing nothing; the setting turned off without a key, the reset goes through and confines nobody", async () => {
    const ann = await annOf("reset-key");
    const { installed } = ann;
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Standard" });
    await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    await setEveryone(installed, true);
    const noKey = { ...installed.env, DEPLOYMENT_KEY: undefined } as unknown as Env;
    const input = { accountId: ann.accountId, userId: tess.accountId };
    const reset = async () => answer(await post(noKey, ROUTES.accountTwoStepReset.path, input, { cookies: ann.cookies }));
    expect(await reset()).toMatchObject({ status: 503, code: "deployment_key_mismatch" });
    expect(await stateOf(installed, tess.cookies)).toMatchObject({ enabled: true });

    const { signIn: group } = (await (await get(noKey, ROUTES.settings.path, { cookies: ann.cookies })).json()) as { signIn: Record<string, unknown> };
    const { version, sessionIdleMinutes, invitationDays, standardUsersCreate } = group;
    const off = await post(noKey, ROUTES.settingsSignIn.path, { accountId: ann.accountId, version, sessionIdleMinutes, invitationDays, standardUsersCreate, requireTwoStep: false }, { cookies: ann.cookies });
    expect(off.status, await off.clone().text()).toBe(200);
    expect(await reset()).toMatchObject({ status: 200, body: { twoStep: false, twoStepRequiredEffective: false } });
    expect(await sessionOf(installed, tess.cookies)).toMatchObject({ signedIn: true, twoStepSetupRequired: false });
  });
});

describe("recovery under the setting (D-6; criterion 13)", { timeout: 600_000 }, () => {
  it("Recovery under the setting: the setting is unchanged, the recovered administrator's sign-in is confined, and no offer is answered", async () => {
    const ann = await gateAdministrator("two-step-everyone-recovery", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    await turnedOnByRoutes(ann.installed.env, ann.cookies, GATE_PASSWORD);
    await setEveryone(ann.installed, true);
    const { code, target } = await recoveryFor(ann.installed, ann.email);
    const password = runtimePassword();
    const used = await post(target, ROUTES.adminRecoveryUse.path, { code, password });
    expect(used.status, await used.clone().text()).toBe(200);
    expect(await storedSetting(ann.installed)).toBe(true);
    expect(await offerOf(ann.installed, ann.accountId)).toBe(0);
    const signed = await signIn(ann.installed.env, ann.email, password);
    expect(signed.status).toBe(200);
    expect(await signed.json()).toEqual({ name: "Ann Admin", accountId: expect.any(String) });
    const jar = jarFrom(signed);
    expect(await sessionOf(ann.installed, jar)).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
    for (const path of [ROUTES.settings.path, ROUTES.accounts.path]) {
      expect(await refused(await get(ann.installed.env, path, { cookies: jar })), path).toEqual({ status: 403, code: "two_step_setup_required" });
    }
  });
});

describe("turning the setting off (D-9; criterion 12)", { timeout: 600_000 }, () => {
  it("Turning off: an account without its own flag is admitted from its next request and its set-up under way still confirms; an account with its flag stays confined", async () => {
    const ann = await annOf("turning-off");
    const amy = await gateAccountOn(ann.installed, { email: "amy@acme.test", name: "Amy Account" });
    const ben = await gateAccountOn(ann.installed, { email: "ben@acme.test", name: "Ben Flagged" });
    await setFlag(ann.installed, ben.accountId, true);
    await setEveryone(ann.installed, true);
    for (const who of [amy, ben]) expect(await refused(await get(ann.installed.env, ROUTES.projects.path, { cookies: who.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    // Amy is mid set-up.
    const started = await startedByRoutes(ann.installed.env, amy.cookies, GATE_PASSWORD);

    await setEveryone(ann.installed, false);
    expect((await get(ann.installed.env, ROUTES.projects.path, { cookies: amy.cookies })).status).toBe(200);
    expect(await sessionOf(ann.installed, amy.cookies)).toMatchObject({ twoStepSetupRequired: false });
    expect(await refused(await get(ann.installed.env, ROUTES.projects.path, { cookies: ben.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(await sessionOf(ann.installed, ben.cookies)).toMatchObject({ twoStepSetupRequired: true });
    // Amy's set-up under way still confirms.
    const confirmed = await post(ann.installed.env, TWO_STEP_CONFIRM_PATH, { accountId: amy.accountId, setupId: started.setupId, code: await totpAt(started.secret, stepAt(Date.now())) }, { cookies: amy.cookies });
    expect(confirmed.status, await confirmed.clone().text()).toBe(200);
    expect(await stateOf(ann.installed, amy.cookies)).toMatchObject({ enabled: true, required: false });
  });
});

describe("the Users read and the detail (D-3, D-13; supports criterion 5)", { timeout: 600_000 }, () => {
  it("Users read fields: with the setting on every account and live invitation is required in effect, requireTwoStepForEveryone is true, and twoStepRequired keeps the account's own flag", async () => {
    const ann = await annOf("users-read");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const dee = await gateAccountOn(ann.installed, { email: "dee@acme.test", name: "Dee Deactivated" });
    const deactivated = await post(ann.installed.env, ROUTES.accountDeactivate.path, { accountId: ann.accountId, userId: dee.accountId, version: 1 }, { cookies: ann.cookies });
    expect(deactivated.status, await deactivated.clone().text()).toBe(200);
    const invited = await post(ann.installed.env, ROUTES.invite.path, { accountId: ann.accountId, email: "ivy@acme.test", name: "Ivy Invited", role: "standard" }, { cookies: ann.cookies });
    expect(invited.status, await invited.clone().text()).toBe(200);

    const off = await usersRead(ann);
    expect(off.requireTwoStepForEveryone).toBe(false);
    for (const account of off.accounts) expect(account.twoStepRequiredEffective, account.id).toBe(false);
    expect(off.invitations.map((invitation) => invitation.twoStepRequiredEffective)).toEqual([false]);

    await setEveryone(ann.installed, true);
    const on = await usersRead(ann);
    expect(on.requireTwoStepForEveryone).toBe(true);
    expect(on.accounts).toHaveLength(3);
    for (const account of on.accounts) expect(account, account.id).toMatchObject({ twoStepRequired: false, twoStepRequiredEffective: true });
    expect(on.accounts.find((account) => account.id === ann.accountId)).toMatchObject({ twoStep: true });
    expect(on.accounts.find((account) => account.id === dee.accountId)).toMatchObject({ active: false, twoStep: false });
    expect(on.invitations.map((invitation) => invitation.twoStepRequiredEffective)).toEqual([true]);
    for (const id of [tess.accountId, dee.accountId, ann.accountId]) {
      expect(await detailOf(ann, id), id).toMatchObject({ twoStepRequired: false, twoStepRequiredEffective: true, requireTwoStepForEveryone: true });
    }
  });
});
