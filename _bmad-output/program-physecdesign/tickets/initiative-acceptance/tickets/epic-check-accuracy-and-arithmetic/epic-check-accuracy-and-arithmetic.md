---
tracker_id: "SCRUM-37"
type: epic
title: "Story 10.3: Check accuracy and arithmetic against the reference values"
parent: "initiative-acceptance"
covers: ["R5", "R11"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 10.3: Check accuracy and arithmetic against the reference values

## Description

As the product owner, I want the analysis and the schedule arithmetic compared with independent values, so that the numbers shown can be trusted.

## Outcome

The numbers shown can be trusted.

## Source criteria

As Kevin, the product owner, I want the analysis and the schedule arithmetic compared with independent values, so that the numbers shown can be trusted.

Covers: NFR-4, SM-5.

**Core behaviour**
- Optical, field-of-view and DORI results are compared with the reference values of story 10.1.
- Zone qualifying-area results are compared with the reference values of story 10.1.
- A near-target zone result is shown as uncertain or refined, never as a confident Target met, in each reference case chosen for it.
- Counts, units, rounding and allowance arithmetic in the schedules and estimate match the reference values of story 10.1 exactly.

**Refusals and edge cases**
- Every result outside its tolerance is reported as a miss with its figures.

**Limits and values**
- Optical, field-of-view and DORI results agree within 1%.
- Zone qualifying-area results agree within 2 percentage points, at sampling no coarser than 1 m.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-acceptance/initiative-acceptance.md, section Requirements, R5, R11
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 10.3: Check accuracy and arithmetic against the reference values"
