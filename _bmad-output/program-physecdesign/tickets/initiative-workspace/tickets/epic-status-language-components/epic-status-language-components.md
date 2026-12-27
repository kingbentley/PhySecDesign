---
tracker_id: "SCRUM-38"
type: epic
title: "Story 3.3: Status language components"
parent: "initiative-workspace"
covers: ["R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 3.3: Status language components

## Description

As a designer, I want every status drawn the same way everywhere, so that I can read the state of things at a glance.

## Outcome

I can read the state of things at a glance.

## Source criteria

As a designer, I want every status drawn the same way everywhere, so that I can read the state of things at a glance.

Covers: UX section 6, NFR-3.

**Core behaviour**
- One component renders every family and value in the UX status reference, each with a text label and an icon or shape.
- The component also renders an approval state with the values Approved, Changes requested, Bypassed, Awaiting decision and No review. (CB-39 · reading)
- A status reference page in the development build shows every family and value.
- The statuses already in the app use the component: save state (story 2.2), lifecycle (story 2.10) and analysis status (story 2.12), including Updating, Not assessed and Uncertain near target.
- Device markers on the plan show lifecycle by outline: dashed for Proposed, solid for Existing.
- The marker component draws a condition glyph (none for Working, a warning triangle for Faulty, a question mark for Unknown), shown on the reference page.
- The incomplete-total component shows "Incomplete" with a count of unknown inputs and a link to them, shown on the reference page.
**Refusals and edge cases**
- Viewed in greyscale, each value in a family differs from every other value in that family both in its label and in its icon or shape.
- The incomplete-total component is never styled as a pass.
- Two different families are never combined into one badge.

Notes: The component takes its colours from the status tokens of story 1.20 and adds any it needs as tokens. It follows standing rule 17: its chip takes its look from the shared `ui-chip` class of story 1.21. Whether the Epic 1 chips (account, role, two-step state, activity marks) move onto the status component is decided in this story's spec. This story alone owns which statuses exist and what they mean; story 1.21 builds no status component. Left to later stories, which use these components: totals with unknown inputs (story 4.5 and story 4.6); approval states (story 4.9); condition on devices (story 6.1).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-workspace/initiative-workspace.md, section Requirements, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 3.3: Status language components"
