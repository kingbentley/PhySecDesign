---
tracker_id: "SCRUM-148"
type: epic
title: "Story 4.12: Issue a design as the current reference"
parent: "initiative-design-and-issue"
covers: ["R9", "R10", "R14", "R16"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.12: Issue a design as the current reference

## Description

As a designer, I want to issue a named revision and mark it as the current reference, so that installers know exactly which design they are building.

## Outcome

Installers know exactly which design they are building.

## Source criteria

As a designer, I want to issue a named revision and mark it as the current reference, so that installers know exactly which design they are building.

Covers: FR-25 (issuing without approval), FR-26, FR-55 (an issued device is not a deletable draft), FR-61. Screens: S-22, S-01.

**Core behaviour**
- An Editor issues a saved revision of the active scope in three steps: choose the revision, then record an approval, request a review or bypass, then confirm that it becomes the current reference.
- The three choices in the second step are offered with equal weight, and each records what story 4.8 or story 4.9 records.
- A revision can be issued with its review bypassed, or while a requested review is still awaiting a decision. (CC-24 · reading)
- After issuing, the frame's issued-design chip shows the revision's identifier, its name, the issue date and the scope.
- The chip opens the issued design read-only.
- The issued design's review state shows separately from Current, as Approved, Changes requested, Awaiting decision or Bypassed.
- Each designation records the account and the time, and the Records timeline lists every designation in order.
- Designating changes no working record: every device, position, note and photo is the same before and after.
- Saving a new revision, or exporting the estimate or a schedule, leaves the designation unchanged.

**Refusals and edge cases**
- When two people designate at once, one succeeds and the other sees a conflict naming the revision that is now current.
- A Request changes decision recorded after issuing changes the state shown to Changes requested and leaves the designation unchanged.

**Access and restore**
- A revision restore leaves the designation and its history unchanged.
- A proposed device contained in an issued design is not offered Delete draft, and the "Why can't I delete this?" link gives that reason.
- A Delete draft sent from a view loaded before the design was issued is refused with the reason, and the device is unchanged.

Notes: Left to later stories: superseding and comparing with the working project (story 4.13); the issued-design strip where installers start work (story 5.1 and story 5.3); the warning when work starts with nothing issued (story 5.4); the test that an earlier scope's revision cannot be designated, and a later scope starting at Not issued (story 6.15); a service scope, which needs no issued design (story 6.19). An issued revision is never at No review, because the second step always records a decision, a request or a bypass.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R9, R10, R14, R16
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.12: Issue a design as the current reference"
