---
tracker_id: "SCRUM-49"
type: epic
title: "Story 10.4: Measure the long jobs and a full-size recovery on Cloudflare"
parent: "initiative-acceptance"
covers: ["R1", "R5", "R11"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 10.4: Measure the long jobs and a full-size recovery on Cloudflare

## Description

As the product owner, I want every long job and a whole recovery timed at full size on Cloudflare, so that the file and recovery targets are accepted on recorded results.

## Outcome

The file and recovery targets are accepted on recorded results.

## Source criteria

As Kevin, the product owner, I want every long job and a whole recovery timed at full size on Cloudflare, so that the file and recovery targets are accepted on recorded results.

Covers: FR-34 (recovery targets), NFR-4, SM-5.

**Core behaviour**
- Each long file job is run three times at full size and meets its bound each time, with no correctness or integrity exception.
- The isolated recovery of story 8.7 is run at full size on Cloudflare.

**Refusals and edge cases**
- Every miss is reported as a miss with its figures.

**Limits and values**
- Selected PDF-page preview: within 30 seconds.
- Photo preview and processing: within 10 seconds.
- Inventory preview: within 30 seconds.
- Confirmed inventory import: within 30 seconds.
- A complete retained design or closeout edition: within 5 minutes.
- Portable backup creation: within 10 minutes.
- Portable backup validation and restoration after upload: within 15 minutes.
- The recovery point used is no more than 24 hours old.
- The recovery reaches a project that opens and acknowledges a save within 60 minutes.

**Evidence to record**
- Transfer times are recorded separately from processing times.
- The recovery's elapsed time and the preparation assumed are recorded.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-acceptance/initiative-acceptance.md, section Requirements, R1, R5, R11
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 10.4: Measure the long jobs and a full-size recovery on Cloudflare"
