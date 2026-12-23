---
tracker_id: "SCRUM-106"
type: epic
title: "Story 6.9: Current installation, Proposed design and Changes"
parent: "initiative-existing-sites"
covers: ["R3", "R10"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.9: Current installation, Proposed design and Changes

## Description

As a designer, I want to see the site as it is, as it will be, and the difference, so that everyone reads the same plan of the upgrade.

## Outcome

Everyone reads the same plan of the upgrade.

## Source criteria

As a designer, I want to see the site as it is, as it will be, and the difference, so that everyone reads the same plan of the upgrade.

Covers: FR-41, FR-33 (planned actions in the Design package). Screens: S-11.

**Core behaviour**
- The basis control gains Changes beside Current installation and Proposed design.
- A planned replacement leaves the old device in Current installation and shows the new one in Proposed design.
- Proposed counts include the replacement and not the predecessor, unless the predecessor is marked to remain.
- A planned relocation shows the planned position in Proposed design and the current position in Current installation.
- A planned Remove leaves the device in Current installation and takes it out of Proposed design.
- Changes draws relocation arrows and replacement pairs on the plan, with a list of devices grouped by action.
- The Changes list is followed by the cancellations and corrections made against the current issued design.
- A Faulty camera is not credited in a coverage estimate on the Current installation basis.
- A Faulty camera with a planned Service or reconfigure is credited on the Proposed basis and labelled as a planned return to service.
- A device with unknown specifications is shown as unassessed or estimated in each result, never as zero demand or as coverage.
- The Design package shows each device's planned action on plan sheets and in the equipment schedule, with retained equipment shown as context and not as a purchase.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R3, R10
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.9: Current installation, Proposed design and Changes"
