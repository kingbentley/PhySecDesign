---
tracker_id: "SCRUM-120"
type: epic
title: "Story 7.9: Cable runs between floors through named risers"
parent: "initiative-modelling"
covers: ["R1", "R11", "R14"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 7.9: Cable runs between floors through named risers

## Description

As a designer, I want one cable run to cross floors through a named riser, so that each run is drawn where it really goes and counted once.

## Outcome

Each run is drawn where it really goes and counted once.

## Source criteria

As a designer, I want one cable run to cross floors through a named riser, so that each run is drawn where it really goes and counted once.

Covers: FR-9, FR-52 (runs, segments and risers), FR-60 (riser references). Screens: S-12, S-13.

**Core behaviour**
- Connections gains a Cable runs list with one row per physical run.
- A riser is a named point with a stable identifier and from and to floors.
- Several runs can use one riser, and selecting the riser lists them.
- One run keeps one identifier across its ordered floor segments and its riser, and its detail shows both terminations.
- The run appears on each of its floors with a continuation label such as "to Level 2 via Riser R-1", and once in totals.
- Each segment is measured with its own floor's scale. No length between floors is taken from plan coordinates.
- Routes drawn under story 2.15 are converted and labelled horizontal-only until reviewed.

**Refusals and edge cases**
- Drawing or measuring a run sets no Installed mark and passes no check.
- A floor that a riser or a run segment refers to cannot be deleted, and the refusal lists the riser and the runs.

**Access and restore**
- A revision restore returns proposed runs with their segments and risers, and leaves existing runs unchanged. (CE-40 · reading)

Notes: Left for later: transition and drop lengths, extras and supply quantities (story 7.10); run schedules in packages (story 7.11).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-modelling/initiative-modelling.md, section Requirements, R1, R11, R14
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 7.9: Cable runs between floors through named risers"
