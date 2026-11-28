import { z } from "zod";
import { personNameField } from "../../shared/setup";
import { newMarkerId } from "../auth/marker";
import { OperationRefusal } from "../objects/ObjectBase";
import { passwordHashInput, USERS_TABLE } from "./setupStore";
import { accountIdField, cookiesField, type SignInStore } from "./signInStore";
import { ticketField, type TwoStepStore } from "./twoStepStore";

// The person's own account in the installation object (story 1.6, spec 3: D-5, D-6, D-7 and D-8
// store side). Its own module beside the stores it builds on: the password change's counted check is
// the two-step store's `accountCheck` (purpose `change_password`, its ticket in
// `account_password_tickets`), reused, not copied; the sessions, counts, rotation and marker floor
// are the sign-in store's. This module owns no table.
//
// - `accountProfile` reads the presented session's account: its identifier, name and email. It
//   writes nothing.
// - `changeName` stores a name of 1 to 80 characters after trimming for the presented session's
//   account, or refuses `account_changed` when the page shows another account. Last write wins
//   (standing rule 1 read as covering shared project records, SPEC.md).
// - `changePassword` completes the counted check. The Worker checked the current password through
//   the hash queue and passes only the outcome, the email it checked the new password's rules
//   against and the new hash it made: the object never receives a password. In one synchronous step
//   after its cryptography, with one reading of the deciding clock (D-15): the ticket consumed
//   whatever follows; then the refusals in D-5's order; on success the new hash, the counts cleared,
//   the account's other sessions, pending sign-ins and tickets ended and the current session rotated
//   (spec 2b's `endOthersAndRotate`, with its 60-second tombstone), and the marker floor set to the
//   deciding time, never lowered. The reply's marker is signed with the floor as stored (the deciding
//   time, or a higher floor an earlier change left when the two decided out of order), so it is never
//   below its floor (pull request 14, review round 1).
//
// No refusal carries a value; nothing here logs.

/** The account's profile read (D-8): the request's cookies only. */
export const accountProfileInput = z.object({ cookies: cookiesField }).strict();
/** A name change (D-8): the request's cookies, the account the page shows and the new name. */
export const changeNameInput = z.object({ cookies: cookiesField, accountId: accountIdField, name: personNameField }).strict();
/**
 * A password change's completion (D-5): the request's cookies, the account the page shows, the
 * check's ticket, the Worker's outcome for the current password, the email the Worker read and
 * checked the new password's rules against, and the new hash it made with the current parameters
 * (`passwordHashInput`, as set-up's). No password.
 */
