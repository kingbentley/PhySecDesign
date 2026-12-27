---
tracker_id: "SCRUM-74"
type: epic
title: "Story 7.5: Site annotations"
parent: "initiative-modelling"
covers: ["R9", "R14"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 7.5: Site annotations

## Description

As a designer, I want to mark fences, entrances, directions, notes and dimensions on a plan, so that the drawing explains the site without changing any analysis.

## Outcome

The drawing explains the site without changing any analysis.

## Source criteria

As a designer, I want to mark fences, entrances, directions, notes and dimensions on a plan, so that the drawing explains the site without changing any analysis.

Covers: FR-50, FR-60 (annotations block floor deletion). Screens: S-07.

**Core behaviour**
- Fence lines, entrance markers, direction arrows, text callouts with an optional leader line, and two-point dimensions can be drawn on any plan, including an outdoor site plan.
- Each annotation has a name and a stable identifier.
- An annotation can be selected, moved, edited, restyled with a colour and line style, locked, hidden and deleted.
- Each annotation shows a text label, so its meaning does not depend on colour.
- Annotations are the same after save, undo and reload.
- A dimension on a plan with a valid scale shows its length with units, labelled as an estimate from the plan.
- An entrance marker can reference a gate, and a callout can reference a photo or an issue. Neither creates another record or moves the one referenced.
- Hiding or deleting markup changes no coverage result, equipment count or power demand, and does not hide the remaining-work list.

**Refusals and edge cases**
- A locked annotation cannot be moved or edited until it is unlocked.
- A fence line blocks no camera view until an obstruction is added. The offer to add one appears once for each line.
- A dimension on a plan without a valid scale reads "Scale unknown".
- A dimension creates no cable route and no supply quantity.
- Deleting a callout keeps the photo or issue it referenced.
- A floor that holds an annotation cannot be deleted, and the refusal lists the annotations.

**Access and restore**
- Annotations are saved in a named revision and returned by a revision restore.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-modelling/initiative-modelling.md, section Requirements, R9, R14
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 7.5: Site annotations"
