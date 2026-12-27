---
tracker_id: "SCRUM-67"
type: epic
title: "Story 5.4: Mark work Installed and Configured"
parent: "initiative-field-work"
covers: ["R7", "R11", "R23"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.4: Mark work Installed and Configured

## Description

As a technician, I want to mark a device installed and configured, so that the project shows what work has actually been done.

## Outcome

The project shows what work has actually been done.

## Source criteria

As a technician, I want to mark a device installed and configured, so that the project shows what work has actually been done.

Covers: FR-30 (work recorded), FR-26 (work started with nothing issued), FR-55 (Delete draft eligibility), the device state model (work recorded per device per scope). Screens: S-F4, S-04 Work tab.

**Core behaviour**
- In this epic a device is in scope when it is Proposed and not cancelled, or became Existing through an Installed mark recorded in the active scope. A device set to Existing by hand or brought in as Existing is not in scope.
- The device sheet of an in-scope device has two separate marks, Installed and Configured.
- Setting a mark records the account's name, the time and the active scope. A device holds at most one Installed and one Configured mark for each work scope.
- Recording Installed on a Proposed device sets its lifecycle value from story 2.10 to Existing, and it appears in Current installation at its recorded location.
- Configured can be set before Installed. The device then shows a neutral notice that it is marked configured but not installed, and nothing is blocked. (CD-04 · reading)
- When the first Installed mark of a scope is recorded while nothing is issued for that scope, the mark is saved at once and the project shows the warning "Work started with no issued design".
- The warning carries a link that takes an Editor to issue a design (story 4.12), and it goes away when a design is issued for the scope.
- The field shell's filtered lists gain "Not installed": the in-scope devices with no Installed mark in the active scope.
- On desktop, the inspector's Work tab shows the two marks with the same behaviour.

**Refusals and edge cases**
- When a second person sets a mark that is already set in the scope, no second entry is created. The first name and time stay, and the second person sees who set it.

**Limits and values**
- The warning is shown on the Overview, beside the frame's issued-design chip and beside the field shell's chip. (CD-05 · value)

**Access and restore**
- A Viewer sees the warning without the link to issue.
- A revision restore leaves Installed and Configured marks unchanged.
- Designating a different current issued design leaves the marks unchanged.
- A device with an Installed or Configured mark is not offered Delete draft.
- A Delete draft sent from a stale view after a mark was set is refused with the reason.

Notes: Left to later stories: reversing a mistaken mark (story 5.5); the rule that a mark changes no phase count (story 5.15); refusing a mark when no scope is active (story 5.25); marks on existing devices with a planned action (story 6.8); a planned Remove, which is completed by the recorded removal and not by an Installed mark (story 6.11); marks in a later scope (story 6.15); a service scope, which needs no issued design and shows no warning (story 6.19).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R7, R11, R23
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.4: Mark work Installed and Configured"
