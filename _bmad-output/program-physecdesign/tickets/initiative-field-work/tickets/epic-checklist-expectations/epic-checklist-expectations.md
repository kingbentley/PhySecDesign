---
tracker_id: "SCRUM-98"
type: epic
title: "Story 5.8: Checklist expectations in revisions and the Design package"
parent: "initiative-field-work"
covers: ["R10", "R14", "R15"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.8: Checklist expectations in revisions and the Design package

## Description

As a designer, I want the Design package to list the checks expected for each planned device, so that the installer receives the acceptance expectations with the drawings.

## Outcome

The installer receives the acceptance expectations with the drawings.

## Source criteria

As a designer, I want the Design package to list the checks expected for each planned device, so that the installer receives the acceptance expectations with the drawings.

Covers: FR-33 (Design preset: scoped checklist expectations), FR-29 (earlier wording preserved), FR-34 (packages come from a fixed source). Screens: S-37.

**Core behaviour**
- Saving a named revision records, in its snapshot, the checklist definitions in force at that moment and the checks scoped to each planned device. (CD-07 · reading)
- The Design package generated from a revision lists, for each planned device identifier, its scoped checks with task, expected result and required or optional status.
- The checklist pages use the same device identifiers as the equipment schedule.
- Generating the package again after the working definitions have changed lists the same expectations as before.

**Access and restore**
- A revision restore never writes the definitions held in a snapshot back to the working checklists.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R10, R14, R15
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.8: Checklist expectations in revisions and the Design package"
