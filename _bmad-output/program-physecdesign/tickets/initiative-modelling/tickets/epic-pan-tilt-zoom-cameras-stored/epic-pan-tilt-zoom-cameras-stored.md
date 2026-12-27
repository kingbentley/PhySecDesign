---
tracker_id: "SCRUM-45"
type: epic
title: "Story 7.2: Pan/tilt/zoom cameras: stored positions and the resting view"
parent: "initiative-modelling"
covers: ["R4", "R15"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 7.2: Pan/tilt/zoom cameras: stored positions and the resting view

## Description

As a designer, I want a pan/tilt/zoom camera to count only where it rests, so that coverage is not overstated.

## Outcome

Coverage is not overstated.

## Source criteria

As a designer, I want a pan/tilt/zoom camera to count only where it rests, so that coverage is not overstated.

Covers: FR-63 (ranges, limits, stored positions, home, checks), FR-29 (pan/tilt/zoom starter). Screens: S-06.

**Core behaviour**
- A camera-model template can hold a pan range, a tilt range and a zoom range.
- A placed camera can hold its own pan and tilt limits within the model's range, edited as numbers or by handles.
- Unknown ranges and limits are shown as Unknown.
- A placed camera holds named stored positions, each with pan, tilt and zoom, and one can be marked Home.
- The home position alone contributes to combined coverage, DORI and zone results. In the PRD's worked example it alone counts toward the entrance zone.
- Previewing another stored position draws it with a dashed outline and a "not counted" banner and changes no totals.
- The camera counts as one device with one power demand, and stored positions add no streams.
- Changing the home position on an installed camera changes counted coverage and the zone results that depend on it, and flags that position's checks.
- Changing another stored position on an installed camera flags that position's checks, and changing a limit flags the limit checks.
- A pan/tilt/zoom checklist starter offers these checks: limits stop where intended; pan, tilt and zoom controls operate; each stored position shows its intended scene; the camera returns to home; limits or positions keep it from facing bright light.

**Refusals and edge cases**
- Without a home position the camera contributes no counted coverage and is flagged "No home position — not counted in coverage".
- Editing a stored position on a proposed camera flags no field check.
- A limit outside the model's known range is refused.

**Access and restore**
- Positions, limits and the home mark are kept in a named revision. A revision restore returns them for a proposed camera and leaves those of an installed camera unchanged.

Notes: Left for later: the reach layer (story 7.3); package sheets that show the resting view, previews and reach (story 7.11).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-modelling/initiative-modelling.md, section Requirements, R4, R15
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 7.2: Pan/tilt/zoom cameras: stored positions and the resting view"
