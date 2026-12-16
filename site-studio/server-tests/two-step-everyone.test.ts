import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ADMIN_RECOVERY_CODE_LENGTH } from "../shared/adminRecovery";
import { checkInput, isGatedClass, ROUTE_LIST, ROUTES, sessionReply, twoStepStateReply, type RouteDeclaration } from "../shared/routes";
import { accountDetailReply, accountsReply } from "../shared/accounts";
import type { ActivityEntry } from "../shared/activity";
import { settingsReadReply } from "../shared/settings";
import { normaliseSetupCode } from "../shared/setup";
import { stepAt, totpAt } from "../server/auth/totp";
import { sha256Hex } from "../server/auth/session";
import { toBase64 } from "../server/auth/password";
import type { Env } from "../server/env";
import { adminRecoveryAttemptInput, adminRecoveryUseInput } from "../server/installation/adminRecoveryStore";
import { SETUP_ONLY_ROUTES } from "../server/installation/gate";
import type { Installation } from "../server/installation/Installation";
import { INSTALLATION_SETTINGS_TABLE } from "../server/installation/settingsStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { ADDRESS_FAILURES_TABLE, EMAIL_FAILURES_TABLE, MARKER_FAILURES_TABLE, SESSIONS_TABLE } from "../server/installation/signInStore";
import { ACCOUNT_CHECK_TICKETS_TABLE, RECOVERY_CODES_TABLE, TWO_STEP_TABLE } from "../server/installation/twoStepStore";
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

