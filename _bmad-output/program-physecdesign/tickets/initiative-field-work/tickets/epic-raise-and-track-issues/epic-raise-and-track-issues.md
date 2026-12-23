---
tracker_id: "SCRUM-161"
type: epic
title: "Story 5.17: Raise and track issues"
parent: "initiative-field-work"
covers: ["R21", "R23"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.17: Raise and track issues

## Description

As a technician, I want to raise an issue against a device or a failed check and track what is done about it, so that a known fault is never lost or quietly closed.

## Outcome

A known fault is never lost or quietly closed.

## Source criteria

As a technician, I want to raise an issue against a device or a failed check and track what is done about it, so that a known fault is never lost or quietly closed.

Covers: FR-46 (records and dispositions), FR-55 (Delete draft eligibility). Screens: S-18.

**Core behaviour**
- An issue can be raised from a device sheet, a check or a failed attempt, in the field shell and on desktop. It gets a stable identifier, records the active scope and links to its devices, checks and attempts.
- The Issues area lists issues in place of its "not available yet" text, showing identifier, title, linked devices, status, disposition and age.
- An issue's status is Open or Resolved. Its disposition in the active scope is kept separately: none, Include now or Deferred. A deferred issue is Open.
- Include now lets an Editor select the work, the checks and the estimate lines (story 4.5) added to the active scope for the issue.
- Defer requires a short reason. Owner and due date are optional.
- Resolve is available only when a corrective-work entry on the issue (what was done, by whom and when) and a current passing attempt or other current evidence are recorded. (CD-19 · reading)
- Resolving keeps the original failure and links the new attempt.
- A resolved or deferred issue can be reopened with a reason, and its history is kept. (CD-20 · decision)
- A mistaken or duplicate issue is corrected with a reason, actor and time. A duplicate links to the issue kept, and a corrected issue stays listed with its reason.
- A correction made by mistake is reversed with a reason, and both entries stay on record. (CD-12 · reading)
- The issue page shows a timeline of the original failure, attempts, corrections and resolution.

**Refusals and edge cases**
- When two people set a disposition on one issue at the same time, the first is accepted and the second sees a conflict.
- Correcting an issue, making its failed check optional, or changing that check's expectation does not resolve another issue and does not change any attempt's outcome.

**Access and restore**
- A revision restore leaves issues and their dispositions unchanged.
- A device with a linked issue is not offered Delete draft.
- A Delete draft sent from a stale view after an issue was linked is refused with the reason.

Notes: Left to later stories: issues in counts, lists and the Design package (story 5.18); raising an issue when no scope is active (story 5.25); carrying unresolved issues into a later scope (story 6.15); service visits on an issue (story 6.18).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R21, R23
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.17: Raise and track issues"
