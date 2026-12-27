---
tracker_id: "SCRUM-135"
type: epic
title: "Story 8.12: Replace a live project from a portable backup"
parent: "initiative-backups"
covers: ["R1", "R4", "R5", "R6"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.12: Replace a live project from a portable backup

## Description

As an administrator, I want to replace a live project from a portable backup through the same checked copy and deliberate switch, so that a replacement is as safe as a restore.

## Outcome

A replacement is as safe as a restore.

## Source criteria

As an administrator, I want to replace a live project from a portable backup through the same checked copy and deliberate switch, so that a replacement is as safe as a restore.

Covers: FR-34, FR-68, FR-70 (Backups), FR-71, AD-14. Screens: S-34.

**Core behaviour**
- An administrator uploads a portable backup as the source for the restore flow of story 8.4 and story 8.5: a separate copy, the same listed checks, the "before restore" backup and a deliberate "Make this copy current".
- The upload is validated as in story 8.11 before the copy is built.
- After the switch the project keeps its own identity and its members. (CF-19 · reading)
- Each replacement appears in the activity log.

**Refusals and edge cases**
- A replacement is refused before the copy is built when the backup's project identity is not the live project's own, with the advice to import it as a new project. (CF-20 · reading)

**Access and restore**
- Replacing a live project is offered only to an administrator; an Editor's request is refused by the server.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R4, R5, R6
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.12: Replace a live project from a portable backup"
