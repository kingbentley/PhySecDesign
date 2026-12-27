---
tracker_id: "SCRUM-131"
type: epic
title: "Story 9.12: The Cloudflare update workflow"
parent: "initiative-updates"
covers: ["R4", "R5", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-signed-public-releases", "epic-the-update-record-and-one", "epic-data-conversions-the-health", "epic-experiment-r14-a-new-runtime", "epic-installed-version-and-update", "epic-when-a-self-hosted-update-fails"]
refined: false
---

# Story 9.12: The Cloudflare update workflow

## Description

As an administrator of a Cloudflare installation, I want our own deployment of a release to check it, install it and roll back by itself, so that updating on Cloudflare is as safe as on our own server.

## Outcome

Updating on Cloudflare is as safe as on our own server.

## Source criteria

As an administrator of a Cloudflare installation, I want our own deployment of a release to check it, install it and roll back by itself, so that updating on Cloudflare is as safe as on our own server.

Covers: FR-72, NFR-8, FR-71, AD-20, AD-21, experiments R10 and R11.

**Core behaviour**
- The organisation's copy of the repository contains an update workflow that is started with the name of the release to install and the identifier of the attempt it is started for.
- The update secret of story 9.3, copied by an administrator into the organisation's repository, is presented by the workflow on every call to the installation.
- The workflow, not the Worker, verifies the release's signature, and does so before it deploys anything.
- Immediately before deploying, the workflow notes the Cloudflare version now deployed and asks the installation whether its attempt still stands, presenting the identifier, the release and that version. The installation answers yes only for a prepared record with the same identifier and release, and in the same step sets it to installing and stores that version as the way back. (CF-32 · reading)
- With a yes, the workflow deploys the release in Cloudflare's `immediate` code-update mode, so that running Durable Objects are replaced at once.
- Under the new version the installation object converts every project and its own data and runs the health check of story 9.4. The workflow asks the installation for the state of the update until it reports success or failure, and treats "updating" and version refusals as not finished.
- On success the record is removed and S-35 shows the new version.
- If the conversion of any project or the health check fails, or the time limit passes, the workflow asks the installation to return. Once the installation confirms that the record is returning, the workflow redeploys the stored version with Cloudflare's rollback in `immediate` mode or, if the rollback cannot do that, deploys that release's bundle in `immediate` mode.
- The earlier version restores what was converted, as in story 9.4, removes the record, accepts changes again and records the failed attempt in the activity log.

**Refusals and edge cases**
- With a bad signature the workflow deploys nothing and reports the refusal to the installation with its identifier; the installation withdraws only a prepared record with that identifier and release, accepts changes again, and shows and logs the refusal.
- If no prepared record with the same identifier and release exists, the workflow deploys nothing and ends. (CF-32 · reading)
- A run started for a withdrawn attempt deploys nothing even when a newer record names the same release, because its identifier does not match.
- If the reply to its question is lost, the workflow asks again and receives the same yes and the way back stored at the first.
- If the installation answers, by the record or by the attempt's recorded outcome, that the update has succeeded, the workflow ends without a rollback.
- If the installation cannot be reached to confirm a return, the workflow redeploys the stored version and repeats the request to return, which the version before accepts while the record is installing; if that version finds the attempt recorded as succeeded, the workflow deploys the release again.
- If, after deploying, the workflow finds its attempt returning or recorded as returned, it redeploys the stored version itself; an attempt recorded as succeeded is left alone.
- With its class-change input, the workflow never asks for a return and never redeploys an earlier version; the record carries a class-change flag under which the installation never sets returning by itself, and on a failure the public notice shows the recovery from the pre-update backup.
- If the run stops after its yes and before deploying, the arrival deadline makes the installation, still running the version before, set the record to returning, remove it and accept changes again.
- A deployment of the new version that lands after that finds no record and data in an older format, refuses requests as in story 1.1, and its refusal shows the steps to redeploy the previous release.
- If the run deploys the new version and then stops, the installation object completes the conversions and the health check by itself under the new version, an alarm under the new version counting as its arrival, and removes the record on success.
- If that conversion or health check fails with no run left to roll back, the installation sets the record to returning, and the public "updating" notice of story 9.3 gives the steps to redeploy the previous release, after which the earlier version completes the return.
- If the rollback or the restore cannot be completed, the installation shows the warning of story 9.10 with Cloudflare deployment steps to recover by hand, and never reports success.

**Limits and values**
- The workflow's time limit runs from the yes, includes the deployment, and is three times the estimate shown on S-35, at least 30 minutes and at most 5 hours. (CF-42 · value)

**Evidence to record**
- On a deployed Cloudflare test installation, the redeployment rule of story 1.2 and story 1.5 holds for a deployment by the workflow: after an update a user with two-step verification signs in with a current code, and a settings secret saved before the update still works.
- All criteria here are tested on a deployed Cloudflare test installation, with runs started by hand in GitHub and the record set by a test build.

Notes: Experiment R10, run on 2026-11-18, found that a deploy hook cannot name a version, so AD-21 chose the workflow run; it also found that Cloudflare's rollback never undoes data changes. The first part of R11 found that a deployment in `immediate` mode replaced a busy object in about 2 seconds; the second part found that a rollback accepts that mode too, and that a rollback restores the Worker secrets of the version it returns to. Left to later stories: starting the run from the interface (story 9.13); manual steps and releases that change a Durable Object class (story 9.14).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R4, R5, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.12: The Cloudflare update workflow"

## Notes

- Waits on epic-signed-public-releases because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-the-update-record-and-one because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-data-conversions-the-health because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-experiment-r14-a-new-runtime because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-installed-version-and-update because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-when-a-self-hosted-update-fails because: it needs the failure warning.
