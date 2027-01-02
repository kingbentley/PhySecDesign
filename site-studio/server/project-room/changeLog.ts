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

/** The most operations one check is answered, and about the most bytes of their changes. */
const NEWS_MAX = 100;
const NEWS_BYTES_MAX = 1_000_000;

/** One operation as the log holds it. */
export interface LoggedOperation {
  sequence: number;
  at: number;
  accountId: string;
  name: string;
  tokenName: string | null;
  changes: LoggedChange[];
}

/** One item an operation added, changed or deleted: before it (null for an addition) and after it (null for a deletion). */
export type LoggedChange =
  | { item: "building"; before: ProjectItem; after: ProjectItem | null }
  | { item: "building"; before: ProjectItem | null; after: ProjectItem }
  | { item: "floor"; before: ProjectFloor; after: ProjectFloor | null }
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

  /** The number of the latest entry, 0 with none. */
  latest(): number {
    return this.storage.sql.exec<{ id: number }>(`SELECT COALESCE(MAX(id), 0) AS id FROM ${CHANGE_LOG_TABLE}`).one().id;
  }

  /**
   * The operations after the number `since`, the earliest first: at most `NEWS_MAX` of them or about `NEWS_BYTES_MAX`
   * bytes of their changes, and always one if there is any. `isMore` says that others follow.
   */
  after(since: number): { operations: LoggedOperation[]; isMore: boolean } {
    const rows = this.storage.sql.exec<{ id: number; at: number; account_id: string; account_name: string; via: string | null; changes: string; bytes: number }>(
      // As a blob, its length is in bytes; as text it would be in characters.
      `SELECT id, at, account_id, account_name, via, changes, LENGTH(CAST(changes AS BLOB)) AS bytes FROM ${CHANGE_LOG_TABLE} WHERE id > ? ORDER BY id LIMIT ?`,
      since,
      NEWS_MAX + 1,
    );
    const operations: LoggedOperation[] = [];
    let bytes = 0;
    for (const row of rows) {
      bytes += row.bytes;
      if (operations.length === NEWS_MAX || (operations.length > 0 && bytes > NEWS_BYTES_MAX)) return { operations, isMore: true };
      const tokenName = row.via === null ? null : (JSON.parse(row.via) as { tokenName: string }).tokenName;
      operations.push({ sequence: row.id, at: row.at, accountId: row.account_id, name: row.account_name, tokenName, changes: JSON.parse(row.changes) as LoggedChange[] });
    }
    return { operations, isMore: false };
  }

  /** The latest time an operation was applied at, or null with none: the project's last activity. */
  lastAt(): number | null {
    return this.storage.sql.exec<{ at: number | null }>(`SELECT MAX(at) AS at FROM ${CHANGE_LOG_TABLE}`).one().at;
  }
}
