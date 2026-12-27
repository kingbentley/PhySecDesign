---
tracker_id: "SCRUM-177"
type: epic
title: "Story 5.22: The outcome of a run"
parent: "initiative-field-work"
covers: ["R19", "R26"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.22: The outcome of a run

## Description

As a designer, I want each ended run to become a Pass or a Fail by rule, so that a reliability stage cannot be passed by assertion.

## Outcome

A reliability stage cannot be passed by assertion.

## Source criteria

As a designer, I want each ended run to become a Pass or a Fail by rule, so that a reliability stage cannot be passed by assertion.

Covers: FR-64 (outcomes; required stages in remaining work), FR-44 (a recorded outcome is not rewritten).

**Core behaviour**
- When a run's end is recorded after the full planned duration, it becomes one attempt: Pass if availability, before rounding, is at or above the target, and Fail if it is below. (CD-27 · value)
- A run stopped because the system failed to perform becomes an attempt with outcome Fail and its explanation.
- A run stopped for another reason is kept with its log and reason, has no outcome, is not an attempt, and leaves the stage's outcome as it was.
- A new run after a Fail is a new attempt, and the earlier attempt and its log are kept.
- A required stage that has no current Pass appears in the remaining-work list, whatever the states of its runs.
- Once stage 1 has passed, starting stage 2 no longer lists it in the warning.
- The PRD's worked example holds: a one-hour single stage with a 99% target and one counted three-minute outage, affecting all covered devices and linked to an issue, shows 95% and Fail, and the issue stays open.
- In the same example a restarted run with no downtime passes, and both attempts are kept.

**Refusals and edge cases**
- A stage showing Needs definition cannot record a Pass.
- A Fail does not close or resolve a linked issue.
- Changing the definition or target after a run has an outcome does not change that outcome.
- After a run has ended, its entries can be changed only by a correction with a reason, actor and time.
- Such a correction does not rewrite the recorded outcome: the attempt shows the recalculated availability beside the recorded one, and the stage is flagged Needs review. (CD-28 · reading)

**Access and restore**
- A revision restore leaves outcomes unchanged.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R19, R26
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.22: The outcome of a run"
