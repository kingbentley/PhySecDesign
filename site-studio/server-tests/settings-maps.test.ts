import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { describeEntry, type ActivityEntry } from "../shared/activity";
import { REFUSALS } from "../shared/refusal";
import { ROUTE_LIST, ROUTES } from "../shared/routes";
import { secretAssociatedData, settingsMapsReply, settingsReadReply, type SettingsMapsReply } from "../shared/settings";
import { toBase64Url } from "../server/auth/session";
import type { Env } from "../server/env";
import type { Installation } from "../server/installation/Installation";
import { DEPLOYMENT_KEY_TABLE } from "../server/installation/keyGuard";
import { INSTALLATION_SETTINGS_TABLE, SETTINGS_SECRETS_TABLE } from "../server/installation/settingsStore";
import { gateAccountOn, gateAdministrator, get, post, type GateBrowser, type Installed } from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// The Maps group's save and removal (story 1.15, spec 5; D-2, D-9, D-10, D-11, D-12, D-13): the
// administrator-only POST that saves, replaces or removes the Google Maps key, given the group's
// version. A key is trimmed, then 20 to 200 visible ASCII characters with no spaces; it is encrypted
// through `KeyGuard` with the deployment key and the associated data "settings:google_maps_key" in the
// gate's one await, a key refusal raised only after the gate admits and the version matches, the
// guard's `commit()` before the row is written. Only the key's last 4 characters are stored beside the
// ciphertext and answered. Owns criteria 9, 10 and 16; supports 2 and 12.
//
// Every map key is made at run time (39 characters, `~` among its last 4, so it is plainly not a real
// key), kept in memory only and never printed: a check that involves a key or its ciphertext compares
// booleans, so a failure shows only true or false. The console is captured while each test runs, and
// no line may hold a key made or a ciphertext stored.

const PATH = ROUTES.settingsMaps.path;
const AD = secretAssociatedData("google_maps_key");

/** Every map key and ciphertext this file has seen, for the console check; never printed. */
const secrets: string[] = [];

/** A made-up map key: random base64url characters with `~` among its last 4, `length` characters in all. */
function madeKey(length = 39): string {
  let body = "";
  while (body.length < length - 3) body += toBase64Url(crypto.getRandomValues(new Uint8Array(48)));
  const key = `${body.slice(0, length - 3)}~${toBase64Url(crypto.getRandomValues(new Uint8Array(3))).slice(0, 2)}`;
  secrets.push(key);
  return key;
}

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const;
let lines: string[] = [];
let saved: ((...args: unknown[]) => void)[] = [];
beforeEach(() => {
  lines = [];
  saved = CONSOLE_METHODS.map((method) => console[method]);
  for (const method of CONSOLE_METHODS) {
    console[method] = (...args: unknown[]) => {
      lines.push(args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg))).join(" "));
    };
  }
});
afterEach(() => {
  CONSOLE_METHODS.forEach((method, index) => (console[method] = saved[index]!));
  const leaked = lines.some((line) => secrets.some((secret) => line.includes(secret)));
  expect(leaked, "a console line holds a map key or its ciphertext").toBe(false);
});

type Answer = { status: number; code?: string; field?: string; body?: SettingsMapsReply; text: string };

async function answer(response: Response): Promise<Answer> {
  const text = await response.text();
  if (response.status === 200) {
    const body = JSON.parse(text) as SettingsMapsReply;
    expect(settingsMapsReply.safeParse(body).success).toBe(true);
    return { status: 200, body, text };
  }
  const { error } = JSON.parse(text) as { error: { code: string; field?: string } };
  return { status: response.status, code: error.code, ...(error.field === undefined ? {} : { field: error.field }), text };
}

/** The Worker's environment with another deployment key, or none. */
function withKey(installed: Installed, key: string | undefined): Env {
  const changed = { ...installed.env, DEPLOYMENT_KEY: key } as unknown as Env;
  if (key === undefined) delete (changed as { DEPLOYMENT_KEY?: unknown }).DEPLOYMENT_KEY;
  return changed;
}

async function save(who: GateBrowser, body: { version: number; googleMapsKey: unknown }, options: { env?: Env; cookies?: Record<string, string> } = {}): Promise<Answer> {
  return answer(await post(options.env ?? who.installed.env, PATH, { accountId: who.accountId, ...body }, { cookies: options.cookies ?? who.cookies }));
}

