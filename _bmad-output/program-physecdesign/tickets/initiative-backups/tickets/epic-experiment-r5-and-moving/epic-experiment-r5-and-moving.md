---
tracker_id: "SCRUM-143"
type: epic
title: "Story 8.13: Experiment R5 and moving a project between hosts"
parent: "initiative-backups"
covers: ["R1", "R9"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.13: Experiment R5 and moving a project between hosts

## Description

As the product owner, I want a full-size portable backup built, checked and restored on each host and moved between them, so that the one-file format is known to work at the limit.

## Outcome

The one-file format is known to work at the limit.

## Source criteria

As Kevin, the product owner, I want a full-size portable backup built, checked and restored on each host and moved between them, so that the one-file format is known to work at the limit.

Covers: FR-34, NFR-7, AD-14, experiment R5.

**Core behaviour**
- A portable backup of the 8 GiB project of story 8.6 is built, validated and restored on Cloudflare and on a self-hosted server, three times each.
- A portable backup made on a self-hosted installation imports on a Cloudflare test installation of the same version and passes the checks of story 8.11.
- A portable backup made on Cloudflare imports on a self-hosted installation of the same version and passes the same checks.

**Limits and values**
- Creation completes within 10 minutes.
- Validation and restoration after upload complete within 15 minutes.

**Evidence to record**
- Every run's creation, validation and restoration times are recorded, with transfer times recorded separately.

Notes: R5's fallback, if one ZIP cannot be built in alarm-driven steps, is numbered parts with a manifest (architecture section 12); the decision is recorded with the result.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R9
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.13: Experiment R5 and moving a project between hosts"
