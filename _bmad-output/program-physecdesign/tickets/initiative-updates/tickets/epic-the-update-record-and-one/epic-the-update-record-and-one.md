---
tracker_id: "SCRUM-39"
type: epic
title: "Story 9.3: The update record and one version at a time"
parent: "initiative-updates"
covers: ["R1", "R5", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 9.3: The update record and one version at a time

## Description

As an administrator, I want the server to keep one record of an update under way and let only one version act on our data, so that old and new code never both change it and an update can always be finished or undone.

## Outcome

Old and new code never both change it and an update can always be finished or undone.

## Source criteria

As an administrator, I want the server to keep one record of an update under way and let only one version act on our data, so that old and new code never both change it and an update can always be finished or undone.

Covers: NFR-8, FR-72, FR-21, AD-12, AD-17, AD-20.

**Core behaviour**
- The update record is a table of its own inside the installation object, in a layout every released version reads. It holds the attempt identifier, the version before and the version being installed, how to reach the version before (its image digest or its Cloudflare version), where the pre-update backup is, a state, a step number, the time at which changes stop, when the version being installed first arrived, and the update's step entries.
- The states are stopping, prepared, installing and returning. Every change of state takes the next number from a step counter kept beside the record, which is never reset, so a new attempt starts above every step number already issued.
- Stopping is written when an administrator starts an update. The time at which changes stop is set when the users' warning begins, and from that time every object refuses changes.
- While the record is stopping, during the warning or the backup, an administrator can cancel, which removes the record and accepts changes again.
- Prepared follows only when the complete pre-update backup has succeeded. A failed backup removes the record and changes are accepted again; a backup interrupted by a restart resumes as a job.
- Installing is set in one step, in which the installation, asked whether an attempt stands, answers yes only if a prepared record exists whose identifier and version being installed both match the question.
- Asked again for the same attempt while the record is installing and before the version being installed has arrived, the installation gives the same yes and returns the way back it stored at the first yes, ignoring any new one.
- A prepared record can be withdrawn, which removes it and accepts changes again at once. An installing record cannot be withdrawn.
- While a record exists, the entry code passes its state and step number with every call.
- Only one version acts: the version before while the record is stopping, prepared or returning, and the version being installed while it is installing. Entry code of the other version answers "updating", and an object of the other version refuses and stops itself as in story 1.1.
- The version before may end an installing attempt in two ways only, and both only set the record to returning: its arrival deadline, while the version being installed has not arrived, and an authenticated request to return for that attempt.
- A read of the record's state is the first call marked version-independent under story 1.1: the installation object answers it from either version, and a test calls it with another version and finds the same start identifier afterwards.
- Entry code that finds a record it may not act on answers "updating" on a public notice that needs no sign-in. When the deployed version may not act in the record's current state, the notice gives the steps to deploy the version that may.
- The calls that ask whether an attempt stands, read its state, report arrival, report a refused signature and ask for a return carry the update secret. They are a fourth kind of route, checked by the access gate, and their log entries name the update workflow or the updater as the actor, with the attempt identifier.
- On Cloudflare the installation creates the update secret on first use, keeps it encrypted as the settings secrets of story 1.15 are, and shows it once to an administrator to copy into the organisation's repository; an administrator can replace it. Self-hosted, the update secret is the updater's shared secret.
- The update's step entries are kept in the record's table and copied into the activity log when the attempt ends.
- Beside the step counter the installation keeps every attempt's outcome: succeeded, returned or withdrawn. A question about an attempt whose record has gone is answered with that outcome.

**Refusals and edge cases**
- From the time changes stop until the record is removed, the only writes accepted are to the record, its counter and the attempt outcomes, to each object's update bookkeeping, the pre-update backup's own job, progress, catalogue and file writes, conversions and restores, the update's step entries, the health check's test save, and the ending of a session.
- A second update is refused while any record exists.
- While a record exists, idle time does not count towards a session's expiry.
- A session ended while a record exists is noted in the update bookkeeping and ended again after any restore of the installation's data.
- A prepared record not followed by a yes within 30 minutes is withdrawn by the installation itself, and the attempt is logged as "no result". (CF-41 · value)
- In the step that sets installing, the installation object sets an arrival deadline 10 minutes after the yes. If it passes before the version being installed has reached the installation object, by a call or by an alarm, the installation, still running the version before, sets the record to returning itself. (CF-40 · value)
- After arrival, the installation keeps its own deadline equal to the time limit after the yes, and sets the record to returning itself when it passes. (CF-42 · value)
- A stopping record whose backup has not finished within that same time limit is removed and changes are accepted again; a returning record that has not finished within it shows the failed-return warning. (CF-42 · value)
- Each object keeps the highest step number it has acted under, and the time it last stopped itself, in an update-bookkeeping table that no conversion touches and no restore replaces.
- The installation object's schedule of due times, from story 1.1, gains the arrival deadline, the update steps and the time limits. Every due time an update sets carries its attempt and step number, does nothing when they no longer match the record, and is removed when the record changes state; the schedule is kept apart from restored data.
- Alarm-driven work does nothing while a record exists, except the update's own backup, conversion and return steps run by the version allowed to act, and the arrival deadline run by the version before. Work that cannot read the record treats it as present and only sets its alarm again.
- A call to an update function without the update secret is refused and logged; a test shows that the attempt identifier alone is refused.
- Routes that set an update record directly exist only in test builds, and a test fails if a release bundle has one.
- A command in release builds, authenticated by the update secret and the deployment key, ends a stuck installing or returning record once the administrator has recovered by hand as the failed-return warning describes, and logs it.
- The prepared time limit, and the removal of a stopping record, run under either version, because they touch only the record.
- No restore replaces the update record or its counter: a test restores the installation's data from a backup taken before a record existed and then reads the record and the counter intact.
- An object running the version being installed converts nothing unless the record is installing; with no record it refuses older data as in story 1.1.
- A server that finds data newer than itself and no record refuses to open it, and its explanation names both versions.

**Access and restore**
- A revision restore leaves the update record, its counter, the attempt outcomes and every object's update bookkeeping unchanged.

Notes: In this story the record and the two versions are set up by tests. The design is K20 with its refinements K21, both confirmed by Kevin, and the additions K22 (AD-20). It replaces the pending-update marker and its hold of earlier drafts. Left to later stories: conversions, the return and the health check (story 9.4); writing and ending the record in a real update (story 9.7 and story 9.10 self-hosted, story 9.12 and story 9.13 on Cloudflare). That sign-in is not offered during an update is in story 9.8.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R1, R5, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.3: The update record and one version at a time"
