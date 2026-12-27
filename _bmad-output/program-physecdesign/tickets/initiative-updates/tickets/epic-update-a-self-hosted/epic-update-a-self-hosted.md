---
tracker_id: "SCRUM-83"
type: epic
title: "Story 9.7: Update a self-hosted installation with one action"
parent: "initiative-updates"
covers: ["R4", "R5", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-signed-public-releases", "epic-the-update-record-and-one", "epic-data-conversions-the-health", "epic-experiment-r14-a-new-runtime", "epic-installed-version-and-update"]
refined: false
---

# Story 9.7: Update a self-hosted installation with one action

## Description

As an administrator of a self-hosted installation, I want to install a new release with one action, so that updating needs no command line and loses no saved work.

## Outcome

Updating needs no command line and loses no saved work.

## Source criteria

As an administrator of a self-hosted installation, I want to install a new release with one action, so that updating needs no command line and loses no saved work.

Covers: FR-72, NFR-8, FR-71, AD-20, AD-21. Screens: S-35.

**Core behaviour**
- With a newer release available, S-35 shows what the update will do in order, an estimate of how long changes will be stopped, taken from the stored size and the duration of the last backup, and Update now; nothing installs without that action.
- The Compose file gains the updater container, the only part allowed to start and stop containers.
- The application reaches the updater over a private connection protected by a shared secret, which is also the update secret of story 9.3.
- On Update now, the installation writes the update record as stopping and gives the updater the attempt identifier and the release. The updater verifies the image's signature and pulls the image by its digest before any user is warned. The stop time is set only when the updater has reported the image verified and pulled; if the updater cannot be reached, the record is removed and the refusal is shown before any warning.
- Then: signed-in users are warned; at the stop time changes of every kind stop; a complete backup of every project and of the installation's data is taken as the "before an update" backup of story 8.1; the record becomes prepared; the updater asks whether the attempt stands, giving its identifier, the version and the running image's digest, which the installation stores as the way back while setting the record to installing; the updater removes the old container and then starts the new one by digest; under the new version the installation converts every project and its own data and runs the health check of story 9.4; the updater waits until the installation reports success or failure.
- The administrator's S-35 shows the progress list (signature checked, backup taken, new version installed, data converted, checked), each step done, in progress or waiting.
- After a successful update S-35 shows the new version and a link to its notes, and every project opens with its data intact.
- An installation two releases behind updates directly to the latest in one update, with its data converted.
- The update, each step and its outcome are recorded in the activity log with the administrator who started it.

**Refusals and edge cases**
- The updater refuses a version that is not from the configured repository and channel.
- A release with a bad signature, or an image that cannot be pulled, is refused before users are warned: the record is removed, nothing is installed, and the refusal is shown and logged.
- The updater starts exactly the digest it verified; a tag pointed elsewhere after the check is not used.
- If its yes is refused, or no record exists for its attempt, the updater ends without touching any container and discards the attempt; it waits for a yes no longer than the prepared time limit of story 9.3.
- The application container has no restart policy that could start a replaced image again.
- If the backup fails, the record is removed, nothing is installed, changes are accepted again, and the failure is shown and logged.
- While an update, a backup or a restore job runs, Update, Back up now and Restore are disabled with the reason, and a second administrator's request to update is refused by the server. (CF-27 · reading)
- A daily backup that falls due during an update does not start until the update has finished. (CF-27 · reading)

**Limits and values**
- The updater's time limit after the yes is three times the estimate shown on S-35, at least 30 minutes and at most 5 hours. (CF-42 · value)

**Access and restore**
- Only an administrator can use Update now; a standard user's direct call is refused.

Notes: Left to later stories: what signed-in users and open pages see (story 9.8); the command line and the update instructions (story 9.9); a failure after installation has begun (story 9.10). The releases for "two releases behind" come from the test channel of story 9.2.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R4, R5, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.7: Update a self-hosted installation with one action"

## Notes

- Waits on epic-signed-public-releases because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-the-update-record-and-one because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-data-conversions-the-health because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-experiment-r14-a-new-runtime because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-installed-version-and-update because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
