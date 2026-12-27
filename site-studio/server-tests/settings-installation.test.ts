import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { describeEntry, type ActivityEntry } from "../shared/activity";
import { REFUSALS } from "../shared/refusal";
import { ROUTE_LIST, ROUTES } from "../shared/routes";
import { settingsInstallationReply, type SettingsInstallationReply } from "../shared/settings";
import type { Installation } from "../server/installation/Installation";
import { SETTINGS_TABLE } from "../server/installation/setupStore";
import { INSTALLATION_SETTINGS_TABLE } from "../server/installation/settingsStore";
import { IDENTITY_TABLE } from "../server/installation/signInStore";
import { gateAccountOn, gateAdministrator, ORIGIN, post, readSession, refusalOf, type GateBrowser, type Installed } from "./signin-helpers";

// The Installation group's save (story 1.15, spec 2; D-2, D-3, D-4, D-11, D-12, D-13): the
// administrator-only POST that renames the installation and changes its public address, given the
// group's version. Checked in D-2's order inside the gate's step: the version (`settings_changed`),
// then the strict address rule for a changed address (D-4), then whether anything changed (no change:
// `changes: []`, no version raise, no entry); otherwise the `settings` row is updated, the group's
// version raised and one `setting_changed` entry written per changed value. Owns criterion 4;
// supports 2, 3, 11 and 12; takes deferred I3 (in part), I5, I6 and I16 (its entries). Every name and
// address is made up for the test; no secret, cookie value or link secret is printed.

const PATH = ROUTES.settingsInstallation.path;
const NAME = "Acme Security";
const NEW_ADDRESS = "https://survey.example.test";

type Answer = { status: number; code?: string; field?: string; body?: SettingsInstallationReply };

async function answer(response: Response, entered: string[] = []): Promise<Answer> {
  if (response.status === 200) {
    const body = (await response.json()) as SettingsInstallationReply;
    expect(settingsInstallationReply.safeParse(body).success).toBe(true);
    return { status: 200, body };
  }
  const error = await refusalOf(response, entered);
  return { status: response.status, code: error.code, ...(error.field === undefined ? {} : { field: error.field }) };
}

function save(who: GateBrowser, body: Record<string, unknown>, cookies = who.cookies): Promise<Response> {
  return post(who.installed.env, PATH, { accountId: who.accountId, ...body }, { cookies });
}

async function saveOk(who: GateBrowser, body: Record<string, unknown>): Promise<SettingsInstallationReply> {
  const reply = await answer(await save(who, body));
  expect(reply.status, JSON.stringify(reply)).toBe(200);
  return reply.body!;
}

/** The group as stored: the `settings` row's name and address and the group's version (1 with no row). */
function stored(installed: Installed): Promise<{ installationName: string; publicAddress: string; version: number }> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const sql = state.storage.sql;
    const row = sql.exec<{ installation_name: string; public_address: string }>(`SELECT installation_name, public_address FROM ${SETTINGS_TABLE} WHERE id = 1`).one();
    const versions = sql.exec<{ installation_version: number }>(`SELECT installation_version FROM ${INSTALLATION_SETTINGS_TABLE} WHERE id = 1`).toArray();
    return { installationName: row.installation_name, publicAddress: row.public_address, version: versions[0]?.installation_version ?? 1 };
  });
}