async function saveOk(who: GateBrowser, body: { version: number; googleMapsKey: string | null }, env?: Env): Promise<SettingsMapsReply> {
  const reply = await save(who, body, { env });
  expect([reply.status, reply.code ?? null]).toEqual([200, null]);
  return reply.body!;
}

/** Answers a refusal's status, code and field only: never its text. */
const refusal = (reply: Answer) => ({ status: reply.status, code: reply.code, ...(reply.field === undefined ? {} : { field: reply.field }) });

/** The `settings_secrets` row of the Google Maps key, or null. */
function storedRow(installed: Installed): Promise<{ ciphertext: string; last4: string; saved_at: number; saved_by: string; saved_by_name: string } | null> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const row = state.storage.sql
      .exec<{ ciphertext: string; last4: string; saved_at: number; saved_by: string; saved_by_name: string }>(
        `SELECT ciphertext, last4, saved_at, saved_by, saved_by_name FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'google_maps_key'`,
      )
      .toArray()[0];
    if (row) secrets.push(row.ciphertext);
    return row ?? null;
  });
}

/** Decrypts a stored ciphertext with the given deployment key and associated data: the text, or null. */
function decrypted(installed: Installed, ciphertext: string, associatedData = AD, deploymentKey = installed.env.DEPLOYMENT_KEY): Promise<string | null> {
  return runInDurableObject(installed.stub, async (instance: Installation) => {
    const bytes = await instance.keyGuard.decrypt(deploymentKey, ciphertext, associatedData);
    return bytes ? new TextDecoder().decode(bytes) : null;
  });
}

/** The settings tables and the deployment key's fingerprint, as text, for "nothing written". */
function settingsSnapshot(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) =>
    JSON.stringify(
      [INSTALLATION_SETTINGS_TABLE, SETTINGS_SECRETS_TABLE, DEPLOYMENT_KEY_TABLE].map((table) => [table, state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray()]),
    ),
  );
}

function entriesOf(installed: Installed): Promise<ActivityEntry[]> {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
}

/** The `setting_secret_changed` entries, oldest first. */
async function secretEntries(installed: Installed): Promise<ActivityEntry[]> {
  return (await entriesOf(installed)).filter((entry) => entry.kind === "setting_secret_changed").reverse();
}

function fingerprintStored(installed: Installed): Promise<boolean> {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.keyGuard.storedFingerprint() !== null);
}

/** Stores a deployment-key fingerprint under `key`, as a first encrypted value under it would. */
function pinFingerprint(installed: Installed, key: string): Promise<void> {
  return runInDurableObject(installed.stub, async (instance: Installation, state) => {
    const pending = await instance.keyGuard.encrypt(key, new TextEncoder().encode("another value"), "test:pin");
    state.storage.transactionSync(() => pending.commit());
  });
}

const holds = (text: string, ...values: string[]) => values.some((value) => text.includes(value));

describe("the route (D-2)", () => {
  it("is the administrator-only POST, binding the page's account and counting as use, with wording.md's summary", () => {
    const route = ROUTES.settingsMaps;
    expect([route.id, route.method, route.path, route.class]).toEqual(["settingsMaps", "POST", "/api/v1/settings/maps", "administratorOnly"]);
    expect(route.bindsAccount).toBe(true);
    expect(route.countsAsUse).toBe(true);
    expect(route.summary).toBe(
      "Saves, replaces or removes the Google Maps key, given the group's version; stores it encrypted and answers only its last 4 characters and what changed.",
    );
    expect(ROUTE_LIST.filter((candidate) => candidate.path === PATH).map((candidate) => candidate.id)).toEqual(["settingsMaps"]);
  });
});

