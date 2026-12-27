---
tracker_id: "SCRUM-29"
type: epic
title: "Story 3.2: Eight areas, each with its own address"
parent: "initiative-workspace"
covers: ["R1"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 3.2: Eight areas, each with its own address

## Description

As a designer, I want to move between the areas of a project and return to one by its address, so that the whole job has a place.

## Outcome

The whole job has a place.

## Source criteria

As a designer, I want to move between the areas of a project and return to one by its address, so that the whole job has a place.

Covers: UX 5.2, FR-2 (views). Screens: S-02.

**Core behaviour**
- Overview, Plan, Equipment, Connections, Costs and capacity, Field work, Issues and Records are separate routes, each loaded when first opened.
- A direct address or a reload opens the same area.
- Overview shows the active scope's name and state, each floor with its device count, and recent activity from the change log.
- The Materials and Capacity dialogs open as the Costs and capacity page, with the content they have after story 2.2.
- Records is a timeline page, newest first, to which later stories add their entries; at this story it says that it holds no records yet.
- Connections, Field work and Issues each say plainly that the area is not available yet.
**Refusals and edge cases**
- A direct address to an area of a project the user does not belong to is refused.
- No placeholder figures or sample records are shown anywhere in the frame or the areas.

Notes: Left to later stories: Equipment as a page (story 3.6); the first Records entries, named revisions (story 4.1); the estimate (story 4.5) and capacity estimates (story 4.6) on the Costs and capacity page; Field work (story 5.1); Issues (story 5.17); Connections, with closets and ports (story 7.6) and cable runs (story 7.9).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-workspace/initiative-workspace.md, section Requirements, R1
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 3.2: Eight areas, each with its own address"
