import type { AccountEntry, AccountsReply, InstallationRole } from "../../shared/accounts";
import { OperationRefusal } from "../objects/ObjectBase";
import { NAME_ORDER } from "./projectStore";
import type { InvitationStore } from "./invitationStore";
import { USERS_TABLE } from "./setupStore";
import type { SignInStore } from "./signInStore";

// Account administration in the installation object (story 1.9, D-3, D-4, D-5, D-6). It reads and
// writes the `users` table (setupStore.ts) and keeps no table of its own.
//
// - Each function is called by its operation in the installation object inside one
//   `transactionSync`, right after the access gate's `decide` admitted the request in the same step
//   (administrator only, the page binding on a change). The access rules are the gate's; the refusals
//   here are the account's own, and each writes nothing.
// - `accounts` answers every account, deactivated included, sorted by name with story 1.7's collator,
//   then by email.
// - `changeRole` sets an account's installation role, given the version the page read (standing
//   rule 1). In this order: `account_not_found` for an unknown account; `user_changed` when the
//   version differs (a request for the role the account already has included); `last_administrator`
//   when the change would demote the only active administrator (FR-68, D-5). The role the account
//   already has, at the current version, succeeds and writes nothing. A role change of an inactive
//   account is allowed and raises the version; while inactive the account does not count. An
//   administrator may change their own role (D-6). A demotion (an administrator given the standard
//   role, active or not) cancels the account's unused invitations in the same step, as a
//   deactivation does (`InvitationStore.cancelSentBy`, D-8; proposal on the whole-story review's
//   finding 1); a promotion revives none, and a refused change or the role already held cancels none.
// - `deactivate` and `reactivate` set the account's active state, given the version the page read,
//   with the same order of refusals (`last_administrator` only for a deactivation). Deactivating ends
//   everything the account had in flight and keeps its live cookies' hashes
//   (`SignInStore.endSessionsForDeactivation`, D-1), and cancels its unused invitations
//   (`InvitationStore.cancelSentBy`, D-8). Reactivating deletes the kept hashes
//   (`SignInStore.clearDeactivated`), creates no session and revives no invitation; a reactivated
//   administrator counts again. The state the account already has, at the current version, succeeds
//   and writes nothing. An administrator may deactivate themself while another is active (D-6).
// - The last-administrator rule is SQL (D-5, D-12): whether the target is an active administrator
//   the change would demote, and how many other active administrators there are, both read in the
//   deciding step, so of two requests that would together leave none the second reads the first
//   one's write. An account row exists only once its invitation was accepted, so an unaccepted
//   invitation never counts (CA-23). No role is compared in TypeScript.
// - Accounts live only in the installation object, which no revision restore touches (standing
//   rule 9, D-11).
//
// No refusal carries a value; nothing here logs.

type AccountRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  active: number;
  version: number;
};

const ENTRY_COLUMNS = "id, name, email, role, active, version";

function entryOf(row: AccountRow): AccountEntry {
  return { id: row.id, name: row.name, email: row.email, role: row.role as InstallationRole, active: row.active === 1, version: row.version };
}

