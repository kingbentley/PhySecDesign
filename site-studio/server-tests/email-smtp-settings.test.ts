import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import { smtpHostField, smtpPasswordField, type SmtpServerDetails } from "../shared/email";
import { REFUSALS, type RefusalCode } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { secretAssociatedData, settingsEmailReply, settingsReadReply, type EmailGroup, type SettingsEmailReply, type SettingsReadReply } from "../shared/settings";
import { toBase64Url } from "../server/auth/session";
import { cleaned } from "../server/email/messages";
import type { Env } from "../server/env";
import { EMAIL_SENDS_TABLE, EMAIL_SETTINGS_TABLE, EMAIL_SMTP_TABLE, EMAIL_WAITING_TABLE } from "../server/installation/emailStore";
import { settingsEmailOperationInput, type Installation } from "../server/installation/Installation";
import { DEPLOYMENT_KEY_TABLE } from "../server/installation/keyGuard";
import { INSTALLATION_SETTINGS_TABLE, SETTINGS_SECRETS_TABLE } from "../server/installation/settingsStore";
import { SETTINGS_TABLE } from "../server/installation/setupStore";
import { ACCEPTED_SMTP_HOSTS, REFUSED_SMTP_HOSTS } from "../tests/fixtures/smtp-hosts.mjs";
import { gateAccountOn, gateAdministrator, get, post, readSession, type GateBrowser, type Installed, type RequestOptions } from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// SMTP settings in the store (story 1.18, spec 2; D-7, D-8, D-13, D-14, D-15): the Email group's third
// service, its details and its password, a stored service this version does not know, and the host's kind in
// the settings read. Owns criteria 16 and 17. Nothing is sent: no test here connects to a mail server (what
// is sent is in email-smtp-send.test.ts).
//
// Every user name, password and key is made at run time, kept in memory only and never printed: a check that
// involves one compares booleans, and whole replies are compared with the user name taken out. The console is
// captured while each test runs, and no line may hold one, nor a ciphertext stored, nor the mail server.

const SENDER = "survey@acme.test";
const HOST = "mail.acme.test";
const VERIFIED_AT = Date.UTC(2026, 11, 19, 9, 0, 0);

const hidden: string[] = [];
const random = (length: number) => {
  let text = "";
  while (text.length < length) text += toBase64Url(crypto.getRandomValues(new Uint8Array(48)));
  return text.slice(0, length);
};
const keep = (value: string) => {
  hidden.push(value);
  return value;
};
/** A made-up password or service key, with a `~` among its last 4 characters. */
const madeSecret = (length = 30) => keep(`${random(length - 3)}~${random(2)}`);
const madeUser = () => keep(`mailer-${random(12)}`);

function shown(arg: unknown): string {
  if (typeof arg === "string") return arg;
  const withErrors = (_key: string, value: unknown) =>
    value instanceof Error ? { ...value, name: value.name, message: value.message, stack: value.stack, cause: value.cause } : value;
  return JSON.stringify(arg, withErrors) ?? String(arg);
}

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const;
let lines: string[] = [];
let savedConsole: ((...args: unknown[]) => void)[] = [];
beforeEach(() => {
  lines = [];
  savedConsole = CONSOLE_METHODS.map((method) => console[method]);
  for (const method of CONSOLE_METHODS) {
    console[method] = (...args: unknown[]) => {
      lines.push(args.map(shown).join(" "));
    };
  }
});
afterEach(() => {
  CONSOLE_METHODS.forEach((method, index) => (console[method] = savedConsole[index]!));
  const leaked = lines.some((line) => line.includes(HOST) || hidden.some((value) => line.includes(value)));
  expect(leaked, "a console line holds a password, a user name, a key, a ciphertext or the mail server").toBe(false);
});

/** True when the text holds the password's last 4 characters, or any 8 of it in a row. */
const holdsPart = (text: string, secret: string) =>
  text.includes(secret.slice(-4)) || Array.from({ length: secret.length - 7 }, (_, at) => secret.slice(at, at + 8)).some((run) => text.includes(run));

type Answer = { status: number; code?: string; field?: string; body?: SettingsEmailReply; text: string };
type Body = { version: number; service: string; [field: string]: unknown };

async function save(who: GateBrowser, body: Body, options: { env?: Env } & RequestOptions = {}): Promise<Answer> {
  const { env, ...request } = options;
  const response = await post(env ?? who.installed.env, ROUTES.settingsEmail.path, { accountId: who.accountId, ...body }, { cookies: who.cookies, ...request });
  const text = await response.text();
  if (response.status === 200) {
    const reply = JSON.parse(text) as SettingsEmailReply;
    expect(settingsEmailReply.safeParse(reply).success, "the reply is the declared one").toBe(true);
    return { status: 200, body: reply, text };
  }
  const { error } = JSON.parse(text) as { error: { code: string; field?: string } };
  return { status: response.status, code: error.code, ...(error.field === undefined ? {} : { field: error.field }), text };
}

async function saveOk(who: GateBrowser, body: Body, env?: Env): Promise<SettingsEmailReply> {
  const reply = await save(who, body, { env });
  expect([reply.status, reply.code ?? null, reply.field ?? null]).toEqual([200, null, null]);
  return reply.body!;
}

const refusal = (reply: Answer) => ({ status: reply.status, code: reply.code, ...(reply.field === undefined ? {} : { field: reply.field }) });
const refusedAs = (code: RefusalCode, field?: string) => ({ status: REFUSALS[code].status, code, ...(field === undefined ? {} : { field }) });

