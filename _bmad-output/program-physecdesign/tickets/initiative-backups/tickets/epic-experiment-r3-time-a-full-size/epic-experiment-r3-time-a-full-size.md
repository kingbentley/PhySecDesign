---
tracker_id: "SCRUM-77"
type: epic
title: "Story 8.6: Experiment R3: time a full-size project restore on both hosts"
parent: "initiative-backups"
covers: ["R1"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.6: Experiment R3: time a full-size project restore on both hosts

## Description

As the product owner, I want a full-size restore timed on each host before recovery is relied on, so that the 60-minute target is known to be reachable or the fallback is chosen early.

## Outcome

The 60-minute target is known to be reachable or the fallback is chosen early.

## Source criteria

As Kevin, the product owner, I want a full-size restore timed on each host before recovery is relied on, so that the 60-minute target is known to be reachable or the fallback is chosen early.

Covers: FR-34 (recovery target), experiment R3.

**Core behaviour**
- The fixture script of story 2.11 is extended with an option that adds files to the acceptance-size project until it reaches a stated stored size.
- The restore and switch of story 8.4 and story 8.5 are run on an 8 GiB project made that way, on a deployed Cloudflare test installation and on a self-hosted server.

**Limits and values**
- The target is 60 minutes from starting the restore to a project that opens and acknowledges a save.

**Evidence to record**
- The record states the file kinds and counts of the 8 GiB project.
- Every file added for size has distinct content, and the project's stored size, summed from its backup manifest, is between 7.5 and 8 GiB. (CF-09 · value)
- Each elapsed time is recorded against the target, with the preparation assumed.

Notes: R3's fallback, if the target is missed on either host, is to restore by reference first and copy files in the background (architecture section 12); the decision is recorded with the result.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.6: Experiment R3: time a full-size project restore on both hosts"
