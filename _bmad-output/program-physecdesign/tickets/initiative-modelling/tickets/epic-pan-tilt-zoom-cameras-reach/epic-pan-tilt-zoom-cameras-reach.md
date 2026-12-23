---
tracker_id: "SCRUM-52"
type: epic
title: "Story 7.3: Pan/tilt/zoom cameras: reach on demand"
parent: "initiative-modelling"
covers: ["R15"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 7.3: Pan/tilt/zoom cameras: reach on demand

## Description

As a designer, I want to see separately where a pan/tilt/zoom camera could look, so that nobody mistakes what it can reach for what it covers.

## Outcome

Nobody mistakes what it can reach for what it covers.

## Source criteria

As a designer, I want to see separately where a pan/tilt/zoom camera could look, so that nobody mistakes what it can reach for what it covers.

Covers: FR-63 (reach and achievable detail). Screens: S-06.

**Core behaviour**
- Reach is drawn as a separate layer named "Reachable on demand", visibly different from covered area.
- Reach is never counted as covered or as overlap.
- A point within reach shows the best achievable detail there, labelled "one place at a time".
- An otherwise uncovered area within reach is identified as reachable on demand, not as having no camera view.
- Narrowing a pan limit shrinks the reach.
- A zone shows, apart from its counted result, which cameras can reach it on demand and the area reachable at each DORI level.
- The PRD's worked example holds: the loading-dock zone keeps its counted shortfall and separately shows that the camera can reach it on demand, with the achievable detail, and that line does not meet the target.

**Refusals and edge cases**
- With unknown pan or tilt limits no reach is drawn, and the camera's reach is disclosed as unassessed.
- With limits but no optical data, the reach outline is drawn with "Detail not assessed".

Notes: Left for later: package sheets that show reach as not counted (story 7.11).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-modelling/initiative-modelling.md, section Requirements, R15
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 7.3: Pan/tilt/zoom cameras: reach on demand"
