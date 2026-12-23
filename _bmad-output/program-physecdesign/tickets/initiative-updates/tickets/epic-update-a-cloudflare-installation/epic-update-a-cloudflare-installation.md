---
tracker_id: "SCRUM-140"
type: epic
title: "Story 9.13: Update a Cloudflare installation with one action"
parent: "initiative-updates"
covers: ["R3", "R4", "R5", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-signed-public-releases", "epic-the-update-record-and-one", "epic-data-conversions-the-health", "epic-experiment-r14-a-new-runtime", "epic-installed-version-and-update", "epic-when-a-self-hosted-update-fails"]
refined: false
---

# Story 9.13: Update a Cloudflare installation with one action

## Description

As an administrator of a Cloudflare installation, I want Update to start our own deployment of the new release, so that updating needs one action and no visit to GitHub.

## Outcome

Updating needs one action and no visit to GitHub.

## Source criteria

As an administrator of a Cloudflare installation, I want Update to start our own deployment of the new release, so that updating needs one action and no visit to GitHub.

Covers: FR-72, NFR-8, FR-70 (Settings), FR-71, AD-17, AD-20, AD-21, experiment R16. Screens: S-35, S-33.

**Core behaviour**
- An administrator stores a GitHub token for the organisation's copy of the repository in Settings.
- The token is kept as the other settings secrets of story 1.15 are: encrypted and showing only its last 4 characters.
- Saving or replacing the token is logged without its value.
- A recovery without the deployment key (story 8.8) clears the token with the other stored secrets.
- With a newer release and a stored token, S-35 shows what the update will do in order, an estimate of how long changes will be stopped, taken from the stored size and the duration of the last backup, and Update now.
- Before anything is stopped, Update reads the update workflow in the organisation's copy with the token, confirming that the token reaches it, and checks that the named release exists in the public release list.
- After those checks the installation writes the update record as stopping, warns signed-in users as in story 9.8, stops accepting changes of every kind at the stop time, takes the complete "before an update" backup, makes the record prepared once that backup has succeeded, and, after noting in the record that the run is being started, starts one run of the workflow of story 9.12 through GitHub, naming the release and the record's attempt identifier; no second run is ever started for that attempt.
- The release's signature is therefore verified after users are warned, changes stopped and the backup taken; S-35 lists the steps in that order and states that this differs from a self-hosted update, which verifies first.
- Every attempt and its outcome is recorded in the activity log with the administrator who started it.

**Refusals and edge cases**
- If either check before stopping fails, the reason is shown, no user is warned and changes continue to be accepted.
- If the backup fails, the record is removed, nothing is deployed, changes are accepted again, and the attempt is shown and logged.
- If GitHub refuses the request to start the run with a client error, the run is confirmed not started: nothing is deployed, the prepared record is withdrawn, changes are accepted again, and the attempt is shown and logged.
- If GitHub answers with a server error, does not answer in time, or the answer is lost, the installation does not treat a run missing from GitHub's list as proof that none exists; it withdraws the prepared record, which succeeds only while the record is still prepared.
- Once the record is withdrawn, no run for this attempt can deploy, because the check of story 9.12 answers yes only to a prepared record with the same identifier; changes are accepted again, and the attempt is shown and logged as "start not confirmed".
- If the record is already installing when the installation tries to withdraw it, a run did start, and the attempt continues as a running update.
- While an update runs a second request to update is refused, and Update is disabled with the reason while a backup or restore job is running.
- When a prepared record is withdrawn for having no yes in time, as story 9.3 states, the installation also asks GitHub to cancel the run, and the attempt is shown and logged as "no result".
- A run for a withdrawn attempt fails the check of story 9.12 and stops without deploying, whether or not GitHub cancelled it.
- If the record is installing, changes stay stopped until the update or the return has completed, whatever the time; a version being installed that never arrives is returned from as in story 9.12.
- If the record is installing and neither the update nor the return can be confirmed complete, the installation stays stopped for changes and shows the warning of story 9.10 with the Cloudflare steps to recover by hand.

**Access and restore**
- A project revision restore leaves the GitHub token unchanged; it is an installation setting.

**Evidence to record**
- Experiment R16: a fine-grained token with only the Actions permission is tried; the narrowest permission that starts the run is recorded, or the classic `repo` scope is recorded if none narrower works.
- On a deployed Cloudflare test installation, a test that sends saves throughout an update finds every acknowledged one present afterwards, and an open page submits its unsaved edits.
- On a test Cloudflare account, an installation two releases behind updates directly to the latest with its data converted.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R3, R4, R5, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.13: Update a Cloudflare installation with one action"

## Notes

- Waits on epic-signed-public-releases because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-the-update-record-and-one because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-data-conversions-the-health because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-experiment-r14-a-new-runtime because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-installed-version-and-update because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-when-a-self-hosted-update-fails because: it needs the failure warning.
