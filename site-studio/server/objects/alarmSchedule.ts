// One alarm per object, many due times (AD-20). An object that uses its alarm for more than one
// kind of work keeps each kind's due time in a schedule table and always sets its single alarm
// to the earliest. Scheduling one kind never removes another.
//
// How often a kind has failed in a row is kept in a table of its own: the build before reads and writes
// the schedule's two columns as they are, and a store without the second table gets it when it starts.

export const ALARM_SCHEDULE_TABLE = "_alarm_schedule";
export const ALARM_FAILURES_TABLE = "_alarm_failures";

/** The wait after a kind's first failure; it doubles with each further failure in a row, up to the longest. */
const FIRST_WAIT_MS = 60_000;
const LONGEST_WAIT_MS = 60 * 60_000;

/** The wait before the next try after this many failures in a row, counted from 1. */
export function failureWait(failures: number): number {
  return Math.min(FIRST_WAIT_MS * 2 ** (failures - 1), LONGEST_WAIT_MS);
}

/** Kinds whose due time could not be moved, with the time before which the alarm is not set for them. */
export type HeldKinds = ReadonlyMap<string, number>;

export class AlarmSchedule {
  constructor(private readonly storage: DurableObjectStorage) {
    storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS ${ALARM_SCHEDULE_TABLE} (kind TEXT PRIMARY KEY, due_at INTEGER NOT NULL)`,
    );
    storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS ${ALARM_FAILURES_TABLE} (kind TEXT PRIMARY KEY, failures INTEGER NOT NULL)`,
    );
  }

  /** Sets (or moves) the due time of one kind of work and re-arms the alarm. */
  async schedule(kind: string, dueAt: number): Promise<void> {
    this.storage.sql.exec(
      `INSERT INTO ${ALARM_SCHEDULE_TABLE} (kind, due_at) VALUES (?, ?)
       ON CONFLICT(kind) DO UPDATE SET due_at = excluded.due_at`,
      kind,
      Math.floor(dueAt),
    );
    await this.rearm();
  }

  /** Removes one kind of work and re-arms the alarm for the rest. */
  async cancel(kind: string): Promise<void> {
    this.storage.sql.exec(`DELETE FROM ${ALARM_SCHEDULE_TABLE} WHERE kind = ?`, kind);
    await this.rearm();
  }

  entries(): { kind: string; dueAt: number }[] {
    return this.storage.sql
      .exec<{ kind: string; due_at: number }>(`SELECT kind, due_at FROM ${ALARM_SCHEDULE_TABLE} ORDER BY due_at, kind`)
      .toArray()
      .map((row) => ({ kind: row.kind, dueAt: row.due_at }));
  }

  /** The earliest due time, or null with nothing scheduled. A held kind counts no earlier than its hold. */
  earliest(held?: HeldKinds): number | null {
    const times = this.entries().map(({ kind, dueAt }) => Math.max(dueAt, held?.get(kind) ?? dueAt));
    return times.length > 0 ? Math.min(...times) : null;
  }

  /** The kinds due at `now`, earliest first. Nothing is removed until its work is done. */
  due(now: number): { kind: string; dueAt: number }[] {
    return this.storage.sql
      .exec<{ kind: string; due_at: number }>(
        `SELECT kind, due_at FROM ${ALARM_SCHEDULE_TABLE} WHERE due_at <= ? ORDER BY due_at, kind`,
        now,
      )
      .toArray()
      .map((row) => ({ kind: row.kind, dueAt: row.due_at }));
  }

  /** True when `kind` is still scheduled at exactly `dueAt` and that time has come. */
  isStillDue(kind: string, dueAt: number, now: number): boolean {
    return (
      this.storage.sql
        .exec(`SELECT 1 FROM ${ALARM_SCHEDULE_TABLE} WHERE kind = ? AND due_at = ? AND due_at <= ?`, kind, dueAt, now)
        .toArray().length > 0
    );
  }

  /** Moves a kind's due time without re-arming; the caller re-arms once afterwards. */
  postpone(kind: string, dueAt: number): void {
    this.storage.sql.exec(`UPDATE ${ALARM_SCHEDULE_TABLE} SET due_at = ? WHERE kind = ?`, Math.floor(dueAt), kind);
  }

  /** Removes a kind once its work succeeded, unless its due time was moved in the meantime. */
  complete(kind: string, dueAt: number): void {
    this.storage.sql.exec(`DELETE FROM ${ALARM_SCHEDULE_TABLE} WHERE kind = ? AND due_at = ?`, kind, dueAt);
  }

  /** Counts one more failure in a row of a kind and answers how many there are now. */
  countFailure(kind: string): number {
    return this.storage.sql
      .exec<{ failures: number }>(
        `INSERT INTO ${ALARM_FAILURES_TABLE} (kind, failures) VALUES (?, 1)
         ON CONFLICT(kind) DO UPDATE SET failures = failures + 1 RETURNING failures`,
        kind,
      )
      .one().failures;
  }

  /** Forgets a kind's failures, once its work succeeded. */
  clearFailures(kind: string): void {
    this.storage.sql.exec(`DELETE FROM ${ALARM_FAILURES_TABLE} WHERE kind = ?`, kind);
  }

  /**
   * Moves a kind that failed to `dueAt`, unless its owner set a time later than `failedAt` meanwhile, or
   * cancelled it. The caller re-arms once afterwards.
   */
  tryAgainAt(kind: string, failedAt: number, dueAt: number): void {
    this.storage.sql.exec(
      `UPDATE ${ALARM_SCHEDULE_TABLE} SET due_at = ? WHERE kind = ? AND due_at <= ?`,
      Math.floor(dueAt),
      kind,
      failedAt,
    );
  }

  /** Sets the alarm of an object that starts with work scheduled and no alarm set. */
  async armIfMissing(): Promise<void> {
    if ((await this.storage.getAlarm()) === null) await this.rearm();
  }

  /** Sets the object's one alarm to the earliest due time, or clears it when nothing is due. */
  async rearm(held?: HeldKinds): Promise<void> {
    const earliest = this.earliest(held);
    const current = await this.storage.getAlarm();
    if (earliest === null) {
      if (current !== null) await this.storage.deleteAlarm();
      return;
    }
    if (current !== earliest) await this.storage.setAlarm(earliest);
  }
}