describe("saving (criteria 9, 10, 16; D-9, D-10, D-11)", { timeout: 120_000 }, () => {
  it("Save (criterion 9): the row holds v1.… ciphertext that decrypts with the setting's associated data to the key, and its last 4; the fingerprint is stored", async () => {
    const admin = await gateAdministrator("settings-maps:save");
    expect(await fingerprintStored(admin.installed)).toBe(false);
    const key = madeKey();
    const reply = await saveOk(admin, { version: 1, googleMapsKey: key });
    const row = await storedRow(admin.installed);
    expect(row).not.toBeNull();
    expect(row!.ciphertext.startsWith("v1.")).toBe(true);
    expect(row!.ciphertext.includes(key), "the ciphertext holds the key in clear").toBe(false);
    expect((await decrypted(admin.installed, row!.ciphertext)) === key, "the ciphertext decrypts to the key").toBe(true);
    // Not with other associated data: the ciphertext is bound to its setting.
    expect(await decrypted(admin.installed, row!.ciphertext, "")).toBeNull();
    expect(await decrypted(admin.installed, row!.ciphertext, "settings:another_key")).toBeNull();
    expect(row!.last4 === key.slice(-4), "last4 is the key's last 4 characters").toBe(true);
    expect([row!.saved_by, row!.saved_by_name]).toEqual([admin.accountId, admin.name]);
    expect(await fingerprintStored(admin.installed)).toBe(true);
    expect(reply.changes).toEqual([{ setting: "google_maps_key", change: "saved" }]);
    expect(reply.maps.version).toBe(2);
    expect(reply.maps.googleMapsKey!.last4 === key.slice(-4)).toBe(true);
    expect(reply.maps.googleMapsKey!.savedByName).toBe(admin.name);
    expect(reply.maps.googleMapsKey!.savedAt).toBe(new Date(row!.saved_at).toISOString());
    // One entry, saying only that the key was saved.
    const entries = await secretEntries(admin.installed);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.actor).toEqual({ kind: "account", id: admin.accountId, name: admin.name, email: admin.email, via: null });
    expect(entries[0]!.detail).toEqual({ setting: "google_maps_key", change: "saved", viaAdministration: true });
    expect(describeEntry(entries[0]!, (iso) => iso)).toMatchObject({ what: "Secret setting changed", detail: "Google Maps key saved." });
    // No other group's version moved.
    const read = await runInDurableObject(admin.installed.stub, (instance: Installation) => instance.settings.read());
    expect([read.installation.version, read.signIn.version, read.maps.version]).toEqual([1, 1, 2]);
  });

  it("Shown (criteria 10, 16): the read after a save answers only { last4, savedAt, savedByName }; no reply holds the key or its ciphertext", async () => {
    const admin = await gateAdministrator("settings-maps:shown");
    const key = madeKey();
    const saveReply = await save(admin, { version: 1, googleMapsKey: key });
    expect(saveReply.status).toBe(200);
    const row = (await storedRow(admin.installed))!;
    const response = await get(admin.installed.env, ROUTES.settings.path, { cookies: admin.cookies });
    expect(response.status).toBe(200);
    const text = await response.text();
    const read = JSON.parse(text) as { maps: { version: number; googleMapsKey: Record<string, unknown> } };
    expect(settingsReadReply.safeParse(read).success).toBe(true);
    expect(Object.keys(read.maps.googleMapsKey).sort()).toEqual(["last4", "savedAt", "savedByName"]);
    expect(read.maps.googleMapsKey.last4 === key.slice(-4)).toBe(true);
    expect(read.maps.version).toBe(2);
    // The key and its ciphertext are in no reply: not the save's, not the read's. Only the last 4 characters are.
    expect(holds(saveReply.text, key, key.slice(0, -4), row.ciphertext), "the save's reply holds the key, more of it than its last 4, or its ciphertext").toBe(false);
    expect(holds(text, key, row.ciphertext), "the read's reply holds the key or its ciphertext").toBe(false);
    expect(holds(text, key.slice(0, -4)), "the read's reply holds more of the key than its last 4").toBe(false);
  });

  it("Replace: a second key over a saved one answers replaced, stores a new ciphertext and last 4, and writes one more entry", async () => {
    const admin = await gateAdministrator("settings-maps:replace");
    const first = madeKey();
    await saveOk(admin, { version: 1, googleMapsKey: first });
    const before = (await storedRow(admin.installed))!;
    const second = madeKey();
    const replied = await save(admin, { version: 2, googleMapsKey: second });
    expect(replied.status).toBe(200);
    const reply = replied.body!;
    expect(reply.changes).toEqual([{ setting: "google_maps_key", change: "replaced" }]);
    expect(reply.maps.version).toBe(3);
    const after = (await storedRow(admin.installed))!;
    expect(
      holds(replied.text, first, first.slice(0, -4), second, second.slice(0, -4), before.ciphertext, after.ciphertext),
      "the save's reply holds a key, more of it than its last 4, or a ciphertext",
    ).toBe(false);
    expect(after.ciphertext === before.ciphertext).toBe(false);
    expect((await decrypted(admin.installed, after.ciphertext)) === second).toBe(true);
    expect(after.last4 === second.slice(-4)).toBe(true);
    const entries = await secretEntries(admin.installed);
    expect(entries.map((entry) => (entry.detail as { change: string }).change)).toEqual(["saved", "replaced"]);
    expect(describeEntry(entries[1]!, (iso) => iso).detail).toBe("Google Maps key replaced.");
  });

  it("Replace with the same key: saving the saved key again is replaced, with one more entry", async () => {
    const admin = await gateAdministrator("settings-maps:same");
    const key = madeKey();
    await saveOk(admin, { version: 1, googleMapsKey: key });
    const reply = await saveOk(admin, { version: 2, googleMapsKey: key });
    expect(reply.changes).toEqual([{ setting: "google_maps_key", change: "replaced" }]);
    expect(reply.maps.version).toBe(3);
    expect(await secretEntries(admin.installed)).toHaveLength(2);
  });

  it("Pasted with spaces: the key with a trailing space and line break is saved as the trimmed key", async () => {
    const admin = await gateAdministrator("settings-maps:trimmed");
    const key = madeKey();
    const replied = await save(admin, { version: 1, googleMapsKey: ` ${key} \n` });
    expect(replied.status).toBe(200);
    const row = (await storedRow(admin.installed))!;
    expect(holds(replied.text, key, key.slice(0, -4), row.ciphertext), "the save's reply holds the key, more of it than its last 4, or its ciphertext").toBe(false);
    expect((await decrypted(admin.installed, row.ciphertext)) === key).toBe(true);
    expect(row.last4 === key.slice(-4)).toBe(true);
  });
});

