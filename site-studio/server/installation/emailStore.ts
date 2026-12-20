import type { Actor } from "../../shared/actor";
import type { EmailLimit } from "../../shared/activity";
import {
  EMAIL_SERVICE_CHOICES,
  emailFailure,
  emailSenderValue,
  smtpDetailsValue,
  type EmailFailure,
  type HttpEmailService,
  type SmtpServerDetails,
  type StoredEmailService,
} from "../../shared/email";
import { isStrictPublicAddress, secretAssociatedData, type EmailGroup, type SecretSettingName, type SettingChange, type SettingsEmailReply } from "../../shared/settings";
import { REAL_OUTSIDE, send, sendThroughServer, type EmailMessage, type Outside, type SendResult } from "../email/sender";
import type { SmtpDetails } from "../email/smtp";
import { emailStandIn } from "../env";
import { OperationRefusal } from "../objects/ObjectBase";
import { UNKNOWN_ADDRESS } from "../api/clientAddress";
import { keyAttempt, type KeyGuard } from "./keyGuard";
import { SETTINGS_SECRETS_TABLE, type SettingsStore } from "./settingsStore";
import { USERS_TABLE } from "./setupStore";

// The Email group (story 1.17, spec 1; D-1, D-11 to D-15, D-19) and what every send shares (spec 2; D-3,
// D-6, D-12, D-18) and the rows its job works through (spec 4; D-4): the one writer and reader of
// `email_settings`, `email_smtp`, `email_sends`, `email_limit_notes`, `email_waiting` and `email_requests`.
//
// - `email_settings` holds one row (`id = 1`): the group's version, the service, the sender, when a test
//   message was accepted since the last change (`verified_at`, the "working" mark, D-11; a mail server's
//   permanent refusal of the sign-in ends it too: story 1.18, D-25), when any
//   message was (`accepted_at`), and the last failure's time and reason (`shared/email.ts`'
//   `emailFailure` as JSON, never the service's words). No row means off and version 1. Created if
//   absent; no existing table changes shape.
// - `email_smtp` (story 1.18, D-13) holds one row (`id = 1`) while the service is `smtp`: the mail server's
//   host, port, form of encryption and user name. A row that is missing or that this version cannot read is
//   answered as no details, and one beside another service is not answered.
// - The service's secret is a row of `settings_secrets`, which `SettingsStore` owns: an HTTP service's key
//   (ciphertext and last 4 characters) or the mail server's password (ciphertext only, D-7). A save leaves
//   the stored service's own and no other.
// - A stored service this version does not know, left by a later one, is read as `unknown` by `row()` (story
//   1.18, D-14), without its working mark, so that every user of `workingAt` sees email off.
// - The save checks in this order, writing nothing for a refusal: the version; D-14's address rule when
//   the save turns email on; a needed key or password; the key guard's refusal; whether anything changed. A
//   password is needed unless the saved one was entered for the same host, port and user name (story 1.18,
//   D-8). A secret sent is always a change (`replaced`, the same one included), since secrets are never
//   compared. Any change raises the version, clears the marks and the last failure, and drops the waiting
//   reset rows.
// - Every save deletes the `email_` secrets and the `email_smtp` row that do not belong to the new choice,
//   whatever was stored before (story 1.18, D-14). Removing a secret this version can name is a change. One
//   it cannot name, and a leftover row, go with no entry and no change, and alone raise no version.
//
// Sending, for every kind of message, in this order:
// 1. `readDetails`, before the deciding step: the version, the service, the sender, a mail server's details and
//    the key or password are read together, and the secret decrypted as its service's own (D-27) or as that
//    server's and user's (story 1.18, D-8).
// 2. In the deciding step, `claim`: one row of `email_sends` for each message, at most 100 in a rolling
//    hour, made before the send and never given back, whatever the service answers (D-6). Over the limit
//    `noteLimit` says whether Activity is to name it: `email_limit_notes` keeps when it last did. The same
//    step keeps `workingMark` for step 4.
// 3. `deliver`, outside every step: at most 10 seconds over HTTP, 50 by SMTP (story 1.18, D-10).
// 4. `recordOutcome`, the one writer of the group's marks after a send. It does nothing when the group
//    changed since step 1, so a result never marks details it was not got with. Messages sent together
//    are recorded in the order the service answered, so the last failure is the last answer's, but for the
//    refused sign-in that stopped email, which stays until a test message (story 1.18, D-25).
//
// `email_waiting` holds the messages to send without anybody waiting: a reset link asked for (`reset`, the
// typed email) and an owner's notice (`reset_notice`, the account and the issuer). `emailJob.ts` holds the
// order they are worked through. Never a link or a secret; a typed email is never logged. An id is never
// used twice, so it says which of two rows was written first whatever the clock did. `claimed` is kept
// between tries, with the account the claim was made for; `started_at`, `link_id` and `version` only while
// a message is being sent.
//
// An owner's notice (spec 6; D-8) is written by the step that issues an administrator's reset link, while
// email is working (`addNotice`); a run that ends one without an acceptance logs it (`emailJob.ts`), so the
// rows that drop notices answer them.
//
// `email_requests` (spec 5; D-6) counts the "Forgot password" requests admitted, one row each: the network
// address key and the time, never the typed email. Rows an hour old are pruned, at most
// REQUEST_PRUNE_BATCH a request. A known address has at most REQUESTS_PER_HOUR in a rolling hour; an
// unknown one has no limit (story 1.3's D-11). Over the limit Activity names an address at most once an
// hour, and at most ADDRESS_NOTES_PER_HOUR addresses an hour, then one more entry saying more were (D-15).
// Of the requests of any 2 seconds at most NEW_RESETS_MAX write a waiting row, whatever emails they name
// (D-29), and every row is gone by the first run after 15 minutes, which bounds `email_waiting` while the
// machine's clock is not set back. One run ends before the next begins, and those rows wait for it: about 1,200
// short rows while a run's sends take 10 seconds, and about 5,200 while a mail server takes the 50 it may
// (story 1.18, D-10).

