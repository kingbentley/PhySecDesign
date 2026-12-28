import { z } from "zod";
import {
  base32Encode,
  codeField,
  formatRecoveryCode,
  otpauthUri,
  RECOVERY_CODE_ALPHABET,
  RECOVERY_CODE_COUNT,
  RECOVERY_CODE_LENGTH,
  setupIdField,
  TOTP_SECRET_BYTES,
  TWO_STEP_SETUP_TTL_MS,
} from "../../shared/twoStep";
import { accessTokenDaysField } from "../../shared/accessTokens";
import type { Actor } from "../../shared/actor";
import type { RouteId } from "../../shared/routes";
import { SIGNIN_TICKET_TTL_MS } from "../../shared/signin";
import { newMarkerId } from "../auth/marker";
import { PASSWORD_HASH_ALGORITHM, type PasswordHash } from "../auth/password";
import { randomHex, sha256Hex } from "../auth/session";
import { hashTicket, newTicket } from "../auth/ticket";
import { matchingStep } from "../auth/totp";
import { OperationRefusal } from "../objects/ObjectBase";
import { deploymentKeyField, keyAttempt, type KeyGuard, type KeyStatus, type PendingEncryption } from "./keyGuard";
import { SETTINGS_TABLE, USERS_TABLE } from "./setupStore";
import { gateField, type Admitted, type Caller, type Gate } from "./gate";
import { hashIdentity, type SignInStore, type TwoStepAccess } from "./signInStore";
import { TWO_STEP_RULE_ACCOUNT_SQL } from "./twoStepRule";
// The activity log (story 1.14, spec 1): this store records its entries through it (specs 2 to 3b).
import type { ActivityLog } from "./activityLog";

// Two-step storage in the installation object (story 1.5, spec 2: D-5, D-6, D-9, D-10, D-12, D-15,
// D-22). Tables are created if absent under data format 1 (standing rule 8).
//
// - `two_step`: one row per account with two-step verification on: the authenticator secret as
//   `v1.` ciphertext under the deployment key with associated data `two-step:<account id>`, the last
//   accepted time step (D-6) and the time it was turned on.
// - `two_step_setups`: at most one unconfirmed set-up per account: a random set-up identifier (not
//   secret), the secret encrypted with associated data `two-step-setup:<account id>`, and an indexed
//   expiry 10 minutes after the start (D-10). Starting again replaces it.
// - `recovery_codes`: the SHA-256 of each normalised recovery code (D-9), never a code.
// - `account_check_tickets`: the counted password check of an account action (D-5). Like a sign-in
//   ticket it binds the account, the presented session's hash, the email key, the address failure
//   row, the counted marker and the stored hash's identity, plus the purpose; it lasts 5 minutes.
// - `account_password_tickets` (story 1.6, spec 3, D-5): the same check for a password change, with
//   the same columns but no purpose. A table of its own, so `account_check_tickets` and the CHECK
//   constraint every installation since story 1.5 has (`purpose IN (...)`) never change (finding 1).
//   The account store (accountStore.ts) completes it through `consumePasswordTicket`.
// - `account_access_token_tickets` (story 1.19, build 3, D-2): the same check for a new access token, in a
//   table of its own for the same reason, with the password ticket's columns and the account's email the
//   check was counted for. The token store (tokenStore.ts) completes it through `consumeAccessTokenTicket`.
// The `ticket` column of these three tables holds the ticket's SHA-256, never the ticket (SCRUM-279,
// server/auth/ticket.ts).
//
// From story 1.8 (D-2; spec 5 for the check, spec 6 for the rest) every operation takes the gate
// input the router built and is decided by the access gate for the routes it accepts, fixed where it
// is registered (`TWO_STEP_ROUTES` and `ACCOUNT_ROUTES` in Installation.ts), in its deciding step:
// the gate refuses a request without a live session, and its actor is the account the operation
// works for. Nothing here finds the session itself. An operation that awaits cryptography may decide
// before the await to fail early (or, for a completion, to skip work a refusal would waste); the
// decision that binds is the one in the deciding step, with the clock read after the last await.
// The integrity checks stay with their codes: the ticket's purpose, session, account and stored hash
// (`two_step_password_wrong`), and the account or email unchanged across the awaits (`not_signed_in`,
// allow-listed in tests/access-checks.test.mjs). The deployment key arrives only in an operation's
// input (D-22) and only the key guard handles it.
//
// An account action (turn on, turn off, fresh codes, and from story 1.6 a password change) is two
// calls. `accountCheck` refuses before counting when the action cannot apply (already on, off, no
// usable key; for a password change none of these, D-5), then counts exactly as a
// sign-in attempt (SignInStore.countAttempt) and answers the stored hash and a ticket; the Worker
// checks the password through the hash queue and completes with the outcome. The completion
// consumes the ticket whatever the outcome; a ticket of another purpose, session or stored hash, or
// a failure, is `two_step_password_wrong` with the counts left raised. Counts clear only when the
// whole action succeeds.
//
// Each operation does its cryptography first (random bytes, encryption, decryption, candidate codes,
// code hashes), then one synchronous step that re-reads every row it decides on before writing
// (finding 18). Expired set-ups and tickets are pruned at most TWO_STEP_PRUNE_BATCH per table: by a
// successful check or confirm, in its deciding step (a refused one rolls its pruning back), and by
// every completion whatever its outcome, in the step that consumes the ticket. Nothing here logs;
// no refusal carries a value.
//
// Story 1.11, spec 3 (D-13, D-14, D-18): an administrator's two-step reset deletes, through
// `resetForAccount`, the account's `two_step` row, set-ups, recovery codes, account checks and pending
// second steps; `turnOffTwoStep` deletes the pending second steps too (SCRUM-297). While an administrator requires two-step
// verification for the account (`users.two_step_required`), the `turn_off` account check and
// `turnOffTwoStep` refuse `two_step_required` before the password is counted or the ticket consumed,
// writing nothing; the state read answers `required`; a confirmed set-up clears the account's set-up
// offer (`users.two_step_offer`). These tables and columns are installation records, which a revision
// restore leaves unchanged (standing rule 9, D-25).
//
// Story 1.16 (D-1, D-19, D-21): "required" is the one rule of twoStepRule.ts, by the account's flag or the
// installation's setting `installation_settings.require_two_step`, for the state read, the `turn_off`
// check and the turn-off. A confirm by an account that owed set-up (required, no `two_step` row, read
// in the confirm's step) ends every other session of the account and gives the confirming one a new
// token, as "Sign out everywhere else" does, with a `signed_out_elsewhere` entry beside `two_step_on`
// only when it ended a live session (D-19 as extended 2026-12-16). Every confirm, owed or not, sets the
// account's marker floor in its step and answers the confirming browser a fresh marker, as a password
// change does, and takes the earlier markers away from the account's sign-ins under way: a marker
// earned with the password alone buys no guesses at the code (D-21).

