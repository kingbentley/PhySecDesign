---
tracker_id: "SCRUM-61"
type: epic
title: "Story 3.5: Plan workspace regrouped"
parent: "initiative-workspace"
covers: []
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 3.5: Plan workspace regrouped

## Description

As a designer, I want grouped tools and a docked analysis summary, so that the map is not covered and tools are easy to find.

## Outcome

The map is not covered and tools are easy to find.

## Source criteria

As a designer, I want grouped tools and a docked analysis summary, so that the map is not covered and tools are easy to find.

Covers: UX 7.1, decision D5, audit findings A7, A8, A9, A12. Screens: S-03.

**Core behaviour**
- The left panel shows buildings and floors as a tree, each floor with its device count.
- Adding, renaming and deleting floors and buildings (story 2.6) is done in the left panel, not in a dialog.
- The tool dock has six groups: Select, Place, Draw, Annotate, Route and Note.
- Each group opens a short menu and remembers the last tool used in it.
- Every tool the prototype offered is in one of the groups: equipment types under Place; wall, obstruction, zone and analysis boundary under Draw; Measure under Annotate; survey note and photo under Note.
- The analysis strip replaces the floating card and shows the active analysis, its basis, target height, sampling, status chip and legend.
- Layers are grouped as Equipment, Analysis, Site and Connections, each with a visibility control, with a note beside them that hiding a layer does not change totals.
- With nothing selected, the right panel shows the floor's drawing, alignment, analysis settings and combined results.
**Refusals and edge cases**
- Plan alignment handles appear only while the plan is unlocked and Alignment is open, and never in the Installation view.
**Limits and values**
- At 1440 × 900 and at 1280 × 720 the analysis strip overlaps neither the dock nor the scale bar. (CB-40 · value)

Notes: Uses the shared classes and components of story 1.21 under standing rule 17; a part this story adds becomes shared only when a second screen needs it. Left to later stories: attention marks on floors (story 5.18); Awaiting placement in Place and the left panel (story 6.6); the annotation tools in the Annotate group (story 7.5). Parts this story introduces, such as the tool menu and the layers tree, are not shared in advance.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-workspace/initiative-workspace.md, section Requirements
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 3.5: Plan workspace regrouped"
