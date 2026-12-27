import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { describeEntry, type ActivityEntry } from "../shared/activity";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { settingsSignInInput, settingsSignInReply, type SettingsSignInReply } from "../shared/settings";
import type { Env } from "../server/env";
import type { Installation } from "../server/installation/Installation";
import { INSTALLATION_SETTINGS_TABLE } from "../server/installation/settingsStore";
import { SESSION_DETAILS_TABLE, SESSIONS_TABLE } from "../server/installation/signInStore";
import { TWO_STEP_TABLE } from "../server/installation/twoStepStore";
import {
  GATE_PASSWORD,
  SECOND_STEP_PATH,
  gateAccountOn,
  gateAdministrator,
  get,
  jarFrom,
  post,
  randomCode,
  refusalOf,
  signIn,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
  type Wrap,
} from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// Story 1.16, spec 2 (D-2, D-5, D-11, D-12): the Sign-in group's save carries "require two-step
// verification for everyone". Owns criteria 6 (one entry per change), 9 (turning it on is refused
// without a usable deployment key or the saver's own two-step), 10 (stale and no change) and 15
// (refusals and entries carry no key, code or value); supports 1. Every key, code and password is
// made up at run time, and none is printed.

const PATH = ROUTES.settingsSignIn.path;
const DEFAULTS = { sessionIdleMinutes: 1440, invitationDays: 7, standardUsersCreate: false };
const ON_ENTRY = { setting: "require_two_step", from: false, to: true, viaAdministration: true };
const OFF_ENTRY = { setting: "require_two_step", from: true, to: false, viaAdministration: true };

type Answer = { status: number; code?: string; field?: string; body?: SettingsSignInReply };

interface SaveOptions {
  env?: Env;
  cookies?: Record<string, string>;
  /** Values no reply may carry, a save's or a refusal's, in its body or its headers. */
  secrets?: string[];
}

/** The reply's JSON, or undefined when it is none: the parser's own error quotes the text. */
function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function save(who: GateBrowser, body: Record<string, unknown>, options: SaveOptions = {}): Promise<Answer> {
  const response = await post(options.env ?? who.installed.env, PATH, { accountId: who.accountId, ...body }, { cookies: options.cookies ?? who.cookies });
  // The raw reply first, whatever its status, before anything reads it: a value in a field the reply does
  // not declare, or in a cookie, is found here. `includes`, so a failure names a secret by its place only.
  const text = await response.clone().text();
  const headers = [...[...response.headers.entries()].flat(), ...response.headers.getSetCookie()].join("\n");
  (options.secrets ?? []).forEach((secret, n) => {
    expect(text.includes(secret), `secret ${n} in the reply's body`).toBe(false);
    expect(headers.includes(secret), `secret ${n} in the reply's headers`).toBe(false);
  });
  if (response.status === 200) {
    const reply = settingsSignInReply.safeParse(parsed(text));
    expect(reply.success, "a saved reply matches its declaration").toBe(true);
    return { status: 200, body: reply.data };
  }
  // `refusalOf` parses the text itself, and its parser's error would quote a reply that is no JSON.
  expect(parsed(text) !== undefined, `a ${response.status} reply is JSON`).toBe(true);
  // No values passed on: they are checked above, and `refusalOf` would print the one it found.
  const error = await refusalOf(response, []);
  return { status: response.status, code: error.code, ...(error.field === undefined ? {} : { field: error.field }) };
}

async function saveOk(who: GateBrowser, body: Record<string, unknown>, options: SaveOptions = {}): Promise<SettingsSignInReply> {
  const reply = await save(who, body, options);
  expect(reply.status, `the save's status, refused ${reply.code ?? "with no code"}`).toBe(200);
  return reply.body!;
}

const refusal = (code: keyof typeof REFUSALS) => ({ status: REFUSALS[code].status, code });

/** The installation's environment with no deployment key, or with another one. */
const withoutKey = (installed: Installed) => ({ ...installed.env, DEPLOYMENT_KEY: undefined }) as unknown as Env;
const withKey = (installed: Installed, key: string) => ({ ...installed.env, DEPLOYMENT_KEY: key }) as unknown as Env;

function exec(installed: Installed, query: string, ...bindings: SqlStorageValue[]): Promise<void> {
  return runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(query, ...bindings));
}

