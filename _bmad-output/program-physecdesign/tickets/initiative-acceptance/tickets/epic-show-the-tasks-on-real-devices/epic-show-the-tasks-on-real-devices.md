---
tracker_id: "SCRUM-70"
type: epic
title: "Story 10.6: Show the tasks on real devices and browsers"
parent: "initiative-acceptance"
covers: ["R4", "R10"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 10.6: Show the tasks on real devices and browsers

## Description

As the product owner, I want the desktop and field tasks shown on the real browsers and devices, so that cross-device use is accepted on hardware people carry.

## Outcome

Cross-device use is accepted on hardware people carry.

## Source criteria

As Kevin, the product owner, I want the desktop and field tasks shown on the real browsers and devices, so that cross-device use is accepted on hardware people carry.

Covers: NFR-3, SM-4.

**Core behaviour**
- The desktop workflow and the administrator screens are shown on a Windows laptop in Chrome and in Edge.
- The field tasks are shown on a real iPhone and a real iPad in Safari and on an Android phone in Chrome.
- The field tasks shown are: equipment lookup, current plan against the issued reference, checklist inspection, verifying and placing imported devices, notes, photos and results, save and conflict handling, and permitted review actions.
- Each field task leaves saved state that is still there after a reload.
- Signing in, two-step verification, accepting an invitation and changing a password are shown on each environment.
- Labels and error messages, keyboard access, visible focus, 200% zoom, touch alternatives to dragging and non-colour status are checked on both fixtures.
- A change saved on one device appears on another.
- Edits to separate items and evidence additions by two people both remain.
- A same-item conflict keeps the pending input.
- Guarded undo removes nobody else's work.
- A failed save is visible with its input still on the page.

**Evidence to record**
- Hardware, operating system and browser versions and the test conditions are recorded.
- The result of each accessibility check is recorded for both fixtures.

Notes: The browser tests of standing rule 15 run in desktop Chromium and in WebKit with an iPhone viewport on every change. This story is the evidence on real devices and browsers, which emulation does not replace.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-acceptance/initiative-acceptance.md, section Requirements, R4, R10
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 10.6: Show the tasks on real devices and browsers"