export const EMAIL_SETTINGS_TABLE = "email_settings";
export const EMAIL_SMTP_TABLE = "email_smtp";
export const EMAIL_SENDS_TABLE = "email_sends";
export const EMAIL_LIMIT_NOTES_TABLE = "email_limit_notes";
export const EMAIL_WAITING_TABLE = "email_waiting";
export const EMAIL_REQUESTS_TABLE = "email_requests";

/** The most messages this installation sends in a rolling hour, every kind counted (D-6, CA-53). */
export const EMAILS_PER_HOUR = 100;
/** The most reset messages to one account in a rolling hour (D-6, CA-39). */
export const RESET_EMAILS_PER_HOUR = 3;
/** The most "Forgot password" requests from one known network address in a rolling hour (D-6, CA-53). */
export const REQUESTS_PER_HOUR = 10;
/** The most "Forgot password" requests of any WAITING_DUE_MS that write a reset row; one over it is counted for its address and writes none (D-5, D-29). */
export const NEW_RESETS_MAX = 200;
/** The most network addresses whose limit Activity names in an hour; one more entry says more were (D-15). */
export const ADDRESS_NOTES_PER_HOUR = 20;
/** The most request rows an hour old one request deletes. */
const REQUEST_PRUNE_BATCH = 100;
const HOUR_MS = 3_600_000;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${EMAIL_SETTINGS_TABLE} (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     version INTEGER NOT NULL DEFAULT 1,
     service TEXT NOT NULL,
     sender TEXT,
     verified_at INTEGER,
     accepted_at INTEGER,
     last_failure_at INTEGER,
     last_failure TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS ${EMAIL_SMTP_TABLE} (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     host TEXT NOT NULL,
     port INTEGER NOT NULL,
     encryption TEXT NOT NULL,
     user TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ${EMAIL_SENDS_TABLE} (
     id INTEGER PRIMARY KEY,
     at INTEGER NOT NULL,
     kind TEXT NOT NULL,
     account_id TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS ${EMAIL_LIMIT_NOTES_TABLE} (
     limit_key TEXT PRIMARY KEY,
     noted_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ${EMAIL_WAITING_TABLE} (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     kind TEXT NOT NULL,
     email TEXT,
     account_id TEXT,
     issuer_id TEXT,
     issuer_name TEXT,
     address TEXT,
     made_at INTEGER NOT NULL,
     due_at INTEGER NOT NULL,
     attempts INTEGER NOT NULL DEFAULT 0,
     claimed INTEGER NOT NULL DEFAULT 0,
     started_at INTEGER,
     link_id TEXT,
     version INTEGER
   )`,
  `CREATE TABLE IF NOT EXISTS ${EMAIL_REQUESTS_TABLE} (
     id INTEGER PRIMARY KEY,
     address TEXT NOT NULL,
     at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS email_requests_address_at ON ${EMAIL_REQUESTS_TABLE} (address, at)`,
  `CREATE INDEX IF NOT EXISTS email_requests_at ON ${EMAIL_REQUESTS_TABLE} (at)`,
];

/** A new row is not due before its wake-up, so a run already under way does not take it early. */
export const WAITING_DUE_MS = 2_000;

export type WaitingKind = "reset" | "reset_notice";

/** The kinds of message counted: the test message, an emailed invitation (spec 6) and the two kinds of waiting row. */
export type EmailSendKind = "test" | "invitation" | WaitingKind;

/** A message to send: a reset link for a typed email, with the asking network address key, or an owner's notice. */
export type WaitingMessage =
  | { kind: "reset"; email: string; address: string }
  | { kind: "reset_notice"; accountId: string; issuerId: string; issuerName: string };

/** A due row with its active account as stored now. */
export type DueRow = {
  id: number;
  kind: WaitingKind;
  accountId: string;
  name: string;
  /** The account's stored email, where the message goes; never the typed text. */
  email: string;
  address: string | null;
  issuerId: string | null;
  issuerName: string | null;
  /** How often the service has said "later". */
  attempts: number;
  claimed: number;
};

/** A row whose message was being sent when its run was cut off. */
export type StartedRow = {
  id: number;
  kind: WaitingKind;
  accountId: string;
  address: string | null;
  issuerId: string | null;
  issuerName: string | null;
  version: number;
  startedAt: number;
};

/** An owner's notice as a run ends it without an acceptance (spec 6; D-8): whose it is, and who issued the link. */
export type EndedNotice = { accountId: string | null; issuerId: string | null; issuerName: string | null };

/**
 * The kinds of waiting row this build works through. A row of another kind, left by a later build rolled
 * back, is never sent and sets no due time; it ages out with the rest.
 */
const KNOWN_KIND = `kind IN ('reset', 'reset_notice')`;

/**
 * The active account `u` a row `w` is for: a notice's own; a typed email's, unless the row was claimed for
 * another account, which had that email then.
 */
const ROW_ACCOUNT = `u.id = CASE w.kind WHEN 'reset' THEN (SELECT id FROM ${USERS_TABLE} WHERE email = w.email) ELSE w.account_id END
  AND u.active = 1 AND (w.account_id IS NULL OR w.account_id = u.id)`;

/**
 * What a message is sent with, read together at one version: an HTTP service with its key, or a mail server with
 * its password, told apart by `service`. The secret is in clear: in memory only.
 */
export type EmailDetails = { version: number; sender: string } & ({ service: HttpEmailService; key: string } | { service: "smtp"; smtp: SmtpDetails });

/** `readDetails`' answer: the version it read, with the details or the key refusal to raise in the deciding step. */
export type EmailDetailsRead = { version: number; attempt: { value: EmailDetails } | { refusal: OperationRefusal } };

/** What `recordOutcome` takes: a result, or a secret that could not be read before a send. */
type RecordedResult = SendResult | { outcome: "not_prepared" };

type EmailSettingsRow = {
  version: number;
  service: StoredEmailService;
  sender: string | null;
  verified_at: number | null;
  accepted_at: number | null;
  last_failure_at: number | null;
  last_failure: string | null;
};

/** The group with no saved row. */
const DEFAULT_ROW: EmailSettingsRow = {
  version: 1,
  service: "off",
  sender: null,
  verified_at: null,
  accepted_at: null,
  last_failure_at: null,
  last_failure: null,
};

/** A save as the operation checked it: off; or a service with its sender and, when one was sent, its key; or a mail server with its password, likewise. */
export type EmailSaveInput =
  | { version: number; service: "off" }
  | { version: number; service: HttpEmailService; sender: string; key?: string }
  | ({ version: number; service: "smtp"; sender: string; password?: string } & SmtpServerDetails);

/** The group's secrets this version can name. */
const EMAIL_SECRETS = ["email_service_key", "email_smtp_password"] as const;

const isoOrNull = (at: number | null) => (at === null ? null : new Date(at).toISOString());

/** The stored failure, or null for one this version does not know, which must not fail the whole settings read. */
function failureOf(text: string): EmailFailure | null {
  try {
    return emailFailure.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** A result as the last failure stores it: never the words (D-3; story 1.18, D-9). */
function failureFrom(result: Exclude<RecordedResult, { outcome: "accepted" }>): EmailFailure {
  if (result.outcome === "refused") return { outcome: "refused", status: result.status, ...(result.step === "sign_in" ? { signIn: true as const } : {}) };
  if (result.outcome === "timed_out") return { outcome: "timed_out", step: result.step };
  if (result.outcome === "connection_lost") return { outcome: "connection_lost", ...("step" in result ? { step: result.step } : {}) };
  return { outcome: result.outcome };
}

/** Whether a failure is the one that stops email: a mail server's permanent refusal at the sign-in (story 1.18, D-25). */
const stopsEmail = (failure: EmailFailure | null): boolean => failure?.outcome === "refused" && failure.signIn === true && failure.status >= 500;

/** The owners' notices among rows a statement returned. */
function noticesOf(rows: (EndedNotice & { kind: string })[]): EndedNotice[] {
  return rows.filter(({ kind }) => kind === "reset_notice").map(({ accountId, issuerId, issuerName }) => ({ accountId, issuerId, issuerName }));
}

export class EmailStore {
  /** The `fetch` and clock every send uses; a test replaces them. */
  outside: Omit<Outside, "standIn"> = REAL_OUTSIDE;
  /** Whether this start of the object has said that the stand-in's value is not usable. */
  private standInLogged = false;

  /** `standIn` is the deployment's `EMAIL_STAND_IN` as given (server/env.ts). */
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly settings: SettingsStore,
    private readonly keyGuard: KeyGuard,
    public standIn: string | null | undefined,
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  /** The group's row, or the defaults. A service not in the list is `unknown`: without its mark, and with no sender where the reply would refuse it (D-14). */
  private row(): EmailSettingsRow {
    const saved = this.storage.sql
      .exec<Omit<EmailSettingsRow, "service"> & { service: string }>(
        `SELECT version, service, sender, verified_at, accepted_at, last_failure_at, last_failure FROM ${EMAIL_SETTINGS_TABLE} WHERE id = 1`,
      )
      .toArray()[0];
    if (!saved) return DEFAULT_ROW;
    const service = EMAIL_SERVICE_CHOICES.find((known) => known === saved.service);
    if (service) return { ...saved, service };
    return { ...saved, service: "unknown", sender: emailSenderValue.safeParse(saved.sender).data ?? null, verified_at: null };
  }

  /** The stored mail server's details, or null for a row that is missing or that this version cannot read. */
  private smtpRow(): SmtpServerDetails | null {
    const saved = this.storage.sql.exec(`SELECT host, port, encryption, user FROM ${EMAIL_SMTP_TABLE} WHERE id = 1`).toArray()[0];
    return smtpDetailsValue.safeParse(saved).data ?? null;
  }

  /** The group as stored, each secret as its state only (when and by whom, and a key's last 4 characters). Writes nothing. */
  group(): EmailGroup {
    const row = this.row();
    const failure = row.last_failure === null ? null : failureOf(row.last_failure);
    return {
      version: row.version,
      service: row.service,
      sender: row.sender,
      key: this.settings.secretState("email_service_key"),
      smtp: row.service === "smtp" ? this.smtpRow() : null,
      password: this.settings.secretState("email_smtp_password"),
      working: row.verified_at !== null,
      lastAcceptedAt: isoOrNull(row.accepted_at),
      lastFailure: failure === null || row.last_failure_at === null ? null : { at: new Date(row.last_failure_at).toISOString(), failure },
    };
  }

  /**
   * Saves the group, in the order the file's head gives. `encrypted` is the operation's step over the
   * encryption made before the gate decided: it raises a key refusal captured then, else stores the
   * deployment key's fingerprint and answers the ciphertext; it is called only when a key or a password was
   * sent. Turning email off deletes the secret, the sender and a mail server's details, and needs no
   * deployment key. Appends one entry per change at `decideAt`, in `settingsEmailReply`'s order. Answers the
   * group as stored and what changed, never a secret or its ciphertext. Synchronous: call it in the
   * operation's deciding step, after the gate admitted `actor`.
   */
  save(input: EmailSaveInput, encrypted: () => string, actor: Actor, decideAt: number): SettingsEmailReply {
    const current = this.group();
    if (input.version !== current.version) throw new OperationRefusal("settings_changed");
    const { service } = input;
    const sender = input.service === "off" ? null : input.sender;
    const smtp = input.service === "smtp" ? { host: input.host, port: input.port, encryption: input.encryption, user: input.user } : null;
    // The secret of the new choice, with its value when one was sent.
    const secret =
      input.service === "off"
        ? null
        : input.service === "smtp"
          ? ({ name: "email_smtp_password", field: "password", value: input.password } as const)
          : ({ name: "email_service_key", field: "key", value: input.key } as const);
    if (secret) {
      const wasOff = current.service === "off" || current.service === "unknown";
      if (wasOff && !isStrictPublicAddress(this.settings.publicAddress())) throw new OperationRefusal("email_needs_https");
      if (secret.value === undefined) {
        // One service's key is never kept for another (D-13), nor a password for another server or user (story 1.18, D-8).
        const sameServer = current.smtp?.host === smtp?.host && current.smtp?.port === smtp?.port && current.smtp?.user === smtp?.user;
        const kept = service === current.service && sameServer && this.settings.secretState(secret.name) !== null;
        if (!kept) throw new OperationRefusal("invalid_input", secret.field);
      }
    }
    const ciphertext = secret?.value === undefined ? null : encrypted();

    // Nothing is refused from here on. What nobody can name goes whether or not anything else changed.
    this.settings.dropUnnamedEmailSecrets();
    if (smtp === null) this.storage.sql.exec(`DELETE FROM ${EMAIL_SMTP_TABLE}`);

    const changed: SettingChange[] = [];
    if (service !== current.service) changed.push({ setting: "email_service", from: current.service, to: service });
    if (sender !== current.sender) changed.push({ setting: "email_sender", from: current.sender, to: sender });
    const before = current.smtp;
    if (before?.host !== smtp?.host || before?.port !== smtp?.port) {
      const server = (details: SmtpServerDetails | null) => details && { host: details.host, port: details.port };
      changed.push({ setting: "email_smtp_server", from: server(before), to: server(smtp) });
    }
    if (before?.encryption !== smtp?.encryption) changed.push({ setting: "email_smtp_encryption", from: before?.encryption ?? null, to: smtp?.encryption ?? null });
    if (before?.user !== smtp?.user) changed.push({ setting: "email_smtp_user", from: before?.user ?? null, to: smtp?.user ?? null });
    const removed = EMAIL_SECRETS.filter((name) => name !== secret?.name && this.settings.secretState(name) !== null);
    if (changed.length === 0 && ciphertext === null && removed.length === 0) return { email: current, changes: [] };

    this.storage.sql.exec(
      `INSERT INTO ${EMAIL_SETTINGS_TABLE} (id, version, service, sender) VALUES (1, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET version = excluded.version, service = excluded.service, sender = excluded.sender,
         verified_at = NULL, accepted_at = NULL, last_failure_at = NULL, last_failure = NULL`,
      current.version + 1,
      service,
      sender,
    );
    if (smtp) {
      this.storage.sql.exec(
        `INSERT OR REPLACE INTO ${EMAIL_SMTP_TABLE} (id, host, port, encryption, user) VALUES (1, ?, ?, ?, ?)`,
        smtp.host,
        smtp.port,
        smtp.encryption,
        smtp.user,
      );
    }
    // Messages asked for under the old details go; one being sent ends as its run, or the next, says (D-13).
    this.dropResetRows();
    this.settings.recordChanges(changed, actor, decideAt);
    const changes: SettingsEmailReply["changes"] = [...changed];
    for (const name of removed) changes.push(this.settings.removeSecret(name, actor, decideAt));
    if (secret?.value !== undefined && ciphertext !== null) changes.push(this.settings.saveSecret(secret.name, secret.value, ciphertext, actor, decideAt));
    return { email: this.group(), changes };
  }

  /**
   * What the stored service needs for a send, as stored now: the sender, the mail server's details and the
   * secret's ciphertext, with the associated data made from those rows (D-27; story 1.18, D-8). Null while email
   * is off, for an unknown service, and where a part is missing or cannot be read.
   */
  private storedDetails() {
    const { version, service, sender } = this.row();
    if (service === "off" || service === "unknown" || sender === null) return null;
    const ciphertextOf = (name: SecretSettingName) =>
      this.storage.sql.exec<{ ciphertext: string }>(`SELECT ciphertext FROM ${SETTINGS_SECRETS_TABLE} WHERE name = ?`, name).toArray()[0]?.ciphertext;
    if (service === "smtp") {
      const server = this.smtpRow();
      const ciphertext = ciphertextOf("email_smtp_password");
      if (!server || ciphertext === undefined) return null;
      const withSecret = (password: string): EmailDetails => ({ version, sender, service, smtp: { ...server, password } });
      return { version, ciphertext, associatedData: secretAssociatedData("email_smtp_password", server), withSecret };
    }
    const ciphertext = ciphertextOf("email_service_key");
    if (ciphertext === undefined) return null;
    const withSecret = (key: string): EmailDetails => ({ version, sender, service, key });
    return { version, ciphertext, associatedData: secretAssociatedData("email_service_key", service), withSecret };
  }

  /**
   * The group's details for a send, read together, the key or password decrypted with `deploymentKey` as the one
   * of the stored service (D-27), or of the stored host, port and user name (story 1.18, D-8). Null where
   * `storedDetails` finds none. A secret that cannot be read (either key refusal, or a value that does not
   * decrypt: D-12 treats it as `deployment_key_mismatch`) is answered, not thrown. Writes nothing. Not for the
   * deciding step, which must check there that the group is still at the version read: the test message through
   * `detailsAt`, every other caller through `workingAt` and the version.
   */
  async readDetails(deploymentKey: string | null | undefined): Promise<EmailDetailsRead | null> {
    const stored = this.storedDetails();
    if (!stored) return null;
    const attempt = await keyAttempt(async () => {
      const bytes = await this.keyGuard.decrypt(deploymentKey, stored.ciphertext, stored.associatedData);
      if (!bytes) throw new OperationRefusal("deployment_key_mismatch");
      return stored.withSecret(new TextDecoder().decode(bytes));
    });
    return { version: stored.version, attempt };
  }

  /**
   * The details read before this step, for a page that read the group at `version`. Refuses, in this order:
   * `settings_changed` for a version other than the stored one; `email_off` while there are no details to read
   * (off, an unknown service, or a part missing or not readable, which no reload would mend); `settings_changed`
   * when the group changed while the secret was decrypted. A key refusal is answered, not thrown: the caller
   * records `not_prepared` in this step, commits, then throws it. Synchronous: in the deciding step.
   */
  detailsAt(version: number, read: EmailDetailsRead | null): EmailDetailsRead["attempt"] {
    const current = this.row();
    if (version !== current.version) throw new OperationRefusal("settings_changed");
    if (!this.storedDetails()) throw new OperationRefusal("email_off");
    if (read?.version !== current.version) throw new OperationRefusal("settings_changed");
    return read.attempt;
  }

  /**
   * Counts one message at `at`, before it is sent: true with its row written, or false, over the limit, with
   * none (D-6). Rows an hour old are deleted. Synchronous: in the caller's deciding step, after every refusal.
   */
  claim(kind: EmailSendKind, accountId: string | null, at: number): boolean {
    this.storage.sql.exec(`DELETE FROM ${EMAIL_SENDS_TABLE} WHERE at <= ?`, at - HOUR_MS);
    const { count } = this.storage.sql.exec<{ count: number }>(`SELECT COUNT(*) AS count FROM ${EMAIL_SENDS_TABLE}`).one();
    if (count >= EMAILS_PER_HOUR) return false;
    this.storage.sql.exec(`INSERT INTO ${EMAIL_SENDS_TABLE} (at, kind, account_id) VALUES (?, ?, ?)`, at, kind, accountId);
    return true;
  }

  /** Whether `accountId` has had its reset messages of the hour (D-6). Its claims stay counted whatever came of them. */
  resetLimitReached(accountId: string, at: number): boolean {
    const { count } = this.storage.sql
      .exec<{ count: number }>(`SELECT COUNT(*) AS count FROM ${EMAIL_SENDS_TABLE} WHERE kind = 'reset' AND account_id = ? AND at > ?`, accountId, at - HOUR_MS)
      .one();
    return count >= RESET_EMAILS_PER_HOUR;
  }

  /**
   * Whether the caller must log that a limit was reached: true at most once an hour for each limit (D-15),
   * and for each account with its id as `whose`, noting the time. Synchronous: in the step that refuses,
   * which must then commit, so it cannot throw its refusal.
   */
  noteLimit(limit: EmailLimit, at: number, whose?: string): boolean {
    const key = whose === undefined ? limit : `${limit}:${whose}`;
    this.storage.sql.exec(`DELETE FROM ${EMAIL_LIMIT_NOTES_TABLE} WHERE noted_at <= ?`, at - HOUR_MS);
    return this.storage.sql.exec(`INSERT OR IGNORE INTO ${EMAIL_LIMIT_NOTES_TABLE} (limit_key, noted_at) VALUES (?, ?)`, key, at).rowsWritten > 0;
  }

  /**
   * Sends a claimed message, once, through the service or the mail server of `details`. Never throws for a
   * failure of theirs, and never inside a step.
   */
  deliver(details: EmailDetails, message: EmailMessage): Promise<SendResult> {
    const outside = { ...this.outside, standIn: this.standInAddress() };
    return details.service === "smtp" ? sendThroughServer(details.smtp, message, outside) : send(details.service, details.key, message, outside);
  }

  /** The stand-in's address, or null. A value that is not one is ignored, said once, without it (D-18). */
  private standInAddress(): string | null {
    if (!this.standIn) return null;
    const address = emailStandIn(this.standIn);
    if (address === null && !this.standInLogged) {
      this.standInLogged = true;
      console.log(JSON.stringify({ event: "email_stand_in_ignored", object: "installation" }));
    }
    return address;
  }

  /**
   * Records what became of a message sent with the details of `version`, at `at` (D-3, D-11, D-13). `mark` is
   * `workingMark` as the step that started the send found it; null where none is known: a secret that could not
   * be read, a send that was cut off. Nothing when the group's version is another one
   * now. One step.
   *
   * - Accepted: the time, and the last failure cleared; a test message also makes email working.
   * - Anything else, the unreadable secret (`not_prepared`) included, is the last failure; email stays working
   *   if it was, but for a mail server's permanent refusal at the sign-in (story 1.18, D-25). That one ends the
   *   mark and drops the waiting reset rows, if the mark is still the one the send started under: a test
   *   accepted since then has shown that the sign-in works. The marks are compared, never two times.
   * - While there is no mark, a message other than a test leaves such a refusal as the last failure, and an
   *   acceptance clears none, so that the page goes on saying why email stopped.
   */
  recordOutcome(version: number, kind: EmailSendKind, result: RecordedResult, at: number, mark: number | null): void {
    this.storage.transactionSync(() => {
      const row = this.row();
      if (row.version !== version) return;
      const test = kind === "test";
      const working = row.verified_at !== null;
      if (result.outcome === "accepted") {
        // Higher than the mark it replaces, if there is one, whatever the clock did, so that a send started under
        // that one is told apart. After a stop there is none and the plain time is taken: an earlier mark could
        // return if the clock showed that very millisecond again (accepted: the whole-story review, finding 11).
        const verified = test ? Math.max(at, (row.verified_at ?? at - 1) + 1) : row.verified_at;
        this.storage.sql.exec(`UPDATE ${EMAIL_SETTINGS_TABLE} SET accepted_at = ?, verified_at = ? WHERE id = 1`, at, verified);
        if (test || working) this.storage.sql.exec(`UPDATE ${EMAIL_SETTINGS_TABLE} SET last_failure_at = NULL, last_failure = NULL WHERE id = 1`);
        return;
      }
      if (!test && !working && stopsEmail(row.last_failure === null ? null : failureOf(row.last_failure))) return;
      const failure = failureFrom(result);
      this.storage.sql.exec(`UPDATE ${EMAIL_SETTINGS_TABLE} SET last_failure_at = ?, last_failure = ? WHERE id = 1`, at, JSON.stringify(failure));
      if (stopsEmail(failure) && working && row.verified_at === mark) {
        this.storage.sql.exec(`UPDATE ${EMAIL_SETTINGS_TABLE} SET verified_at = NULL WHERE id = 1`);
        this.dropResetRows();
      }
    });
  }

  /** The "working" mark now, or null: what the step that starts a send keeps for `recordOutcome` (story 1.18, D-25). */
  workingMark(): number | null {
    return this.row().verified_at;
  }

  /** Whether email is working (D-11), and, given `version`, still with the details of that version. */
  workingAt(version?: number): boolean {
    const row = this.row();
    return row.verified_at !== null && (version === undefined || row.version === version);
  }

  /**
   * Writes a message to send, made at `at`. The caller wakes the job in the same turn (`EmailJob.wake`). A
   * notice always names its issuer, whom its message names (spec 6): one without is refused as a fault.
   */
  addWaiting(message: WaitingMessage, at: number): void {
    const reset = message.kind === "reset" ? message : null;
    const notice = message.kind === "reset_notice" ? message : null;
    if (notice && (!notice.accountId || !notice.issuerId || !notice.issuerName)) throw new Error("An owner's notice names its account and its issuer.");
    this.storage.sql.exec(
      `INSERT INTO ${EMAIL_WAITING_TABLE} (kind, email, account_id, issuer_id, issuer_name, address, made_at, due_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      message.kind,
      reset?.email ?? null,
      notice?.accountId ?? null,
      notice?.issuerId ?? null,
      notice?.issuerName ?? null,
      reset?.address ?? null,
      at,
      at + WAITING_DUE_MS,
    );
  }

  /**
   * The owner's notice of a reset link `issuer` issued for `accountId` (spec 6; D-8): written when email is
   * working, else nothing. Its times are the job's clock's, as every waiting row's. Answers whether it was
   * written; the caller wakes the job in the same turn. Synchronous: in the issuing step.
   */
  addNotice(accountId: string, issuer: { accountId: string; name: string }): boolean {
    if (!this.workingAt()) return false;
    this.addWaiting({ kind: "reset_notice", accountId, issuerId: issuer.accountId, issuerName: issuer.name }, this.outside.clock.now());
    return true;
  }

  /**
   * Counts a "Forgot password" request from the network address key `address` at `at` (D-6): true with its
   * row written, or false, for a known address that has had its REQUESTS_PER_HOUR, with none. First deletes
   * at most REQUEST_PRUNE_BATCH rows an hour old. Never given an email. Synchronous: in the request's step.
   */
  countRequest(address: string, at: number): boolean {
    this.storage.sql.exec(
      `DELETE FROM ${EMAIL_REQUESTS_TABLE} WHERE id IN (SELECT id FROM ${EMAIL_REQUESTS_TABLE} WHERE at <= ? ORDER BY at LIMIT ?)`,
      at - HOUR_MS,
      REQUEST_PRUNE_BATCH,
    );
    if (address !== UNKNOWN_ADDRESS) {
      const { count } = this.storage.sql
        .exec<{ count: number }>(`SELECT COUNT(*) AS count FROM ${EMAIL_REQUESTS_TABLE} WHERE address = ? AND at > ?`, address, at - HOUR_MS)
        .one();
      if (count >= REQUESTS_PER_HOUR) return false;
    }
    this.storage.sql.exec(`INSERT INTO ${EMAIL_REQUESTS_TABLE} (address, at) VALUES (?, ?)`, address, at);
    return true;
  }

  /**
   * The entry to log for `address` over its limit at `at` (D-15), noting it: `address` once an hour for each
   * address, for at most ADDRESS_NOTES_PER_HOUR addresses; past them `more_addresses` once an hour; else
   * null. Synchronous: in the request's step.
   */
  noteAddressLimit(address: string, at: number): "address" | "more_addresses" | null {
    this.storage.sql.exec(`DELETE FROM ${EMAIL_LIMIT_NOTES_TABLE} WHERE noted_at <= ?`, at - HOUR_MS);
    const key = `address:${address}`;
    if (this.storage.sql.exec(`SELECT 1 FROM ${EMAIL_LIMIT_NOTES_TABLE} WHERE limit_key = ?`, key).toArray().length > 0) return null;
    const { count } = this.storage.sql.exec<{ count: number }>(`SELECT COUNT(*) AS count FROM ${EMAIL_LIMIT_NOTES_TABLE} WHERE limit_key LIKE 'address:%'`).one();
    if (count < ADDRESS_NOTES_PER_HOUR) return this.noteLimit("address", at, address) ? "address" : null;
    return this.noteLimit("more_addresses", at) ? "more_addresses" : null;
  }

  /**
   * Whether the request counted last, at `at`, is over NEW_RESETS_MAX in WAITING_DUE_MS (D-5, D-29). It counts
   * the requests admitted, never the waiting rows: which rows still wait depends on which emails have an
   * account (the job keeps a known email's row while it sends, and an accepted message drops the account's
   * newer rows), so a count of them would tell. Synchronous: in the request's step, after `countRequest`.
   */
  resetsFull(at: number): boolean {
    const { count } = this.storage.sql
      .exec<{ count: number }>(`SELECT COUNT(*) AS count FROM (SELECT 1 FROM ${EMAIL_REQUESTS_TABLE} WHERE at > ? AND at <= ? LIMIT ?)`, at - WAITING_DUE_MS, at, NEW_RESETS_MAX + 1)
      .one();
    return count > NEW_RESETS_MAX;
  }

  /** The rows started and never ended, which only a run that was cut off leaves. */
  startedWaiting(): StartedRow[] {
    return this.storage.sql
      .exec<StartedRow>(
        `SELECT id, kind, account_id AS accountId, address, issuer_id AS issuerId, issuer_name AS issuerName, version, started_at AS startedAt
           FROM ${EMAIL_WAITING_TABLE} WHERE started_at IS NOT NULL AND ${KNOWN_KIND} ORDER BY id`,
      )
      .toArray();
  }

  /** The rows due at `at` that have an active account, in the order to take them: notices first, then by due time and id. */
  dueWaiting(at: number): DueRow[] {
    return this.storage.sql
      .exec<DueRow>(
        `SELECT w.id, w.kind, u.id AS accountId, u.name, u.email, w.address, w.issuer_id AS issuerId, w.issuer_name AS issuerName, w.attempts, w.claimed
           FROM ${EMAIL_WAITING_TABLE} w JOIN ${USERS_TABLE} u ON ${ROW_ACCOUNT}
           WHERE w.started_at IS NULL AND w.due_at <= ? AND w.${KNOWN_KIND} ORDER BY w.kind = 'reset', w.due_at, w.id`,
        at,
      )
      .toArray();
  }

  /** Whether any row is due at `at`, with an account or without one. */
  anyDue(at: number): boolean {
    return this.storage.sql.exec(`SELECT 1 FROM ${EMAIL_WAITING_TABLE} WHERE started_at IS NULL AND due_at <= ? AND ${KNOWN_KIND} LIMIT 1`, at).toArray().length > 0;
  }

  /**
   * Drops the rows due at `at` that get no message of their own: those with no active account, then all but
   * one of an account's reset rows. The one kept holds a claim already, or else is the oldest. Answers the
   * owners' notices dropped, whose ends the caller logs (spec 6).
   */
  dropUnanswerable(at: number): EndedNotice[] {
    const dropped = this.storage.sql
      .exec<EndedNotice & { kind: string }>(
        `DELETE FROM ${EMAIL_WAITING_TABLE} AS w WHERE w.started_at IS NULL AND w.due_at <= ? AND w.${KNOWN_KIND} AND NOT EXISTS (SELECT 1 FROM ${USERS_TABLE} u WHERE ${ROW_ACCOUNT})
           RETURNING kind, account_id AS accountId, issuer_id AS issuerId, issuer_name AS issuerName`,
        at,
      )
      .toArray();
    // Those left are of one account exactly when they hold one email.
    this.storage.sql.exec(
      `DELETE FROM ${EMAIL_WAITING_TABLE} WHERE id IN (SELECT id FROM
         (SELECT id, ROW_NUMBER() OVER (PARTITION BY email ORDER BY claimed DESC, id) AS place FROM ${EMAIL_WAITING_TABLE}
            WHERE kind = 'reset' AND started_at IS NULL AND due_at <= ?) WHERE place > 1)`,
      at,
    );
    return noticesOf(dropped);
  }

  /** The highest id of a waiting row, or 0. */
  lastWaitingId(): number {
    return this.storage.sql.exec<{ id: number | null }>(`SELECT MAX(id) AS id FROM ${EMAIL_WAITING_TABLE}`).one().id ?? 0;
  }

  /** Marks a claimed row started at `at`, before its message is sent: from here on it is never sent again as it is. */
  startWaiting(row: DueRow, version: number, linkId: string | null, at: number): void {
    this.storage.sql.exec(
      `UPDATE ${EMAIL_WAITING_TABLE} SET started_at = ?, claimed = 1, account_id = ?, link_id = ?, version = ? WHERE id = ?`,
      at,
      row.accountId,
      linkId,
      version,
      row.id,
    );
  }

  /** The service said "later": the row waits until `dueAt`, its claim kept and one attempt more counted. */
  tryAgain(id: number, dueAt: number): void {
    this.storage.sql.exec(
      `UPDATE ${EMAIL_WAITING_TABLE} SET due_at = ?, attempts = attempts + 1, started_at = NULL, link_id = NULL, version = NULL WHERE id = ?`,
      dueAt,
      id,
    );
  }

  /** Moves every row due at `at` to `dueAt`, counting no attempt. */
  holdBackDue(at: number, dueAt: number): void {
    this.storage.sql.exec(`UPDATE ${EMAIL_WAITING_TABLE} SET due_at = ? WHERE started_at IS NULL AND due_at <= ?`, dueAt, at);
  }

  dropWaiting(id: number): void {
    this.storage.sql.exec(`DELETE FROM ${EMAIL_WAITING_TABLE} WHERE id = ?`, id);
  }

  /** Drops the rows made at `madeAt` or before. Answers the owners' notices dropped, whose ends the caller logs (spec 6). */
  dropAged(madeAt: number): EndedNotice[] {
    return noticesOf(
      this.storage.sql
        .exec<EndedNotice & { kind: string }>(
          `DELETE FROM ${EMAIL_WAITING_TABLE} WHERE made_at <= ? RETURNING kind, account_id AS accountId, issuer_id AS issuerId, issuer_name AS issuerName`,
          madeAt,
        )
        .toArray(),
    );
  }

  /** Drops every reset row not started (D-13). A started one stays, so that what came of it is still recorded. */
  dropResetRows(): void {
    this.storage.sql.exec(`DELETE FROM ${EMAIL_WAITING_TABLE} WHERE kind = 'reset' AND started_at IS NULL`);
  }

  /**
   * Drops the reset rows not started of `accountId`, or typed with one of `emails` (D-26): what cancels an
   * account's links also drops the requests that wait for it. A started row is left to its run, and an
   * owner's notice is never dropped here. Synchronous: in the cancelling step.
   */
  dropResetRowsFor(accountId: string, emails: readonly string[]): void {
    this.storage.sql.exec(
      `DELETE FROM ${EMAIL_WAITING_TABLE} WHERE kind = 'reset' AND started_at IS NULL
         AND (account_id = ? OR email IN (SELECT value FROM json_each(?)))`,
      accountId,
      JSON.stringify(emails),
    );
  }

  /** Drops the account's other reset rows, up to `lastId`, that an accepted message to `email` answers (D-4). */
  dropAnswered(accountId: string, email: string, lastId: number): void {
    this.storage.sql.exec(
      `DELETE FROM ${EMAIL_WAITING_TABLE} WHERE kind = 'reset' AND started_at IS NULL AND id <= ? AND (account_id = ? OR (account_id IS NULL AND email = ?))`,
      lastId,
      accountId,
      email,
    );
  }

  /** When the next waiting row is due, or null when none waits. */
  nextWaitingDue(): number | null {
    return this.storage.sql.exec<{ due: number | null }>(`SELECT MIN(due_at) AS due FROM ${EMAIL_WAITING_TABLE} WHERE ${KNOWN_KIND}`).one().due;
  }
}
