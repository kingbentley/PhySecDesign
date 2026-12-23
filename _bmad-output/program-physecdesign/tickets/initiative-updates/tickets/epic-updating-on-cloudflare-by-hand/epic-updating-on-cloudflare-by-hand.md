---
tracker_id: "SCRUM-149"
type: epic
title: "Story 9.14: Updating on Cloudflare by hand, and the update instructions"
parent: "initiative-updates"
covers: ["R2", "R5", "R7"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-signed-public-releases", "epic-the-update-record-and-one", "epic-data-conversions-the-health", "epic-experiment-r14-a-new-runtime", "epic-installed-version-and-update"]
refined: false
---

# Story 9.14: Updating on Cloudflare by hand, and the update instructions

## Description

As an administrator of a Cloudflare installation, I want exact steps for updating without one-step deployment and clear warning when a release cannot be returned from, so that I can always update and always know the way back.

## Outcome

I can always update and always know the way back.

## Source criteria

As an administrator of a Cloudflare installation, I want exact steps for updating without one-step deployment and clear warning when a release cannot be returned from, so that I can always update and always know the way back.

Covers: FR-72 (manual steps), FR-66 (instructions), NFR-7, AD-20, AD-21. Screens: S-35.

**Core behaviour**
- Without a stored token, S-35 shows numbered steps to run the workflow by hand in place of Update now, including the backup first and the way back.
- The first manual step is "Prepare for a manual update" on S-35, which writes the update record as stopping, warns users, stops changes, takes the backup and makes the record prepared exactly as Update now does. (CF-34 · reading)
- After preparing, S-35 shows the attempt identifier to enter with the release name when starting the run by hand.
- For a release marked as changing a Durable Object class, S-35 says before starting that no automatic return is available and shows the manual procedure in place of Update now.
- That procedure is: prepare as above; start the workflow by hand with its class-change input; the update then installs, converts and runs the health check as any other, and the record carries the class-change flag of story 9.12, so no automatic return is attempted.
- If such an update fails, the installation stays stopped for changes and S-35 and the sign-in page give the way back: recover the installation from the pre-update backup into a fresh deployment of the earlier version, as story 8.7 describes.
- With update checks turned off, S-35 shows the manual steps with a place to name the release.
- Published instructions for updating on Cloudflare cover keeping the organisation's copy of the repository, copying the update secret shown on S-35 into that copy's secrets, turning off any automatic deployment of that copy, creating the token with the permission recorded by R16, storing it in Settings to set up one-step deployment, the manual steps, and the difference in order from a self-hosted update.

**Refusals and edge cases**
- A manual update prepared and not followed by a run can be cancelled by the administrator: the prepared record is withdrawn and changes are accepted again at once, and a run started by hand for that preparation, queued or later, stops without deploying.
- A manual preparation not followed by a yes in time is withdrawn by the installation, as story 9.3 states.
- A run started for a cancelled preparation deploys nothing after a new preparation for the same release, because the new record carries a new attempt identifier.

**Evidence to record**
- A person follows the manual steps on a test Cloudflare account, and both an update and a return work.
- A person follows the published instructions on a test Cloudflare account from one published release to the next, and each place they got stuck is recorded and corrected.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R2, R5, R7
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.14: Updating on Cloudflare by hand, and the update instructions"

## Notes

- Waits on epic-signed-public-releases because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-the-update-record-and-one because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-data-conversions-the-health because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-experiment-r14-a-new-runtime because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-installed-version-and-update because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
