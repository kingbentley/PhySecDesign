---
tracker_id: "SCRUM-117"
type: epic
title: "Story 5.11: Photos and notes as evidence for a check"
parent: "initiative-field-work"
covers: ["R2", "R12", "R30", "R31", "R32"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.11: Photos and notes as evidence for a check

## Description

As a technician, I want to take a photo for a check and see when it is really saved, so that a result never claims evidence that is not stored.

## Outcome

A result never claims evidence that is not stored.

## Source criteria

As a technician, I want to take a photo for a check and see when it is really saved, so that a result never claims evidence that is not stored.

Covers: FR-31 (photos and required evidence), FR-20 (prompts in the field), NFR-2, NFR-3, NFR-5 (site credentials kept out of notes). Screens: S-F4.

**Core behaviour**
- "Take photo" opens the camera and "Choose photo" opens the library.
- A photo taken from a check is attached to that attempt and shows the Uploading, Saved and Failed states of story 2.17.
- Where a check requires a photo, Pass is offered only once a photo has been attached to the attempt.
- Where a check requires a photo, a Pass recorded while the photo is Uploading or Failed reads "Pass pending evidence" and is not counted as passed until the photo is Saved. (CD-13 · decision)
- The field note form offers the optional prompts of story 2.16, and they can be skipped.
- The field note form and the explanation and reason fields of a check show story 2.16's warning against entering passwords or access codes for the site's systems.

**Access and restore**
- A revision restore leaves photos and notes attached to attempts unchanged.

**Evidence to record**
- Taking a photo and choosing one from the library are checked on a real iPhone in Safari, a real iPad in Safari and a real Android phone in Chrome.

Notes: Left to later stories: counting Pass pending evidence as outstanding (story 5.15 and story 5.23). The photo size limit, allowed types and resumed uploads are set in story 2.17.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R2, R12, R30, R31, R32
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.11: Photos and notes as evidence for a check"
