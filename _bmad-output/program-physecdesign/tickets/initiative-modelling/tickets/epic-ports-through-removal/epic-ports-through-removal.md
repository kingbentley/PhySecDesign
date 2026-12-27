---
tracker_id: "SCRUM-107"
type: epic
title: "Story 7.8: Ports through removal, restoration and draft deletion"
parent: "initiative-modelling"
covers: ["R12", "R13", "R16"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 7.8: Ports through removal, restoration and draft deletion

## Description

As a designer, I want ports handled deliberately when a device is removed, restored or deleted, so that a port is never freed or taken back by a side effect.

## Outcome

A port is never freed or taken back by a side effect.

## Source criteria

As a designer, I want ports handled deliberately when a device is removed, restored or deleted, so that a port is never freed or taken back by a side effect.

Covers: FR-53 (port dispositions), FR-55 (ports on Delete draft and undo), FR-68 (attention count). Screens: S-12.

**Core behaviour**
- The removal review of story 6.12 also lists the device's port and terminal assignments, each with a disposition: retained and disconnected, reused, removed, or unresolved.
- An unresolved port disposition is flagged Needs connection review and is included in the attention count.
- After a removal the device's demand is gone, and its former port keeps its allocation and is not shown as Free until someone releases or reassigns it. (CE-38 · reading)
- Recording the removal of a switch flags its port assignments for review and archives no downstream device.
- Restoring a device under story 6.13 offers its earlier port as a historical choice and does not reinstate it.
- Delete draft on a proposed device with a planned port assignment lists the assignment in its preview and, on confirmation, releases only that device's own reservation. (CE-39 · reading)

**Refusals and edge cases**
- Reconnecting a restored device cannot take a port now assigned to another device.
- A device with a Current installation port assignment is not eligible for Delete draft, and the reason is listed.
- A Delete draft sent from a stale view, after someone assigned the device a port, is refused with the reason.
- Undoing a draft deletion or a bulk cleanup does not reclaim a port that has since been assigned to another device, and the undo reports it.

**Access and restore**
- A revision restore leaves port dispositions from removals unchanged.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-modelling/initiative-modelling.md, section Requirements, R12, R13, R16
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 7.8: Ports through removal, restoration and draft deletion"
