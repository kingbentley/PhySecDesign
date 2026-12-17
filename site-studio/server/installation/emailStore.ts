import type { Actor } from "../../shared/actor";
import { emailFailure, type EmailFailure, type EmailService, type EmailServiceChoice } from "../../shared/email";
import { isStrictPublicAddress, type EmailGroup, type SettingChange, type SettingsEmailReply } from "../../shared/settings";
import { OperationRefusal } from "../objects/ObjectBase";
import type { SettingsStore } from "./settingsStore";

// The Email group (story 1.17, spec 1; D-1, D-11 to D-15, D-19): the one writer and reader of
// `email_settings`. Nothing is sent from here.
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

export const EMAIL_SETTINGS_TABLE = "email_settings";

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
];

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
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly settings: SettingsStore,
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
}
