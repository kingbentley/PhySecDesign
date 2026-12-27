---
tracker_id: "SCRUM-137"
type: epic
title: "Story 7.11: Package sheets for the extended model"
parent: "initiative-modelling"
covers: ["R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 7.11: Package sheets for the extended model

## Description

As a designer, I want packages to carry the closets, ports, inter-floor runs, annotations and camera analysis detail, so that the printed record matches the model.

## Outcome

The printed record matches the model.

## Source criteria

As a designer, I want packages to carry the closets, ports, inter-floor runs, annotations and camera analysis detail, so that the printed record matches the model.

Covers: FR-33 (remaining contents). Screens: S-37.

**Core behaviour**
- Design and Closeout packages include closet equipment and port schedules, stating the Current or Proposed basis, reservations, power assumptions and unresolved warnings.
- The Closeout package shows port dispositions from removals, with historical endpoints apart from current assignments.
- Floor sheets show inter-floor continuation labels.
- A run schedule lists each run's identifier, terminations, floors and risers, length breakdown, fixed extras, percentage, suggested and selected supply, measured length and completeness.
- Each run is counted once in schedules and totals across sheets and volumes.
- Annotations appear on plan sheets by default with their labels and a legend.
- Analysis sheets mark assessed views, illustrative fisheye previews and unassessed panoramic outputs differently.
- Analysis sheets show a pan/tilt/zoom camera's resting view as counted, and its previews and reach as not counted, each labelled.
- Equipment schedules show each door with its linked components and their own identifiers.

**Refusals and edge cases**
- When annotations are left out, the package says so, and the outstanding-issue summary is still included.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-modelling/initiative-modelling.md, section Requirements, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 7.11: Package sheets for the extended model"