function setAddress(installed: Installed, address: string): Promise<void> {
  return runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${SETTINGS_TABLE} SET public_address = ? WHERE id = 1`, address));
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

describe("the route (D-2)", () => {
  it("is the administrator-only POST, binding the page's account and counting as use, with wording.md's summary", () => {
    const route = ROUTES.settingsInstallation;
    expect([route.id, route.method, route.path, route.class]).toEqual(["settingsInstallation", "POST", "/api/v1/settings/installation", "administratorOnly"]);
    expect(route.bindsAccount).toBe(true);
    expect(route.countsAsUse).toBe(true);
    expect(route.summary).toBe("Saves the installation's name and public address, given the group's version; answers the group as stored and what changed.");
    expect(ROUTE_LIST.filter((candidate) => candidate.path === PATH).map((candidate) => candidate.id)).toEqual(["settingsInstallation"]);
  });
});

describe("saving (D-3, D-4, D-11)", { timeout: 120_000 }, () => {
  it("Rename (criterion 3 support): a new name on version 1 is stored, the version becomes 2, one entry is written and the session read answers the new name", async () => {
    const admin = await gateAdministrator("settings-installation:rename");
    const reply = await saveOk(admin, { version: 1, installationName: "Acme Surveys", publicAddress: ORIGIN });
    expect(reply).toEqual({
      installation: { version: 2, installationName: "Acme Surveys", publicAddress: ORIGIN },
      changes: [{ setting: "installation_name", from: NAME, to: "Acme Surveys" }],
    });
    expect(await stored(admin.installed)).toEqual({ installationName: "Acme Surveys", publicAddress: ORIGIN, version: 2 });
    const entries = await settingEntries(admin.installed);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.actor).toEqual({ kind: "account", id: admin.accountId, name: admin.name, email: admin.email, via: null });
    expect(entries[0]!.detail).toEqual({ setting: "installation_name", from: NAME, to: "Acme Surveys", viaAdministration: true });
    expect(words(entries[0]!)).toMatchObject({ what: "Setting changed", detail: "Installation name: from Acme Security to Acme Surveys." });
    const session = (await (await readSession(admin.installed.env, { cookies: admin.cookies })).json()) as { signedIn: boolean; installationName: string };
    expect(session).toMatchObject({ signedIn: true, installationName: "Acme Surveys" });
  });

  it("New address (criterion 4): https://survey.example.test is stored, and an invitation issued afterwards starts with it", async () => {
    const admin = await gateAdministrator("settings-installation:address");
    const reply = await saveOk(admin, { version: 1, installationName: NAME, publicAddress: NEW_ADDRESS });
    expect(reply).toEqual({
      installation: { version: 2, installationName: NAME, publicAddress: NEW_ADDRESS },
      changes: [{ setting: "public_address", from: ORIGIN, to: NEW_ADDRESS }],
    });
    expect(await stored(admin.installed)).toEqual({ installationName: NAME, publicAddress: NEW_ADDRESS, version: 2 });
    const invited = await post(
      admin.installed.env,
      ROUTES.invite.path,
      { accountId: admin.accountId, email: "robin@acme.test", name: "Robin Field", role: "standard" },
      { cookies: admin.cookies },
    );
    expect(invited.status).toBe(200);
    const { link } = (await invited.json()) as { link: string };
    // Only whether the link starts with the address is compared, so its secret is never printed.
    expect(link.startsWith(`${NEW_ADDRESS}/invite#`)).toBe(true);
    const entries = await settingEntries(admin.installed);
    expect(entries.map((entry) => entry.detail)).toEqual([{ setting: "public_address", from: ORIGIN, to: NEW_ADDRESS, viaAdministration: true }]);
    expect(words(entries[0]!).detail).toBe(`Public address: from ${ORIGIN} to ${NEW_ADDRESS}.`);
  });

  it("Both: a name and an address answer one change list of two and write two entries, name first", async () => {
    const admin = await gateAdministrator("settings-installation:both");
    const reply = await saveOk(admin, { version: 1, installationName: "Acme Surveys", publicAddress: NEW_ADDRESS });
    expect(reply.changes).toEqual([
      { setting: "installation_name", from: NAME, to: "Acme Surveys" },
      { setting: "public_address", from: ORIGIN, to: NEW_ADDRESS },
    ]);
    expect(reply.installation.version).toBe(2);
    const entries = await settingEntries(admin.installed);
    expect(entries.map((entry) => (entry.detail as { setting: string }).setting)).toEqual(["installation_name", "public_address"]);
  });

  it("First save: inserts the settings row with the other groups' defaults and raises only installation_version", async () => {
    const admin = await gateAdministrator("settings-installation:first-row");
    await saveOk(admin, { version: 1, installationName: "Acme Surveys", publicAddress: ORIGIN });
    const read = await runInDurableObject(admin.installed.stub, (instance: Installation) => instance.settings.read());
    expect(read.installation.version).toBe(2);
    // Story 1.16 (spec 1, D-2): the first row carries the setting's default too.
    expect(read.signIn).toEqual({ version: 1, sessionIdleMinutes: 1440, invitationDays: 7, standardUsersCreate: false, requireTwoStep: false });
    expect(read.maps).toEqual({ version: 1, googleMapsKey: null });
    // A second save raises it again.
    const again = await saveOk(admin, { version: 2, installationName: "Acme Field", publicAddress: ORIGIN });
    expect(again.installation.version).toBe(3);
    expect((await runInDurableObject(admin.installed.stub, (instance: Installation) => instance.settings.read())).signIn.version).toBe(1);
  });

  it("Address forms: a trailing /, upper case, a default port and an international host name are each stored as the origin (punycode for the last)", async () => {
    const admin = await gateAdministrator("settings-installation:forms");
    const forms: [string, string][] = [
      ["https://survey.example.test/", "https://survey.example.test"],
      ["HTTPS://Survey.Example.test", "https://survey.example.test"],
      ["https://survey.example.test:443", "https://survey.example.test"],
      ["https://bücher.example", "https://xn--bcher-kva.example"],
    ];
    // Start each from another address, so each form is a change.
    let version = 1;
    for (const [sent, origin] of forms) {
      await setAddress(admin.installed, ORIGIN);
      const reply = await saveOk(admin, { version, installationName: NAME, publicAddress: sent });
      expect(reply.installation.publicAddress, sent).toBe(origin);
      expect((await stored(admin.installed)).publicAddress).toBe(origin);
      version = reply.installation.version;
    }
  });

  it("Loopback: http://localhost:8787 and http://127.0.0.1:8787 are accepted", async () => {
    const admin = await gateAdministrator("settings-installation:loopback");
    const first = await saveOk(admin, { version: 1, installationName: NAME, publicAddress: "http://localhost:8787" });
    expect(first.installation.publicAddress).toBe("http://localhost:8787");
    const second = await saveOk(admin, { version: 2, installationName: NAME, publicAddress: "http://127.0.0.1:8787" });
    expect(second.installation.publicAddress).toBe("http://127.0.0.1:8787");
  });

  it("Stored http: kept: a rename that sends set-up's http: address back unchanged is accepted, the address unchanged, one entry (the name)", async () => {
    const admin = await gateAdministrator("settings-installation:http-kept");
    await setAddress(admin.installed, "http://survey.example.test");
    const reply = await saveOk(admin, { version: 1, installationName: "Acme Surveys", publicAddress: "http://survey.example.test" });
    expect(reply).toEqual({
      installation: { version: 2, installationName: "Acme Surveys", publicAddress: "http://survey.example.test" },
      changes: [{ setting: "installation_name", from: NAME, to: "Acme Surveys" }],
    });
    expect((await settingEntries(admin.installed)).map((entry) => (entry.detail as { setting: string }).setting)).toEqual(["installation_name"]);
  });

  it("Stored http: corrected: changing it to https://survey.example.test is accepted, with one entry whose from is the http: address", async () => {
    const admin = await gateAdministrator("settings-installation:http-corrected");
    await setAddress(admin.installed, "http://survey.example.test");
    const reply = await saveOk(admin, { version: 1, installationName: NAME, publicAddress: NEW_ADDRESS });
    expect(reply.changes).toEqual([{ setting: "public_address", from: "http://survey.example.test", to: NEW_ADDRESS }]);
    expect((await settingEntries(admin.installed)).map((entry) => entry.detail)).toEqual([
      { setting: "public_address", from: "http://survey.example.test", to: NEW_ADDRESS, viaAdministration: true },
    ]);
  });
});

