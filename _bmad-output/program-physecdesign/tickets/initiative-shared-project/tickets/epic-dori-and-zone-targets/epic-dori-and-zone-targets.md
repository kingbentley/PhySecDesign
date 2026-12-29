---
tracker_id: "SCRUM-153"
type: epic
title: "Story 2.13: DORI and zone targets, with uncertain results flagged"
parent: "initiative-shared-project"
covers: ["R14", "R15", "R16", "R30"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.13: DORI and zone targets, with uncertain results flagged

## Description

As a designer, I want image-detail levels and each zone's result against its target, so that I can see where the design falls short and where the answer is too close to call.

## Outcome

I can see where the design falls short and where the answer is too close to call.

## Source criteria

As a designer, I want image-detail levels and each zone's result against its target, so that I can see where the design falls short and where the answer is too close to call.

Covers: FR-14, FR-15, FR-16, NFR-4. Screens: S-05.

**Core behaviour**
- Turning the DORI overlay on or off changes no saved value and no result.
- At each point, combined DORI is the best single unobstructed view; two overlapping views below a level do not add up to that level.
- An area seen below Detect is shown differently from an unseen area.
- A zone with a target shows its achieved percentage, its deficient area, and one of four results: Target met, Shortfall, Not demonstrated or Uncertain near target.
- A zone's result uses its full polygon, and any part of the zone that was not assessed stays in the denominator.
- A zone's result is calculated as two percentages: the least and the most the zone can achieve, given the cameras, walls and target height entered. A part of the zone counts towards the least only when all of it is shown to qualify, and is left out of the most only when none of it does. A square cut by the zone's edge counts for the part inside the zone. (CB-15 · reading)
- Target met is shown only when the least reaches the target, or under the rule for a 100% target below. Shortfall is shown only when the most is below the target.
- While neither holds, the undecided parts are divided further, until the result is decided or the two percentages are within 0.1 percentage points of each other. For a target of 100%, dividing goes on down to squares 1 mm across.
- If the result is still undecided, it is shown as Uncertain near target with both percentages.
- A target of 100% is also met when the least is at least 99.9% and dividing down to squares 1 mm across has proved no part to fail. (CB-43 · value)
- The percentage shown for a zone comes from a least and a most no more than 0.5 percentage points apart. (CB-44 · value)
- Zone results stay visible while a camera is adjusted.
**Refusals and edge cases**
- A zone without a target shows no result.
- When the target is not met and a camera in range of the zone was left out of the calculation, the result is Not demonstrated, not Shortfall. (CB-16 · reading)
- Rounding for display never changes a result: 89.96% against a 90% target is not shown as Target met.

**Evidence to record**
- The zone results are compared with the independent reference in `experiments/coverage-accuracy`, and each agrees within 1 percentage point.

Notes: The [coverage accuracy study](../../../../../../experiments/coverage-accuracy/README.md) found that sampling one point per square is more than 2 points out for most partly covered entrance zones, and that the earlier rule left almost every wholly covered zone uncertain. Its `bounded.mjs` shows one way to meet these criteria. Left to later stories: Not demonstrated and Not assessed for unsupported views (story 7.1).

## Notes

- Decision: 2026-12-27, by the product owner: the overlay and the zone targets use only the seven levels of IEC 62676-4:2025. The levels of 2014 (DORI) are not offered beside them. Where the criteria above say "DORI" or "Detect", read the 2025 levels; the refinement rewrites them.
- Source: Axis Communications, white paper "Pixel density based on IEC 62676-4:2025", T10228570, September 2026 (https://whitepapers.axis.com/en/pixel-density-based-on-iec-62676-4-2025). It is not the standard itself; the values are to be checked against a purchased copy before anyone relies on them.

| Level | Pixels per metre | Pixels across a face of 16 cm |
| --- | --- | --- |
| Overview | 20 | 3 |
| Outline | 40 | 6 |
| Discern | 80 | 12 |
| Perceive | 125 | 20 |
| Characterize | 250 | 40 |
| Validate | 500 | 80 |
| Scrutinize | 1500 | 240 |

The pixels across a face are whole pixels, rounded down.

- The first three are the standard's low pixel density group, for perimeters and open ground; the other four its high one. The levels hold for people who look at video, not for video analytics or thermal cameras, and Scrutinize also needs a suitable angle. The app is to say so.
- Recommended with the decision and accepted with it: the edition is stored with each zone; a target of an earlier level is shown and a new choice asked for, never converted by itself. The source gives no way from the old levels to the new.
- To amend at refinement: PRD FR-14, FR-15 and its glossary, the UX document, the user manual, the reports, `site-studio/src/dori.js` and the zone's stored target.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R14, R15, R16, R30
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.13: DORI and zone targets, with uncertain results flagged"
