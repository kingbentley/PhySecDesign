---
tracker_id: "SCRUM-86"
type: epic
title: "Story 6.7: Bulk cleanup of mistaken records"
parent: "initiative-existing-sites"
covers: ["R20"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.7: Bulk cleanup of mistaken records

## Description

As a designer, I want to remove a batch of mistaken records in one step after seeing what would go, so that a bad import can be undone without touching real equipment.

## Outcome

A bad import can be undone without touching real equipment.

## Source criteria

As a designer, I want to remove a batch of mistaken records in one step after seeing what would go, so that a bad import can be undone without touching real equipment.

Covers: FR-59. Screens: S-10.

**Core behaviour**
- The Equipment page gains multi-select. A selection of records, or one import batch, can be previewed: how many are selected, how many can be removed, and each blocked record with its reason.
- Only accidental drafts that qualify for Delete draft and unused records created by an import can be removed.
- Confirming removes only the eligible records that were previewed.
- Removing a record removes no other device, cable, note, photo or issue.
- The outcome is listed per record.
- The cleanup, with its per-record outcomes, actor and time, is recorded in the project's change log, where any member of the project can open it. (CE-07 · reading)
- The cleanup can be undone by the person who ran it, in the same session. (CE-08 · reading)
- A record removed by a cleanup is not listed under Historical.

**Refusals and edge cases**
- A device that existed before the batch and was only matched by it is blocked. Membership of a batch never makes a record removable by itself.
- Site-confirmed, issued, approved, installed, tested or otherwise evidenced records are blocked.
- Equipment that other records depend on is blocked.
- Eligibility is checked again on confirmation. A record that gained a test or an edit since the preview is reported and not removed.
- Undo is refused for a record whose floor has since been deleted or which someone else has since changed, and those records are listed.
- A retried cleanup is applied once.

**Access and restore**
- A revision restore returns a draft removed by a cleanup, as it does after any Delete draft, and does not return an import-created record. (CE-09 · reading)

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R20
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.7: Bulk cleanup of mistaken records"
