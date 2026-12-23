---
tracker_id: "SCRUM-40"
type: epic
title: "Story 2.2: Save edits to the shared project and show the save state"
parent: "initiative-shared-project"
covers: ["R18", "R29"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.2: Save edits to the shared project and show the save state

## Description

As a designer, I want my edits saved to the shared project automatically with a truthful status, so that I know my work is safe.

## Outcome

I know my work is safe.

## Source criteria

As a designer, I want my edits saved to the shared project automatically with a truthful status, so that I know my work is safe.

Covers: FR-21, NFR-2, AD-5. Screens: S-01.

**Core behaviour**
- An edit to anything the prototype can edit (a building, floor, plan placement, device, route, obstruction, zone, note, analysis setting or capacity input) is saved to the server when it is committed, with no Save button.
- Opened in a second browser, the project shows the saved value.
- A committed edit shows Saving on its item, then Saved once the server has acknowledged it.
- The saved value survives closing the browser and restarting the service.
- Each building, floor, plan placement, device, route, obstruction, zone and note is saved as its own versioned item, and each floor's analysis settings are one item.
- While an item is dragged, intermediate positions are not saved; the completed move is saved as one change.
- The save status is a small element in the existing prototype header showing Saving, Saved or Unsaved with a count.
- Choosing the save status opens a list of the items not yet saved.
- A saved edit updates the project's last activity in the project list.
- An Editor can still delete a route, an obstruction or a zone as in the prototype, and each deletion is saved as one operation.
- Capacity inputs (retention, and each camera's bitrate, recorded percentage and power allocation) are saved to the server, and the prototype's Capacity dialog works from the saved values. (CB-02 · reading)
- The prototype's Materials dialog lists equipment and cable quantities from the saved records and offers no cost entry.
- Cost entry, named revisions and review are not offered in a shared project: each says that the feature is not available yet. (CB-03 · reading)
**Refusals and edge cases**
- A save whose reply was lost is retried with the same operation identifier, and the change is applied once only.
- Apart from plan images, no control in a shared project keeps project data only in the browser.
**Evidence to record**
- On the locally run server, a single-item save is acknowledged within 2 seconds in at least 19 of 20 trials, and the results are recorded as a development measurement.

Notes: Left to later stories: lost connections, lost access and ended sessions (story 2.3); the Conflict state (story 2.5); guarded deletion of floors and buildings (story 2.6), of devices (story 2.10) and of survey entries (story 2.16); plan images on the server (story 2.9); named revisions (story 4.1); cost entry in the estimate (story 4.5); capacity estimates in place of the Capacity dialog (story 4.6); review (story 4.8); the status in the project frame (story 3.1); the 2-second target against the large fixture (story 2.11) and at acceptance (story 10.2).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R18, R29
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.2: Save edits to the shared project and show the save state"