async function readAll(who: GateBrowser, env = who.installed.env): Promise<{ reply: SettingsReadReply; text: string }> {
  const response = await get(env, ROUTES.settings.path, { cookies: who.cookies });
  expect(response.status).toBe(200);
  const text = await response.text();
  const reply = JSON.parse(text) as SettingsReadReply;
  expect(settingsReadReply.safeParse(reply).success, "the read is the declared one").toBe(true);
  return { reply, text };
}
const readEmail = async (who: GateBrowser): Promise<EmailGroup> => (await readAll(who)).reply.email;

/** The Worker's environment with another deployment key, or none. */
function withKey(installed: Installed, key: string | undefined): Env {
  const changed = { ...installed.env, DEPLOYMENT_KEY: key } as unknown as Env;
  if (key === undefined) delete (changed as { DEPLOYMENT_KEY?: unknown }).DEPLOYMENT_KEY;
  return changed;
}

type Row = Record<string, SqlStorageValue>;
const rows = (installed: Installed, query: string, ...bindings: SqlStorageValue[]): Promise<Row[]> =>
  runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<Row>(query, ...bindings).toArray());

/** The names of the stored secrets, with every ciphertext joining the console check. */
async function secretNames(installed: Installed): Promise<SqlStorageValue[]> {
  const stored = await rows(installed, `SELECT name, ciphertext FROM ${SETTINGS_SECRETS_TABLE} ORDER BY name`);
  for (const { ciphertext } of stored) keep(String(ciphertext));
  return stored.map(({ name }) => name!);
}
const smtpRows = (installed: Installed) => rows(installed, `SELECT * FROM ${EMAIL_SMTP_TABLE}`);

const plantSecret = (installed: Installed, name: string) =>
  rows(installed, `INSERT INTO ${SETTINGS_SECRETS_TABLE} (name, ciphertext, last4, saved_at, saved_by, saved_by_name) VALUES (?, 'v1.x.y', 'Ab3~', 1, 'x', 'Earlier Admin')`, name);
const plantSmtp = (installed: Installed) => rows(installed, `INSERT INTO ${EMAIL_SMTP_TABLE} (host, id, port, encryption, user) VALUES (?, 1, 465, 'tls', 'earlier')`, HOST);

/** Makes the group read as tested and accepted. */
const markWorking = (installed: Installed) => rows(installed, `UPDATE ${EMAIL_SETTINGS_TABLE} SET verified_at = ?, accepted_at = ? WHERE id = 1`, VERIFIED_AT, VERIFIED_AT);
const setAddress = (installed: Installed, address: string) => rows(installed, `UPDATE ${SETTINGS_TABLE} SET public_address = ? WHERE id = 1`, address);

/** The password as the store reads it for a send: whether it is the one expected, or the refusal's code; null without details. */
const readsAs = (installed: Installed, password: string, deploymentKey = installed.env.DEPLOYMENT_KEY): Promise<boolean | string | null> =>
  runInDurableObject(installed.stub, async (instance: Installation) => {
    const read = await instance.email.readDetails(deploymentKey);
    if (read === null) return null;
    if ("refusal" in read.attempt) return read.attempt.refusal.code;
    const details = read.attempt.value;
    return details.service === "smtp" ? details.smtp.password === password : "another service's";
  });

const SNAPSHOT_TABLES = [EMAIL_SETTINGS_TABLE, EMAIL_SMTP_TABLE, SETTINGS_SECRETS_TABLE, DEPLOYMENT_KEY_TABLE, INSTALLATION_SETTINGS_TABLE, SETTINGS_TABLE, EMAIL_SENDS_TABLE, EMAIL_WAITING_TABLE];
const snapshot = (installed: Installed): Promise<string> =>
  runInDurableObject(installed.stub, (instance: Installation, state) =>
    JSON.stringify([
      ...SNAPSHOT_TABLES.map((table) => [table, state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray()]),
      ["activity", instance.activityLog.read({}, null, 500).entries],
    ]),
  );

/** Runs `work` and checks that it wrote nothing (compared, never printed). */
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

/** A value with the user name taken out, so a comparison can be printed. */
const unnamed = (value: unknown, user: string): unknown => JSON.parse(JSON.stringify(value).replaceAll(user, "<user>"));

const details = (user: string): SmtpServerDetails => ({ host: "mail.acme.test", port: 465, encryption: "tls", user });

/** An administrator whose installation has an SMTP server saved, at version 2. */
async function withSmtp(name: string): Promise<{ admin: GateBrowser; user: string; password: string; smtp: SmtpServerDetails }> {
  const admin = await gateAdministrator(`email-smtp:${name}`);
  const user = madeUser();
  const password = madeSecret();
  const smtp = details(user);
  await saveOk(admin, { version: 1, service: "smtp", sender: SENDER, ...smtp, password });
  return { admin, user, password, smtp };
}

/** The same with Resend. */
async function withResend(name: string): Promise<GateBrowser> {
  const admin = await gateAdministrator(`email-smtp:${name}`);
  await saveOk(admin, { version: 1, service: "resend", sender: SENDER, key: madeSecret() });
  return admin;
}

