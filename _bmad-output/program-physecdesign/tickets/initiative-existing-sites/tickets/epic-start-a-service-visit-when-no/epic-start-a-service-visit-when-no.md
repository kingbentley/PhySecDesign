---
tracker_id: "SCRUM-184"
type: epic
title: "Story 6.19: Start a service visit when no scope is active"
parent: "initiative-existing-sites"
covers: ["R2", "R7", "R23"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.19: Start a service visit when no scope is active

## Description

As a technician, I want one action that reopens the project for a service call, so that a fault reported months later can be attended and recorded without planning a new project.

## Outcome

A fault reported months later can be attended and recorded without planning a new project.

## Source criteria

As a technician, I want one action that reopens the project for a service call, so that a fault reported months later can be attended and recorded without planning a new project.

Covers: FR-65 (service scope), FR-38 (reopening in one step), FR-26 (field changes without an issued design). Screens: S-18, S-19.

**Core behaviour**
- With no scope active, an issue offers Start service visit. After a confirmation that says what will happen, the project reopens into a new scope marked as service, with the issue included and the visit form open.
- A service scope needs no estimate and can be closed without one.
- A service scope needs no issued design: it starts with none, and issuing one remains available.
- In a service scope, Installed and Configured marks and field changes are recorded with nothing issued, and the warning "Work started with no issued design" is not shown.
- A camera re-aimed during a visit is recorded with its reason and flags its checks, although the service scope has no issued design.
- The service mark is a label only: the scope follows the one-active-scope rule and is closed out like any other scope.
- Starting a service scope leaves the original scope's closeout record, checked by hash, and its warranty records unchanged.
- For an archived project, the action first asks to un-archive it.

**Refusals and edge cases**
- When two people use Start service visit at the same moment, one service scope is created and the second person is taken to it.
- While a scope is active, Start service visit is not offered.

**Limits and values**
- A service scope is named "Service visit" followed by the date, and the name can be changed. (CE-34 · value)

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R2, R7, R23
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.19: Start a service visit when no scope is active"
