---
tracker_id: "SCRUM-44"
type: epic
title: "Story 8.3: Backups screen and backup status"
parent: "initiative-backups"
covers: ["R1", "R5", "R6"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.3: Backups screen and backup status

## Description

As an administrator, I want to see the latest backup of everything and start one myself, so that I know backups are succeeding before I rely on them.

## Outcome

I know backups are succeeding before I rely on them.

## Source criteria

As an administrator, I want to see the latest backup of everything and start one myself, so that I know backups are succeeding before I rely on them.

Covers: FR-34, FR-70 (Backups), FR-71, AD-13. Screens: S-34, S-31, S-02, S-20.

**Core behaviour**
- Administration gains Backups (S-34), which lists each project and the installation's own data with the latest backup, its age and its outcome.
- An administrator starts a backup of one project or of the installation's data with Back up now.
- The Projects table (S-31) shows each project's latest backup.
- The Overview (S-02) and Records (S-20) show the project's latest backup age to its members.
- A latest successful backup more than 24 hours old is shown as a failure with its age, on S-34 and on the project's Overview.
- A failed backup is shown as a failure with its reason, on S-34 and on the project's Overview.
- Self-hosted, when the backup location is on the same disk as the live data the server still starts, and S-34 shows a warning that a disk failure would lose both.

**Refusals and edge cases**
- Back up now pressed while a backup of the same project is running shows the running job and starts no second one.
- A daily backup that falls due while a manual one runs waits for it, and is skipped if that one succeeded.
- Archiving or un-archiving a project is refused, with the reason, while a backup job for that project is running. (CF-05 · reading)
- A backup that falls due while a project is being archived waits for the archive to finish. (CF-05 · reading)

**Limits and values**
- The outcome reads Succeeded with its age, Failed, or Never.

**Access and restore**
- A standard user cannot open Backups or call its functions.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R5, R6
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.3: Backups screen and backup status"
