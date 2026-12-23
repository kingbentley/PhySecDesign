---
tracker_id: "SCRUM-180"
type: epic
title: "Story 5.23: Choose Completed or Closed with outstanding items"
parent: "initiative-field-work"
covers: ["R6", "R13", "R21", "R26"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.23: Choose Completed or Closed with outstanding items

## Description

As a designer, I want the app to tell me whether the scope can be closed as Completed and why not, so that the closing state is honest.

## Outcome

The closing state is honest.

## Source criteria

As a designer, I want the app to tell me whether the scope can be closed as Completed and why not, so that the closing state is honest.

Covers: FR-32 (the two closing states), FR-25 (approval never gates closing), FR-46 (deferred faults; unknown details), FR-64 (a required stage at closeout). Screens: S-23.

**Core behaviour**
- Close out starts by showing the remaining-work list for the active scope.
- Completed is available only when nothing is outstanding: every in-scope device has an Installed mark, every required applicable check has a qualifying current Pass, no issue is open, and every required reliability stage has a current Pass.
- A required applicable check at Needs definition, Not tested, Pass pending evidence, Fail or Retest required blocks Completed. A check is at Needs definition, for example, when its expected result was removed after it passed (story 5.14).
- A required reliability stage with a run still open blocks Completed until that run is ended, even when the stage already has a current Pass.
- Otherwise Completed is disabled and lists the reasons.
- Closed with outstanding items is always available and requires a short note. A follow-up owner and due date are optional.
- A scope whose own work is finished but which has a deferred issue can be closed only as Closed with outstanding items.

**Refusals and edge cases**
- A missing design approval or final acceptance disables neither choice.
- A bypassed approval does not count as a passed test or retest.
- A device value that reads Unknown or Not recorded, a check that is not in scope and an optional check not performed do not prevent Completed.

Notes: Left to later stories: writing the closeout record (story 5.24); scope categories, which redefine what is outstanding from then on (story 6.10); the warranty step (story 6.17).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R6, R13, R21, R26
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.23: Choose Completed or Closed with outstanding items"