export const TWO_STEP_TABLE = "two_step";
export const TWO_STEP_SETUPS_TABLE = "two_step_setups";
export const RECOVERY_CODES_TABLE = "recovery_codes";
export const ACCOUNT_CHECK_TICKETS_TABLE = "account_check_tickets";
/** A password change's counted check (story 1.6, D-5): `account_check_tickets`' columns without `purpose`. */
export const ACCOUNT_PASSWORD_TICKETS_TABLE = "account_password_tickets";
/** A new access token's counted check (story 1.19, D-2): the password ticket's columns, and the email it was counted for. */
export const ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE = "account_access_token_tickets";
export const TWO_STEP_TABLES = [
  TWO_STEP_TABLE,
  TWO_STEP_SETUPS_TABLE,
  RECOVERY_CODES_TABLE,
  ACCOUNT_CHECK_TICKETS_TABLE,
  ACCOUNT_PASSWORD_TICKETS_TABLE,
  ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE,
] as const;

/** The tables of counted account checks, each consumed, pruned and deleted with the others. */
const CHECK_TICKET_TABLES = [ACCOUNT_CHECK_TICKETS_TABLE, ACCOUNT_PASSWORD_TICKETS_TABLE, ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE] as const;

/** The most expired rows deleted from one table by one write. */
export const TWO_STEP_PRUNE_BATCH = 20;
/** How long an account check's ticket lasts: as a sign-in ticket, 5 minutes. */
export const ACCOUNT_CHECK_TTL_MS = SIGNIN_TICKET_TTL_MS;
const SETUP_ID_BYTES = 16;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${TWO_STEP_TABLE} (
     account_id TEXT PRIMARY KEY,
     secret_ciphertext TEXT NOT NULL,
     last_step INTEGER NOT NULL,
     turned_on_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ${TWO_STEP_SETUPS_TABLE} (
     account_id TEXT PRIMARY KEY,
     setup_id TEXT NOT NULL,
     secret_ciphertext TEXT NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS two_step_setups_expires_at ON ${TWO_STEP_SETUPS_TABLE} (expires_at)`,
  `CREATE TABLE IF NOT EXISTS ${RECOVERY_CODES_TABLE} (
     code_hash TEXT PRIMARY KEY,
     account_id TEXT NOT NULL,
     made_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS recovery_codes_account_id ON ${RECOVERY_CODES_TABLE} (account_id)`,
  `CREATE TABLE IF NOT EXISTS ${ACCOUNT_CHECK_TICKETS_TABLE} (
     ticket TEXT PRIMARY KEY,
     account_id TEXT NOT NULL,
     session_hash TEXT NOT NULL,
     email_key TEXT NOT NULL,
     address_failure_id INTEGER,
     marker_id TEXT,
     hash_identity TEXT NOT NULL,
     purpose TEXT NOT NULL CHECK (purpose IN ('turn_on', 'turn_off', 'fresh_codes')),
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS account_check_tickets_expires_at ON ${ACCOUNT_CHECK_TICKETS_TABLE} (expires_at)`,
  `CREATE TABLE IF NOT EXISTS ${ACCOUNT_PASSWORD_TICKETS_TABLE} (
     ticket TEXT PRIMARY KEY,
     account_id TEXT NOT NULL,
     session_hash TEXT NOT NULL,
     email_key TEXT NOT NULL,
     address_failure_id INTEGER,
     marker_id TEXT,
     hash_identity TEXT NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS account_password_tickets_expires_at ON ${ACCOUNT_PASSWORD_TICKETS_TABLE} (expires_at)`,
  `CREATE TABLE IF NOT EXISTS ${ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE} (
     ticket TEXT PRIMARY KEY,
     account_id TEXT NOT NULL,
     session_hash TEXT NOT NULL,
     email_key TEXT NOT NULL,
     address_failure_id INTEGER,
     marker_id TEXT,
     hash_identity TEXT NOT NULL,
     email TEXT NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS account_access_token_tickets_expires_at ON ${ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE} (expires_at)`,
];

const addressField = z.string().min(1).max(100);
/** A ticket as an operation receives it: 64 hex digits. Shared with the password change (accountStore.ts). */
export const ticketField = z.string().regex(/^[0-9a-f]{64}$/);
const outcomeField = z.enum(["success", "failure"]);
export const accountCheckPurposeField = z.enum(["turn_on", "turn_off", "fresh_codes", "change_password", "create_access_token"]);
export type AccountCheckPurpose = z.infer<typeof accountCheckPurposeField>;

/** The purposes whose action encrypts or decrypts under the deployment key (story 1.6, D-5, finding 5: an explicit list). */
function needsKey(purpose: AccountCheckPurpose): boolean {
  return purpose === "turn_on" || purpose === "fresh_codes";
}

/** The two-step state read (D-12): from story 1.8 (spec 6) the gate input instead of the cookies. */
export const twoStepStateInput = z.object({ gate: gateField, deploymentKey: deploymentKeyField }).strict();
/**
 * An account check (story 1.5, D-5): from story 1.8 (spec 5) the gate input instead of the cookies.
 * The account the page shows (story 1.6, D-8) is no longer an input: it is the gate input's page
 * binding, which the gate compares for every route a check is made for (D-9; the two-step ones, SCRUM-298).
 * `expiresInDays` comes with a new access token's check and no other (story 1.19, D-2): its rules are asked
 * before the password is counted.
 */
export const accountCheckInput = z
  .object({
    gate: gateField,
    address: addressField,
    purpose: accountCheckPurposeField,
    expiresInDays: accessTokenDaysField.optional(),
    deploymentKey: deploymentKeyField,
  })
  .strict()
  .refine((input) => (input.purpose === "create_access_token") === (input.expiresInDays !== undefined), { path: ["expiresInDays"] });

/**
 * The route each account check's purpose is made for (story 1.8, spec 5). The gate admits a check
 * only for the routes `accountCheck` accepts; a purpose made for another route than the gate input's
 * is `internal_error`, so one purpose's route can never make another purpose's ticket.
 */
export const ACCOUNT_CHECK_ROUTE_OF_PURPOSE = {
  change_password: "accountPassword",
  turn_on: "twoStepStart",
  turn_off: "twoStepTurnOff",
  fresh_codes: "twoStepRecoveryCodes",
  create_access_token: "accessTokenCreate",
} as const satisfies Record<AccountCheckPurpose, RouteId>;
// The completions take the gate input instead of the cookies (story 1.8, spec 6).
export const startTwoStepInput = z
  .object({ gate: gateField, ticket: ticketField, outcome: outcomeField, deploymentKey: deploymentKeyField })
  .strict();
export const confirmTwoStepInput = z
  .object({ gate: gateField, setupId: setupIdField, code: codeField, deploymentKey: deploymentKeyField })
  .strict();
export const turnOffTwoStepInput = z.object({ gate: gateField, ticket: ticketField, outcome: outcomeField }).strict();
export const renewRecoveryCodesInput = z
  .object({ gate: gateField, ticket: ticketField, outcome: outcomeField, code: codeField, deploymentKey: deploymentKeyField })
  .strict();

export type TwoStepAvailability = "available" | "no_key" | "key_mismatch";

/** The signed-in account's two-step state (D-12). */
export interface TwoStepState {
  enabled: boolean;
  recoveryCodesRemaining: number;
  availability: TwoStepAvailability;
  email: string;
  /** Whether an administrator requires two-step verification for the account (story 1.11, D-18). */
  required: boolean;
}

/** What a counted account check answers the Worker: the stored hash to check and the ticket. */
export interface AccountCheckCounted {
  ticket: string;
  passwordHash: PasswordHash;
}

/**
 * Days a new access token may not have (story 1.19, D-2): an answer, not a refusal, because the message the
 * person gets states the installation's longest lifetime and a refusal carries no text.
 */
export interface TokenExpiryRefused {
  refused: "token_expiry";
  maxDays: number;
}

/**
 * The token store's rules for a new access token (story 1.19, D-2), for the account, the days and the time:
 * throws a refusal, answers one for the days, or null. Synchronous and read-only.
 */
export type NewTokenRules = (accountId: string, expiresInDays: number, now: number) => TokenExpiryRefused | null;

/** What a started set-up answers (D-10, D-12): the only reply that holds the secret. */
export interface TwoStepStarted {
  setupId: string;
  /** RFC 4648 base32 without padding, 32 characters. Never logged. */
  secret: string;
  otpauthUri: string;
  installationName: string;
  email: string;
}

/** A new set of recovery codes, formatted, answered once (confirm and fresh codes). */
export interface RecoveryCodesMade {
  recoveryCodes: string[];
}

/**
 * A confirmed set-up's codes, and what the Worker sets the cookies from (story 1.16, D-19, D-21). The
 * token and the marker go only into the `Set-Cookie` lines; never logged.
 */
export interface TwoStepConfirmed extends RecoveryCodesMade {
  identifier: string;
  /** The confirming session's new token when the account owed set-up (D-19), else null: it keeps its own. */
  sessionToken: string | null;
  /** A fresh marker signed with the account's marker floor as stored after the confirm (D-21). */
  marker: string;
}

/**
 * A fresh set (story 1.6, D-9): also the email of the account whose password and code were checked,
 * read in the deciding step, for the page's file.
 */
export interface FreshRecoveryCodesMade extends RecoveryCodesMade {
  email: string;
}

export interface TwoStepTurnedOff {
  enabled: false;
}

/** The admitted account as an entry's actor: its name as the gate read it, and its email. */
function ownActor(actor: Actor, email: string) {
  return { kind: "account" as const, id: actor.accountId, name: actor.name, email, via: actor.via };
}

interface SessionAccountRow {
  id: string;
  email: string;
  password_algorithm: string;
  password_n: number;
  password_r: number;
  password_p: number;
  password_key_length: number;
  password_salt: string;
  password_hash: string;
}

/** A consumed password-change ticket (story 1.6, D-5): its bindings, for the account store's deciding step. */
export interface PasswordTicketRow {
  account_id: string;
  session_hash: string;
  email_key: string;
  address_failure_id: number | null;
  marker_id: string | null;
  hash_identity: string;
}

/** A consumed access-token ticket (story 1.19, D-2): the password ticket's bindings and the email the check was counted for. */
export interface AccessTokenTicketRow extends PasswordTicketRow {
  email: string;
}

interface TicketRow extends PasswordTicketRow {
  purpose: AccountCheckPurpose;
}

function availabilityOf(status: KeyStatus): TwoStepAvailability {
  if (status === "ready") return "available";
  if (status === "none") return "no_key";
  return "key_mismatch";
}

/**
 * The refusal for a status that does not allow encrypting or decrypting, or null when it does. Also
 * the refusal of requiring two-step verification where set-up is impossible (story 1.11, D-15).
 */
export function keyRefusal(status: KeyStatus): OperationRefusal | null {
  if (status === "none") return new OperationRefusal("deployment_key_missing");
  if (status === "missing" || status === "mismatch") return new OperationRefusal("deployment_key_mismatch");
  return null;
}

/** A recovery code: 16 random characters of Crockford's base32 in lower case (80 bits, D-9). */
function newRecoveryCode(): string {
  // 256 is a multiple of 32, so the low five bits of each byte are uniform.
  const bytes = crypto.getRandomValues(new Uint8Array(RECOVERY_CODE_LENGTH));
  let code = "";
  for (const byte of bytes) code += RECOVERY_CODE_ALPHABET[byte & 31];
  return code;
}

/** The SHA-256 a recovery code is stored as: of the normalised code, 64 hex digits. */
export function recoveryCodeHash(normalisedCode: string): Promise<string> {
  return sha256Hex(normalisedCode);
}

/** A new set of recovery codes and their hashes, made before the synchronous step that stores them. */
async function newRecoveryCodeSet(): Promise<{ codes: string[]; hashes: string[] }> {
  const codes = new Set<string>();
  while (codes.size < RECOVERY_CODE_COUNT) codes.add(newRecoveryCode());
  const list = [...codes];
  return { codes: list, hashes: await Promise.all(list.map(recoveryCodeHash)) };
}

export class TwoStepStore implements TwoStepAccess {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly signIn: SignInStore,
    private readonly keyGuard: KeyGuard,
    private readonly gate: Gate,
    private readonly activityLog: ActivityLog,
    /** Called only when a check is decided, so the token store, which needs this one, may be built after it. */
    private readonly newTokenRules: NewTokenRules,
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /** Deletes expired set-ups and tickets, at most TWO_STEP_PRUNE_BATCH per table, oldest first. */
  private prune(now: number): void {
    for (const table of [TWO_STEP_SETUPS_TABLE, ...CHECK_TICKET_TABLES]) {
      this.sql.exec(
        `DELETE FROM ${table} WHERE rowid IN (SELECT rowid FROM ${table} WHERE expires_at <= ? ORDER BY expires_at LIMIT ?)`,
        now,
        TWO_STEP_PRUNE_BATCH,
      );
    }
  }

  /**
   * An early decision (story 1.8, D-2) for a completion that consumes its ticket whatever follows:
   * the admitted account, or null when the gate refuses `not_signed_in` (no live session) or
   * `access_changed` (a session ended by deactivation, story 1.9's D-2), so the completion skips its
   * cryptography but still consumes the ticket and is refused in its deciding step, as before the
   * gate. Any other refusal (`account_changed`, SCRUM-298, `two_step_setup_required`, or a wiring
   * fault, `internal_error`) is raised at once, before the ticket is consumed; the account check
   * refuses the first two the same way, before it makes a ticket. Recognising the gate's refusal here
   * refuses nothing itself (allow-listed in tests/access-checks.test.mjs).
   */
  private earlyAdmitted(caller: Caller, now: number, accepts: readonly string[]): Admitted | null {
    try {
      return this.gate.decide(caller, now, accepts);
    } catch (error) {
      if (error instanceof OperationRefusal && (error.code === "not_signed_in" || error.code === "access_changed")) return null;
      throw error;
    }
  }

  /** An account's id, email and stored hash, or null. Synchronous and read-only. */
  private accountRow(accountId: string): SessionAccountRow | null {
    return (
      this.sql
        .exec<SessionAccountRow & Record<string, SqlStorageValue>>(
          `SELECT id, email, password_algorithm, password_n, password_r, password_p, password_key_length, password_salt, password_hash
             FROM ${USERS_TABLE} WHERE id = ?`,
          accountId,
        )
        .toArray()[0] ?? null
    );
  }

  private twoStepRow(accountId: string): { secret_ciphertext: string; last_step: number } | null {
    return (
      this.sql
        .exec<{ secret_ciphertext: string; last_step: number }>(`SELECT secret_ciphertext, last_step FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, accountId)
        .toArray()[0] ?? null
    );
  }

  // The sign-in store's access to these rows for the second sign-in step (story 1.5, spec 3).

  /** Synchronous: the account's `two_step` row, or null when two-step verification is off. */
  secretRow(accountId: string): { secretCiphertext: string; lastStep: number } | null {
    const row = this.twoStepRow(accountId);
    return row ? { secretCiphertext: row.secret_ciphertext, lastStep: row.last_step } : null;
  }

  /** Decrypts the account's `two_step` ciphertext under the key guard (associated data `two-step:<account id>`). */
  decryptSecret(deploymentKey: string | null | undefined, ciphertext: string, accountId: string): Promise<Uint8Array | null> {
    return this.keyGuard.decrypt(deploymentKey, ciphertext, `two-step:${accountId}`);
  }

  /** Synchronous: sets the account's last accepted step (D-6). */
  setLastStep(accountId: string, step: number): void {
    this.sql.exec(`UPDATE ${TWO_STEP_TABLE} SET last_step = ? WHERE account_id = ?`, step, accountId);
  }

  /**
   * Synchronous: deletes the account's account-check, password-change and access-token tickets, all of
   * them unused, since a completion consumes its ticket (story 1.6, D-7: "Sign out everywhere else";
   * spec 3: the password change, through the same helper).
   */
  deleteAccountChecks(accountId: string): void {
    for (const table of CHECK_TICKET_TABLES) this.sql.exec(`DELETE FROM ${table} WHERE account_id = ?`, accountId);
  }

  /** Synchronous: deletes the account's unconfirmed set-up, for its deactivation (story 1.9, D-1). */
  deleteSetups(accountId: string): void {
    this.sql.exec(`DELETE FROM ${TWO_STEP_SETUPS_TABLE} WHERE account_id = ?`, accountId);
  }

  /** Synchronous: deletes the account's recovery code with this hash, once (`DELETE … RETURNING`). */
  useRecoveryCode(accountId: string, codeHash: string): boolean {
    return (
      this.sql.exec(`DELETE FROM ${RECOVERY_CODES_TABLE} WHERE code_hash = ? AND account_id = ? RETURNING code_hash`, codeHash, accountId).toArray()
        .length > 0
    );
  }

  private liveSetup(accountId: string, now: number): { setup_id: string; secret_ciphertext: string } | null {
    return (
      this.sql
        .exec<{ setup_id: string; secret_ciphertext: string }>(
          `SELECT setup_id, secret_ciphertext FROM ${TWO_STEP_SETUPS_TABLE} WHERE account_id = ? AND expires_at > ?`,
          accountId,
          now,
        )
        .toArray()[0] ?? null
    );
  }

  /**
   * Whether the account is required to use two-step verification (story 1.11, D-15; story 1.16, D-1:
   * the rule's fragment, by its own flag or the installation's setting). It asks "required", not
   * "owing": the state read's `required`, the `turn_off` check and the turn-off. Synchronous and read-only.
   */
  private isRequired(accountId: string): boolean {
    return this.sql.exec<{ required: number }>(TWO_STEP_RULE_ACCOUNT_SQL, accountId).toArray()[0]?.required === 1;
  }

  /** Whether the account owes two-step set-up (story 1.16, D-1, D-19): required and no `two_step` row. Synchronous and read-only. */
  private owesSetUp(accountId: string): boolean {
    return this.sql.exec<{ owed: number }>(TWO_STEP_RULE_ACCOUNT_SQL, accountId).toArray()[0]?.owed === 1;
  }

  /**
   * Synchronous, inside an administrator's two-step reset step (story 1.11, D-13): deletes the
   * account's `two_step` row, its unconfirmed set-up, every recovery code, its account-check,
   * password-change and access-token tickets, and its pending second steps (a second step under way then answers
   * `second_step_expired`). Sessions, the password, markers and the requirement are left; the caller
   * sets the set-up offer.
   */
  resetForAccount(accountId: string, now: number): void {
    this.sql.exec(`DELETE FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, accountId);
    this.deleteSetups(accountId);
    this.sql.exec(`DELETE FROM ${RECOVERY_CODES_TABLE} WHERE account_id = ?`, accountId);
    this.deleteAccountChecks(accountId);
    this.signIn.deletePendingSignIns(accountId, now);
  }

  private recoveryCodesRemaining(accountId: string): number {
    return this.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${RECOVERY_CODES_TABLE} WHERE account_id = ?`, accountId).one().n;
  }

  private installationName(): string {
    const row = this.sql.exec<{ installation_name: string }>(`SELECT installation_name FROM ${SETTINGS_TABLE} WHERE id = 1`).toArray()[0];
    if (!row) throw new Error("The installation has an account but no settings row.");
    return row.installation_name;
  }

  /** Replaces the account's recovery codes with a new set of hashes. Synchronous. */
  private storeRecoveryCodes(accountId: string, hashes: string[], now: number): void {
    this.sql.exec(`DELETE FROM ${RECOVERY_CODES_TABLE} WHERE account_id = ?`, accountId);
    for (const hash of hashes) {
      this.sql.exec(`INSERT INTO ${RECOVERY_CODES_TABLE} (code_hash, account_id, made_at) VALUES (?, ?, ?)`, hash, accountId, now);
    }
  }

  /**
   * Consumes the ticket with this hash (`hashTicket`) from `table` in its own synchronous step, so it is gone whatever follows, and
   * prunes in the same committed step, so a refused completion still prunes. Answers the columns every
   * table has and `column`, the one of the ticket's own table.
   */
  private consumeTicket(table: typeof ACCOUNT_CHECK_TICKETS_TABLE, ticketHash: string, now: number, column: "purpose"): TicketRow | null;
  private consumeTicket(table: typeof ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE, ticketHash: string, now: number, column: "email"): AccessTokenTicketRow | null;
  private consumeTicket(table: typeof ACCOUNT_PASSWORD_TICKETS_TABLE, ticketHash: string, now: number, column: null): PasswordTicketRow | null;
  private consumeTicket(table: (typeof CHECK_TICKET_TABLES)[number], ticketHash: string, now: number, column: "purpose" | "email" | null): PasswordTicketRow | null {
    return this.storage.transactionSync(() => {
      this.prune(now);
      return (
        this.sql
          .exec<PasswordTicketRow & Record<string, SqlStorageValue>>(
            `DELETE FROM ${table} WHERE ticket = ? AND expires_at > ?
             RETURNING account_id, session_hash, email_key, address_failure_id, marker_id, hash_identity${column === null ? "" : `, ${column}`}`,
            ticketHash,
            now,
          )
          .toArray()[0] ?? null
      );
    });
  }

  /**
   * Consumes a password-change ticket (story 1.6, D-5) in its own committed synchronous step, with
   * the two-step tables' pruning, whatever the completion then decides. Answers its bindings, or
   * null when it is missing, used or expired at `now`. Takes the ticket's hash (`hashTicket`), so
   * that nothing here awaits. Call it, as the completions here do, after
   * the last await and just before the deciding step.
   */
  consumePasswordTicket(ticketHash: string, now: number): PasswordTicketRow | null {
    return this.consumeTicket(ACCOUNT_PASSWORD_TICKETS_TABLE, ticketHash, now, null);
  }

  /** Consumes a new access token's ticket (story 1.19, D-2), as `consumePasswordTicket` does a password change's. */
  consumeAccessTokenTicket(ticketHash: string, now: number): AccessTokenTicketRow | null {
    return this.consumeTicket(ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE, ticketHash, now, "email");
  }

  /**
   * Synchronous, inside the deciding step and after the gate's decision there (which refuses no live
   * session `not_signed_in`): the admitted account when the consumed ticket matches the purpose, the
   * admitted session and the same stored hash, and the outcome is success. Any fault of these is
   * `two_step_password_wrong` (integrity checks of the ticket, not access checks).
   */
  private checkedAccount(row: TicketRow | null, purpose: AccountCheckPurpose, outcome: "success" | "failure", admitted: Admitted): SessionAccountRow {
    const tokenHash = this.gate.sessionOf(admitted).tokenHash;
    // The gate read the session's account in this step; a missing row is a fault, never a refusal.
    const account = this.accountRow(admitted.actor.accountId);
    if (!account) throw new OperationRefusal("internal_error");
    if (
      !row ||
      outcome !== "success" ||
      row.purpose !== purpose ||
      row.session_hash !== tokenHash ||
      row.account_id !== account.id ||
      row.hash_identity !== hashIdentity(account)
    ) {
      throw new OperationRefusal("two_step_password_wrong");
    }
    return account;
  }

  /**
   * Records a person's own two-step change at `at` (story 1.14, spec 3; D-2, D-6): the admitted
   * account acting, with its name as the gate read it and its email, no subject and an empty detail.
   * Synchronous: call it inside the deciding step, after every refusal, so a refused change writes nothing.
   */
  private recordOwn(kind: "two_step_on" | "two_step_off" | "recovery_codes_renewed", actor: Actor, email: string, at: number): void {
    this.activityLog.append({ kind, actor: ownActor(actor, email), detail: {} }, at);
  }

  private clearCounts(row: TicketRow): void {
    this.signIn.clearCounts({ emailKey: row.email_key, markerId: row.marker_id, addressFailureId: row.address_failure_id });
  }

  /**
   * The admitted account's two-step state (D-12). Writes nothing. Decided by the gate for `accepts`
   * (story 1.8, D-2) after the last await, with one reading of `decidingClock` (never earlier than
   * `now`), in the same synchronous step as the reads.
   */
  async twoStepState(
    input: z.output<typeof twoStepStateInput>,
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<TwoStepState> {
    const caller = await this.gate.identify(input.gate);
    const status = await this.keyGuard.keyStatus(input.deploymentKey);
    // From here to the return there is no await: the decision and the reads are one step (D-15).
    const decideAt = Math.max(now, decidingClock());
    const { actor } = this.gate.decide(caller, decideAt, accepts);
    const account = this.accountRow(actor.accountId);
    if (!account) throw new OperationRefusal("internal_error");
    const enabled = this.twoStepRow(account.id) !== null;
    return {
      enabled,
      recoveryCodesRemaining: enabled ? this.recoveryCodesRemaining(account.id) : 0,
      availability: availabilityOf(status),
      email: account.email,
      required: this.isRequired(account.id),
    };
  }

  /**
   * Counts the password check of an account action (D-5) and answers the stored hash and a ticket.
   * Refuses before counting: the gate's refusals for `accepts` (story 1.8, D-2: `not_signed_in`,
   * and `account_changed` when the route's page binding names another account, D-9);
   * `internal_error` for a purpose made for another route (`ACCOUNT_CHECK_ROUTE_OF_PURPOSE`);
   * `not_signed_in` when the account's email changed across the awaits (an integrity check: the
   * email key was computed for it); `two_step_already_on` (turn on while on);
   * `two_step_off` (turn off or fresh codes while off); for turn on and fresh codes,
   * `deployment_key_missing` or `deployment_key_mismatch` (finding 14); then `signin_wait` while a
   * wait applies to the account's email, the browser's usable marker or the known address. A
   * password change (`change_password`, story 1.6, D-5) meets none of the two-step or key
   * conditions; its ticket goes into `account_password_tickets`. Nor does a new access token
   * (`create_access_token`, story 1.19, D-2), which meets the token store's rules instead, also before
   * counting; its ticket goes into `account_access_token_tickets`. The browser's marker counts only
   * when it is at or above its account's floor, read in the deciding step (D-6).
   *
   * `now` is the request's time, for an early decision that fails before the cryptography, the reads
   * before it and the marker; `decidingClock` is read once after the last await, and the deciding
   * step's decision (the one that binds), counting and ticket expiry use that reading (never earlier than `now`; story 1.6's D-15). It
   * defaults to `now`; the installation object passes the real clock. The same holds for the three
   * ticket completions (start, turn off, fresh codes) and the confirm below.
   *
   * Only an input with `expiresInDays`, so a new access token's, can be answered `TokenExpiryRefused`; a caller
   * that passes on any purpose, as the installation object does, must allow for it.
   */
  accountCheck(
    input: z.output<typeof accountCheckInput> & { expiresInDays: number },
    accepts: readonly string[],
    now: number,
    decidingClock?: () => number,
  ): Promise<AccountCheckCounted | TokenExpiryRefused>;
  accountCheck(input: z.output<typeof accountCheckInput>, accepts: readonly string[], now: number, decidingClock?: () => number): Promise<AccountCheckCounted>;
  async accountCheck(
    input: z.output<typeof accountCheckInput>,
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<AccountCheckCounted | TokenExpiryRefused> {
    // Cryptography and reads that need no deciding first. An early decision fails before the
    // cryptography; the one in the deciding step below binds (story 1.8, D-2).
    const caller = await this.gate.identify(input.gate);
    // A wiring fault, decided before anything that depends on the session (review of spec 5): a
    // missing gate input (which `identify` above accepts; this line refuses it), or one for another
    // purpose's route.
    const gate = caller.gate;
    if (gate === null || ACCOUNT_CHECK_ROUTE_OF_PURPOSE[input.purpose] !== gate.route) throw new OperationRefusal("internal_error");
    const early = this.gate.decide(caller, now, accepts);
    const tokenHash = this.gate.sessionOf(early).tokenHash;
    const before = this.accountRow(early.actor.accountId);
    if (!before) throw new OperationRefusal("internal_error");
    // The key's status only for the actions that use the key (an explicit list, story 1.6, D-5).
    const status = needsKey(input.purpose) ? await this.keyGuard.keyStatus(input.deploymentKey) : null;
    // The gate input's cookies are the request's (the marker cookie among them).
    const { emailKey, marker } = await this.signIn.countingInputs(before.email, gate.cookies, now);
    const { ticket, ticketHash } = await newTicket();

    // From here to the return there is no await: the checks, the counting and the ticket are one
    // step, decided with one reading of the clock (D-15).
    const decideAt = Math.max(now, decidingClock());
    return this.storage.transactionSync(() => {
      this.prune(decideAt);
      // The gate's decision that binds, before anything is counted (story 1.8, D-2, D-9).
      const { actor } = this.gate.decide(caller, decideAt, accepts);
      const account = this.accountRow(actor.accountId);
      // The email key was computed for the email read before; a changed email is a changed account.
      if (!account || account.id !== before.id || account.email !== before.email) throw new OperationRefusal("not_signed_in");
      // Explicit lists (story 1.6, D-5, finding 5): a password change meets none of these.
      const on = this.twoStepRow(account.id) !== null;
      if (input.purpose === "turn_on" && on) throw new OperationRefusal("two_step_already_on");
      if ((input.purpose === "turn_off" || input.purpose === "fresh_codes") && !on) throw new OperationRefusal("two_step_off");
      // Story 1.11 (D-18; criterion 19): turning off while an administrator requires it, before counting.
      if (input.purpose === "turn_off" && this.isRequired(account.id)) throw new OperationRefusal("two_step_required");
      if (needsKey(input.purpose) && status !== null) {
        const refusal = keyRefusal(status);
        if (refusal) throw refusal;
      }
      if (input.purpose === "create_access_token") {
        // The input's schema gives this purpose its days, so a check without them is a wiring fault.
        if (input.expiresInDays === undefined) throw new OperationRefusal("internal_error");
        const refusal = this.newTokenRules(account.id, input.expiresInDays, decideAt);
        if (refusal) return refusal;
      }

      // The marker's floor is read here, in the deciding step (story 1.6, D-6).
      const markerId = marker && marker.accountId === account.id && this.signIn.markerAboveFloor(marker) ? marker.markerId : null;
      const counted = this.signIn.countAttempt({ emailKey, markerId, address: input.address }, decideAt);
      if (input.purpose === "create_access_token") {
        this.sql.exec(
          `INSERT INTO ${ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE} (ticket, account_id, session_hash, email_key, address_failure_id, marker_id,
             hash_identity, email, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ticketHash,
          account.id,
          tokenHash,
          emailKey,
          counted.addressFailureId,
          counted.usableMarker,
          hashIdentity(account),
          account.email,
          decideAt + ACCOUNT_CHECK_TTL_MS,
        );
      } else if (input.purpose === "change_password") {
        this.sql.exec(
          `INSERT INTO ${ACCOUNT_PASSWORD_TICKETS_TABLE} (ticket, account_id, session_hash, email_key, address_failure_id, marker_id,
             hash_identity, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          ticketHash,
          account.id,
          tokenHash,
          emailKey,
          counted.addressFailureId,
          counted.usableMarker,
          hashIdentity(account),
          decideAt + ACCOUNT_CHECK_TTL_MS,
        );
      } else {
        this.sql.exec(
          `INSERT INTO ${ACCOUNT_CHECK_TICKETS_TABLE} (ticket, account_id, session_hash, email_key, address_failure_id, marker_id,
             hash_identity, purpose, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ticketHash,
          account.id,
          tokenHash,
          emailKey,
          counted.addressFailureId,
          counted.usableMarker,
          hashIdentity(account),
          input.purpose,
          decideAt + ACCOUNT_CHECK_TTL_MS,
        );
      }
      return {
        ticket,
        passwordHash: {
          algorithm: account.password_algorithm as typeof PASSWORD_HASH_ALGORITHM,
          n: account.password_n,
          r: account.password_r,
          p: account.password_p,
          keyLength: account.password_key_length,
          salt: account.password_salt,
          hash: account.password_hash,
        },
      };
    });
  }

  /**
   * Starts a set-up after a correct password (ticket purpose `turn_on`): a new 20-byte secret,
   * encrypted, under a new set-up identifier, replacing any earlier set-up, for 10 minutes (D-10).
   * Clears the counts. Answers the only reply that holds the secret. `decidingClock` is read once,
   * after the encryption, for the ticket's consumption, the deciding step and the set-up's expiry (see `accountCheck`).
   */
  async startTwoStep(
    input: z.output<typeof startTwoStepInput>,
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<TwoStepStarted> {
    const caller = await this.gate.identify(input.gate);
    // An early decision, so a request without a live session skips the encryption (story 1.8, D-2).
    const early = this.earlyAdmitted(caller, now, accepts);
    const before = early ? this.accountRow(early.actor.accountId) : null;
    const secret = crypto.getRandomValues(new Uint8Array(TOTP_SECRET_BYTES));
    const setupId = randomHex(SETUP_ID_BYTES);
    // Encrypting is attempted only for a success from a live session; its refusal waits until the
    // ticket is consumed and checked, so a wrong password still reads as one.
    const encrypted: { value: PendingEncryption } | { refusal: OperationRefusal } | null =
      before && input.outcome === "success"
        ? await keyAttempt(() => this.keyGuard.encrypt(input.deploymentKey, secret, `two-step-setup:${before.id}`))
        : null;
    const ticketHash = await hashTicket(input.ticket);

    // One reading of the clock, after the cryptography, for the ticket's consumption and the deciding step (D-15).
    const decideAt = Math.max(now, decidingClock());
    const row = this.consumeTicket(ACCOUNT_CHECK_TICKETS_TABLE, ticketHash, decideAt, "purpose");
    return this.storage.transactionSync(() => {
      // The gate's decision that binds, then the ticket's integrity checks.
      const account = this.checkedAccount(row, "turn_on", input.outcome, this.gate.decide(caller, decideAt, accepts));
      if (!encrypted || !before || before.id !== account.id) throw new OperationRefusal("two_step_password_wrong");
      if (this.twoStepRow(account.id) !== null) throw new OperationRefusal("two_step_already_on");
      if ("refusal" in encrypted) throw encrypted.refusal;
      const installationName = this.installationName();
      encrypted.value.commit();
      this.sql.exec(`DELETE FROM ${TWO_STEP_SETUPS_TABLE} WHERE account_id = ?`, account.id);
      this.sql.exec(
        `INSERT INTO ${TWO_STEP_SETUPS_TABLE} (account_id, setup_id, secret_ciphertext, expires_at) VALUES (?, ?, ?, ?)`,
        account.id,
        setupId,
        encrypted.value.value,
        decideAt + TWO_STEP_SETUP_TTL_MS,
      );
      this.clearCounts(row!);
      const text = base32Encode(secret);
      return {
        setupId,
        secret: text,
        otpauthUri: otpauthUri({ secret: text, installationName, email: account.email }),
        installationName,
        email: account.email,
      };
    });
  }

  /**
   * Confirms a live set-up with its identifier and a current code (not counted, D-5): turns
   * two-step verification on with the secret re-encrypted for the account and the matched step as
   * the last accepted one, and stores 10 new recovery codes' hashes (D-9). Answers the codes once.
   * Refuses `two_step_already_on`, `two_step_setup_expired` (expired, replaced or changed since it
   * was read), `two_step_code_wrong` (the set-up kept) or a key refusal. `decidingClock` is read
   * once, after the cryptography, for the deciding step; the code is matched at `now` (see `accountCheck`).
   * Completing set-up the account owed also ends its other sessions and gives this one a new token
   * (story 1.16, D-19); the answer then carries it for the cookie. Every confirm, owed or not, sets the
   * account's marker floor to the deciding time, so its earlier browser markers stop counting, takes
   * them away from its sign-ins under way, and answers a fresh marker for this browser's cookie
   * (D-21); a refused one does none of these.
   */
  async confirmTwoStep(
    input: z.output<typeof confirmTwoStepInput>,
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<TwoStepConfirmed> {
    const caller = await this.gate.identify(input.gate);
    // An early decision fails before the cryptography; the one in the deciding step binds (story 1.8, D-2).
    const early = this.gate.decide(caller, now, accepts);
    const before = this.accountRow(early.actor.accountId);
    if (!before) throw new OperationRefusal("internal_error");
    if (this.twoStepRow(before.id) !== null) throw new OperationRefusal("two_step_already_on");
    const setup = this.liveSetup(before.id, now);
    if (!setup || setup.setup_id !== input.setupId) throw new OperationRefusal("two_step_setup_expired");

    const secret = await this.keyGuard.decrypt(input.deploymentKey, setup.secret_ciphertext, `two-step-setup:${before.id}`);
    if (!secret) throw new OperationRefusal("two_step_setup_expired");
    const matched = await matchingStep(secret, input.code, now);
    if (matched === null) throw new OperationRefusal("two_step_code_wrong");
    const encrypted = await this.keyGuard.encrypt(input.deploymentKey, secret, `two-step:${before.id}`);
    const { codes, hashes } = await newRecoveryCodeSet();
    // Made whether or not it is used: only the deciding step knows whether the account owes set-up (D-19).
    const fresh = await this.signIn.prepareSession();
    const freshMarkerId = newMarkerId();

    // From here to the end of the write there is no await: every row decided on is read again, with
    // one reading of the clock taken after the cryptography (D-15). The code was matched at `now`.
    const decideAt = Math.max(now, decidingClock());
    const decided = this.storage.transactionSync(() => {
      this.prune(decideAt);
      // The gate's decision that binds: a session ended during the cryptography is refused here.
      const admitted = this.gate.decide(caller, decideAt, accepts);
      const { actor } = admitted;
      const account = this.accountRow(actor.accountId);
      // An integrity check: the account is the one whose set-up was decrypted.
      if (!account || account.id !== before.id) throw new OperationRefusal("not_signed_in");
      if (this.twoStepRow(account.id) !== null) throw new OperationRefusal("two_step_already_on");
      const current = this.liveSetup(account.id, decideAt);
      if (!current || current.setup_id !== input.setupId || current.secret_ciphertext !== setup.secret_ciphertext) {
        throw new OperationRefusal("two_step_setup_expired");
      }
      // Story 1.16 (D-19): whether the account owed set-up, read in this step before the `two_step` row is written.
      const owed = this.owesSetUp(account.id);
      encrypted.commit();
      this.sql.exec(`DELETE FROM ${TWO_STEP_SETUPS_TABLE} WHERE account_id = ?`, account.id);
      this.sql.exec(
        `INSERT INTO ${TWO_STEP_TABLE} (account_id, secret_ciphertext, last_step, turned_on_at) VALUES (?, ?, ?, ?)`,
        account.id,
        encrypted.value,
        matched,
        decideAt,
      );
      this.storeRecoveryCodes(account.id, hashes, decideAt);
      // Story 1.11 (D-14): turning two-step verification on clears the set-up offer.
      this.sql.exec(`UPDATE ${USERS_TABLE} SET two_step_offer = 0 WHERE id = ? AND two_step_offer != 0`, account.id);
      // Story 1.14 (spec 3; D-2, D-6): logged in this step at its deciding time, the admitted account acting.
      this.recordOwn("two_step_on", actor, account.email, decideAt);
      // Story 1.16 (D-21): owed or not, the markers earned with a password alone stop counting, also in
      // the sign-ins under way, whose second step reads the marker their row holds, not the floor.
      this.signIn.dropMarkersUnderWay(account.id);
      const floor = this.signIn.setMarkerFloor(account.id, decideAt);
      // A confirm by an account that did not owe set-up keeps its token and its other sessions (D-19).
      if (!owed) return { accountId: account.id, floor, sessionToken: null };
      // Story 1.16 (D-19): completing owed set-up ends every other session of the account and gives this
      // one a new token: each was opened with a password alone, and so was any copy of this one's cookie.
      const ended = this.signIn.endOthersAndRotate(account.id, this.gate.sessionOf(admitted).tokenHash, fresh.tokenHash, decideAt);
      // Logged only when a live session ended: the person did not ask to sign out elsewhere (D-19, 2026-12-16).
      if (ended > 0) {
        this.activityLog.append(
          { kind: "signed_out_elsewhere", actor: ownActor(actor, account.email), detail: { sessionsEnded: true } },
          decideAt,
        );
      }
      return { accountId: account.id, floor, sessionToken: fresh.sessionToken };
    });

    return {
      recoveryCodes: codes.map(formatRecoveryCode),
      identifier: caller.identifier,
      sessionToken: decided.sessionToken,
      // Signed at the floor as stored, as a password change's is, so it counts even when an earlier
      // change left a higher floor (D-21).
      marker: await this.signIn.sessionMarker(fresh, decided.accountId, freshMarkerId, decided.floor),
    };
  }

  /**
   * Turns two-step verification off after a correct password (ticket purpose `turn_off`): deletes
   * the secret, any set-up, every recovery code and pending second step of the account, and clears
   * the counts. Ends no session (D-10). Story 1.11 (D-18): refused `two_step_required` while an administrator requires
   * it, before the ticket is consumed and again in the deciding step before the ticket is checked,
   * so nothing is written and no count changes. Needs no key, so it works under a key mismatch
   * (D-15). `decidingClock` is read once, after the last await, for the ticket's consumption and the
   * deciding step (see `accountCheck`).
   */
  async turnOffTwoStep(
    input: z.output<typeof turnOffTwoStepInput>,
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<TwoStepTurnedOff> {
    const caller = await this.gate.identify(input.gate);
    const ticketHash = await hashTicket(input.ticket);
    // One reading of the clock, after the last await, for the ticket's consumption and the deciding step (D-15).
    const decideAt = Math.max(now, decidingClock());
    // As in start and fresh codes, a wiring fault is raised before the ticket is consumed (review of spec 6).
    const early = this.earlyAdmitted(caller, decideAt, accepts);
    // Story 1.11 (D-18): a required account's turn-off is refused before its ticket is consumed.
    if (early && this.isRequired(early.actor.accountId)) throw new OperationRefusal("two_step_required");
    const row = this.consumeTicket(ACCOUNT_CHECK_TICKETS_TABLE, ticketHash, decideAt, "purpose");
    return this.storage.transactionSync(() => {
      // The gate's decision that binds, the requirement as read now, then the ticket's integrity checks.
      const admitted = this.gate.decide(caller, decideAt, accepts);
      if (this.isRequired(admitted.actor.accountId)) throw new OperationRefusal("two_step_required");
      const account = this.checkedAccount(row, "turn_off", input.outcome, admitted);
      if (this.twoStepRow(account.id) === null) throw new OperationRefusal("two_step_off");
      this.sql.exec(`DELETE FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, account.id);
      this.sql.exec(`DELETE FROM ${TWO_STEP_SETUPS_TABLE} WHERE account_id = ?`, account.id);
      this.sql.exec(`DELETE FROM ${RECOVERY_CODES_TABLE} WHERE account_id = ?`, account.id);
      // SCRUM-297: a second step under way can no longer be completed, so it goes now.
      this.signIn.deletePendingSignIns(account.id, decideAt);
      this.clearCounts(row!);
      // Story 1.14 (spec 3; D-2, D-6): logged in this step at its deciding time, the admitted account acting.
      this.recordOwn("two_step_off", admitted.actor, account.email, decideAt);
      return { enabled: false };
    });
  }

  /**
   * Makes fresh recovery codes after a correct password (ticket purpose `fresh_codes`) and a code
   * of a step later than the last accepted one (D-6): raises the last accepted step, replaces the
   * codes and clears the counts. A wrong or reused code is `two_step_code_wrong` with the counts
   * left raised; so is a `two_step` row changed since it was decrypted (finding 18). `decidingClock`
   * is read once, after the cryptography, for the ticket's consumption and the deciding step; the
   * code is matched at `now` (see `accountCheck`).
   */
  async renewRecoveryCodes(
    input: z.output<typeof renewRecoveryCodesInput>,
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<FreshRecoveryCodesMade> {
    const caller = await this.gate.identify(input.gate);
    // An early decision, so a request without a live session skips the decryption (story 1.8, D-2).
    const early = this.earlyAdmitted(caller, now, accepts);
    const before = early ? this.accountRow(early.actor.accountId) : null;
    const stored = before ? this.twoStepRow(before.id) : null;
    let matched: number | null = null;
    let keyRefused: OperationRefusal | null = null;
    if (before && stored && input.outcome === "success") {
      const decrypted = await keyAttempt(() => this.keyGuard.decrypt(input.deploymentKey, stored.secret_ciphertext, `two-step:${before.id}`));
      if ("refusal" in decrypted) keyRefused = decrypted.refusal;
      else if (decrypted.value) matched = await matchingStep(decrypted.value, input.code, now);
    }
    const { codes, hashes } = await newRecoveryCodeSet();
    const ticketHash = await hashTicket(input.ticket);

    // One reading of the clock, after the cryptography, for the ticket's consumption and the
    // deciding step (D-15). The code was matched at `now`.
    const decideAt = Math.max(now, decidingClock());
    const row = this.consumeTicket(ACCOUNT_CHECK_TICKETS_TABLE, ticketHash, decideAt, "purpose");
    return this.storage.transactionSync(() => {
      // The gate's decision that binds, then the ticket's integrity checks.
      const admitted = this.gate.decide(caller, decideAt, accepts);
      const account = this.checkedAccount(row, "fresh_codes", input.outcome, admitted);
      if (!before || before.id !== account.id) throw new OperationRefusal("two_step_password_wrong");
      const current = this.twoStepRow(account.id);
      if (!current) throw new OperationRefusal("two_step_off");
      if (keyRefused) throw keyRefused;
      // The step is compared with the last accepted one as read now, and the row must be the one decrypted.
      if (!stored || current.secret_ciphertext !== stored.secret_ciphertext || matched === null || matched <= current.last_step) {
        throw new OperationRefusal("two_step_code_wrong");
      }
      this.sql.exec(`UPDATE ${TWO_STEP_TABLE} SET last_step = ? WHERE account_id = ?`, matched, account.id);
      this.storeRecoveryCodes(account.id, hashes, decideAt);
      this.clearCounts(row!);
      // Story 1.14 (spec 3; D-2, D-6): logged in this step at its deciding time, the admitted account acting.
      this.recordOwn("recovery_codes_renewed", admitted.actor, account.email, decideAt);
      // The checked account's email (story 1.6, D-9).
      return { recoveryCodes: codes.map(formatRecoveryCode), email: account.email };
    });
  }
}
