import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { describeEntry, type ActivityEntry } from "../shared/activity";
import { INVITATION_TTL_MS } from "../shared/invitation";
import { REFUSALS } from "../shared/refusal";
import { ROUTE_LIST, ROUTES } from "../shared/routes";
import { settingsSignInReply, type SettingsSignInReply } from "../shared/settings";
import { SESSION_MAX_AGE_MS } from "../shared/signin";
import type { Installation } from "../server/installation/Installation";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { INSTALLATION_SETTINGS_TABLE } from "../server/installation/settingsStore";
import { SESSION_DETAILS_TABLE, SESSIONS_DEACTIVATED_TABLE, SESSIONS_TABLE } from "../server/installation/signInStore";
import {
  gateAccountOn,
  gateAdministrator,
  GATE_PASSWORD,
  get,
  post,
  readSession,
  refusalOf,
  signedIn,
  type GateBrowser,
  type Installed,
} from "./signin-helpers";

// The Sign-in group's save (story 1.15, spec 3; D-2, D-5, D-6, D-7, D-11, D-12, D-13): the
// administrator-only POST that sets the session period, the invitation life and whether standard
// users may create projects, given the group's version. Checked in D-2's order inside the gate's step:
// the version (`settings_changed`), then whether anything changed (no change: `changes: []`, no version
// raise, no entry, no session deleted); otherwise the row is written, the group's version raised and
// one `setting_changed` entry written per changed value. The period applies to every live-session check
// at its next request (D-5); a lengthened period first ends, in the same step, every session already
// ended under the old one. The invitation life is read when an invitation is issued (D-6). Owns
// criteria 5, 6, 7, 14 and 15; supports 2, 8, 11 and 12. Every name and address is made up for the
// test; no cookie value, token or link secret is printed.

const PATH = ROUTES.settingsSignIn.path;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DEFAULTS = { sessionIdleMinutes: 1440, invitationDays: 7, standardUsersCreate: false };
/** Story 1.16 (spec 1, D-2): the stored group also answers whether two-step verification is required for everyone, off here. */
const EVERYONE_OFF = { requireTwoStep: false };

type Answer = { status: number; code?: string; field?: string; body?: SettingsSignInReply };

async function answer(response: Response): Promise<Answer> {
  if (response.status === 200) {
    const body = (await response.json()) as SettingsSignInReply;
    expect(settingsSignInReply.safeParse(body).success).toBe(true);
    return { status: 200, body };
  }
  const error = await refusalOf(response, []);
  return { status: response.status, code: error.code, ...(error.field === undefined ? {} : { field: error.field }) };
}

function save(who: GateBrowser, body: Record<string, unknown>, cookies = who.cookies): Promise<Response> {
  return post(who.installed.env, PATH, { accountId: who.accountId, ...body }, { cookies });
}

async function saveOk(who: GateBrowser, body: Record<string, unknown>): Promise<SettingsSignInReply> {
  const reply = await answer(await save(who, body));
  expect(reply.status, JSON.stringify(reply)).toBe(200);
  return reply.body!;
}

/** The three groups' versions as stored (1 with no row). */
function versions(installed: Installed): Promise<{ installation: number; signIn: number; maps: number }> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const row = state.storage.sql
      .exec<{ installation_version: number; sign_in_version: number; maps_version: number }>(
        `SELECT installation_version, sign_in_version, maps_version FROM ${INSTALLATION_SETTINGS_TABLE} WHERE id = 1`,
      )
      .toArray()[0];
    return { installation: row?.installation_version ?? 1, signIn: row?.sign_in_version ?? 1, maps: row?.maps_version ?? 1 };
  });
}

/** The Sign-in group as the settings read answers it. */
function stored(installed: Installed) {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.settings.read().signIn);
}

