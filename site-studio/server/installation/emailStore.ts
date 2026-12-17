import type { Actor } from "../../shared/actor";
import type { EmailLimit } from "../../shared/activity";
import { EMAIL_SERVICES, emailFailure, type EmailFailure, type EmailService, type EmailServiceChoice } from "../../shared/email";
import { isStrictPublicAddress, secretAssociatedData, type EmailGroup, type SettingChange, type SettingsEmailReply } from "../../shared/settings";
import { REAL_OUTSIDE, send, type EmailMessage, type Outside, type SendResult } from "../email/sender";
import { emailStandIn } from "../env";
import { OperationRefusal } from "../objects/ObjectBase";
import { keyAttempt, type KeyGuard } from "./keyGuard";
import { SETTINGS_SECRETS_TABLE, type SettingsStore } from "./settingsStore";

// The Email group (story 1.17, spec 1; D-1, D-11 to D-15, D-19) and what every send shares (spec 2; D-3,
// D-6, D-12, D-18): the one writer and reader of `email_settings`, `email_sends` and `email_limit_notes`.
//
// - `email_settings` holds one row (`id = 1`): the group's version, the service, the sender, when a test
//   message was accepted since the last change (`verified_at`, the "working" mark, D-11), when any
//   message was (`accepted_at`), and the last failure's time and reason (`shared/email.ts`'
//   `emailFailure` as JSON, never the service's words). No row means off and version 1. Created if
//   absent; no existing table changes shape.
// - The service's key is a row of `settings_secrets`, which `SettingsStore` owns: ciphertext and last 4
//   characters only. A row exists exactly while email is on, and always belongs to the stored service.
// - The save checks in this order, writing nothing for a refusal: the version; D-14's address rule when
//   the save turns email on; a needed key; the key guard's refusal; whether anything changed. A key sent
//   is always a change (`replaced`, the same key included), since keys are never compared. Any change
//   raises the version and clears the marks and the last failure.
//
// Sending, for every kind of message, in this order:
// 1. `readDetails`, before the deciding step: the version, the service, the sender and the key are read
//    together and the key decrypted as its service's own (D-27).
// 2. In the deciding step, `claim`: one row of `email_sends` for each message, at most 100 in a rolling
//    hour, made before the send and never given back, whatever the service answers (D-6). Over the limit
//    `noteLimit` says whether Activity is to name it: `email_limit_notes` keeps when it last did.
// 3. `deliver`, outside every step.
// 4. `recordOutcome`, the one writer of the group's marks after a send. It does nothing when the group
//    changed since step 1, so a result never marks details it was not got with.

export const EMAIL_SETTINGS_TABLE = "email_settings";
export const EMAIL_SENDS_TABLE = "email_sends";
export const EMAIL_LIMIT_NOTES_TABLE = "email_limit_notes";

/** The most messages this installation sends in a rolling hour, every kind counted (D-6, CA-53). */
export const EMAILS_PER_HOUR = 100;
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
];

/** The kinds of message counted. A later build adds its own. */
export type EmailSendKind = "test";

/** What a message is sent with, read together at one version. The key is the service's own, in clear: in memory only. */
export interface EmailDetails {
  version: number;
  service: EmailService;
  sender: string;
  key: string;
}

/** `readDetails`' answer: the version it read, with the details or the key refusal to raise in the deciding step. */
export type EmailDetailsRead = { version: number; attempt: { value: EmailDetails } | { refusal: OperationRefusal } };

