---
tracker_id: "SCRUM-56"
type: epic
title: "Story 4.3: More equipment types and device fields"
parent: "initiative-design-and-issue"
covers: ["R2"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.3: More equipment types and device fields

## Description

As a designer, I want to record doors, gates, controllers, locks, power supplies, recorders and custom equipment, so that the design covers the whole system and not only cameras and sensors.

## Outcome

The design covers the whole system and not only cameras and sensors.

## Source criteria

As a designer, I want to record doors, gates, controllers, locks, power supplies, recorders and custom equipment, so that the design covers the whole system and not only cameras and sensors.

Covers: FR-7.

**Core behaviour**
- Doors, gates, access controllers, locks and strikes, request-to-exit devices, low-voltage power supplies, recorders and custom equipment can each be created, placed on a floor and edited.
- Each new record has its own unchanging identifier, a type, a model, mounting details, a location and notes, and lifecycle Proposed by default.
- Each new type appears in the plan, the equipment schedule and its export, and in search.
- Cameras record enclosure type and alarm interface, and both show in the schedule.
- Every device, of the earlier types and the new ones, has optional fields for serial number, IP address and MAC address. They show in the inspector and the equipment schedule.

**Refusals and edge cases**
- A door-contact record created before this story is still a contact afterwards and is not turned into a door.
- Creating a door, gate or custom record creates no other record: no components, no cables, no connections.
- A new record's model and specification fields are empty until someone fills them.
- Recording an enclosure type or an alarm interface creates no connection.

**Limits and values**
- An empty enclosure type, alarm interface, serial number, IP address or MAC address reads "Not recorded".

**Access and restore**
- A revision holds devices of the new types with their fields, and a restore treats them as story 4.2 treats any device.
- A proposed device of a new type is eligible for Delete draft on the conditions of story 2.19.

Notes: Left to later stories: linked components of doors and gates (story 7.4).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R2
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.3: More equipment types and device fields"