/** Every table of the object (but the platform's) with every row, as text, for "nothing written". */
function snapshot(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const sql = state.storage.sql;
    const tables = sql
      .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name`)
      .toArray()
      .map((row) => row.name);
    return JSON.stringify(tables.map((table) => [table, sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray()]));
  });
}

/** The log as the read answers it, newest first. */
function entriesOf(installed: Installed): Promise<ActivityEntry[]> {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
}

/** The `setting_changed` entries, oldest first. */
async function settingEntries(installed: Installed): Promise<ActivityEntry[]> {
  return (await entriesOf(installed)).filter((entry) => entry.kind === "setting_changed").reverse();
}

const words = (entry: ActivityEntry) => describeEntry(entry, (iso) => iso);

/** Sets the last use of every session of the account. */
function lastUsedAt(installed: Installed, accountId: string, at: number): Promise<void> {
  return runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET last_used_at = ? WHERE user_id = ?`, at, accountId));
}

/** How many sessions (and their details rows) the account has stored, live or not. */
function storedSessions(installed: Installed, accountId: string): Promise<{ sessions: number; details: number }> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const sql = state.storage.sql;
    return {
      sessions: sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE} WHERE user_id = ?`, accountId).one().n,
      details: sql
        .exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${SESSION_DETAILS_TABLE} d JOIN ${SESSIONS_TABLE} s ON s.token_hash = d.token_hash WHERE s.user_id = ?`, accountId)
        .one().n,
    };
  });
}