/** The sign-in failure counts, as text, for "counted nothing". */
async function failureState(installed: Installed): Promise<string> {
  return JSON.stringify([
    await rows(installed, `SELECT * FROM ${EMAIL_FAILURES_TABLE} ORDER BY email_key`),
    await rows(installed, `SELECT * FROM ${MARKER_FAILURES_TABLE} ORDER BY marker_id`),
    await rows(installed, `SELECT * FROM ${ADDRESS_FAILURES_TABLE}`),
  ]);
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
    twoStepState: {},
    twoStepStart: { password: GATE_PASSWORD },
    twoStepConfirm: { setupId: randomCode().slice(0, 32), code },
    twoStepTurnOff: { password: GATE_PASSWORD },
    twoStepRecoveryCodes: { password: GATE_PASSWORD, code },
    projects: {},
    projectCreate: { accountId, name: "Head office" },
    project: { id: projectId },
    allProjects: {},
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
    activity: {},
    settings: {},
    settingsInstallation: { accountId, version: 1, installationName: "Acme Security", publicAddress: ORIGIN },
    settingsSignIn: { accountId, version: 1, sessionIdleMinutes: 1440, invitationDays: 7, standardUsersCreate: false },
    settingsMaps: { accountId, version: 1, googleMapsKey: null },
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
      expect(await answer(await sent(cora, route, input)), route.id).toEqual({ status: 403, code: "two_step_setup_required" });
    }
    expect(await failureState(ann.installed)).toBe(failuresBefore);
    for (const id of SETUP_ONLY_ROUTES) {
      const route = ROUTE_LIST.find((candidate) => candidate.id === id)!;
      const outcome = await answer(await sent(cora, route, inputs[id]!));
      expect(outcome.code, id).not.toBe("two_step_setup_required");
      expect(outcome.status, id).not.toBe(500);
      expect(outcome.code, id).not.toBe("internal_error");
    }
    // A confined administrator cannot reach Settings or Users (criterion 13).
    for (const route of ["settings", "settingsSignIn", "accounts"]) expect(await decided(cora, route), route).toBe("two_step_setup_required");
    expect(await storedSetting(ann.installed)).toBe(true);
  });

  it("A session open before the save: its next gated request is refused, its session read says so, and it is still signed in", async () => {
    const ann = await annOf("open-before");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    expect((await get(ann.installed.env, ROUTES.projects.path, { cookies: tess.cookies })).status).toBe(200);
    const [{ n: before }] = (await rows(ann.installed, `SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE} WHERE user_id = ?`, tess.accountId)) as [{ n: number }];
    await setEveryone(ann.installed, true);
    expect(await answer(await get(ann.installed.env, ROUTES.projects.path, { cookies: tess.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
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
    expect(await signed.json()).toEqual({ name: "Tess Standard" });
    expect(await offerOf(ann.installed, tess.accountId)).toBe(0);
    const jar = jarFrom(signed);
    expect(await sessionOf(ann.installed, jar)).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
    expect(await answer(await get(ann.installed.env, ROUTES.account.path, { cookies: jar }))).toEqual({ status: 403, code: "two_step_setup_required" });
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
    expect(await answer(await get(ann.installed.env, ROUTES.projects.path, { cookies: jar }))).toEqual({ status: 403, code: "two_step_setup_required" });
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

/** Starts a set-up and confirms it, answering the confirm's reply as it came. */
async function confirmedBy(installed: Installed, cookies: Record<string, string>): Promise<Response> {
  const started = await startedByRoutes(installed.env, cookies, GATE_PASSWORD);
  return post(installed.env, TWO_STEP_CONFIRM_PATH, { setupId: started.setupId, code: await totpAt(started.secret, stepAt(Date.now())) }, { cookies });
}

describe("other sessions and the confirming one's token when owed set-up is completed (D-19, extended 2026-12-16; criterion 14a)", { timeout: 600_000 }, () => {
  for (const source of ["the setting", "the account's own flag"] as const) {
    const bySetting = source === "the setting";
    const owe = (installed: Installed, accountId: string) => (bySetting ? setEveryone(installed, true) : setFlag(installed, accountId, true));

    it(`Other sessions end, New token, owed by ${source}: the confirm ends the account's other sessions, gives the confirming one a new token in the cookie alone, and logs signed_out_elsewhere beside two_step_on`, async () => {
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
      // One cookie is set: the session's, with the attributes a sign-in gives it.
      const set = setCookiesOf(response);
      expect(set).toHaveLength(1);
      const atSignIn = setCookiesOf(signedInY).find((cookie) => cookie.name === set[0]!.name);
      expect(set[0]!.attributes).toEqual(atSignIn!.attributes);
      // The body holds the recovery codes and nothing else.
      expect(Object.keys(JSON.parse(text) as object)).toEqual(["recoveryCodes"]);
      for (const value of [fresh, old]) expect(text.includes(value), "a token in the reply body").toBe(false);

      // The new token is admitted; the old one opens nothing.
      expect((await get(ann.installed.env, ROUTES.projects.path, { cookies: jar })).status).toBe(200);
      expect(await sessionOf(ann.installed, jar)).toMatchObject({ signedIn: true, twoStepSetupRequired: false });
      expect(await answer(await get(ann.installed.env, ROUTES.projects.path, { cookies: tess.cookies }))).toEqual({ status: 401, code: "not_signed_in" });
      expect(await sessionOf(ann.installed, tess.cookies)).toMatchObject({ signedIn: false });
      // Y is signed out.
      expect(await answer(await get(ann.installed.env, ROUTES.projects.path, { cookies: second }))).toEqual({ status: 401, code: "not_signed_in" });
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
      for (const value of [fresh, old, await sha256Hex(fresh), await sha256Hex(old)]) expect(log.includes(value), "a token in the log").toBe(false);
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

  it("an account that did not owe set-up keeps its token and its other sessions when it turns two-step on: no cookie set, two_step_on the only entry", async () => {
    const ann = await annOf("others-kept");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const second = await signedIn(ann.installed.env, tess.email, GATE_PASSWORD);
    const response = await confirmedBy(ann.installed, tess.cookies);
    expect(response.status).toBe(200);
    expect(setCookiesOf(response)).toHaveLength(0);
    for (const cookies of [tess.cookies, second]) {
      expect((await get(ann.installed.env, ROUTES.projects.path, { cookies })).status).toBe(200);
      expect(await sessionOf(ann.installed, cookies)).toMatchObject({ signedIn: true, twoStepSetupRequired: false });
    }
    const entries = await entriesOf(ann.installed);
    expect(ofKind(entries, "two_step_on")).toHaveLength(1);
    expect(ofKind(entries, "signed_out_elsewhere")).toEqual([]);
  });

  it("Owed midway: set-up started while not owed, the setting turned on before the code is sent; the confirm's own step decides, so the other session ends and the token is new", async () => {
    const ann = await annOf("others-midway");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const second = await signedIn(ann.installed.env, tess.email, GATE_PASSWORD);
    const started = await startedByRoutes(ann.installed.env, tess.cookies, GATE_PASSWORD);
    await setEveryone(ann.installed, true);
    const response = await post(ann.installed.env, TWO_STEP_CONFIRM_PATH, { setupId: started.setupId, code: await totpAt(started.secret, stepAt(Date.now())) }, { cookies: tess.cookies });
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
    const before = await sessions();
    expect(before).toHaveLength(2);
    const response = await post(ann.installed.env, TWO_STEP_CONFIRM_PATH, { setupId: started.setupId, code: await wrongCodeLive(started.secret) }, { cookies: tess.cookies });
    expect(setCookiesOf(response)).toHaveLength(0);
    expect((await answer(response)).code).toBe("two_step_code_wrong");
    expect(await sessions()).toEqual(before);
    for (const cookies of [tess.cookies, second]) expect(await sessionOf(ann.installed, cookies)).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
    const entries = await entriesOf(ann.installed);
    expect(ofKind(entries, "two_step_on")).toEqual([]);
    expect(ofKind(entries, "signed_out_elsewhere")).toEqual([]);
  });
});

describe("turning off while required for everyone (criterion 7)", { timeout: 600_000 }, () => {
  it("Turn off refused: with the setting on and the flag off, the turn_off check and twoStepTurnOff are refused two_step_required before the password is counted", async () => {
    const ann = await annOf("turn-off");
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    await turnedOnByRoutes(ann.installed.env, tess.cookies, GATE_PASSWORD);
    // A ticket made before the setting was turned on.
    const gate = gateInputFor("twoStepTurnOff", tess.cookies);
    const ticket = await runInDurableObject(ann.installed.stub, async (instance: Installation) =>
      (await instance.twoStep.accountCheck({ gate, address: "unknown", purpose: "turn_off" }, ["twoStepTurnOff"], Date.now())).ticket,
    );
    await setEveryone(ann.installed, true);
    const failuresBefore = await failureState(ann.installed);
    for (const password of [GATE_PASSWORD, runtimePassword()]) {
      expect(await answer(await post(ann.installed.env, TWO_STEP_TURN_OFF_PATH, { password }, { cookies: tess.cookies }))).toEqual({ status: 409, code: "two_step_required" });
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
    expect(await failureState(ann.installed)).toBe(failuresBefore);
    expect(await rows(ann.installed, `SELECT ticket FROM ${ACCOUNT_CHECK_TICKETS_TABLE} WHERE ticket = ?`, ticket)).toHaveLength(1);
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
    expect(await answer(await get(ann.installed.env, ROUTES.projects.path, { cookies: tess.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    const signed = await signIn(ann.installed.env, tess.email, GATE_PASSWORD);
    expect(signed.status).toBe(200);
    expect(await signed.json()).toEqual({ name: "Tess Standard" });
    expect(await sessionOf(ann.installed, jarFrom(signed))).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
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
    expect(await signed.json()).toEqual({ name: "Ann Admin" });
    const jar = jarFrom(signed);
    expect(await sessionOf(ann.installed, jar)).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
    for (const path of [ROUTES.settings.path, ROUTES.accounts.path]) {
      expect(await answer(await get(ann.installed.env, path, { cookies: jar })), path).toEqual({ status: 403, code: "two_step_setup_required" });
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
    for (const who of [amy, ben]) expect(await answer(await get(ann.installed.env, ROUTES.projects.path, { cookies: who.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    // Amy is mid set-up.
    const started = await startedByRoutes(ann.installed.env, amy.cookies, GATE_PASSWORD);

    await setEveryone(ann.installed, false);
    expect((await get(ann.installed.env, ROUTES.projects.path, { cookies: amy.cookies })).status).toBe(200);
    expect(await sessionOf(ann.installed, amy.cookies)).toMatchObject({ twoStepSetupRequired: false });
    expect(await answer(await get(ann.installed.env, ROUTES.projects.path, { cookies: ben.cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect(await sessionOf(ann.installed, ben.cookies)).toMatchObject({ twoStepSetupRequired: true });
    // Amy's set-up under way still confirms.
    const confirmed = await post(ann.installed.env, TWO_STEP_CONFIRM_PATH, { setupId: started.setupId, code: await totpAt(started.secret, stepAt(Date.now())) }, { cookies: amy.cookies });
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
