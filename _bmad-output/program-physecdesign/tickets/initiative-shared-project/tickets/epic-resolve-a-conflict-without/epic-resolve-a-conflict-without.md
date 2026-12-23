---
tracker_id: "SCRUM-75"
type: epic
title: "Story 2.5: Resolve a conflict without losing either edit"
parent: "initiative-shared-project"
covers: ["R18", "R21"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.5: Resolve a conflict without losing either edit

## Description

As a designer, I want a clash on the same item shown side by side, so that I can choose what to keep.

## Outcome

I can choose what to keep.

## Source criteria

As a designer, I want a clash on the same item shown side by side, so that I can choose what to keep.

Covers: FR-42, FR-21 (Conflict status). Screens: S-F7 pattern on desktop.

**Core behaviour**
- When two browsers edit the same camera and both save, the first save is accepted and the second becomes a conflict.
- The conflict is shown on the item and keeps its pending values.
- When two browsers edit different cameras and both save, both succeed.
- The header save status shows Conflict with a count, and its list includes the conflicting items.
- Opening a conflict shows, for each field that differs, the saved value, who saved it and when, beside the pending value.
- For each field the user keeps the saved value or reapplies their own.
- Choosing the saved value for every field clears the conflict and saves nothing.
**Refusals and edge cases**
- Saving the reapplied choices checks the item's version again; if the item has changed once more, a new conflict is shown and nothing is overwritten.
- An edit left Unsaved during a lost connection, whose item someone else changed meanwhile, becomes a conflict on reconnection and does not overwrite the other person's change.
- A conflict stays on the page until the user resolves it, and is never merged or dropped without the user's choice.
- An operation that changes several items is applied completely or not at all: if one of its items conflicts, none of its changes is saved.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R18, R21
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.5: Resolve a conflict without losing either edit"