/** Every details row, for "deleted with its details" (no orphan left behind). */
function orphanDetails(installed: Installed): Promise<number> {
  return runInDurableObject(installed.stub, (_instance, state) =>
    state.storage.sql
      .exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${SESSION_DETAILS_TABLE} d WHERE NOT EXISTS (SELECT 1 FROM ${SESSIONS_TABLE} s WHERE s.token_hash = d.token_hash)`)
      .one().n,
  );
}

/** Whether the session read answers signed in for these cookies. */
async function signedInNow(who: GateBrowser, cookies = who.cookies): Promise<boolean> {
  return ((await (await readSession(who.installed.env, { cookies })).json()) as { signedIn: boolean }).signedIn;
}

/** A gated read (My account, person only): its status and code. */
async function gatedRead(who: GateBrowser, cookies = who.cookies): Promise<{ status: number; code?: string; sessions?: number }> {
  const response = await get(who.installed.env, ROUTES.account.path, { cookies });
  if (response.status === 200) return { status: 200, sessions: ((await response.json()) as { sessions: unknown[] }).sessions.length };
  return { status: response.status, code: (await refusalOf(response, [])).code };
}

/** A counted use (the page's ping): 200 when the session was live, else its refusal's code. */
async function use(who: GateBrowser, cookies = who.cookies): Promise<number | string> {
  const response = await post(who.installed.env, ROUTES.sessionUse.path, {}, { cookies });
  return response.status === 200 ? 200 : (await refusalOf(response, [])).code;
}

/** The session read at a chosen deciding time, in the object. */
function signedInAt(who: GateBrowser, at: number): Promise<boolean> {
  return runInDurableObject(who.installed.stub, async (instance: Installation) => (await instance.signIn.sessionInfo(who.cookies, at)).signedIn);
}

describe("the route (D-2)", () => {
  it("is the administrator-only POST, binding the page's account and counting as use, with wording.md's summary", () => {
    const route = ROUTES.settingsSignIn;
    expect([route.id, route.method, route.path, route.class]).toEqual(["settingsSignIn", "POST", "/api/v1/settings/sign-in", "administratorOnly"]);
    expect(route.bindsAccount).toBe(true);
    expect(route.countsAsUse).toBe(true);
    expect(route.summary).toBe(
      // Story 1.16 (spec 2, D-12): the summary names the group's fourth value.
      "Saves the session period, the invitation life, whether standard users may create projects and whether two-step verification is required for everyone, given the group's version; answers the group as stored and what changed.",
    );
    expect(ROUTE_LIST.filter((candidate) => candidate.path === PATH).map((candidate) => candidate.id)).toEqual(["settingsSignIn"]);
  });
});

describe("saving (criterion 5; D-5, D-6, D-7, D-11)", { timeout: 120_000 }, () => {
  it("Group values (criterion 5): 480 minutes, 14 days and creation on are stored, the version becomes 2, three entries are written and the read answers them", async () => {
    const admin = await gateAdministrator("settings-sign-in:values");
    const reply = await saveOk(admin, { version: 1, sessionIdleMinutes: 480, invitationDays: 14, standardUsersCreate: true });
    expect(reply).toEqual({
      signIn: { version: 2, sessionIdleMinutes: 480, invitationDays: 14, standardUsersCreate: true, ...EVERYONE_OFF },
      changes: [
        { setting: "session_idle_minutes", from: 1440, to: 480 },
        { setting: "invitation_days", from: 7, to: 14 },
        { setting: "standard_users_create", from: false, to: true },
      ],
    });
    expect(await stored(admin.installed)).toEqual({ version: 2, sessionIdleMinutes: 480, invitationDays: 14, standardUsersCreate: true, ...EVERYONE_OFF });
    // The settings read answers them (supporting criterion 8: the creation value stored).
    const read = await get(admin.installed.env, ROUTES.settings.path, { cookies: admin.cookies });
    expect(((await read.json()) as { signIn: unknown }).signIn).toEqual({ version: 2, sessionIdleMinutes: 480, invitationDays: 14, standardUsersCreate: true, ...EVERYONE_OFF });
    const entries = await settingEntries(admin.installed);
    expect(entries.map((entry) => entry.detail)).toEqual([
      { setting: "session_idle_minutes", from: 1440, to: 480, viaAdministration: true },
      { setting: "invitation_days", from: 7, to: 14, viaAdministration: true },
      { setting: "standard_users_create", from: false, to: true, viaAdministration: true },
    ]);
    for (const entry of entries) expect(entry.actor).toEqual({ kind: "account", id: admin.accountId, name: admin.name, email: admin.email, via: null });
    expect(entries.map((entry) => words(entry).detail)).toEqual([
      "Session period: from 1 day to 8 hours.",
      "Invitation life: from 7 days to 14 days.",
      "Project creation by standard users: from Not allowed to Allowed.",
    ]);
  });

  it("One value: only the changed value is answered and logged, and a later save raises the version again", async () => {
    const admin = await gateAdministrator("settings-sign-in:one");
    const reply = await saveOk(admin, { version: 1, ...DEFAULTS, invitationDays: 2 });
    expect(reply.changes).toEqual([{ setting: "invitation_days", from: 7, to: 2 }]);
    const again = await saveOk(admin, { version: 2, ...DEFAULTS, invitationDays: 2, standardUsersCreate: true });
    expect(again).toEqual({
      signIn: { version: 3, sessionIdleMinutes: 1440, invitationDays: 2, standardUsersCreate: true, ...EVERYONE_OFF },
      changes: [{ setting: "standard_users_create", from: false, to: true }],
    });
    expect((await settingEntries(admin.installed)).map((entry) => (entry.detail as { setting: string }).setting)).toEqual(["invitation_days", "standard_users_create"]);
  });

  it("Other group untouched: a Sign-in save leaves installation_version and maps_version at 1", async () => {
    const admin = await gateAdministrator("settings-sign-in:other-group");
    await saveOk(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 90 });
    expect(await versions(admin.installed)).toEqual({ installation: 1, signIn: 2, maps: 1 });
    const read = await runInDurableObject(admin.installed.stub, (instance: Installation) => instance.settings.read());
    expect(read.installation.version).toBe(1);
    expect(read.maps.version).toBe(1);
  });
});

describe("no change and stale (D-2, D-12)", { timeout: 120_000 }, () => {
  it("No change: the stored values on version 1 answer changes [] and version 1, write no entry, no row, and delete no session", async () => {
    const admin = await gateAdministrator("settings-sign-in:no-change");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    // A session already ended under 1 day and not yet pruned.
    await lastUsedAt(admin.installed, sam.accountId, Date.now() - 30 * HOUR);
    const entriesBefore = (await entriesOf(admin.installed)).length;
    const reply = await saveOk(admin, { version: 1, ...DEFAULTS });
    expect(reply).toEqual({ signIn: { version: 1, ...DEFAULTS, ...EVERYONE_OFF }, changes: [] });
    expect((await entriesOf(admin.installed)).length).toBe(entriesBefore);
    const rows = await runInDurableObject(admin.installed.stub, (_instance, state) =>
      state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${INSTALLATION_SETTINGS_TABLE}`).one().n,
    );
    expect(rows).toBe(0);
    expect((await storedSessions(admin.installed, sam.accountId)).sessions).toBe(1);
  });

  it("No change after a save: the stored values on the new version answer changes [] and keep the version", async () => {
    const admin = await gateAdministrator("settings-sign-in:no-change-later");
    await saveOk(admin, { version: 1, sessionIdleMinutes: 480, invitationDays: 14, standardUsersCreate: true });
    const entriesBefore = (await entriesOf(admin.installed)).length;
    const reply = await saveOk(admin, { version: 2, sessionIdleMinutes: 480, invitationDays: 14, standardUsersCreate: true });
    expect(reply).toEqual({ signIn: { version: 2, sessionIdleMinutes: 480, invitationDays: 14, standardUsersCreate: true, ...EVERYONE_OFF }, changes: [] });
    expect((await entriesOf(admin.installed)).length).toBe(entriesBefore);
  });

  it("Stale: an old version is refused settings_changed, nothing written, no entry", async () => {
    const admin = await gateAdministrator("settings-sign-in:stale");
    await saveOk(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 480 });
    const before = await snapshot(admin.installed);
    const entries = (await entriesOf(admin.installed)).length;
    const reply = await answer(await save(admin, { version: 1, sessionIdleMinutes: 60, invitationDays: 2, standardUsersCreate: true }));
    expect(reply).toEqual({ status: REFUSALS.settings_changed.status, code: "settings_changed" });
    expect(await stored(admin.installed)).toEqual({ version: 2, ...DEFAULTS, ...EVERYONE_OFF, sessionIdleMinutes: 480 });
    expect((await entriesOf(admin.installed)).length).toBe(entries);
    // Only the route's recorded use may differ; the settings row is unchanged.
    const pick = (text: string) => JSON.parse(text).filter(([table]: [string]) => table === INSTALLATION_SETTINGS_TABLE);
    expect(pick(await snapshot(admin.installed))).toEqual(pick(before));
  });

  it("Stale, ahead: version 5 when 1 is stored is refused settings_changed, nothing written", async () => {
    const admin = await gateAdministrator("settings-sign-in:stale-ahead");
    const reply = await answer(await save(admin, { version: 5, ...DEFAULTS, invitationDays: 2 }));
    expect(reply).toEqual({ status: REFUSALS.settings_changed.status, code: "settings_changed" });
    expect(await versions(admin.installed)).toEqual({ installation: 1, signIn: 1, maps: 1 });
    expect(await settingEntries(admin.installed)).toEqual([]);
  });

  it("Stale and no change: the stored values on an old version are refused settings_changed", async () => {
    const admin = await gateAdministrator("settings-sign-in:stale-no-change");
    await saveOk(admin, { version: 1, ...DEFAULTS, invitationDays: 2 });
    const reply = await answer(await save(admin, { version: 1, ...DEFAULTS, invitationDays: 2 }));
    expect(reply).toEqual({ status: REFUSALS.settings_changed.status, code: "settings_changed" });
  });

  it("Stale lengthening: an old version's longer period is refused and deletes no session", async () => {
    const admin = await gateAdministrator("settings-sign-in:stale-longer");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    await saveOk(admin, { version: 1, ...DEFAULTS, invitationDays: 2 });
    await lastUsedAt(admin.installed, sam.accountId, Date.now() - 30 * HOUR);
    const reply = await answer(await save(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 4320 }));
    expect(reply).toEqual({ status: REFUSALS.settings_changed.status, code: "settings_changed" });
    expect((await storedSessions(admin.installed, sam.accountId)).sessions).toBe(1);
  });
});

