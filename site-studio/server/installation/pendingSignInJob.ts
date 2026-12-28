import type { AlarmSchedule } from "../objects/alarmSchedule";
import type { SignInStore } from "./signInStore";

// The pending sign-ins' work in the installation object's alarm (SCRUM-345): a quiet installation has no later
// sign-in whose prune would record a second step that never came, so the alarm does at each pending sign-in's
// expiry. `SignInStore` is the one writer of the rows and their entries; this file holds when the next run is.
//
// - A run records and deletes at most one batch of expired rows, then moves to the earliest expiry left, one
//   already past included, so a long backlog takes several runs, or cancels the kind with none left. A
//   sign-in that completed leaves the run to find nothing.
// - A fault is left to the object, which tries the kind again after a wait.
// - The due time is set in the turn a pending sign-in is written (`wake`). One that cannot be set costs a log
//   line, not the sign-in's answer: the next pending sign-in sets it, and every sign-in's prune records.
// - Rows an earlier build left with no schedule are recorded by the prune, or by this job once it is woken.

/** The job's kind in the object's alarm schedule. */
export const PENDING_SIGN_INS_JOB_KIND = "pending_sign_ins";

export class PendingSignInJob {
  /** The due time the run under way, or the last one, was started for: what `AlarmSchedule.complete` will remove. */
  private firedAt: number | null = null;

  constructor(
    private readonly schedule: AlarmSchedule,
    private readonly signIn: SignInStore,
    /** The time the job reads; a test replaces it. */
    public clock: { now(): number } = { now: () => Date.now() },
  ) {}

  private dueAt(): number | null {
    return this.schedule.entries().find(({ kind }) => kind === PENDING_SIGN_INS_JOB_KIND)?.dueAt ?? null;
  }

  /** Never the time that fired: the object removes the kind after a run if its time is still that one. */
  private setDue(): Promise<void> {
    const next = this.signIn.nextPendingExpiry();
    if (next === null) return this.schedule.cancel(PENDING_SIGN_INS_JOB_KIND);
    const set = this.dueAt();
    // An earlier time already set is kept.
    if (set !== null && set !== this.firedAt && set <= next) return this.schedule.rearm();
    return this.schedule.schedule(PENDING_SIGN_INS_JOB_KIND, next === this.firedAt ? next + 1 : next);
  }

  /** Sets the due time after a pending sign-in was written; call it in the same turn. Never throws. */
  async wake(): Promise<void> {
    try {
      await this.setDue();
    } catch {
      console.log(JSON.stringify({ event: "pending_sign_in_due_failed", object: "installation" }));
    }
  }

  /** The alarm's work; see the header. */
  async run(): Promise<void> {
    this.firedAt = this.dueAt();
    this.signIn.expirePending(this.clock.now());
    await this.setDue();
  }
}
