---
tracker_id: "SCRUM-122"
type: epic
title: "Story 4.9: Bypass a review, and the review state of a revision"
parent: "initiative-design-and-issue"
covers: ["R9", "R17"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.9: Bypass a review, and the review state of a revision

## Description

As a designer, I want to bypass a review and to see at a glance where each revision stands, so that sign-off never blocks the work and a bypass is never mistaken for an approval.

## Outcome

Sign-off never blocks the work and a bypass is never mistaken for an approval.

## Source criteria

As a designer, I want to bypass a review and to see at a glance where each revision stands, so that sign-off never blocks the work and a bypass is never mistaken for an approval.

Covers: FR-25, FR-69 (bypasses name the account). Screens: S-22, S-23.

**Core behaviour**
- An Editor can bypass the design review of a saved revision, whatever has been recorded on it.
- A bypass is recorded on that one revision, as Bypassed and never as Approved, with the account, the time and an optional reason.
- Bypassing one revision changes the state of no other revision.
- Each saved revision shows one review state, drawn with the approval-state component of story 3.3: No review, Awaiting decision, Approved, Changes requested or Bypassed.
- The state is No review when nothing is recorded on the revision, Awaiting decision after a request with no decision since, and Approved or Changes requested after the latest decision. (CC-16 · reading)
- A revision saved later starts at No review.
- Once a revision is bypassed its state stays Bypassed. A decision recorded afterwards is kept and labelled as made after the bypass. (CC-17 · decision)
- Continue without approval on an Unavailable assignment records a bypass on the revision being reviewed.

**Refusals and edge cases**
- A bypass retried with the same operation identifier is recorded once.
- A bypass changes no device record, note or photo, and gives no account or link any access it did not have.
- With every review bypassed, no control in the project is disabled for want of an approval.

**Access and restore**
- A revision restore leaves bypasses and review states unchanged.

Notes: Left to later stories: the state shown in the frame for the issued design (story 4.12); bypass of final acceptance on a closeout record (story 5.26).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R9, R17
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.9: Bypass a review, and the review state of a revision"
