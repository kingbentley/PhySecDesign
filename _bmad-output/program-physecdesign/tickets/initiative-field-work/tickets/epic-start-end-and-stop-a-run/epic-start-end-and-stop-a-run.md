---
tracker_id: "SCRUM-169"
type: epic
title: "Story 5.20: Start, end and stop a run"
parent: "initiative-field-work"
covers: ["R19", "R26"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.20: Start, end and stop a run

## Description

As a technician, I want to record when each run of a stage starts and ends, and why it stopped if it stopped early, so that the period observed is a matter of record.

## Outcome

The period observed is a matter of record.

## Source criteria

As a technician, I want to record when each run of a stage starts and ends, and why it stopped if it stopped early, so that the period observed is a matter of record.

Covers: FR-64 (runs and their timing), FR-44 (a change during a run flags the stage). Screens: S-17.

**Core behaviour**
- A person records the start of a run and later its end.
- A run in progress shows elapsed and planned time, has no outcome and is not listed as an attempt.
- Stages can be run in any order.
- Starting a run while required checks, retests or open issues remain in the covered scope, or while an earlier stage has no Pass, shows a warning listing them, and Start remains available.
- Recording an end before the planned duration has elapsed is a stop and asks why: "The system failed to perform", with a required explanation, or "Another reason", with a required reason. The run and its reason are kept. (CD-22 · reading)
- A run uses the definition in force when it started. Its covered devices are the Existing devices in the covered selection at that moment. (CD-23 · reading)
- Editing the definition or target during a run applies to later runs, and the open run shows a notice that the definition has changed.
- A covered device that is moved, changed or cancelled during a run appears on that run as an entry and flags the stage Needs review, linked to the run. The run is not stopped. (CD-24 · reading)
- After such a change a participant records Continue or Restart with a reason.
- Restart ends the current run as stopped for another reason and starts a new run.

**Refusals and edge cases**
- A start or end time can be entered for an earlier moment and cannot be in the future. An end must be later than its start. (CD-25 · decision)
- A stage has at most one open run. A second start on that stage is refused, showing who started the open run and when. (CD-26 · reading)

**Access and restore**
- A revision restore leaves runs unchanged.

Notes: Left to later stories: a run's outcome, so that until story 5.22 a run can be started, stopped and ended but shows no Pass or Fail; a run still open when the scope is closed (story 5.24); a recorded removal of a covered device during a run (story 6.12).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R19, R26
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.20: Start, end and stop a run"
