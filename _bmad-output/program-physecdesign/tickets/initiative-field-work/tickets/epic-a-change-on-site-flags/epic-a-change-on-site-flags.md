---
tracker_id: "SCRUM-138"
type: epic
title: "Story 5.13: A change on site flags the checks it affects"
parent: "initiative-field-work"
covers: ["R9", "R19", "R23"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.13: A change on site flags the checks it affects

## Description

As a technician, I want a change on site to flag the checks it puts in doubt, so that nothing stays passed for a condition that no longer exists.

## Outcome

Nothing stays passed for a condition that no longer exists.

## Source criteria

As a technician, I want a change on site to flag the checks it puts in doubt, so that nothing stays passed for a condition that no longer exists.

Covers: FR-28, FR-44 (follow-up flags), FR-55 (follow-up after a reversed Installed mark).

**Core behaviour**
- Needs review and Retest required are shown as flags beside a check, each linked to the change that caused it, the affected device and a reason.
- A flag is not an outcome, and the earlier attempt keeps its recorded outcome.
- A check flagged Retest required is not counted as passed.
- Moving or re-aiming a tested camera, or changing its height or lens, keeps the old attempt and flags its placement, mounting and image checks Retest required.
- A recorded change of equipment or configuration flags that device's settings and function checks Retest required.
- A recorded route change flags the link checks of the devices at the route's ends Retest required.
- A recorded change to a shared switch or power supply lists the devices whose routes end on it as affected and flags their link and function checks Needs review. (CD-16 · reading)
- The same list states that other effects are uncertain and need review.
- After an actual move, coverage and other results on the Current basis are recalculated for the new position.
- Reversing an Installed mark flags the device's Configured mark, its recorded check results and its evidence Needs review, linked to the reversal.
- Changing an obstruction or a zone's coverage target recalculates the analysis and flags Needs review each check that names that zone, range or obstruction. (CD-17 · reading)
- Flag chips are shown on the device sheet and in the inspector header.

**Refusals and edge cases**
- A cost-only edit, a note or formatting edit, or hiding a layer flags nothing.
- An edit to the proposed design that changes nothing recorded on site, and nothing a check names, flags nothing.

**Access and restore**
- A revision restore leaves flags unchanged.

Notes: Left to later stories: flags from definition and template changes, and how a flag is cleared (story 5.14); flags for removed, restored and replaced devices (story 6.12, story 6.13 and story 6.14); flags from port and power-connection changes (story 7.7); Needs connection review (story 6.12 and story 7.8).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R9, R19, R23
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.13: A change on site flags the checks it affects"
