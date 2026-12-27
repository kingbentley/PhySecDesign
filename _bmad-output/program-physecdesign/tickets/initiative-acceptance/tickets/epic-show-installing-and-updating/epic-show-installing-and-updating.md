---
tracker_id: "SCRUM-81"
type: epic
title: "Story 10.7: Show installing and updating on Cloudflare"
parent: "initiative-acceptance"
covers: ["R2", "R3"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 10.7: Show installing and updating on Cloudflare

## Description

As the product owner, I want the Cloudflare parts of the installation and update Checks shown on a fresh account, so that the proof of concept can be accepted on Cloudflare.

## Outcome

The proof of concept can be accepted on Cloudflare.

## Source criteria

As Kevin, the product owner, I want the Cloudflare parts of the installation and update Checks shown on a fresh account, so that the proof of concept can be accepted on Cloudflare.

Covers: FR-66 and FR-72 (Cloudflare parts of their Checks).

**Core behaviour**
- FR-66: following only the published instructions, a fresh Cloudflare account reaches a working sign-in page over HTTPS.
- FR-66: a plain HTTP request is redirected or refused.
- FR-66: a person without the set-up code cannot complete set-up.
- FR-66: set-up names the installation, creates one administrator and cannot be run again.
- FR-66: a second installation shares no users, projects or files with the first.
- FR-72: an administrator sees a newer published release and its notes, while a standard user sees no Update control.
- FR-72: Update with one-step deployment installs the release with data intact, and open pages keep their unsaved edits.
- FR-72: users are warned before saving stops, and no save is acknowledged between the backup and the new version starting.
- FR-72: an installation two releases behind updates directly to the latest.
- FR-72: with the check turned off nothing contacts the release list, and the installed version is still shown.
- FR-72: without one-step deployment the manual steps are displayed and work.

**Refusals and edge cases**
- FR-72: a release with a bad signature is refused.
- FR-72: an update made to fail part-way returns to the earlier version with its data, and the failed attempt is in the activity log afterwards.
- FR-72: a return made to fail is reported as failed, never as success.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-acceptance/initiative-acceptance.md, section Requirements, R2, R3
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 10.7: Show installing and updating on Cloudflare"
