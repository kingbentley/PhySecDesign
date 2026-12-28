import { z } from "zod";
import {
  ADMIN_RECOVERY_CLOCK_TOLERANCE_MS,
  ADMIN_RECOVERY_TTL_MS,
  adminRecoveryCodeHashField as fingerprintField,
  adminRecoveryExpiresAtField as expiresAtField,
} from "../../shared/adminRecovery";
import type { FailureReason } from "../../shared/activity";
import { emailField } from "../../shared/setup";
import { hashTicket, newTicket } from "../auth/ticket";
import { UNKNOWN_ADDRESS } from "../api/clientAddress";
import { OperationRefusal } from "../objects/ObjectBase";
import type { ResetLinkStore } from "./resetLinkStore";
import {
  addressField,
  clearCounts,
  clearTickets,
  consumeTicket,
  countAttempt,
  passwordHashInput,
  SETTINGS_TABLE,
  type SetupStore,
  ticketField,
  USERS_TABLE,
} from "./setupStore";
import type { SignInStore } from "./signInStore";
import type { TwoStepStore } from "./twoStepStore";
import { twoStepRequiredSql } from "./twoStepRule";
// The activity log (story 1.14, spec 1): this store records its entries through it (specs 2 to 3b).
import { writeWaitEntry, type ActivityLog } from "./activityLog";
import type { TokenStore } from "./tokenStore";

// The administrator recovery code in the installation object (story 1.13, spec 2; D-3, D-4, D-5, D-6,
// D-7, D-16, D-19). The object never receives or stores a code: the Worker compares the entered code
// with the ADMIN_RECOVERY secret's hash in constant time and passes that hash (the fingerprint), the
// secret's email and expiry, and whether the entered code matched, in each operation's input (CA-51).
// Only SHA-256 hashes are stored (standing rule 14). No refusal carries a value; nothing here logs.
//
// Tables, created if absent under data format 1 (standing rule 8): new tables only, so no
// installation is re-created.
// - `admin_recovery_current`: the one current fingerprint with the email and expiry it was first seen
//   with (D-3, D-4). The email is kept so that a later presentation of the same fingerprint with
//   another email or expiry is refused as replaced (D-3, review A12). Only the attempt writes it.
// - `admin_recovery_replaced`: every fingerprint that was current, or was presented while an older
//   one was live, and has been replaced (D-4).
// - `admin_recovery_used`: every used fingerprint, with the account it recovered and when (D-6).
//
// The attempt (`attempt`), in this order, none of the refusals counted:
// 1. No account yet (set-up open) -> `admin_recovery_account_unusable`, so recovery never touches
//    set-up's live counts or tickets (D-5).
// 2. Clock (D-3): `expiresAt` more than 70 minutes after `now`, or a never-seen fingerprint already
//    expired -> `admin_recovery_clock`.
// 3. D-4's rule: a replaced fingerprint -> `admin_recovery_replaced`; a never-seen fingerprint
//    replaces the current one (recording it replaced and clearing every count and ticket) when there
//    is none, when it expires later, or when the current one is expired; a never-seen one expiring no
//    later while the current one is unexpired, used or not, is recorded replaced and refused
//    `admin_recovery_replaced`, so an older code an old Worker copy still holds never becomes current
//    after a use (whole-story review #1, Kevin's ruling of 2026-12-09); the current fingerprint with
//    another email or expiry -> `admin_recovery_replaced`; the current one used or expired ->
//    `admin_recovery_not_issued`. The object cannot tell issue order from a clock difference: a rerun
//    from a computer whose clock is behind the first run's makes a code expiring no later, which is
//    refused for good while the earlier code stays usable (limit 2, review #3).
// 4. A matched code whose new password the Worker refused (`passwordRefused`, the use only) ->
//    `invalid_input` naming `password`, after every refusal above and before any write or count:
//    a live code with a weak password costs no attempt and stays usable (D-5), while a used,
//    expired or replaced code answers the same refusal whatever the password, so a spent code's
//    holder cannot learn whether a password equals the email (D-8; PR 25 review round 2). The flag
//    is ignored for an unmatched code. So a never-seen live code refused for its password does not
//    become current (the current code stays, nothing is recorded replaced), and with set-up open
//    step 1 answers before it.
// 5. Set-up's counting (setupStore.ts `countAttempt`, the same tables and rules): the address wait
//    and the installation cap refuse `admin_recovery_wait` with the seconds only when the code did
//    not match (D-19); a matched attempt is counted and gets its ticket even during a wait. The
//    ticket, kept with the fingerprint, is still checked by the use.
//
// The info (`info`) writes nothing: used -> `admin_recovery_used`; expired -> `admin_recovery_expired`;
// no active administrator with the email -> `admin_recovery_account_unusable` (D-7).
//
// The use (`use`) makes the email's failure key in its one await, then in one `transactionSync`,
// reading the clock again (review E2): the fingerprint still current (`admin_recovery_replaced`), not
// used (`admin_recovery_used`), not expired (`admin_recovery_expired`), its ticket consumed under it
// (`admin_recovery_code_wrong`), the account an active administrator with the email
// (`admin_recovery_account_unusable`); then D-6's writes: the new password hash, the reset notice
// cleared, two-step reset as an administrator's reset does it, every session, pending step and
// ticket ended, the email's count cleared, the marker floor set, the account's live reset links
// cancelled, the offer set unless two-step is required, the used row, and every count and ticket
// cleared; and, from story 1.19 (build 4; D-3), every access token of the account ended, after the use's own
// entry, the code's holder acting. A refusal there rolls back everything. It creates no session. Other administrators, the
// role, memberships, version, the requirement and the sign-in address counts are untouched.
//
// The activity log (story 1.14, spec 2b; D-4, D-12), through `activityLog.ts`, never with a code or
// fingerprint:
// - `admin_recovery_issued` in the new-code step of the attempt (actor the host; subject the active
//   administrator the secret's email names, or that email alone; the expiry). A fingerprint recorded
//   replaced, or refused before it becomes current, writes none.
// - After the code is live, an unmatched counted attempt is a failure `wrong_code` (event
//   `admin_recovery`, naming no account), written in the counting step; an attempt refused
//   `admin_recovery_wait` is a failure `wait`, written in a step of its own after the refused
//   counting step rolls back, before the refusal is thrown. The refusals before counting (set-up open,
//   clock, replaced, not issued, the password's) write nothing.
// - `admin_recovery_used` in the use's step (actor the code's holder, the account, the network
//   address; two-step verification's reset only when it was on).
//
// Restore (standing rule 9, D-16): the current, replaced and used fingerprints are installation
// records; a revision restore leaves them unchanged. No revision restore exists yet.

