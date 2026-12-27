---
tracker_id: "SCRUM-189"
type: epic
title: "Story 5.26: Final acceptance of the closeout record"
parent: "initiative-field-work"
covers: ["R4", "R5", "R6", "R28"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.26: Final acceptance of the closeout record

## Description

As a client reviewer, I want to review the fixed closeout record and give my decision on it, so that acceptance is on record when it is wanted and never holds up the closing.

## Outcome

Acceptance is on record when it is wanted and never holds up the closing.

## Source criteria

As a client reviewer, I want to review the fixed closeout record and give my decision on it, so that acceptance is on record when it is wanted and never holds up the closing.

Covers: FR-23 and FR-24 (final acceptance of a closeout record), FR-25, FR-69 (attribution). Screens: S-23, S-24.

**Core behaviour**
- The final-acceptance assignee of story 4.7, signed in, opens the fixed closeout record, comments on it and records a decision, Approve or Request changes.
- An Editor can create a reviewer link to the closeout record under the rules of story 4.10 and story 4.11, and the named reviewer comments and decides through it.
- An Editor can bypass final acceptance. The bypass is recorded on that closeout record as Bypassed, with the account, the time and an optional reason.
- Decisions, comments and bypasses are separate entries added beside the closeout record. The record's stored file and hash are unchanged by them.
- Final acceptance is recorded after closing, with no active scope needed, and is never a condition of closing. (CD-34 · reading)

**Refusals and edge cases**
- A decision or a bypass changes neither the scope's Completed or Closed with outstanding items state nor any outcome.
- A Request changes decision reopens nothing.

**Access and restore**
- A Viewer who is the final-acceptance assignee can comment and decide. Any other Viewer is refused by the server.
- A revision restore leaves final-acceptance decisions, comments and bypasses unchanged.

Notes: Left to later stories: decisions in the Closeout package (story 5.27); keeping or changing assignments for a later scope (story 6.15).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R4, R5, R6, R28
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.26: Final acceptance of the closeout record"
