---
tracker_id: "SCRUM-154"
type: epic
title: "Story 6.14: Reconnect a restored device, or link a replacement"
parent: "initiative-existing-sites"
covers: ["R5", "R14"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.14: Reconnect a restored device, or link a replacement

## Description

As a technician, I want to reconnect a restored device deliberately, or record a different unit as its replacement, so that connections and history are never assumed.

## Outcome

Connections and history are never assumed.

## Source criteria

As a technician, I want to reconnect a restored device deliberately, or record a different unit as its replacement, so that connections and history are never assumed.

Covers: FR-36 (replacement), FR-53 (reconnection and reuse).

**Core behaviour**
- A restored device's earlier cable connections are offered as historical choices and are not reinstated.
- Reconnecting a cable end is an explicit step.
- A different physical replacement has a new identifier linked to its predecessor.
- Predecessor and replacement each keep their own history, results and counts.
- The link can be followed in both directions.
- A retained cable chosen for the replacement keeps its run identifier and creates no purchase line.
- The replacement inherits no installation evidence and no pass from the predecessor.

**Refusals and edge cases**
- Reconnecting cannot take a cable end that is now connected to another device.
- Reconnecting cannot bring back a removed cable.

**Access and restore**
- A revision restore leaves reconnections and the links between a predecessor and its replacement unchanged.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R5, R14
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.14: Reconnect a restored device, or link a replacement"
