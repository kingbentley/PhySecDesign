---
tracker_id: "SCRUM-58"
type: epic
title: "Story 9.5: Experiment R14: a new runtime reads the previous release's data"
parent: "initiative-updates"
covers: ["R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-signed-public-releases", "epic-the-update-record-and-one", "epic-data-conversions-the-health"]
refined: false
---

# Story 9.5: Experiment R14: a new runtime reads the previous release's data

## Description

As the product owner, I want every release checked against data written by the one before, so that a runtime upgrade that cannot read existing data is never published.

## Outcome

A runtime upgrade that cannot read existing data is never published.

## Source criteria

As Kevin, I want every release checked against data written by the one before, so that a runtime upgrade that cannot read existing data is never published.

Covers: NFR-8, AD-20, experiment R14.

**Core behaviour**
- The release workflow of story 9.2 starts the new image, with its pinned runtime, against a data folder written by the previous release, and confirms that it opens the data, refuses it as not yet updated, fires an alarm set under the previous release, and reads the installation's own data.
- A test build made from the same commit and runtime converts the same data under an update record set by a test, and the result matches the expected records.

**Refusals and edge cases**
- A release that fails this check is not published.

**Evidence to record**
- Before a second release exists, the check is run with a data folder written by an earlier tagged build and a test conversion, and the result is recorded.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.5: Experiment R14: a new runtime reads the previous release's data"

## Notes

- Waits on epic-signed-public-releases because: it needs signed releases.
- Waits on epic-the-update-record-and-one because: it needs the update record.
- Waits on epic-data-conversions-the-health because: it needs conversions, the health check and the return.
