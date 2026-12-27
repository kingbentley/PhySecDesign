---
tracker_id: "SCRUM-23"
type: epic
title: "Story 8.1: Daily backup of each project and of the installation's data"
parent: "initiative-backups"
covers: ["R1", "R6", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.1: Daily backup of each project and of the installation's data

## Description

As an administrator, I want every project and the installation's own data backed up each day through the server, so that a lost store costs at most a day of work.

## Outcome

A lost store costs at most a day of work.

## Source criteria

As an administrator, I want every project and the installation's own data backed up each day through the server, so that a lost store costs at most a day of work.

Covers: FR-34, FR-71, NFR-5, AD-13.

**Core behaviour**
- A complete backup of each project is made at least once every 24 hours into the backup area.
- Each backup has a manifest listing every record file and every file hash.
- The installation's own data is backed up on the same schedule: accounts with password hashes and two-step secrets, roles, memberships, settings with their protected secrets, and the activity log.
- A backup is made through the server from one consistent point of the project's records.
- A server function takes a backup marked "before an update or data conversion".
- Each backup and its outcome appears in the activity log with time and actor (the administrator, or "scheduled").

**Refusals and edge cases**
- A save acknowledged while a backup runs is not lost, and is either wholly in that backup or wholly in the next.
- A backup job interrupted by a server restart continues from its last completed step and finishes without starting again.

**Evidence to record**
- A test backs up a project holding a plan imported from a password-protected PDF, searches the backup for the password and finds none.
- A test backs up the installation's data, searches it for the known test session token, link token, recovery code and password, and finds none in readable form.
- An automated test over the record shapes of the project room and the installation object fails if any has a field for a site system's password or access code. (CF-01 · reading)

Notes: Left to later stories: where backups are written and how many are kept (story 8.2); the Backups screen and Back up now (story 8.3); the "before an update" backup taken in a real update (story 9.7 and story 9.13).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R6, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.1: Daily backup of each project and of the installation's data"
