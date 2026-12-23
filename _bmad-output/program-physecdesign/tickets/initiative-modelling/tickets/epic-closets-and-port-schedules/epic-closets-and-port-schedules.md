---
tracker_id: "SCRUM-82"
type: epic
title: "Story 7.6: Closets and port schedules"
parent: "initiative-modelling"
covers: ["R10", "R14"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 7.6: Closets and port schedules

## Description

As a designer, I want to record equipment closets and which device is on which switch port, so that the network side of the design is written down.

## Outcome

The network side of the design is written down.

## Source criteria

As a designer, I want to record equipment closets and which device is on which switch port, so that the network side of the design is written down.

Covers: FR-51 (closets, port schedule, assignments), FR-60 (closets block floor deletion). Screens: S-12.

**Core behaviour**
- The Connections area replaces its "not available yet" message with Closets and port schedules.
- A closet has a name, a stable identifier and a floor location. It groups its actual cabinets, switches, controllers, recorders and power supplies, and adds no cost and no load.
- Renaming or regrouping a closet moves no device and redraws no route.
- Each switch has a port schedule. A port shows label, type, endpoint, cable reference and power.
- Allocation (Free, Reserved, Assigned) and availability (Usable, Unavailable, Unknown) are separate columns.
- A port on another floor can be planned for a camera before a route exists, and shows that the route is missing.
- A port can be reserved with unknown power.
- Current installation and Proposed design assignments are kept separately.
- The inspector's Work tab shows a device's port assignments on each basis, with a link to the port schedule.
- The device sheet shows the device's closet, port and cable reference.
- A connection on an Unavailable port keeps its record and shows a warning.
- A controller terminal creates no Ethernet port and no power source, and a device wired to a controller uses no switch port.
- A cable whose end disagrees with its port assignment is shown as a discrepancy on both.

**Refusals and edge cases**
- Assigning a port sets no Installed mark and passes no check.
- A floor that holds a closet cannot be deleted, and the refusal lists the closet.

**Access and restore**
- A revision restore returns proposed port assignments and reservations, and leaves current assignments and port availability unchanged.
- A revision restore leaves closets and their grouping unchanged. (CE-36 · reading)

Notes: Left for later: conflicting claims, power and capacity (story 7.7); ports through removal, restoration and draft deletion (story 7.8); cable runs in Connections (story 7.9).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-modelling/initiative-modelling.md, section Requirements, R10, R14
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 7.6: Closets and port schedules"
