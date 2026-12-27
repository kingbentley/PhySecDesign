---
tracker_id: "SCRUM-32"
type: epic
title: "Story 5.1: Field shell and the issued-design chip"
parent: "initiative-field-work"
covers: ["R25", "R31"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.1: Field shell and the issued-design chip

## Description

As a technician, I want the app on my phone to open in a layout made for site work, with the issued design always in view, so that I can use it with one hand and know which design I am building.

## Outcome

I can use it with one hand and know which design I am building.

## Source criteria

As a technician, I want the app on my phone to open in a layout made for site work, with the issued design always in view, so that I can use it with one hand and know which design I am building.

Covers: NFR-3, FR-61 (shown where installers start work), UX 8.1, decisions D3 and D4. Screens: S-F1.

**Core behaviour**
- On a phone, a project opens in the field shell: one top row with the floor switcher, save status and account menu, and bottom navigation with Plan and Equipment.
- Directly under the top row a chip is always visible showing the current issued design's identifier and name, its issue date and the active work scope. It is not inside the account menu.
- Tapping the chip opens the issued design read-only, with no editing controls.
- The opened issued design shows its approval state (Approved, Changes requested, Awaiting decision, Bypassed or No review) with the component of story 3.3, separately from the word Current.
- When a different design is designated current in another browser, the chip shows the new identifier and date within 5 seconds.
- A phone always gets the field shell. A tablet or laptop gets it by available width and can switch between the field shell and the desktop workspace.
- The field shell has no tools for plan alignment, walls, zones, routes, estimate editing or checklist template editing. Coverage can be shown as a layer.

**Refusals and edge cases**
- When nothing is issued for the active scope the chip reads "Not issued" with the work scope, and tapping it explains that no design has been issued.

**Limits and values**
- The choice between field shell and desktop workspace on a tablet or laptop is remembered in that browser. (CD-01 · reading)
- Every control is at least 44 px high, form text is at least 16 px, and every input has a visible label.
- At 200% zoom the top row, the chip, the bottom navigation and every form field can be reached and operated, no label or value is cut off, and no form scrolls sideways. (CD-02 · value)

**Access and restore**
- A Viewer sees a "View only" chip in the field shell.

**Evidence to record**
- The shell, the chip and the opened issued design are checked on a real iPhone in Safari, a real iPad in Safari and a real Android phone in Chrome, with the hardware, system and browser versions recorded.

Notes: The bottom navigation gains Work in story 5.15 and Issues in story 5.18.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R25, R31
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.1: Field shell and the issued-design chip"
