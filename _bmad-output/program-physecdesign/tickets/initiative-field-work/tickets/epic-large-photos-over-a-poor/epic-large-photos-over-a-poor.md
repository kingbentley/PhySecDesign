---
tracker_id: "SCRUM-124"
type: epic
title: "Story 5.12: Large photos over a poor connection"
parent: "initiative-field-work"
covers: ["R30", "R31"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.12: Large photos over a poor connection

## Description

As a technician, I want a large photo to finish uploading when the signal is weak, so that evidence from a basement or a car park is not lost.

## Outcome

Evidence from a basement or a car park is not lost.

## Source criteria

As a technician, I want a large photo to finish uploading when the signal is weak, so that evidence from a basement or a car park is not lost.

Covers: experiment R4, NFR-2, NFR-3.

**Core behaviour**
- A photo at the size limit, taken on a phone, reaches Saved over a slow connection that drops twice, resuming each time from the last accepted part.

**Limits and values**
- The test photo is 25 MiB, the upload is throttled to 400 kbit/s, and the connection is dropped twice during the upload. (CD-15 · value)

**Evidence to record**
- Experiment R4 is run on a real iPhone and a real Android phone under those conditions.
- The architecture's experiment record states the time taken on each phone, whether resume worked, and the decision on the fallback (smaller parts, or a warning before very large files).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R30, R31
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.12: Large photos over a poor connection"
