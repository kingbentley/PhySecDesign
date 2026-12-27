---
tracker_id: "SCRUM-19"
type: epic
title: "Story 3.1: Project frame"
parent: "initiative-workspace"
covers: ["R1", "R3"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 3.1: Project frame

## Description

As a designer, I want to see which property, scope and reference I am working in, so that I always know where I am.

## Outcome

I always know where I am.

## Source criteria

As a designer, I want to see which property, scope and reference I am working in, so that I always know where I am.

Covers: UX 5.1, 17.1, decisions D1 and D12, FR-2 (views), FR-21 (save status). Screens: S-01.

**Core behaviour**
- Every project screen sits inside one frame showing the property name, the active work scope's name and state, the issued design, the view switch, the save status and the account menu.
- The property name opens the project list.
- The issued design shows "Not issued".
- The save status from story 2.2 is shown in the frame, not in the prototype header, with Saving, Saved, Unsaved or Conflict and a count.
- The save status opens the list of pending and conflicting items.
- The account menu of Epic 1 moves from the prototype header into the frame, showing the user's name and role in this project, with My account and Sign out.
- Administrators also see Administration in the account menu.
- A Viewer sees a "View only" chip in the frame.
- The view switch offers Design and Installation.
- Switching the view sets the basis (story 2.10) to Proposed design for Design and Current installation for Installation, and a brief notice says so. (CB-38 · reading)
- The user can then change the basis.
- "Members and reviewer links" lists who belongs to the project and each person's role.
**Refusals and edge cases**
- Switching the view changes no permission: a Viewer gains no editing control in either view.
- "Members and reviewer links" offers no control to change members.

Notes: Uses the shared classes and components of story 1.21 under standing rule 17; a part this story adds becomes shared only when a second screen needs it. Left to later stories: the areas as routes (story 3.2); managing reviewer links (story 4.11); the issued design chip filled in (story 4.12); the Installation view's recording tools (story 5.3); the archived banner (story 6.16). Members are managed in Administration (story 1.12).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-workspace/initiative-workspace.md, section Requirements, R1, R3
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 3.1: Project frame"
