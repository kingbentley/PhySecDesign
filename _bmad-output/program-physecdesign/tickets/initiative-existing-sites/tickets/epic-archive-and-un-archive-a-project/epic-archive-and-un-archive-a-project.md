---
tracker_id: "SCRUM-168"
type: epic
title: "Story 6.16: Archive and un-archive a project"
parent: "initiative-existing-sites"
covers: ["R6", "R11", "R24"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.16: Archive and un-archive a project

## Description

As an Editor or an administrator, I want to archive a project that is no longer being worked on and un-archive it when needed, so that finished records stay readable and cannot be changed by accident.

## Outcome

Finished records stay readable and cannot be changed by accident.

## Source criteria

As an Editor or an administrator, I want to archive a project that is no longer being worked on and un-archive it when needed, so that finished records stay readable and cannot be changed by accident.

Covers: FR-37, FR-68, FR-42. Screens: S-20, S-31.

**Core behaviour**
- An Editor of the project can archive and un-archive it from Records.
- An administrator can archive and un-archive it from Records or from Administration: Projects.
- The projects list and Administration: Projects show the archived state.
- An archived project can be searched, viewed and exported and cannot be edited. It shows the archive banner.
- Viewing and exporting leave its design, installation, evidence, decisions and earlier packages unchanged.
- Downloading an earlier package from an archived project returns the same bytes.
- Exporting may add a new retained package edition without un-archiving the project.
- Un-archiving is an explicit action, starts no scope and changes no record.
- Reopen on an archived project first asks to un-archive it.
- Archiving and un-archiving each add an entry to the Records timeline and to the activity log, with actor and time.

**Refusals and edge cases**
- Archiving is refused while a scope is In progress, with the reason shown.
- Archiving is refused while an inventory import or a package generation is running in the project, with the reason shown. (CE-24 · reading)
- A save into an archived project from a stale tab or a reconnecting phone is refused and kept for review, and is not retried. (CE-25 · value)
- When two people archive at the same moment, the project is archived once and the second person sees that it already is.
- A revision restore is refused while the project is archived.
- While the project is archived, a reviewer link, including one to a closeout record, opens read-only and accepts no comment or decision. (CE-26 · decision)

**Limits and values**
- The banner reads "Archived — view, search and export only".
- A refused save is labelled "not saved: project archived".

**Access and restore**
- No revision restore changes the archive state or its history.

Notes: Left for later: backup jobs (story 8.3) and restore jobs (story 8.4) that also block archiving.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R6, R11, R24
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.16: Archive and un-archive a project"
