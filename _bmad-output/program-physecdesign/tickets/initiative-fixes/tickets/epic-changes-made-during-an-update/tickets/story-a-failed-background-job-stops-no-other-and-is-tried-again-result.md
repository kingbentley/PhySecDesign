---
title: "A failed background job stops no other and is tried again"
ticket: 4
status: built
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "1f8df288f70dd0ae6eba66c3bb48e548f38988da"
---

# A failed background job stops no other and is tried again: result

Paths are under `site-studio/`. No page, `emailJob.ts`, `tokenJob.ts` or data-format version changed.

## What was built

- `server/objects/ObjectBase.ts`: a job that throws is caught by itself. The other due jobs run, and the alarm is always set again. The failure is counted, logged as `alarm_work_failed` with the kind and the count, and the job waits 1 minute, doubling up to 1 hour. A store that starts with jobs recorded and no alarm set sets it before it handles anything.
- `server/objects/alarmSchedule.ts`: a second table, `_alarm_failures` (kind, failures), made when a store starts. `_alarm_schedule` is unchanged.
- `server-tests/selfhost-jobs.mjs` with `selfhost-jobs-store.ts`: the self-hosted check, `npm run smoke:selfhost-jobs`. It needs no build and is not in CI, because it takes over three minutes.
- `deferred-work.md`: the entry about a failed set of the email job's alarm has a dated update.

## Verification & AC Proof

Tests are in `server-tests/alarm.test.ts` unless another file is named.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-14 | `server/objects/ObjectBase.ts:174` | `:165`: two of three jobs due throw, one before and one after an `await` | Pass |
| E01-REQ-15, eight failures | `server/objects/alarmSchedule.ts:16`, `ObjectBase.ts:196` | `:183`; `:199` (counted from the end of a long run) | Pass |
| E01-REQ-15, owner's time after a failure | `alarmSchedule.ts:113` | `:215` | Pass |
| E01-REQ-15, owner's time during the run | `alarmSchedule.ts:113` | `:229`: 1 ms later, two hours later, now, the time that fired, long past, cancelled | Pass |
| E01-REQ-16 | `ObjectBase.ts:182` | `:253`, with and without its own next time | Pass |
| E01-REQ-17 | `alarmSchedule.ts:29` | `:278` | Pass |
| E01-REQ-18, no alarm set | `ObjectBase.ts:78` | `:359`; `:383` (a fault there does not stop the store from starting) | Pass |
| E01-REQ-18, started by its own alarm | `ObjectBase.ts:86` | `:392`: the runtime fires the alarm on a store that is not running | Pass |
| E01-REQ-18, alarm set, or no job | `alarmSchedule.ts:123` | `:369` | Pass |
| E01-REQ-19 | `ObjectBase.ts:203` | `:289` | Pass |
| INV-3 | `ObjectBase.ts:203` | `:289`, every console method read; the self-hosted check reads both output streams | Pass |
| E01-REQ-20, storage of the build before | `alarmSchedule.ts:29` | `alarm-earlier-build.test.ts:28` | Pass |
| E01-REQ-20, read by the build before | `alarmSchedule.ts:29` | `alarm-earlier-build.test.ts:69`, that build's statements written out | Pass |
| Must not change: the two jobs | not touched | `email-job.test.ts`, `access-tokens-ending.test.ts`, unchanged, in the whole suite | Pass |
| Must not change: data format that does not match | `ObjectBase.ts:158` | `:57` (unchanged), `:304` (nothing run, counted or moved, also after a start) | Pass |
| Must not change: no handler | `ObjectBase.ts:171` | `:102` (unchanged) | Pass |
| A failure that cannot be stored | `ObjectBase.ts:196`, `:210` | `:319`, `:337` | Pass |
| Verify, self-hosted | the same | `npm run smoke:selfhost-jobs` | Pass, times below |

### Times under `workerd` 1.20261117.1 (Windows, x64)

