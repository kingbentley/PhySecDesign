---
tracker_id: "SCRUM-84"
type: epic
title: "Story 3.7: Device inspector with tabs"
parent: "initiative-workspace"
covers: []
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 3.7: Device inspector with tabs

## Description

As a designer, I want one inspector layout for every device, so that I know where each kind of information is.

## Outcome

I know where each kind of information is.

## Source criteria

As a designer, I want one inspector layout for every device, so that I know where each kind of information is.

Covers: UX 7.2. Screens: S-04.

**Core behaviour**
- The same inspector opens for a device selected on the plan and for a row chosen on the Equipment page.
- The header shows the device's identifier, label, name, type, model and its lifecycle chip.
- Tabs for Details, Optics, Work, Checks, Evidence and History are present, and Optics appears for cameras only.
- Details holds the device's identity, model, mounting, room or area, location and notes.
- Optics holds the camera controls of story 2.12.
- Evidence lists the device's survey entries from story 2.16 and story 2.17 with author and time, and adds new ones.
- History lists the device's changes from the change log, each with its values before and after, the actor and the time.
- Work and Checks each say plainly that the feature is not available yet.
- The device menu offers Delete draft where story 2.19 allows it, and otherwise the "Why can't I delete this?" link.

Notes: Uses the shared classes and components of story 1.21 under standing rule 17; a part this story adds becomes shared only when a second screen needs it. Left to later stories: the other device-menu actions (story 4.14 and story 6.11); the Work tab, filled with marks (story 5.4), the planned action (story 6.8) and port assignments (story 7.6); the Checks tab (story 5.7 and story 5.9); flag chips in the header (story 5.13); condition in the header (story 6.1). Parts this story introduces, such as the inspector's tabs, are not shared in advance.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-workspace/initiative-workspace.md, section Requirements
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 3.7: Device inspector with tabs"
