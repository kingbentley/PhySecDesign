---
tracker_id: "SCRUM-72"
type: epic
title: "Story 5.5: Reverse a mistaken mark"
parent: "initiative-field-work"
covers: ["R23"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.5: Reverse a mistaken mark

## Description

As a technician, I want to take back an Installed or Configured mark I set by mistake, so that the record does not claim work that was not done.

## Outcome

The record does not claim work that was not done.

## Source criteria

As a technician, I want to take back an Installed or Configured mark I set by mistake, so that the record does not claim work that was not done.

Covers: FR-55 (reversing a mistaken Installed or Configured mark), the device state model. Screens: S-04 device menu.

**Core behaviour**
- The device menu of story 4.14 gains "Reverse installed mark". A mistaken Installed mark is reversed with a required reason.
- After the reversal an add-new device returns to Proposed and leaves Current installation.
- The device's notes, photos and other evidence stay attached.
- The reversal is listed in the device's history with actor, time and reason.
- A Configured mark can be cleared with a required reason, kept in the device's history.

**Refusals and edge cases**
- "Reverse installed mark" is not offered for a device that was Existing before the scope. A request for one is refused by the server and the device's lifecycle is unchanged.

**Access and restore**
- A device whose mark was reversed or cleared is still not offered Delete draft.
- A revision restore leaves reversals unchanged.

Notes: Left to later stories: the Needs review flags a reversal raises (story 5.13); reversing the mark of a relocated device and of a device that was Existing before the scope, which stays Existing (story 6.8).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R23
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.5: Reverse a mistaken mark"
