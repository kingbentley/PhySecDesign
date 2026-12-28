import { z } from "zod";
import { checkInput } from "../../shared/routes";
import { emailField, installationNameField, personNameField } from "../../shared/setup";
import { publicAddressValue } from "../../shared/settings";
import {
  fromBase64,
  PASSWORD_HASH_ALGORITHM,
  SCRYPT_KEY_LENGTH,
  SCRYPT_N,
  SCRYPT_P,
  SCRYPT_R,
  SCRYPT_SALT_BYTES,
} from "../auth/password";
import { hashTicket, newTicket } from "../auth/ticket";
import { UNKNOWN_ADDRESS } from "../api/clientAddress";
import { OperationRefusal } from "../objects/ObjectBase";
// The activity log (story 1.14, spec 1): this store records its entries through it (specs 2 to 3b).
import type { ActivityLog } from "./activityLog";

// Set-up storage in the installation object (story 1.2): users, the installation's settings, the
// current set-up code's fingerprint and the wrong-code counts. Tables are created if absent under
// data format 1; before the first release a changed shape re-creates test installations
// (standing rule 8). Accounts and the installation's name live only here, and no revision restore
// writes this object (standing rule 9, CAP-11).
//
// An account's `version` (story 1.9, D-3) is 1 when the account is made and is raised by one by every
// change of its name, email (story 1.10, D-12), installation role or active state, in the same write;
// an administrator's change carries the version its page read (standing rule 1). Password, two-step
// and session changes leave it. The column was added before the first release with no conversion
// (standing rule 8): a development or test installation made earlier is set up again.
//
// An account's `last_signed_in_at` (story 1.10, D-3; UTC milliseconds) is null until its first
// session and is written only by `SignInStore.writeSession`, in the step that stores a new session
// (a completed sign-in, with or without the second step, and an accepted invitation); set-up starts
// no session, and a session rotation does not write it. It never raises `version`. It was added
// with the table under data format 1 and no conversion (standing rule 8): an installation made
// earlier has no such column and stops signing people in until it is set up again.
//
// Story 1.11, spec 2 (D-6, D-14): `reset_notice_by` (the reset link's issuer name as stored at issue)
// and `reset_notice_at` (UTC milliseconds of the use) are written by the use of an administrator's reset
// link (never an emailed one's, story 1.17, D-9) and read and cleared by the next completed sign-in, on
// either path; `two_step_offer` (0 or 1) is set by the use
// when two-step verification is off and cleared by the same completion (spec 3 also sets it on a
// two-step reset). None raises `version`. Added under data format 1 with no conversion (standing
// rule 8): every installation made before is set up again.
//
// Story 1.11, spec 3 (D-15, D-16): `two_step_required` (0 or 1) is set and cleared by an
// administrator's `accountTwoStepRequire`, which raises `version` (D-3); while it is 1 and the account
// has no `two_step` row, the access gate confines its sessions to two-step set-up. Added under data
// format 1 with no conversion (standing rule 8). Like every column here it is an installation record,
// which a revision restore leaves unchanged (standing rule 9, D-25).
//
// Wrong-code limits (CA-05, CA-43, CA-45, D-3):
// - Counts are raised before the code is checked: every attempt that is let through counts.
// - Per network address: after 5 counted attempts, the address waits 1 minute, doubling with each
//   further one up to 15 minutes. A count clears 15 minutes after its wait has ended, that is at
//   the last failure plus that count's wait plus 15 minutes (D-3 as amended on 2026-11-20), so
//   from the 9th failure on an address gets one attempt per 15 minutes until it stops for 30.
//   Attempts during a wait are refused and not counted.
// - Installation-wide: 100 counted attempts within a rolling 60 minutes refuse every attempt until
//   the oldest of them leaves the window. Refused attempts are not counted.
// - A new code fingerprint (a redeploy issued a fresh code) clears every count and every ticket.
//
// Rollout window (D-7, Kevin 2026-11-20): for minutes after a deploy, Worker copies with the old
// secret and copies with the new one run side by side (experiment R11). The object therefore
// remembers every fingerprint it has replaced. An attempt or a create carrying a replaced
// fingerprint is refused with `setup_code_replaced` and changes nothing: no count, no ticket. Only
// a fingerprint never seen before replaces the current one and resets counts and tickets, so
// alternating copies cannot reset the counts and the old code stops working at once. Known cost:
// after a Cloudflare rollback restores an older secret, set-up is refused until the next deploy
// issues a new code.
//
// Only a deployment adds a replaced fingerprint, never a visitor, and dropping one before set-up is
// completed would let that code work again after a rollback. Once a user exists, every attempt is
// refused `setup_closed` before a fingerprint is looked at, so the rows are deleted in the step that
// completes set-up, and at the start of an object already set up (SCRUM-287).
//
// Tickets: each counted attempt returns a one-time ticket, kept with the fingerprint it was issued
// under for 5 minutes. Creating the first administrator consumes one, so no create happens without
// a counted attempt before it. Only the ticket's SHA-256 is stored (`ticket` in `setup_tickets`,
// SCRUM-279), made before the deciding step, which stays synchronous.
//
// Story 1.13 (D-5): administrator recovery attempts count in these same tables through the same
// functions (`countAttempt`, `clearCounts`, `clearTickets`, `consumeTicket`, below); their tickets
// carry the recovery code's fingerprint, so neither kind of ticket serves the other. Set-up's own
// behaviour is unchanged: `attempt` keeps its `setup_closed` and D-7 checks before the counting.

