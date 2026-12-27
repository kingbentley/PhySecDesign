import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import type { HttpEmailService } from "../shared/email";
import { REFUSALS, type RefusalCode } from "../shared/refusal";
import { ROUTE_LIST, ROUTES } from "../shared/routes";
import { secretAssociatedData, settingsEmailReply, settingsReadReply, type EmailGroup, type SettingsEmailReply } from "../shared/settings";
import { toBase64Url } from "../server/auth/session";
import type { Env } from "../server/env";
import { EMAIL_SETTINGS_TABLE } from "../server/installation/emailStore";
import type { Installation } from "../server/installation/Installation";
import { DEPLOYMENT_KEY_TABLE } from "../server/installation/keyGuard";
import { INSTALLATION_SETTINGS_TABLE, SETTINGS_SECRETS_TABLE } from "../server/installation/settingsStore";
import { SETTINGS_TABLE } from "../server/installation/setupStore";
import { gateAccountOn, gateAdministrator, get, ORIGIN, post, type GateBrowser, type Installed, type RequestOptions, type Wrap } from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// The Email group's storage, save and read (story 1.17, spec 1; D-1, D-11 to D-15, D-19): the
// administrator-only POST that saves a service with its sender and key, or turns email off, given the
// group's version. Owns criteria 2 and 22. Nothing is sent: no test here needs a service.
//
// Every key is made at run time, kept in memory only and never printed: a check that involves a key or
// its ciphertext compares booleans, so a failure names the place and shows only true or false. The
// console is captured while each test runs, and no line may hold a key made or a ciphertext stored.

const PATH = ROUTES.settingsEmail.path;
const SENDER = "survey@acme.test";
const VERIFIED_AT = Date.UTC(2026, 11, 17, 9, 0, 0);
const OFF: EmailGroup = { version: 1, service: "off", sender: null, key: null, smtp: null, password: null, working: false, lastAcceptedAt: null, lastFailure: null };

/** Every service key and ciphertext this file has seen, for the console check; never printed. */
const secrets: string[] = [];

/** A made-up service key: random base64url characters with `~` among its last 4, `length` characters in all. */
function madeKey(length = 36): string {
  let body = "";
  while (body.length < length - 3) body += toBase64Url(crypto.getRandomValues(new Uint8Array(48)));
  const key = `${body.slice(0, length - 3)}~${toBase64Url(crypto.getRandomValues(new Uint8Array(3))).slice(0, 2)}`;
  secrets.push(key);
  return key;
}

/** A console argument as text: an Error, at any depth, with its message, stack and cause, which JSON leaves out. */
function shown(arg: unknown): string {
  if (typeof arg === "string") return arg;
  const withErrors = (_key: string, value: unknown) =>
    value instanceof Error ? { ...value, name: value.name, message: value.message, stack: value.stack, cause: value.cause } : value;
  return JSON.stringify(arg, withErrors) ?? String(arg);
}

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const;
let lines: string[] = [];
let saved: ((...args: unknown[]) => void)[] = [];
beforeEach(() => {
  lines = [];
  saved = CONSOLE_METHODS.map((method) => console[method]);
  for (const method of CONSOLE_METHODS) {
    console[method] = (...args: unknown[]) => {
      lines.push(args.map(shown).join(" "));
    };
  }
});
afterEach(() => {
  CONSOLE_METHODS.forEach((method, index) => (console[method] = saved[index]!));
  const leaked = lines.some((line) => secrets.some((secret) => line.includes(secret)));
  expect(leaked, "a console line holds a service key or its ciphertext").toBe(false);
});

type Answer = { status: number; code?: string; field?: string; body?: SettingsEmailReply; text: string };

