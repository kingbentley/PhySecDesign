---
tracker_id: "SCRUM-96"
type: epic
title: "Story 9.8: What people see while an update runs"
parent: "initiative-updates"
covers: ["R1", "R5", "R6", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-signed-public-releases", "epic-the-update-record-and-one", "epic-data-conversions-the-health", "epic-experiment-r14-a-new-runtime", "epic-installed-version-and-update"]
refined: false
---

# Story 9.8: What people see while an update runs

## Description

As a designer, I want to be warned before an update and to keep my unsaved work through it, so that an update interrupts me without costing me anything.

## Outcome

An update interrupts me without costing me anything.

## Source criteria

As a designer, I want to be warned before an update and to keep my unsaved work through it, so that an update interrupts me without costing me anything.

Covers: FR-72, FR-21, NFR-2, NFR-8, AD-20, UX decision D13. Screens: S-35, S-26.

**Core behaviour**
- Signed-in users see a banner before saving stops.
- During the warning or the backup an administrator can cancel the update on S-35, which removes the update record, clears the banner and accepts changes again.
- While the update runs, every page shows a full-page "Updating" notice, which clears by itself when the update ends; an administrator's S-35 shows the progress list instead. (CF-45 · reading)
- A page that was open during the update still holds its unsaved edits afterwards and submits them.
- An edit answered "updating" stays unsaved and is sent again automatically when the update ends, as after a lost connection.
- A page that was warned shows the Updating notice while the server cannot be reached.

**Refusals and edge cases**
- No save, upload, administrative change or reviewer-link decision is acknowledged between the time changes stop and the end of the update or of its return.
- While changes are stopped, sign-in is not offered: the sign-in page shows the Updating notice. (CF-28 · reading)
- While changes are stopped, existing sessions stay valid, and idle time does not count towards their expiry.
- Signing out during an update ends the session.
- While changes are stopped, no activity-log entry other than the update's own is written.
- An edit the new version cannot accept stays listed as not saved with its content readable. (CF-29 · reading)
- After such an edit the page asks the user to reload and does not reload by itself. (CF-29 · reading)

**Limits and values**
- The banner appears two minutes before saving stops and reads "An update starts in 2 minutes. Your unsaved work will be kept on this page."
- An edit the new version cannot accept reads "not saved: this edit does not fit the updated version of Site Survey Design". (CF-46 · value)

**Evidence to record**
- A test that sends saves throughout an update finds every acknowledged one present afterwards.
- A test with a 15-minute session period across a 20-minute update finds the session still valid afterwards.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R1, R5, R6, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.8: What people see while an update runs"

## Notes

- Waits on epic-signed-public-releases because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-the-update-record-and-one because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-data-conversions-the-health because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-experiment-r14-a-new-runtime because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-installed-version-and-update because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