describe("saving an SMTP server (criterion 16)", { timeout: 120_000 }, () => {
  it("Entries, and the password encrypted, in no reply: a first save gives version 2, six changes and six entries in order", async () => {
    const admin = await gateAdministrator("email-smtp:first");
    const user = madeUser();
    const password = madeSecret();
    const entered = { ...details(user), ...Object.fromEntries([["host", ` ${HOST.toUpperCase()} `]]) };
    const reply = await save(admin, { version: 1, service: "smtp", sender: SENDER, ...entered, user: ` ${user} `, password: ` ${password}\n` });
    expect(refusal(reply)).toEqual({ status: 200 });
    const changes = [
      { setting: "email_service", from: "off", to: "smtp" },
      { setting: "email_sender", from: null, to: SENDER },
      { setting: "email_smtp_server", from: null, to: { host: "mail.acme.test", port: 465 } },
      { setting: "email_smtp_encryption", from: null, to: "tls" },
      { setting: "email_smtp_user", from: null, to: "<user>" },
      { setting: "email_smtp_password", change: "saved" },
    ];
    expect(unnamed(reply.body!.changes, user)).toEqual(changes);
    const { email } = reply.body!;
    expect(unnamed(email, user)).toEqual({
      version: 2,
      service: "smtp",
      sender: SENDER,
      key: null,
      smtp: { host: "mail.acme.test", port: 465, encryption: "tls", user: "<user>" },
      password: { savedAt: expect.any(String), savedByName: admin.name },
      working: false,
      lastAcceptedAt: null,
      lastFailure: null,
    });

    const [secret] = await rows(admin.installed, `SELECT * FROM ${SETTINGS_SECRETS_TABLE}`);
    const ciphertext = keep(String(secret!.ciphertext));
    expect([secret!.name, secret!.last4, ciphertext.startsWith("v1.")]).toEqual(["email_smtp_password", "", true]);
    expect(await readsAs(admin.installed, password), "the stored password is the trimmed one").toBe(true);
    const read = await readAll(admin);
    expect(JSON.stringify(read.reply.email) === JSON.stringify(email), "the read answers the group as the save did").toBe(true);

    const entries = await settingsEntries(admin.installed);
    expect(unnamed(entries.map((entry) => entry.detail), user)).toEqual(changes.map((change) => ({ ...change, viaAdministration: true })));
    expect(entries.map((entry) => unnamed(describeEntry(entry, (iso) => iso).detail, user))).toEqual([
      "Email service: from Off to SMTP server.",
      `Sender address: from None to ${SENDER}.`,
      `Mail server: from None to ${HOST}, port 465.`,
      "Mail server encryption: from None to From the start.",
      "Mail server user name: from None to <user>.",
      "Mail server password saved.",
    ]);
    for (const entry of entries) expect(marksOf(entry)).toEqual(["administrative"]);
    const log = JSON.stringify(await rows(admin.installed, "SELECT * FROM activity_log"));
    for (const [what, text] of [["the save's reply", reply.text], ["the read", read.text], ["Activity", log]] as const) {
      expect(holdsPart(text, password) || text.includes(ciphertext), `${what} holds some of the password or its ciphertext`).toBe(false);
    }
  });

  it("Kept password (criterion 17): a new sender, then another encryption, without one; it still decrypts, and no deployment key is needed", async () => {
    const { admin, password, smtp } = await withSmtp("kept");
    const keyless = withKey(admin.installed, undefined);
    await markWorking(admin.installed);
    const first = await saveOk(admin, { version: 2, service: "smtp", sender: "plans@acme.test", ...smtp }, keyless);
    expect(first.changes).toEqual([{ setting: "email_sender", from: SENDER, to: "plans@acme.test" }]);
    expect([first.email.version, first.email.working, first.email.password !== null]).toEqual([3, false, true]);
    const second = await saveOk(admin, { version: 3, service: "smtp", sender: "plans@acme.test", ...smtp, encryption: "starttls" }, keyless);
    expect(second.changes).toEqual([{ setting: "email_smtp_encryption", from: "tls", to: "starttls" }]);
    expect(second.email.smtp?.encryption).toBe("starttls");
    expect(await readsAs(admin.installed, password)).toBe(true);
  });

  it("Another host, port or user needs the password (criterion 17): each alone is refused on password, nothing written; with one it is saved", async () => {
    const { admin, user, smtp } = await withSmtp("another");
    await markWorking(admin.installed);
    const changed: [string, Partial<SmtpServerDetails>, string][] = [
      ["host", { host: "other.acme.test" }, "email_smtp_server"],
      ["port", { port: 587 }, "email_smtp_server"],
      ["user name", { user: madeUser() }, "email_smtp_user"],
      ["user name in capitals", { user: keep(user.toUpperCase()) }, "email_smtp_user"],
    ];
    await writesNothing(admin.installed, "without a password", async () => {
      for (const [what, part] of changed) {
        expect(refusal(await save(admin, { version: 2, service: "smtp", sender: SENDER, ...smtp, ...part })), what).toEqual(refusedAs("invalid_input", "password"));
      }
    });
    let version = 2;
    for (const [what, part, setting] of changed) {
      const password = madeSecret();
      const reply = await saveOk(admin, { version, service: "smtp", sender: SENDER, ...smtp, ...part, password });
      expect(reply.changes.map((change) => change.setting), what).toEqual([setting, "email_smtp_password"]);
      expect(reply.changes[1], what).toEqual({ setting: "email_smtp_password", change: "replaced" });
      expect(await readsAs(admin.installed, password), what).toBe(true);
      version = (await saveOk(admin, { version: version + 1, service: "smtp", sender: SENDER, ...smtp, password: madeSecret() })).email.version;
    }
  });

  it("No password on a first save, for another service, or with none stored: refused on password, nothing written", async () => {
    const fresh = await gateAdministrator("email-smtp:needed-first");
    await writesNothing(fresh.installed, "a first save", async () => {
      expect(refusal(await save(fresh, { version: 1, service: "smtp", sender: SENDER, ...details(madeUser()) }))).toEqual(refusedAs("invalid_input", "password"));
    });
    // Also beside a leftover row and password for the same server.
    const resend = await withResend("needed-other");
    await plantSmtp(resend.installed);
    await plantSecret(resend.installed, "email_smtp_password");
    await writesNothing(resend.installed, "from Resend", async () => {
      expect(refusal(await save(resend, { version: 2, service: "smtp", sender: SENDER, ...details("earlier") }))).toEqual(refusedAs("invalid_input", "password"));
    });
    const { admin, smtp } = await withSmtp("needed-gone");
    await rows(admin.installed, `DELETE FROM ${SETTINGS_SECRETS_TABLE}`);
    await writesNothing(admin.installed, "with the password's row gone", async () => {
      expect(refusal(await save(admin, { version: 2, service: "smtp", sender: SENDER, ...smtp }))).toEqual(refusedAs("invalid_input", "password"));
    });
  });

  it("Rows mixed up do not decrypt (criterion 17): another host, port or user in the row, or another deployment key, is a mismatch", async () => {
    const { admin, password, user } = await withSmtp("mixed");
    const { installed } = admin;
    const set = (column: string, value: SqlStorageValue) => rows(installed, `UPDATE ${EMAIL_SMTP_TABLE} SET ${column} = ?`, value);
    for (const [column, other, own] of [["host", "other.acme.test", HOST], ["port", 587, 465], ["user", madeUser(), user]] as const) {
      await set(column, other);
      expect(await readsAs(installed, password), column).toBe("deployment_key_mismatch");
      await set(column, own);
      expect(await readsAs(installed, password), `${column} put back`).toBe(true);
    }
    expect(await readsAs(installed, password, newDeploymentKey())).toBe("deployment_key_mismatch");
    // The form of encryption is not part of what the password is tied to (D-8).
    await set("encryption", "starttls");
    expect(await readsAs(installed, password)).toBe(true);
  });

  it("The associated data: no two different servers and users give the same text", () => {
    const own = { host: "a.test", port: 1, user: "b" };
    expect(secretAssociatedData("email_smtp_password", own)).toBe('settings:email_smtp_password:["a.test",1,"b"]');
    const owners = [own, { ...own, host: "b.test" }, { ...own, port: 11 }, ...['b"', '",1,"b', "1,b", "1b", "\\b", '\\"b', " b"].map((user) => ({ ...own, user }))];
    expect(new Set(owners.map((owner) => secretAssociatedData("email_smtp_password", owner))).size).toBe(owners.length);
  });
});

