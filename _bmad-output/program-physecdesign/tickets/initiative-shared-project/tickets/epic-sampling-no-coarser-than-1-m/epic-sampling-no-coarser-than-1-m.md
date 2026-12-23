---
tracker_id: "SCRUM-160"
type: epic
title: "Story 2.14: Sampling no coarser than 1 m, a time allowance and saved summaries"
parent: "initiative-shared-project"
covers: ["R30"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.14: Sampling no coarser than 1 m, a time allowance and saved summaries

## Description

As a designer, I want every result computed at a stated fidelity and never quietly coarsened, so that the numbers mean the same on a small plan and a large one.

## Outcome

The numbers mean the same on a small plan and a large one.

## Source criteria

As a designer, I want every result computed at a stated fidelity and never quietly coarsened, so that the numbers mean the same on a small plan and a large one.

Covers: NFR-4, AD-9, experiment R2. Screens: S-05.

**Core behaviour**
- Sampling is 1 m or finer on every plan. A floor total shows the spacing used, and a zone result shows how close its percentage is, for example "within 0.5 points".
- The prototype's fixed work budget and cell cap are removed.
- The contour mesh has its own size limit; above it the map shows the sampled overlay instead.
- The numbers are the same with either presentation, and the result says it is an estimate.
- The polygon clipping step uses one boundary for both its inside test and its intersection: a test case with a camera footprint crossing the boundary gives the same area by both paths.
- The last final summary for each floor is saved with a fingerprint of its inputs.
- On reopening, a summary whose fingerprint no longer matches is shown as Updating, not as final.
**Refusals and edge cases**
- A calculation that would exceed its time allowance is shown as Incomplete with the reason.
- Sampling is never coarsened to finish in time.
**Limits and values**
- The time allowance for one calculation is 30 seconds; 10 seconds remains the target that is measured. (CB-17 · value)
**Access and restore**
- A revision restore does not bring back saved summaries; they are recalculated from the restored inputs.
**Evidence to record**
- On the busiest plan of the fixture from story 2.11, the spacing shown is 1 m or finer.
- That plan is timed in a Web Worker in a browser with 60 cameras and all 20 zones, and completes within 10 seconds of a committed edit in at least 19 of 20 trials.
- The timing is recorded as a development measurement.

Notes: Experiment R2 found that the prototype's work budget and cell cap coarsen sampling to 6 to 12 m on the acceptance workload, and that without them 60 cameras and 20 zones finish in under half a second at 0.5 m. Examination of the R2 experiment copies found the contour-mesh limit and the two clipping boundaries, which are prototype behaviour to correct. Left to later stories: acceptance measurement (story 10.2).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R30
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.14: Sampling no coarser than 1 m, a time allowance and saved summaries"