export const changePasswordInput = z
  .object({
    cookies: cookiesField,
    accountId: accountIdField,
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
  ) {}

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  private accountRow(accountId: string): { name: string; email: string } | null {
    return this.sql.exec<{ name: string; email: string }>(`SELECT name, email FROM ${USERS_TABLE} WHERE id = ?`, accountId).toArray()[0] ?? null;
  }

  /**
   * The presented session's account: its identifier, name and email. Writes nothing.
   * `not_signed_in` without a live presented session (a rotated-away hash is none).
   * `decidingClock` is read once, after the cookie's hash is made (D-15); it defaults to `now`.
   */
  async accountProfile(input: z.output<typeof accountProfileInput>, now: number, decidingClock: () => number = () => now): Promise<AccountProfile> {
    const { tokenHash } = await this.signIn.presentedSession(input.cookies);
    // From here to the return there is no await.
    const decideAt = Math.max(now, decidingClock());
    const live = this.signIn.liveSessionAccount(tokenHash, decideAt);
    const row = live ? this.accountRow(live.id) : null;
    if (!live || !row) throw new OperationRefusal("not_signed_in");
    return { accountId: live.id, name: row.name, email: row.email };
  }

  /**
   * Changes the presented session's account's name, in one synchronous step: `not_signed_in`
   * without a live presented session, `account_changed` when its account is not `accountId`, both
   * changing nothing. Answers the name as stored. `decidingClock` as for `accountProfile`.
   */
  async changeName(input: ChangeNameInput, now: number, decidingClock: () => number = () => now): Promise<NameChanged> {
    const { tokenHash } = await this.signIn.presentedSession(input.cookies);
    // From here to the return there is no await: the checks and the write are one step.
    const decideAt = Math.max(now, decidingClock());
    return this.storage.transactionSync(() => {
      const live = this.signIn.liveSessionAccount(tokenHash, decideAt);
      if (!live) throw new OperationRefusal("not_signed_in");
      if (live.id !== input.accountId) throw new OperationRefusal("account_changed");
      this.sql.exec(`UPDATE ${USERS_TABLE} SET name = ? WHERE id = ?`, input.name, live.id);
      return { name: input.name };
    });
  }

  /**
   * Completes a password change's counted check (D-5). The new session token is made first; then,
   * with one reading of the deciding clock and no await, the ticket is consumed in its own committed
   * step whatever the outcome, and one step decides, in this order (orchestrator ruling of
   * 2026-11-26, the session first, as `checkedAccount` does for the two-step completions):
   * 1. no live presented session (a rotated-away hash is none): `not_signed_in`, so a double submit
   *    after a first change reaches the page's "renewed meanwhile" line;
   * 2. a missing, used or expired ticket, one for another account than the session's, or a failure
   *    outcome: `account_password_wrong`, the counts left raised;
   * 3. a live session that is not the ticket's: `not_signed_in`;
   * 4. the session's account not `accountId`: `account_changed`;
   * 5. the account's email not the one the Worker checked: `not_signed_in` (finding 6).
   * On success: the new hash in story 1.2's columns, the check's counts cleared, every other session
   * of the account and its details deleted, its pending sign-ins, sign-in tickets and unused
   * account-check and password tickets deleted, the current session rotated to the new token with its
   * times kept and the old hash kept 60 seconds as a tombstone (spec 2b's `endOthersAndRotate`), and
   * the marker floor set to the deciding time (D-6). No refusal for a hash changed since the check: a
   * second change in flight meets a rotated-away session first.
   *
   * `decidingClock` is read once, after the cryptography, for the ticket's consumption and the
   * deciding step (never earlier than `now`; D-15). It defaults to `now`; the installation object
   * passes the real clock.
   */
  async changePassword(input: ChangePasswordInput, now: number, decidingClock: () => number = () => now): Promise<PasswordChanged> {
    const { identifier, tokenHash } = await this.signIn.presentedSession(input.cookies);
    const session = await this.signIn.prepareSession();
    const freshMarkerId = newMarkerId();

    // One reading of the clock, after the cryptography, for the ticket's consumption and the deciding step.
    const decideAt = Math.max(now, decidingClock());
    const ticket = this.twoStep.consumePasswordTicket(input.ticket, decideAt);
    const decided = this.storage.transactionSync(() => {
      const live = this.signIn.liveSessionAccount(tokenHash, decideAt);
      if (!live || tokenHash === null) throw new OperationRefusal("not_signed_in");
      // A ticket of another account than the session's is a ticket fault; a page showing another
      // account than the session's is `account_changed` below (review round 1).
      if (!ticket || input.outcome !== "success" || ticket.account_id !== live.id) throw new OperationRefusal("account_password_wrong");
      if (ticket.session_hash !== tokenHash) throw new OperationRefusal("not_signed_in");
      if (live.id !== input.accountId) throw new OperationRefusal("account_changed");
      if (this.accountRow(live.id)?.email !== input.email) throw new OperationRefusal("not_signed_in");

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
        live.id,
      );
      this.signIn.clearCounts({ emailKey: ticket.email_key, markerId: ticket.marker_id, addressFailureId: ticket.address_failure_id });
      const sessionsEnded = this.signIn.endOthersAndRotate(live.id, tokenHash, session.tokenHash, decideAt);
      const floor = this.signIn.setMarkerFloor(live.id, decideAt);
      return { sessionsEnded, accountId: live.id, markerId: ticket.marker_id ?? freshMarkerId, floor };
    });

    return {
      sessionsEnded: decided.sessionsEnded,
      identifier,
      sessionToken: session.sessionToken,
      // Signed at the floor as stored, so a change deciding before an earlier change's floor still
      // answers a marker that counts (pull request 14, review round 1).
      marker: await this.signIn.sessionMarker(session, decided.accountId, decided.markerId, decided.floor),
    };
  }
}
