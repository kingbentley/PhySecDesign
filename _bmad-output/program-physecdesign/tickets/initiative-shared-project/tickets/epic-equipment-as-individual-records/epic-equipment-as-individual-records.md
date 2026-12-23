---
tracker_id: "SCRUM-129"
type: epic
title: "Story 2.10: Equipment as individual records, findable across the property"
parent: "initiative-shared-project"
covers: ["R7", "R8", "R20"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.10: Equipment as individual records, findable across the property

## Description

As a designer, I want every device kept as its own record with a stable identity, so that it can be found, located and followed through its life.

## Outcome

It can be found, located and followed through its life.

## Source criteria

As a designer, I want every device kept as its own record with a stable identity, so that it can be found, located and followed through its life.

Covers: FR-7 (base), FR-8 (base), FR-41 (Current and Proposed, base). Screens: S-03, S-08.

**Core behaviour**
- Two similar devices each have their own unchanging identifier and their own label, shown in the plan and in the equipment list.
- Every device has a lifecycle value of Proposed, Existing or Removed, and a newly placed device is Proposed.
- An Editor can set a device to Proposed or Existing, as the prototype's status field allows. (CB-08 · reading)
- A device once saved as Existing is marked as having been recorded as existing, and that mark stays if it is set back to Proposed. (CB-09 · reading)
- A device has an optional "Room or area" text field, shown with its other details. (CB-10 · reading)
- The plan and the equipment list have a basis control with Current installation and Proposed design, and the basis in use is always labelled.
- Current installation shows Existing devices only, and Proposed design shows Existing and Proposed devices. (CB-11 · reading)
- Choosing a placed device in the equipment list opens its floor with the device selected.
- Search by identifier, label, name, room or area, and model returns correct results.
- An Editor can delete a Proposed device that was never recorded as existing, as the prototype allows.
- A number used in a device's label is not given to another device in the project, even after the first is deleted. (CB-47 · reading)
- A device's notes keep their line breaks, and text over the length limit is refused with the limit named, never cut.
- On a touch screen, a swipe that starts on a device that is not selected moves the map and not the device. (CB-48 · reading)
**Refusals and edge cases**
- A device placed after moving the map past the 180 degree line is saved with a valid position.
- Removed cannot be chosen as a lifecycle value.
- A device that is or has been Existing has no delete control. (CB-12 · reading)
**Access and restore**
- A revision restore replaces Proposed devices and their positions with the revision's, and leaves the recorded attributes of Existing devices unchanged.

Notes: Left to later stories: more equipment types (story 4.3); Delete draft with its Undo and preview (story 2.19); correcting a device wrongly recorded as existing (story 4.14); Installed making an add-new device Existing (story 5.4); existing-site inventory, condition and provenance (story 6.1); the Changes basis (story 6.9); removal and the Removed value (story 6.11).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R7, R8, R20
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.10: Equipment as individual records, findable across the property"
