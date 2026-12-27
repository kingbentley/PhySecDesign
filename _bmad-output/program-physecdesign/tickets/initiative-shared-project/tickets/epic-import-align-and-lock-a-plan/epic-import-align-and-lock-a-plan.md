---
tracker_id: "SCRUM-110"
type: epic
title: "Story 2.8: Import, align and lock a plan"
parent: "initiative-shared-project"
covers: ["R4", "R5", "R6"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.8: Import, align and lock a plan

## Description

As a designer, I want to import a plan image or a PDF page and align and lock it on a floor, so that I design over the real drawing.

## Outcome

I design over the real drawing.

## Source criteria

As a designer, I want to import a plan image or a PDF page and align and lock it on a floor, so that I design over the real drawing.

Covers: FR-4, FR-5, FR-6, AD-10. Screens: S-03.

**Core behaviour**
- An imported plan image, or one chosen page of a PDF, is placed on the selected floor.
- The plan's position, rotation, uniform scale, opacity and lock state can be changed, and they are the same after a floor change and after a reload.
- Moving, aligning or replacing a plan leaves equipment and obstructions at their geographic positions.
- Two-point alignment shows a preview of the move, rotation and scale before it is applied.
- A plan's scale can also be set by marking a line on it and entering that line's real length, with the same preview. (CB-46 · decision)
- A plan placed from a PDF keeps the source file name and the page number, and both are shown with the plan.
- A PDF's password is used in the browser only and is absent from every request and record.
**Refusals and edge cases**
- Cancelling an alignment leaves the earlier alignment unchanged.
- Choosing the same point twice is refused, and the earlier alignment is unchanged.
- A wrong PDF password asks again, and cancelling leaves the floor unchanged.
- A file that is not PDF, PNG, JPEG or WebP, or that is empty, truncated or unreadable, is refused with a plain reason, and the floor's earlier plan is unchanged.
**Limits and values**
- A PDF over 100 MiB or an image over 25 MiB is refused with the limit named, and the floor's earlier plan is unchanged.
**Access and restore**
- A revision restore returns each floor's plan, placement and alignment to the revision's values.
**Evidence to record**
- The preview of a selected PDF page appears within 30 seconds on a test PDF whose size and page count are recorded, as a development measurement.

Notes: Left to later stories: the original file and its preview stored on the server (story 2.9), until which the plan image stays in the browser's own storage; undoing an applied alignment (story 2.18); the password's absence from backups (story 8.1 and story 8.10).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R4, R5, R6
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.8: Import, align and lock a plan"
