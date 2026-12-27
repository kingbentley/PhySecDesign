---
tracker_id: "SCRUM-191"
type: epic
title: "Story 2.20: Bring in a project saved by the prototype"
parent: "initiative-shared-project"
covers: ["R17", "R19"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.20: Bring in a project saved by the prototype

## Description

As an administrator, I want to import a project file exported from the prototype, so that existing work is not lost.

## Outcome

Existing work is not lost.

## Source criteria

As an administrator, I want to import a project file exported from the prototype, so that existing work is not lost.

Covers: FR-22 (format migration), FR-20 (images from older records), AD-14.

**Core behaviour**
- Importing a version 1 or version 2 prototype project file creates a new shared project with its buildings, floors, plans, devices, routes, obstructions, zones, notes, analysis settings and capacity inputs.
- Each device keeps the identifier and label it had in the file, and its Proposed or Existing status.
  - Ruled in story 2.2 (2026-12-24): the server gives identifiers, so an imported device keeps its label and not the file's identifier. The refinement of this story says so.
- An imported project gives new devices numbers above every number used in the file, its saved revisions included.
- Import is offered wherever Create project is, to the same people, and the importer becomes the project's Editor under the same rule.
- The import asks for the first work scope's name as story 2.1 does, with "Initial design" as the default.
- Before the import is confirmed, a review list names everything in the file that will not be brought in or cannot be represented exactly.
- Costs and named revisions in the file are named in that review list as not imported.
- Plan images held in the file are stored as previews, and each such plan shows "original not available".
- Photos held in the file's notes are stored as previews, and each shows "original not available".
- Imported notes show that they came from the prototype file and the date of the import, and no author is invented for them.
- The import itself is recorded with the importing account as its actor.
**Refusals and edge cases**
- The file is checked completely before anything is created.
- A file that is not valid JSON, is truncated, or is not a version 1 or version 2 prototype project file is refused with a plain reason, and no project is created.
- An import that fails part-way leaves no project in the project list and no stored files.
- Nothing in the file is dropped without being listed.
- Importing the same file twice creates two separate projects. (CB-24 · reading)
**Limits and values**
- A file over 100 MiB is refused with the limit named, and no project is created. (CB-25 · value)
**Access and restore**
- A revision restore leaves the record of the import and the imported notes and photos unchanged.

Notes: Left to later stories: named revisions from the file (story 4.1) and costs from the file (story 4.5), each then removing its item from the "not imported" list; the portable backup of the new format (story 8.10).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R17, R19
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.20: Bring in a project saved by the prototype"
