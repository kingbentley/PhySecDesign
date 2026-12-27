---
tracker_id: "SCRUM-134"
type: epic
title: "Story 2.11: Acceptance-size test project and first timings"
parent: "initiative-shared-project"
covers: ["R30", "R33"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.11: Acceptance-size test project and first timings

## Description

As the product owner, I want a repeatable test project of acceptance size and early timings against it, so that speed problems show long before acceptance.

## Outcome

Speed problems show long before acceptance.

## Source criteria

As the product owner, I want a repeatable test project of acceptance size and early timings against it, so that speed problems show long before acceptance.

Covers: NFR-4, SM-5 (large fixture and timings).

**Core behaviour**
- A script generates the acceptance-size test project through the server's own operations.
- The project has 10 buildings, 25 plans and 600 devices, of which 150 are cameras with 60 on the busiest plan, and it has obstructions, 20 targeted zones and routes on the busiest plan. (CB-13 · value)
- A declared share of its devices is Existing.
- The same seed produces the same project.
- The script generates buildings, plans, devices, obstructions, zones and routes only, and takes its counts as options that later stories extend.
**Evidence to record**
- Against that fixture on the locally run server, search and filter return within 1 second in at least 19 of 20 trials.
- Selection and direct-edit feedback appear within 250 ms in at least 19 of 20 trials.
- A single-item save is acknowledged within 2 seconds in at least 19 of 20 trials.
- A change is seen in a second browser within 5 seconds in at least 19 of 20 trials.
- The project is open and usable within 10 seconds in at least 19 of 20 trials.
- A switch to another saved plan completes within 5 seconds in at least 19 of 20 trials.
- All results are recorded as development measurements, not as acceptance evidence.

Notes: Left to later stories: survey notes and photos in the fixture (story 2.17); an inventory file (story 6.2); plan and photo files up to the 8 GiB budget (story 8.6); the small functional project, the workload manifest, its confirmation and the reference calculations (story 10.1); acceptance measurement (story 10.2).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R30, R33
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.11: Acceptance-size test project and first timings"
