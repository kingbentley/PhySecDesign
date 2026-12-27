---
tracker_id: "SCRUM-65"
type: epic
title: "Story 4.4: Camera-model templates"
parent: "initiative-design-and-issue"
covers: ["R13"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.4: Camera-model templates

## Description

As a designer, I want reusable camera definitions by manufacturer, model and lens, so that I enter a camera's optics once and coverage uses the real figures.

## Outcome

I enter a camera's optics once and coverage uses the real figures.

## Source criteria

As a designer, I want reusable camera definitions by manufacturer, model and lens, so that I enter a camera's optics once and coverage uses the real figures.

Covers: FR-47. Screens: S-08 Camera models.

**Core behaviour**
- Templates can be created, edited, duplicated and searched by manufacturer, model number and lens or variant.
- A template records resolution as width by height in pixels for each capture mode.
- A template records lens type (fixed or varifocal) and focal length or focal-length range.
- A template records horizontal and vertical field of view in degrees, with the mode and focal setting they apply to.
- A template records the active imaging dimensions in millimetres where known, and the source of the specification.
- When placing a camera, the designer picks a template or the generic camera. The generic camera stays available.
- Two cameras placed from one varifocal template can hold different focal settings within the template's range, and each gives its own coverage and DORI result.
- Changing a camera's resolution or mode makes its results use that mode's pixels and framing, not the model's maximum.
- Editing a template afterwards leaves cameras already placed, saved revisions and survey evidence unchanged.
- A placed camera shows that its template has changed and takes the new values only when an Editor applies them to it. (CC-08 · reading)

**Refusals and edge cases**
- A camera placed from a fixed-lens template cannot be given another focal length.
- A focal setting outside a varifocal template's range is refused.
- A missing optical value shows as Unknown in the template and on the camera.
- A result that needs a missing value shows as not assessed with the missing input named; no generic value is substituted. (CC-09 · reading)

**Access and restore**
- A revision restore leaves templates unchanged. A camera that a restore returns holds the optical values recorded in the revision, and shows that its template has changed if it has. (CC-10 · reading)

Notes: Left to later stories: the retest that applying changed values triggers on a tested camera (story 5.14); several views and streams per camera (story 7.1); pan/tilt/zoom ranges (story 7.2).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R13
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.4: Camera-model templates"
