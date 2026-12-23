---
tracker_id: "SCRUM-85"
type: epic
title: "Story 2.6: Buildings and floors on the server, with guarded deletion"
parent: "initiative-shared-project"
covers: ["R1", "R24"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.6: Buildings and floors on the server, with guarded deletion

## Description

As a designer, I want buildings and floors kept as separate records, so that each floor's content stays independent and nothing referenced can be deleted by accident.

## Outcome

Each floor's content stays independent and nothing referenced can be deleted by accident.

## Source criteria

As a designer, I want buildings and floors kept as separate records, so that each floor's content stays independent and nothing referenced can be deleted by accident.

Covers: FR-1, FR-60. Screens: S-03 left panel.

**Core behaviour**
- With several floors, switching between them shows each floor's own drawing placement, equipment, routes, obstructions, zones, notes and analysis settings.
- Content and results from one floor never appear on another.
- A renamed floor or building keeps its identity.
- A new floor that reuses an earlier name has a new identity.
- Opening a project loads its list of buildings and floors and the content of the selected floor only.
- Another floor's content is requested when that floor is first opened.
- A floor that holds no device, route, obstruction, zone or note can be deleted.
- A building with no floors can be deleted.
**Refusals and edge cases**
- Deleting a floor that holds any device, route, obstruction, zone or note is refused, the blocking records are listed, and the floor and its content are unchanged.
- Hiding layers or clearing the visible plan does not make a floor eligible for deletion.
- Deleting a building that still has a floor is refused, with its floors listed.
- The last remaining floor of a project, and the last remaining building, cannot be deleted, and the reason is shown. (CB-04 · reading)
- A deletion requested from a stale view, after content was added to the floor in another browser, is refused with the new content listed.
- A refused deletion never deletes or moves any other record.
**Access and restore**
- A revision restore deletes no building or floor and renames none. (CB-05 · reading)

Notes: Left to later stories, each adding its own blocking record to the deletion rule: a stored plan (story 2.9); survey entries (story 2.16); a saved revision that holds the floor (story 4.1); a floor-level site check with an attempt (story 5.16); a closeout record that holds the floor (story 5.24); a removed device's last location (story 6.11); annotations (story 7.5); a closet (story 7.6); a riser reference (story 7.9). Undoing a floor or building deletion is story 2.18. The plan-switch timing is story 2.11.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R1, R24
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.6: Buildings and floors on the server, with guarded deletion"
