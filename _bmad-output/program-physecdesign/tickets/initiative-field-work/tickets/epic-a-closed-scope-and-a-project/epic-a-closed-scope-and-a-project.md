---
tracker_id: "SCRUM-185"
type: epic
title: "Story 5.25: A closed scope, and a project with no active scope"
parent: "initiative-field-work"
covers: ["R5", "R13", "R17", "R20", "R21"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.25: A closed scope, and a project with no active scope

## Description

As a designer, I want clear rules for what can be recorded after the scope is closed, so that nothing is added to a finished scope by accident and a new fault can still be logged.

## Outcome

Nothing is added to a finished scope by accident and a new fault can still be logged.

## Source criteria

As a designer, I want clear rules for what can be recorded after the scope is closed, so that nothing is added to a finished scope by accident and a new fault can still be logged.

Covers: FR-32, FR-42 (stale saves), FR-24 (reviewer links after closing), FR-45 (one active scope), FR-46 (issues outside a scope).

**Core behaviour**
- After a project's only scope is closed, the project has no active scope. The frame and the field shell chip show the closed scope's name and state.
- With no active scope an Editor can raise an issue. It is recorded with no scope.
- With no active scope an Editor can defer, resolve, reopen and correct an issue. Include now is unavailable and says why. (CD-30 · reading)
- With no active scope, a design edit, an Installed or Configured mark, a test result and a new revision are each refused with "not saved: no active scope — reopen first".
- Design edits here are changes to buildings, floors, plans, devices, routes, zones, obstructions, analysis settings, checklist and site-check definitions, the reliability definition and the estimate. (CD-31 · reading)
- With no active scope, a field change, a survey or field note or photo, a run start, a revision restore, issuing or designating a design, and cancelling a proposal or correcting a record under story 4.14 are refused in the same way. (CD-32 · decision)
- With no active scope, reading, exporting, generating a package from an already saved revision and recording a review decision on a saved revision remain available.

**Refusals and edge cases**
- A save of work, results, photos or issues for the closed scope, sent from a tab that was open before closing, is refused and kept for review as "not saved: scope closed". It is not retried. (CD-38 · value)
- Closing a scope does not by itself change a reviewer link to one of that scope's design revisions. (CD-33 · reading)
- Every other restriction on a reviewer link still applies after closing: a link whose revision is superseded, whose review is bypassed or whose assignment was reassigned stays read-only under story 4.11 and story 4.13. (CD-33 · reading)

Notes: Left to later stories: refusing a removal (story 6.11) and a restore of a removed device (story 6.13) with no active scope; reopening into a new scope (story 6.15); warranty records (story 6.17) and service-visit records (story 6.18), which stay editable with no active scope; Start service visit (story 6.19).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R5, R13, R17, R20, R21
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.25: A closed scope, and a project with no active scope"