export class AccountAdminStore {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly signIn: SignInStore,
    private readonly invitations: InvitationStore,
  ) {}

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /** Every account (D-4), sorted by name with story 1.7's collator, then by email. Synchronous and read-only. */
  accounts(): AccountsReply {
    const rows = this.sql.exec<AccountRow>(`SELECT ${ENTRY_COLUMNS} FROM ${USERS_TABLE}`).toArray();
    rows.sort((a, b) => NAME_ORDER.compare(a.name, b.name) || (a.email < b.email ? -1 : a.email > b.email ? 1 : 0));
    return { accounts: rows.map(entryOf) };
  }

  /**
   * Sets `userId`'s installation role to `role`, given `baseVersion`, the version the page read;
   * answers the account as stored. Refuses, writing nothing, in the order at the top of this file.
   * A demotion cancels the account's unused invitations at `now`. Synchronous: call it in the
   * operation's deciding step, after the gate admitted it.
   */
  changeRole(userId: string, role: InstallationRole, baseVersion: number, now: number): AccountEntry {
    const current = this.row(userId);
    if (!current) throw new OperationRefusal("account_not_found");
    if (current.version !== baseVersion) throw new OperationRefusal("user_changed");
    // D-5: the change demotes an active administrator when the target is one and the role asked for
    // is another; it is refused when no other active administrator exists. `demotesAny` is any
    // administrator, active or not, given another role (with two roles, the standard role): it
    // cancels the invitations they sent.
    const { demotes, demotesAny, others } = this.sql
      .exec<{ demotes: number; demotesAny: number; others: number }>(
        `SELECT (role = 'administrator' AND active = 1 AND role != ?) AS demotes,
                (role = 'administrator' AND role != ?) AS demotesAny,
                (SELECT COUNT(*) FROM ${USERS_TABLE} WHERE role = 'administrator' AND active = 1 AND id != ?) AS others
           FROM ${USERS_TABLE} WHERE id = ?`,
        role,
        role,
        userId,
        userId,
      )
      .one();
    if (demotes === 1 && others === 0) throw new OperationRefusal("last_administrator");
    // Only a different role is written, with the next version; the same role writes nothing.
    this.sql.exec(`UPDATE ${USERS_TABLE} SET role = ?, version = version + 1 WHERE id = ? AND role != ?`, role, userId, role);
    // A demotion cancels every unused invitation the account sent, in this step, as a deactivation
    // does (D-8, extended by the proposal on the whole-story review's finding 1): a demoted person
    // can no longer accept an administrator invitation they sent and so become one again.
    if (demotesAny === 1) this.invitations.cancelSentBy(userId, now);
    const stored = this.row(userId);
    // Accounts are never deleted, and this step holds no await, so the row read above is still there.
    if (!stored) throw new OperationRefusal("internal_error");
    return entryOf(stored);
  }

  /**
   * Deactivates `userId` at `now`, given `baseVersion`, the version the page read; answers the account
   * as stored. Refuses, writing nothing, `account_not_found`, then `user_changed`, then
   * `last_administrator` when it is the only active administrator (D-5). Ends its sessions and
   * everything in flight, keeping the live cookies' hashes (D-1), and cancels its unused invitations
   * (D-8). An account already inactive, at the current version, writes nothing. Synchronous: call it
   * in the operation's deciding step, after the gate admitted it.
   */
  deactivate(userId: string, baseVersion: number, now: number): AccountEntry {
    const current = this.checked(userId, baseVersion);
    if (current.active === 0) return entryOf(current);
    // D-5: deactivating an active administrator is refused when no other active administrator exists.
    const { administrator, others } = this.sql
      .exec<{ administrator: number; others: number }>(
        `SELECT (role = 'administrator' AND active = 1) AS administrator,
                (SELECT COUNT(*) FROM ${USERS_TABLE} WHERE role = 'administrator' AND active = 1 AND id != ?) AS others
           FROM ${USERS_TABLE} WHERE id = ?`,
        userId,
        userId,
      )
      .one();
    if (administrator === 1 && others === 0) throw new OperationRefusal("last_administrator");
    this.sql.exec(`UPDATE ${USERS_TABLE} SET active = 0, version = version + 1 WHERE id = ? AND active = 1`, userId);
    this.signIn.endSessionsForDeactivation(userId, now);
    this.invitations.cancelSentBy(userId, now);
    return this.stored(userId);
  }

  /**
   * Reactivates `userId`, given `baseVersion`; answers the account as stored. Refuses, writing
   * nothing, `account_not_found`, then `user_changed`. Deletes the account's kept hashes, so its
   * old cookies answer `not_signed_in`; creates no session and revives no cancelled invitation (D-8).
   * An account already active, at the current version, writes nothing. Synchronous: call it in the
   * operation's deciding step, after the gate admitted it.
   */
  reactivate(userId: string, baseVersion: number): AccountEntry {
    const current = this.checked(userId, baseVersion);
    if (current.active === 1) return entryOf(current);
    this.sql.exec(`UPDATE ${USERS_TABLE} SET active = 1, version = version + 1 WHERE id = ? AND active = 0`, userId);
    this.signIn.clearDeactivated(userId);
    return this.stored(userId);
  }

  /** The account, refused `account_not_found` when unknown and `user_changed` at another version. */
  private checked(userId: string, baseVersion: number): AccountRow {
    const current = this.row(userId);
    if (!current) throw new OperationRefusal("account_not_found");
    if (current.version !== baseVersion) throw new OperationRefusal("user_changed");
    return current;
  }

  /** The account as stored after a change in this step. */
  private stored(userId: string): AccountEntry {
    const stored = this.row(userId);
    // Accounts are never deleted, and this step holds no await, so the row read above is still there.
    if (!stored) throw new OperationRefusal("internal_error");
    return entryOf(stored);
  }

  private row(userId: string): AccountRow | null {
    return this.sql.exec<AccountRow>(`SELECT ${ENTRY_COLUMNS} FROM ${USERS_TABLE} WHERE id = ?`, userId).toArray()[0] ?? null;
  }
}