describe("removing (D-9, D-11)", { timeout: 120_000 }, () => {
  it("Remove: null with a key saved deletes the row, answers removed and writes one entry, with no deployment key sent", async () => {
    const admin = await gateAdministrator("settings-maps:remove");
    await saveOk(admin, { version: 1, googleMapsKey: madeKey() });
    const reply = await saveOk(admin, { version: 2, googleMapsKey: null }, withKey(admin.installed, undefined));
    expect(reply).toEqual({ maps: { version: 3, googleMapsKey: null }, changes: [{ setting: "google_maps_key", change: "removed" }] });
    expect(await storedRow(admin.installed)).toBeNull();
    const entries = await secretEntries(admin.installed);
    expect(entries.map((entry) => entry.detail)).toEqual([
      { setting: "google_maps_key", change: "saved", viaAdministration: true },
      { setting: "google_maps_key", change: "removed", viaAdministration: true },
    ]);
    expect(describeEntry(entries[1]!, (iso) => iso).detail).toBe("Google Maps key removed.");
    // Removing the key does not unpin the deployment key's fingerprint (limit 9).
    expect(await fingerprintStored(admin.installed)).toBe(true);
  });

  it("Remove none: null with none saved answers changes [], writes no entry and leaves the version", async () => {
    const admin = await gateAdministrator("settings-maps:remove-none");
    const before = await settingsSnapshot(admin.installed);
    const entries = (await entriesOf(admin.installed)).length;
    const reply = await saveOk(admin, { version: 1, googleMapsKey: null });
    expect(reply).toEqual({ maps: { version: 1, googleMapsKey: null }, changes: [] });
    expect((await entriesOf(admin.installed)).length).toBe(entries);
    expect(await settingsSnapshot(admin.installed)).toBe(before);
  });

  it("Remove under another key: with a key saved and the Worker's key changed, removal succeeds", async () => {
    const admin = await gateAdministrator("settings-maps:remove-other-key");
    await saveOk(admin, { version: 1, googleMapsKey: madeKey() });
    const changedKey = withKey(admin.installed, newDeploymentKey());
    const reply = await saveOk(admin, { version: 2, googleMapsKey: null }, changedKey);
    expect(reply.changes).toEqual([{ setting: "google_maps_key", change: "removed" }]);
    expect(await storedRow(admin.installed)).toBeNull();
    expect((await secretEntries(admin.installed)).map((entry) => (entry.detail as { change: string }).change)).toEqual(["saved", "removed"]);
    // Removing does not unpin the fingerprint (limit 9): a save under the changed key is still refused.
    expect(await fingerprintStored(admin.installed)).toBe(true);
    const refused = await save(admin, { version: 3, googleMapsKey: madeKey() }, { env: changedKey });
    expect(refusal(refused)).toEqual({ status: REFUSALS.deployment_key_mismatch.status, code: "deployment_key_mismatch" });
    expect(await storedRow(admin.installed)).toBeNull();
  });
});