| What | First run | Run on the final code |
| --- | --- | --- |
| The job that always fails, after it was due | 0.017 s | 0.016 s |
| The job due 0.5 s later, after it was due | 0.008 s | 0.006 s |
| First new try, after the first failure | 60.018 s | 60.016 s |
| Second new try, after the second failure | 120.014 s | 120.016 s |
| Next try set, after the third failure | 240.000 s | 240.000 s |

Nothing called the store while it waited. It was started 3 times for its 4 runs, so its own alarm started it, and no job ran twice.

### Faults put in and taken out again

22, each making at least one new test fail: the run ended by an error; only errors thrown at once caught; no doubling; no longest wait; the wait counted from the run's start; the owner's time overwritten; a time equal to now kept; the count not cleared, or cleared only with the row; the count lost at a start; no look for the alarm at a start; the alarm always set at a start; a fault at the start let out; the alarm set late at a start; the error logged; no log line; counting while the format does not match; no pause when the due time cannot be moved; a fault of counting, or of clearing, let out; the count kept in the schedule's table; the new table not made.

### Commands

| Command | Result |
| --- | --- |
| `npm run typecheck`, `npm run build` | Pass |
| `npm test` | 1,713 passed |
| `npm run test:server`, first run | 2,698 passed, 6 skipped, 1 failed |
| `npm run test:server`, second run, same code | 2,699 passed, 6 skipped, 0 failed, 4 min |

The one failure was in `email-smtp-send.test.ts` ("tls: Nothing sent", case "silent at the sign-in"): the row was to be tried again where it should have been dropped. The probable cause is time: the case shortens the 30-second limit to 1.5 s for every reply, so a slow earlier step ends as "try later". This was not proven. The file then passed whole, the test alone three times, and the second whole run. The two whole runs are one more than was asked for.

## Rulings

- Ruling: a job whose owner cancelled it during the run stays cancelled when the run then fails; the failure is still counted and logged - the owner's last word stands, as for a time it sets - a job cancelled by mistake is not tried again (Claude, builder).
- Ruling: the wait counts from the moment of the failure, not from the run's start - the ticket says "from each failure" - none (Claude, builder).
- Ruling: if the count cannot be stored, the line gives `failures` as null and the wait is 1 minute; if the due time cannot be stored, the alarm is held back by the wait instead - so that a store that refuses writes does not run a job without a pause - another job's alarm or a new due time may run it sooner (Claude, builder).
- Ruling: if the count cannot be cleared after a success, the job is not run again and a line `alarm_failures_kept` names its kind - only its next wait is longer than it should be (Claude, builder).
- Ruling: a store that cannot set its alarm as it starts logs `alarm_not_set` and starts - refusing to start would stop everything else in it - its jobs wait for the next start or the next due time set (Claude, builder).
- Ruling: the self-hosted check is not in CI - it would add over three minutes to every pull request - one line to add if wanted (Claude, builder).

## Review

Medium, two passes, one independent reviewer, asked for on `opus` at medium effort. It reported Opus 5.6 and could not see its effort. It found no fault in the runtime code.

| Finding | Outcome |
| --- | --- |
| High: `activity-secrets.test.ts` lists every table and did not know `_alarm_failures` | Fixed: the table is classified, and the whole suite passes |
| Low: comments in `emailJob.ts` and `tokenJob.ts` describe the old behaviour | True, not fixed: the brief forbids changes to those files. See the leftover notes |

The fix was not reviewed again. No finding was rejected.

## Not verified

- Cloudflare: what `getAlarm` answers in a store started by its own alarm there. The tests and the check use the same runtime locally.
- Browser tests: not run, since no page changed.

## Leftover notes

- Comments that are no longer exact: `server/installation/emailJob.ts`, "the runtime would run the alarm again at once" and "the runtime then keeps the kind"; `server/installation/tokenJob.ts`, "the runtime then keeps the kind", and that after a failed set only the next operation sets the alarm. Now the store's base keeps the kind and tries it again after the wait, and a start sets a missing alarm. Comments only.
- The SMTP case "silent at the sign-in" can fail when the computer is slow. It is older than this story.
- `runDueWork` no longer rejects when a job throws, so a test that drives a job through it does not fail by that alone; it must look at the outcome or the log.
