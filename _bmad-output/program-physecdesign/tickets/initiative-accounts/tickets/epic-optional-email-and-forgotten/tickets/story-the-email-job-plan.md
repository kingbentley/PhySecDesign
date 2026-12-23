---
ticket: 4
title: 'Story 1.17, spec 4: The job that sends reset messages'
type: 'feature'
created: '2026-12-17'
status: 'done'
route: 'dispatch'
baseline_revision: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/wording.md'
---

> **Touches secrets and access rules: build with an Opus implementer. Owns criteria 5, 7, 8, 11a, 14, 19a and 24.**
> **Frozen 2026-12-17 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** The installation object has no job, and nothing can send a reset link.

**Approach:** The object's first alarm work, run on waiting rows that this build's tests write. No route writes one yet. Builds to D-4, D-6 (the 3 and the 100), D-7, D-12, D-13, D-15, D-26.

## Boundaries & Constraints

**Always:**
- `email_waiting` (id, kind, email or account id, issuer id and name, address key, made, due, attempts, started, claimed; and, once started, the link id, the account id and the group's version). A new row's own `due` is `made` + 2 seconds, so a run already under way does not take it early. New `server/installation/emailJob.ts`, registered as alarm kind `email` in the constructor.
- The wake-up (`wake`): the `email` due time becomes now + 2 seconds, unless one is set that is still in the future and earlier. A past due time is always replaced, and a later one (another row's next try) never holds a new row back. `runDueWork` removes a kind after its handler returns unless its time was moved, so keeping a past time would lose a row written late in a run.
- A run. Each numbered step that writes is its own committed step:
  1. Rows already marked started, left by a run that was cut off, end as unconfirmed, with the link, account and version they stored. Rows over 15 minutes old are dropped. With email not working, reset rows not started are dropped, due notices move to now + 60 seconds, and the run goes to step 6: nothing is decrypted or sent.
  2. The group's version, service, sender and encrypted key are read together, and the key is decrypted with the deployment key from the object's `env`, through `KeyGuard`. If it cannot be (either refusal, or a null answer), every due row moves to now + 60 seconds, no attempt is counted, and the failure is recorded.
  3. First the version again: if the group changed since step 2, or email no longer works, nothing is claimed and the run goes to step 6. Every due reset row whose email has no active account is deleted at once. Of an account's due reset rows one is kept, the one that already holds a claim, otherwise the oldest; the others are dropped, since one message answers them. Then up to 5 rows are taken: notices first, then by due time and id, at most one for an account. A reset row behind its account's notice is not dropped: it waits for the next run. Each row's part of this step rolls back alone. For each: the 3 an hour, the 100 an hour, the claim, the started mark and the link's hash. A row being tried again keeps its claim and is not limited again. Secrets are made before the step.
  4. The sends, together.
  5. One step for each, with `recordOutcome` (build 2). Accepted: `acceptedByEmail`, `reset_link_emailed`, the row deleted, and with it the account's other reset rows not started that were made before this send, which it answers. Refused with 429 or 503: the link withdrawn, the row due again 30 seconds after the first refusal and 2 minutes after the second, dropped at the third, or, for a reset row, at once if the group's version has changed or the link was cancelled during the send (D-26; a notice stays, D-13 as read after this build). The row is no longer marked started while it waits. Any other refusal: the link withdrawn, the row dropped. Unconfirmed: the link kept, `reset_link_emailed` saying it was not confirmed, the row deleted.
  6. If any row is left, the next due time, always later than now: 1 second on when rows are already due. This is the last synchronous act.
- An unexpected error in one row's step 3 or 5 is caught: that row is dropped, its link withdrawn if nothing was sent, and one log line names the event only. Any other error in a run: one log line, the due time set to now + 60 seconds, and the handler returns. It never throws, and never returns with rows left and no later due time.
- The message's address starts with `settings.public_address`, read in step 3.
- `settingsEmail`'s changing save (build 1) also deletes every waiting reset row that is not started. A started one stays, so that its outcome is still recorded after a restart.
- Entries: `reset_link_emailed` with the account as subject and the asking network address as actor; `email_limit_reached` for `account` and `installation`, at most one an hour for each.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Keep a secret or a link in a waiting row; log a typed email; hold a step open across a send.
- Repeat a send that may have been delivered.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| A message to an active account (5) | a row with a known email | one message to the stored email | N/A |
| Unknown, deactivated, invited only | a row each | deleted; nothing sent | N/A |
| Public address (7) | the row made under a forged host | the link starts with the stored address | N/A |
| Secret (8) | a run | 43 characters; only its hash in `password_resets`; no table holds it before, during or after | N/A |
| Two rows for one account | due together | one message; its link works | N/A |
| An administrator issues during the send (11a) | the service accepts afterwards | the administrator's link works | N/A |
| Earlier administrator's link (11a) | live; the service accepts, refuses, or does not confirm | cancelled; works; works | N/A |
| Fourth in an hour (19a) | 4 rows, one after another | 3 messages; one entry naming the account; allowed again as the first is an hour old | N/A |
| 429 or 503 | twice, then 200 | three tries at their times, each a new secret; one live link; one claim | N/A |
| 400; 502 | each | dropped, link withdrawn; not repeated, link kept | N/A |
| Two hundred rows with no account, one real, one notice | all due | the notice and the real one go in the first run | N/A |
| A notice and a reset for one account | due together | the notice, then the reset message in the next run | N/A |
| A row trying again, and a newer one | both due; 3 already claimed, one of them by the older row | the older row is sent; no limit entry | N/A |
| A newer request answered first | the older waits 30 seconds; the newer is accepted | one message; its link still works after 30 seconds | N/A |
| Six due rows | six accounts | five, then the sixth in the next run, with no other request | N/A |
| A new row while another waits 2 minutes for its next try | `wake` | the new row is sent after 2 seconds | N/A |
| Row written after the last step and before the kind is removed | `wake` called between them | the row is sent | N/A |
| Restart before the started marker commits | the object stopped | still waiting: sent by the next run, if still within its 15 minutes | N/A |
| Restart after the started marker commits, before the outcome is recorded | the object stopped, whether or not the request had left | never sent again: recorded as not confirmed; a reset message's link works | N/A |
| Service key unreadable | `env` missing, different; a damaged ciphertext | tried every 60 seconds, no attempt counted, dropped at 15 minutes; the last failure says so; no tight loop | N/A |
| One row of two throws | a fault put in its step | the other is sent and recorded | N/A |
| Group changed; email off; address changed while waiting | each | reset rows gone; gone; the new address in the link | N/A |
| Group changed while the key is decrypted | another service, or off | nothing claimed or sent with either set of details | N/A |
| Group changed during a send, then a restart | the row was started | its link works, and its entry says not confirmed | N/A |
| A notice waiting, email not working | 5 minutes | one run a minute, nothing sent, no false last failure | N/A |
| An error outside any row's step | a fault in steps 1, 2 or 6 | tried again after 60 seconds; no row stalls | N/A |
| Email change or deactivation before and during a send | each | nothing sent; or the sent link refused | reset_link_cancelled |
| Link cancelled during the send (D-26) | an administrator issues; the service then answers 429, or 503 | not tried again; the administrator's link works after 30 seconds and 2 minutes | N/A |
| Hundred in the hour | a due row | dropped; one entry | N/A |

## Code Map

`server/installation/emailStore.ts`, new `server/installation/emailJob.ts`, `Installation.ts`, `server/objects/ObjectBase.ts` (131–158) and `alarmSchedule.ts` (used, unchanged), `server/installation/activityLog.ts` (actor input 112), `shared/activity.ts`.

## Tasks & Acceptance

- [x] Tests first, run failing.
- [x] The code above.
- [x] New `server-tests/email-job.test.ts`. Times are set by the injected clock or backdated rows; rows are written far in the future when a test must not be woken. Extend `activity-secrets.test.ts` (the table, an emailed link), `activity-describe.test.mjs`.
- [x] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 1 (2026-12-17)

- Decrypt the key only through `secretAssociatedData("email_service_key", service)`, with the service read together with the key and the version (D-13, D-27).
- `last_failure` is JSON in the shape of `emailFailure` (`shared/email.ts`), written with `last_failure_at`.

## Notes from build 2 (2026-12-17)

- Send through `emailStore.ts`: `readDetails` before the deciding step, `detailsAt` and `claim` in it, `deliver` outside every step, then `recordOutcome`. Add your kinds to `EmailSendKind`. `detailsAt` answers a key refusal instead of throwing it, so record `not_prepared` and let the step commit before refusing.
- `noteLimit` takes the limit's name only, and `email_limit_reached` already has all four limits. D-15 needs one note for each account or network address: give it a key for each.
- `server/email/messages.ts` already has all four messages of `wording.md`.
- A 2xx other than 200 is `unconfirmed` (D-3 as amended), so its link stays valid and it is not sent again.
- Two sends at one version are recorded in the order they finish, so a slow old failure can follow a newer success. With five sent at once, decide whether that is right for the last failure, and say so in the record.

## Notes from build 3 (2026-12-17)

- `withdraw` deletes the row in any state and answers nothing. D-26 forbids another try when the link was cancelled during the send, so read the link's state before withdrawing it, in the same step.
- `issueByEmail` does not check the account. Check that it is active in the same step: a link stored for a deactivated account would work if the account were reactivated within the hour.
- `issueByEmail` also prunes up to 20 expired rows. `acceptedByEmail` and `withdraw` do nothing for a link id that is not an emailed link's.

## Notes settled by this build's session before the code (2026-12-17)

Design within the rules above; where a line here and a rule above differ, the rule wins and the difference is reported.

- **Who writes the table.** `emailStore.ts` is the only writer of `email_waiting` (SPEC, "One writer per table"); `emailJob.ts` holds the run's order and calls it. Kinds: `reset` and `reset_notice`. The row's id is `INTEGER PRIMARY KEY AUTOINCREMENT`, so an id is never used twice.
- **"Made before this send"** (step 5, accepted) is decided by id, never by a time: an account's other rows are answered when their id is at most the highest id that existed in step 3. A clock set back then never drops a request made during the send.
- **A row's account.** A row trying again keeps the account its claim was made for. If its typed email now belongs to another account, or to none that is active, the row is deleted like one with no account. A due notice whose account is not active is deleted before rows are taken, in the same way (build 6 adds its entry).
- **`wake`.** Synchronous in its write; its promise only re-arms the alarm. At step 6, with no row left, the job removes its own kind with `schedule.cancel` instead of leaving it to `complete`; with rows left it sets a due time that is later than now and is not the stored one. So `complete`, which compares with the time that fired, can never remove a time set by a `wake`, even after the clock was set back by the same number of milliseconds.
- **No due row:** nothing is decrypted, and no failure is recorded.
- **The sends start together and each outcome is recorded in its own step as that send ends,** not after the slowest. A stop during one slow send then leaves the other four recorded. A `deliver` that throws is `unconfirmed`. Nothing of a run continues after the handler returned: every send and its step is waited for, also when one of them fails.
- **The last failure** therefore follows the order in which the service answered, with the clock read at each answer: the Settings line says "the last message failed on" and goes "when a later message is accepted".
- **The limit note's key** (D-15) is `account:‹account id›`; `installation` keeps its bare name. Build 5 uses the same form for an address.
- **A network actor in `append`** is allowed only for `reset_link_emailed` and `email_limit_reached`, and only with a network address, so `activity-log.test.ts` ("a network actor" on a rename is refused) stays as it is.
- **A notice over the 100 an hour:** the limit's entry names the issuer as its actor, as the test message's does.
- **`reset_link_emailed`'s detail:** the expiry, and whether the service confirmed it. For a row ended in step 1 the expiry is its start plus the link's hour.
- **Step 1, one started row that cannot be recorded** is dropped alone (its own rollback), so it cannot stop every later run.
- **`env.DEPLOYMENT_KEY`** is read once in each run, through a function the job is given at construction; a test reads every file under `server/` and fails if another place in the object reads it.
- A row over 15 minutes old is dropped by its `made` time. After a clock set back it waits until the clock has passed it; that is the machine-clock limit already proposed for Epic 2, not changed here.

## Review Triage Log

Five reviewers, each on Opus 5.5 (`opus`) at medium effort: blind hunter (BH), edge case hunter (EC), verification gap (VG), an attacker of the job (AT), a reader of time and order (TO). Verdicts are this session's, after reading the code each finding cites.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| 1 | VG, BH-14: an accepted send's `dropAnswered` arm for an unclaimed, not-yet-due row of the same email has no test | medium | patch | Removing `OR (account_id IS NULL AND email = ?)` leaves every test passing; a second message would follow. Test added. |
| 2 | VG: no test of a cut-off `reset_notice` | low | rejected (note for build 6) | Code is right today (`endCutOff` adds no entry for a notice); no route writes notices until build 6, which adds the notice's entry and its tests. |
| 3 | BH, AT-1: typed email matched byte for byte | low | rejected (note for build 5) | No message is ever misdirected: a different casing matches no account and is dropped. Build 5 writes the rows and must store the email as accounts store it. |
| 4 | BH, EC: rows with no account count as due in step 1, so they unlock decryption and, with an unreadable key, wait up to 15 minutes while a `not_prepared` failure is recorded each minute | medium | patch | `tidy` returns `anyDue`, which has no account join; `holdBackDue` keeps them. `dropUnanswerable` now also runs in step 1. |
| 5 | BH, AT: a failed step-5 record for an accepted send loses its entry and D-7's cancelling | low | rejected | The spec's rule for a row's fault ("that row is dropped… one log line") is what runs; storage faults only; the fix adds a second recording path. |
| 6 | BH: `deliver`'s catch writes no log line | low | patch | A thrown send looked like an ordinary unconfirmed one. One `email_row_failed` line added. |
| 7 | BH, EC, TO-2: the catch path's 60 seconds replaces a newer 2-second wake-up | low | rejected | Spec allows it ("the due time set to now + 60 seconds"); only on a failing run; nothing lost. |
| 8 | BH: the 2 seconds defined twice | low | patch | `WAKE_MS` and `WAITING_DUE_MS` must stay equal; one constant now. |
| 9 | BH: `notPrepared` records under kind `reset`; a null read stamps a false failure | false | rejected | `recordOutcome` uses the kind only for an acceptance; `readDetails` reads the row before its first await, in the same turn as step 1, so null means the saved key or sender is gone while email is marked working: a true failure. |
| 10 | BH, AT-4: `issuerName ?? ""`; a dropped notice names no account | low | rejected (note for build 6) | Notices are written from build 6, which adds `reset_notice_not_sent` on every path. |
| 11 | BH: the job reads `users` with its own SQL | false | rejected | A read, not a write; the one-writer rule holds. |
| 12 | BH: no build record | false | rejected | Written at the present step, below. |
| 13 | BH: `EmailSendKind` comment stale | low | patch | Direct correction. |
| 14 | BH: five links prepared every run | low | rejected | Negligible; the spec makes secrets before the step. |
| 15 | BH: tests reach private members | low | rejected | The earlier alarm tests do the same; no named harm. |
| 16 | EC: a reset row with an empty address | low | rejected (note for build 5) | No route writes rows; build 5's writer must always give the address key. |
| 17 | TO-1: a cut-off send's failure dated at the next run can sit over a later success | low | rejected (proposed deferred line) | Needs a stop during a send and another accepted message before the alarm's retry, seconds apart. |
| 18 | TO-3: D-26 tested only with an administrator's issue | low | patch | Deactivation during the send then 429 added. |
| 19 | TO-4: `moveTo` compares before the time is floored | low | patch | Direct correction. |
| 20 | TO-5: build 5 must await `wake` before replying | — | note for build 5 | Not a fault of this build. |
| 21 | AT-1 (kinds): a row of a kind this build does not know, left by a later build and a rollback, takes the reset path | medium | patch | `ROW_ACCOUNT`'s `ELSE` and `dueWaiting` take any kind; rollbacks are allowed (AD-20). The queries are limited to the two kinds. |
| 22 | AT-2: the D-4 test only greps `DEPLOYMENT_KEY` | low | patch | `this.env` is now also asserted to occur on one line of the object's files. |

## Build Record (2026-12-17)

- **Base:** `d35a70f` on `story/1.17` (the frontmatter's `baseline_commit` names the spec's own base).
- **Decided here (D-15, build 2's note):**
  - The limit note's key is `account:‹account id›`; `installation` keeps its bare name.
  - Five sends start together, and each outcome is recorded in its own step as its answer arrives, with the clock read then. The last failure therefore follows the order the service answered in, which is what the Settings line means ("the last message failed on"); a slow old failure can follow a newer success.
- **Smallest addition to `resetLinkStore.ts`:** `isLive(linkId, now)`, read in step 5 before `withdraw` (D-26).
- **Where the spec's text and the build differ:**
  - A `reset_notice` refused with 429 or 503 after the group's version changed is tried again, not dropped: D-13 says owners' notices stay and go out if email works again within 15 minutes. Build 6 confirms.
  - `wording.md`'s Detail for `reset_link_emailed` and for the account's limit entry has no "Account: …" sentence; none was added. The account is the entry's subject.
- **Orchestrator's verdicts (2026-12-17; Claude, accepted on Kevin's instruction):**
  - The notice tried again after the group changed: accepted, as D-13 reads ("Owners' notices stay"); recorded under D-13. Step 5's "dropped at once if the group's version has changed" applies to a reset row.
  - No "Account: …" sentence: right as built. `wording.md` (D-16, Kevin's) gives the Detail exactly, and the entry's subject shows the account.
  - Findings 5 and 17: accepted as limits 22 and 21 of `decisions.md`.
  - The sweep tests that time out under the full run: build 5 gives them a longer timeout (its notes).
  - Every other rejection in the log above: agreed after reading the code.
- **Existing tests changed:**
  - `activity-secrets.test.ts`: `email_waiting` classified; a flow added where the job emails a link and drops a row with an unknown email; the typed email, the emailed link and its secret added to the searched values; `reset_link_emailed` added to the expected kinds. Reason: every table must be classified, and the spec asks for the emailed link.
  - `tests/activity-describe.test.mjs`: two describe cases, "all 34 kinds" becomes 35 (an exact list), the group's kinds gain the new one, and one detail-schema test. Reason: a new kind.
  - No assertion was weakened; `activity-log.test.ts` ("a network actor" on a rename is refused) is unchanged and passes.
- **Checks on the final tree:** `npm run typecheck` passed; `npm test` 1,285 of 1,285; `npm run build` passed; `server-tests/email-job.test.ts` 69 of 69 three times; `npm run test:server` 1,689 of 1,691. The two failures are 5-second timeouts in existing sweep tests (`signin-store.test.ts` "is changed only by completeSignIn…", `two-step-store.test.ts` "change the two-step tables only…"). They pass when their files run alone (79 of 79), and the two-step one also timed out once on an extract of `d35a70f` (5,814 ms). Browser tests were not run: no screen changed.
- **Notes for later builds:**
  - Build 5: store the typed email as accounts store it, since rows match byte for byte. Always give the address key. Await `wake()` before replying. Cancel waiting rows when an administrator issues a link (D-26's 30-second wait).
  - Build 6: write `reset_notice_not_sent` on every path where a notice is dropped: over the 100, account not active, 15 minutes old, refused, or cut off. Make the issuer's name required for a notice.
