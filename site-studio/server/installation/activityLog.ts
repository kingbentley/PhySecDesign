import { z } from "zod";
import { actorSchema, viaText } from "../../shared/actor";
import {
  ACTIVITY_DETAILS,
  ACTIVITY_EMAIL_MAX,
  ACTIVITY_NAME_MAX,
  ACTIVITY_PROJECT_NAME_MAX,
  activityCursor,
  activityVia,
  ACTOR_KINDS,
  FAILURE_ACCOUNTS_MAX,
  FAILURE_EVENTS,
  FAILURE_KIND_OF_EVENT,
  FAILURE_REASONS,
  groupOf,
  isActivityKind,
  networkAddressField,
  UNKNOWN_ACTOR_KIND,
  UNKNOWN_KIND,
  type ActivityEntry,
  type ActivityGroupId,
  type ActivityKind,
  type ActivityReadReply,
  type FailureEvent,
  type FailureReason,
} from "../../shared/activity";

// The activity log in the installation object (story 1.14, spec 1; AD-17, D-1, D-4, D-8, D-14, D-16).
// The two tables are created if absent under data format 1, beside the other stores' tables
// (standing rule 8: new tables only, so no installation is re-created).
//
// - This module is the log's one writer and reader: no other file names its tables or the constants
//   that hold them (they are exported nowhere), and every other store records an entry through
//   `append` or `recordFailure` (D-1, D-14; `tests/activity-append-only-sweep.test.mjs`).
// - Append-only: each table has exactly one INSERT; the only UPDATEs are D-4's raises of a failure
//   entry during its own first minute, each targeting one entry by its id and requiring its first
//   time within the last 60 seconds; nothing deletes, replaces, drops or alters a row, and no prune
//   covers these tables, so an entry is kept for the life of the installation (criteria 12, 16).
// - Synchronous, and called only inside a caller's step: an entry is written in the same
//   `transactionSync` as the change it records, with that step's deciding clock, so a refused or
//   rolled-back change leaves no entry and a failed write fails the change (D-1, limit 17). A refusal
//   here is an `Error`, never an `OperationRefusal`, so the caller's change rolls back as a fault.
// - `append` parses an entry's detail by its kind's schema (`shared/activity.ts`), strict and bounded,
//   so a request's free text cannot reach the log (D-1, criterion 11).
// - `recordFailure` groups failures by event and network address key, one entry a minute, with an
//   installation-wide cap of 100 new failure entries started in the 60 seconds up to each failure's
//   time and an overflow entry beyond it (D-4). The count leaves out entries dated after the failure,
//   so a backward step of the clock allows up to 100 more (those started within the step's span); it
//   is not a maximum per real minute (pull request 26, review rounds 2 and 3).
// - `read` answers entries newest first by first time, then id, paged by a `‹at›.‹id›` cursor, with
//   `limit + 1` rows asked so `next` is given only when an older entry exists (D-8). An entry whose
//   kind or detail this version does not know is answered as kind `unknown`. One whose `via` this
//   version cannot read is answered with none, and stays an agent's entry (story 1.19, D-19).
// - Restore (D-16, standing rule 9, criterion 18): the log is an installation record, not project
//   data, so a revision restore leaves `activity_log` and `activity_failure_accounts` unchanged. No
//   revision restore exists yet; story 4.2 builds one and tests that the log is unchanged by it.
//   Epic 8 includes the log in the installation's backups.
//
// No secret, password, code, token or link is ever written here. The one log line is
// `writeWaitEntry`'s, when a wait's entry fails, naming no entered value, address or error text.

const ACTIVITY_LOG_TABLE = "activity_log";
const ACTIVITY_FAILURE_ACCOUNTS_TABLE = "activity_failure_accounts";