async function answer(response: Response): Promise<Answer> {
  const text = await response.text();
  if (response.status === 200) {
    const body = JSON.parse(text) as SettingsEmailReply;
    expect(settingsEmailReply.safeParse(body).success, "the reply is the declared one").toBe(true);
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

type Body = { version: number; service: string; sender?: string; key?: unknown };

async function save(who: GateBrowser, body: Body, options: { env?: Env } & RequestOptions = {}): Promise<Answer> {
  const { env, ...request } = options;
  return answer(await post(env ?? who.installed.env, PATH, { accountId: who.accountId, ...body }, { cookies: who.cookies, ...request }));
}

async function saveOk(who: GateBrowser, body: Body, env?: Env): Promise<SettingsEmailReply> {
  const reply = await save(who, body, { env });
  expect([reply.status, reply.code ?? null]).toEqual([200, null]);
  return reply.body!;
}

/** A refusal's status, code and field only: never its text. */
const refusal = (reply: Answer) => ({ status: reply.status, code: reply.code, ...(reply.field === undefined ? {} : { field: reply.field }) });
const refusedAs = (code: RefusalCode, field?: string) => ({ status: REFUSALS[code].status, code, ...(field === undefined ? {} : { field }) });

/** The Email group as the settings read answers it, with the read's whole text. */
async function read(who: GateBrowser): Promise<{ email: EmailGroup; text: string }> {
  const response = await get(who.installed.env, ROUTES.settings.path, { cookies: who.cookies });
  expect(response.status).toBe(200);
  const text = await response.text();
  const body = JSON.parse(text) as { email: EmailGroup };
  expect(settingsReadReply.safeParse(body).success, "the read is the declared one").toBe(true);
  return { email: body.email, text };
}

type SecretRow = { name: string; ciphertext: string; last4: string; saved_at: number; saved_by: string; saved_by_name: string };

/** The `settings_secrets` row of the service key, or null. */
function keyRow(installed: Installed, name = "email_service_key"): Promise<SecretRow | null> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const row = state.storage.sql.exec<SecretRow>(`SELECT * FROM ${SETTINGS_SECRETS_TABLE} WHERE name = ?`, name).toArray()[0];
    if (row) secrets.push(row.ciphertext);
    return row ?? null;
  });
}

function exec(installed: Installed, statement: string, ...bindings: SqlStorageValue[]): Promise<void> {
  return runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(statement, ...bindings));
}

/** Marks the group as tested, accepted and once failed, as builds 2 and 4 will. */
function markWorking(installed: Installed): Promise<void> {
  return exec(
    installed,
    `UPDATE ${EMAIL_SETTINGS_TABLE} SET verified_at = ?, accepted_at = ?, last_failure_at = ?, last_failure = ? WHERE id = 1`,
    VERIFIED_AT,
    VERIFIED_AT + 1000,
    VERIFIED_AT + 2000,
    JSON.stringify({ outcome: "refused", status: 403 }),
  );
}

/** Decrypts a stored ciphertext with the installation's deployment key and the given associated data: a service's own, by default Resend's. */
function decrypted(installed: Installed, ciphertext: string, associatedData = secretAssociatedData("email_service_key", "resend")): Promise<string | null> {
  return runInDurableObject(installed.stub, async (instance: Installation) => {
    const bytes = await instance.keyGuard.decrypt(installed.env.DEPLOYMENT_KEY, ciphertext, associatedData);
    return bytes ? new TextDecoder().decode(bytes) : null;
  });
}

const SNAPSHOT_TABLES = [EMAIL_SETTINGS_TABLE, SETTINGS_SECRETS_TABLE, DEPLOYMENT_KEY_TABLE, INSTALLATION_SETTINGS_TABLE, SETTINGS_TABLE];

/** Every settings table, the deployment key's fingerprint and the whole activity log, as text. */
function snapshot(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (instance: Installation, state) =>
    JSON.stringify([
      ...SNAPSHOT_TABLES.map((table) => [table, state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray()]),
      ["activity", instance.activityLog.read({}, null, 500).entries],
    ]),
  );
}

/** Runs `work` and checks that it wrote nothing: tables and activity unchanged (compared, never printed). */
async function writesNothing(installed: Installed, what: string, work: () => Promise<void>): Promise<void> {
  const before = await snapshot(installed);
  await work();
  expect((await snapshot(installed)) === before, `${what}: nothing written`).toBe(true);
}

/** The settings entries, oldest first. */
async function settingsEntries(installed: Installed): Promise<ActivityEntry[]> {
  const entries = await runInDurableObject(installed.stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
  return entries.filter((entry) => entry.kind === "setting_changed" || entry.kind === "setting_secret_changed").reverse();
}
const details = (entries: ActivityEntry[]) => entries.map((entry) => entry.detail);

/** Stores a deployment-key fingerprint under `key`, as a first encrypted value under it would. */
function pinFingerprint(installed: Installed, key: string): Promise<void> {
  return runInDurableObject(installed.stub, async (instance: Installation, state) => {
    const pending = await instance.keyGuard.encrypt(key, new TextEncoder().encode("another value"), "test:pin");
    state.storage.transactionSync(() => pending.commit());
  });
}

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });

