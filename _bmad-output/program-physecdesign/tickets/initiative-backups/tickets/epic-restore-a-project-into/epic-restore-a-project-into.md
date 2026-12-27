---
tracker_id: "SCRUM-59"
type: epic
title: "Story 8.4: Restore a project into a separate copy and check it"
parent: "initiative-backups"
covers: ["R1", "R5", "R7"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.4: Restore a project into a separate copy and check it

## Description

As an administrator, I want to restore a project from a backup into a separate copy and see it checked, so that a bad restore never touches the working project.

## Outcome

A bad restore never touches the working project.

## Source criteria

As an administrator, I want to restore a project from a backup into a separate copy and see it checked, so that a bad restore never touches the working project.

Covers: FR-34, FR-70 (Backups), NFR-1, AD-13. Screens: S-34.

**Core behaviour**
- An administrator chooses one of a project's kept backups and sees its date and the loss window (the time between that backup and now) before starting.
- The restore builds a separate copy that members cannot see or open.
- While the copy is built, members can open the working project and their saves are acknowledged.
- A backup written at an older data-format version is converted in the copy before it is checked.
- The copy is checked, and each check is listed with its result: record counts against the manifest; device, view and stream identifiers and their relationships; file hashes of originals and previews; named revisions and their snapshots; removed devices; outstanding issues; package volumes and their manifests; and the issued-design designation history.
- A copy that has not been made current is listed on S-34 with its size and can be discarded by an administrator.
- Starting a restore, each failed check and a discarded copy appear in the activity log.

**Refusals and edge cases**
- A backup written at a newer data-format version than the server is refused with an explanation naming both versions.
- If any check fails or the restore is interrupted, the copy is shown as failed and the working project is unchanged.
- Starting another restore for a project that already has a copy asks to replace that copy. (CF-06 · value)
- Archiving or un-archiving a project is refused, with the reason, while a restore job for that project is running. (CF-05 · reading)

**Limits and values**
- A project has at most one copy that has not been made current, and it stays until an administrator discards or replaces it. (CF-06 · value)

**Access and restore**
- A standard user cannot start a restore, see a copy or discard one.
- A revision restore in the working project leaves a copy unchanged.

Notes: Left to later stories: making the copy current (story 8.5); the timed full-size restore (story 8.6); a portable backup as the source (story 8.12).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R5, R7
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.4: Restore a project into a separate copy and check it"
