---
tracker_id: "SCRUM-101"
type: epic
title: "Story 8.8: Recovery without the key, and backups that do not match"
parent: "initiative-backups"
covers: ["R1", "R6", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.8: Recovery without the key, and backups that do not match

## Description

As an organisation's administrator, I want recovery to finish and tell me what it could not bring back, so that a lost key or a missing backup does not stop us working.

## Outcome

A lost key or a missing backup does not stop us working.

## Source criteria

As an organisation's administrator, I want recovery to finish and tell me what it could not bring back, so that a lost key or a missing backup does not stop us working.

Covers: FR-34, FR-71, NFR-5, AD-13.

**Core behaviour**
- Without the deployment key the procedure completes only when run with a stated option that accepts the loss of stored secrets. (CF-13 · decision)
- Run that way, two-step verification is reset for every account. (CF-13 · decision)
- Run that way, stored settings secrets (the email and map keys) are cleared and shown in Settings as needing re-entry. (CF-13 · decision)
- A recovery without the key is recorded in the activity log.
- Where the installation's data and the project backups do not match, the procedure reports each mismatch and the notice of story 8.7 lists it.

**Refusals and edge cases**
- A restored project that fails a check is listed as not recovered and cannot be opened.
- With one project not recovered, the other projects can be opened and saved to.
- A project in the catalogue with no usable backup is listed as not recovered and cannot be opened. (CF-14 · reading)
- A project backup with no catalogue entry is recovered with no members and listed for an administrator to assign. (CF-14 · reading)
- Each project not recovered appears in the activity log.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R6, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.8: Recovery without the key, and backups that do not match"
