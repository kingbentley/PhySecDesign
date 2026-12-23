---
tracker_id: "SCRUM-73"
type: epic
title: "Story 9.6: Installed version and update check"
parent: "initiative-updates"
covers: ["R4", "R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-signed-public-releases"]
refined: false
---

# Story 9.6: Installed version and update check

## Description

As an administrator, I want to see which version is installed and whether a newer one exists, so that I can decide when to update.

## Outcome

I can decide when to update.

## Source criteria

As an administrator, I want to see which version is installed and whether a newer one exists, so that I can decide when to update.

Covers: FR-72 (version, check), FR-71, AD-21. Screens: S-35, S-28.

**Core behaviour**
- Administrators see the installed version, when it was installed and when updates were last checked, on Software (S-35).
- The installation reads the public release list at least once every 24 hours while running, and when an administrator presses Check now.
- With a newer release published, administrators see its version and release notes on S-35.
- With a newer release published, administrators see an update-available dot on Administration in the account menu, on every page including the Projects list (S-28).
- An administrator can turn the check off and on.
- With the check turned off, nothing contacts the release list and the installed version is still shown.
- Turning the check on or off appears in the activity log.

**Refusals and edge cases**
- A release is offered only if its version is higher than the installed one. (CF-25 · reading)
- An installed version that is newer than, or absent from, the list shows "Up to date" with no offer to install an older release. (CF-25 · reading)
- A check that fails or reads a malformed list shows the time and reason of the failure, keeps the result of the last successful check, and raises no update-available dot of its own. (CF-26 · reading)

**Limits and values**
- With the check turned off, S-35 reads "Update checks are off".

**Access and restore**
- A standard user sees no version notice, no dot and no Update control, and a direct call to the software functions is refused.
- A project revision restore leaves the update-check setting unchanged.

**Evidence to record**
- A test captures the check request and finds only the public address and standard headers: no project data, no user data and nothing identifying the installation.

Notes: Left to later stories: the Update control (story 9.7 self-hosted, story 9.13 on Cloudflare); the manual steps shown beside "Update checks are off" (story 9.9 and story 9.14).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R4, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.6: Installed version and update check"

## Notes

- Waits on epic-signed-public-releases because: it needs signed releases.