/** Fails the first call to `operation` as a bare reset would, after the object answered (settings-store.test.ts's). */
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

const holds = (text: string, ...values: string[]) => values.some((value) => text.includes(value));

/** An administrator whose installation has email on with Resend, at version 2. */
async function withEmailOn(name: string): Promise<{ admin: GateBrowser; key: string }> {
  const admin = await gateAdministrator(`email-settings:${name}`);
  const key = madeKey();
  await saveOk(admin, { version: 1, service: "resend", sender: SENDER, key });
  return { admin, key };
}

describe("the route (D-11, D-13)", () => {
  it("is the administrator-only POST, binding the page's account and counting as use", () => {
    const route = ROUTES.settingsEmail;
    expect([route.id, route.method, route.path, route.class]).toEqual(["settingsEmail", "POST", "/api/v1/settings/email", "administratorOnly"]);
    expect(route.bindsAccount).toBe(true);
    expect(route.countsAsUse).toBe(true);
    expect(ROUTE_LIST.filter((candidate) => candidate.path === PATH).map((candidate) => candidate.id)).toEqual(["settingsEmail"]);
  });
});

describe("saving (criteria 2, 22)", { timeout: 120_000 }, () => {
  it("Off at first: no row is off at version 1, and reading writes nothing", async () => {
    const admin = await gateAdministrator("email-settings:first");
    await writesNothing(admin.installed, "a read", async () => expect((await read(admin)).email).toEqual(OFF));
  });

  it("First save: the key encrypted, last 4 only, in no reply; version 2 and three entries", async () => {
    const admin = await gateAdministrator("email-settings:save");
    const key = madeKey();
    const reply = await save(admin, { version: 1, service: "resend", sender: "  Survey@Acme.Test ", key: ` ${key}\n` });
    expect(reply.status).toBe(200);
    const row = (await keyRow(admin.installed))!;
    expect(row.ciphertext.startsWith("v1."), "the stored value is a v1. ciphertext").toBe(true);
    expect((await decrypted(admin.installed, row.ciphertext)) === key, "the ciphertext decrypts to the trimmed key").toBe(true);
    expect(row.last4 === key.slice(-4), "the stored last 4 are the key's").toBe(true);

    const { email, changes } = reply.body!;
    expect(email).toEqual({
      version: 2,
      service: "resend",
      sender: SENDER,
      key: { last4: row.last4, savedAt: new Date(row.saved_at).toISOString(), savedByName: admin.name },
      smtp: null,
      password: null,
      working: false,
      lastAcceptedAt: null,
      lastFailure: null,
    });
    expect(changes).toEqual([
      { setting: "email_service", from: "off", to: "resend" },
      { setting: "email_sender", from: null, to: SENDER },
      { setting: "email_service_key", change: "saved" },
    ]);
    const shown = await read(admin);
    expect(shown.email).toEqual(email);
    for (const [what, text] of [["the save's reply", reply.text], ["the read", shown.text]] as const) {
      expect(holds(text, key, key.slice(0, -4), row.ciphertext), `${what} holds the key, more of it than its last 4, or its ciphertext`).toBe(false);
    }

    const entries = await settingsEntries(admin.installed);
    expect(details(entries)).toEqual([
      { setting: "email_service", from: "off", to: "resend", viaAdministration: true },
      { setting: "email_sender", from: null, to: SENDER, viaAdministration: true },
      { setting: "email_service_key", change: "saved", viaAdministration: true },
    ]);
    expect(entries.map((entry) => describeEntry(entry, (iso) => iso).detail)).toEqual([
      "Email service: from Off to Resend.",
      `Sender address: from None to ${SENDER}.`,
      "Email service key saved.",
    ]);
    for (const entry of entries) {
      expect(entry.actor).toEqual({ kind: "account", id: admin.accountId, name: admin.name, email: admin.email, via: null });
      expect(marksOf(entry)).toEqual(["administrative"]);
    }
  });

  it("The ciphertext names its service: each service's key decrypts as its own, not as the other's, the setting's alone or the map key's", async () => {
    const admin = await gateAdministrator("email-settings:names-service");
    const services: [HttpEmailService, HttpEmailService][] = [["resend", "postmark"], ["postmark", "resend"]];
    for (const [index, [service, other]] of services.entries()) {
      const key = madeKey();
      await saveOk(admin, { version: 1 + index, service, sender: SENDER, key });
      const { ciphertext } = (await keyRow(admin.installed))!;
      expect((await decrypted(admin.installed, ciphertext, `settings:email_service_key:${service}`)) === key, `${service}: decrypts as its own`).toBe(true);
      expect(secretAssociatedData("email_service_key", service)).toBe(`settings:email_service_key:${service}`);
      for (const [what, associatedData] of [
        ["the other service's", `settings:email_service_key:${other}`],
        ["the setting's alone", "settings:email_service_key"],
        ["the map key's", "settings:google_maps_key"],
      ] as const) {
        expect((await decrypted(admin.installed, ciphertext, associatedData)) === null, `${service}: refused as ${what}`).toBe(true);
      }
    }
    // @ts-expect-error The email key's associated data cannot be made without naming a service.
    const unnamed = () => secretAssociatedData("email_service_key");
    // @ts-expect-error Nor for email turned off.
    const off = () => secretAssociatedData("email_service_key", "off");
    expect([typeof unnamed, typeof off]).toEqual(["function", "function"]);
  });

  it("Sender changed, no key sent: the sender stored, the key kept, working false, with no deployment key needed", async () => {
    const { admin, key } = await withEmailOn("sender");
    await markWorking(admin.installed);
    const working = (await read(admin)).email;
    expect([working.working, working.lastAcceptedAt, working.lastFailure]).toEqual([
      true,
      new Date(VERIFIED_AT + 1000).toISOString(),
      { at: new Date(VERIFIED_AT + 2000).toISOString(), failure: { outcome: "refused", status: 403 } },
    ]);
    const before = JSON.stringify(await keyRow(admin.installed));
    const reply = await saveOk(admin, { version: 2, service: "resend", sender: "plans@acme.test" }, withKey(admin.installed, undefined));
    expect(reply.changes).toEqual([{ setting: "email_sender", from: SENDER, to: "plans@acme.test" }]);
    expect(reply.email).toEqual({ ...working, version: 3, sender: "plans@acme.test", working: false, lastAcceptedAt: null, lastFailure: null });
    const kept = (await keyRow(admin.installed))!;
    expect(JSON.stringify(kept) === before, "the key's row is unchanged").toBe(true);
    expect((await decrypted(admin.installed, kept.ciphertext, secretAssociatedData("email_service_key", "resend"))) === key, "the kept key still decrypts for its service").toBe(true);
    expect(await settingsEntries(admin.installed)).toHaveLength(4);
  });

  it("Key replaced: a new key, and the same key again, are each replaced, clear working and write one entry", async () => {
    const { admin } = await withEmailOn("replace");
    const second = madeKey();
    for (const [index, what] of ["a new key", "the same key again"].entries()) {
      await markWorking(admin.installed);
      const reply = await saveOk(admin, { version: 2 + index, service: "resend", sender: SENDER, key: second });
      expect(reply.changes, what).toEqual([{ setting: "email_service_key", change: "replaced" }]);
      expect([reply.email.version, reply.email.working, reply.email.lastAcceptedAt, reply.email.lastFailure], what).toEqual([3 + index, false, null, null]);
      expect((await decrypted(admin.installed, (await keyRow(admin.installed))!.ciphertext)) === second, `${what}: the stored key is the one sent`).toBe(true);
    }
    expect(await settingsEntries(admin.installed)).toHaveLength(5);
  });

  it("Another service with its key: both change in one save, and the earlier service's key is gone", async () => {
    const { admin, key } = await withEmailOn("other-service");
    await markWorking(admin.installed);
    const next = madeKey();
    const reply = await saveOk(admin, { version: 2, service: "postmark", sender: SENDER, key: next });
    expect(reply.changes).toEqual([
      { setting: "email_service", from: "resend", to: "postmark" },
      { setting: "email_service_key", change: "replaced" },
    ]);
    expect([reply.email.service, reply.email.working]).toEqual(["postmark", false]);
    const { ciphertext } = (await keyRow(admin.installed))!;
    const stored = await decrypted(admin.installed, ciphertext, secretAssociatedData("email_service_key", "postmark"));
    expect((await decrypted(admin.installed, ciphertext)) === null, "the new key is refused under the earlier service's associated data").toBe(true);
    expect([stored === next, stored === key], "the stored key is the new service's, not the earlier one's").toEqual([true, false]);
  });

  it("No key sent to another service (criterion 22), or on a first save: refused on key, nothing written", async () => {
    const { admin } = await withEmailOn("no-key-other");
    await markWorking(admin.installed);
    await writesNothing(admin.installed, "another service without a key", async () => {
      expect(refusal(await save(admin, { version: 2, service: "postmark", sender: SENDER }))).toEqual(refusedAs("invalid_input", "key"));
    });
    const fresh = await gateAdministrator("email-settings:no-key-first");
    await writesNothing(fresh.installed, "a first save without a key", async () => {
      expect(refusal(await save(fresh, { version: 1, service: "resend", sender: SENDER }))).toEqual(refusedAs("invalid_input", "key"));
    });
  });
});

