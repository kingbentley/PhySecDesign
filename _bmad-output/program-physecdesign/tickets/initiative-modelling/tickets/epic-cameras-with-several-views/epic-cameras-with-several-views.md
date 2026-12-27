---
tracker_id: "SCRUM-33"
type: epic
title: "Story 7.1: Cameras with several views and streams"
parent: "initiative-modelling"
covers: ["R2", "R7"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 7.1: Cameras with several views and streams

## Description

As a designer, I want one camera body to carry several views and streams, so that multi-head and panoramic cameras are analysed honestly and bought once.

## Outcome

Multi-head and panoramic cameras are analysed honestly and bought once.

## Source criteria

As a designer, I want one camera body to carry several views and streams, so that multi-head and panoramic cameras are analysed honestly and bought once.

Covers: FR-48, FR-19 (views and streams).

**Core behaviour**
- A four-head template creates one physical camera with four views.
- Each view has its own stable identifier, resolution, lens setting, bearing, tilt and condition, and can be inspected separately.
- Each view is analysed with its own inputs, and a combined result names the view that supplies it.
- The camera counts as one device in the estimate and contributes one device's power demand to capacity, whatever its number of views.
- Capacity counts only the streams configured as recorded or transmitted. Four displayed crops add no stream.
- A fisheye camera's preview is drawn as illustrative, and only when its mounting, angular extent and chosen range are known.
- A fisheye view's DORI is Not assessed, and it earns no credit toward a zone target.
- A stitched-panorama camera keeps its source-head profiles apart from its composite output. Source heads are analysed individually, and the composite's DORI is Not assessed.
- A view marked Faulty is not credited on the Current installation basis, and the camera's other views still are.
- Changing one head's settings on an installed camera flags that head's checks only.
- An issued design keeps the views and results it captured after the camera is edited.

**Refusals and edge cases**
- An area seen only by a fisheye or composite view is reported as Not assessed, not as having no camera view.
- A zone whose target is unmet, and that such a view is in range of, shows Not demonstrated, not Shortfall.

**Access and restore**
- A revision restore returns the views and streams of a Proposed camera and leaves those of an Existing camera, with each view's condition, unchanged.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-modelling/initiative-modelling.md, section Requirements, R2, R7
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 7.1: Cameras with several views and streams"
