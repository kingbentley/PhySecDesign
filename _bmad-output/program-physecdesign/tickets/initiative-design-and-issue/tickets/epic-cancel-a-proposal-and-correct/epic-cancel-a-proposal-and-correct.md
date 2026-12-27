---
tracker_id: "SCRUM-164"
type: epic
title: "Story 4.14: Cancel a proposal and correct a record"
parent: "initiative-design-and-issue"
covers: ["R14"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.14: Cancel a proposal and correct a record

## Description

As a designer, I want to cancel a proposal that will not be installed, or correct a record entered in error, so that the design is right without deleting history or inventing a removal.

## Outcome

The design is right without deleting history or inventing a removal.

## Source criteria

As a designer, I want to cancel a proposal that will not be installed, or correct a record entered in error, so that the design is right without deleting history or inventing a removal.

Covers: FR-55 (cancellation, correction), UX decision D8. Screens: S-04 device menu.

**Core behaviour**
- Of Delete draft, Cancel proposal and Correct record, the device menu offers the one that applies to the device.
- A "Why can't I delete this?" link lists what makes the device ineligible for the others.
- A proposed device in an issued design is cancelled with a short reason. The issued snapshot still shows it, and the compare view shows it as cancelled.
- A proposed device that was never issued and carries a survey note or photo is cancelled with a reason. Its identifier, history, notes and photos stay findable.
- A cancelled device leaves the proposed plan, the proposed schedule, the estimate total and the capacity totals.
- The cancelled device's estimate line is kept with its entered quantity and cost in a "Cancelled" group outside the total. An Editor can tick it as a committed cost, and it then counts in the total under that label. (CC-28 · reading)
- An Existing device entered in error or twice is corrected with a reason and, for a duplicate, a reference to the record that is kept. The correction is recorded as a correction, not as a removal.
- A cancellation or correction records the account, the time and the reason.
- Cancelled and corrected records are listed under Historical in Equipment with their reason, and are found by search.
- A cancellation or correction made by mistake is reversed with a reason. The device returns to where it was, and both entries stay in its history.

**Refusals and edge cases**
- A proposed device that is eligible for Delete draft is offered Delete draft, not Cancel proposal.
- A cancellation, correction or reversal with no reason is refused. (CC-29 · reading)
- A cancellation or correction based on a stale view of the device is returned as a conflict.

**Access and restore**
- A revision restore leaves cancellations and corrections unchanged, and its dialog lists a cancelled device that the revision still holds as proposed.

Notes: Left to later stories, each adding its own action to the device menu: reversing a mistaken Installed mark (story 5.5) and recording a removal (story 6.11). Also left: cancelling a proposal that carries test attempts (story 5.10); the cancelled item in the closeout (story 5.24).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R14
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.14: Cancel a proposal and correct a record"
