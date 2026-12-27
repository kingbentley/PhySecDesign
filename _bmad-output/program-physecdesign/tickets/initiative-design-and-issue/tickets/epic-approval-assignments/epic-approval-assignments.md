---
tracker_id: "SCRUM-102"
type: epic
title: "Story 4.7: Approval assignments"
parent: "initiative-design-and-issue"
covers: ["R7", "R9", "R17"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.7: Approval assignments

## Description

As a designer, I want to say who reviews a design and who gives final acceptance, so that everyone can see whose sign-off is expected.

## Outcome

Everyone can see whose sign-off is expected.

## Source criteria

As a designer, I want to say who reviews a design and who gives final acceptance, so that everyone can see whose sign-off is expected.

Covers: FR-23, FR-25 (an assignment gives no access), FR-69. Screens: S-23.

**Core behaviour**
- An Editor assigns a design reviewer and a final-acceptance reviewer for the project.
- An assignee is an account that is a member or an administrator, or a named person who will use a reviewer link.
- The same person can hold both assignments, and an Editor can assign themselves.
- Each assignment shows the assignee, the account that made it and the time.
- An Editor can change an assignment at any time.

**Refusals and edge cases**
- Assigning an account that is neither a member of the project nor an administrator is refused with the reason.
- When an assignee's account is deactivated, removed from the project or stops qualifying, the assignment shows Unavailable with Reassign and Continue without approval.
- An assignment gives no account any access to the project that it did not have.
- With no reviewer assigned, no control in the project is disabled for want of an approval.

**Access and restore**
- A revision restore leaves assignments unchanged.

Notes: Left to later stories: decisions by the design reviewer's account (story 4.8); what Continue without approval records (story 4.9); links for named people (story 4.10); the final-acceptance decision on a closeout record (story 5.26); keeping or changing assignments for a later scope (story 6.15).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R7, R9, R17
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.7: Approval assignments"
