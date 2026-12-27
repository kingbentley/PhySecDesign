---
tracker_id: "SCRUM-155"
type: epic
title: "Story 4.13: Supersede an issued design and compare it with the working project"
parent: "initiative-design-and-issue"
covers: ["R8", "R10", "R16"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.13: Supersede an issued design and compare it with the working project

## Description

As a designer, I want to issue a later revision in place of an earlier one and compare what was issued with the project as it stands, so that the reference can move on without the earlier one being lost.

## Outcome

The reference can move on without the earlier one being lost.

## Source criteria

As a designer, I want to issue a later revision in place of an earlier one and compare what was issued with the project as it stands, so that the reference can move on without the earlier one being lost.

Covers: FR-24 (decisions kept), FR-26 (another fixed reference, comparison), FR-61 (deliberate change of designation). Screens: S-20, S-21, S-22.

**Core behaviour**
- When Revision B is made current after A, A is marked Superseded and links to the current one.
- A's snapshot, comments and decisions can still be opened, and its hash is unchanged.
- B shows no approval because A was approved: B's review state comes only from requests, decisions and bypasses recorded on B.
- A superseded revision can be made current again. The history then shows both of its designations, and the revision that was current is marked Superseded. (CC-25 · reading)
- The issued design can be compared with the working project in the compare view of story 4.2.
- After the working layout is edited, the issued snapshot's hash and its decisions and bypass are unchanged.

**Refusals and edge cases**
- A reviewer link to a superseded revision still shows that revision and accepts no new comment or decision. (CC-21 · decision)
- A decision recorded by an account on a superseded revision is kept and labelled as made after it was superseded. (CC-27 · reading)

Notes: Left to later stories: proof that field records are untouched by a change of reference (story 5.4 and story 5.6).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R8, R10, R16
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.13: Supersede an issued design and compare it with the working project"
