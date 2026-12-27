---
tracker_id: "SCRUM-112"
type: epic
title: "Story 4.8: Request a review, comment and decide by account"
parent: "initiative-design-and-issue"
covers: ["R8", "R17"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.8: Request a review, comment and decide by account

## Description

As a reviewer with an account, I want to comment on a saved revision and record my decision, so that my sign-off is on record against the exact design I looked at.

## Outcome

My sign-off is on record against the exact design I looked at.

## Source criteria

As a reviewer with an account, I want to comment on a saved revision and record my decision, so that my sign-off is on record against the exact design I looked at.

Covers: FR-24 (decisions by account), FR-69 (decisions name the account). Screens: S-22, S-23.

**Core behaviour**
- An Editor requests a design review of a saved revision. The request records the account and the time.
- A signed-in Editor or administrator, or a Viewer who is the design-review assignee, can pin comments on the plan of a saved revision.
- The same people can record a decision on it, Approve or Request changes, under their account. An Editor who is the assignee can approve their own revision.
- A decision records the account with its name at the time, the time and the revision.
- A later decision adds a new entry and the earlier ones stay listed.
- Requests, comments and decisions are listed with the revision in the Records timeline, in place of the prototype's Review dialog.
- After the working layout is edited, the reviewed revision and its decisions are unchanged.

**Refusals and edge cases**
- A comment or decision from a Viewer who is not the assignee is refused by the server.
- Requesting a review when no design reviewer is assigned is refused with a prompt to assign one. (CC-14 · decision)
- A decision retried with the same operation identifier is recorded once.
- After an assignee's account is deactivated or removed from the project, its earlier decisions stay listed and its next attempt to decide is refused.
- A decision submitted by a Viewer whose assignment was reassigned while their page was open is refused with the reason, and the text they typed stays on the page. (CC-15 · reading)
- A decision changes no device record, note or photo, and gives no account any access it did not have.

**Access and restore**
- A revision restore leaves requests, comments and decisions unchanged.

Notes: Left to later stories: bypass and the review state shown for a revision (story 4.9); decisions by people without accounts (story 4.10).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R8, R17
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.8: Request a review, comment and decide by account"