describe("bounds (criteria 14, 15; D-13)", { timeout: 120_000 }, () => {
  it("Period bounds (criterion 14): 14 and 43,201 minutes are refused invalid_input on sessionIdleMinutes; 15 and 43,200 are accepted", async () => {
    const admin = await gateAdministrator("settings-sign-in:period-bounds");
    for (const sessionIdleMinutes of [14, 43_201, 0, -15]) {
      const reply = await answer(await save(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes }));
      expect(reply, String(sessionIdleMinutes)).toEqual({ status: REFUSALS.invalid_input.status, code: "invalid_input", field: "sessionIdleMinutes" });
    }
    expect(await settingEntries(admin.installed)).toEqual([]);
    expect((await saveOk(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 15 })).signIn.sessionIdleMinutes).toBe(15);
    expect((await saveOk(admin, { version: 2, ...DEFAULTS, sessionIdleMinutes: 43_200 })).signIn.sessionIdleMinutes).toBe(43_200);
    expect(await stored(admin.installed)).toEqual({ version: 3, ...DEFAULTS, ...EVERYONE_OFF, sessionIdleMinutes: 43_200 });
  });

  it("Invitation bounds (criterion 15): 0, 31 and 1.5 days are refused invalid_input on invitationDays; 1 and 30 are accepted", async () => {
    const admin = await gateAdministrator("settings-sign-in:invitation-bounds");
    for (const invitationDays of [0, 31, 1.5, "7"]) {
      const reply = await answer(await save(admin, { version: 1, ...DEFAULTS, invitationDays }));
      expect(reply, String(invitationDays)).toEqual({ status: REFUSALS.invalid_input.status, code: "invalid_input", field: "invitationDays" });
    }
    expect(await settingEntries(admin.installed)).toEqual([]);
    expect((await saveOk(admin, { version: 1, ...DEFAULTS, invitationDays: 1 })).signIn.invitationDays).toBe(1);
    expect((await saveOk(admin, { version: 2, ...DEFAULTS, invitationDays: 30 })).signIn.invitationDays).toBe(30);
  });

  it("Not whole: a period of 90.5 minutes, null and text are refused invalid_input on sessionIdleMinutes, nothing written", async () => {
    const admin = await gateAdministrator("settings-sign-in:not-whole");
    for (const sessionIdleMinutes of [90.5, null, "90"]) {
      const reply = await answer(await save(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes }));
      expect(reply, String(sessionIdleMinutes)).toEqual({ status: REFUSALS.invalid_input.status, code: "invalid_input", field: "sessionIdleMinutes" });
    }
    expect(await versions(admin.installed)).toEqual({ installation: 1, signIn: 1, maps: 1 });
  });

  it("Creation flag: a value other than true or false is refused invalid_input on standardUsersCreate", async () => {
    const admin = await gateAdministrator("settings-sign-in:flag");
    for (const standardUsersCreate of [1, "true", null]) {
      const reply = await answer(await save(admin, { version: 1, ...DEFAULTS, standardUsersCreate }));
      expect(reply, String(standardUsersCreate)).toEqual({ status: REFUSALS.invalid_input.status, code: "invalid_input", field: "standardUsersCreate" });
    }
  });
});

