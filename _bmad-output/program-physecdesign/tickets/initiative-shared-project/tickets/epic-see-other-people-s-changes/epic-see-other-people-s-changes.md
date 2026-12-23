---
tracker_id: "SCRUM-63"
type: epic
title: "Story 2.4: See other people's changes within seconds"
parent: "initiative-shared-project"
covers: ["R2", "R27"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.4: See other people's changes within seconds

## Description

As a designer, I want changes saved by someone else to appear without reloading, so that we work from the same picture.

## Outcome

We work from the same picture.

## Source criteria

As a designer, I want changes saved by someone else to appear without reloading, so that we work from the same picture.

Covers: FR-2, FR-69, AD-6, AD-7.

**Core behaviour**
- With two browsers on one project, a change saved in one is shown in the other within 5 seconds, without a reload.
- A tab that regains focus checks for changes at once.
- Each accepted operation adds one change-log entry with the actor's account and name at that time, the session, the time, and the values before and after.
- A member who opens the project after being away sees the current saved state, however many changes were made meanwhile.
**Refusals and edge cases**
- While a form is being filled in or an item is being dragged, an incoming change to that item does not replace the local input.
- The user is told that the item was updated and by whom.
- A hidden tab does not check for changes.
- The automatic check for changes, including the one made when a tab regains focus, does not extend the session.
- When the session ends, the page stops checking for changes and shows the sign-in prompt of story 1.6.
- A change-log entry cannot be edited or removed through any route.
**Access and restore**
- A revision restore adds entries to the change log and removes none.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R2, R27
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.4: See other people's changes within seconds"
