---
tracker_id: "SCRUM-95"
type: epic
title: "Story 10.8: Repeat the acceptance run on a self-hosted installation"
parent: "initiative-acceptance"
covers: ["R2", "R3", "R6", "R7", "R8", "R9", "R10", "R11"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 10.8: Repeat the acceptance run on a self-hosted installation

## Description

As the product owner, I want the same acceptance run passed on a self-hosted installation, so that self-hosting can be described as supported.

## Outcome

Self-hosting can be described as supported.

## Source criteria

As Kevin, the product owner, I want the same acceptance run passed on a self-hosted installation, so that self-hosting can be described as supported.

Covers: NFR-7, SM-1 to SM-5 (self-hosted run), FR-66 and FR-72 (self-hosted parts of their Checks).

**Core behaviour**
- The runs of story 10.2, story 10.3, story 10.4, story 10.5 and story 10.6 are repeated in full on a self-hosted installation of the same version.
- FR-66: following only the published instructions, a fresh supported server reaches a working sign-in page over HTTPS.
- FR-66: a plain HTTP request is redirected or refused, and the set-up step behaves as in story 10.7.
- FR-72: pressing Update produces a backup, the new version and intact data, with open pages recovering their unsaved edits.
- FR-72: an installation two releases behind updates directly to the latest.

**Refusals and edge cases**
- FR-72: a release with a bad signature is refused.
- FR-72: an update made to fail part-way leaves the earlier version running with its data and reports the failure, and the failed attempt is in the activity log after the return.
- FR-72: a return made to fail is reported as failed, never as success.

**Evidence to record**
- The server's hardware and disk are recorded with the results.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-acceptance/initiative-acceptance.md, section Requirements, R2, R3, R6, R7, R8, R9, R10, R11
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 10.8: Repeat the acceptance run on a self-hosted installation"
