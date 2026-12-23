---
tracker_id: "SCRUM-127"
type: epic
title: "Story 7.10: The length ledger"
parent: "initiative-modelling"
covers: ["R1", "R11"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 7.10: The length ledger

## Description

As a designer, I want each run's length built up part by part, so that cable quantities are right and I can see where every metre comes from.

## Outcome

Cable quantities are right and I can see where every metre comes from.

## Source criteria

As a designer, I want each run's length built up part by part, so that cable quantities are right and I can see where every metre comes from.

Covers: FR-52 (length components, supply quantity, measured length), FR-9 (estimate updates). Screens: S-13.

**Core behaviour**
- Transition and drop lengths are entered with units and marked measured or estimated.
- The PRD's worked example holds: 20 m and 12 m segments, a 6 m transition and 2 m of drops give a route subtotal of 40 m.
- In the same example, 2 m of fixed extras and a selected 10% give a suggested supply of 46 m.
- The ledger shows this as arithmetic, with the percentage applied once and not to the fixed extras.
- An entered zero is accepted as no extra length.
- Moving an endpoint or waypoint updates the estimate and flags a manually entered supply quantity for review.
- A measured installed length is kept beside the estimate with its source, and no allowance is added to it.
- A run that exceeds a stated length limit for its cable type is flagged.

**Refusals and edge cases**
- Removing a required transition value makes the estimate Incomplete, with the known subtotal shown.
- A plan without a valid scale makes the estimate Incomplete.
- No length limit is applied to a cable type that has none recorded.

**Limits and values**
- The application supplies no percentage, floor height or length limit. Each is entered by the project.

**Access and restore**
- A revision restore returns the ledger entries of proposed runs, and leaves measured installed lengths unchanged.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-modelling/initiative-modelling.md, section Requirements, R1, R11
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 7.10: The length ledger"
