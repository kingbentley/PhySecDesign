---
tracker_id: "SCRUM-190"
type: epic
title: "Story 5.27: Closeout package"
parent: "initiative-field-work"
covers: ["R14", "R15", "R26", "R28", "R33"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.27: Closeout package

## Description

As a designer, I want a Closeout package generated from the closeout record, so that the client receives what was installed, tested and left open exactly as it was closed.

## Outcome

The client receives what was installed, tested and left open exactly as it was closed.

## Source criteria

As a designer, I want a Closeout package generated from the closeout record, so that the client receives what was installed, tested and left open exactly as it was closed.

Covers: FR-33 (Closeout preset), FR-34 (generated from a fixed closeout), FR-64 (runs in the package), FR-69 (unverified name in the package), NFR-6. Screens: S-37.

**Core behaviour**
- The Closeout package is generated from the closeout record, with the final-acceptance entries recorded up to the package's cutoff, and never from live records.
- It is laid out, split, verified, retained and downloaded under the rules of the Design package in story 4.16, story 4.17 and story 4.18.
- The package shows recorded installation plans and status, changes from the issued design, recorded settings and identifiers, phase summaries, every attempt of the scope with earlier failures and corrections, notes and photos, outstanding issues, and approvals or bypasses as they stood at its cutoff.
- A proposal cancelled during the scope is shown as a change to the scope, with its reason.
- For each reliability run the package shows its dates, planned and actual duration, downtime log with the devices affected, availability, target and outcome.
- A decision made through a reviewer link is printed with its name marked not verified.
- A package generated after a later decision is a new edition with its own cutoff, and the earlier edition is unchanged.
- Before closing, a preview is generated from a fixed preview record written from one consistent point in the same form as the closeout record. (CD-35 · reading)
- A preview is labelled "Draft, In progress" on every page and closes nothing.

**Refusals and edge cases**
- Leaving out required photo evidence labels the package "Evidence-limited summary" on every page and names what was omitted.
- A package limited to some floors is labelled Partial and still carries the property-wide closeout state and the full list of outstanding issues.

**Limits and values**
- Photos are two to a page, each captioned with its device or note reference.

Notes: Left to later stories: removed and replaced equipment and connection context (story 6.12); warranty records (story 6.17) and service visits (story 6.18), read as they stand at the package's cutoff; closet, port and inter-floor schedules (story 7.11).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R14, R15, R26, R28, R33
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.27: Closeout package"