describe("another service, and leftovers (D-8, D-14)", { timeout: 120_000 }, () => {
  it("Resend to SMTP gives seven changes; SMTP to Resend, and SMTP and Resend to Off: only the new one's secret and details remain", async () => {
    const admin = await withResend("there-and-back");
    const { installed } = admin;
    const user = madeUser();
    const toSmtp = await saveOk(admin, { version: 2, service: "smtp", sender: "plans@acme.test", ...details(user), password: madeSecret() });
    expect(unnamed(toSmtp.changes, user)).toEqual([
      { setting: "email_service", from: "resend", to: "smtp" },
      { setting: "email_sender", from: SENDER, to: "plans@acme.test" },
      { setting: "email_smtp_server", from: null, to: { host: "mail.acme.test", port: 465 } },
      { setting: "email_smtp_encryption", from: null, to: "tls" },
      { setting: "email_smtp_user", from: null, to: "<user>" },
      { setting: "email_service_key", change: "removed" },
      { setting: "email_smtp_password", change: "saved" },
    ]);
    expect(await secretNames(installed)).toEqual(["email_smtp_password"]);
    expect(toSmtp.email.key).toBeNull();
    expect(await settingsEntries(installed)).toHaveLength(3 + 7);

    const detailsGone = [
      { setting: "email_smtp_server", from: { host: "mail.acme.test", port: 465 }, to: null },
      { setting: "email_smtp_encryption", from: "tls", to: null },
      { setting: "email_smtp_user", from: "<user>", to: null },
      { setting: "email_smtp_password", change: "removed" },
    ];
    const toResend = await saveOk(admin, { version: 3, service: "resend", sender: "plans@acme.test", key: madeSecret() });
    expect(unnamed(toResend.changes, user)).toEqual([{ setting: "email_service", from: "smtp", to: "resend" }, ...detailsGone, { setting: "email_service_key", change: "saved" }]);
    expect([toResend.email.smtp, toResend.email.password]).toEqual([null, null]);
    expect([await secretNames(installed), await smtpRows(installed)]).toEqual([["email_service_key"], []]);
    await saveOk(admin, { version: 4, service: "off" });
    expect([await secretNames(installed), await smtpRows(installed)]).toEqual([[], []]);

    // Turning off needs no deployment key.
    const other = await withSmtp("to-off");
    const off = await saveOk(other.admin, { version: 2, service: "off" }, withKey(other.admin.installed, undefined));
    expect(unnamed(off.changes, other.user)).toEqual([
      { setting: "email_service", from: "smtp", to: "off" },
      { setting: "email_sender", from: SENDER, to: null },
      ...detailsGone,
    ]);
    expect(off.email).toEqual({ version: 3, service: "off", sender: null, key: null, smtp: null, password: null, working: false, lastAcceptedAt: null, lastFailure: null });
    expect([await secretNames(other.admin.installed), await smtpRows(other.admin.installed)]).toEqual([[], []]);
  });

  it("A leftover password and row beside Resend: the next save deletes both, also one that sends the same details; the map key stays", async () => {
    const admin = await withResend("leftover");
    const { installed } = admin;
    await post(installed.env, ROUTES.settingsMaps.path, { accountId: admin.accountId, version: 1, googleMapsKey: madeSecret() }, { cookies: admin.cookies });
    await plantSecret(installed, "email_smtp_password");
    await plantSmtp(installed);
    expect((await readEmail(admin)).smtp, "a leftover row is not answered").toBeNull();
    const reply = await saveOk(admin, { version: 2, service: "resend", sender: SENDER });
    expect([reply.email.version, reply.changes]).toEqual([3, [{ setting: "email_smtp_password", change: "removed" }]]);
    expect([await secretNames(installed), await smtpRows(installed)]).toEqual([["email_service_key", "google_maps_key"], []]);
  });

  it("A leftover service key beside SMTP: the next save removes it as a change, and the password stays; with both, Off gives seven changes", async () => {
    const { admin, password, smtp } = await withSmtp("leftover-key");
    await plantSecret(admin.installed, "email_service_key");
    const reply = await saveOk(admin, { version: 2, service: "smtp", sender: SENDER, ...smtp });
    expect(reply.changes).toEqual([{ setting: "email_service_key", change: "removed" }]);
    expect(await readsAs(admin.installed, password)).toBe(true);
    await plantSecret(admin.installed, "email_service_key");
    expect((await saveOk(admin, { version: 3, service: "off" })).changes).toHaveLength(7);
    expect(await secretNames(admin.installed)).toEqual([]);
  });

  it("A secret this version cannot name and a lone SMTP row: deleted by a save that changes nothing else, with no change, entry or version; a refused save deletes nothing", async () => {
    const admin = await withResend("unnamed");
    const { installed } = admin;
    await markWorking(installed);
    await plantSecret(installed, "email_later_secret");
    await plantSecret(installed, "emailXother");
    await plantSmtp(installed);
    await writesNothing(installed, "a stale save", async () => {
      expect(refusal(await save(admin, { version: 1, service: "off" }))).toEqual(refusedAs("settings_changed"));
    });
    const reply = await saveOk(admin, { version: 2, service: "resend", sender: SENDER });
    expect([reply.changes, reply.email.version, reply.email.working]).toEqual([[], 2, true]);
    expect(await settingsEntries(installed)).toHaveLength(3);
    // Only an `email_` secret is the Email group's.
    expect([await secretNames(installed), await smtpRows(installed)]).toEqual([["emailXother", "email_service_key"], []]);
  });

  it("Nothing changed: the same details and no password write nothing, and email still works; a password sent is always a change", async () => {
    const { admin, password, smtp } = await withSmtp("same");
    await markWorking(admin.installed);
    await writesNothing(admin.installed, "the same details", async () => {
      const reply = await saveOk(admin, { version: 2, service: "smtp", sender: SENDER, ...smtp });
      expect([reply.changes, reply.email.version, reply.email.working]).toEqual([[], 2, true]);
    });
    await rows(admin.installed, `INSERT INTO ${EMAIL_WAITING_TABLE} (kind, email, made_at, due_at) VALUES ('reset', 'x@acme.test', 1, 1)`);
    const again = await saveOk(admin, { version: 2, service: "smtp", sender: SENDER, ...smtp, password });
    expect([again.changes, again.email.version, again.email.working]).toEqual([[{ setting: "email_smtp_password", change: "replaced" }], 3, false]);
    expect(await rows(admin.installed, `SELECT id FROM ${EMAIL_WAITING_TABLE}`), "waiting resets dropped").toEqual([]);
  });
});

