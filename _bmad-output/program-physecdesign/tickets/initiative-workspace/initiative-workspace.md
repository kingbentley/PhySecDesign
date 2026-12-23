---
tracker_id: "SCRUM-10"
type: initiative
title: "Epic 3: A workspace that holds the whole job"
parent: "program-physecdesign"
covers: ["R2", "R8", "R21", "R68", "R81", "R84"]
after: ["initiative-accounts", "initiative-shared-project"]
---

# Epic 3: A workspace that holds the whole job

## Description

**Depends on.** Epic 1 complete, and Epic 2 through story 2.19. Nothing later.

**Why here.** Epics 4 to 7 each add full pages, and those pages need the frame and the status components to exist first.

## Outcome

The app has the frame, the eight areas and the status language from the UX specification, and the prototype's measured readability problems are fixed. Later epics add their screens into this structure.

## Requirements

- R1 (parent R2): FR-2, Shared online project (amended by 1.2). Serve each installation over HTTPS (FR-66). Designers and installers sign in with their own accounts (FR-67) and use the same persisted project according to their project membership (FR-68). They can switch between Design and Installation views; a view selection grants no permission. Actions are attributed to the signed-in account (FR-69). The same participant can perform design, field work, and closeout without separate handoff. Project edit links are withdrawn; reviewer links to fixed revisions remain under FR-24.
- R2 (parent R8): FR-8, Equipment schedules. Find and inspect equipment across the property, identify its building/floor, and locate it on the plan. Include imported records awaiting placement under FR-57, clearly distinguished from placed and historical records. Historical records include removed devices and cancelled or corrected records, each searchable with its evidence and, where one was recorded, its reason under FR-35 and FR-55.
- R3 (parent R21): FR-21, Save and recover edits. Automatically save completed working edits and display Saving, Saved, Unsaved and Conflict status without hiding pending items. On connection failure, retain pending input while the page stays open and recheck current state before retrying. Support portable backup recovery and undo/redo of the current session’s own recent working edits. Record a reversal as new history and check the affected items: if later edits or dependencies make reversal unsafe, explain the conflict and require review. Do not erase another person’s work, protected evidence, or fixed historical records. Durable offline capture remains outside scope. Complete backups and catastrophic recovery follow FR-34; their recovery-point allowance does not weaken ordinary acknowledged-save durability.
- R4 (parent R68): FR-68, Roles and project membership. Give each account one installation role: Administrator or standard user. Give a standard user access to a project only by adding them to it as Editor or Viewer. An Editor can perform every action in FR-1–65 that changes the project, including issuing and designating a design, recording or bypassing an approval, closing out, importing, restoring a revision, bulk cleanup, archiving and un-archiving, managing its reviewer links and downloading its complete portable backup. A Viewer can open and search the project, download the packages and files that already exist, and export schedules and estimates as files for their own use. A Viewer can change nothing, add no evidence, create no retained package edition and download no portable backup, with one exception: a Viewer who is an approval assignee under FR-23 can comment on the fixed revision they are assigned and record a decision on it. An administrator can open every project as an Editor and performs the controls in FR-70. Only administrators add or remove a project’s members and set their roles. Administrators create projects; an administrator can also allow standard users to create projects, in which case the creator becomes its Editor and asks an administrator to add others. Importing a portable backup creates a project and follows the same rule; replacing a live project from a backup is an administrator action under FR-70. Design and Installation remain views that grant nothing. The last administrator cannot be demoted or deactivated.
- R5 (parent R81): NFR-3, Browser, field usability and accessibility acceptance (amended by 1.2). Demonstrate the complete desktop workflow on a Windows laptop in Chrome and Edge. On real iPhone/iPad Safari and Android phone Chrome, demonstrate equipment lookup, current-plan/issued-reference and checklist inspection, verification/placement of imported devices, notes/photos/results, save/conflict handling and permitted review actions. Record representative hardware, OS/browser versions and test conditions; online operation is sufficient, and full desktop drafting density is not required on phones. Required tasks must be completable with durable saved state after reload and visible errors/conflicts. Check labeled inputs/errors, keyboard navigation and visible focus where applicable, readable forms at 200% zoom, usable touch controls and alternatives to essential drag-only actions, and status distinctions beyond color. Apply this matrix to both functional and larger-site fixtures; focused checks do not establish universal device support or full accessibility conformance. Under amendment 1.2 the matrix also covers signing in, two-step verification, accepting an invitation and changing a password on each environment, and the administrator screens on the desktop environment.
- R6 (parent R84): NFR-6, Consistent deliverables. Exports identify their source revision and units, retain readable labels/legends and evidence relationships, and report failures rather than silently presenting incomplete output as complete. Retain exact issued/closeout PDF volumes and their complete-edition manifest; later regeneration creates a separately identified edition under FR-34. All volumes identify one consistent saved source and disclose scope/omissions.

## Constraints

All eighteen constraints of the parent bind this initiative: _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints.

## Done when

- Every project opens in the shared frame, with its eight areas each at its own address and the content the prototype had still reachable.
- Every status in the app is shown by the shared status components with a label and a shape as well as a colour, and unknown or incomplete values are never blank or zero.
- The readability problems measured in the prototype are fixed: text meets 4.5:1 contrast, focus is visible, and the app is usable at 200% zoom.
- Equipment has a full page with search, filters and an export that agrees with what is on screen, and a device's details are in the tabbed inspector.

## Boundaries

- A requirement line that other initiatives also cover is met here only as far as the epics below take it; the parent's `tickets.toml` shows who shares it.

## References

- parent — _bmad-output/program-physecdesign/program-physecdesign.md, section Requirements
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Epic 3: A workspace that holds the whole job"

## Notes

- Decision: 2026-12-23, the product owner confirmed the `Done when` list, which was proposed from the requirement lines during the migration from BMAD version 6.
- Waits on initiative-accounts because: it needs all of Epic 1.
- Waits on initiative-shared-project because: it needs Epic 2 through story 2.19.
