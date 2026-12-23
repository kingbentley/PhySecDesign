---
tracker_id: "SCRUM-187"
type: epic
title: "Story 4.18: Design package: editions kept exactly"
parent: "initiative-design-and-issue"
covers: ["R12", "R16"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.18: Design package: editions kept exactly

## Description

As a designer, I want every generated edition kept exactly as it was, so that what I handed over can always be downloaded again unchanged.

## Outcome

What I handed over can always be downloaded again unchanged.

## Source criteria

As a designer, I want every generated edition kept exactly as it was, so that what I handed over can always be downloaded again unchanged.

Covers: FR-34 (fixed packages, editions), FR-61 (packages of a superseded issue; export does not designate). Screens: S-20, S-37.

**Core behaviour**
- Edition numbers are given by the server.
- Each kept edition lists its source revision, its date and its decision cutoff.
- Downloading an edition again returns the same bytes.
- Regenerating, or generating after a later decision, creates a new dated edition with its own cutoff and leaves the earlier one unchanged.
- Generating a package of a revision that is not the current reference leaves the designation unchanged.
- After a revision is superseded, its editions are still listed and download with the same bytes as before.

**Refusals and edge cases**
- Two people generating for one revision at once get two editions with different numbers.

**Access and restore**
- A revision restore leaves every edition unchanged.

Notes: Left to later stories: appending an edition to an archived project (story 6.16); editions in backups (story 8.1 and story 8.10).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R12, R16
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.18: Design package: editions kept exactly"