describe("the stored last failure, a save not repeated, and two at once", { timeout: 120_000 }, () => {
  it("An unknown last failure, or one that is not JSON: the read answers it as none, the other groups intact, and turning off still works", async () => {
    const { admin } = await withEmailOn("unknown-failure");
    await markWorking(admin.installed);
    const readAll = async () => {
      const { text } = await read(admin);
      const { email, ...others } = JSON.parse(text) as { email: EmailGroup };
      return { email, others };
    };
    const before = await readAll();
    expect(before.email.lastFailure).not.toBeNull();
    expect(Object.keys(before.others).sort()).toEqual(["agentAccess", "host", "installation", "maps", "signIn"]);
    for (const [what, stored] of [["an unknown outcome", JSON.stringify({ outcome: "bounced" })], ["not JSON", "refused 403"]] as const) {
      await exec(admin.installed, `UPDATE ${EMAIL_SETTINGS_TABLE} SET last_failure = ? WHERE id = 1`, stored);
      expect(await readAll(), what).toEqual({ email: { ...before.email, lastFailure: null }, others: before.others });
    }
    expect((await saveOk(admin, { version: 2, service: "off" })).email).toEqual({ ...OFF, version: 3 });
  });

  it("Not repeated: a bare reset after the committed save is answered as a change that may have been saved, after one call, with one save stored", async () => {
    const admin = await gateAdministrator("email-settings:reset", resetOnce("settingsEmail"));
    const reply = await save(admin, { version: 1, service: "resend", sender: SENDER, key: madeKey() });
    expect(refusal(reply)).toEqual(refusedAs("may_have_been_saved"));
    expect(admin.installed.calls.get("settingsEmail")).toBe(1);
    const { email } = await read(admin);
    expect([email.version, email.service, email.sender]).toEqual([2, "resend", SENDER]);
    expect(await settingsEntries(admin.installed)).toHaveLength(3);
  });

  it("Two first saves at once: one is saved, the other refused settings_changed, the winner's key stored, version 2 and three entries", async () => {
    const admin = await gateAdministrator("email-settings:at-once");
    const keys = [madeKey(), madeKey()];
    const replies = await Promise.all(keys.map((key) => save(admin, { version: 1, service: "resend", sender: SENDER, key })));
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, REFUSALS.settings_changed.status]);
    const winner = replies.findIndex((reply) => reply.status === 200);
    expect(refusal(replies[1 - winner]!)).toEqual(refusedAs("settings_changed"));
    const stored = await decrypted(admin.installed, (await keyRow(admin.installed))!.ciphertext);
    expect([stored === keys[winner], stored === keys[1 - winner]], "the stored key is the winner's, not the other's").toEqual([true, false]);
    expect((await read(admin)).email.version).toBe(2);
    expect(await settingsEntries(admin.installed)).toHaveLength(3);
  });
});

