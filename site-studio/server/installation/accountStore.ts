import { z } from "zod";
import { personNameField } from "../../shared/setup";
import { newMarkerId } from "../auth/marker";
import { hashTicket } from "../auth/ticket";
import { OperationRefusal } from "../objects/ObjectBase";
import { gateField, type Gate } from "./gate";
import { passwordHashInput, USERS_TABLE } from "./setupStore";
import type { ResetLinkStore } from "./resetLinkStore";
import { hashIdentity, type SignInStore } from "./signInStore";
import { ticketField, type TwoStepStore } from "./twoStepStore";
// The activity log (story 1.14, spec 1): this store records its entries through it (specs 2 to 3b).
import type { ActivityLog } from "./activityLog";

// The person's own account in the installation object (story 1.6, spec 3: D-5, D-6, D-7 and D-8
// store side). Its own module beside the stores it builds on: the password change's counted check is
// the two-step store's `accountCheck` (purpose `change_password`, its ticket in
// `account_password_tickets`), reused, not copied; the sessions, counts, rotation and marker floor
// are the sign-in store's. This module owns no table.
//
// From story 1.8 (spec 5; D-2, D-9) each operation is decided by the access gate for the routes it
// accepts (`ACCOUNT_ROUTES` in Installation.ts), in the same synchronous step as its read or write,
// with one reading of the deciding clock after its last await: the gate refuses without a live
// session (`access_changed` for a session ended by deactivation, `not_signed_in` otherwise; story
// 1.9, D-2) and `account_changed` when the route's page binding names another account. No session
// or binding check of its own is left here.
//
// - `accountProfile` reads the admitted account: its identifier, name and email. It writes nothing.
// - `changeName` stores a name of 1 to 80 characters after trimming for the admitted account. Last
//   write wins (standing rule 1 read as covering shared project records, SPEC.md), and it takes no
//   version; a change of name raises the account's version by one (story 1.9, D-3, Kevin's ruling),
//   so an administrator's page that read the account before the rename is refused `user_changed`.
//   A save of the name the account already has writes nothing and keeps the version (whole-story
//   review of story 1.9, finding 1); it answers the name as any rename does.
// - `changePassword` completes the counted check. The Worker checked the current password through
//   the hash queue and passes only the outcome, the email it checked the new password's rules
//   against and the new hash it made: the object never receives a password. In one synchronous step
//   after its cryptography, with one reading of the deciding clock (D-15): the ticket consumed
//   whatever follows; then the gate's decision and the ticket's integrity checks in D-5's order; on
//   success the new hash, the counts cleared, the account's other sessions, pending sign-ins and
//   tickets ended and the current session rotated (spec 2b's `endOthersAndRotate`, with its
//   60-second tombstone), and the marker floor set to the deciding time, never lowered. The reply's
//   marker is signed with the floor as stored (the deciding time, or a higher floor an earlier change
//   left when the two decided out of order), so it is never below its floor (pull request 14, review
//   round 1).
//   Story 1.11, spec 2: the ticket's `hash_identity` is compared with the stored hash's in the step,
//   a difference refused `account_password_wrong` with the counts left as they are (D-23; deferred
//   row R3), so a later writer of hashes that leaves tickets alive cannot have them complete; and a
//   successful change cancels the account's live reset links in the same step (D-22).
// - Story 1.14 (spec 3; D-2, D-6): a real name change appends `name_changed` and a password change
//   `password_changed` to the activity log in their step, at its deciding time, the admitted account
//   acting with no subject; a refusal or the same name writes no entry.
//
// No refusal carries a value; nothing here logs.

/** The account's profile read (D-8): the gate input only. */
export const accountProfileInput = z.object({ gate: gateField }).strict();
/** A name change (D-8): the gate input (which carries the page's account) and the new name. */
export const changeNameInput = z.object({ gate: gateField, name: personNameField }).strict();
/**
 * A password change's completion (D-5): the gate input (which carries the page's account), the
 * check's ticket, the Worker's outcome for the current password, the email the Worker read and
 * checked the new password's rules against, and the new hash it made with the current parameters
 * (`passwordHashInput`, as set-up's). No password.
 */
export const changePasswordInput = z
  .object({
    gate: gateField,
    ticket: ticketField,
    outcome: z.enum(["success", "failure"]),
    email: z.string().min(1).max(320),
    newPasswordHash: passwordHashInput,
  })
  .strict();

export type ChangeNameInput = z.output<typeof changeNameInput>;
export type ChangePasswordInput = z.output<typeof changePasswordInput>;

/** The presented session's account, as My account shows it (D-8). */
export interface AccountProfile {
  accountId: string;
  name: string;
  email: string;
}

export interface NameChanged {
  /** The name as stored: trimmed. */
  name: string;
}

