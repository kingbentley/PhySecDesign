---
tracker_id: "SCRUM-118"
type: epic
title: "Story 8.10: Create and download a portable backup"
parent: "initiative-backups"
covers: ["R1", "R4", "R6", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.10: Create and download a portable backup

## Description

As a designer (an Editor), I want to download a complete backup of a project, so that it can be kept outside the system or moved to another installation.

## Outcome

It can be kept outside the system or moved to another installation.

## Source criteria

As a designer (an Editor), I want to download a complete backup of a project, so that it can be kept outside the system or moved to another installation.

Covers: FR-34, FR-68, FR-71, NFR-5, AD-14.

**Core behaviour**
- An Editor or an administrator starts a portable backup of a project as a job and downloads the result.
- Creating the file and transferring it are shown as separate steps, each with progress and any failure.
- The file holds the project's records, named revisions and snapshots, files, packages with their manifests, issues, removed devices, a manifest with hashes, and the data-format version.
- The file holds no accounts, password hashes, sessions, invitation or reset links, reviewer-link tokens or memberships.
- The names of the people who acted are present in the file as text.
- Creating and downloading each appear in the activity log.

**Refusals and edge cases**
- A failed creation is shown as Failed and can be retried.
- A job interrupted by a server restart continues from its last completed step.
- A request to start a second portable-backup job for a project while one runs shows the running job and starts no other. 
- A portable backup that would be larger than 10 GiB, or of a project over the 8 GiB payload boundary, is not produced: the job stops with the reason and the project is unchanged.

**Limits and values**
- The finished file is kept for download for 24 hours and then removed. (CF-16 · value)

**Access and restore**
- A Viewer's request to create or download a portable backup is refused by the server.
- A revision restore leaves a finished portable backup file unchanged.

**Evidence to record**
- A test makes a portable backup of a project holding a plan imported from a password-protected PDF, searches the file for the password and finds none.

Notes: Left to later stories: importing (story 8.11); replacing a live project (story 8.12); the timed full-size runs (story 8.13).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R4, R6, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.10: Create and download a portable backup"
