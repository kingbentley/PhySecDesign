---
tracker_id: "SCRUM-62"
type: epic
title: "Story 7.4: Doors and gates with linked components"
parent: "initiative-modelling"
covers: ["R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 7.4: Doors and gates with linked components

## Description

As a designer, I want a door or gate to be its own record linked to its reader, contact, lock and controller, so that an opening can be read as a whole without any component being counted twice.

## Outcome

An opening can be read as a whole without any component being counted twice.

## Source criteria

As a designer, I want a door or gate to be its own record linked to its reader, contact, lock and controller, so that an opening can be read as a whole without any component being counted twice.

Covers: FR-49. Screens: S-08 Doors and gates.

**Core behaviour**
- Equipment gains a Doors and gates tab. A door or gate has its own identifier, location and details, and can exist with no components.
- Door D-01 links to its reader, contact, lock and controller. A link can carry a side or direction label.
- Each linked component stays a separate record with its own identifier, location, cost, planned action, work marks, checks and notes.
- The door lists its components, each component names its door, and the equipment schedule shows the relationship.
- Linking the same controller to D-02 creates no second purchase line and no second demand.
- A door with its own entered price appears as its own estimate line, and the costs of its components are not added to that line.
- A retained door can receive a proposed new reader. The door gets no purchase line and no Installed mark from it.
- Removing a link keeps the component and its evidence.
- Recording the removal of a linked component lists the door link in the removal review of story 6.12, and the link is kept as history on the door.

**Refusals and edge cases**
- Creating a link creates no cable, no port assignment and no power demand, and marks nothing installed or tested.

**Access and restore**
- A revision restore returns the links in which the door or the component is Proposed, and leaves links between two Existing records unchanged. (CE-35 · reading)

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-modelling/initiative-modelling.md, section Requirements, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 7.4: Doors and gates with linked components"
