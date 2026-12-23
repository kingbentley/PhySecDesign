---
tracker_id: "SCRUM-128"
type: epic
title: "Story 8.11: Import a portable backup as a new project"
parent: "initiative-backups"
covers: ["R1", "R2", "R3", "R4", "R6", "R7", "R9"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.11: Import a portable backup as a new project

## Description

As a designer (an Editor), I want to bring a portable backup into this or another installation as a new project, so that a project can be moved between hosts without changing anything that is already there.

## Outcome

A project can be moved between hosts without changing anything that is already there.

## Source criteria

As a designer (an Editor), I want to bring a portable backup into this or another installation as a new project, so that a project can be moved between hosts without changing anything that is already there.

Covers: FR-34, FR-68, FR-71, FR-51 and FR-63 (kept through a portable backup), NFR-1, NFR-7, AD-14.

**Core behaviour**
- Importing a portable backup is offered to whoever may create projects: administrators, and standard users when the setting of story 1.15 allows it.
- An import creates a new project and changes no existing one.
- The new project is given a new project identity and records the identity of its source. (CF-17 · reading)
- A standard user who imports becomes the new project's Editor, and no other member is added. (CF-18 · reading)
- Before any project is created the upload is validated: the manifest is read and every hash is checked.
- A backup written at an older data-format version is converted during import.
- In the imported project, device, view and stream identifiers and their relationships, revisions, evidence, removed devices, issues, pan/tilt/zoom positions, limits and home marks, closets and port schedules, and package files are the same as in the source.
- A retained package in the imported project downloads byte for byte as in the source.
- In the imported project the actors' names show as recorded and are linked to no account.
- Approval assignments made to accounts arrive unassigned.
- No reviewer link from the source works in the imported project.
- Each import appears in the activity log.

**Refusals and edge cases**
- A file that is corrupt, truncated or not a portable backup is refused with the reason, and no project appears in any list.
- A container over 10 GiB is refused with the limit named.
- A container within that limit whose uncompressed project payload is over 8 GiB is refused during validation with the limit named.
- A backup written at a newer data-format version than the installation is refused with an explanation naming both versions.
- An import that fails or is interrupted after validation leaves no partial project; the importer sees Failed and can start again.
- A PDF or CSV export chosen at import is refused with the reason, and neither is offered as a backup anywhere.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R2, R3, R4, R6, R7, R9
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.11: Import a portable backup as a new project"
