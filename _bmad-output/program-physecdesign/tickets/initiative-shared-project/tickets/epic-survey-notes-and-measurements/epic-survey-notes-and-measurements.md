---
tracker_id: "SCRUM-173"
type: epic
title: "Story 2.16: Survey notes and measurements as separate entries"
parent: "initiative-shared-project"
covers: ["R17", "R22", "R31"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.16: Survey notes and measurements as separate entries

## Description

As a designer, I want notes, measurements and installation constraints attached to a device or a point on the floor, so that what was found on site is kept with its place.

## Outcome

What was found on site is kept with its place.

## Source criteria

As a designer, I want notes, measurements and installation constraints attached to a device or a point on the floor, so that what was found on site is kept with its place.

Covers: FR-20 (base), FR-45 (scope on evidence), NFR-5 (site credentials kept out of notes). Screens: S-04 Evidence tab.

**Core behaviour**
- A note, a measurement with its unit or an installation constraint is added to a device or to a point on a floor as a separate entry showing its author's name and the time.
- Each entry records the active scope.
- The note form offers optional prompts for lighting, shadows, uneven terrain and mount rigidity, and leaving them empty is allowed.
- The answers to the prompts are shown with the entry and change no coverage result.
- Evidence is reached from the plan, by its pin, and from the device.
- Moving a device keeps its entries with it, and an entry attached to a point on the floor keeps its position.
- Two people adding entries to the same device at the same time both succeed, and both entries are shown.
**Refusals and edge cases**
- An entry being written is not discarded without asking: selecting something else, pressing Escape or changing floor keeps it or asks first. (CB-49 · reading)
- Adding an entry never changes or removes an earlier entry.
- A saved entry has no edit or delete control; a correction is added as a new entry. (CB-19 · decision)
- A retried addition does not create a duplicate entry.
- A device that holds a survey entry cannot be deleted, and the refusal names the entry.
- A floor that holds a survey entry cannot be deleted, and the refusal lists the entry.
**Limits and values**
- The entry form shows "Do not enter passwords or access codes for the site's systems." (CB-20 · value)
**Access and restore**
- Survey entries are not design content: a revision restore leaves every entry unchanged.

Notes: Left to later stories: photos (story 2.17); refusal of a new survey entry or photo while the project has no active scope (story 5.25).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R17, R22, R31
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.16: Survey notes and measurements as separate entries"
