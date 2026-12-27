---
tracker_id: "SCRUM-183"
type: epic
title: "Story 2.18: Undo and redo my own recent edits"
parent: "initiative-shared-project"
covers: ["R5", "R18"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.18: Undo and redo my own recent edits

## Description

As a designer, I want to undo and redo my own recent edits, so that slips are cheap to fix.

## Outcome

Slips are cheap to fix.

## Source criteria

As a designer, I want to undo and redo my own recent edits, so that slips are cheap to fix.

Covers: FR-21 (undo and redo), FR-5 (undo of an alignment), AD-7.

**Core behaviour**
- Undoing my own recent edit records a new reversal in the change log, and the item returns to its earlier value.
- Redoing an undone edit records a new operation, and the item returns to the value I had set.
- Making a new edit after an undo clears the redo list.
- Undoing an applied plan alignment restores the earlier alignment.
- Deleting an unused floor or building can be undone, and it returns with the same identity.
- Deleting a route, an obstruction or a zone can be undone, and it returns with the same identity.
**Refusals and edge cases**
- If someone else has since changed the item, or something that depends on it, my undo or redo is refused with an explanation that names the later change, and nothing of theirs is changed.
- Undo never removes or alters a survey entry or a photo.
- A retried undo or redo is applied once only.
**Limits and values**
- Undo and redo cover my last 40 edits made in the open page. (CB-21 · value)
- Reloading the page or signing out empties both lists.

Notes: Left to later stories: full revision restore, a separate guarded action (story 4.2); undo and a port reassigned by someone else (story 7.8).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R5, R18
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.18: Undo and redo my own recent edits"
