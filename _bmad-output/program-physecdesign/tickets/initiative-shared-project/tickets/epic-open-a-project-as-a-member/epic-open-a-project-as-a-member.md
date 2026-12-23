---
tracker_id: "SCRUM-25"
type: epic
title: "Story 2.1: Open a project as a member and work in it together"
parent: "initiative-shared-project"
covers: ["R2", "R22", "R26", "R27"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.1: Open a project as a member and work in it together

## Description

As a designer (an Editor), I want to open a project I belong to and have its records held on the server, so that my colleagues and I work on one copy.

## Outcome

My colleagues and I work on one copy.

## Source criteria

As a designer (an Editor), I want to open a project I belong to and have its records held on the server, so that my colleagues and I work on one copy.

Covers: FR-2, FR-45 (first work scope), FR-68 (project list), FR-69, AD-2, AD-5. Screens: S-28, S-31.

**Core behaviour**
- A member who opens a project sees it loaded from that project's own store.
- Creating a project asks for the name of its first work scope, with "Initial design" filled in as the default.
- The project is created with that scope, in the state In progress, as its active scope.
- The first scope records the account that created it and the time.
- The project list shows, for each project, its active scope's name and state and the time of its last activity.
- The Projects table in Administration (story 1.12) shows the same scope name, scope state and last activity for every project.
- A Viewer opens and reads the project with editing controls removed and a "View only" mark in the header.
- An administrator opens a project they were never added to and can edit it.
**Refusals and edge cases**
- A signed-in standard user who is not a member cannot open the project, including by typing its address.
- Two projects share no records: a change saved in one never appears in the other.
- A change request sent to the project as a Viewer is refused by the server.
- A scope name that is empty or too long is refused with the reason, and no project is created.
**Limits and values**
- A scope name has 1 to 80 characters. (CB-01 · value)
- For a project with no saved change yet, the last activity is its creation.
**Access and restore**
- A revision restore leaves the project's work scopes unchanged.

Notes: Left to later stories: scope categories (story 6.10); later scopes and reopening (story 6.15); the attention count on the project list (story 5.18); the "View only" mark in the project frame (story 3.1); refusal of a non-member's request for a project file (story 2.9).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R2, R22, R26, R27
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.1: Open a project as a member and work in it together"