describe("deployment key refusals (D-9; story 1.5's guard)", { timeout: 120_000 }, () => {
  it("No deployment key: none given and nothing stored is refused deployment_key_missing, nothing written, no entry", async () => {
    const admin = await gateAdministrator("settings-maps:no-key");
    const before = await settingsSnapshot(admin.installed);
    const entries = (await entriesOf(admin.installed)).length;
    const reply = await save(admin, { version: 1, googleMapsKey: madeKey() }, { env: withKey(admin.installed, undefined) });
    expect(refusal(reply)).toEqual({ status: REFUSALS.deployment_key_missing.status, code: "deployment_key_missing" });
    expect(await settingsSnapshot(admin.installed)).toBe(before);
    expect((await entriesOf(admin.installed)).length).toBe(entries);
  });

  it("Other deployment key: a fingerprint stored under another key is refused deployment_key_mismatch, nothing written", async () => {
    const admin = await gateAdministrator("settings-maps:other-key");
    await pinFingerprint(admin.installed, newDeploymentKey());
    const before = await settingsSnapshot(admin.installed);
    const entries = (await entriesOf(admin.installed)).length;
    const reply = await save(admin, { version: 1, googleMapsKey: madeKey() });
    expect(refusal(reply)).toEqual({ status: REFUSALS.deployment_key_mismatch.status, code: "deployment_key_mismatch" });
    expect(await settingsSnapshot(admin.installed)).toBe(before);
    expect((await entriesOf(admin.installed)).length).toBe(entries);
  });

  it("Fingerprint stored, no key given: a key saved earlier and the Worker now with none is refused deployment_key_mismatch", async () => {
    const admin = await gateAdministrator("settings-maps:stored-no-key");
    await saveOk(admin, { version: 1, googleMapsKey: madeKey() });
    const before = await settingsSnapshot(admin.installed);
    const reply = await save(admin, { version: 2, googleMapsKey: madeKey() }, { env: withKey(admin.installed, undefined) });
    expect(refusal(reply)).toEqual({ status: REFUSALS.deployment_key_mismatch.status, code: "deployment_key_mismatch" });
    expect(await settingsSnapshot(admin.installed)).toBe(before);
    expect(await secretEntries(admin.installed)).toHaveLength(1);
  });
});