export const ADMIN_RECOVERY_CURRENT_TABLE = "admin_recovery_current";
export const ADMIN_RECOVERY_REPLACED_TABLE = "admin_recovery_replaced";
export const ADMIN_RECOVERY_USED_TABLE = "admin_recovery_used";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${ADMIN_RECOVERY_CURRENT_TABLE} (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     fingerprint TEXT NOT NULL,
     email TEXT NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ${ADMIN_RECOVERY_REPLACED_TABLE} (
     fingerprint TEXT PRIMARY KEY,
     replaced_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ${ADMIN_RECOVERY_USED_TABLE} (
     fingerprint TEXT PRIMARY KEY,
     account_id TEXT NOT NULL,
     used_at INTEGER NOT NULL
   )`,
];

/**
 * The attempt's input: the secret's hash, email and expiry, the address key, whether the entered
 * code matched, and, for the use's matched code only, whether the Worker refused the new password
 * (absent means not refused: the Worker sends it only when true, so the read and a good password
 * send what an object on the previous code accepts during a rollout). Never a code or a password.
 */
export const adminRecoveryAttemptInput = z
  .object({
    address: addressField,
    fingerprint: fingerprintField,
    email: emailField,
    expiresAt: expiresAtField,
    matched: z.boolean(),
    passwordRefused: z.boolean().optional(),
  })
  .strict();

/** The info's input, after the Worker matched the code: the secret's hash, email and expiry. */
export const adminRecoveryInfoInput = z.object({ fingerprint: fingerprintField, email: emailField, expiresAt: expiresAtField }).strict();

/**
 * The use's input: the secret's hash, email and expiry, the attempt's ticket, the new password's hash
 * made by the Worker and, from story 1.14 (spec 2b, D-5), the request's network address key for the
 * use's activity entry (`unknown` when omitted). No code, no password.
 */
export const adminRecoveryUseInput = z
  .object({
    fingerprint: fingerprintField,
    ticket: ticketField,
    email: emailField,
    expiresAt: expiresAtField,
    passwordHash: passwordHashInput,
    address: addressField.optional(),
  })
  .strict();

export type AdminRecoveryAttemptInput = z.output<typeof adminRecoveryAttemptInput>;
export type AdminRecoveryInfoInput = z.output<typeof adminRecoveryInfoInput>;
export type AdminRecoveryUseInput = z.output<typeof adminRecoveryUseInput>;

/** What a counted attempt answers: a one-time ticket the use consumes. It stays inside the Worker's handling of the request. */
export interface AdminRecoveryAttemptCounted {
  ticket: string;
}

/** What the info answers the recovery page (D-9): never the hash or the account's id. `expiresAt` is UTC, ISO 8601. */
export interface AdminRecoveryInfo {
  name: string;
  email: string;
  installationName: string;
  expiresAt: string;
}

interface CurrentCode {
  fingerprint: string;
  email: string;
  expiresAt: number;
}

export class AdminRecoveryStore {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly setup: SetupStore,
    private readonly signIn: SignInStore,
    private readonly twoStep: TwoStepStore,
    private readonly resetLinks: ResetLinkStore,
    private readonly activityLog: ActivityLog,
    private readonly tokens: TokenStore,
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  private current(): CurrentCode | null {
    const row = this.sql
      .exec<{ fingerprint: string; email: string; expires_at: number }>(`SELECT fingerprint, email, expires_at FROM ${ADMIN_RECOVERY_CURRENT_TABLE} WHERE id = 1`)
      .toArray()[0];
    return row ? { fingerprint: row.fingerprint, email: row.email, expiresAt: row.expires_at } : null;
  }

  private isReplaced(fingerprint: string): boolean {
    return this.sql.exec(`SELECT 1 FROM ${ADMIN_RECOVERY_REPLACED_TABLE} WHERE fingerprint = ?`, fingerprint).toArray().length > 0;
  }

  private isUsed(fingerprint: string): boolean {
    return this.sql.exec(`SELECT 1 FROM ${ADMIN_RECOVERY_USED_TABLE} WHERE fingerprint = ?`, fingerprint).toArray().length > 0;
  }

  private recordReplaced(fingerprint: string, now: number): void {
    this.sql.exec(
      `INSERT INTO ${ADMIN_RECOVERY_REPLACED_TABLE} (fingerprint, replaced_at) VALUES (?, ?) ON CONFLICT (fingerprint) DO NOTHING`,
      fingerprint,
      now,
    );
  }

  /** The active administrator whose stored email is `email` (D-7), or null. Read-only. */
  private administrator(email: string): { id: string; name: string; email: string } | null {
    return (
      this.sql
        .exec<{ id: string; name: string; email: string }>(`SELECT id, name, email FROM ${USERS_TABLE} WHERE email = ? AND active = 1 AND role = 'administrator'`, email)
        .toArray()[0] ?? null
    );
  }

  /**
   * One recovery attempt, decided at one reading of `decidingClock` taken once the ticket is made (never
   * earlier than `requestedAt`, its default), before the Worker answers whether the code was right; see the
   * header for the order. Answers a one-time ticket, or refuses; only the D-4 refusal of a never-seen
   * earlier fingerprint writes (that fingerprint, recorded replaced), and a refused attempt is never
   * counted. The only writer of `admin_recovery_current`.
   */
  async attempt(input: AdminRecoveryAttemptInput, requestedAt: number, decidingClock: () => number = () => requestedAt): Promise<AdminRecoveryAttemptCounted> {
    const { ticket, ticketHash } = await newTicket();
    // From here to the return there is no await: the decision and the writes use one reading of the clock.
    const now = Math.max(requestedAt, decidingClock());
    if (!this.setup.hasUsers()) throw new OperationRefusal("admin_recovery_account_unusable");

    const { fingerprint } = input;
    const current = this.current();
    const isCurrent = current !== null && current.fingerprint === fingerprint;
    const seen = isCurrent || this.isReplaced(fingerprint) || this.isUsed(fingerprint);
    if (input.expiresAt > now + ADMIN_RECOVERY_TTL_MS + ADMIN_RECOVERY_CLOCK_TOLERANCE_MS) throw new OperationRefusal("admin_recovery_clock");
    if (!seen && input.expiresAt <= now) throw new OperationRefusal("admin_recovery_clock");

    if (this.isReplaced(fingerprint)) throw new OperationRefusal("admin_recovery_replaced");
    if (!isCurrent) {
      // Only an expired current code is spent: a used one still blocks every code expiring no later (review #1).
      const spent = current !== null && current.expiresAt <= now;
      if (current !== null && !spent && input.expiresAt <= current.expiresAt) {
        // An old Worker copy presenting a code issued before the current one, used or not: it can never replace it.
        this.recordReplaced(fingerprint, now);
        throw new OperationRefusal("admin_recovery_replaced");
      }
    } else {
      if (current.email !== input.email || current.expiresAt !== input.expiresAt) throw new OperationRefusal("admin_recovery_replaced");
      if (this.isUsed(fingerprint) || current.expiresAt <= now) throw new OperationRefusal("admin_recovery_not_issued");
    }

    // The code is live: only now may the password's refusal answer, uncounted and writing nothing (D-5, D-8).
    if (input.matched && input.passwordRefused === true) throw new OperationRefusal("invalid_input", "password");

    if (!isCurrent) {
      // A new code: it becomes current, and every count and ticket starts again (D-5).
      this.storage.transactionSync(() => {
        if (current !== null) this.recordReplaced(current.fingerprint, now);
        clearCounts(this.sql);
        clearTickets(this.sql);
        this.sql.exec(
          `INSERT INTO ${ADMIN_RECOVERY_CURRENT_TABLE} (id, fingerprint, email, expires_at) VALUES (1, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET fingerprint = excluded.fingerprint, email = excluded.email, expires_at = excluded.expires_at`,
          fingerprint,
          input.email,
          input.expiresAt,
        );
        // Story 1.14 (spec 2b, D-12): the code's issue, recorded as made from the host when the
        // installation first sees it, naming the active administrator its email names, or the email
        // alone (it comes from the operator's secret, never from a request); never the fingerprint.
        const named = this.administrator(input.email);
        this.activityLog.append(
          {
            kind: "admin_recovery_issued",
            actor: { kind: "host" },
            subject: named,
            detail: named ? { expiresAt: new Date(input.expiresAt).toISOString() } : { expiresAt: new Date(input.expiresAt).toISOString(), email: input.email },
          },
          now,
        );
      });
    }

    // The counting, and an unmatched counted attempt's failure entry, in one step (story 1.14, D-4,
    // D-12). A wait refuses only an unmatched attempt and rolls that step back, so its failure is
    // written in a step of its own after the refusal is decided, then the same refusal is thrown.
    try {
      return this.storage.transactionSync(() => {
        countAttempt(this.sql, input.address, fingerprint, now, "admin_recovery_wait", ticketHash, !input.matched);
        if (!input.matched) this.recordRecoveryFailure(input.address, "wrong_code", now);
        return { ticket };
      });
    } catch (error) {
      if (error instanceof OperationRefusal && error.code === "admin_recovery_wait") {
        // If that step fails, the wait refusal is still the answer (pull request 26, review round 1).
        writeWaitEntry("admin_recovery", () => {
          this.storage.transactionSync(() => {
            this.recordRecoveryFailure(input.address, "wait", now);
          });
        });
      }
      throw error;
    }
  }

  /** Records one failed administrator recovery attempt at `at` from the network address key `address` (story 1.14, D-4, D-12). It names no account. */
  private recordRecoveryFailure(address: string, reason: FailureReason<"admin_recovery">, at: number): void {
    this.activityLog.recordFailure({ event: "admin_recovery", networkAddress: address, reason, account: null }, at);
  }

  /** What the recovery page shows after the Worker matched the code (D-7, D-9), at `now`. Writes nothing. */
  info(input: AdminRecoveryInfoInput, now: number): AdminRecoveryInfo {
    if (this.isUsed(input.fingerprint)) throw new OperationRefusal("admin_recovery_used");
    if (input.expiresAt <= now) throw new OperationRefusal("admin_recovery_expired");
    const account = this.administrator(input.email);
    if (!account) throw new OperationRefusal("admin_recovery_account_unusable");
    const settings = this.sql.exec<{ installation_name: string }>(`SELECT installation_name FROM ${SETTINGS_TABLE} WHERE id = 1`).toArray()[0];
    if (!settings) throw new Error("The installation has an account but no settings row.");
    return { name: account.name, email: account.email, installationName: settings.installation_name, expiresAt: new Date(input.expiresAt).toISOString() };
  }

  /**
   * Uses the code (D-6); see the header. `now` is the request's time; `decidingClock` is read once,
   * inside the step, after the last await (the email key and the ticket's hash), and every decision and write uses that
   * reading (never earlier than `now`). It defaults to `now`; the installation object passes the real
   * clock. Answers nothing and creates no session.
   */
  async use(input: AdminRecoveryUseInput, now: number, decidingClock: () => number = () => now): Promise<Record<string, never>> {
    const emailKey = await this.signIn.emailKey(input.email);
    const ticketHash = await hashTicket(input.ticket);
    // From here to the return there is no await: the decision and the writes are one step.
    return this.storage.transactionSync(() => {
      const decideAt = Math.max(now, decidingClock());
      const current = this.current();
      if (current === null || current.fingerprint !== input.fingerprint || current.email !== input.email || current.expiresAt !== input.expiresAt) {
        throw new OperationRefusal("admin_recovery_replaced");
      }
      if (this.isUsed(input.fingerprint)) throw new OperationRefusal("admin_recovery_used");
      if (current.expiresAt <= decideAt) throw new OperationRefusal("admin_recovery_expired");
      if (!consumeTicket(this.sql, ticketHash, input.fingerprint, decideAt)) throw new OperationRefusal("admin_recovery_code_wrong");
      const account = this.administrator(input.email);
      if (!account) throw new OperationRefusal("admin_recovery_account_unusable");

      const hash = input.passwordHash;
      // The set-up offer unless the account is required (story 1.16, D-1, D-6: the rule's fragment, by
      // its flag or the installation's setting, which a recovery leaves as it is).
      this.sql.exec(
        `UPDATE ${USERS_TABLE} SET password_algorithm = ?, password_n = ?, password_r = ?, password_p = ?, password_key_length = ?,
           password_salt = ?, password_hash = ?, reset_notice_by = NULL, reset_notice_at = NULL,
           two_step_offer = CASE WHEN ${twoStepRequiredSql(USERS_TABLE)} THEN two_step_offer ELSE 1 END
         WHERE id = ?`,
        hash.algorithm,
        hash.n,
        hash.r,
        hash.p,
        hash.keyLength,
        hash.salt,
        hash.hash,
        account.id,
      );
      // Read before the reset, for the activity entry: two-step verification was on (story 1.14, D-12).
      const twoStepWasOn = this.twoStep.secretRow(account.id) !== null;
      this.twoStep.resetForAccount(account.id, decideAt);
      this.signIn.endAllSessions(account.id, decideAt);
      this.signIn.clearEmailCount(emailKey);
      this.signIn.setMarkerFloor(account.id, decideAt);
      // Story 1.14's whole-story review, #5: whether a live reset link was cancelled, for the entry.
      const resetLinkCancelled = this.resetLinks.cancelForAccount(account.id, decideAt) > 0;
      this.sql.exec(`INSERT INTO ${ADMIN_RECOVERY_USED_TABLE} (fingerprint, account_id, used_at) VALUES (?, ?, ?)`, input.fingerprint, account.id, decideAt);
      // Story 1.14 (spec 2b; D-1, D-5, D-12): the use, in its step at its deciding time: the code's
      // holder as actor, the recovered account, the network address, and two-step verification's reset
      // only when it was on; `resetLinkCancelled` only when a live reset link was cancelled above (the
      // whole-story review's #5), so an entry without it reads as before. An append that throws rolls
      // the whole use back.
      const actor = { kind: "code_holder" } as const;
      this.activityLog.append(
        {
          kind: "admin_recovery_used",
          actor,
          subject: account,
          networkAddress: input.address ?? UNKNOWN_ADDRESS,
          detail: { twoStepReset: twoStepWasOn, ...(resetLinkCancelled ? { resetLinkCancelled: true as const } : {}) },
        },
        decideAt,
      );
      this.tokens.end({ accountId: account.id }, "recovery_code", actor, decideAt);
      clearCounts(this.sql);
      clearTickets(this.sql);
      return {};
    });
  }
}