describe("turning email off (D-13)", { timeout: 120_000 }, () => {
  it("Off: the key's row and the sender gone, every mark cleared, three entries, with no deployment key; on again needs a key", async () => {
    const { admin } = await withEmailOn("off");
    await markWorking(admin.installed);
    const reply = await saveOk(admin, { version: 2, service: "off" }, withKey(admin.installed, undefined));
    expect(reply).toEqual({
      email: { ...OFF, version: 3 },
      changes: [
        { setting: "email_service", from: "resend", to: "off" },
        { setting: "email_sender", from: SENDER, to: null },
        { setting: "email_service_key", change: "removed" },
      ],
    });
    expect((await keyRow(admin.installed)) === null, "the key's row is deleted").toBe(true);
    expect((await read(admin)).email).toEqual(reply.email);
    const entries = (await settingsEntries(admin.installed)).slice(3);
    expect(entries.map((entry) => describeEntry(entry, (iso) => iso).detail)).toEqual([
      "Email service: from Resend to Off.",
      `Sender address: from ${SENDER} to None.`,
      "Email service key removed.",
    ]);
    await writesNothing(admin.installed, "on again without a key", async () => {
      expect(refusal(await save(admin, { version: 3, service: "resend", sender: SENDER }))).toEqual(refusedAs("invalid_input", "key"));
    });
  });

  it("Off under another deployment key: allowed", async () => {
    const { admin } = await withEmailOn("off-other-key");
    expect((await saveOk(admin, { version: 2, service: "off" }, withKey(admin.installed, newDeploymentKey()))).email).toEqual({ ...OFF, version: 3 });
  });

  it("Off when off, and the same values: no version, no entry, and a working group stays working", async () => {
    const admin = await gateAdministrator("email-settings:off-off");
    await writesNothing(admin.installed, "off when off", async () => {
      expect(await saveOk(admin, { version: 1, service: "off" })).toEqual({ email: OFF, changes: [] });
    });
    const on = (await withEmailOn("same")).admin;
    await markWorking(on.installed);
    await writesNothing(on.installed, "the same values", async () => {
      const reply = await saveOk(on, { version: 2, service: "resend", sender: ` ${SENDER.toUpperCase()}` });
      expect([reply.changes, reply.email.version, reply.email.working]).toEqual([[], 2, true]);
    });
  });

  it("The map key is untouched by the Email group's saves, and the Email group by the map key's", async () => {
    const admin = await gateAdministrator("email-settings:maps");
    const maps = (version: number, googleMapsKey: string | null) =>
      post(admin.installed.env, ROUTES.settingsMaps.path, { accountId: admin.accountId, version, googleMapsKey }, { cookies: admin.cookies });
    expect((await maps(1, madeKey())).status).toBe(200);
    const before = JSON.stringify(await keyRow(admin.installed, "google_maps_key"));
    await saveOk(admin, { version: 1, service: "resend", sender: SENDER, key: madeKey() });
    await saveOk(admin, { version: 2, service: "off" });
    expect(JSON.stringify(await keyRow(admin.installed, "google_maps_key")) === before, "the map key's row is unchanged").toBe(true);
    await saveOk(admin, { version: 3, service: "resend", sender: SENDER, key: madeKey() });
    const email = (await read(admin)).email;
    expect((await maps(2, null)).status).toBe(200);
    expect((await read(admin)).email).toEqual(email);
  });
});

