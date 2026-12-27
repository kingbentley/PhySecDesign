---
tracker_id: "SCRUM-27"
type: epic
title: "Story 10.2: Measure the timed operations on Cloudflare, with one user and two"
parent: "initiative-acceptance"
covers: ["R5", "R11"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 10.2: Measure the timed operations on Cloudflare, with one user and two

## Description

As the product owner, I want every timed target measured at full size on Cloudflare, so that acceptance rests on recorded results.

## Outcome

Acceptance rests on recorded results.

## Source criteria

As Kevin, the product owner, I want every timed target measured at full size on Cloudflare, so that acceptance rests on recorded results.

Covers: NFR-4, SM-5.

**Core behaviour**
- Each timed operation in the PRD's performance table is run on the Cloudflare installation against the larger fixture in batches of 20.
- The runs are made with one user, and repeated with two users working at once.
- The two-user runs include editing conflicts on the same item and a review decision made while the other user edits.
- Each conflict keeps the pending input and overwrites neither user's work.
- Property-wide schedules, cost and capacity are shown to include all 600 devices, with physical cameras counted separately from views and streams.
- Incomplete analysis is marked Updating in every run observed.

**Refusals and edge cases**
- Every miss is reported as a miss with its figures.
- No fixture is simplified, and no camera or zone omitted, to pass.

**Limits and values**
- At least 19 of the 20 trials in each batch meet the target.
- Selection, button and direct-edit feedback: within 250 ms.
- Search and filter of the 600-device inventory: within 1 second.
- Save acknowledgement for a single item: within 2 seconds.
- A shared update visible on another connected client: within 5 seconds.
- Initial project open: within 10 seconds.
- Switch to another saved plan in an open project: within 5 seconds.
- Busiest-plan analysis after a committed edit: within 10 seconds.
- While an import, an analysis or an export runs, selection and button feedback still meets its 250 ms target in at least 19 of 20 trials. (CF-37 · reading)

**Evidence to record**
- All results, conditions and outliers are kept.
- Every trial is checked to have preserved data, access and calculation integrity, and the check is recorded.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-acceptance/initiative-acceptance.md, section Requirements, R5, R11
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 10.2: Measure the timed operations on Cloudflare, with one user and two"
