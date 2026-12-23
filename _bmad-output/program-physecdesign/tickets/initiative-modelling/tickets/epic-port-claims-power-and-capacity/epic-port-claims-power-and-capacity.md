---
tracker_id: "SCRUM-94"
type: epic
title: "Story 7.7: Port claims, power and capacity"
parent: "initiative-modelling"
covers: ["R2", "R3", "R6", "R10"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 7.7: Port claims, power and capacity

## Description

As a designer, I want port and power capacity checked from the recorded assignments, so that a port is never claimed twice and unknown loads are never passed off as headroom.

## Outcome

A port is never claimed twice and unknown loads are never passed off as headroom.

## Source criteria

As a designer, I want port and power capacity checked from the recorded assignments, so that a port is never claimed twice and unknown loads are never passed off as headroom.

Covers: FR-51 (conflicts, power budgets), FR-19 (ports and power), FR-28 (port or power connection changed), FR-42 (port assignments). Screens: S-12.

**Core behaviour**
- When two people claim one port, the first save succeeds. The other person sees a conflict, with the claim kept as a pending edit and the conflict highlighted on both rows. (CE-37 · reading)
- The power summary shows the budget, known allocation, reservations and unknown loads.
- With any unknown load the power summary reads Incomplete, with the count, and never shows a pass.
- With unknown inventory on a switch, the count of available ports is shown as unknown, not as a number.
- A device connected to more than one switch, with no port assigned, is shown on each of those switches as unsettled demand.
- An assignment with a known type or power incompatibility shows a warning on the port.
- Port and power capacity estimates use these assignments on the selected basis and list unassigned demand separately.
- A recorded change to a device's current port or power connection flags its link and power checks, and the function checks that depend on them, Retest required, linked to the change.

**Refusals and edge cases**
- A change to a proposed port assignment flags no field check.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-modelling/initiative-modelling.md, section Requirements, R2, R3, R6, R10
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 7.7: Port claims, power and capacity"
