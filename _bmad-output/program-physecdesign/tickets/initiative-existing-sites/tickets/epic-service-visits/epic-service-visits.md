---
tracker_id: "SCRUM-178"
type: epic
title: "Story 6.18: Service visits"
parent: "initiative-existing-sites"
covers: ["R3", "R13", "R23"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.18: Service visits

## Description

As a technician, I want to record each visit made to fix a fault, so that anyone can see what was found and what was done.

## Outcome

Anyone can see what was found and what was done.

## Source criteria

As a technician, I want to record each visit made to fix a fault, so that anyone can see what was found and what was done.

Covers: FR-65 (service visits), FR-46 (visits on an issue), FR-33 (service visits in the Closeout package). Screens: S-19, S-18.

**Core behaviour**
- A service visit is recorded on an issue with when and how the fault was reported, the visit time, the fault found, the work done, the parts used, the time spent, who attended and whether it was under warranty.
- Under warranty is prefilled as of the visit date, with its reason shown, and can be changed.
- The suggestion is Yes if any warranty covering the device is In warranty.
- The suggestion is No if every warranty covering the device is Not started or Expired.
- The suggestion is Unknown if no warranty is recorded or the issue concerns no device.
- During an open scope, a visit is recorded in that scope and no new scope is started.
- A visit does not resolve the issue, which stays open until corrective work and a current passing check are recorded. The form says so.
- A visit changes no estimate.
- A second visit on the same issue sits beside the first, and visits added by two people at the same moment are both kept.
- A corrected visit keeps its earlier entry.
- The issue page's timeline shows each visit.
- The Closeout package of a scope shows every service visit recorded in that scope, as the visits stand at the package's cutoff.
- Recording or correcting a visit leaves every closeout record unchanged, checked by hash.

**Refusals and edge cases**
- The visit time cannot be earlier than the reported time, and neither can be in the future. (CE-31 · reading)
- With no scope active, an existing visit can be corrected and a new visit cannot be recorded. (CE-32 · reading)

**Access and restore**
- A revision restore leaves service visits unchanged.

Notes: Left for later: Start service visit, which lets a new visit be recorded when no scope is active (story 6.19).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R3, R13, R23
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.18: Service visits"
