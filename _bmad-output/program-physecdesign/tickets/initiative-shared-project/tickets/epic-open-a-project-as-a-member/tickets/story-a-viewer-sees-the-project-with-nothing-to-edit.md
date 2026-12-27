---
tracker_id: "SCRUM-417"
id: 4
type: story
title: "A Viewer sees the project with nothing to edit"
parent: "epic-open-a-project-as-a-member"
covers: ["E01-REQ-27"]
invariants: ["INV-1"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [3]
refined: true
hitl: false
risk: medium
---

# A Viewer sees the project with nothing to edit

## Description

People who may only look at a project see it without controls that would refuse them.

**What stays.** Opening the project, switching floors, selecting items, map styles, measuring, coverage and zone results, schedules, the design report, and the schedule and materials exports.

**What goes.** The project file export and every control that would change the project, by mouse, touch, keyboard or file drop. They are removed, not greyed out (UX D12).

**What marks it.** A "View only" chip in the header.

## Requirements

- **E01-REQ-27 — View only (parent R26):** WHILE a Viewer has a project open, the app shall show "View only" in the header with every editing control removed.

## Invariants & Boundaries

- Binding invariants: INV-1, as the epic states them.
- Must not change: What Editors and administrators see and can do.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-27 | A Viewer on each tab, panel, inspector and dialog, on a desktop and a phone width | "View only" shows; no editing control is in the page or its accessibility tree | Browser test in both projects, with axe |
| E01-REQ-27 | A Viewer presses the undo, redo and delete keys, drags a device and a plan corner, and drops an image | Nothing changes and no request is sent | Browser test |
| E01-REQ-27 | An Editor in the same project | Every control as before | Existing browser tests |
| E01-REQ-27 | The page's list of editing controls, kept in one place, against the controls found for an Editor | No editing control is missing from the list | Browser test |

Verify: Sign in as a Viewer and open a project: "View only" shows, floors can be switched, and nothing can be added, moved, renamed or deleted.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/epic-open-a-project-as-a-member.md, sections Requirements and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 17.2 Getting in; section 17.4 Administration; section 17.6 Confirmed design decisions (D12)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-2, AD-5, AD-7, AD-12, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. The server refuses a Viewer's change whatever the page shows, so a missed control misleads but changes nothing.
