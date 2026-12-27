---
tracker_id: "SCRUM-145"
type: epic
title: "Story 6.13: Restore the same device"
parent: "initiative-existing-sites"
covers: ["R5", "R15", "R26"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.13: Restore the same device

## Description

As a technician, I want to put an archived device back on the plan as the same record, so that its history follows the physical equipment.

## Outcome

Its history follows the physical equipment.

## Source criteria

As a technician, I want to put an archived device back on the plan as the same record, so that its history follows the physical equipment.

Covers: FR-36 (restore), FR-54, NFR-1.

**Core behaviour**
- A removed device's Historical record offers Restore. Restoring keeps the device's identifier and history and records who restored it and when.
- A restored device is Existing with condition Unknown. (CE-18 · reading)
- Restoring needs a position confirmed by the user on a current floor of the same property. The device never enters Awaiting placement.
- On an unchanged or renamed floor the former position is offered for confirmation.
- On a floor whose drawing, scale or alignment has changed, the position must be set again.
- A floor is matched by its identity, not its name: a different floor that now carries the original floor's name is not offered the former position.
- Earlier photos and attempts keep their former floor and location.
- Earlier passes are not counted for the restored device, and its checks are flagged Retest required. (CE-19 · reading)
- Restoring creates no purchase line.
- Cancelling leaves the device archived with its history intact.

**Refusals and edge cases**
- A restore is refused when the chosen floor has changed or been deleted, or the device has changed, since the restore screen opened. The choices made are kept for review.
- When the device's label or asset ID is now used by another active device, the restore asks for a label decision before it can be confirmed. (CE-20 · decision)
- With no scope active, a restore is refused with "not saved: no active scope — reopen first". (CE-21 · reading)

**Access and restore**
- A revision restore leaves a restored device, its new position and its restoration record unchanged.

Notes: Left for later: reconnecting cables and linking a replacement (story 6.14); reconnecting to a switch port (story 7.8).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R5, R15, R26
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.13: Restore the same device"