describe("order of checks (D-12, D-13, D-14)", { timeout: 120_000 }, () => {
  it("Stale, with any fault besides: settings_changed, nothing written", async () => {
    const { admin } = await withEmailOn("stale");
    const noKey = withKey(admin.installed, undefined);
    const stale: [string, Body, Env?][] = [
      ["a save", { version: 1, service: "resend", sender: "plans@acme.test" }],
      ["the same values", { version: 1, service: "resend", sender: SENDER }],
      ["off", { version: 1, service: "off" }],
      ["a later version", { version: 3, service: "off" }],
      ["another service without a key", { version: 1, service: "postmark", sender: SENDER }],
      ["a key with no deployment key", { version: 1, service: "resend", sender: SENDER, key: madeKey() }, noKey],
    ];
    await writesNothing(admin.installed, "stale saves", async () => {
      for (const [what, body, env] of stale) expect(refusal(await save(admin, body, { env })), what).toEqual(refusedAs("settings_changed"));
    });

    // Before a first save too: the http: address, the missing key and the deployment key all wait.
    const fresh = await gateAdministrator("email-settings:stale-first");
    await exec(fresh.installed, `UPDATE ${SETTINGS_TABLE} SET public_address = 'http://survey.acme.test' WHERE id = 1`);
    await writesNothing(fresh.installed, "a stale first save", async () => {
      for (const key of [undefined, madeKey()]) {
        const reply = await save(fresh, { version: 2, service: "resend", sender: SENDER, ...(key ? { key } : {}) }, { env: withKey(fresh.installed, undefined) });
        expect(refusal(reply), key ? "with a key" : "without a key").toEqual(refusedAs("settings_changed"));
      }
    });
  });

  it("Deployment key missing: refused deployment_key_missing, nothing written; a standard user is still administrator_only", async () => {
    const admin = await gateAdministrator("email-settings:no-deployment-key");
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const env = withKey(admin.installed, undefined);
    const body = () => ({ version: 1, service: "resend", sender: SENDER, key: madeKey() });
    await writesNothing(admin.installed, "no deployment key", async () => {
      expect(refusal(await save(admin, body(), { env }))).toEqual(refusedAs("deployment_key_missing"));
      expect(refusal(await save(standard, body(), { env }))).toEqual(refusedAs("administrator_only"));
    });
  });

  it("Deployment key different, or gone once one was used: refused deployment_key_mismatch, nothing written; a standard user is still administrator_only", async () => {
    const admin = await gateAdministrator("email-settings:other-deployment-key");
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    await pinFingerprint(admin.installed, newDeploymentKey());
    const body = () => ({ version: 1, service: "resend", sender: SENDER, key: madeKey() });
    await writesNothing(admin.installed, "another deployment key", async () => {
      expect(refusal(await save(admin, body()))).toEqual(refusedAs("deployment_key_mismatch"));
      expect(refusal(await save(admin, body(), { env: withKey(admin.installed, undefined) }))).toEqual(refusedAs("deployment_key_mismatch"));
      expect(refusal(await save(standard, body()))).toEqual(refusedAs("administrator_only"));
    });
    // Over a saved group, the earlier key stays.
    const { admin: on } = await withEmailOn("replace-other-key");
    await markWorking(on.installed);
    await writesNothing(on.installed, "a replacement under another deployment key", async () => {
      const reply = await save(on, { version: 2, service: "resend", sender: "plans@acme.test", key: madeKey() }, { env: withKey(on.installed, newDeploymentKey()) });
      expect(refusal(reply)).toEqual(refusedAs("deployment_key_mismatch"));
    });
  });

  it("Public address http:, not loopback: turning on is refused before a missing key and the deployment key, nothing written; turning off is allowed", async () => {
    const admin = await gateAdministrator("email-settings:http");
    const plain = (installed: Installed) => exec(installed, `UPDATE ${SETTINGS_TABLE} SET public_address = 'http://survey.acme.test' WHERE id = 1`);
    await plain(admin.installed);
    await writesNothing(admin.installed, "turning on over http:", async () => {
      const on = { version: 1, service: "resend", sender: SENDER };
      expect(refusal(await save(admin, { ...on, key: madeKey() }))).toEqual(refusedAs("email_needs_https"));
      expect(refusal(await save(admin, on))).toEqual(refusedAs("email_needs_https"));
      expect(refusal(await save(admin, { ...on, key: madeKey() }, { env: withKey(admin.installed, undefined) }))).toEqual(refusedAs("email_needs_https"));
    });
    const { admin: on } = await withEmailOn("http-off");
    await plain(on.installed);
    expect((await saveOk(on, { version: 2, service: "off" })).email).toEqual({ ...OFF, version: 3 });
  });

  it("A loopback or https: address: turning on is saved", async () => {
    const admin = await gateAdministrator("email-settings:loopback");
    let version = 1;
    for (const address of ["http://localhost:8787", "http://127.0.0.1:8787", "http://[::1]:8787", "http://app.localhost", ORIGIN]) {
      await exec(admin.installed, `UPDATE ${SETTINGS_TABLE} SET public_address = ? WHERE id = 1`, address);
      expect((await saveOk(admin, { version, service: "postmark", sender: SENDER, key: madeKey() })).email.service, address).toBe("postmark");
      await saveOk(admin, { version: version + 1, service: "off" });
      version += 2;
    }
  });
});

