---
tracker_id: "SCRUM-146"
type: epic
title: "Story 5.15: Phase progress, remaining work and the contradiction warning"
parent: "initiative-field-work"
covers: ["R11", "R12"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.15: Phase progress, remaining work and the contradiction warning

## Description

As a designer, I want progress by phase and one list of what remains, so that I can see what stands between the project and closeout.

## Outcome

I can see what stands between the project and closeout.

## Source criteria

As a designer, I want progress by phase and one list of what remains, so that I can see what stands between the project and closeout.

Covers: FR-30, FR-31, the device state model (work recorded and progress are separate), decision D7. Screens: S-15, S-02.

**Core behaviour**
- The Field work area shows, by floor and by device, counts for Installation, Configuration and Testing, for example "4 of 6 passed · 1 failed · 1 retest".
- A phase is shown complete only when every required applicable check has a current Pass with its required evidence, and no Retest required flag or unresolved Fail remains in that phase.
- N/A results are counted separately.
- An optional check that was not performed does not hold a phase back, and a recorded Fail on an optional check stays visible.
- Setting the Installed or Configured mark changes no check outcome and no phase count, and passing checks does not set a mark.
- The remaining-work list holds, across the property: in-scope devices (story 5.4) with no Installed mark in the active scope, required checks Not tested, required checks at Pass pending evidence, unresolved failures, and checks flagged Retest required or Needs review.
- Each row of the list opens its device.
- A device with no Installed mark whose required Installation checks have all passed shows a neutral notice saying so and offering the two corrections: mark it Installed, or review the checks. Nothing is blocked.
- A device still Proposed that has a recorded test attempt shows the same kind of notice.
- The Overview shows the remaining-work count and phase progress by floor.
- The field shell's bottom navigation gains Work, opening the remaining-work list, and the filtered lists gain "Checks outstanding".

**Refusals and edge cases**
- A phase with no applicable checks reads "No checks in scope" and is never shown as complete.
- A device set to Existing by hand or brought in as Existing is not listed as lacking an Installed mark.

**Limits and values**
- Progress is shown as counts. No percentage bar is shown.

Notes: Left to later stories: site checks in progress and remaining work (story 5.16); open issues (story 5.18); a required reliability stage with no current Pass (story 5.22); scope categories, which redefine the in-scope devices and checks from then on (story 6.10); a planned Remove, listed until its removal is recorded (story 6.11).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R11, R12
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.15: Phase progress, remaining work and the contradiction warning"
