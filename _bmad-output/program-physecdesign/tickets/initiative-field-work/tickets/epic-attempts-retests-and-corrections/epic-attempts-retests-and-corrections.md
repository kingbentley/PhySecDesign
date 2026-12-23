---
tracker_id: "SCRUM-115"
type: epic
title: "Story 5.10: Attempts, retests and corrections"
parent: "initiative-field-work"
covers: ["R11", "R12", "R19", "R23"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.10: Attempts, retests and corrections

## Description

As a technician, I want each retest kept as a new attempt and each mistake corrected without erasing it, so that the history of what was tested is complete.

## Outcome

The history of what was tested is complete.

## Source criteria

As a technician, I want each retest kept as a new attempt and each mistake corrected without erasing it, so that the history of what was tested is complete.

Covers: FR-31, FR-30, FR-44 (original attempts preserved), FR-55 (Delete draft eligibility; cancelling a proposal that has attempts), AD-4. Screens: S-F4.

**Core behaviour**
- Each recorded outcome is a new attempt with actor, time, the active scope, the wording and expected result it was recorded against, the actual result and its evidence.
- Earlier attempts are listed beneath the check.
- A passing retest leaves the earlier failure and its evidence in the list.
- After a check's definition changes, earlier attempts still show the wording and expected result they were recorded against.
- An attempt entered by mistake is corrected by a correction note with a required reason. The original entry stays visible, marked corrected, and is no longer counted. (CD-11 · reading)
- A correction made by mistake is reversed with a required reason. The attempt is counted again and both entries stay on record. (CD-12 · reading)
- A proposed device that was never issued and has a test attempt can be cancelled with a reason under story 4.14, and its attempts stay findable under Historical.

**Refusals and edge cases**
- Two people adding attempts to one device both succeed.
- A retried addition does not create a duplicate attempt.

**Access and restore**
- A revision restore leaves attempts and outcomes unchanged.
- Designating a different current issued design leaves attempts unchanged.
- A device with a test attempt is not offered Delete draft.
- A Delete draft sent from a stale view after an attempt was recorded is refused with the reason.

Notes: Left to later stories: flags raised when a condition or definition changes after a Pass (story 5.13 and story 5.14); the contradiction notice for an attempt on a Proposed device (story 5.15).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R11, R12, R19, R23
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.10: Attempts, retests and corrections"
