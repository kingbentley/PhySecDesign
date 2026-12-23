---
tracker_id: "SCRUM-162"
type: epic
title: "Story 5.18: Issues in remaining work, counts and the Design package"
parent: "initiative-field-work"
covers: ["R14", "R21", "R27"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.18: Issues in remaining work, counts and the Design package

## Description

As a designer, I want open issues to show wherever outstanding work is counted, so that a deferred fault stays in view until it is resolved.

## Outcome

A deferred fault stays in view until it is resolved.

## Source criteria

As a designer, I want open issues to show wherever outstanding work is counted, so that a deferred fault stays in view until it is resolved.

Covers: FR-46 (deferred faults stay visible), FR-33 (Design preset: open issues), FR-68 (project list attention count). Screens: S-28, S-02, S-F2.

**Core behaviour**
- Open issues, deferred ones included, appear in the remaining-work list and in the Overview's count.
- The project list shows, for each project, an attention count: the number of open issues, deferred ones included, plus the checks flagged Needs review, Retest required or Needs definition in the active scope. (CD-21 · value)
- The field shell's bottom navigation gains Issues.
- Saving a named revision records the open issues as they stand at that moment.
- The Design package of story 4.15 lists the issues that were open when its revision was saved, each with its identifier, linked devices and whether it was deferred.

**Refusals and edge cases**
- A resolved or corrected issue is in neither the remaining-work list nor the attention count.

Notes: Left to later stories: cable ends flagged Needs connection review and ports flagged the same way join the attention count (story 6.12 and story 7.8).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R14, R21, R27
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.18: Issues in remaining work, counts and the Design package"
