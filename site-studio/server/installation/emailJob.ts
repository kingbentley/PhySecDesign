import type { ActivityLog } from "./activityLog";
import { resetMessage, resetNoticeMessage } from "../email/messages";
import { nothingSent, type EmailMessage, type SendResult } from "../email/sender";
import type { AlarmSchedule } from "../objects/alarmSchedule";
import { EMAILED_RESET_LINK_TTL_MS } from "../../shared/resetLink";
import { WAITING_DUE_MS, type DueRow, type EmailDetails, type EmailDetailsRead, type EmailStore, type EndedNotice, type StartedRow } from "./emailStore";
import { prepareResetLink, type PreparedResetLink, type ResetLinkStore } from "./resetLinkStore";
import type { SettingsStore } from "./settingsStore";
import { USERS_TABLE } from "./setupStore";

// The job that sends the messages nobody waits for (story 1.17, spec 4; D-4, D-6, D-7, D-12, D-13, D-15,
// D-26): the installation object's `email` alarm work, run on the rows of `email_waiting`. `EmailStore`
// is the one writer of those rows; this file holds the order of a run.
//
// A run, each numbered step that writes being its own committed step:
// 1. Rows a run that was cut off had started end as not confirmed, since their message may have gone.
//    Rows 15 minutes old are dropped. With email not working, reset rows are dropped and due notices
//    wait a minute; then, or with no due row, the run goes to step 6 and nothing is decrypted.
// 2. The group's details are read together and the key or password decrypted. If it cannot be, every due row
//    waits a minute, no attempt is counted, and the failure is recorded.
// 3. If the group is still the one read: due rows nobody is to be answered for are dropped, and up to
//    ROWS_PER_RUN are claimed and marked started, a reset row's link stored as its hash.
// 4. The sends, together, outside every step.
// 5. What became of each, in its own step as it ends, so that a stop during a slow send loses no other.
// 6. The next due time, always later than now, or none.
//
// - A row is started before its message is sent, and a started row is never sent again, so no message that
//   may have gone is repeated. What certainly sent nothing (`nothingSent`) withdraws its link and, where its
//   sender says "later", is tried again with a new secret (story 1.18, D-11): over HTTP a 429 or a 503, by SMTP
//   a 4xx reply, a server not reached, or one lost or silent before the message at any point but the sign-in.
// - A run takes as long as its slowest send: 10 seconds over HTTP, 50 by SMTP (story 1.18, D-10). Nothing else
//   is sent by the job meanwhile.
// - A mail server's permanent refusal of the sign-in ends "working" and drops the reset rows that wait
//   (`recordOutcome`; story 1.18, D-25). A reset the same run still has under way is then not tried again; an
//   owner's notice that ends "later" waits as any notice does while email is not working.
// - A reset secret is made in memory here, put in its message and forgotten: never stored, never logged.
// - An owner's notice (spec 6; D-8) that a run ends without an acceptance writes one `reset_notice_not_sent`
//   entry naming the account, whatever ended it: the hour's 100, an account no longer active, 15 minutes,
//   a refusal, the third "later", no confirmation, a stop during its send or its row's fault. So neither
//   using up the hour nor changing the Email group hides an administrator's reset link from Activity. The
//   entry's actor is the issuing administrator, as for a notice's limit entry. An entry that cannot be
//   written costs one log line, never the run.
// - `run` does not throw for anything a message or a row does: the object would count it as a failure of
//   the job and wait up to an hour, longer than a row is kept (`ObjectBase.runDueWork`). A fault costs its
//   row alone, or the run, which comes again in a minute. Its log line names the event only, since an error's
//   text may hold a typed email or a link.

/** The job's kind in the object's alarm schedule. */
export const EMAIL_JOB_KIND = "email";
/** From a run to the next when rows are already due. */
const NEXT_RUN_MS = 1_000;
/** From a run that could do nothing for the rows that are due, or failed, to the next. */
const HELD_BACK_MS = 60_000;
/** The age at which a row is dropped, so that no outage ends in a burst of old messages. */
const ROW_AGE_MAX_MS = 15 * 60_000;
/** The most messages one run sends. */
const ROWS_PER_RUN = 5;
/** The wait after the first and the second result that says "later"; the third ends the row. */
const TRY_AGAIN_MS: readonly number[] = [30_000, 120_000];

/** A message claimed and started in step 3. */
interface Sending {
  row: DueRow;
  message: EmailMessage;
  /** The reset link stored for it; null for a notice. */
  linkId: string | null;
  startedAt: number;
  /** The highest row id there was then: a later row was asked for after this send. */
  lastId: number;
  /** The "working" mark then (story 1.18, D-25). */
  mark: number | null;
}

