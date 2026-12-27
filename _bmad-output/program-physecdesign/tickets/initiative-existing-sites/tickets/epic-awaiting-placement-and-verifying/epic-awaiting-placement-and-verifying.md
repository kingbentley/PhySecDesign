---
tracker_id: "SCRUM-76"
type: epic
title: "Story 6.6: Awaiting placement, and verifying on site"
parent: "initiative-existing-sites"
covers: ["R1", "R17", "R18"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.6: Awaiting placement, and verifying on site

## Description

As a technician, I want to find imported records that have no position, check them against what is really there and place them, so that the inventory becomes a verified survey.

## Outcome

The inventory becomes a verified survey.

## Source criteria

As a technician, I want to find imported records that have no position, check them against what is really there and place them, so that the inventory becomes a verified survey.

Covers: FR-56, FR-57, FR-8 (Awaiting placement). Screens: S-08, S-F5, S-F6.

**Core behaviour**
- The Awaiting placement list is searchable and can be filtered by building, floor or room hint.
- The count of records awaiting placement stays visible while one floor is shown.
- Choosing an unplaced record in the equipment list opens its Awaiting placement entry, not a floor.
- An unplaced record has no coverage and no test result.
- Capacity estimates still count an unplaced device's applicable demand.
- Coverage results state how many devices are omitted because they are unplaced.
- On a phone, a technician can confirm or correct each value. A confirmed value becomes Site-confirmed, and the imported value stays in view as the earlier source.
- The technician places the record with the crosshair on a chosen floor. It keeps its identifier and import history, and no second device is created.
- A device found on site that was not in the spreadsheet can be added from the same screen as an Existing device.
- A project with no spreadsheet can be surveyed by adding every device by hand.
- The field shell's filtered lists gain "Awaiting placement" and "Not site-confirmed". (CE-06 · value)

**Refusals and edge cases**
- Placing sets no Installed mark, confirms no other value and passes no check.

**Access and restore**
- A revision restore leaves placements made here and Site-confirmed values unchanged.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R1, R17, R18
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.6: Awaiting placement, and verifying on site"
