---
tracker_id: "SCRUM-97"
type: epic
title: "Story 2.7: Property lookup and map views"
parent: "initiative-shared-project"
covers: ["R3", "R28"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.7: Property lookup and map views

## Description

As a designer, I want to find the property by address and switch between street and aerial maps, so that I can place the design where the building really is.

## Outcome

I can place the design where the building really is.

## Source criteria

As a designer, I want to find the property by address and switch between street and aerial maps, so that I can place the design where the building really is.

Covers: FR-3, FR-70 (saved map key in use). Screens: S-03.

**Core behaviour**
- Searching by address or by coordinates moves the map view to the result and changes nothing else.
- Street mapping from OpenStreetMap works with no key.
- Switching between street and aerial views leaves the aligned plan and every device at the same geographic position.
- With a Google mapping key saved in Settings (story 1.15), Google mapping is offered to every member of every project without anyone entering a key.
- The prototype's per-session key dialog is removed.
**Refusals and edge cases**
- A lookup that fails, or a provider that is unavailable, shows a plain message.
- Without a saved key, Google mapping is not offered.
- The Google mapping key is sent only to the browsers of signed-in users.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R3, R28
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.7: Property lookup and map views"