type EmailSettingsRow = {
  version: number;
  service: EmailServiceChoice;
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

/** A save as the operation checked it: off, or a service with its sender and, when one was sent, a key. */
export type EmailSaveInput = { version: number; service: "off" } | { version: number; service: EmailService; sender: string; key?: string };

const isoOrNull = (at: number | null) => (at === null ? null : new Date(at).toISOString());

/** The stored failure, or null for one this version does not know, which must not fail the whole settings read. */
function failureOf(text: string): EmailFailure | null {
  try {
    return emailFailure.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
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

  private row(): EmailSettingsRow {
    const saved = this.storage.sql
      .exec<EmailSettingsRow>(
        `SELECT version, service, sender, verified_at, accepted_at, last_failure_at, last_failure FROM ${EMAIL_SETTINGS_TABLE} WHERE id = 1`,
      )
      .toArray()[0];
    return saved ?? DEFAULT_ROW;
  }

  /** The group as stored, the key as its state only (last 4 characters, when and by whom). Writes nothing. */
  group(): EmailGroup {
    const row = this.row();
    const failure = row.last_failure === null ? null : failureOf(row.last_failure);
    return {
      version: row.version,
      service: row.service,
      sender: row.sender,
      key: this.settings.secretState("email_service_key"),
      working: row.verified_at !== null,
      lastAcceptedAt: isoOrNull(row.accepted_at),
      lastFailure: failure === null || row.last_failure_at === null ? null : { at: new Date(row.last_failure_at).toISOString(), failure },
    };
  }

  /**
   * Saves the group, in the order the file's head gives. `encrypted` is the operation's step over the
   * encryption made before the gate decided: it raises a key refusal captured then, else stores the
   * deployment key's fingerprint and answers the ciphertext; it is called only when a key was sent.
   * Turning email off deletes the key's row and the sender and needs no deployment key. Appends one entry
   * per change at `decideAt`: the service, the sender, then the key. Answers the group as stored and what
   * changed, never the key or its ciphertext. Synchronous: call it in the operation's deciding step,
   * after the gate admitted `actor`.
   */
  save(input: EmailSaveInput, encrypted: () => string, actor: Actor, decideAt: number): SettingsEmailReply {
    const current = this.group();
    if (input.version !== current.version) throw new OperationRefusal("settings_changed");
    const { service } = input;
    const sender = input.service === "off" ? null : input.sender;
    const key = input.service === "off" ? undefined : input.key;
    if (service !== "off") {
      if (current.service === "off" && !isStrictPublicAddress(this.settings.publicAddress())) throw new OperationRefusal("email_needs_https");
      // One service's key is never kept for another (D-13).
      if (key === undefined && (current.key === null || service !== current.service)) throw new OperationRefusal("invalid_input", "key");
    }
    const ciphertext = key === undefined ? null : encrypted();

    const changed: SettingChange[] = [];
    if (service !== current.service) changed.push({ setting: "email_service", from: current.service, to: service });
    if (sender !== current.sender) changed.push({ setting: "email_sender", from: current.sender, to: sender });
    const removesKey = service === "off" && current.key !== null;
    if (changed.length === 0 && ciphertext === null && !removesKey) return { email: current, changes: [] };

    this.storage.sql.exec(
      `INSERT INTO ${EMAIL_SETTINGS_TABLE} (id, version, service, sender) VALUES (1, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET version = excluded.version, service = excluded.service, sender = excluded.sender,
         verified_at = NULL, accepted_at = NULL, last_failure_at = NULL, last_failure = NULL`,
      current.version + 1,
      service,
      sender,
    );
    this.settings.recordChanges(changed, actor, decideAt);
    const changes: SettingsEmailReply["changes"] = [...changed];
    if (key !== undefined && ciphertext !== null) changes.push(this.settings.saveSecret("email_service_key", key, ciphertext, actor, decideAt));
    if (removesKey) changes.push(this.settings.removeSecret("email_service_key", actor, decideAt));
    return { email: this.group(), changes };
  }

  /**
   * The group's details for a send, read together, the key decrypted with `deploymentKey` as the stored
   * service's own (D-27). Null while email is off. A key that cannot be read (either key refusal, or a
   * value that does not decrypt: D-12 treats it as `deployment_key_mismatch`) is answered, not thrown.
   * Writes nothing. Not for the deciding step: pass the answer to `detailsAt` there.
   */
  async readDetails(deploymentKey: string | null | undefined): Promise<EmailDetailsRead | null> {
    const row = this.storage.sql
      .exec<{ version: number; service: string; sender: string; ciphertext: string }>(
        `SELECT e.version, e.service, e.sender, s.ciphertext FROM ${EMAIL_SETTINGS_TABLE} e
           JOIN ${SETTINGS_SECRETS_TABLE} s ON s.name = 'email_service_key' WHERE e.id = 1 AND e.sender IS NOT NULL`,
      )
      .toArray()[0];
    const service = EMAIL_SERVICES.find((known) => known === row?.service);
    if (!row || !service) return null;
    const { version, sender, ciphertext } = row;
    const attempt = await keyAttempt(async () => {
      const bytes = await this.keyGuard.decrypt(deploymentKey, ciphertext, secretAssociatedData("email_service_key", service));
      if (!bytes) throw new OperationRefusal("deployment_key_mismatch");
      return { version, service, sender, key: new TextDecoder().decode(bytes) };
    });
    return { version, attempt };
  }

  /**
   * The details read before this step, for a page that read the group at `version`. Refuses, in this order:
   * `settings_changed` for a version other than the stored one, `email_off`, `settings_changed` when the
   * group changed while the key was decrypted. A key refusal is answered, not thrown: the caller records
   * `not_prepared` in this step, commits, then throws it. Synchronous: in the deciding step.
   */
  detailsAt(version: number, read: EmailDetailsRead | null): EmailDetailsRead["attempt"] {
    const current = this.row();
    if (version !== current.version) throw new OperationRefusal("settings_changed");
    if (current.service === "off") throw new OperationRefusal("email_off");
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

  /**
   * Whether the caller must log that a limit was reached: true at most once an hour for each limit (D-15),
   * noting the time. Synchronous: in the step that refuses, which must then commit, so it cannot throw its refusal.
   */
  noteLimit(limit: EmailLimit, at: number): boolean {
    this.storage.sql.exec(`DELETE FROM ${EMAIL_LIMIT_NOTES_TABLE} WHERE noted_at <= ?`, at - HOUR_MS);
    return this.storage.sql.exec(`INSERT OR IGNORE INTO ${EMAIL_LIMIT_NOTES_TABLE} (limit_key, noted_at) VALUES (?, ?)`, limit, at).rowsWritten > 0;
  }

  /** Sends a claimed message, once. Never throws for the service's failure, and never inside a step. */
  deliver(details: EmailDetails, message: EmailMessage): Promise<SendResult> {
    return send(details.service, details.key, message, { ...this.outside, standIn: this.standInAddress() });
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
   * Records what became of a message sent with the details of `version`, at `at` (D-3, D-11, D-13).
   * Accepted: the time, and the last failure cleared; a test message also makes email working. Anything
   * else, the unreadable key (`not_prepared`) included, is the last failure; email stays working if it was.
   * Nothing when the group's version is another one now. One statement, so it needs no step of its own.
   */
  recordOutcome(version: number, kind: EmailSendKind, result: SendResult | { outcome: "not_prepared" }, at: number): void {
    if (result.outcome === "accepted") {
      this.storage.sql.exec(
        `UPDATE ${EMAIL_SETTINGS_TABLE} SET accepted_at = ?, verified_at = CASE ? WHEN 'test' THEN ? ELSE verified_at END,
           last_failure_at = NULL, last_failure = NULL WHERE id = 1 AND version = ?`,
        at,
        kind,
        at,
        version,
      );
      return;
    }
    const failure: EmailFailure = result.outcome === "refused" ? { outcome: "refused", status: result.status } : { outcome: result.outcome };
    this.storage.sql.exec(
      `UPDATE ${EMAIL_SETTINGS_TABLE} SET last_failure_at = ?, last_failure = ? WHERE id = 1 AND version = ?`,
      at,
      JSON.stringify(failure),
      version,
    );
  }
}
