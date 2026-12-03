import type { AccountEntry, AccountsReply, InstallationRole } from "../../shared/accounts";
import { OperationRefusal } from "../objects/ObjectBase";
import { NAME_ORDER } from "./projectStore";
import { USERS_TABLE } from "./setupStore";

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
//   administrator may change their own role (D-6).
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
  constructor(private readonly storage: DurableObjectStorage) {}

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
   * Synchronous: call it in the operation's deciding step, after the gate admitted it.
   */
  changeRole(userId: string, role: InstallationRole, baseVersion: number): AccountEntry {
    const current = this.row(userId);
    if (!current) throw new OperationRefusal("account_not_found");
    if (current.version !== baseVersion) throw new OperationRefusal("user_changed");
    // D-5: the change demotes an active administrator when the target is one and the role asked for
    // is another; it is refused when no other active administrator exists.
    const { demotes, others } = this.sql
      .exec<{ demotes: number; others: number }>(
        `SELECT (role = 'administrator' AND active = 1 AND role != ?) AS demotes,
                (SELECT COUNT(*) FROM ${USERS_TABLE} WHERE role = 'administrator' AND active = 1 AND id != ?) AS others
           FROM ${USERS_TABLE} WHERE id = ?`,
        role,
        userId,
        userId,
      )
      .one();
    if (demotes === 1 && others === 0) throw new OperationRefusal("last_administrator");
    // Only a different role is written, with the next version; the same role writes nothing.
    this.sql.exec(`UPDATE ${USERS_TABLE} SET role = ?, version = version + 1 WHERE id = ? AND role != ?`, role, userId, role);
    const stored = this.row(userId);
    // Accounts are never deleted, and this step holds no await, so the row read above is still there.
    if (!stored) throw new OperationRefusal("internal_error");
    return entryOf(stored);
  }

  private row(userId: string): AccountRow | null {
    return this.sql.exec<AccountRow>(`SELECT ${ENTRY_COLUMNS} FROM ${USERS_TABLE} WHERE id = ?`, userId).toArray()[0] ?? null;
  }
}