describe("order of checks and access (criterion 16)", { timeout: 120_000 }, () => {
  it("Order of checks: the version, the public address, the needed password, the deployment key; nothing written", async () => {
    const admin = await gateAdministrator("email-smtp:order");
    const { installed } = admin;
    const env = withKey(installed, undefined);
    const body = (version: number, password?: string) => ({ version, service: "smtp", sender: SENDER, ...details(madeUser()), ...(password ? { password } : {}) });
    await setAddress(installed, "http://survey.acme.test");
    await writesNothing(installed, "everything wrong", async () => {
      for (const password of [undefined, madeSecret()]) {
        expect(refusal(await save(admin, body(2, password), { env }))).toEqual(refusedAs("settings_changed"));
        expect(refusal(await save(admin, body(1, password), { env }))).toEqual(refusedAs("email_needs_https"));
      }
    });
    await setAddress(installed, "https://survey.acme.test");
    await writesNothing(installed, "with an https: address", async () => {
      expect(refusal(await save(admin, body(1), { env }))).toEqual(refusedAs("invalid_input", "password"));
      expect(refusal(await save(admin, body(1, madeSecret()), { env }))).toEqual(refusedAs("deployment_key_missing"));
    });
  });

  it("Deployment key missing or different: a save with a password is refused, one without works", async () => {
    const { admin, password, smtp } = await withSmtp("deployment-key");
    const envs = [withKey(admin.installed, undefined), withKey(admin.installed, newDeploymentKey())];
    await writesNothing(admin.installed, "with a password", async () => {
      for (const env of envs) {
        expect(refusal(await save(admin, { version: 2, service: "smtp", sender: SENDER, ...smtp, password: madeSecret() }, { env }))).toEqual(refusedAs("deployment_key_mismatch"));
      }
    });
    for (const [index, env] of envs.entries()) {
      expect((await saveOk(admin, { version: 2 + index, service: "smtp", sender: `plans${index}@acme.test`, ...smtp }, env)).email.version).toBe(3 + index);
    }
    expect(await readsAs(admin.installed, password)).toBe(true);
  });

  it("Access: a signed-out caller, a standard user, another account's page and another origin are refused, nothing written", async () => {
    const { admin, smtp } = await withSmtp("access");
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const other = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Admin", role: "administrator" });
    const body = { version: 2, service: "smtp", sender: SENDER, ...smtp, password: madeSecret() };
    await writesNothing(admin.installed, "refused callers", async () => {
      expect(refusal(await save(admin, body, { cookies: {} }))).toEqual(refusedAs("not_signed_in"));
      expect(refusal(await save(standard, body))).toEqual(refusedAs("administrator_only"));
      expect(refusal(await save({ ...admin, accountId: other.accountId }, body))).toEqual(refusedAs("account_changed"));
      expect(refusal(await save(admin, body, { origin: "https://elsewhere.example.test" }))).toEqual(refusedAs("origin_refused"));
      expect(refusal(await save(admin, body, { header: null }))).toEqual(refusedAs("origin_refused"));
      const read = await get(admin.installed.env, ROUTES.settings.path, { cookies: standard.cookies });
      expect(read.status).toBe(REFUSALS.administrator_only.status);
      expect((await read.text()).includes(smtp.user), "a standard user is shown the user name").toBe(false);
    });
  });
});

