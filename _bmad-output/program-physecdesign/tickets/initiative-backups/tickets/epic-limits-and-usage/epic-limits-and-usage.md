---
tracker_id: "SCRUM-152"
type: epic
title: "Story 8.14: Limits and usage"
parent: "initiative-backups"
covers: ["R1", "R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.14: Limits and usage

## Description

As a designer (an Editor), I want to see how much of the storage budget a project uses and be warned before I exceed it, so that a large job fails safely and never damages saved work.

## Outcome

A large job fails safely and never damages saved work.

## Source criteria

As a designer (an Editor), I want to see how much of the storage budget a project uses and be warned before I exceed it, so that a large job fails safely and never damages saved work.

Covers: acceptance table for files and project content; FR-34 (backup storage separate from the budget); FR-70 (limits shown). Screens: S-20, S-31, S-33.

**Core behaviour**
- Members see the project's current usage against the 8 GiB budget on Records.
- The count includes originals, previews, distinct older files, records and history, and retained package editions.
- The count excludes backups, portable backup files held for download, unfinished uploads that are later discarded, and the stored parts of a package edition that failed or was abandoned.
- The Projects table in Administration (S-31) shows each project's stored size.
- Settings gains a Limits group showing each storage limit and current usage as read-only values, with no control to raise them.
- Before an upload or an inventory import starts, the server compares its declared size with the remaining budget; if it would exceed the budget, the user sees a warning naming the limit and the amount over, and nothing is sent.
- When a portable-backup import is admitted, its declared container size is checked against the 10 GiB container limit, not against the 8 GiB project budget. Over that limit the user sees a warning naming the limit and the amount over, and nothing is sent.
- The uncompressed project payload of a portable backup is checked against the 8 GiB project budget during validation (story 8.11).
- A valid 8 GiB project in a container between 8 GiB and 10 GiB is not refused at admission.
- A package generation, which has no size until it has run, fails with the limit named when it reaches the remaining budget, and its stored parts are discarded. (CF-21 · reading)
- A warning is shown on Records, and to administrators on S-31, when a project's usage reaches 90% of the budget. (CF-22 · value)

**Refusals and edge cases**
- Of two uploads started together that would jointly exceed the budget, the later one is refused before sending and the earlier one completes.
- After an operation is refused for a limit, the project's records, files and history are the same as before it.
- An export that cannot complete within a limit is shown as Failed and is never delivered truncated.
- A project at its budget can still be opened, searched, exported, backed up and downloaded as a portable backup.

**Limits and values**
- The project budget is 8 GiB of retained content, with 1 GiB = 1024 MiB.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.14: Limits and usage"
