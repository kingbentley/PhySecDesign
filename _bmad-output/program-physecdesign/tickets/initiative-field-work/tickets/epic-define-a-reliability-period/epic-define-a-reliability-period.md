---
tracker_id: "SCRUM-166"
type: epic
title: "Story 5.19: Define a reliability period"
parent: "initiative-field-work"
covers: ["R26"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.19: Define a reliability period

## Description

As a designer, I want to define an optional period of observed operation in stages, so that reliability is tested under terms the project chose.

## Outcome

Reliability is tested under terms the project chose.

## Source criteria

As a designer, I want to define an optional period of observed operation in stages, so that reliability is tested under terms the project chose.

Covers: FR-64 (definition and stages). Screens: S-17.

**Core behaviour**
- The reliability period is off by default.
- When enabled, the project defines what it covers (selected devices, selected floors or the whole site), its stages, what counts as downtime, and each stage's planned duration and availability target.
- Each stage is required or optional on its own.
- Stages appear with the site checks, not in any device's progress.
- Each change to the definition is recorded with actor and time, and earlier values remain readable.

**Refusals and edge cases**
- A stage with no duration or no target shows Needs definition.

**Limits and values**
- The application supplies no coverage, stage count, downtime definition, duration or target.

**Access and restore**
- A revision restore leaves the reliability definition unchanged.

Notes: Left to later stories: runs (story 5.20); the downtime log and availability (story 5.21); outcomes (story 5.22).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R26
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.19: Define a reliability period"