describe("the fields", { timeout: 120_000 }, () => {
  it("Out of bounds, missing, or another service's: refused by field, nothing written, no value repeated", async () => {
    const { admin, smtp } = await withSmtp("fields");
    const good = { version: 2, service: "smtp", sender: SENDER, ...smtp };
    const without = (field: string): Body => ({ ...good, [field]: undefined });
    const inside = (characters: string) => keep(`${random(10)}${characters}${random(10)}`);
    const resend = { version: 2, service: "resend", sender: SENDER, key: madeSecret() };
    const cases: [string, Body, string][] = [
      ...["https://mail.example.test", "mail.example.test:465", "mail example.test", "::1"].map((value): [string, Body, string] => [value, { ...good, ...Object.fromEntries([["host", value]]) }, "host"]),
      ["port 0", { ...good, port: 0 }, "port"],
      ["port 65536", { ...good, port: 65536 }, "port"],
      ["port 1.5", { ...good, port: 1.5 }, "port"],
      ["a port as text", { ...good, port: "465" }, "port"],
      ["another encryption", { ...good, encryption: "none" }, "encryption"],
      ["an empty user name", { ...good, user: "  " }, "user"],
      ["a user name with a line break", { ...good, user: inside("\n") }, "user"],
      ["a user name of 257 characters", { ...good, user: keep(random(257)) }, "user"],
      ["a 7-character password", { ...good, password: madeSecret(7) }, "password"],
      ["a 257-character password", { ...good, password: madeSecret(257) }, "password"],
      ["a password with a zero-width joiner", { ...good, password: inside("\u200D") }, "password"],
      ["a password with a line break", { ...good, password: inside("\r\n") }, "password"],
      ...["sender", "host", "port", "encryption", "user"].map((field): [string, Body, string] => [`no ${field}`, without(field), field]),
      ["a key for SMTP", { ...good, key: madeSecret() }, "key"],
      ["a host for Resend", { ...resend, host: "mail.acme.test" }, "host"],
      ["a password for Resend", { ...resend, password: madeSecret() }, "password"],
      ["a user name with off", { version: 2, service: "off", user: madeUser() }, "user"],
    ];
    await writesNothing(admin.installed, "refused fields", async () => {
      for (const [what, body, field] of cases) {
        const reply = await save(admin, body);
        expect(refusal(reply), what).toEqual(refusedAs("invalid_input", field));
        // As typed, and as JSON writes it: a line break in a value is escaped in the reply.
        const repeated = [body.password, body.key, body.user, body.host].some((value) =>
          typeof value === "string" && value.trim().length > 3 && [value, JSON.stringify(value).slice(1, -1)].some((written) => reply.text.includes(written)));
        expect(repeated, `${what}: the reply repeats a value`).toBe(false);
      }
    });
  });

  it("A password equal to its user name is refused on password, after trimming, before the version; with a saved password kept no user name can become it", async () => {
    const { admin, password, smtp } = await withSmtp("password-is-user");
    const body = { version: 2, service: "smtp", sender: SENDER, ...smtp };
    await writesNothing(admin.installed, "equal to the user name", async () => {
      for (const version of [2, 9]) {
        expect(refusal(await save(admin, { ...body, version, user: ` ${password}`, password: `${password} ` })), `version ${version}`).toEqual(refusedAs("invalid_input", "password"));
      }
      // The kept password is never compared: another user name needs it entered again (D-8).
      expect(refusal(await save(admin, { ...body, user: password }))).toEqual(refusedAs("invalid_input", "password"));
    });
    const operation = { gate: null, ...body, user: password, password };
    const issues = settingsEmailOperationInput.safeParse(operation).error?.issues.map((issue) => issue.path.join("."));
    expect(issues, "the operation's own input refuses it too").toEqual(["password"]);
  });

  it("A user name with an invisible character is refused on user, nothing written", async () => {
    const { admin, smtp } = await withSmtp("invisible");
    await writesNothing(admin.installed, "an invisible character", async () => {
      for (const inside of ["\u200B", "\u200D", "\u00AD", "\u202E", "\u2028", "\u2029"]) {
        const reply = await save(admin, { version: 2, service: "smtp", sender: SENDER, ...smtp, user: `mailer${inside}one`, password: madeSecret() });
        expect(refusal(reply), JSON.stringify(inside)).toEqual(refusedAs("invalid_input", "user"));
      }
    });
  });

  it("The host's rule takes and refuses in this runtime what it does in Node (tests/fixtures/smtp-hosts.mjs)", () => {
    const stored = (entered: string) => smtpHostField.safeParse(entered).data ?? null;
    expect(ACCEPTED_SMTP_HOSTS.map(({ entered }) => stored(entered))).toEqual(ACCEPTED_SMTP_HOSTS.map((host) => host.stored));
    expect(REFUSED_SMTP_HOSTS.filter((entered) => stored(entered) !== null)).toEqual([]);
  });

  it("The password's rule refuses exactly the characters that the cleaning of a reply would change (messages.ts)", () => {
    const differs: string[] = [];
    for (let code = 0; code <= 0x10ffff; code += 1) {
      const text = `pass${String.fromCodePoint(code)}word`;
      if (smtpPasswordField.safeParse(text).success !== (cleaned(text) === text)) differs.push(code.toString(16));
    }
    expect(differs).toEqual([]);
  });
});

