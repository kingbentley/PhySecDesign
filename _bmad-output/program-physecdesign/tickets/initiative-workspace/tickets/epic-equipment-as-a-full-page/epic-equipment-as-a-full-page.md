---
tracker_id: "SCRUM-71"
type: epic
title: "Story 3.6: Equipment as a full page"
parent: "initiative-workspace"
covers: ["R2", "R4", "R6"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 3.6: Equipment as a full page

## Description

As a designer, I want the schedule as a full table with filters, so that a large property is workable.

## Outcome

A large property is workable.

## Source criteria

As a designer, I want the schedule as a full table with filters, so that a large property is workable.

Covers: FR-8, FR-68 (Viewer export), NFR-6, audit finding A1. Screens: S-08.

**Core behaviour**
- The Equipment page replaces the prototype's Equipment dialog, and its table shows the 600 devices of the fixture from story 2.11 with a sticky header.
- Each row shows the device's identifier, label, name, type, model, room or area, building, floor and lifecycle.
- A column chooser hides and shows columns.
- Search covers identifier, label, name, room or area, and model.
- Filters cover building, floor, type and lifecycle.
- The basis control from story 2.10 is at the top of the table, and the table lists the devices of the selected basis.
- Choosing a row opens that device's properties in a panel beside the table.
- Locate opens the device's floor with the device selected.
- The table has three segments: Placed, Awaiting placement and Historical; the last two are present and each says that it has no records yet.
- The filtered table exports as a CSV file holding the rows and columns shown.
- The exported file names the project, the basis and the time of export. (CB-41 · value)
**Refusals and edge cases**
- A search or filter with no matches says so; it does not show an empty table without explanation.
- A deleted draft is not listed under Historical, or in any other segment.
**Limits and values**
- Search and filter results appear within 1 second on the fixture.
- While the table is scrolled from its first row to its last, no main-thread task lasts longer than 200 ms. (CB-42 · value)

Notes: Uses the shared classes and components of story 1.21 under standing rule 17; a part this story adds becomes shared only when a second screen needs it. Left to later stories: the tabbed side panel (story 3.7); Historical filled by cancelled and corrected records (story 4.14) and removed devices (story 6.11); Awaiting placement (story 6.6); multi-select for bulk cleanup (story 6.7); the Doors and gates tab (story 7.4).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-workspace/initiative-workspace.md, section Requirements, R2, R4, R6
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 3.6: Equipment as a full page"
