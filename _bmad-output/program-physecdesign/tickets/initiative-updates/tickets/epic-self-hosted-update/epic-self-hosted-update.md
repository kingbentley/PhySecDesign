---
tracker_id: "SCRUM-104"
type: epic
title: "Story 9.9: Self-hosted update from the command line, and the update instructions"
parent: "initiative-updates"
covers: ["R2", "R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-signed-public-releases", "epic-the-update-record-and-one", "epic-data-conversions-the-health", "epic-experiment-r14-a-new-runtime", "epic-installed-version-and-update"]
refined: false
---

# Story 9.9: Self-hosted update from the command line, and the update instructions

## Description

As an administrator of a self-hosted installation, I want the same update available from a command line and written instructions for both ways, so that I can update when the interface is not the right tool.

## Outcome

I can update when the interface is not the right tool.

## Source criteria

As an administrator of a self-hosted installation, I want the same update available from a command line and written instructions for both ways, so that I can update when the interface is not the right tool.

Covers: FR-72, FR-66 (instructions), AD-21. Screens: S-35.

**Core behaviour**
- The steps of story 9.7 can be run from a command line on the server and produce the same result and the same activity-log entries.
- Published instructions for updating a self-hosted installation cover adding the updater container to an existing Compose file, Update now, the command-line equivalent and what users will see.
- With update checks turned off, S-35 on a self-hosted installation shows the command-line steps to update to a named release.

**Evidence to record**
- A person follows the instructions on a test server from one published release to the next, and each place they got stuck is recorded and corrected.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R2, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.9: Self-hosted update from the command line, and the update instructions"

## Notes

- Waits on epic-signed-public-releases because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-the-update-record-and-one because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-data-conversions-the-health because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-experiment-r14-a-new-runtime because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-installed-version-and-update because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
