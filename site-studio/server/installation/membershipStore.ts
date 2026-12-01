import type { MembershipRole } from "../../shared/projects";

// Project membership in the installation object (story 1.8, D-1; AD-17). The table is created if
// absent under data format 1, beside the projects table (standing rule 8), so Epic 9's fix for
// tables created before the format check moves it with them.
//
// - A row is one account's membership of one project: its role, `editor` or `viewer`, or null once
//   removed (a row with a null role is no membership anywhere); its version, 1 on the first add and
//   raised by one on every later change (a role change, a removal, an add after a removal), so a
//   version is never reused for a pair; who added it, by id and by name at the time, and how
//   (`added_via`, null for a signed-in person; story 1.19 writes a token's JSON text there); and
//   when (UTC milliseconds).
// - The access gate (gate.ts) reads one row in every deciding step; nothing is held between
//   requests, so a change made by one request decides the next (criterion 6).
// - This store has the schema and the read the gate uses (spec 2); spec 3 adds the writes. No
//   operation writes a row yet.
// - Members live only here: no operation of this object is on the revision restore path, so a
//   restore leaves them unchanged (standing rule 9, D-12).

export const PROJECT_MEMBERS_TABLE = "project_members";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${PROJECT_MEMBERS_TABLE} (
     project_id TEXT NOT NULL,
     account_id TEXT NOT NULL,
     role TEXT CHECK (role IS NULL OR role IN ('editor', 'viewer')),
     version INTEGER NOT NULL,
     added_by TEXT NOT NULL,
     added_by_name TEXT NOT NULL,
     added_via TEXT,
     added_at INTEGER NOT NULL,
     PRIMARY KEY (project_id, account_id)
   )`,
  // The projects list (spec 4) finds an account's memberships by account.
  `CREATE INDEX IF NOT EXISTS ${PROJECT_MEMBERS_TABLE}_account ON ${PROJECT_MEMBERS_TABLE} (account_id)`,
];

/** One stored membership row as the gate reads it: the role (null once removed) and the version. */
export interface MembershipRow {
  role: MembershipRole | null;
  version: number;
}

export class MembershipStore {
  constructor(private readonly storage: DurableObjectStorage) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  /**
   * The stored row for one account in one project, or null when there is none. Synchronous and
   * read-only, so the gate reads it inside the calling operation's deciding step.
   */
  membershipRow(projectId: string, accountId: string): MembershipRow | null {
    const row = this.storage.sql
      .exec<{ role: string | null; version: number }>(
        `SELECT role, version FROM ${PROJECT_MEMBERS_TABLE} WHERE project_id = ? AND account_id = ?`,
        projectId,
        accountId,
      )
      .toArray()[0];
    if (!row) return null;
    return { role: row.role === null ? null : (row.role as MembershipRole), version: row.version };
  }
}
