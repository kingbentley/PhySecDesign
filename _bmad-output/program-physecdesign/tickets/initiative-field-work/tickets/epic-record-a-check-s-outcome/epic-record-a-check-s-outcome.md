---
tracker_id: "SCRUM-113"
type: epic
title: "Story 5.9: Record a check's outcome"
parent: "initiative-field-work"
covers: ["R10", "R11", "R19", "R31"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.9: Record a check's outcome

## Description

As a technician, I want to record Pass, Fail or N/A against each check, with the measurement where one is asked for, so that a result is only as good as what was observed.

## Outcome

A result is only as good as what was observed.

## Source criteria

As a technician, I want to record Pass, Fail or N/A against each check, with the measurement where one is asked for, so that a result is only as good as what was observed.

Covers: FR-30, FR-29 (Needs definition cannot pass), FR-44 (the criteria tested are recorded with the attempt), NFR-3. Screens: S-F4, S-04 Checks tab.

**Core behaviour**
- On the device sheet, checks are grouped as Installation, Configuration and Testing, each showing its task and expected result.
- A check with no attempt reads Not tested.
- The outcome buttons are Pass, Fail and N/A.
- Fail requires a short explanation.
- N/A requires a reason and is counted separately from passes.
- A measured check asks for value, unit and conditions before Pass is offered.
- Recording an outcome on a device that is still Proposed is allowed.
- On desktop, the inspector's Checks tab shows the same checks and records outcomes, in place of its "not available yet" text.

**Refusals and edge cases**
- A check showing Needs definition offers no Pass.
- A measured value must be a number, in the unit the check defines. Anything else is refused with the reason. (CD-08 · reading)
- Where a measured check defines a tolerance and the value is outside it, Pass is not offered. (CD-09 · reading)
- An outcome submitted against a definition that changed after the page loaded is not recorded. It is returned to the technician with the new definition beside what they entered. (CD-10 · reading)

Notes: Left to later stories: attempts, retests and corrections (story 5.10); photos as evidence (story 5.11); refusing a result when no scope is active (story 5.25).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R10, R11, R19, R31
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.9: Record a check's outcome"
