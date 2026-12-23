---
tracker_id: "SCRUM-159"
type: epic
title: "Story 6.15: Reopen for later work, carrying issues forward"
parent: "initiative-existing-sites"
covers: ["R7", "R12", "R13"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.15: Reopen for later work, carrying issues forward

## Description

As a designer, I want to reopen a finished project for new work at the same property, so that later work starts from what is installed and keeps the earlier records fixed.

## Outcome

Later work starts from what is installed and keeps the earlier records fixed.

## Source criteria

As a designer, I want to reopen a finished project for new work at the same property, so that later work starts from what is installed and keeps the earlier records fixed.

Covers: FR-38, FR-45 (one active scope), FR-46 (carryover). Screens: S-20, S-18.

**Core behaviour**
- Records offers Reopen for a project whose last scope is closed. Reopening creates a new named scope, In progress, and a working revision from the latest installation.
- Project and device identifiers are unchanged by reopening.
- The new scope has its own empty estimate and its own checks.
- Equipment already installed creates no purchase line in the new scope.
- Rates and chosen lines can be copied from the earlier estimate. No quantity is carried over automatically.
- The new scope starts at Not issued and with no approvals.
- Review assignments are offered for reuse and can be changed.
- An unresolved issue appears in the new scope with the same identifier, marked as carried from an earlier scope, and awaits a disposition: Include now, Defer or Resolve. It is not duplicated.
- A scope finished with a deferred fault can be closed only as Closed with outstanding items.
- A revision of an earlier scope can be opened and compared.
- Once the project is reopened, design edits, Installed and Configured marks, test results, removals and new revisions are accepted again.

**Refusals and edge cases**
- Reopening restores no removed device, resolves no issue, and carries no pass into the new scope.
- Reopening leaves earlier closeout records and packages unchanged, checked by hash.
- Reopening is refused while a scope is active.
- When two people reopen at the same moment, one scope is created and the second person is taken to it.
- A revision of an earlier scope cannot be restored into the new scope.
- A revision of an earlier scope cannot be designated as the new scope's current issued design. (CE-23 · reading)

**Access and restore**
- A revision restore changes no scope, no scope's state and no carried issue.

Notes: Left for later: reopening an archived project (story 6.16); Start service visit, which reopens into a service scope (story 6.19).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R7, R12, R13
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.15: Reopen for later work, carrying issues forward"