describe("who may save (the gate)", { timeout: 120_000 }, () => {
  it("Not signed in, standard, another account's page, owing set-up, wrong origin: refused as every settings save, nothing written", async () => {
    const admin = await gateAdministrator("email-settings:gate");
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const other = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Admin", role: "administrator" });
    const bodies: Body[] = [
      { version: 1, service: "resend", sender: SENDER, key: madeKey() },
      { version: 1, service: "off" },
    ];
    await writesNothing(admin.installed, "refused callers", async () => {
      for (const body of bodies) {
        expect(refusal(await save(admin, body, { cookies: {} })), "not signed in").toEqual(refusedAs("not_signed_in"));
        expect(refusal(await save(standard, body)), "standard").toEqual(refusedAs("administrator_only"));
        expect(refusal(await save({ ...admin, accountId: other.accountId }, body)), "another account's page").toEqual(refusedAs("account_changed"));
        expect(refusal(await save(admin, body, { origin: "https://elsewhere.example.test" })), "another origin").toEqual(refusedAs("origin_refused"));
        expect(refusal(await save(admin, body, { origin: null })), "no origin").toEqual(refusedAs("origin_refused"));
        expect(refusal(await save(admin, body, { header: null })), "without the app's header").toEqual(refusedAs("origin_refused"));
      }
    });
    await exec(
      admin.installed,
      `INSERT INTO ${INSTALLATION_SETTINGS_TABLE} (id, session_idle_minutes, invitation_days, standard_users_create, require_two_step) VALUES (1, 1440, 7, 0, 1)`,
    );
    await writesNothing(admin.installed, "owing set-up", async () => {
      for (const body of bodies) expect(refusal(await save(admin, body)), "owing set-up").toEqual(refusedAs("two_step_setup_required"));
    });
  });
});

