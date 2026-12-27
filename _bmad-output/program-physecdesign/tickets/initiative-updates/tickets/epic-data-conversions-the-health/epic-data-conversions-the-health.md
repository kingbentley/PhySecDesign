---
tracker_id: "SCRUM-50"
type: epic
title: "Story 9.4: Data conversions, the health check and the way back to backed-up data"
parent: "initiative-updates"
covers: ["R5", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-the-update-record-and-one"]
refined: false
---

# Story 9.4: Data conversions, the health check and the way back to backed-up data

## Description

As an administrator, I want stored data converted safely when a new version needs a different shape, and put back by the server itself if the update fails, so that an update never leaves projects unreadable, half converted or lost.

## Outcome

An update never leaves projects unreadable, half converted or lost.

## Source criteria

As an administrator, I want stored data converted safely when a new version needs a different shape, and put back by the server itself if the update fails, so that an update never leaves projects unreadable, half converted or lost.

Covers: NFR-8, FR-72 (any earlier version to the latest; return), AD-3, AD-20.

**Core behaviour**
- The server carries every conversion since the first release: data at any earlier data-format version converts to the current one in one update, by applying each conversion in order.
- A test for each earlier data-format version compares the converted result with expected records.
- Each object converts its own data: a project room, or the installation object, records the new data-format version in the same transaction of its own store as the conversion's last write.
- An object converts only when it runs the version being installed and is called, or runs its own alarm-driven update step, while the update record is installing; no conversion spans two objects.
- A conversion too large for one transaction builds its result in side tables over several steps and switches to them in one transaction, so the live tables are never part-converted.
- The installation object drives the conversion: it converts its own data, then calls every project in the catalogue in turn in alarm-driven steps, so that projects nobody opens are converted too, and reports the result for each.
- Projects recorded as not recovered are skipped and listed in the result.
- The installation offers a health check: the sign-in route answers through the version being installed, naming that version, in a check mode that writes no session; the first active project opens or, with none, a health-check project room that holds no user data; and a test save to a health-check record is acknowledged.
- An update succeeds only when every project and the installation's own data have converted and the health check has passed. The installation object then, in one transaction of its store, copies the step entries into the activity log, records the outcome, removes the record and accepts changes again.
- An object running the version before, called while the record is returning, restores its own records from the pre-update backup if its data is in the newer format, and does nothing if it is not.
- A restore is built in side tables over as many steps as it needs and switched in one transaction, which also sets the data-format version back.
- The installation object drives the return: it restores its own data, calls every project and the health-check room in turn, and then, in one transaction, copies the step entries and the failed attempt into the activity log, records the outcome, removes the record and accepts changes again.
- A project restore copy not yet made current, or an imported project, whose data is at an older data-format version converts its own data with the same conversions before it is opened, outside any update record, and is never live while it converts.

**Refusals and edge cases**
- A conversion made to fail part-way leaves that project's live records exactly as they were, at their earlier version.
- If the conversion of any project or of the installation's data fails, the conversion is reported as failed, names the project, and no project is opened for normal use.
- An interrupted conversion or restore that uses side tables starts its steps again and ends with the same result.
- A project that refuses a call because of a version difference is called again after 35 seconds, up to 3 times, before it counts as failed. (CF-43 · value)
- A call carrying a lower step number than the object has acted under is refused before any work.
- A conversion or restore switch checks in the same transaction that the record's step number is still the highest the object has seen, and a call carrying a higher one makes the object discard side tables built under a lower one.
- A test runs a return, then a conversion under a higher step number, then a second return: every project and the installation's own data end at the pre-update backup, none part-restored or part-converted.
- A test runs two update attempts in a row and finds the second attempt's conversions accepted by every object.
- A return removes and overwrites no file.
- If the return cannot be completed, the installation keeps refusing changes, says plainly that the return did not complete, shows the manual steps, and never reports success.
- An update cannot start while a project restore copy has not been made current, and Update says why.
- No conversion of the installation's data changes the update record, its counter or any update bookkeeping, and a test fails if one does.
- The test suite fails if a data-format version has no conversion and conversion test.
- A test compares the Durable Object classes in the deployment configuration with the two fixed in story 1.1 and fails if a class is added, renamed or removed, unless the release is marked as changing a class.

**Access and restore**
- A revision restore leaves the health-check record and the health-check project room unchanged; neither holds user data.

Notes: Before a second release exists, these criteria are exercised with test conversions and an update record set by a test build, on the runner of story 1.1. The pre-update backup is the "before an update" backup of story 8.1.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R5, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.4: Data conversions, the health check and the way back to backed-up data"

## Notes

- Waits on epic-the-update-record-and-one because: it needs the update record.
