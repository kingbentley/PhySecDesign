import type { AlarmSchedule } from "../objects/alarmSchedule";
import type { TokenStore } from "./tokenStore";

// The access tokens' work in the installation object's alarm (story 1.19, build 4; D-18, CG-07): records the expiry
// of each token that nothing else ended, and deletes a token 30 days after its end. `TokenStore` is the one writer
// of the rows; this file holds the order of a run and when the next one is.
//
// A run:
// 1. Each token with no recorded end whose expiry is not later than now ends as expired, at its expiry, however
//    late the run.
// 2. Each token whose end is 30 days ago or more is deleted with its chosen projects, one ended in step 1 included.
// 3. The next due time, the earliest of every unrecorded expiry and every end plus 30 days, or none with no token.
//
// - A token is refused, listed and counted as expired from its time on, whether or not a run has recorded it.
// - Each row is a step of its own. One that fails is rolled back and costs a log line and a run in a minute, not the
//   other rows; a fault of the run itself costs the same. A line names the event only, since an error's text may
//   hold a name.
// - `setDue` is called after every operation that may have changed when a token ends, in the same turn. Creating,
//   revoking, a deactivation, the use of a reset link or a recovery code and the agent-access save are all there are.

/** The job's kind in the object's alarm schedule. */
export const ACCESS_TOKENS_JOB_KIND = "access_tokens";
/** From a run in which something failed to the next. */
const HELD_BACK_MS = 60_000;

/** Writes one log line that names the event and nothing of what failed. */
function logEvent(event: "access_token_row_failed" | "access_token_job_failed"): void {
  console.log(JSON.stringify({ event, object: "installation" }));
}

export class TokenJob {
  /** The due time the run under way, or the last one, was started for: what `AlarmSchedule.complete` will remove. */
  private firedAt: number | null = null;

  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly schedule: AlarmSchedule,
    private readonly tokens: TokenStore,
    /** The time the job reads; a test replaces it. */
    public clock: { now(): number } = { now: () => Date.now() },
  ) {}

  private dueAt(): number | null {
    return this.schedule.entries().find(({ kind }) => kind === ACCESS_TOKENS_JOB_KIND)?.dueAt ?? null;
  }

  /**
   * Sets the due time. Never the one that fired: the object removes the kind after a run if its time is still that
   * one, and after the clock was set back the next time could be.
   */
  private moveTo(at: number): Promise<void> {
    return this.schedule.schedule(ACCESS_TOKENS_JOB_KIND, at === this.firedAt ? at + 1 : at);
  }

  /**
   * Sets when the job runs next, after an operation that may have changed a token. While a row that failed waits for
   * its next minute, that time is kept, so that no operation makes it run at once. Call it in the same turn as the
   * operation's step: the time is set before the first await, and the promise only arms the alarm.
   */
  setDue(): Promise<void> {
    const next = this.tokens.nextDue();
    if (next === null) return this.schedule.cancel(ACCESS_TOKENS_JOB_KIND);
    const now = this.clock.now();
    const set = this.dueAt();
    const heldBack = next <= now && set !== null && set !== this.firedAt && set > now && set <= now + HELD_BACK_MS;
    return heldBack ? this.schedule.rearm() : this.moveTo(next);
  }

  /**
   * The alarm's work; see the header. Only a storage that also refuses the last write here lets an error out: the
   * runtime then keeps the kind, which returning would remove with its rows still waiting.
   */
  async run(): Promise<void> {
    this.firedAt = this.dueAt();
    try {
      if (this.work()) await this.setDue();
      else await this.moveTo(this.clock.now() + HELD_BACK_MS);
    } catch {
      logEvent("access_token_job_failed");
      await this.moveTo(this.clock.now() + HELD_BACK_MS);
    }
  }

  /** Steps 1 and 2. Whether every row's work was done. */
  private work(): boolean {
    const now = this.clock.now();
    let done = true;
    const each = (ids: string[], work: (tokenId: string) => void) => {
      for (const id of ids) if (!this.alone(() => work(id))) done = false;
    };
    each(this.tokens.pastExpiry(now), (id) => this.tokens.expire(id, now));
    each(this.tokens.longEnded(now), (id) => this.tokens.remove(id));
    return done;
  }

  /** Does one row's work in a step of its own. Whether it was done; if not, it is rolled back and logged. */
  private alone(work: () => void): boolean {
    try {
      this.storage.transactionSync(work);
      return true;
    } catch {
      logEvent("access_token_row_failed");
      return false;
    }
  }
}