describe("the input's bounds (D-1, D-2)", { timeout: 120_000 }, () => {
  it("A key with a line break, a space, 19 or 201 characters: refused on key, nothing written, the value not repeated", async () => {
    const admin = await gateAdministrator("email-settings:bounds");
    const broken = (inside: string) => {
      const made = madeKey();
      const key = `${made.slice(0, 18)}${inside}${made.slice(18)}`;
      secrets.push(key);
      return key;
    };
    await writesNothing(admin.installed, "keys out of bounds", async () => {
      for (const [what, key] of [["a line break", broken("\n")], ["a space", broken(" ")], ["19 characters", madeKey(19)], ["201 characters", madeKey(201)]] as const) {
        const reply = await save(admin, { version: 1, service: "resend", sender: SENDER, key });
        expect(refusal(reply), what).toEqual(refusedAs("invalid_input", "key"));
        expect(holds(reply.text, key, key.slice(0, 12), key.slice(-4)), `${what}: the reply repeats the value`).toBe(false);
      }
    });
    for (const [index, length] of [20, 200].entries()) {
      expect((await saveOk(admin, { version: 1 + index, service: "resend", sender: SENDER, key: madeKey(length) })).email.version, `${length} characters`).toBe(2 + index);
    }
  });

  it("An unknown service, a missing or bad sender, and anything sent beside off: refused by field, nothing written", async () => {
    const { admin } = await withEmailOn("shapes");
    await writesNothing(admin.installed, "other shapes", async () => {
      expect(refusal(await save(admin, { version: 2, service: "later-service", sender: SENDER }))).toEqual(refusedAs("invalid_input", "service"));
      expect(refusal(await save(admin, { version: 2, service: "resend" }))).toEqual(refusedAs("invalid_input", "sender"));
      expect(refusal(await save(admin, { version: 2, service: "resend", sender: "survey" }))).toEqual(refusedAs("invalid_input", "sender"));
      expect(refusal(await save(admin, { version: 2, service: "off", sender: SENDER }))).toEqual(refusedAs("invalid_input", "sender"));
      expect(refusal(await save(admin, { version: 2, service: "off", key: madeKey() }))).toEqual(refusedAs("invalid_input", "key"));
    });
  });
});
