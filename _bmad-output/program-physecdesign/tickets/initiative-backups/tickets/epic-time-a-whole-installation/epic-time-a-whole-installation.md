---
tracker_id: "SCRUM-109"
type: epic
title: "Story 8.9: Time a whole-installation recovery on both hosts"
parent: "initiative-backups"
covers: ["R1", "R9"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.9: Time a whole-installation recovery on both hosts

## Description

As the product owner, I want a full-size recovery of an installation timed on each host, so that the recovery target is measured before acceptance.

## Outcome

The recovery target is measured before acceptance.

## Source criteria

As Kevin, the product owner, I want a full-size recovery of an installation timed on each host, so that the recovery target is measured before acceptance.

Covers: FR-34 (recovery target), NFR-7, AD-13.

**Core behaviour**
- The procedure of story 8.7 is run into an isolated destination on Cloudflare and on a self-hosted server, with the installation's data and the 8 GiB project of story 8.6.

**Limits and values**
- The target is 60 minutes from starting the procedure to a sign-in that works and a project that opens and acknowledges a save.

**Evidence to record**
- Each elapsed time is recorded against the target, with the preparation assumed.
- Each step of the procedure that needed something not written is recorded, the procedure is corrected, and the corrected step is run again.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R9
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.9: Time a whole-installation recovery on both hosts"
