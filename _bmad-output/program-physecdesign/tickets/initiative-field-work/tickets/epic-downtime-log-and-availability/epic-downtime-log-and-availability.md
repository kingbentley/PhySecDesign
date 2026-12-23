---
tracker_id: "SCRUM-175"
type: epic
title: "Story 5.21: Downtime log and availability"
parent: "initiative-field-work"
covers: ["R26"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.21: Downtime log and availability

## Description

As a technician, I want to log outages during a run and have availability worked out from the log, so that the figure is a fact of the record and not an opinion.

## Outcome

The figure is a fact of the record and not an opinion.

## Source criteria

As a technician, I want to log outages during a run and have availability worked out from the log, so that the figure is a fact of the record and not an opinion.

Covers: FR-64 (downtime log and availability). Screens: S-17.

**Core behaviour**
- During a run, an outage is logged as its own entry with what was affected, start, end, description and, where it is a fault, a linked issue.
- Each entry records which of the run's covered devices were affected. The default is all of them.
- Entries added by different people all remain.
- Each entry states whether it counts toward availability. An entry that does not count requires a short reason.
- An uncounted entry stays visible and does not change availability.
- An entry with no end reads "continuing". It counts up to the present while the run is open and up to the run's end once it has ended.
- A counted entry counts for its duration multiplied by the share of the run's covered devices it affected.
- Where counted entries overlap, a device affected by more than one is counted once for the time they overlap. (CD-39 · reading)
- Availability is the time not down divided by the run's elapsed time, as a percentage, shown beside the target and the totals of counted and uncounted downtime.
- Availability is marked Provisional while the run is open.

**Refusals and edge cases**
- An entry's end must be later than its start.
- Counted time is limited to the run: the part of an outage before the run's start or after its end is not counted.
- There is no field in which to type availability.

**Limits and values**
- Availability is shown to two decimal places. (CD-27 · value)
- A 60-minute run covering four devices, with one counted 12-minute outage affecting one of them, shows 95.00%.

**Access and restore**
- A revision restore leaves downtime entries unchanged.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R26
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.21: Downtime log and availability"