/** What a password change answers the Worker, which sets the two cookies from it (D-5, D-6). */
export interface PasswordChanged {
  /** The account's other sessions that were live at the deciding time; dead rows are deleted but not counted. */
  sessionsEnded: number;
  identifier: string;
  /** The current session's new token: goes only into the `Set-Cookie` line; never logged. */
  sessionToken: string;
  /** A fresh marker signed with the account's marker floor as stored after the change (the deciding time, or a higher floor already there). */
  marker: string;
}

export class AccountStore {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly signIn: SignInStore,
    private readonly twoStep: TwoStepStore,
    private readonly gate: Gate,
    private readonly resetLinks: ResetLinkStore,
    private readonly activityLog: ActivityLog,
  ) {}

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  private accountRow(accountId: string): { name: string; email: string; password_salt: string; password_hash: string } | null {
    return (
      this.sql
        .exec<{ name: string; email: string; password_salt: string; password_hash: string }>(
          `SELECT name, email, password_salt, password_hash FROM ${USERS_TABLE} WHERE id = ?`,
          accountId,
        )
        .toArray()[0] ?? null
    );
  }

  /**
   * The admitted account: its identifier, name and email. Writes nothing. The gate decides for
   * `accepts`. `decidingClock` is read once, after the cookie's hash is made (D-15); it defaults to
   * `now`.
   */
  async accountProfile(
    input: z.output<typeof accountProfileInput>,
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<AccountProfile> {
    const caller = await this.gate.identify(input.gate);
    // From here to the return there is no await: the decision and the read are one step.
    const decideAt = Math.max(now, decidingClock());
    const { actor } = this.gate.decide(caller, decideAt, accepts);
    // The gate read the account in the same step, so its row is there.
    const row = this.accountRow(actor.accountId);
    if (!row) throw new OperationRefusal("internal_error");
    return { accountId: actor.accountId, name: row.name, email: row.email };
  }

  /**
   * Changes the admitted account's name, in one synchronous step with the gate's decision for
   * `accepts` (the route's page binding included). Answers the name as stored. `decidingClock` as
   * for `accountProfile`.
   */
  async changeName(input: ChangeNameInput, accepts: readonly string[], now: number, decidingClock: () => number = () => now): Promise<NameChanged> {
    const caller = await this.gate.identify(input.gate);
    // From here to the return there is no await: the decision and the write are one step.
    const decideAt = Math.max(now, decidingClock());
    return this.storage.transactionSync(() => {
      const { actor } = this.gate.decide(caller, decideAt, accepts);
      const before = this.accountRow(actor.accountId);
      if (!before) throw new OperationRefusal("internal_error");
      // The name the account already has is no change: nothing is written and the version is kept.
      const changed = this.sql
        .exec(`UPDATE ${USERS_TABLE} SET name = ?, version = version + 1 WHERE id = ? AND name IS NOT ? RETURNING id`, input.name, actor.accountId, input.name)
        .toArray();
      // Story 1.14 (spec 3; D-2, D-6): a real change is logged in this step, at its deciding time, the
      // account acting under the name it had, with no subject (its own page) and no
      // `viaAdministration`. The same name writes nothing.
      if (changed.length > 0) {
        this.activityLog.append(
          {
            kind: "name_changed",
            actor: { kind: "account", id: actor.accountId, name: before.name, email: before.email, via: actor.via },
            detail: { from: before.name, to: input.name },
          },
          decideAt,
        );
      }
      return { name: input.name };
    });
  }

  /**
   * Completes a password change's counted check (D-5). The new session token is made first; then,
   * with one reading of the deciding clock and no await, the ticket is consumed in its own committed
   * step whatever the outcome, and one step decides, in this order (orchestrator ruling of
   * 2026-11-26, the session first, as `checkedAccount` does for the two-step completions):
   * 1. the gate's decision for `accepts` (story 1.8, D-2, D-9): no live presented session (a
   *    rotated-away hash is none) is `not_signed_in`, so a double submit after a first change reaches
   *    the page's "renewed meanwhile" line; a page showing another account is `account_changed`;
   * 2. a missing, used or expired ticket, one for another account than the session's, or a failure
   *    outcome: `account_password_wrong`, the counts left raised;
   * 3. a live session that is not the ticket's: `not_signed_in` (an integrity check of the ticket);
   * 4. the account's email not the one the Worker checked: `not_signed_in` (finding 6);
   * 5. the ticket's `hash_identity` not the stored hash's: `account_password_wrong`, the counts left
   *    raised (story 1.11, D-23).
   * Story 1.8 moves the page binding into the gate's decision (D-2, D-9), so `account_changed` now
   * comes before the ticket's checks rather than after them (story 1.6's order had it fourth): a page
   * showing another account with a bad ticket answers `account_changed`. The ticket is consumed
   * either way. The gate's decision binds only here, after the cryptography, so a session ended while the new
   * token is made is refused, changing nothing but the ticket. No earlier decision is made: a ticket
   * is consumed whatever follows, as before story 1.8.
   * On success: the new hash in story 1.2's columns, the check's counts cleared, every other session
   * of the account and its details deleted, its pending sign-ins, sign-in tickets and unused
   * account-check and password tickets deleted, the current session rotated to the new token with its
   * times kept and the old hash kept 60 seconds as a tombstone (spec 2b's `endOthersAndRotate`), and
   * the marker floor set to the deciding time (D-6), and the account's live reset links cancelled
   * (story 1.11, D-22). A second change in flight meets a rotated-away session first; a hash changed
   * since the check otherwise is refused by step 5.
   *
   * `decidingClock` is read once, after the cryptography, for the ticket's consumption and the
   * deciding step (never earlier than `now`; D-15). It defaults to `now`; the installation object
   * passes the real clock.
   */
  async changePassword(
    input: ChangePasswordInput,
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<PasswordChanged> {
    const caller = await this.gate.identify(input.gate);
    const session = await this.signIn.prepareSession();
    const freshMarkerId = newMarkerId();
    const ticketHash = await hashTicket(input.ticket);

    // One reading of the clock, after the cryptography, for the ticket's consumption and the deciding step.
    const decideAt = Math.max(now, decidingClock());
    const ticket = this.twoStep.consumePasswordTicket(ticketHash, decideAt);
    const decided = this.storage.transactionSync(() => {
      // The gate decides first: the session and the page binding (`account_changed`), at this
      // step's deciding time. The ticket's own checks follow.
      const admitted = this.gate.decide(caller, decideAt, accepts);
      const { actor } = admitted;
      const accountId = actor.accountId;
      const tokenHash = this.gate.sessionOf(admitted).tokenHash;
      // A ticket of another account than the session's is a ticket fault (review round 1).
      if (!ticket || input.outcome !== "success" || ticket.account_id !== accountId) throw new OperationRefusal("account_password_wrong");
      // Integrity checks, not access: the ticket is bound to its session, and the email the Worker
      // checked the new password against must still be the account's.
      if (ticket.session_hash !== tokenHash) throw new OperationRefusal("not_signed_in");
      const account = this.accountRow(accountId);
      if (account?.email !== input.email) throw new OperationRefusal("not_signed_in");
      // Story 1.11 (D-23): the password checked must still be the stored one; a hash written since
      // the check (a reset, or a later writer of hashes) makes the ticket's outcome stale.
      if (ticket.hash_identity !== hashIdentity(account)) throw new OperationRefusal("account_password_wrong");

      const hash = input.newPasswordHash;
      this.sql.exec(
        `UPDATE ${USERS_TABLE} SET password_algorithm = ?, password_n = ?, password_r = ?, password_p = ?, password_key_length = ?,
           password_salt = ?, password_hash = ? WHERE id = ?`,
        hash.algorithm,
        hash.n,
        hash.r,
        hash.p,
        hash.keyLength,
        hash.salt,
        hash.hash,
        accountId,
      );
      this.signIn.clearCounts({ emailKey: ticket.email_key, markerId: ticket.marker_id, addressFailureId: ticket.address_failure_id });
      const sessionsEnded = this.signIn.endOthersAndRotate(accountId, tokenHash, session.tokenHash, decideAt);
      const floor = this.signIn.setMarkerFloor(accountId, decideAt);
      // Story 1.11 (D-22): the person's own new password cancels the account's live reset links.
      const linksCancelled = this.resetLinks.cancelForAccount(accountId, decideAt);
      // Story 1.14 (spec 3; D-2, D-6): the change, in this step at its deciding time, the account
      // acting with no subject; its detail says only what this step did. A refusal above wrote nothing.
      this.activityLog.append(
        {
          kind: "password_changed",
          actor: { kind: "account", id: accountId, name: actor.name, email: account.email, via: actor.via },
          detail: { sessionsEnded: sessionsEnded > 0, resetLinkCancelled: linksCancelled > 0 },
        },
        decideAt,
      );
      return { sessionsEnded, accountId, markerId: ticket.marker_id ?? freshMarkerId, floor };
    });

    return {
      sessionsEnded: decided.sessionsEnded,
      identifier: caller.identifier,
      sessionToken: session.sessionToken,
      // Signed at the floor as stored, so a change deciding before an earlier change's floor still
      // answers a marker that counts (pull request 14, review round 1).
      marker: await this.signIn.sessionMarker(session, decided.accountId, decided.markerId, decided.floor),
    };
  }
}