describe("a stored service this version does not know (D-14)", { timeout: 120_000 }, () => {
  /** An installation whose stored, working service is a later version's, with a secret of its own. */
  async function withLater(name: string): Promise<GateBrowser> {
    const admin = await withResend(name);
    await markWorking(admin.installed);
    await rows(admin.installed, `UPDATE ${EMAIL_SETTINGS_TABLE} SET service = 'later-service'`);
    await rows(admin.installed, `UPDATE ${SETTINGS_SECRETS_TABLE} SET name = 'email_later_secret' WHERE name = 'email_service_key'`);
    return admin;
  }

  it("The read answers it as unknown, not working, and the other groups save; a sender the reply would refuse is answered as none", async () => {
    const admin = await withLater("unknown-read");
    expect(await readEmail(admin)).toMatchObject({ version: 2, service: "unknown", sender: SENDER, key: null, smtp: null, password: null, working: false });
    const maps = await post(admin.installed.env, ROUTES.settingsMaps.path, { accountId: admin.accountId, version: 1, googleMapsKey: madeSecret() }, { cookies: admin.cookies });
    expect(maps.status).toBe(200);
    await rows(admin.installed, `UPDATE ${EMAIL_SETTINGS_TABLE} SET sender = 'not an address'`);
    expect((await readEmail(admin)).sender).toBeNull();
    expect((await saveOk(admin, { version: 2, service: "off" })).changes).toEqual([{ setting: "email_service", from: "unknown", to: "off" }]);
  });

  it("Off is saved and logged from \"Unknown service\"; the secret with an unknown name is gone, and no entry or change names it", async () => {
    const admin = await withLater("unknown-off");
    const reply = await save(admin, { version: 2, service: "off" });
    expect(reply.body?.changes).toEqual([
      { setting: "email_service", from: "unknown", to: "off" },
      { setting: "email_sender", from: SENDER, to: null },
    ]);
    expect(reply.body?.email.version).toBe(3);
    expect(await secretNames(admin.installed)).toEqual([]);
    const entries = (await settingsEntries(admin.installed)).slice(3);
    expect(entries.map((entry) => describeEntry(entry, (iso) => iso).detail)).toEqual(["Email service: from Unknown service to Off.", `Sender address: from ${SENDER} to None.`]);
    expect(reply.text.includes("later") || JSON.stringify(entries).includes("later")).toBe(false);
  });

  it("A known service is saved with its secret, after the address check as from Off; without the secret it is refused", async () => {
    const services: [string, string, Partial<SmtpServerDetails>, string][] = [
      ["resend", "key", {}, "email_service_key"],
      ["smtp", "password", details(madeUser()), "email_smtp_password"],
    ];
    for (const [service, field, values, stored] of services) {
      const admin = await withLater(`unknown-${service}`);
      const { installed } = admin;
      const body = { version: 2, service, sender: SENDER, ...values };
      await setAddress(installed, "http://survey.acme.test");
      await writesNothing(installed, `${service} over http:`, async () => {
        expect(refusal(await save(admin, { ...body, [field]: madeSecret() })), service).toEqual(refusedAs("email_needs_https"));
      });
      await setAddress(installed, "https://survey.acme.test");
      await writesNothing(installed, `${service} without its secret`, async () => {
        expect(refusal(await save(admin, body)), service).toEqual(refusedAs("invalid_input", field));
      });
      const reply = await saveOk(admin, { ...body, [field]: madeSecret() });
      expect(reply.changes[0], service).toEqual({ setting: "email_service", from: "unknown", to: service });
      expect(await secretNames(installed), service).toEqual([stored]);
    }
  });

  it("Everything behaves as with email off: the signed-out read, the test, \"Email it\", \"Forgot password\", a notice and the job", async () => {
    const admin = await withLater("unknown-everywhere");
    const { installed } = admin;
    expect(await (await readSession(installed.env)).json()).toMatchObject({ signedIn: false, passwordResetByEmail: false });
    const asAdmin = (path: string, body: object) => post(installed.env, path, { accountId: admin.accountId, ...body }, { cookies: admin.cookies });
    const codeOf = async (response: Response) => ((await response.json()) as { error?: { code: string } }).error?.code;
    expect(await codeOf(await asAdmin(ROUTES.settingsEmailTest.path, { version: 1 }))).toBe("settings_changed");
    expect(await codeOf(await asAdmin(ROUTES.settingsEmailTest.path, { version: 2 }))).toBe("email_off");
    const invited = await asAdmin(ROUTES.invite.path, { email: "ivy@acme.test", name: "Ivy Invited", role: "standard" });
    const { link } = (await invited.json()) as { link: string };
    expect(await codeOf(await asAdmin(ROUTES.invitationEmail.path, { secret: keep(link.slice(link.indexOf("#") + 1)) }))).toBe("email_off");
    expect(await codeOf(await post(installed.env, ROUTES.passwordForgot.path, { email: admin.email }))).toBe("password_reset_email_off");
    const standard = await gateAccountOn(installed, { email: "sam@acme.test", name: "Sam Standard" });
    expect((await asAdmin(ROUTES.accountResetLink.path, { userId: standard.accountId })).status).toBe(200);
    expect(await rows(installed, `SELECT id FROM ${EMAIL_WAITING_TABLE}`), "no notice waits").toEqual([]);
    await runInDurableObject(installed.stub, async (instance: Installation) => {
      const now = Date.now();
      instance.email.addWaiting({ kind: "reset", email: admin.email, address: "192.0.2.1" }, now - 10_000);
      await instance.emailJob.run();
    });
    expect([await rows(installed, `SELECT id FROM ${EMAIL_WAITING_TABLE}`), await rows(installed, `SELECT id FROM ${EMAIL_SENDS_TABLE}`)]).toEqual([[], []]);
  });
});