describe("access (D-2)", { timeout: 120_000 }, () => {
  it("Standard user: a standard account's save is refused administrator_only, nothing written", async () => {
    const admin = await gateAdministrator("settings-sign-in:standard");
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const reply = await answer(await save(standard, { version: 1, ...DEFAULTS, standardUsersCreate: true }));
    expect(reply).toEqual({ status: REFUSALS.administrator_only.status, code: "administrator_only" });
    expect(await stored(admin.installed)).toEqual({ version: 1, ...DEFAULTS, ...EVERYONE_OFF });
    expect(await settingEntries(admin.installed)).toEqual([]);
  });

  it("Other account's page: an accountId of another account is refused account_changed, nothing written", async () => {
    const admin = await gateAdministrator("settings-sign-in:other-page");
    const other = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Admin", role: "administrator" });
    const response = await post(admin.installed.env, PATH, { accountId: other.accountId, version: 1, ...DEFAULTS, invitationDays: 2 }, { cookies: admin.cookies });
    expect(await answer(response)).toEqual({ status: REFUSALS.account_changed.status, code: "account_changed" });
    expect(await stored(admin.installed)).toEqual({ version: 1, ...DEFAULTS, ...EVERYONE_OFF });
  });

  it("Signed out: a save without a session is refused not_signed_in", async () => {
    const admin = await gateAdministrator("settings-sign-in:signed-out");
    const reply = await answer(await save(admin, { version: 1, ...DEFAULTS, invitationDays: 2 }, {}));
    expect(reply).toEqual({ status: REFUSALS.not_signed_in.status, code: "not_signed_in" });
    expect(await stored(admin.installed)).toEqual({ version: 1, ...DEFAULTS, ...EVERYONE_OFF });
  });
});

