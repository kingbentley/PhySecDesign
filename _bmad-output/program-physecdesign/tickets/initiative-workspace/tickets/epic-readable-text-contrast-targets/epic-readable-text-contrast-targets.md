---
tracker_id: "SCRUM-48"
type: epic
title: "Story 3.4: Readable text, contrast, targets and focus"
parent: "initiative-workspace"
covers: ["R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 3.4: Readable text, contrast, targets and focus

## Description

As a designer, I want text I can read and controls I can hit, so that long sessions and field use are comfortable.

## Outcome

Long sessions and field use are comfortable.

## Source criteria

As a designer, I want text I can read and controls I can hit, so that long sessions and field use are comfortable.

Covers: NFR-3, UX section 10, audit findings A2, A3, A5, A6.

**Core behaviour**
- Every interactive element, including map markers, shows a visible focus ring and can be reached and operated by keyboard.
- Every input has a visible label, and every error message names its field.
- Forms at 200% zoom show one column, with no clipped labels and no horizontal scrolling.
- Focusing a form field on iPhone Safari does not zoom the page.
- Markers keep a white halo.
**Limits and values**
- On desktop no text is smaller than 12 px, body text is 14 px, and 12 px is used only for map labels and table metadata.
- All text meets a contrast ratio of 4.5:1 against its background.
- Markers, icons and focus rings meet 3:1 against both the plan and aerial imagery.
- Desktop buttons are at least 32 px in each dimension, and actions in dense tables at least 24 px.
- On a screen 390 px wide, form field text is at least 16 px.
- The focus ring is 2 px.
**Evidence to record**
- The text contrast measurements are recorded for every screen that exists at this story.
- The marker, icon and focus-ring contrast measurements are recorded against both the plan and aerial imagery.

Notes: Colours are changed through the theme tokens of story 1.20: a failing text colour is fixed by changing a token's value, and near-duplicate colours, including the prototype's `--mint` and `--muted`, are merged into one token each. Its focus, label and error-naming fixes are made through the shared focus rule and the shared `Field` of story 1.21 where they apply. The sizes this story requires are minimums; where a screen's size rule falls below a minimum, it is raised on that screen's class or in the shared class, as the story's spec decides. Left to later stories: the 44 px touch targets of the field shell (story 5.1). Screens added later meet these rules under standing rule 5. The axe checks of standing rule 15 cover each new screen from story 1.2 on; this story makes the full pass, including the prototype's existing screens.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-workspace/initiative-workspace.md, section Requirements, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 3.4: Readable text, contrast, targets and focus"