/** A failure entry is open, and raised, only during the first minute after its first time (D-4). */
const FAILURE_WINDOW_MS = 60_000;
/** The most new failure entries started across the installation in the 60 seconds up to a failure's time before the overflow entry (D-4). */
const FAILURE_ENTRIES_PER_MINUTE = 100;
/** The failure key's network part for the overflow entry (D-4). */
const OVERFLOW_KEY = "many";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${ACTIVITY_LOG_TABLE} (
     id INTEGER PRIMARY KEY,
     at INTEGER NOT NULL,
     last_at INTEGER NOT NULL,
     kind TEXT NOT NULL,
     group_name TEXT NOT NULL,
     actor_kind TEXT NOT NULL,
     actor_id TEXT,
     actor_name TEXT,
     actor_email TEXT,
     actor_via TEXT,
     subject_id TEXT,
     subject_name TEXT,
     subject_email TEXT,
     project_id TEXT,
     project_name TEXT,
     network_address TEXT,
     count INTEGER NOT NULL,
     failure_key TEXT,
     detail TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ${ACTIVITY_FAILURE_ACCOUNTS_TABLE} (
     entry_id INTEGER NOT NULL,
     account_id TEXT NOT NULL,
     name TEXT NOT NULL,
     email TEXT NOT NULL,
     count INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS ${ACTIVITY_LOG_TABLE}_at ON ${ACTIVITY_LOG_TABLE} (at, id)`,
  `CREATE INDEX IF NOT EXISTS ${ACTIVITY_LOG_TABLE}_actor ON ${ACTIVITY_LOG_TABLE} (actor_id, at, id)`,
  `CREATE INDEX IF NOT EXISTS ${ACTIVITY_LOG_TABLE}_subject ON ${ACTIVITY_LOG_TABLE} (subject_id, at, id)`,
  `CREATE INDEX IF NOT EXISTS ${ACTIVITY_LOG_TABLE}_group ON ${ACTIVITY_LOG_TABLE} (group_name, at, id)`,
  // Story 1.19 (D-19): agents' entries alone, for the read's `agents` filter.
  `CREATE INDEX IF NOT EXISTS ${ACTIVITY_LOG_TABLE}_agents ON ${ACTIVITY_LOG_TABLE} (at, id) WHERE actor_via IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS ${ACTIVITY_LOG_TABLE}_failure ON ${ACTIVITY_LOG_TABLE} (failure_key, at)`,
  `CREATE INDEX IF NOT EXISTS ${ACTIVITY_FAILURE_ACCOUNTS_TABLE}_account ON ${ACTIVITY_FAILURE_ACCOUNTS_TABLE} (account_id, entry_id)`,
  `CREATE INDEX IF NOT EXISTS ${ACTIVITY_FAILURE_ACCOUNTS_TABLE}_entry ON ${ACTIVITY_FAILURE_ACCOUNTS_TABLE} (entry_id)`,
];

const nameText = z.string().max(ACTIVITY_NAME_MAX);
const emailText = z.string().max(ACTIVITY_EMAIL_MAX);
const idText = z.string().min(1).max(100);

/** A person as an entry names them (D-6): id, and name and email at the time. */
const personInput = z.object({ id: idText, name: nameText, email: emailText }).strict();

/**
 * Who acted (D-6): an account, with its name, email and `via` at the time; the host (the
 * administrator recovery code's issue); the holder of a reset link; the holder of an administrator
 * recovery code; a network address, which `append` accepts for NETWORK_ACTOR_KINDS alone (and which acts in
 * `recordFailure`'s entries); the installation itself, which it accepts for INSTALLATION_ACTOR_KINDS alone.
 */
const actorInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("account"), id: idText, name: nameText, email: emailText, via: actorSchema.shape.via }).strict(),
  z.object({ kind: z.literal("host") }).strict(),
  z.object({ kind: z.literal("link_holder") }).strict(),
  z.object({ kind: z.literal("code_holder") }).strict(),
  z.object({ kind: z.literal("network") }).strict(),
  z.object({ kind: z.literal("installation") }).strict(),
]);

/** The appended kinds nobody signed in makes: a person asked on the sign-in page (story 1.17, D-15). */
const NETWORK_ACTOR_KINDS: readonly ActivityKind[] = ["reset_link_emailed", "email_limit_reached"];
/** The appended kinds that happen by themselves: an access token's expiry (story 1.19, D-18). */
const INSTALLATION_ACTOR_KINDS: readonly ActivityKind[] = ["token_expired"];

/** An entry to append (D-1): the kind, the actor, the account and project acted on, the network address and the kind's detail. */
const appendInput = z
  .object({
    kind: z.enum(Object.keys(ACTIVITY_DETAILS) as [ActivityKind, ...ActivityKind[]]),
    actor: actorInput,
    subject: personInput.nullable().optional(),
    project: z.object({ id: idText, name: z.string().max(ACTIVITY_PROJECT_NAME_MAX) }).strict().nullable().optional(),
    networkAddress: networkAddressField.nullable().optional(),
    detail: z.unknown(),
  })
  .strict();

export type ActivityAppend = z.input<typeof appendInput>;

/** One failure for `recordFailure` (D-4): the event, the network address key, the reason and the account tried, when the email matched one. */
export interface ActivityFailure<E extends FailureEvent = FailureEvent> {
  event: E;
  networkAddress: string;
  reason: FailureReason<E>;
  account: { id: string; name: string; email: string } | null;
}

/**
 * The read's filters (D-8): the person, the group, agents' entries alone (story 1.19, D-19), and the
 * first time's range in milliseconds (`from` inclusive, `to` exclusive).
 */
export interface ActivityFilters {
  person?: string;
  group?: ActivityGroupId;
  agents?: true;
  from?: number;
  to?: number;
}

/** A cursor (D-8): the first time and id of the last entry answered. */
export interface ActivityReadCursor {
  at: number;
  id: number;
}

type LogRow = {
  id: number;
  at: number;
  last_at: number;
  kind: string;
  actor_kind: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  actor_via: string | null;
  subject_id: string | null;
  subject_name: string | null;
  subject_email: string | null;
  project_id: string | null;
  project_name: string | null;
  network_address: string | null;
  count: number;
  detail: string;
};

const ROW_COLUMNS = [
  "id",
  "at",
  "last_at",
  "kind",
  "actor_kind",
  "actor_id",
  "actor_name",
  "actor_email",
  "actor_via",
  "subject_id",
  "subject_name",
  "subject_email",
  "project_id",
  "project_name",
  "network_address",
  "count",
  "detail",
] as const;

const KNOWN_ACTOR_KINDS: readonly string[] = ACTOR_KINDS;

/** A refused entry: an `Error`, never an `OperationRefusal`, naming no value (D-1). */
function refusedEntry(what: string): Error {
  return new Error(`The activity entry was refused: ${what}.`);
}

/**
 * Writes a wait refusal's failure entry of `failure` (`signin` or `admin_recovery`) with `write`, in a
 * step of its own (D-3, D-12), and keeps the refusal the answer when that write throws (pull request
 * 26, review round 1): the wait was decided and nothing was changed, so the caller still gets its code
 * and seconds. The failed write is logged as one line naming the event and the error's class only,
 * never an entered value, an address or the error's text.
 */
export function writeWaitEntry(failure: FailureEvent, write: () => void): void {
  try {
    write();
  } catch (error) {
    const errorClass = error instanceof Error ? error.name : "unknown";
    console.error(JSON.stringify({ event: "activity_entry_failed", object: "installation", failure, reason: "wait", error: errorClass }));
  }
}

/** The latest time a JavaScript date holds (and so the read can answer). */
const MAX_TIME_MS = 8_640_000_000_000_000;

function checkTime(at: number): void {
  // A JavaScript date holds at most 8.64e15 ms; a later time could not be answered as ISO 8601.
  if (!Number.isSafeInteger(at) || at < 0 || at > MAX_TIME_MS) throw refusedEntry("its time is not a time");
}

/** The failure key (D-4): `‹event›|‹network address key›`, or `‹event›|many` for the overflow entry. */
function failureKey(event: FailureEvent, network: string): string {
  return `${event}|${network}`;
}

export class ActivityLog {
  constructor(private readonly storage: DurableObjectStorage) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /**
   * Appends one entry at `at` (the caller's deciding clock), in the caller's step. Parses the entry
   * and its detail by its kind's schema; throws an `Error` on anything else, writing nothing, so the
   * caller's change rolls back. Answers the new entry's id.
   */
  append(entry: ActivityAppend, at: number): number {
    checkTime(at);
    const parsed = appendInput.safeParse(entry);
    if (!parsed.success) throw refusedEntry(`its ${String(parsed.error.issues[0]?.path.join(".") || "shape")} is not allowed`);
    const value = parsed.data;
    if (value.actor.kind === "network" && (!NETWORK_ACTOR_KINDS.includes(value.kind) || !value.networkAddress)) throw refusedEntry("its actor is not allowed");
    if (value.actor.kind === "installation" && !INSTALLATION_ACTOR_KINDS.includes(value.kind)) throw refusedEntry("its actor is not allowed");
    const detail = ACTIVITY_DETAILS[value.kind].safeParse(value.detail);
    if (!detail.success) throw refusedEntry(`its detail does not match its kind at ${String(detail.error.issues[0]?.path.join(".") || "the top")}`);
    const actor = value.actor;
    return this.insertEntry({
      at,
      kind: value.kind,
      actorKind: actor.kind,
      actorId: actor.kind === "account" ? actor.id : null,
      actorName: actor.kind === "account" ? actor.name : null,
      actorEmail: actor.kind === "account" ? actor.email : null,
      actorVia: actor.kind === "account" ? viaText(actor.via) : null,
      subject: value.subject ?? null,
      project: value.project ?? null,
      networkAddress: value.networkAddress ?? null,
      failureKey: null,
      detail: detail.data,
    });
  }

  /**
   * Records one failed sign-in or administrator recovery attempt at `at` (D-4), in the caller's step.
   * The newest entry with the key `‹event›|‹network address key›` started less than 60 seconds before
   * `at`, and not after it, is raised: its count, its last time (never moved back), the reason's count, and the account
   * tried (its row raised or added while fewer than 20 exist, else the detail's "other accounts").
   * Otherwise a new entry is started, if fewer than 100 failure entries were started in the 60
   * seconds up to `at` (an entry dated after `at`, after the clock stepped back, is not counted; pull
   * request 26, review round 2); otherwise the event's overflow entry of that minute is raised, or started.
   */
  recordFailure<E extends FailureEvent>(failure: ActivityFailure<E>, at: number): void {
    checkTime(at);
    if (!(FAILURE_EVENTS as readonly string[]).includes(failure.event)) throw refusedEntry("its event is not one of the log's");
    if (!FAILURE_REASONS.some((row) => row.event === failure.event && row.reason === failure.reason)) throw refusedEntry("its reason is not one of its event's");
    if (!networkAddressField.safeParse(failure.networkAddress).success || failure.networkAddress === OVERFLOW_KEY) {
      throw refusedEntry("its network address is not a network address key");
    }
    // A wrong administrator recovery code names no account (D-12): its detail has no "other accounts".
    if (failure.event === "admin_recovery" && failure.account !== null) throw refusedEntry("an administrator recovery failure names no account");
    const account = failure.account === null ? null : personInput.safeParse(failure.account);
    if (account && !account.success) throw refusedEntry("its account is not allowed");
    const tried = account?.success ? account.data : null;

    const windowStart = at - FAILURE_WINDOW_MS;
    const open = this.openEntry(failureKey(failure.event, failure.networkAddress), windowStart, at);
    if (open !== null) {
      this.raise(open, failure.reason, tried, at, windowStart);
      return;
    }
    const overflowKeys = FAILURE_EVENTS.map((event) => failureKey(event, OVERFLOW_KEY));
    const started = this.sql
      .exec<{ started: number }>(
        `SELECT COUNT(*) AS started FROM ${ACTIVITY_LOG_TABLE}
          WHERE failure_key IS NOT NULL AND failure_key NOT IN (${overflowKeys.map(() => "?").join(", ")}) AND at > ? AND at <= ?`,
        ...overflowKeys,
        windowStart,
        at,
      )
      .one().started;
    if (started < FAILURE_ENTRIES_PER_MINUTE) {
      this.startFailure(failure.event, failure.networkAddress, failure.reason, tried, at);
      return;
    }
    const overflow = this.openEntry(failureKey(failure.event, OVERFLOW_KEY), windowStart, at);
    if (overflow !== null) this.raise(overflow, failure.reason, tried, at, windowStart);
    else this.startFailure(failure.event, null, failure.reason, tried, at);
  }

  /**
   * The newest entry with the key first written after `windowStart` and not after `at`, or null. An
   * entry dated after `at` (the clock stepped back past its start) is not raised: the earlier failure
   * starts its own entry, so a read up to its time finds it (pull request 26, review round 1).
   */
  private openEntry(key: string, windowStart: number, at: number): number | null {
    const row = this.sql
      .exec<{ id: number }>(
        `SELECT id FROM ${ACTIVITY_LOG_TABLE} WHERE failure_key = ? AND at > ? AND at <= ? ORDER BY at DESC, id DESC LIMIT 1`,
        key,
        windowStart,
        at,
      )
      .toArray()[0];
    return row?.id ?? null;
  }

  /** Starts a failure entry: count 1, the reason counted once, the account tried named (D-4). A null network address is the overflow entry. */
  private startFailure(event: FailureEvent, networkAddress: string | null, reason: string, tried: { id: string; name: string; email: string } | null, at: number): void {
    const detail = event === "signin" ? { reasons: { [reason]: 1 }, otherAccounts: 0 } : { reasons: { [reason]: 1 } };
    const kind = FAILURE_KIND_OF_EVENT[event];
    const parsed = ACTIVITY_DETAILS[kind].safeParse(detail);
    if (!parsed.success) throw refusedEntry("its detail does not match its kind");
    const id = this.insertEntry({
      at,
      kind,
      actorKind: "network",
      actorId: null,
      actorName: null,
      actorEmail: null,
      actorVia: null,
      subject: null,
      project: null,
      networkAddress,
      failureKey: failureKey(event, networkAddress ?? OVERFLOW_KEY),
      detail: parsed.data,
    });
    if (tried) this.insertAccountTried(id, tried);
  }

  /**
   * Raises an open failure entry (D-4): one UPDATE of the entry by its id, its first time within the
   * last minute, then the account tried. The last time is never moved back by a clock that steps back.
   */
  private raise(id: number, reason: string, tried: { id: string; name: string; email: string } | null, at: number, windowStart: number): void {
    const path = `$.reasons.${reason}`;
    this.sql.exec(
      `UPDATE ${ACTIVITY_LOG_TABLE}
          SET count = count + 1, last_at = MAX(last_at, ?), detail = json_set(detail, ?, COALESCE(json_extract(detail, ?), 0) + 1)
        WHERE id = ? AND at > ?`,
      at,
      path,
      path,
      id,
      windowStart,
    );
    if (!tried) return;
    const raised = this.sql.exec(
      `UPDATE ${ACTIVITY_FAILURE_ACCOUNTS_TABLE} SET count = count + 1
        WHERE entry_id = ? AND account_id = ? AND entry_id IN (SELECT id FROM ${ACTIVITY_LOG_TABLE} WHERE id = ? AND at > ?)`,
      id,
      tried.id,
      id,
      windowStart,
    );
    if (raised.rowsWritten > 0) return;
    const named = this.sql.exec<{ named: number }>(`SELECT COUNT(*) AS named FROM ${ACTIVITY_FAILURE_ACCOUNTS_TABLE} WHERE entry_id = ?`, id).one().named;
    if (named < FAILURE_ACCOUNTS_MAX) {
      this.insertAccountTried(id, tried);
      return;
    }
    this.sql.exec(
      `UPDATE ${ACTIVITY_LOG_TABLE}
          SET detail = json_set(detail, '$.otherAccounts', COALESCE(json_extract(detail, '$.otherAccounts'), 0) + 1)
        WHERE id = ? AND at > ?`,
      id,
      windowStart,
    );
  }

  /** The log's one INSERT (D-14). Answers the new entry's id. */
  private insertEntry(row: {
    at: number;
    kind: ActivityKind;
    actorKind: string;
    actorId: string | null;
    actorName: string | null;
    actorEmail: string | null;
    actorVia: string | null;
    subject: { id: string; name: string; email: string } | null;
    project: { id: string; name: string } | null;
    networkAddress: string | null;
    failureKey: string | null;
    detail: unknown;
  }): number {
    return this.sql
      .exec<{ id: number }>(
        `INSERT INTO ${ACTIVITY_LOG_TABLE} (at, last_at, kind, group_name, actor_kind, actor_id, actor_name, actor_email, actor_via,
           subject_id, subject_name, subject_email, project_id, project_name, network_address, count, failure_key, detail)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?) RETURNING id`,
        row.at,
        row.at,
        row.kind,
        groupOf(row.kind),
        row.actorKind,
        row.actorId,
        row.actorName,
        row.actorEmail,
        row.actorVia,
        row.subject?.id ?? null,
        row.subject?.name ?? null,
        row.subject?.email ?? null,
        row.project?.id ?? null,
        row.project?.name ?? null,
        row.networkAddress,
        row.failureKey,
        JSON.stringify(row.detail),
      )
      .one().id;
  }

  /** The account rows' one INSERT (D-14): an account a failure entry names, counted once. */
  private insertAccountTried(entryId: number, tried: { id: string; name: string; email: string }): void {
    this.sql.exec(
      `INSERT INTO ${ACTIVITY_FAILURE_ACCOUNTS_TABLE} (entry_id, account_id, name, email, count) VALUES (?, ?, ?, ?, 1)`,
      entryId,
      tried.id,
      tried.name,
      tried.email,
    );
  }

  /**
   * Up to `limit` entries matching `filters`, newest first by first time, then id, strictly older
   * than `cursor` when given (D-8). Reads `limit + 1` rows and answers `next` only when the extra row
   * exists. The person filter is a UNION ALL of three scans (actor, subject, a failure entry's account
   * rows), each limited to `limit + 1`, merged and de-duplicated by id. Writes nothing.
   */
  read(filters: ActivityFilters, cursor: ActivityReadCursor | null, limit: number): ActivityReadReply {
    const conditions = (prefix: string): { where: string[]; params: (string | number)[] } => {
      const where: string[] = [];
      const params: (string | number)[] = [];
      if (filters.group !== undefined) {
        where.push(`${prefix}group_name = ?`);
        params.push(filters.group);
      }
      if (filters.agents) where.push(`${prefix}actor_via IS NOT NULL`);
      if (filters.from !== undefined) {
        where.push(`${prefix}at >= ?`);
        params.push(filters.from);
      }
      if (filters.to !== undefined) {
        where.push(`${prefix}at < ?`);
        params.push(filters.to);
      }
      if (cursor !== null) {
        where.push(`(${prefix}at < ? OR (${prefix}at = ? AND ${prefix}id < ?))`);
        params.push(cursor.at, cursor.at, cursor.id);
      }
      return { where, params };
    };
    const take = limit + 1;
    let rows: LogRow[];
    if (filters.person === undefined) {
      const { where, params } = conditions("");
      rows = this.sql
        .exec<LogRow>(
          `SELECT ${ROW_COLUMNS.join(", ")} FROM ${ACTIVITY_LOG_TABLE}
            ${where.length > 0 ? `WHERE ${where.join(" AND ")}` : ""}
            ORDER BY at DESC, id DESC LIMIT ?`,
          ...params,
          take,
        )
        .toArray();
    } else {
      const plain = conditions("");
      const joined = conditions("l.");
      const plainWhere = plain.where.map((clause) => ` AND ${clause}`).join("");
      const joinedWhere = joined.where.map((clause) => ` AND ${clause}`).join("");
      const columns = ROW_COLUMNS.join(", ");
      const joinedColumns = ROW_COLUMNS.map((column) => `l.${column} AS ${column}`).join(", ");
      const scanned = this.sql
        .exec<LogRow>(
          `SELECT * FROM (SELECT ${columns} FROM ${ACTIVITY_LOG_TABLE} WHERE actor_id = ?${plainWhere} ORDER BY at DESC, id DESC LIMIT ?)
           UNION ALL
           SELECT * FROM (SELECT ${columns} FROM ${ACTIVITY_LOG_TABLE} WHERE subject_id = ?${plainWhere} ORDER BY at DESC, id DESC LIMIT ?)
           UNION ALL
           SELECT * FROM (SELECT ${joinedColumns} FROM ${ACTIVITY_FAILURE_ACCOUNTS_TABLE} a JOIN ${ACTIVITY_LOG_TABLE} l ON l.id = a.entry_id
                           WHERE a.account_id = ?${joinedWhere} ORDER BY l.at DESC, l.id DESC LIMIT ?)`,
          filters.person,
          ...plain.params,
          take,
          filters.person,
          ...plain.params,
          take,
          filters.person,
          ...joined.params,
          take,
        )
        .toArray();
      const seen = new Set<number>();
      rows = scanned
        .filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)))
        .sort((a, b) => b.at - a.at || b.id - a.id)
        .slice(0, take);
    }
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const next = rows.length > limit && last ? activityCursor(last.at, last.id) : null;
    const accounts = this.accountsOf(page.map((row) => row.id));
    return { entries: page.map((row) => entryOf(row, accounts.get(row.id) ?? [])), next };
  }

  /** The account rows of the given entries, each entry's in the order they were added. */
  private accountsOf(ids: number[]): Map<number, ActivityEntry["accounts"]> {
    const found = new Map<number, ActivityEntry["accounts"]>();
    if (ids.length === 0) return found;
    const rows = this.sql
      .exec<{ entry_id: number; account_id: string; name: string; email: string; count: number }>(
        `SELECT entry_id, account_id, name, email, count FROM ${ACTIVITY_FAILURE_ACCOUNTS_TABLE}
          WHERE entry_id IN (SELECT value FROM json_each(?)) ORDER BY entry_id, rowid`,
        JSON.stringify(ids),
      )
      .toArray();
    for (const row of rows) {
      const list = found.get(row.entry_id) ?? [];
      list.push({ id: row.account_id, name: row.name, email: row.email, count: row.count });
      found.set(row.entry_id, list);
    }
    return found;
  }
}

/** A stored row as the read answers it: kind `unknown`, with no detail, when this version does not know its kind or detail (D-8). */
function entryOf(row: LogRow, accounts: ActivityEntry["accounts"]): ActivityEntry {
  const base = {
    id: row.id,
    at: new Date(row.at).toISOString(),
    lastAt: new Date(row.last_at).toISOString(),
    actor: {
      kind: (KNOWN_ACTOR_KINDS.includes(row.actor_kind) ? row.actor_kind : UNKNOWN_ACTOR_KIND) as ActivityEntry["actor"]["kind"],
      id: row.actor_id,
      name: row.actor_name,
      email: row.actor_email,
      via: knownVia(row.actor_via),
    },
    subject: row.subject_id !== null ? { id: row.subject_id, name: row.subject_name ?? "", email: row.subject_email ?? "" } : null,
    project: row.project_id !== null ? { id: row.project_id, name: row.project_name ?? "" } : null,
    networkAddress: row.network_address,
    count: row.count,
    accounts,
  };
  const detail = knownDetail(row.kind, row.detail);
  if (detail === null || base.actor.kind === UNKNOWN_ACTOR_KIND) return { ...base, kind: UNKNOWN_KIND, detail: null };
  return { ...base, kind: row.kind, detail } as unknown as ActivityEntry;
}

/** The stored `via` as the token's id and name, or null for none and for a text this version cannot read (story 1.19, D-19). */
function knownVia(text: string | null): ActivityEntry["actor"]["via"] {
  if (text === null) return null;
  try {
    return activityVia.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** The stored detail parsed by its kind's schema, or null for a kind or detail this version does not know. */
function knownDetail(kind: string, text: string): Record<string, unknown> | null {
  if (!isActivityKind(kind)) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = ACTIVITY_DETAILS[kind].safeParse(value);
  return parsed.success ? (parsed.data as Record<string, unknown>) : null;
}
