---
tracker_id: "SCRUM-141"
type: epic
title: "Story 5.14: Definition changes, added checks and clearing a flag"
parent: "initiative-field-work"
covers: ["R9", "R12", "R19", "R22"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.14: Definition changes, added checks and clearing a flag

## Description

As a designer, I want a changed expectation to call for a retest and a valid retest to clear it, so that current status always reflects current requirements.

## Outcome

Current status always reflects current requirements.

## Source criteria

As a designer, I want a changed expectation to call for a retest and a valid retest to clear it, so that current status always reflects current requirements.

Covers: FR-44, FR-28 (additional affected checks), FR-31 (a definition change rewrites no result), FR-47 (applied template changes).

**Core behaviour**
- Changing a check's expected result after a Pass keeps the attempt and flags the check Retest required.
- Removing the expected result shows Needs definition, and the check is no longer counted as passed. (CD-18 · reading)
- Applying a changed camera-model template's values (story 4.4) to an installed, tested camera flags its image checks Retest required, linked to that change.
- An Editor can add further affected checks to a change, with actor, time and reason.
- An Editor can record why a suggested check is unaffected, with actor, time and reason, which removes that flag.
- A new Pass recorded against the current condition clears Retest required and keeps the earlier attempts.
- A further change after that retest raises the flag again.

**Refusals and edge cases**
- Editing a template without applying it flags nothing.
- Making a failed check optional, or changing its expectation, leaves the Fail attempt visible and unchanged.
- Recording "unaffected" does not clear an unresolved Fail on that check.
- Recording "unaffected" does not turn missing evidence into N/A.
- Undoing the change, restoring a revision or bypassing an approval does not clear a flag or restore a pass.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R9, R12, R19, R22
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.14: Definition changes, added checks and clearing a flag"
