---
title: 'Story 1.17, spec 4: The job that sends reset messages'
type: 'feature'
created: '2026-12-17'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/wording.md'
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
  5. One step for each, with `recordOutcome` (build 2). Accepted: `acceptedByEmail`, `reset_link_emailed`, the row deleted, and with it the account's other reset rows not started that were made before this send, which it answers. Refused with 429 or 503: the link withdrawn, the row due again 30 seconds after the first refusal and 2 minutes after the second, dropped at the third, or at once if the group's version has changed or the link was cancelled during the send (D-26). The row is no longer marked started while it waits. Any other refusal: the link withdrawn, the row dropped. Unconfirmed: the link kept, `reset_link_emailed` saying it was not confirmed, the row deleted.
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
| Restart before a send; during a send | the object stopped | sent by the next run; not repeated and its link works | N/A |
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

- [ ] Tests first, run failing.
- [ ] The code above.
- [ ] New `server-tests/email-job.test.ts`. Times are set by the injected clock or backdated rows; rows are written far in the future when a test must not be woken. Extend `activity-secrets.test.ts` (the table, an emailed link), `activity-describe.test.mjs`.
- [ ] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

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
