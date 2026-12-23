---
tracker_id: "SCRUM-167"
type: epic
title: "Story 2.15: Cable routes on one floor"
parent: "initiative-shared-project"
covers: ["R9"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.15: Cable routes on one floor

## Description

As a designer, I want to draw and edit routes between devices on a floor, so that cable can be estimated.

## Outcome

Cable can be estimated.

## Source criteria

As a designer, I want to draw and edit routes between devices on a floor, so that cable can be estimated.

Covers: FR-9 (base).

**Core behaviour**
- A route is drawn between two devices on one floor with waypoints and a cable type.
- The route shows a length estimate labelled as an estimate, in the floor's own scale.
- Each route has a run identifier that does not change when the route is edited.
- Moving an endpoint device or a waypoint updates the estimate.
- A floor's routes are requested when the floor is opened, not when the project is opened.
**Refusals and edge cases**
- Deleting a device that a route ends on does not delete the route, as it did in the prototype: the route stays, with that end shown as unassigned and marked for review.
- A route with an unassigned end is still counted in cable totals and is listed as needing review. (CB-18 · reading)
**Access and restore**
- Proposed routes are design content that a revision restore returns to the revision's values.

Notes: Left to later stories: the dependency preview before a connected draft is deleted (story 2.19); removal of an installed device (story 6.11) and the review of its cable ends (story 6.12); runs between floors (story 7.9) and the length ledger (story 7.10).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R9
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.15: Cable routes on one floor"