/** Writes one log line that names the event and nothing of what failed. */
function logEvent(event: "email_row_failed" | "email_job_failed"): void {
  console.log(JSON.stringify({ event, object: "installation" }));
}

/** The first row of each account, in the order given. */
function oneForEachAccount(due: DueRow[]): DueRow[] {
  const accounts = new Set<string>();
  return due.filter(({ accountId }) => {
    if (accounts.has(accountId)) return false;
    accounts.add(accountId);
    return true;
  });
}

export class EmailJob {
  /** The due time the run under way, or the last one, was started for: what `complete` will remove. */
  private firedAt: number | null = null;

  /** `deploymentKey` reads the object's `env`, which this job alone may do (D-4). */
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly schedule: AlarmSchedule,
    private readonly email: EmailStore,
    private readonly resetLinks: ResetLinkStore,
    private readonly settings: SettingsStore,
    private readonly activityLog: ActivityLog,
    private readonly deploymentKey: () => string | null | undefined,
  ) {}

  private now(): number {
    return this.email.outside.clock.now();
  }

  private dueAt(): number | null {
    return this.schedule.entries().find(({ kind }) => kind === EMAIL_JOB_KIND)?.dueAt ?? null;
  }

  /**
   * Sets the due time. Never the one that fired: the object removes the kind after a run if its time is
   * still that one (`AlarmSchedule.complete`), and after the clock was set back a new time could be.
   */
  private moveTo(at: number): Promise<void> {
    return this.schedule.schedule(EMAIL_JOB_KIND, Math.floor(at) === this.firedAt ? at + 1 : at);
  }

  /**
   * Wakes the job for a row just written: in 2 seconds, unless it runs sooner anyway. A due time that has
   * passed is replaced, since the run it belongs to may have read the rows already. Call it in the same
   * turn as the row's write: the time is set before the first await, and the promise only arms the alarm.
   */
  wake(): Promise<void> {
    const now = this.now();
    const set = this.dueAt();
    return set !== null && set > now && set <= now + WAITING_DUE_MS ? this.schedule.rearm() : this.moveTo(now + WAITING_DUE_MS);
  }

  /**
   * The alarm's work; see the header. Only a storage that also refuses the last write here lets an error
   * out: the object then keeps the kind and tries it again after a wait, where returning would remove it
   * with its rows still waiting.
   */
  async run(): Promise<void> {
    this.firedAt = this.dueAt();
    try {
      await this.sendDue();
      await this.next();
    } catch {
      logEvent("email_job_failed");
      await this.moveTo(this.now() + HELD_BACK_MS);
    }
  }

  /** Steps 1 to 5. */
  private async sendDue(): Promise<void> {
    if (!this.tidy()) return;
    const read = await this.email.readDetails(this.deploymentKey());
    if (read === null || "refusal" in read.attempt) {
      this.notPrepared(read);
      return;
    }
    const details = read.attempt.value;
    const links = await Promise.all(Array.from({ length: ROWS_PER_RUN }, () => prepareResetLink()));
    // Waits for every send and its step, also when one of them fails: nothing of a run outlives it.
    const ended = await Promise.allSettled(this.start(details, links).map((sending) => this.deliver(details, sending)));
    const failed = ended.find((one) => one.status === "rejected");
    if (failed) throw failed.reason;
  }

  /** Step 6. Synchronous but for the alarm, so a row written after it finds its own wake-up kept. */
  private next(): Promise<void> {
    const due = this.email.nextWaitingDue();
    if (due === null) return this.schedule.cancel(EMAIL_JOB_KIND);
    const now = this.now();
    return this.moveTo(due > now ? due : now + NEXT_RUN_MS);
  }

  /** Step 1: whether a row is due for the steps after it. */
  private tidy(): boolean {
    return this.storage.transactionSync(() => {
      const now = this.now();
      for (const row of this.email.startedWaiting()) {
        this.alone(
          () => {
            this.endCutOff(row, now);
          },
          () => {
            this.email.dropWaiting(row.id);
            if (row.kind === "reset_notice") this.noticeNotSent(row, now);
          },
        );
      }
      for (const notice of this.email.dropAged(now - ROW_AGE_MAX_MS)) this.noticeNotSent(notice, now);
      if (this.email.workingAt()) {
        // Rows nobody is to be answered for never need the key, nor its failure recorded for them.
        for (const notice of this.email.dropUnanswerable(now)) this.noticeNotSent(notice, now);
        return this.email.anyDue(now);
      }
      this.email.dropResetRows();
      this.email.holdBackDue(now, now + HELD_BACK_MS);
      return false;
    });
  }

  /** A row whose run was cut off during its send: the link is kept, since the message may have arrived. */
  private endCutOff(row: StartedRow, now: number): void {
    this.email.recordOutcome(row.version, row.kind, { outcome: "unconfirmed", status: null, later: false }, now, null);
    if (row.kind === "reset") this.logEmailed(row.accountId, row.address, row.startedAt, false, now);
    else this.noticeNotSent(row, now);
    this.email.dropWaiting(row.id);
  }

  /** Step 2, when the key cannot be read (D-12). No attempt is counted, so the rows' age ends them. */
  private notPrepared(read: EmailDetailsRead | null): void {
    this.storage.transactionSync(() => {
      const now = this.now();
      this.email.holdBackDue(now, now + HELD_BACK_MS);
      this.email.recordOutcome(read?.version ?? this.email.group().version, "reset", { outcome: "not_prepared" }, now, null);
    });
  }

  /** Step 3: the messages to send. None when the group is not the one `details` were read from (D-13). */
  private start(details: EmailDetails, links: PreparedResetLink[]): Sending[] {
    return this.storage.transactionSync(() => {
      if (!this.email.workingAt(details.version)) return [];
      const now = this.now();
      for (const notice of this.email.dropUnanswerable(now)) this.noticeNotSent(notice, now);
      const then = { startedAt: now, lastId: this.email.lastWaitingId(), mark: this.email.workingMark() };
      const taken = oneForEachAccount(this.email.dueWaiting(now)).slice(0, ROWS_PER_RUN);
      const sends = taken.map((row, index) =>
        this.alone(
          () => {
            const link = links.at(index);
            // One is prepared for each row a run may take; a row without one is a fault of its own.
            if (!link) throw new Error("No reset link was prepared for a row.");
            return this.startRow(row, link, details, then);
          },
          () => {
            this.email.dropWaiting(row.id);
            if (row.kind === "reset_notice") this.noticeNotSent(row, now);
          },
        ),
      );
      return sends.filter((sending) => sending !== null);
    });
  }

  /** One row's part of step 3. Null when a limit drops it. A row trying again is counted already (D-6). */
  private startRow(row: DueRow, link: PreparedResetLink, details: EmailDetails, then: Pick<Sending, "startedAt" | "lastId" | "mark">): Sending | null {
    const now = then.startedAt;
    const limit = row.claimed ? null : this.limitReached(row, now);
    if (limit !== null) {
      this.logLimit(limit, row, now);
      this.email.dropWaiting(row.id);
      if (row.kind === "reset_notice") this.noticeNotSent(row, now);
      return null;
    }
    const { installationName, publicAddress } = this.settings.read().installation;
    const parties = { installation: installationName, sender: details.sender, recipient: row.email, name: row.name };
    if (row.kind === "reset_notice") {
      // The notice names the administrator who issued the link; one without that name is a fault of its row.
      if (!row.issuerName) throw new Error("An owner's notice has no issuer's name.");
      this.email.startWaiting(row, details.version, null, now);
      return { row, message: resetNoticeMessage({ ...parties, administrator: row.issuerName }), linkId: null, ...then };
    }
    // `dueWaiting` found the account active in this step; its earlier links stay until acceptance (D-7).
    this.resetLinks.issueByEmail(row.accountId, now, link);
    this.email.startWaiting(row, details.version, link.linkId, now);
    // On the stored address, as it is now (CA-57), never a request's.
    const message = resetMessage({ ...parties, link: `${publicAddress.replace(/\/+$/, "")}/reset#${link.secret}` });
    return { row, message, linkId: link.linkId, ...then };
  }

  /** The limit the row's message is over, or null with the message counted (D-6). */
  private limitReached(row: DueRow, now: number): "account" | "installation" | null {
    if (row.kind === "reset" && this.email.resetLimitReached(row.accountId, now)) return "account";
    return this.email.claim(row.kind, row.accountId, now) ? null : "installation";
  }

  /** Logs a limit reached, at most once an hour for each account and for the installation (D-15). */
  private logLimit(limit: "account" | "installation", row: DueRow, now: number): void {
    if (!this.email.noteLimit(limit, now, limit === "account" ? row.accountId : undefined)) return;
    if (row.kind === "reset_notice") {
      // The administrator whose issue made the notice, as the test message's entry names its sender.
      this.activityLog.append({ kind: "email_limit_reached", actor: this.issuerOf(row), detail: { limit, viaAdministration: true } }, now);
      return;
    }
    const subject = limit === "account" ? { id: row.accountId, name: row.name, email: row.email } : null;
    this.activityLog.append({ kind: "email_limit_reached", actor: { kind: "network" }, networkAddress: row.address, subject, detail: { limit } }, now);
  }

  /** Steps 4 and 5 for one message. */
  private async deliver(details: EmailDetails, sending: Sending): Promise<void> {
    let result: SendResult;
    try {
      result = await this.email.deliver(details, sending.message);
    } catch {
      // The message may have gone; the throw is a fault here, not the service's answer.
      logEvent("email_row_failed");
      result = { outcome: "unconfirmed", status: null, later: false };
    }
    const now = this.now();
    this.alone(
      () => {
        this.record(details.version, sending, result, now);
      },
      () =>
        this.storage.transactionSync(() => {
          if (nothingSent(result) && sending.linkId !== null) this.resetLinks.withdraw(sending.linkId);
          this.email.dropWaiting(sending.row.id);
          if (sending.row.kind === "reset_notice" && result.outcome !== "accepted") this.noticeNotSent(sending.row, now);
        }),
    );
  }

  /** Step 5: what became of one message. */
  private record(version: number, sending: Sending, result: SendResult, now: number): void {
    const { row, linkId, startedAt, lastId, mark } = sending;
    this.email.recordOutcome(version, row.kind, result, now, mark);
    if (nothingSent(result)) {
      const wait = result.later ? TRY_AGAIN_MS[row.attempts] : undefined;
      // Asked before the link goes. An owner's notice has none, and outlives a change of the group (D-13).
      const overtaken = linkId !== null && !(this.email.workingAt(version) && this.resetLinks.isLive(linkId, now));
      if (linkId !== null) this.resetLinks.withdraw(linkId);
      if (wait === undefined || overtaken) {
        this.email.dropWaiting(row.id);
        if (row.kind === "reset_notice") this.noticeNotSent(row, now);
      } else this.email.tryAgain(row.id, now + wait);
      return;
    }
    if (linkId !== null) {
      let issuedLinkCancelled = false;
      if (result.outcome === "accepted") {
        issuedLinkCancelled = this.resetLinks.acceptedByEmail(linkId, now);
        this.email.dropAnswered(row.accountId, row.email, lastId);
      }
      this.logEmailed(row.accountId, row.address, startedAt, result.outcome === "accepted", now, issuedLinkCancelled);
    } else if (result.outcome !== "accepted") this.noticeNotSent(row, now);
    this.email.dropWaiting(row.id);
  }

  /**
   * The entry of a reset link that was sent, or may have been (D-15): never the link. `issuedLinkCancelled`:
   * its acceptance cancelled an administrator's unused link (D-33), which the detail holds only when it did.
   */
  private logEmailed(accountId: string, address: string | null, startedAt: number, confirmed: boolean, now: number, issuedLinkCancelled = false): void {
    const expiresAt = new Date(startedAt + EMAILED_RESET_LINK_TTL_MS).toISOString();
    const detail = { expiresAt, confirmed, ...(issuedLinkCancelled ? { issuedLinkCancelled: true as const } : {}) };
    this.activityLog.append({ kind: "reset_link_emailed", actor: { kind: "network" }, networkAddress: address, subject: this.account(accountId), detail }, now);
  }

  /**
   * The entry of an owner's notice ended without an acceptance (spec 6; D-8, D-15): the account as its
   * subject, the issuing administrator as the actor, by the name stored with the notice, or their own now if
   * none was. Its own step within the caller's, so an entry that cannot be written (a faulty row naming no
   * account) costs one log line and nothing else.
   */
  private noticeNotSent(notice: EndedNotice, now: number): void {
    try {
      this.storage.transactionSync(() =>
        this.activityLog.append(
          { kind: "reset_notice_not_sent", actor: this.issuerOf(notice), subject: this.account(notice.accountId), detail: { viaAdministration: true } },
          now,
        ),
      );
    } catch {
      logEvent("email_row_failed");
    }
  }

  /** The administrator whose issue made a notice, as an entry's actor: by the name stored with the notice, else their own now. */
  private issuerOf(notice: Pick<EndedNotice, "issuerId" | "issuerName">): { kind: "account"; id: string; name: string; email: string; via: null } {
    const issuer = this.account(notice.issuerId);
    return { kind: "account", ...issuer, name: notice.issuerName || issuer.name, via: null };
  }

  /** An account as stored now. Accounts are never deleted. */
  private account(accountId: string | null): { id: string; name: string; email: string } {
    return this.storage.sql.exec<{ id: string; name: string; email: string }>(`SELECT id, name, email FROM ${USERS_TABLE} WHERE id = ?`, accountId).one();
  }

  /**
   * Does one row's work so that its failure is its own: the work is rolled back, `drop` ends the row, and
   * null is answered. Within a step it is a part of it; outside one it is a step.
   */
  private alone<T>(work: () => T, drop: () => void): T | null {
    try {
      return this.storage.transactionSync(work);
    } catch {
      logEvent("email_row_failed");
      drop();
      return null;
    }
  }
}
