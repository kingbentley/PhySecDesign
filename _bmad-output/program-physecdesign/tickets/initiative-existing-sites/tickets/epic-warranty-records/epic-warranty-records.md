---
tracker_id: "SCRUM-174"
type: epic
title: "Story 6.17: Warranty records"
parent: "initiative-existing-sites"
covers: ["R3", "R23"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.17: Warranty records

## Description

As a designer, I want to record the warranty on an installation and on individual devices, so that anyone can see what is covered and until when.

## Outcome

Anyone can see what is covered and until when.

## Source criteria

As a designer, I want to record the warranty on an installation and on individual devices, so that anyone can see what is covered and until when.

Covers: FR-65 (warranty records and status), FR-33 (warranty details). Screens: S-23 warranty step, S-19.

**Core behaviour**
- Close out gains a warranty step. A scope's installation warranty has a term, a start date, a provider, a note and covered items.
- The start date defaults to the scope's closeout date and can be changed.
- Covered items default to the equipment and cable newly installed in that scope and can be adjusted.
- A device can also carry a manufacturer warranty with its own term, start date and provider.
- A device covered by more than one warranty shows each separately.
- Each warranty shows its calculated end date, which is the start date plus the term. (CE-27 · reading)
- Each warranty shows its status as of a stated date: Not started before the start date, In warranty from the start date to the end date inclusive, Expired after it.
- Equipment with no warranty recorded shows Unknown, never Expired. This includes surveyed existing equipment.
- Changing a warranty's term, start date, provider or covered items is recorded with actor and time, and the earlier values stay in its history.
- Warranty details are shown on the device record and as an optional column in the equipment schedule.
- When an issue is raised on a device, the device's warranty status is shown on the issue.
- A warranty is its own record, kept apart from the closeout record. The Closeout package shows the warranty details as they stand at the package's cutoff.
- Skipping the warranty step records no warranty.

**Refusals and edge cases**
- A term of zero, a negative term or a part-month term is refused.
- A warranty recorded on a scope that is not yet closed, with no start date entered, shows Not started. (CE-29 · reading)
- With no scope active, a warranty can still be added or changed.
- Adding or changing a warranty, at the warranty step or later, leaves the scope's closeout record unchanged, checked by hash.

**Limits and values**
- A warranty term is entered in whole months, with a minimum of 1. (CE-30 · value)

**Access and restore**
- A revision restore leaves warranties unchanged.

Notes: Left for later: the under-warranty suggestion on a service visit (story 6.18).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R3, R23
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.17: Warranty records"
