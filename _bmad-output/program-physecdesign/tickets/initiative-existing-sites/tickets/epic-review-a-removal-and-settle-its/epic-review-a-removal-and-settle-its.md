---
tracker_id: "SCRUM-133"
type: epic
title: "Story 6.12: Review a removal and settle its cable ends"
parent: "initiative-existing-sites"
covers: ["R3", "R4", "R14", "R24", "R26"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.12: Review a removal and settle its cable ends

## Description

As a technician, I want to see what a removal leaves behind and say what became of each cable, so that open work and loose ends stay visible.

## Outcome

Open work and loose ends stay visible.

## Source criteria

As a technician, I want to see what a removal leaves behind and say what became of each cable, so that open work and loose ends stay visible.

Covers: FR-53 (cable ends and dispositions), FR-35 (reconciling connections), FR-33 (removed equipment and connection context), FR-68 (attention count), NFR-1. Screens: S-04, S-12.

**Core behaviour**
- Before a removal is confirmed, a review lists the device's cable ends, its open issues, its required retests and any open reliability run that covers it.
- Each affected cable end gets a disposition: retained and disconnected, reused, removed, or unresolved.
- Unresolved is allowed and is flagged Needs connection review.
- An unresolved disposition can be set later from the cable, which clears the flag.
- The cable keeps its run identifier, route, lengths, notes and evidence.
- The device's connection to the cable is ended and kept as history.
- A cable is archived only when its own removal is recorded.
- Recording the removal of a switch flags the cable ends connected to it for review and archives no other device.
- Open issues and required retests on the device stay in the remaining-work list after removal. Removal resolves no issue.
- An open reliability run that covers the device is flagged and keeps running.
- The project list's attention count of story 5.18 includes cable ends flagged Needs connection review. (CE-17 · reading)
- A closeout record written from this story on, and its Closeout package, list removed and replaced equipment and the retained, reassigned, removed and unresolved cable ends, with historical ends shown apart from current connections.

**Refusals and edge cases**
- The removal and its dispositions are saved as one operation. A stale tab cannot leave a cable end actively connected to a removed device.

**Access and restore**
- A revision restore leaves cable-end dispositions and ended connections unchanged.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R3, R4, R14, R24, R26
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.12: Review a removal and settle its cable ends"
