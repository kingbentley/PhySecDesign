---
tracker_id: "SCRUM-121"
type: epic
title: "Story 6.10: Work scope categories"
parent: "initiative-existing-sites"
covers: ["R12"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.10: Work scope categories

## Description

As a designer, I want to mark each device and route as worked on now, only inspected, or only shown for reference, so that the estimate and the checks cover exactly the work in this scope.

## Outcome

The estimate and the checks cover exactly the work in this scope.

## Source criteria

As a designer, I want to mark each device and route as worked on now, only inspected, or only shown for reference, so that the estimate and the checks cover exactly the work in this scope.

Covers: FR-45. Screens: S-11.

**Core behaviour**
- The scope panel names the active scope and lists its revisions, its estimate and its evidence.
- Saving a second named revision keeps the same scope and the same estimate.
- Each device and route in the scope is Work now, Inspect or test only, or Reference only.
- The category is preselected from the planned action: Add new, Relocate, Service or reconfigure, Replace and Remove give Work now; None and Retain give Reference only. (CE-12 · reading)
- Changing a category is recorded with actor and time.
- The scope panel shows the estimate and the required checks that each category implies, and both update when a category changes.
- The applicable core checks of story 5.7 are required by default for each Work now device. (CE-13 · reading)
- An Inspect or test only device has no check required until an Editor selects the checks that apply to it.
- A Reference only device gets no checks.
- Reference-only equipment still counts in coverage and capacity and creates no purchase line.
- An Inspect or test only device can have a labour line without an equipment purchase.
- From this story on, the remaining-work list and the closeout count the Work now devices whose work is not recorded, and the required checks of Work now and Inspect or test only devices.
- A Work now device with a planned Add new, Relocate or Service or reconfigure, and a Replace successor, is listed until its Installed mark for the scope is set.
- A device with a planned Remove, and a Replace predecessor, is listed as "Removal not recorded" and is not counted as not installed. (CE-14 · value)

**Refusals and edge cases**
- A device with a planned action of None or Retain cannot be set to Work now, and the reason is shown.
- Moving an item out of Work now asks for a reason. (CE-15 · reading)
- Moving an item that has a required retest or an open issue to Reference only shows a warning and leaves that item in the remaining-work list.
- A Reference only device with unknown details and no selected checks adds nothing to the remaining-work list.

**Access and restore**
- Scope categories are saved in a named revision and returned by a revision restore.

Notes: Left for later: the recorded removal that clears a "Removal not recorded" row (story 6.11); a second scope, created by reopening (story 6.15).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R12
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.10: Work scope categories"