describe("rows this version cannot read, and an earlier installation", { timeout: 120_000 }, () => {
  it("The SMTP row missing or unreadable: the read answers no details, and a save needs the password", async () => {
    const { admin, password, smtp } = await withSmtp("unreadable");
    const { installed } = admin;
    for (const [what, statement] of [
      ["an encryption of a later version", `UPDATE ${EMAIL_SMTP_TABLE} SET encryption = 'quic'`],
      ["a port out of range", `UPDATE ${EMAIL_SMTP_TABLE} SET encryption = 'tls', port = 70000`],
      ["no row", `DELETE FROM ${EMAIL_SMTP_TABLE}`],
    ] as const) {
      await rows(installed, statement);
      const email = await readEmail(admin);
      expect([email.service, email.smtp], what).toEqual(["smtp", null]);
      expect(await readsAs(installed, password), what).toBeNull();
      await writesNothing(installed, what, async () => {
        expect(refusal(await save(admin, { version: 2, service: "smtp", sender: SENDER, ...smtp })), what).toEqual(refusedAs("invalid_input", "password"));
      });
    }
    const next = madeSecret();
    const reply = await saveOk(admin, { version: 2, service: "smtp", sender: SENDER, ...smtp, password: next });
    expect(reply.changes.map((change) => change.setting)).toEqual(["email_smtp_server", "email_smtp_encryption", "email_smtp_user", "email_smtp_password"]);
    expect(await readsAs(installed, next)).toBe(true);
  });

  it("An installation made before this build: its key is kept, SMTP is saved, and no earlier table changes shape", async () => {
    const admin = await withResend("before");
    const { installed } = admin;
    const shapes = async () => {
      const tables = await rows(installed, `SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name <> ? ORDER BY name`, EMAIL_SMTP_TABLE);
      return Object.fromEntries(tables.map(({ name, sql }) => [String(name), String(sql).replace(/\s+/g, " ")]));
    };
    await rows(installed, `DROP TABLE ${EMAIL_SMTP_TABLE}`);
    const before = await shapes();
    // The two earlier tables this build's saves write, as story 1.17 made them.
    expect(before).toMatchObject({
      email_settings:
        "CREATE TABLE email_settings ( id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL DEFAULT 1, service TEXT NOT NULL, sender TEXT, verified_at INTEGER, accepted_at INTEGER, last_failure_at INTEGER, last_failure TEXT )",
      settings_secrets:
        "CREATE TABLE settings_secrets ( name TEXT PRIMARY KEY, ciphertext TEXT NOT NULL, last4 TEXT NOT NULL, saved_at INTEGER NOT NULL, saved_by TEXT NOT NULL, saved_by_name TEXT NOT NULL )",
    });
    await evictDurableObject(installed.stub);
    expect(await readEmail(admin)).toMatchObject({ version: 2, service: "resend", smtp: null, password: null });
    expect((await saveOk(admin, { version: 2, service: "resend", sender: "plans@acme.test" })).email.version).toBe(3);
    const kept = await runInDurableObject(installed.stub, async (instance: Installation) => {
      const read = await instance.email.readDetails(installed.env.DEPLOYMENT_KEY);
      return read !== null && "value" in read.attempt && read.attempt.value.service !== "smtp" && hidden.includes(read.attempt.value.key);
    });
    expect(kept, "the kept key still decrypts").toBe(true);
    const password = madeSecret();
    expect((await saveOk(admin, { version: 3, service: "smtp", sender: SENDER, ...details(madeUser()), password })).email.service).toBe("smtp");
    expect(await readsAs(installed, password)).toBe(true);
    expect(await shapes()).toEqual(before);
  });
});

describe("the host's kind (D-15)", { timeout: 120_000 }, () => {
  it("The read answers cloudflare, selfhost, or null for anything else", async () => {
    const admin = await gateAdministrator("email-smtp:host");
    expect((await readAll(admin)).reply.host, "the Cloudflare configuration's own").toBe("cloudflare");
    const hosts = [];
    for (const HOST_KIND of ["selfhost", undefined, null, "Cloudflare", ""]) hosts.push((await readAll(admin, { ...admin.installed.env, HOST_KIND } as Env)).reply.host);
    expect(hosts).toEqual(["selfhost", null, null, null, null]);
  });
});
