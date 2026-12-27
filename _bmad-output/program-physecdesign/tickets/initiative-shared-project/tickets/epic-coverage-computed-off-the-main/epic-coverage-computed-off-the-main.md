---
tracker_id: "SCRUM-144"
type: epic
title: "Story 2.12: Coverage computed off the main thread, with an honest status"
parent: "initiative-shared-project"
covers: ["R10", "R11", "R12", "R13", "R30"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.12: Coverage computed off the main thread, with an honest status

## Description

As a designer, I want coverage analysis to run without freezing the page and to say when a result is current, so that I never read a stale number as final.

## Outcome

I never read a stale number as final.

## Source criteria

As a designer, I want coverage analysis to run without freezing the page and to say when a result is current, so that I never read a stale number as final.

Covers: FR-10, FR-11, FR-12, FR-13, NFR-4, AD-9. Screens: S-05.

**Core behaviour**
- Changing a camera's bearing, lens or field of view, mounting height, tilt or range changes its footprint and the results that depend on it.
- Changing resolution changes image-detail results without changing the footprint.
- Linked optical values stay consistent with each other.
- An enabled wall or obstruction with a height shadows the camera views it blocks, and a disabled one does not.
- Combined coverage is calculated for the basis selected in story 2.10, and the result names that basis.
- Overlap is counted once in covered area and shown separately as overlap.
- Editing the analysis boundary changes the analysed area, and the result names the boundary and the denominator in use.
- The floor's common target height is saved separately from each camera's own target height, and combined and zone results use it.
- Cameras left out of the calculation are listed under the result, each with the reason.
- A camera whose view never reaches the target plane is listed among them.
- A camera with a wall or obstruction as tall as itself within 10 cm in front of its lens shows a warning that names the wall. (CB-45 · value)
- The near area a camera cannot see is drawn to the edge of its view, not as a smaller sector.
- The calculation runs in a Web Worker, and after an input changes the affected results show Updating until the calculation for the current inputs completes.
- A single camera's percentage and the combined percentage are labelled differently and never shown in the same position.
**Refusals and edge cases**
- Hiding a camera or a layer does not change any total.
- Without a custom boundary, the fallback area is stated.
- If every camera on the floor is left out, the result is shown as Not assessed, not as 100% unseen.
**Limits and values**
- While a calculation runs, selection and direct-edit feedback still appear within 250 ms. (CB-14 · reading)
**Access and restore**
- Obstructions, zones, the analysis boundary and analysis settings are design content that a revision restore returns to the revision's values.

Notes: Left to later stories: DORI and zone results (story 2.13); sampling, the time allowance and saved summaries (story 2.14); unsupported and illustrative views such as fisheye and stitched (story 7.1); accuracy against independent reference calculations (story 10.1 and story 10.3).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R10, R11, R12, R13, R30
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.12: Coverage computed off the main thread, with an honest status"