describe("no change (D-2; spec 1's B2 note)", { timeout: 120_000 }, () => {
  it("No change: the stored values on version 1 answer changes [] and version 1, and write nothing, not even the settings row", async () => {
    const admin = await gateAdministrator("settings-installation:no-change");
    const before = await snapshot(admin.installed);
    const entriesBefore = (await entriesOf(admin.installed)).length;
    const reply = await saveOk(admin, { version: 1, installationName: NAME, publicAddress: ORIGIN });
    expect(reply).toEqual({ installation: { version: 1, installationName: NAME, publicAddress: ORIGIN }, changes: [] });
    // No entry of any kind.
    expect((await entriesOf(admin.installed)).length).toBe(entriesBefore);
    expect(await settingEntries(admin.installed)).toEqual([]);
    // The use the route records is the only write: no settings row, no entry, no version.
    const after = await runInDurableObject(admin.installed.stub, (_instance, state) =>
      state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${INSTALLATION_SETTINGS_TABLE}`).one().n,
    );
    expect(after).toBe(0);
    expect(JSON.parse(before).find(([table]: [string]) => table === SETTINGS_TABLE)).toEqual(
      JSON.parse(await snapshot(admin.installed)).find(([table]: [string]) => table === SETTINGS_TABLE),
    );
  });

  it("No change, padded or other form: the stored name with spaces around it, the stored address with a trailing / or in upper case answer changes [] and write no entry", async () => {
    const admin = await gateAdministrator("settings-installation:no-change-forms");
    const entriesBefore = (await entriesOf(admin.installed)).length;
    for (const [installationName, publicAddress] of [
      [`  ${NAME}  `, ORIGIN],
      [NAME, `${ORIGIN}/`],
      [NAME, ORIGIN.toUpperCase()],
    ]) {
      const reply = await saveOk(admin, { version: 1, installationName, publicAddress });
      expect(reply, `${installationName}|${publicAddress}`).toEqual({ installation: { version: 1, installationName: NAME, publicAddress: ORIGIN }, changes: [] });
    }
    expect(await settingEntries(admin.installed)).toEqual([]);
    // No entry of any kind.
    expect((await entriesOf(admin.installed)).length).toBe(entriesBefore);
    expect(await stored(admin.installed)).toEqual({ installationName: NAME, publicAddress: ORIGIN, version: 1 });
  });

  it("No change after a save: the stored values on the new version answer changes [] and keep the version", async () => {
    const admin = await gateAdministrator("settings-installation:no-change-later");
    await saveOk(admin, { version: 1, installationName: "Acme Surveys", publicAddress: ORIGIN });
    const reply = await saveOk(admin, { version: 2, installationName: "Acme Surveys", publicAddress: ORIGIN });
    expect(reply).toEqual({ installation: { version: 2, installationName: "Acme Surveys", publicAddress: ORIGIN }, changes: [] });
    expect(await settingEntries(admin.installed)).toHaveLength(1);
  });
});

describe("refusals (D-2, D-4, D-12, D-13)", { timeout: 120_000 }, () => {
  it("Stale: version 1 after another save is refused settings_changed, nothing written, no entry", async () => {
    const admin = await gateAdministrator("settings-installation:stale");
    await saveOk(admin, { version: 1, installationName: "Acme Surveys", publicAddress: ORIGIN });
    const before = await snapshot(admin.installed);
    const entries = await entriesOf(admin.installed);
    const reply = await answer(await save(admin, { version: 1, installationName: "Acme Field", publicAddress: NEW_ADDRESS }));
    expect(reply).toEqual({ status: REFUSALS.settings_changed.status, code: "settings_changed" });
    expect(await stored(admin.installed)).toEqual({ installationName: "Acme Surveys", publicAddress: ORIGIN, version: 2 });
    expect((await entriesOf(admin.installed)).length).toBe(entries.length);
    // Only the route's recorded use may differ; the settings tables are unchanged.
    const pick = (text: string) => JSON.parse(text).filter(([table]: [string]) => table === SETTINGS_TABLE || table === INSTALLATION_SETTINGS_TABLE);
    expect(pick(await snapshot(admin.installed))).toEqual(pick(before));
  });

  it("Stale, ahead: version 5 when 1 is stored is refused settings_changed, nothing written, no entry", async () => {
    const admin = await gateAdministrator("settings-installation:stale-ahead");
    const before = await snapshot(admin.installed);
    const entries = (await entriesOf(admin.installed)).length;
    const reply = await answer(await save(admin, { version: 5, installationName: "Acme Field", publicAddress: NEW_ADDRESS }));
    expect(reply).toEqual({ status: REFUSALS.settings_changed.status, code: "settings_changed" });
    expect(await stored(admin.installed)).toEqual({ installationName: NAME, publicAddress: ORIGIN, version: 1 });
    expect((await entriesOf(admin.installed)).length).toBe(entries);
    // Only the route's recorded use may differ; the settings tables are unchanged.
    const pick = (text: string) => JSON.parse(text).filter(([table]: [string]) => table === SETTINGS_TABLE || table === INSTALLATION_SETTINGS_TABLE);
    expect(pick(await snapshot(admin.installed))).toEqual(pick(before));
  });

  it("Stale and no change: the stored values on an old version are refused settings_changed", async () => {
    const admin = await gateAdministrator("settings-installation:stale-no-change");
    await saveOk(admin, { version: 1, installationName: "Acme Surveys", publicAddress: ORIGIN });
    const reply = await answer(await save(admin, { version: 1, installationName: "Acme Surveys", publicAddress: ORIGIN }));
    expect(reply).toEqual({ status: REFUSALS.settings_changed.status, code: "settings_changed" });
  });

  it("Stale before the address rule: an old version with a refused address is settings_changed, not invalid_input", async () => {
    const admin = await gateAdministrator("settings-installation:stale-first");
    await saveOk(admin, { version: 1, installationName: "Acme Surveys", publicAddress: ORIGIN });
    const reply = await answer(await save(admin, { version: 1, installationName: "Acme Surveys", publicAddress: "http://survey.example.test" }));
    expect(reply).toEqual({ status: REFUSALS.settings_changed.status, code: "settings_changed" });
  });

  it("Name bounds: a name empty after trimming and one of 81 characters are refused invalid_input on installationName", async () => {
    const admin = await gateAdministrator("settings-installation:name-bounds");
    for (const installationName of ["   ", "n".repeat(81)]) {
      const reply = await answer(await save(admin, { version: 1, installationName, publicAddress: ORIGIN }));
      expect(reply).toEqual({ status: REFUSALS.invalid_input.status, code: "invalid_input", field: "installationName" });
    }
    // 80 characters is accepted.
    expect((await saveOk(admin, { version: 1, installationName: "n".repeat(80), publicAddress: ORIGIN })).changes).toHaveLength(1);
    expect(await settingEntries(admin.installed)).toHaveLength(1);
  });

  it("Address rule: http: on a non-loopback host, a path, a user and ftp: are refused invalid_input on publicAddress, the value not in the reply, nothing written", async () => {
    const admin = await gateAdministrator("settings-installation:address-rule");
    const before = await stored(admin.installed);
    for (const publicAddress of ["http://survey.example.test", "https://a.test/path", "https://user@a.test", "ftp://a.test"]) {
      const reply = await answer(await save(admin, { version: 1, installationName: NAME, publicAddress }), [publicAddress, "survey.example.test", "a.test"]);
      expect(reply, publicAddress).toEqual({ status: REFUSALS.invalid_input.status, code: "invalid_input", field: "publicAddress" });
    }
    expect(await stored(admin.installed)).toEqual(before);
    expect(await settingEntries(admin.installed)).toEqual([]);
  });

  it("Address rule with a rename: a refused address refuses the whole save, the name unchanged", async () => {
    const admin = await gateAdministrator("settings-installation:address-rule-rename");
    const reply = await answer(await save(admin, { version: 1, installationName: "Acme Surveys", publicAddress: "http://survey.example.test" }));
    expect(reply).toEqual({ status: REFUSALS.invalid_input.status, code: "invalid_input", field: "publicAddress" });
    expect(await stored(admin.installed)).toEqual({ installationName: NAME, publicAddress: ORIGIN, version: 1 });
    expect(await settingEntries(admin.installed)).toEqual([]);
  });

  it("Address rule on a stored http: address: changing it to another http: address is refused", async () => {
    const admin = await gateAdministrator("settings-installation:http-to-http");
    await setAddress(admin.installed, "http://survey.example.test");
    const reply = await answer(await save(admin, { version: 1, installationName: NAME, publicAddress: "http://other.example.test" }));
    expect(reply).toEqual({ status: REFUSALS.invalid_input.status, code: "invalid_input", field: "publicAddress" });
    expect((await stored(admin.installed)).publicAddress).toBe("http://survey.example.test");
  });

  it("Standard user: a standard account's save is refused administrator_only, nothing written", async () => {
    const admin = await gateAdministrator("settings-installation:standard");
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const before = await stored(admin.installed);
    const entries = (await entriesOf(admin.installed)).length;
    const reply = await answer(await save(standard, { version: 1, installationName: "Acme Surveys", publicAddress: NEW_ADDRESS }));
    expect(reply).toEqual({ status: REFUSALS.administrator_only.status, code: "administrator_only" });
    expect(await stored(admin.installed)).toEqual(before);
    expect((await entriesOf(admin.installed)).length).toBe(entries);
  });

  it("Other account's page: an accountId of another account is refused account_changed, nothing written", async () => {
    const admin = await gateAdministrator("settings-installation:other-page");
    const other = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Admin", role: "administrator" });
    const response = await post(
      admin.installed.env,
      PATH,
      { accountId: other.accountId, version: 1, installationName: "Acme Surveys", publicAddress: NEW_ADDRESS },
      { cookies: admin.cookies },
    );
    expect(await answer(response)).toEqual({ status: REFUSALS.account_changed.status, code: "account_changed" });
    expect(await stored(admin.installed)).toEqual({ installationName: NAME, publicAddress: ORIGIN, version: 1 });
    expect(await settingEntries(admin.installed)).toEqual([]);
  });

  it("Signed out: a save without a session is refused not_signed_in", async () => {
    const admin = await gateAdministrator("settings-installation:signed-out");
    const reply = await answer(await save(admin, { version: 1, installationName: "Acme Surveys", publicAddress: ORIGIN }, {}));
    expect(reply).toEqual({ status: REFUSALS.not_signed_in.status, code: "not_signed_in" });
    expect(await stored(admin.installed)).toEqual({ installationName: NAME, publicAddress: ORIGIN, version: 1 });
  });
});

describe("the session cookie's identifier (Deferred I6; story 1.3's V-11)", { timeout: 120_000 }, () => {
  it("Cookie identifier: changing the address leaves the identifier and a live session unchanged, and the session read still signed in", async () => {
    const admin = await gateAdministrator("settings-installation:identifier");
    const identity = () =>
      runInDurableObject(admin.installed.stub, (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${IDENTITY_TABLE}`).toArray()));
    const sessions = () => runInDurableObject(admin.installed.stub, (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT token_hash, user_id, signed_in_at, expires_at FROM sessions ORDER BY token_hash`).toArray()));
    const identityBefore = await identity();
    const sessionsBefore = await sessions();
    await saveOk(admin, { version: 1, installationName: NAME, publicAddress: NEW_ADDRESS });
    // Compared as booleans, so a failure prints no identifier or key.
    expect((await identity()) === identityBefore).toBe(true);
    expect((await sessions()) === sessionsBefore).toBe(true);
    const session = await readSession(admin.installed.env, { cookies: admin.cookies });
    expect(((await session.json()) as { signedIn: boolean }).signedIn).toBe(true);
  });
});
