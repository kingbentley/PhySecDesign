import { viaText, type Actor } from "../../shared/actor";
import type { ProjectFloor, ProjectItem } from "../../shared/projects";
import type { SavedItemChanged } from "./savedItems";

// The project's change log (story 2.1; AD-5, AD-7): one entry for each applied operation, written in the same
// transaction as its changes. This is its one writer. Entries are only ever added, in the order of their number;
// nothing updates or deletes one, so a member who is renamed or removed keeps the entries they made, under the
// name they had.
//
// An entry holds who acted, as the access gate found them: the account, its name at the time, and either the
// session, by the random reference stored with it, or the access token, by its identifier and name. It never
// holds a session's or an access token's secret, or a hash of one. It is not part of what a revision restores
// (standing rule 9).

export const CHANGE_LOG_TABLE = "change_log";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${CHANGE_LOG_TABLE} (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     operation_id TEXT NOT NULL,
     at INTEGER NOT NULL,
     account_id TEXT NOT NULL,
     account_name TEXT NOT NULL,
     session_ref TEXT,
     via TEXT,
     changes TEXT NOT NULL,
     CHECK ((session_ref IS NULL) <> (via IS NULL))
   )`,
  // For the last activity, read at each opening: a time may be earlier than the entry before it.
  `CREATE INDEX IF NOT EXISTS ${CHANGE_LOG_TABLE}_at ON ${CHANGE_LOG_TABLE} (at)`,
];

/** One item an operation added, changed or deleted: before it (null for an addition) and after it (null for a deletion). */
export type LoggedChange =
  | { item: "building"; before: ProjectItem | null; after: ProjectItem }
  | { item: "floor"; before: ProjectFloor | null; after: ProjectFloor }
  | SavedItemChanged;

export interface ChangeEntry {
  operationId: string;
  /** UTC, milliseconds since the epoch. */
  at: number;
  actor: Actor;
  /** The session's reference, null for an access token's operation. */
  sessionRef: string | null;
  changes: readonly LoggedChange[];
}

export class ChangeLog {
  constructor(private readonly storage: DurableObjectStorage) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  /** Adds an operation's entry. Synchronous: call it inside the operation's `transactionSync`. */
  append({ operationId, at, actor, sessionRef, changes }: ChangeEntry): void {
    this.storage.sql.exec(
      `INSERT INTO ${CHANGE_LOG_TABLE} (operation_id, at, account_id, account_name, session_ref, via, changes) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      operationId,
      at,
      actor.accountId,
      actor.name,
      sessionRef,
      viaText(actor.via),
      JSON.stringify(changes),
    );
  }

  /** The latest time an operation was applied at, or null with none: the project's last activity. */
  lastAt(): number | null {
    return this.storage.sql.exec<{ at: number | null }>(`SELECT MAX(at) AS at FROM ${CHANGE_LOG_TABLE}`).one().at;
  }
}