export const ADDRESS_FREE_ATTEMPTS = 5;
export const FIRST_WAIT_MS = 60_000;
export const MAX_WAIT_MS = 15 * 60_000;
export const ADDRESS_CLEAR_MS = 15 * 60_000;
export const INSTALLATION_CAP = 100;
export const CAP_WINDOW_MS = 60 * 60_000;
export const TICKET_TTL_MS = 5 * 60_000;

/** How long an address with this many counted failures must wait after its last one. */
export function addressWaitMs(failures: number): number {
  if (failures < ADDRESS_FREE_ATTEMPTS) return 0;
  return Math.min(FIRST_WAIT_MS * 2 ** (failures - ADDRESS_FREE_ATTEMPTS), MAX_WAIT_MS);
}

/** When an address's count clears: 15 minutes after its wait ends (D-3). */
export function addressClearsAt(lastFailureAt: number, failures: number): number {
  return lastFailureAt + addressWaitMs(failures) + ADDRESS_CLEAR_MS;
}

export const USERS_TABLE = "users";
export const SETTINGS_TABLE = "settings";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${USERS_TABLE} (
     id TEXT PRIMARY KEY,
     email TEXT NOT NULL UNIQUE,
     name TEXT NOT NULL,
     role TEXT NOT NULL CHECK (role IN ('administrator', 'standard')),
     active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
     version INTEGER NOT NULL DEFAULT 1,
     last_signed_in_at INTEGER,
     reset_notice_by TEXT,
     reset_notice_at INTEGER,
     two_step_offer INTEGER NOT NULL DEFAULT 0 CHECK (two_step_offer IN (0, 1)),
     two_step_required INTEGER NOT NULL DEFAULT 0 CHECK (two_step_required IN (0, 1)),
     password_algorithm TEXT NOT NULL,
     password_n INTEGER NOT NULL,
     password_r INTEGER NOT NULL,
     password_p INTEGER NOT NULL,
     password_key_length INTEGER NOT NULL,
     password_salt TEXT NOT NULL,
     password_hash TEXT NOT NULL,
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ${SETTINGS_TABLE} (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     installation_name TEXT NOT NULL,
     public_address TEXT NOT NULL,
     set_up_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS setup_code (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     fingerprint TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS setup_code_replaced (
     fingerprint TEXT PRIMARY KEY,
     replaced_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS setup_failures_by_address (
     address TEXT PRIMARY KEY,
     failures INTEGER NOT NULL,
     last_failure_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS setup_failures (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS setup_tickets (
     ticket TEXT PRIMARY KEY,
     fingerprint TEXT NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
];

const fingerprintField = z.string().regex(/^[0-9a-f]{64}$/);
/** The network address key an attempt is counted under. */
export const addressField = z.string().min(1).max(100);
const base64Field = z.string().min(1).max(512).regex(/^[A-Za-z0-9+/]+={0,2}$/);
/** A one-time ticket as an operation receives it: 32 random bytes, 64 lower-case hex. */
export const ticketField = z.string().regex(/^[0-9a-f]{64}$/);

function decodedLength(text: string): number {
  try {
    return fromBase64(text).byteLength;
  } catch {
    return -1;
  }
}

/**
 * An origin such as `https://survey.example.com`: what the installation records as its public address
 * (CA-57). The loose rule shared with Settings (story 1.15, D-4): an `http:` or `https:` origin of at
 * most 2,048 characters.
 */
export const publicAddressField = publicAddressValue;

export const setupAttemptInput = z.object({ address: addressField, fingerprint: fingerprintField }).strict();

/**
 * A password hash the Worker made, as an operation receives it. Pinned to the current parameters
 * (AD-12, K19): anything else is a caller fault. Set-up and accepting an invitation share it.
 */
export const passwordHashInput = z
  .object({
    algorithm: z.literal(PASSWORD_HASH_ALGORITHM),
    n: z.literal(SCRYPT_N),
    r: z.literal(SCRYPT_R),
    p: z.literal(SCRYPT_P),
    keyLength: z.literal(SCRYPT_KEY_LENGTH),
    salt: base64Field.refine((value) => decodedLength(value) === SCRYPT_SALT_BYTES),
    hash: base64Field.refine((value) => decodedLength(value) === SCRYPT_KEY_LENGTH),
  })
  .strict();

export const createFirstAdministratorInput = z
  .object({
    fingerprint: fingerprintField,
    ticket: ticketField,
    installationName: installationNameField,
    publicAddress: publicAddressField,
    name: personNameField,
    email: emailField,
    passwordHash: passwordHashInput,
    /** The request's network address key for set-up's activity entry (story 1.14, spec 2b, D-5): `unknown` when omitted. */
    address: addressField.optional(),
  })
  .strict();

export type CreateFirstAdministratorInput = z.input<typeof createFirstAdministratorInput>;

/**
 * What a counted attempt returns: a one-time ticket for `createFirstAdministrator`. The ticket stays
 * inside the Worker's handling of that one request: never logged, never sent to the browser.
 */
export interface SetupAttemptCounted {
  counted: true;
  ticket: string;
}

export interface FirstAdministratorCreated {
  userId: string;
  installationName: string;
  email: string;
}

export interface SetupFailureCounts {
  fingerprint: string | null;
  byAddress: { address: string; failures: number; lastFailureAt: number }[];
  recent: number[];
}

/**
 * Inserts an active account with the Worker's password hash, its parameters beside it (story 1.2).
 * Only set-up's first administrator and an accepted invitation call this (story 1.4, criterion 8).
 * Answers the new account's random identifier.
 */
export function insertUser(
  sql: SqlStorage,
  account: { email: string; name: string; role: "administrator" | "standard"; passwordHash: z.output<typeof passwordHashInput> },
  now: number,
): string {
  const userId = crypto.randomUUID();
  const hash = account.passwordHash;
  sql.exec(
    `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r,
       password_p, password_key_length, password_salt, password_hash, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`,
    userId,
    account.email,
    account.name,
    account.role,
    hash.algorithm,
    hash.n,
    hash.r,
    hash.p,
    hash.keyLength,
    hash.salt,
    hash.hash,
    new Date(now).toISOString(),
  );
  return userId;
}

// The counting step (D-5 of story 1.13): set-up's `attempt` and the administrator recovery attempt
// (adminRecoveryStore.ts) both count through these functions, so the rules above exist once and the
// two share the same tables. Each is synchronous and runs in its caller's step.

/** Deletes every wrong-code count, per address and installation-wide. Tickets are left. */
export function clearCounts(sql: SqlStorage): void {
  sql.exec("DELETE FROM setup_failures_by_address");
  sql.exec("DELETE FROM setup_failures");
}

/** Deletes every one-time ticket, whatever fingerprint it was issued under. */
export function clearTickets(sql: SqlStorage): void {
  sql.exec("DELETE FROM setup_tickets");
}

/**
 * Consumes the ticket with this hash (`hashTicket`) if it was issued under `fingerprint` and is
 * unexpired at `now`; answers whether it did. Synchronous: call it inside the deciding step, so a
 * refusal after it rolls it back.
 */
export function consumeTicket(sql: SqlStorage, ticketHash: string, fingerprint: string, now: number): boolean {
  return sql.exec("DELETE FROM setup_tickets WHERE ticket = ? AND fingerprint = ? AND expires_at > ? RETURNING ticket", ticketHash, fingerprint, now).toArray().length === 1;
}

/** Deletes address rows whose count has cleared (D-3): 15 minutes after their wait ended. */
function deleteClearedAddresses(sql: SqlStorage, now: number): void {
  const rows = sql
    .exec<{ address: string; failures: number; last_failure_at: number }>("SELECT address, failures, last_failure_at FROM setup_failures_by_address")
    .toArray();
  for (const row of rows) {
    if (addressClearsAt(row.last_failure_at, row.failures) <= now) {
      sql.exec("DELETE FROM setup_failures_by_address WHERE address = ?", row.address);
    }
  }
}

/**
 * The counting step of one attempt at `now`: prunes cleared address rows, expired tickets and
 * counts outside the installation window; works out the address's and the installation's wait; while
 * one applies and `waitsApply` is true, refuses with `waitRefusal` carrying the seconds, counting
 * nothing; otherwise raises both counts and stores the one-time ticket with this hash (`newTicket`),
 * issued under `fingerprint`.
 * Set-up always passes `waitsApply` true; recovery passes false for an attempt whose code matched
 * (story 1.13's D-19), which is counted and gets its ticket even during a wait.
 */
export function countAttempt(
  sql: SqlStorage,
  address: string,
  fingerprint: string,
  now: number,
  waitRefusal: "setup_wait" | "admin_recovery_wait",
  ticketHash: string,
  waitsApply = true,
): void {
  deleteClearedAddresses(sql, now);
  sql.exec("DELETE FROM setup_tickets WHERE expires_at <= ?", now);
  sql.exec("DELETE FROM setup_failures WHERE at <= ?", now - CAP_WINDOW_MS);

  let waitMs = 0;
  const window = sql.exec<{ n: number; oldest: number | null }>("SELECT COUNT(*) AS n, MIN(at) AS oldest FROM setup_failures").one();
  if (window.n >= INSTALLATION_CAP && window.oldest !== null) {
    // Refused until enough of the counted attempts leave the window to bring it under the cap.
    const release = sql
      .exec<{ at: number }>("SELECT at FROM setup_failures ORDER BY at ASC, id ASC LIMIT 1 OFFSET ?", window.n - INSTALLATION_CAP)
      .one();
    waitMs = Math.max(waitMs, release.at + CAP_WINDOW_MS - now);
  }
  const row = sql
    .exec<{ failures: number; last_failure_at: number }>("SELECT failures, last_failure_at FROM setup_failures_by_address WHERE address = ?", address)
    .toArray()[0];
  if (row) waitMs = Math.max(waitMs, row.last_failure_at + addressWaitMs(row.failures) - now);

  if (waitMs > 0 && waitsApply) throw new OperationRefusal(waitRefusal, undefined, Math.ceil(waitMs / 1000));

  sql.exec(
    `INSERT INTO setup_failures_by_address (address, failures, last_failure_at) VALUES (?, 1, ?)
     ON CONFLICT (address) DO UPDATE SET failures = failures + 1, last_failure_at = excluded.last_failure_at`,
    address,
    now,
  );
  sql.exec("INSERT INTO setup_failures (at) VALUES (?)", now);
  sql.exec("INSERT INTO setup_tickets (ticket, fingerprint, expires_at) VALUES (?, ?, ?)", ticketHash, fingerprint, now + TICKET_TTL_MS);
}

/** Parses an operation's input or refuses it, naming the field at most. */
export function parseOperationInput<T>(schema: z.ZodType<T>, raw: unknown): T {
  const checked = checkInput(schema, raw);
  if (!checked.ok) throw new OperationRefusal("invalid_input", checked.field);
  return checked.value;
}

export class SetupStore {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly activityLog: ActivityLog,
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
    // An installation set up by an earlier build still has them. Nothing is written when there are none.
    if (this.hasUsers() && this.sql.exec("SELECT 1 FROM setup_code_replaced LIMIT 1").toArray().length > 0) this.forgetReplaced();
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  hasUsers(): boolean {
    return this.sql.exec(`SELECT 1 FROM ${USERS_TABLE} LIMIT 1`).toArray().length > 0;
  }

  /** Set-up is open while no user exists. */
  isOpen(): boolean {
    return !this.hasUsers();
  }

  private storedFingerprint(): string | null {
    const rows = this.sql.exec<{ fingerprint: string }>("SELECT fingerprint FROM setup_code WHERE id = 1").toArray();
    return rows[0]?.fingerprint ?? null;
  }

  private forgetReplaced(): void {
    this.sql.exec("DELETE FROM setup_code_replaced");
  }

  /** True when this fingerprint was the current one once and has since been replaced (D-7). */
  private isReplaced(fingerprint: string): boolean {
    return this.sql.exec("SELECT 1 FROM setup_code_replaced WHERE fingerprint = ?", fingerprint).toArray().length > 0;
  }

  /**
   * Makes `fingerprint` the current one if it is new, remembering the one it replaces; refuses a
   * replaced fingerprint with `setup_code_replaced`, changing nothing (D-7).
   */
  private acceptFingerprint(fingerprint: string, now: number): void {
    const current = this.storedFingerprint();
    if (current === fingerprint) return;
    if (this.isReplaced(fingerprint)) throw new OperationRefusal("setup_code_replaced");
    // A fresh code: every count starts again (CA-45), and tickets issued under the old code lapse.
    this.storage.transactionSync(() => {
      if (current !== null) {
        this.sql.exec(
          "INSERT INTO setup_code_replaced (fingerprint, replaced_at) VALUES (?, ?) ON CONFLICT (fingerprint) DO NOTHING",
          current,
          now,
        );
      }
      clearCounts(this.sql);
      clearTickets(this.sql);
      this.sql.exec(
        "INSERT INTO setup_code (id, fingerprint) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET fingerprint = excluded.fingerprint",
        fingerprint,
      );
    });
  }

  /**
   * Raises the wrong-code counts for one attempt before its code is checked, or refuses it.
   * `fingerprint` is that of the configured code (the current secret), never of the entered code.
   * Refuses with `setup_closed` once a user exists, with `setup_code_replaced` when the fingerprint
   * is one a newer code replaced (D-7), and with `setup_wait` (carrying the seconds) while the
   * address or the installation must wait; a refused attempt is not counted. A counted
   * attempt returns a one-time ticket that `createFirstAdministrator` requires. `decidingClock` is
   * read once, after the ticket is made, and the step uses that reading (never earlier than `now`);
   * it defaults to `now`, and the installation object passes the real clock.
   */
  async attempt(address: string, fingerprint: string, now: number, decidingClock: () => number = () => now): Promise<SetupAttemptCounted> {
    const { ticket, ticketHash } = await newTicket();
    // From here to the return there is no await: the checks and the counting are one step.
    const decideAt = Math.max(now, decidingClock());
    if (this.hasUsers()) throw new OperationRefusal("setup_closed");

    this.acceptFingerprint(fingerprint, decideAt);

    countAttempt(this.sql, address, fingerprint, decideAt, "setup_wait", ticketHash);
    return { counted: true, ticket };
  }

  /**
   * Creates the first administrator and records the installation's name and public address, in
   * one synchronous transaction: it confirms there is still no user, that the code fingerprint is
   * still the current one and that the ticket is one issued under it, unexpired and unused, then
   * consumes the ticket and writes. Success clears the wrong-code counts and every ticket.
   * `decidingClock` is read once, after the ticket is hashed, as in `attempt`.
   */
  async createFirstAdministrator(
    input: z.output<typeof createFirstAdministratorInput>,
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<FirstAdministratorCreated> {
    const ticketHash = await hashTicket(input.ticket);
    // From here to the return there is no await: the decision and the writes are one step.
    const decideAt = Math.max(now, decidingClock());
    return this.storage.transactionSync(() => {
      if (this.hasUsers()) throw new OperationRefusal("setup_closed");
      // A newer code replaced the one this request was accepted under, dropping its ticket (D-7).
      if (this.isReplaced(input.fingerprint)) throw new OperationRefusal("setup_code_replaced");
      if (this.storedFingerprint() !== input.fingerprint) throw new OperationRefusal("setup_code_wrong");
      if (!consumeTicket(this.sql, ticketHash, input.fingerprint, decideAt)) throw new OperationRefusal("setup_code_wrong");
      const at = new Date(decideAt).toISOString();
      const userId = insertUser(this.sql, { email: input.email, name: input.name, role: "administrator", passwordHash: input.passwordHash }, decideAt);
      this.sql.exec(
        `INSERT INTO ${SETTINGS_TABLE} (id, installation_name, public_address, set_up_at) VALUES (1, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET installation_name = excluded.installation_name,
           public_address = excluded.public_address, set_up_at = excluded.set_up_at`,
        input.installationName,
        input.publicAddress,
        at,
      );
      this.forgetReplaced();
      // Story 1.14 (spec 2b; D-2, D-5, D-6): set-up's completion, in its own step, so an append that
      // throws leaves no administrator (D-1). The actor is the new administrator; no code is passed.
      this.activityLog.append(
        {
          kind: "setup_completed",
          actor: { kind: "account", id: userId, name: input.name, email: input.email, via: null },
          networkAddress: input.address ?? UNKNOWN_ADDRESS,
          detail: { installationName: input.installationName },
        },
        decideAt,
      );
      clearCounts(this.sql);
      clearTickets(this.sql);
      return { userId, installationName: input.installationName, email: input.email };
    });
  }

  /** The replaced fingerprints, oldest first, for tests and diagnostics (D-7). */
  replacedFingerprints(): string[] {
    return this.sql
      .exec<{ fingerprint: string }>("SELECT fingerprint FROM setup_code_replaced ORDER BY replaced_at ASC, fingerprint ASC")
      .toArray()
      .map((row) => row.fingerprint);
  }

  /** The stored counts, for tests and diagnostics. Holds no code, only its fingerprint. */
  counts(): SetupFailureCounts {
    return {
      fingerprint: this.storedFingerprint(),
      byAddress: this.sql
        .exec<{ address: string; failures: number; last_failure_at: number }>(
          "SELECT address, failures, last_failure_at FROM setup_failures_by_address ORDER BY address",
        )
        .toArray()
        .map((row) => ({ address: row.address, failures: row.failures, lastFailureAt: row.last_failure_at })),
      recent: this.sql
        .exec<{ at: number }>("SELECT at FROM setup_failures ORDER BY at ASC, id ASC")
        .toArray()
        .map((row) => row.at),
    };
  }
}