describe("order of checks (D-2, D-9, D-12)", { timeout: 120_000 }, () => {
  it("Gate first: signed out with no deployment key is not_signed_in; a standard user with no deployment key is administrator_only", async () => {
    const admin = await gateAdministrator("settings-maps:gate-first");
    const noKey = withKey(admin.installed, undefined);
    const signedOut = await save(admin, { version: 1, googleMapsKey: madeKey() }, { env: noKey, cookies: {} });
    expect(refusal(signedOut)).toEqual({ status: REFUSALS.not_signed_in.status, code: "not_signed_in" });
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const refused = await save(standard, { version: 1, googleMapsKey: madeKey() }, { env: noKey });
    expect(refusal(refused)).toEqual({ status: REFUSALS.administrator_only.status, code: "administrator_only" });
    expect(await storedRow(admin.installed)).toBeNull();
    expect(await secretEntries(admin.installed)).toEqual([]);
  });

  it("Standard user: a standard account's save with the deployment key is refused administrator_only, nothing written", async () => {
    const admin = await gateAdministrator("settings-maps:standard");
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const before = await settingsSnapshot(admin.installed);
    const reply = await save(standard, { version: 1, googleMapsKey: madeKey() });
    expect(refusal(reply)).toEqual({ status: REFUSALS.administrator_only.status, code: "administrator_only" });
    expect(await settingsSnapshot(admin.installed)).toBe(before);
    expect(await secretEntries(admin.installed)).toEqual([]);
  });

  it("Version first: a stale version with no deployment key is refused settings_changed, not a key refusal", async () => {
    const admin = await gateAdministrator("settings-maps:version-first");
    const reply = await save(admin, { version: 2, googleMapsKey: madeKey() }, { env: withKey(admin.installed, undefined) });
    expect(refusal(reply)).toEqual({ status: REFUSALS.settings_changed.status, code: "settings_changed" });
  });

  it("Stale first save: with no fingerprint stored and the Worker's key present, version 2 is refused settings_changed and the fingerprint stays unstored", async () => {
    const admin = await gateAdministrator("settings-maps:stale-first-save");
    expect(await fingerprintStored(admin.installed)).toBe(false);
    const before = await settingsSnapshot(admin.installed);
    const entries = (await entriesOf(admin.installed)).length;
    const reply = await save(admin, { version: 2, googleMapsKey: madeKey() });
    expect(refusal(reply)).toEqual({ status: REFUSALS.settings_changed.status, code: "settings_changed" });
    expect(await fingerprintStored(admin.installed)).toBe(false);
    expect(await settingsSnapshot(admin.installed)).toBe(before);
    expect((await entriesOf(admin.installed)).length).toBe(entries);
  });

  it("Stale: an old version is refused settings_changed and writes nothing, for a save and a removal", async () => {
    const admin = await gateAdministrator("settings-maps:stale");
    await saveOk(admin, { version: 1, googleMapsKey: madeKey() });
    const before = await settingsSnapshot(admin.installed);
    for (const googleMapsKey of [madeKey(), null]) {
      const reply = await save(admin, { version: 1, googleMapsKey });
      expect(refusal(reply), googleMapsKey === null ? "removal" : "save").toEqual({ status: REFUSALS.settings_changed.status, code: "settings_changed" });
    }
    expect(await settingsSnapshot(admin.installed)).toBe(before);
    expect(await secretEntries(admin.installed)).toHaveLength(1);
  });

  it("Other account's page: an accountId of another account is refused account_changed, nothing written", async () => {
    const admin = await gateAdministrator("settings-maps:other-page");
    const other = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Admin", role: "administrator" });
    const response = await post(admin.installed.env, PATH, { accountId: other.accountId, version: 1, googleMapsKey: madeKey() }, { cookies: admin.cookies });
    expect(refusal(await answer(response))).toEqual({ status: REFUSALS.account_changed.status, code: "account_changed" });
    expect(await storedRow(admin.installed)).toBeNull();
  });
});

describe("key bounds (criterion 12 support; D-9, D-13)", { timeout: 120_000 }, () => {
  it("Key bounds: 19 characters, 201 and one with a space are refused invalid_input on googleMapsKey, the value not in the reply; 20 and 200 are accepted", async () => {
    const admin = await gateAdministrator("settings-maps:bounds");
    const short = madeKey(19);
    const long = madeKey(201);
    const spaced = madeKey();
    const withSpace = `${spaced.slice(0, 20)} ${spaced.slice(20)}`;
    secrets.push(withSpace);
    const before = await settingsSnapshot(admin.installed);
    for (const [what, googleMapsKey] of [
      ["19 characters", short],
      ["201 characters", long],
      ["a space inside", withSpace],
      ["a number", 12345],
    ] as const) {
      const reply = await save(admin, { version: 1, googleMapsKey });
      expect(refusal(reply), what).toEqual({ status: REFUSALS.invalid_input.status, code: "invalid_input", field: "googleMapsKey" });
      if (typeof googleMapsKey === "string") expect(holds(reply.text, googleMapsKey, googleMapsKey.slice(-4)), `${what}: the reply holds the value`).toBe(false);
    }
    expect(await settingsSnapshot(admin.installed)).toBe(before);
    expect(await secretEntries(admin.installed)).toEqual([]);
    const twenty = madeKey(20);
    expect((await saveOk(admin, { version: 1, googleMapsKey: twenty })).changes).toEqual([{ setting: "google_maps_key", change: "saved" }]);
    const twoHundred = madeKey(200);
    expect((await saveOk(admin, { version: 2, googleMapsKey: twoHundred })).changes).toEqual([{ setting: "google_maps_key", change: "replaced" }]);
    expect((await decrypted(admin.installed, (await storedRow(admin.installed))!.ciphertext)) === twoHundred).toBe(true);
  });
});
