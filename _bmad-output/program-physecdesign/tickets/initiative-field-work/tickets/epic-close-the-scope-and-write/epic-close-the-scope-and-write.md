---
tracker_id: "SCRUM-182"
type: epic
title: "Story 5.24: Close the scope and write the closeout record"
parent: "initiative-field-work"
covers: ["R13", "R17", "R23", "R24", "R26", "R29"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.24: Close the scope and write the closeout record

## Description

As a designer, I want closing to write one fixed record of the scope from a single moment, so that what was closed can never be changed or half-captured.

## Outcome

What was closed can never be changed or half-captured.

## Source criteria

As a designer, I want closing to write one fixed record of the scope from a single moment, so that what was closed can never be changed or half-captured.

Covers: FR-32 (fixed closeout record), FR-42 (closeout), FR-64 (runs at closeout), FR-55 (cancelled proposals in the closeout), FR-60 (closeout context), NFR-1. Screens: S-23.

**Core behaviour**
- Closing writes one fixed, named closeout record from a single consistent point, holding drawings, schedules, the estimate, evidence, field changes, approvals and bypasses, the remaining-work list as outstanding items, the closing note and every reliability run.
- The record's stored file does not change afterwards, checked by its hash.
- The scope's state changes only when the closeout record is stored and its hash verified.
- After closing, the scope's state reads Completed or Closed with outstanding items in the frame, the field shell chip and the project list.
- A proposal cancelled during the scope appears in the closeout record as a change to the scope, with its reason.
- The closeout record is added as an entry on the Records timeline of story 4.1.

**Refusals and edge cases**
- The outstanding list is rechecked on the server at the moment of closing. If something became outstanding after the page loaded, Completed is refused and the new list is shown.
- Closing is refused while the person closing has Unsaved or Conflict items, and those items are listed.
- A failed write of the closeout record shows Failed with Retry, and the scope stays In progress.
- When two Editors close the scope at the same time, one succeeds and the other sees a conflict. There is one closeout record.
- A required stage's run still open at closing is stopped with the reason "Scope closed", has no outcome, and is listed in the closeout record as outstanding. (CD-29 · reading)
- An optional stage's run still open at closing is stopped with the reason "Scope closed" and listed in the record as not completed. It does not make a Completed scope show outstanding items.

**Access and restore**
- A revision restore leaves closeout records unchanged.
- A floor held in a closeout record cannot be deleted, and the refusal lists the record.

Notes: Left to later stories: what is accepted after closing (story 5.25); final acceptance (story 5.26); the Closeout package (story 5.27); removed and replaced equipment and connection context in the record (story 6.12). Warranty and service-visit records are kept apart from the closeout record (story 6.17 and story 6.18).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R13, R17, R23, R24, R26, R29
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.24: Close the scope and write the closeout record"
