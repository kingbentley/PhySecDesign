---
tracker_id: "SCRUM-421"
id: 4
type: story
title: "A failed background job stops no other and is tried again"
parent: epic-changes-made-during-an-update
covers: [E01-REQ-14, E01-REQ-15, E01-REQ-16, E01-REQ-17, E01-REQ-18, E01-REQ-19, E01-REQ-20]
invariants: [INV-3]
context: [_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md]
after: []
refined: true
hitl: false
risk: medium
---

# A failed background job stops no other and is tried again

## Description

Background work in a store carries on when one job fails, and a failed job is tried again by itself.

**One job's failure is its own.** A job that throws no longer ends the run: every other job that is due still runs, and the failed one waits 1 minute, then 2, 4 and so on, up to 1 hour.

**Nothing is lost over a restart.** The number of failures in a row is stored beside the schedule, and a store that starts with jobs recorded and no alarm set sets it.

## Requirements

- **E01-REQ-14 — One failure stops nothing else (parent R4):** WHEN a background job fails, the store shall still run every other job that is due.
- **E01-REQ-15 — Tried again (parent R4):** WHEN a background job fails, the store shall try it again after 1 minute, doubling the wait after each further failure in a row up to 1 hour. A new due time set by the job's owner replaces the wait and leaves the number of failures as it was.
- **E01-REQ-16 — Back to normal (parent R4):** WHEN a job that failed succeeds, its next failure shall count as the first.
- **E01-REQ-17 — Over a restart (parent R4):** WHEN a store restarts, the wait of a failed job and its number of failures shall be as before.
- **E01-REQ-18 — Alarm missing (parent R4):** WHEN a store starts with jobs recorded and no alarm set, it shall set its alarm for the earliest of them.
- **E01-REQ-19 — Recorded (parent R4):** WHEN a background job fails, the store shall write one line to the runtime log with the kind of job and the number of failures in a row.
- **E01-REQ-20 — Existing installations (parent R4):** WHEN an installation made before this story runs the new build, it shall work without being created again and keep the jobs it had.

## Invariants & Boundaries

- Binding invariants: INV-3, as the epic states them.
- Must not change: the email job's and the tokens' job's own waits, and the rule that a started message is never sent again; the one-minute wait of a job this build has no handler for; what a store does with jobs while its data format does not match the build; the data-format version and the table `_alarm_schedule`; the pages.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-14 | Three jobs are due together; the first and the second throw, one before and one after an `await` | The third runs in the same run; the alarm is set for the earliest job left | Server test |
| E01-REQ-15 | A job fails eight times in a row | Its waits are 1, 2, 4, 8, 16, 32, 60 and 60 minutes from each failure | Server test |
| E01-REQ-15 | After a failure the job's owner sets a new due time; the job fails again | It runs at the owner's time, not the wait's; the next wait is the second failure's | Server test |
| E01-REQ-15 | The job's owner sets a due time while the job is running, and the job then throws | The owner's time stands when it is later than now; one that is not later gives the wait, so that a failing job never runs over and over without a pause | Server test |
| E01-REQ-16 | A job fails twice, succeeds, then fails | The wait is 1 minute again; also when the successful run set its own next due time | Server test |
| E01-REQ-17 | A store restarts after a job's third failure | The due time is as before, and the next failure counts as the fourth | Server test |
| E01-REQ-18 | A store starts with two jobs recorded and no alarm set | The alarm is set for the earlier one | Server test |
| E01-REQ-18 | A store is started by its own alarm | Each due job runs once | Server test |
| E01-REQ-18 | A store starts with an alarm set, and one starts with no job recorded | The alarm stays as it was; none is set | Server test |
| E01-REQ-19, INV-3 | A job throws an error whose text holds a name, an email address and a link | One log line for each failure, with the kind of job and the number of failures in a row, and nothing of the error | Server test that reads the log |
| E01-REQ-20 | Storage made as the build before this story made it, with an email and a tokens job recorded | The new build opens it without a refusal and both jobs run at their times | Server test |
| E01-REQ-20 | Storage this build has written, with a failure recorded, read by the statements of the build before | The schedule can still be read and written as before | Server test |
| Must not change | The email job and the tokens' job after a fault of their own | Their own waits, and no message sent twice | The existing tests of both, unchanged |
| Verify | Under the self-hosted runtime (`workerd`), a job that always fails and one due just after it | The second runs on time; the first runs again after 1 and then after 2 more minutes | A script that starts `workerd` with a test-only store built on `ObjectBase`; its times are written in the result file |

Verify: Under the self-hosted runtime, a job that always fails and one due just after it are scheduled together: the second runs on time, and the first is tried again after 1 and then 2 minutes.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-fixes/tickets/epic-changes-made-during-an-update/epic-changes-made-during-an-update.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. The change is in the base of every store, but small; a mistake could stop background work or run it over and over.
- Found in the code on 2026-12-24: `runDueWork` in `server/objects/ObjectBase.ts` lets a job's error out, so the jobs after it do not run and `rearm` is not reached; the runtime then runs the alarm again a limited number of times and gives up, after which no alarm is set. `AlarmSchedule` (`server/objects/alarmSchedule.ts`) keeps `kind` and `due_at` only. The email and tokens jobs catch their own faults and set their own next time (`emailJob.ts`, `tokenJob.ts`); only a store that also refuses their last write lets an error out.
- The number of failures goes in a table of its own, because the build before reads and writes `_alarm_schedule` as it is and a raised data-format version would make every store refuse until Epic 9. That table is made when the store starts, as `_alarm_schedule` is.
- `complete()` leaves the row when the job set its own next time, so the number of failures is cleared by the success itself and not by the row's removal.
- A failure is recorded only against the due time that was run, as `complete()` does, so that a time set meanwhile is not overwritten.
- While an alarm is running the runtime reports no alarm set. A store started by its own alarm must therefore not end up running its due jobs twice.
- The test "keeps a kind scheduled when its handler throws" in `server-tests/alarm.test.ts` changes with E01-REQ-14 and 15. The waits in tests are read from the schedule with a given time, not waited for; only the self-hosted check waits.
- Ruling: 2026-12-24, a store going back to the build before and forward again may count one failure too many, since that build does not clear the number. The only effect is a longer wait, at most 1 hour (Claude, accepted on the product owner's instruction, 2026-12-24).
- `deferred-work.md` holds other entries about the email job, owned by "the next story that changes the email job". This story does not change it.
