---
tracker_id: "SCRUM-18"
type: epic
title: "Story 10.1: Acceptance fixtures and the workload manifest"
parent: "initiative-acceptance"
covers: ["R5", "R11"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 10.1: Acceptance fixtures and the workload manifest

## Description

As the product owner, I want the test workload written down and confirmed before anything is measured, so that results cannot be made to pass by changing the fixture afterwards.

## Outcome

Results cannot be made to pass by changing the fixture afterwards.

## Source criteria

As Kevin, the product owner, I want the test workload written down and confirmed before anything is measured, so that results cannot be made to pass by changing the fixture afterwards.

Covers: acceptance profile, SM-5, NFR-4 (reference calculations).

**Core behaviour**
- The fixture script of story 2.11 is extended to build the small functional project.
- The small functional project and the larger, acceptance-size project of story 2.11 are loaded on the Cloudflare test installation.
- The larger project has about 10 buildings, 600 devices including 150 physical cameras, 20 to 30 plans, and about 60 cameras on the busiest plan.
- The fixtures contain what the functional coverage needs: several floors, cameras and other equipment, an obstruction, a targeted zone, routes, costs and capacity, survey evidence, an existing-site survey with unknown details, retained equipment and cable, and a planned replacement recorded as actual work.
- Where the script does not yet produce one of those, this story extends it.
- A written manifest for each of the two fixtures records the plans, boundaries and geometry, zones, physical cameras against analytical views and configured streams, connections, evidence and history volumes, stored size, and the hardware, browsers and network conditions of the test.
- The manifest declares the parser, decoded-image and page-complexity guards and the temporary space the jobs use.
- Independent reference values are produced outside the application's code, by hand or by a separate script, for a stated set of optical, field-of-view and DORI cases and zone qualifying-area cases, and for counts, units, rounding and allowance arithmetic in the schedules and estimate.
- The zone cases include those of the coverage accuracy study, and its exact calculation is one of the references.
- Kevin confirms in writing that the larger fixture is representative, and both manifests are fixed at that point, before any acceptance run.

**Refusals and edge cases**
- A change to a fixture after the confirmation is recorded as a new manifest version, and the affected runs are repeated. (CF-35 · reading)
- Timings recorded by earlier stories against the fixture are development measurements and are not quoted as acceptance evidence.

**Limits and values**
- The small functional project has about 50 devices. (CF-36 · value)

**Evidence to record**
- The reference cases, the method and the values are recorded with the manifest.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-acceptance/initiative-acceptance.md, section Requirements, R5, R11
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 10.1: Acceptance fixtures and the workload manifest"