/** The Sign-in group as the settings read answers it. */
function stored(installed: Installed) {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.settings.read().signIn);
}

function entriesOf(installed: Installed): Promise<ActivityEntry[]> {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
}

/** The `setting_changed` entries, oldest first. */
async function settingEntries(installed: Installed): Promise<ActivityEntry[]> {
  return (await entriesOf(installed)).filter((entry) => entry.kind === "setting_changed").reverse();
}

/**
 * Each table's rows as text, by table name, without what a counted route's recorded use moves (story
 * 1.6, D-1). The rows hold password hashes, token hashes and encrypted secrets, so a test compares two
 * snapshots only through `changedTables`, which names tables and never prints a row.
 */
function stable(installed: Installed): Promise<Record<string, string>> {
  const moved: Record<string, string[]> = { [SESSIONS_TABLE]: ["last_used_at"], [SESSION_DETAILS_TABLE]: ["address", "city", "country"] };
  return runInDurableObject(installed.stub, (_instance, state) => {
    const tables = state.storage.sql
      .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name`)
      .toArray();
    return Object.fromEntries(
      tables.map(({ name }) => [
        name,
        JSON.stringify(
          state.storage.sql
            .exec(`SELECT * FROM "${name}"`)
            .toArray()
            .map((row) => Object.fromEntries(Object.entries(row).filter(([column]) => !(moved[name] ?? []).includes(column)))),
        ),
      ]),
    );
  });
}

/** The tables whose rows differ now from `before`; empty when nothing was written. A failure names tables only. */
async function changedTables(installed: Installed, before: Record<string, string>): Promise<string[]> {
  const after = await stable(installed);
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((name) => before[name] !== after[name]);
}

/** The deployment key's log lines written while `work` runs (the installation object shares this isolate). */
async function keyLines<T>(work: () => Promise<T>): Promise<{ value: T; lines: string[] }> {
  const lines: string[] = [];
  const saved = console.log;
  console.log = (...args: unknown[]) => void lines.push(args.map(String).join(" "));
  try {
    const value = await work();
    return { value, lines: lines.filter((line) => line.includes("deployment_key")) };
  } finally {
    console.log = saved;
  }
}

/** Administrator Ann with two-step verification off. */
function ann(name: string, wrap?: Wrap): Promise<GateBrowser> {
  return gateAdministrator(`settings-require-two-step-${name}`, wrap, { name: "Ann Admin", email: "ann@acme.test" });
}

/** Ann with a `two_step` row written directly: nothing is encrypted, so no key fingerprint is stored. */
async function annWithRow(name: string, wrap?: Wrap): Promise<GateBrowser> {
  const who = await ann(name, wrap);
  await exec(
    who.installed,
    `INSERT INTO ${TWO_STEP_TABLE} (account_id, secret_ciphertext, last_step, turned_on_at) VALUES (?, ?, 0, ?)`,
    who.accountId,
    `v1.placeholder-${randomCode()}`,
    Date.now(),
  );
  return who;
}

/** Ann with two-step verification turned on through its routes, so the deployment key's fingerprint is stored. */
async function annTurnedOn(name: string) {
  const who = await ann(name);
  const on = await turnedOnByRoutes(who.installed.env, who.cookies, GATE_PASSWORD);
  return { who: { ...who, cookies: on.cookies }, on };
}

describe("the declaration (D-12)", () => {
  it("takes requireTwoStep as an optional boolean, and answers at most four changes", () => {
    const input = { accountId: crypto.randomUUID(), version: 1, ...DEFAULTS };
    expect(settingsSignInInput.safeParse(input).success).toBe(true);
    expect(settingsSignInInput.parse(input)).not.toHaveProperty("requireTwoStep");
    for (const requireTwoStep of [true, false]) expect(settingsSignInInput.safeParse({ ...input, requireTwoStep }).success).toBe(true);
    const change = { setting: "require_two_step", from: false, to: true };
    const signIn = { version: 2, ...DEFAULTS, requireTwoStep: true };
    expect(settingsSignInReply.safeParse({ signIn, changes: Array(4).fill(change) }).success).toBe(true);
    expect(settingsSignInReply.safeParse({ signIn, changes: Array(5).fill(change) }).success).toBe(false);
  });
});

describe("One entry per change (criterion 6; D-11)", { timeout: 120_000 }, () => {
  it("Turn on, then off: each is stored, raises the version, is named in changes and writes one setting_changed entry in wording.md's words", async () => {
    const admin = await annWithRow("on-off");
    expect(await saveOk(admin, { version: 1, ...DEFAULTS, requireTwoStep: true })).toEqual({
      signIn: { version: 2, ...DEFAULTS, requireTwoStep: true },
      changes: [{ setting: "require_two_step", from: false, to: true }],
    });
    expect(await stored(admin.installed)).toEqual({ version: 2, ...DEFAULTS, requireTwoStep: true });
    // The settings read answers it.
    const read = await get(admin.installed.env, ROUTES.settings.path, { cookies: admin.cookies });
    expect(((await read.json()) as { signIn: unknown }).signIn).toEqual({ version: 2, ...DEFAULTS, requireTwoStep: true });
    expect(await saveOk(admin, { version: 2, ...DEFAULTS, requireTwoStep: false })).toEqual({
      signIn: { version: 3, ...DEFAULTS, requireTwoStep: false },
      changes: [{ setting: "require_two_step", from: true, to: false }],
    });
    expect(await stored(admin.installed)).toEqual({ version: 3, ...DEFAULTS, requireTwoStep: false });
    const entries = await settingEntries(admin.installed);
    expect(entries.map((entry) => entry.detail)).toEqual([ON_ENTRY, OFF_ENTRY]);
    for (const entry of entries) expect(entry.actor).toEqual({ kind: "account", id: admin.accountId, name: admin.name, email: admin.email, via: null });
    expect(entries.map((entry) => describeEntry(entry, (iso) => iso).detail)).toEqual([
      "Two-step verification for everyone: from Not required to Required.",
      "Two-step verification for everyone: from Required to Not required.",
    ]);
  });

  it("Rule applied: a save that turns it on confines an account without two-step from its next request, writes no entry for it, and a save that turns it off frees it", async () => {
    const admin = await annWithRow("applied");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const read = async () => {
      const response = await get(sam.installed.env, ROUTES.account.path, { cookies: sam.cookies });
      return response.status === 200 ? 200 : (await refusalOf(response, [])).code;
    };
    expect(await read()).toBe(200);
    const before = (await entriesOf(admin.installed)).length;
    await saveOk(admin, { version: 1, ...DEFAULTS, requireTwoStep: true });
    expect(await read()).toBe("two_step_setup_required");
    await saveOk(admin, { version: 2, ...DEFAULTS, requireTwoStep: false });
    expect(await read()).toBe(200);
    expect((await entriesOf(admin.installed)).length).toBe(before + 2);
  });

  it("Mixed: the period and the setting write two entries, and all four values four, in field order", async () => {
    const admin = await annWithRow("mixed");
    const two = await saveOk(admin, { version: 1, ...DEFAULTS, sessionIdleMinutes: 480, requireTwoStep: true });
    expect(two.changes.map((change) => change.setting)).toEqual(["session_idle_minutes", "require_two_step"]);
    expect((await settingEntries(admin.installed)).map((entry) => entry.detail)).toEqual([
      { setting: "session_idle_minutes", from: 1440, to: 480, viaAdministration: true },
      ON_ENTRY,
    ]);
    const four = await saveOk(admin, { version: 2, sessionIdleMinutes: 60, invitationDays: 2, standardUsersCreate: true, requireTwoStep: false });
    const order = ["session_idle_minutes", "invitation_days", "require_two_step", "standard_users_create"];
    expect(four.changes.map((change) => change.setting)).toEqual(order);
    expect(four.signIn).toEqual({ version: 3, sessionIdleMinutes: 60, invitationDays: 2, standardUsersCreate: true, requireTwoStep: false });
    expect((await settingEntries(admin.installed)).slice(2).map((entry) => (entry.detail as { setting: string }).setting)).toEqual(order);
  });
});

describe("Turn-on refusals (criterion 9; D-5)", { timeout: 120_000 }, () => {
  it("No key: refused deployment_key_missing, nothing written for any field, before two_step_self_required", async () => {
    const admin = await annWithRow("no-key");
    const lee = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Admin", role: "administrator" });
    const before = await stable(admin.installed);
    for (const who of [admin, lee]) {
      expect(await save(who, { version: 1, ...DEFAULTS, invitationDays: 2, requireTwoStep: true }, { env: withoutKey(admin.installed) })).toEqual(
        refusal("deployment_key_missing"),
      );
    }
    expect(await changedTables(admin.installed, before)).toEqual([]);
    expect(await stored(admin.installed)).toEqual({ version: 1, ...DEFAULTS, requireTwoStep: false });
  });

  it("Key mismatch: with another key than the stored one, or none once one is stored, refused deployment_key_mismatch, nothing written", async () => {
    const { who } = await annTurnedOn("mismatch");
    const other = newDeploymentKey();
    const before = await stable(who.installed);
    for (const env of [withKey(who.installed, other), withoutKey(who.installed)]) {
      expect(await save(who, { version: 1, ...DEFAULTS, sessionIdleMinutes: 480, requireTwoStep: true }, { env, secrets: [other] })).toEqual(refusal("deployment_key_mismatch"));
    }
    expect(await changedTables(who.installed, before)).toEqual([]);
    // With the key its secrets were saved with, it is turned on.
    expect((await saveOk(who, { version: 1, ...DEFAULTS, requireTwoStep: true })).signIn).toEqual({ version: 2, ...DEFAULTS, requireTwoStep: true });
  });

  it("Own two-step off: refused two_step_self_required, the other three values unwritten too; another administrator lacking it does not matter", async () => {
    const admin = await annWithRow("self");
    const lee = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Admin", role: "administrator" });
    const before = await stable(admin.installed);
    expect(await save(lee, { version: 1, sessionIdleMinutes: 480, invitationDays: 2, standardUsersCreate: true, requireTwoStep: true })).toEqual(refusal("two_step_self_required"));
    expect(await changedTables(admin.installed, before)).toEqual([]);
    expect((await saveOk(admin, { version: 1, ...DEFAULTS, requireTwoStep: true })).signIn.requireTwoStep).toBe(true);
  });

  it("Off with no key, no own two-step: a save turning it off succeeds in the save's own step whatever the key and the actor's state", async () => {
    const admin = await annWithRow("off-free");
    await saveOk(admin, { version: 1, ...DEFAULTS, requireTwoStep: true });
    // The gate confines an administrator without two-step, so the store's step is called itself.
    const lee = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Admin", role: "administrator" });
    const saved = await runInDurableObject(admin.installed.stub, (instance: Installation) =>
      instance.settings.saveSignIn({ version: 2, ...DEFAULTS, requireTwoStep: false }, { accountId: lee.accountId, name: lee.name, via: null }, "none", Date.now()),
    );
    expect(saved).toEqual({ signIn: { version: 3, ...DEFAULTS, requireTwoStep: false }, changes: [{ setting: "require_two_step", from: true, to: false }] });
    expect((await settingEntries(admin.installed)).map((entry) => entry.detail)).toEqual([ON_ENTRY, OFF_ENTRY]);
  });

  it("Turning off reads no key: through the route without a key it succeeds and logs no deployment_key line", async () => {
    const { who } = await annTurnedOn("off-no-read");
    await saveOk(who, { version: 1, ...DEFAULTS, requireTwoStep: true });
    const { value, lines } = await keyLines(() => save(who, { version: 2, ...DEFAULTS, requireTwoStep: false }, { env: withoutKey(who.installed) }));
    expect(value.body?.signIn).toEqual({ version: 3, ...DEFAULTS, requireTwoStep: false });
    // A count, so a failure prints no log line.
    expect(lines.length, "deployment_key log lines").toBe(0);
  });

  it("Routine save while on (review R1-3): with the key missing or mismatched, a save keeping it on changes the period, with one entry for the period", async () => {
    const { who } = await annTurnedOn("routine");
    await saveOk(who, { version: 1, ...DEFAULTS, requireTwoStep: true });
    const missing = await saveOk(who, { version: 2, ...DEFAULTS, sessionIdleMinutes: 480, requireTwoStep: true }, { env: withoutKey(who.installed) });
    expect(missing).toEqual({
      signIn: { version: 3, ...DEFAULTS, sessionIdleMinutes: 480, requireTwoStep: true },
      changes: [{ setting: "session_idle_minutes", from: 1440, to: 480 }],
    });
    const other = await saveOk(who, { version: 3, ...DEFAULTS, sessionIdleMinutes: 60, requireTwoStep: true }, { env: withKey(who.installed, newDeploymentKey()) });
    expect(other.changes).toEqual([{ setting: "session_idle_minutes", from: 480, to: 60 }]);
    expect((await settingEntries(who.installed)).map((entry) => (entry.detail as { setting: string }).setting)).toEqual([
      "require_two_step",
      "session_idle_minutes",
      "session_idle_minutes",
    ]);
  });

  it("Turning off after key loss (review R1-2): an administrator with two-step signs in with a recovery code under another key and turns it off", async () => {
    const { who, on } = await annTurnedOn("key-loss");
    await saveOk(who, { version: 1, ...DEFAULTS, requireTwoStep: true });
    const env = withKey(who.installed, newDeploymentKey());
    const pending = await signIn(env, who.email, GATE_PASSWORD);
    expect(await pending.clone().json()).toEqual({ secondStep: true });
    const recovered = await post(env, SECOND_STEP_PATH, { method: "recovery", code: on.recoveryCodes[0]! }, { cookies: jarFrom(pending) });
    expect(recovered.status).toBe(200);
    const reply = await saveOk(who, { version: 2, ...DEFAULTS, requireTwoStep: false }, { env, cookies: jarFrom(recovered) });
    expect(reply.signIn).toEqual({ version: 3, ...DEFAULTS, requireTwoStep: false });
  });
});

describe("Stale and no change (criterion 10; D-2)", { timeout: 120_000 }, () => {
  it("Stale: an old version is refused settings_changed before any turn-on refusal, nothing written", async () => {
    const admin = await ann("stale");
    await saveOk(admin, { version: 1, ...DEFAULTS, invitationDays: 2 });
    const before = await stable(admin.installed);
    // Ann has no two-step and the key is gone: the version is still what is refused.
    for (const env of [admin.installed.env, withoutKey(admin.installed)]) {
      expect(await save(admin, { version: 1, ...DEFAULTS, requireTwoStep: true }, { env })).toEqual(refusal("settings_changed"));
    }
    expect(await changedTables(admin.installed, before)).toEqual([]);
  });

  it("No change: the stored four values, off or on, answer changes [] with no entry, no version raise and no key refusal", async () => {
    const { who } = await annTurnedOn("no-change");
    const env = withoutKey(who.installed);
    let before = await stable(who.installed);
    expect(await saveOk(who, { version: 1, ...DEFAULTS, requireTwoStep: false }, { env })).toEqual({ signIn: { version: 1, ...DEFAULTS, requireTwoStep: false }, changes: [] });
    expect(await changedTables(who.installed, before)).toEqual([]);
    await saveOk(who, { version: 1, ...DEFAULTS, requireTwoStep: true });
    before = await stable(who.installed);
    expect(await saveOk(who, { version: 2, ...DEFAULTS, requireTwoStep: true }, { env })).toEqual({ signIn: { version: 2, ...DEFAULTS, requireTwoStep: true }, changes: [] });
    expect(await changedTables(who.installed, before)).toEqual([]);
  });
});

describe("the field absent (reviews R2-2, R3-4)", { timeout: 120_000 }, () => {
  it("Absent: the setting stays as stored, off or on, with no entry for it, no refusal and no key read; the reply answers it", async () => {
    const { who } = await annTurnedOn("absent");
    const env = withoutKey(who.installed);
    const { value: off, lines: offLines } = await keyLines(() => saveOk(who, { version: 1, ...DEFAULTS, invitationDays: 2 }, { env }));
    expect(off).toEqual({ signIn: { version: 2, ...DEFAULTS, invitationDays: 2, requireTwoStep: false }, changes: [{ setting: "invitation_days", from: 7, to: 2 }] });
    await saveOk(who, { version: 2, ...DEFAULTS, invitationDays: 2, requireTwoStep: true });
    const { value: on, lines: onLines } = await keyLines(() => saveOk(who, { version: 3, ...DEFAULTS }, { env }));
    expect(on).toEqual({ signIn: { version: 4, ...DEFAULTS, requireTwoStep: true }, changes: [{ setting: "invitation_days", from: 2, to: 7 }] });
    // A count, so a failure prints no log line.
    expect(offLines.length + onLines.length, "deployment_key log lines").toBe(0);
  });

  it("The Worker's key goes to the object only when requireTwoStep is true", async () => {
    const sent: Record<string, unknown>[] = [];
    const admin = await annWithRow("key-sent", (operation, init, send) => {
      if (operation === "settingsSignIn") sent.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return send();
    });
    await saveOk(admin, { version: 1, ...DEFAULTS });
    await saveOk(admin, { version: 1, ...DEFAULTS, requireTwoStep: false });
    await saveOk(admin, { version: 1, ...DEFAULTS, requireTwoStep: true });
    expect(sent.map((input) => "deploymentKey" in input)).toEqual([false, false, true]);
    expect(sent.map((input) => input.requireTwoStep)).toEqual([undefined, false, true]);
  });

  it("A value other than true or false is refused invalid_input on requireTwoStep", async () => {
    const admin = await annWithRow("flag");
    for (const requireTwoStep of [1, "true", null]) {
      expect(await save(admin, { version: 1, ...DEFAULTS, requireTwoStep }), String(requireTwoStep)).toEqual({ ...refusal("invalid_input"), field: "requireTwoStep" });
    }
    expect((await stored(admin.installed)).version).toBe(1);
  });
});

describe("access (D-5, D-6)", { timeout: 120_000 }, () => {
  it("Already on: an administrator without two-step is refused two_step_setup_required by the gate, keeping it on or turning it off", async () => {
    const admin = await annWithRow("already-on");
    const lee = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Admin", role: "administrator" });
    await saveOk(admin, { version: 1, ...DEFAULTS, requireTwoStep: true });
    for (const requireTwoStep of [true, false]) {
      expect(await save(lee, { version: 2, ...DEFAULTS, requireTwoStep })).toEqual(refusal("two_step_setup_required"));
    }
    expect(await stored(admin.installed)).toEqual({ version: 2, ...DEFAULTS, requireTwoStep: true });
  });

  it("Standard account: refused administrator_only whatever the key; signed out: not_signed_in; nothing written", async () => {
    const admin = await annWithRow("standard");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    for (const env of [admin.installed.env, withoutKey(admin.installed)]) {
      expect(await save(sam, { version: 1, ...DEFAULTS, requireTwoStep: true }, { env })).toEqual(refusal("administrator_only"));
      expect(await save(admin, { version: 1, ...DEFAULTS, requireTwoStep: true }, { env, cookies: {} })).toEqual(refusal("not_signed_in"));
    }
    expect(await stored(admin.installed)).toEqual({ version: 1, ...DEFAULTS, requireTwoStep: false });
    expect(await settingEntries(admin.installed)).toEqual([]);
  });
});

describe("Refusals carry no value (criterion 15; AD-22)", { timeout: 120_000 }, () => {
  it("no refusal, reply, entry or stored settings row holds the deployment key, another key, a code or the password", async () => {
    const { who, on } = await annTurnedOn("no-value");
    const other = newDeploymentKey();
    const secrets = [String((who.installed.env as unknown as { DEPLOYMENT_KEY: string }).DEPLOYMENT_KEY), other, on.secretText, on.confirmCode, ...on.recoveryCodes, GATE_PASSWORD];
    const lee = await gateAccountOn(who.installed, { email: "lee@acme.test", name: "Lee Admin", role: "administrator" });
    const turnOn = { version: 1, ...DEFAULTS, requireTwoStep: true };
    expect((await save(who, turnOn, { env: withKey(who.installed, other), secrets })).code).toBe("deployment_key_mismatch");
    expect((await save(lee, turnOn, { secrets })).code).toBe("two_step_self_required");
    expect((await save(who, { ...turnOn, version: 9 }, { secrets })).code).toBe("settings_changed");
    const reply = await saveOk(who, turnOn, { secrets });
    const settingsRow = await runInDurableObject(who.installed.stub, (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${INSTALLATION_SETTINGS_TABLE}`).toArray());
    const text = JSON.stringify([reply, await settingEntries(who.installed), settingsRow]);
    // `includes`, so a failure prints no secret.
    secrets.forEach((secret, n) => expect(text.includes(secret), `secret ${n}`).toBe(false));
  });
});
