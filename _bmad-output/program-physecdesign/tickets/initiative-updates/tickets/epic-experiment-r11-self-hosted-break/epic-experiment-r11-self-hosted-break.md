---
tracker_id: "SCRUM-123"
type: epic
title: "Story 9.11: Experiment R11, self-hosted: break an update at every step"
parent: "initiative-updates"
covers: ["R5", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-signed-public-releases", "epic-the-update-record-and-one", "epic-data-conversions-the-health", "epic-experiment-r14-a-new-runtime", "epic-installed-version-and-update"]
refined: false
---

# Story 9.11: Experiment R11, self-hosted: break an update at every step

## Description

As the product owner, I want a self-hosted update broken at each step and the outcome recorded, so that the Update control is released only when every failure returns cleanly.

## Outcome

The Update control is released only when every failure returns cleanly.

## Source criteria

As Kevin, I want a self-hosted update broken at each step and the outcome recorded, so that the Update control is released only when every failure returns cleanly.

Covers: FR-72 (return), NFR-8, experiment R11.

**Core behaviour**
- On a test server an update is broken at each step in turn: the signature, an image that cannot be pulled, a cancel during the warning, the backup, the updater stopped during the backup, the updater stopped after its yes and before the swap, the image swap, the conversion of one project, each part of the health check, the time limit passing just as the update succeeds, the return, no container answering the request to return, a power loss during the return, a cancel during the backup, and a forced kill between each pair of steps.
- Two updates are run one after the other, and the second succeeds.

**Evidence to record**
- The observed outcome of each case is recorded and matches the criteria of story 9.7 and story 9.10.
- After each return, a user signed in before the update continues without signing in again, and a reviewer link issued before it still opens.
- On an installation at the acceptance size, how long changes stay stopped is measured for a successful update and for a return, split into backup, conversion and restore, and compared with the estimate shown on S-35.
- The time from the yes to the new container answering is measured, and the arrival deadline is confirmed to exceed it with margin.

Notes: R11's fallback is to hold back the release of the Update control until every step returns cleanly. The releases come from the test channel of story 9.2; any used as the version before are built from a commit that contains story 9.3 to story 9.10. The Cloudflare part of R11 is story 9.15.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R5, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.11: Experiment R11, self-hosted: break an update at every step"

## Notes

- Waits on epic-signed-public-releases because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-the-update-record-and-one because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-data-conversions-the-health because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-experiment-r14-a-new-runtime because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-installed-version-and-update because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
