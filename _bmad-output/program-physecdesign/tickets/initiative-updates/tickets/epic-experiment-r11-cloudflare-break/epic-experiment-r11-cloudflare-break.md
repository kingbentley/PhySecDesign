---
tracker_id: "SCRUM-157"
type: epic
title: "Story 9.15: Experiment R11, Cloudflare: break an update at every step"
parent: "initiative-updates"
covers: ["R5", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-signed-public-releases", "epic-the-update-record-and-one", "epic-data-conversions-the-health", "epic-experiment-r14-a-new-runtime", "epic-installed-version-and-update"]
refined: false
---

# Story 9.15: Experiment R11, Cloudflare: break an update at every step

## Description

As the product owner, I want a Cloudflare update broken at each step and the outcome recorded, so that the Update control is released only when every failure returns cleanly.

## Outcome

The Update control is released only when every failure returns cleanly.

## Source criteria

As Kevin, I want a Cloudflare update broken at each step and the outcome recorded, so that the Update control is released only when every failure returns cleanly.

Covers: FR-72 (return), NFR-8, AD-20, experiment R11.

**Core behaviour**
- On a test Cloudflare account an update is broken at each step in turn: a bad token, a missing release, a cancel during the warning, the backup, a run that cannot be started, a prepared record with no yes in time, a run that stops after its yes and before deploying, a run that deploys the new version and then stops with the conversions then passing and then failing, a deployment that lands after the installation has returned by itself, a deployment that lands while the record is returning, a third version deployed during an update, a bad signature, the conversion of one project, the health check, the time limit passing just as the update succeeds, and the restore.
- Two updates are run one after the other, and the second succeeds.

**Refusals and edge cases**
- The answer to the start request is made to be lost while GitHub has accepted the run, in both orders: with the withdrawal reaching the installation before the run's check, and with the run's check reaching it first.
- In the first order the run deploys nothing and changes are accepted again; in the second the attempt continues as a running update and ends as an update or a return.
- With objects kept busy across a deployment and a return, the time each object takes to change version is recorded, and no request is found on which old and new code both acted.
- No object is found to stop itself more often than story 1.1 allows, including while a deployment is still reaching some regions.

**Evidence to record**
- The observed outcome of each case is recorded and matches the criteria of story 9.12 and story 9.13.
- Cloudflare's rollback command is confirmed, with the real update code, to redeploy the named version in `immediate` mode, as the second part of R11 showed with a probe.
- After a rollback, and after a redeployment of a bundle, the update secret and the deployment key are unchanged and the version before accepts the workflow's request to return.
- The time from the yes to the arrival of the new version is measured, and the arrival deadline is confirmed to exceed it with margin.
- After each return, a user signed in before the update continues without signing in again, and a reviewer link issued before it still opens.
- People in at least two regions use the installation during an update and during a return, and what each of them sees is recorded.
- On an installation at the acceptance size, how long changes stay stopped is measured for a successful update and for a return, and compared with the estimate shown on S-35.
- A release that changes a Durable Object class is installed on a test account by the manual procedure of story 9.14, its failure is followed by the way back that story gives, and the result is recorded, including whether Cloudflare refuses a rollback across it.

Notes: R11's fallback is to hold back the release of the Update control until every step returns cleanly. The releases come from the test channel of story 9.2; any used as the version before are built from a commit that contains story 9.3 to story 9.13. A first part was run on 2026-11-19 without the update code: on Cloudflare a deployment or rollback switches the entry code in about half a second and leaves data untouched, Durable Objects in use keep running the previous version for about five minutes when busy, an object asked to stop itself restarted on the new version at once (shown for one object, not yet under load), and a deployment in `immediate` mode replaced a busy object in about 2 seconds. A second part, run on 2026-11-19, showed that a rollback accepts `immediate` mode (a busy object switched about 12 seconds after the command returned) and restores the secrets of the version it returns to. The design that answers this is K20 with its refinements K21 (AD-20).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R5, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.15: Experiment R11, Cloudflare: break an update at every step"

## Notes

- Waits on epic-signed-public-releases because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-the-update-record-and-one because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-data-conversions-the-health because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-experiment-r14-a-new-runtime because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-installed-version-and-update because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