describe("the session period at each session's next request (criterion 6; D-5)", { timeout: 120_000 }, () => {
  it("Shorter period: a session last used 2 hours ago ends at its next session read, gated read and use once the period is 60 minutes; one used 10 minutes ago stays live", async () => {
    const admin = await gateAdministrator("settings-sign-in:shorter");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const lee = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Standard" });
    await lastUsedAt(admin.installed, sam.accountId, Date.now() - 2 * HOUR);
    await lastUsedAt(admin.installed, lee.accountId, Date.now() - 10 * MINUTE);
    // Under the default 1 day both are live.
    expect(await signedInAt(sam, Date.now())).toBe(true);
    expect(await signedInAt(lee, Date.now())).toBe(true);
    await saveOk(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 60 });
    // Shortening deletes nothing: the session ends by the condition at its next request.
    expect((await storedSessions(admin.installed, sam.accountId)).sessions).toBe(1);
    expect(await signedInNow(sam)).toBe(false);
    expect(await gatedRead(sam)).toEqual({ status: REFUSALS.not_signed_in.status, code: "not_signed_in" });
    expect(await use(sam)).toBe("not_signed_in");
    expect(await signedInNow(lee)).toBe(true);
    expect((await gatedRead(lee)).status).toBe(200);
    expect(await use(lee)).toBe(200);
  });

  it("Longer period: a session last used 30 hours ago stays ended (deleted by the save, with its details); one used 20 hours ago stays live until 3 days after its last use", async () => {
    const admin = await gateAdministrator("settings-sign-in:longer");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const lee = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Standard" });
    const leeLastUse = Date.now() - 20 * HOUR;
    await lastUsedAt(admin.installed, sam.accountId, Date.now() - 30 * HOUR);
    await lastUsedAt(admin.installed, lee.accountId, leeLastUse);
    expect(await storedSessions(admin.installed, sam.accountId)).toEqual({ sessions: 1, details: 1 });
    await saveOk(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 3 * 1440 });
    // Deleted in the save's step, with its details row: nothing for 3 days to revive.
    expect(await storedSessions(admin.installed, sam.accountId)).toEqual({ sessions: 0, details: 0 });
    expect(await orphanDetails(admin.installed)).toBe(0);
    expect(await signedInNow(sam)).toBe(false);
    expect(await gatedRead(sam)).toEqual({ status: REFUSALS.not_signed_in.status, code: "not_signed_in" });
    expect(await use(sam)).toBe("not_signed_in");
    // Lee's session, unused since, lives until 3 days after its last use.
    expect(await signedInAt(lee, leeLastUse + 3 * DAY - 1)).toBe(true);
    expect(await signedInAt(lee, leeLastUse + 3 * DAY)).toBe(false);
    expect(await signedInNow(lee)).toBe(true);
    // The administrator's own session, used by the save, stays.
    expect(await signedInNow(admin)).toBe(true);
  });

  it("Shorter then longer: with a period of 60 minutes, a session last used 2 hours ago stays ended after the period becomes 1 day (deleted by the save, using the stored 60 minutes, not the default); one used 30 minutes ago stays live", async () => {
    const admin = await gateAdministrator("settings-sign-in:shorter-then-longer");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const lee = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Standard" });
    await saveOk(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 60 });
    await lastUsedAt(admin.installed, sam.accountId, Date.now() - 2 * HOUR);
    await lastUsedAt(admin.installed, lee.accountId, Date.now() - 30 * MINUTE);
    expect(await signedInNow(sam)).toBe(false);
    await saveOk(admin, { version: 2, ...DEFAULTS, sessionIdleMinutes: 1440 });
    expect(await storedSessions(admin.installed, sam.accountId)).toEqual({ sessions: 0, details: 0 });
    expect(await signedInNow(sam)).toBe(false);
    expect(await gatedRead(sam)).toEqual({ status: REFUSALS.not_signed_in.status, code: "not_signed_in" });
    expect(await storedSessions(admin.installed, lee.accountId)).toEqual({ sessions: 1, details: 1 });
    expect(await signedInNow(lee)).toBe(true);
  });

  it("endIdleSessions' cutoff: a session last used exactly at the cutoff is deleted with its details; one used 1 ms after it is kept; it answers 1", async () => {
    const admin = await gateAdministrator("settings-sign-in:cutoff");
    const cutoff = Date.now() - HOUR;
    const hashes = ["a".repeat(64), "b".repeat(64)];
    const result = await runInDurableObject(admin.installed.stub, (instance: Installation, state) => {
      const sql = state.storage.sql;
      hashes.forEach((hash, n) => {
        sql.exec(
          `INSERT INTO ${SESSIONS_TABLE} (token_hash, user_id, signed_in_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
          hash,
          admin.accountId,
          cutoff - DAY,
          cutoff + n,
          cutoff - DAY + SESSION_MAX_AGE_MS,
        );
        sql.exec(`INSERT INTO ${SESSION_DETAILS_TABLE} (token_hash, device, address, city, country) VALUES (?, NULL, NULL, NULL, NULL)`, hash);
      });
      const ended = instance.signIn.endIdleSessions(cutoff);
      const left = (table: string) =>
        sql
          .exec<{ token_hash: string }>(`SELECT token_hash FROM ${table} WHERE token_hash IN (?, ?) ORDER BY token_hash`, ...hashes)
          .toArray()
          .map((row) => row.token_hash);
      return { ended, sessions: left(SESSIONS_TABLE), details: left(SESSION_DETAILS_TABLE) };
    });
    expect(result).toEqual({ ended: 1, sessions: [hashes[1]], details: [hashes[1]] });
  });

  it("Gate and list agree: after the period changes, the gate, the session read and the session list count the same sessions live", async () => {
    const admin = await gateAdministrator("settings-sign-in:agree");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const second: GateBrowser = { ...sam, cookies: await signedIn(admin.installed.env, sam.email, GATE_PASSWORD) };
    // Both of Sam's sessions last used 2 hours ago, then the second used now.
    await lastUsedAt(admin.installed, sam.accountId, Date.now() - 2 * HOUR);
    expect(await use(second)).toBe(200);
    expect((await gatedRead(second)).sessions).toBe(2);
    await saveOk(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 60 });
    // The list (from the live session) shows one; the gate and the session read refuse the other.
    expect((await gatedRead(second)).sessions).toBe(1);
    expect(await gatedRead(sam)).toEqual({ status: REFUSALS.not_signed_in.status, code: "not_signed_in" });
    expect(await signedInNow(sam)).toBe(false);
    expect(await signedInNow(second)).toBe(true);
    // Sign-out-others counts only the live one: the entry says no other session was live.
    const response = await post(admin.installed.env, ROUTES.signOutOthers.path, { accountId: sam.accountId }, { cookies: second.cookies });
    expect(response.status).toBe(200);
    const elsewhere = (await entriesOf(admin.installed)).find((entry) => entry.kind === "signed_out_elsewhere");
    expect(elsewhere?.detail).toEqual({ sessionsEnded: false });
  });

  it("Deactivation: with a period of 2 hours, a session used 1 hour ago is kept until at most 2 hours after its last use, and one used 3 hours ago is not counted live", async () => {
    const admin = await gateAdministrator("settings-sign-in:deactivation");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const pat = await gateAccountOn(admin.installed, { email: "pat@acme.test", name: "Pat Standard" });
    const samLastUse = Date.now() - HOUR;
    await lastUsedAt(admin.installed, sam.accountId, samLastUse);
    await lastUsedAt(admin.installed, pat.accountId, Date.now() - 3 * HOUR);
    await saveOk(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 120 });
    const versionOf = (userId: string) =>
      runInDurableObject(admin.installed.stub, (_instance, state) =>
        state.storage.sql.exec<{ version: number }>(`SELECT version FROM ${USERS_TABLE} WHERE id = ?`, userId).one().version,
      );
    for (const who of [sam, pat]) {
      const response = await post(
        admin.installed.env,
        ROUTES.accountDeactivate.path,
        { accountId: admin.accountId, userId: who.accountId, version: await versionOf(who.accountId) },
        { cookies: admin.cookies },
      );
      expect(response.status, who.name).toBe(200);
    }
    const kept = await runInDurableObject(admin.installed.stub, (_instance, state) =>
      state.storage.sql.exec<{ user_id: string; until: number }>(`SELECT user_id, until FROM ${SESSIONS_DEACTIVATED_TABLE}`).toArray(),
    );
    expect(kept.map((row) => row.user_id)).toEqual([sam.accountId]);
    expect(kept[0]!.until).toBe(samLastUse + 2 * HOUR);
    const deactivated = (await entriesOf(admin.installed)).filter((entry) => entry.kind === "account_deactivated");
    const detailOf = (accountId: string) => deactivated.find((entry) => entry.subject?.id === accountId)!;
    expect(detailOf(sam.accountId).detail).toMatchObject({ sessionsEnded: true });
    expect(words(detailOf(sam.accountId)).detail).toContain("Every session ended.");
    // Pat's session, live under the default 1 day, was already ended under 2 hours: not counted.
    expect(detailOf(pat.accountId).detail).toMatchObject({ sessionsEnded: false });
    expect(words(detailOf(pat.accountId)).detail).not.toContain("Every session ended.");
    expect(await gatedRead(sam)).toEqual({ status: REFUSALS.access_changed.status, code: "access_changed" });
    expect(await gatedRead(pat)).toEqual({ status: REFUSALS.not_signed_in.status, code: "not_signed_in" });
  });

  it("Prune: with a period of 2 hours, a session idle 3 hours is pruned at the next prune", async () => {
    const admin = await gateAdministrator("settings-sign-in:prune");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    await lastUsedAt(admin.installed, sam.accountId, Date.now() - 3 * HOUR);
    await saveOk(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 120 });
    expect((await storedSessions(admin.installed, sam.accountId)).sessions).toBe(1);
    // A sign-in prunes.
    await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Standard" });
    expect(await storedSessions(admin.installed, sam.accountId)).toEqual({ sessions: 0, details: 0 });
    expect(await signedInNow(admin)).toBe(true);
  });

  it("30-day limit (CA-47): with a period of 30 days, a session signed in 30 days ago and used a minute ago is ended", async () => {
    const admin = await gateAdministrator("settings-sign-in:thirty-days");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    await saveOk(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 43_200 });
    const signedInAtTime = Date.now() - SESSION_MAX_AGE_MS - 1000;
    await runInDurableObject(admin.installed.stub, (_instance, state) =>
      void state.storage.sql.exec(
        `UPDATE ${SESSIONS_TABLE} SET signed_in_at = ?, expires_at = ?, last_used_at = ? WHERE user_id = ?`,
        signedInAtTime,
        signedInAtTime + SESSION_MAX_AGE_MS,
        Date.now() - MINUTE,
        sam.accountId,
      ),
    );
    expect(await signedInNow(sam)).toBe(false);
    expect(await gatedRead(sam)).toEqual({ status: REFUSALS.not_signed_in.status, code: "not_signed_in" });
  });
});

describe("the invitation life (criterion 7; D-6)", { timeout: 120_000 }, () => {
  function invite(admin: GateBrowser, email: string) {
    return post(admin.installed.env, ROUTES.invite.path, { accountId: admin.accountId, email, name: "Robin Field", role: "standard" }, { cookies: admin.cookies });
  }

  function lifeOf(installed: Installed, email: string): Promise<{ issued_at: number; expires_at: number }> {
    return runInDurableObject(installed.stub, (_instance, state) =>
      state.storage.sql.exec<{ issued_at: number; expires_at: number }>(`SELECT issued_at, expires_at FROM ${INVITATIONS_TABLE} WHERE email = ?`, email).one(),
    );
  }

  it("Invitation life (criterion 7): one issued at 7 days keeps its expiry after the life is set to 2; one issued afterwards expires 2 days after issue", async () => {
    const admin = await gateAdministrator("settings-sign-in:invitation-life");
    expect((await invite(admin, "robin@acme.test")).status).toBe(200);
    const first = await lifeOf(admin.installed, "robin@acme.test");
    expect(first.expires_at - first.issued_at).toBe(INVITATION_TTL_MS);
    await saveOk(admin, { version: 1, ...DEFAULTS, invitationDays: 2 });
    expect((await invite(admin, "kim@acme.test")).status).toBe(200);
    const second = await lifeOf(admin.installed, "kim@acme.test");
    expect(second.expires_at - second.issued_at).toBe(2 * DAY);
    expect(await lifeOf(admin.installed, "robin@acme.test")).toEqual(first);
  });
});
