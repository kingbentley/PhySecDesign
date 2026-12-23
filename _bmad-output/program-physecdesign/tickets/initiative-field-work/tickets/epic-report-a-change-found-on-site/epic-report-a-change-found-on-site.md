---
tracker_id: "SCRUM-88"
type: epic
title: "Story 5.6: Report a change found on site"
parent: "initiative-field-work"
covers: ["R7", "R8", "R14"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.6: Report a change found on site

## Description

As a technician, I want to record where the site differs from the drawing, so that the project shows what is actually there without waiting for anyone's review.

## Outcome

The project shows what is actually there without waiting for anyone's review.

## Source criteria

As a technician, I want to record where the site differs from the drawing, so that the project shows what is actually there without waiting for anyone's review.

Covers: FR-27, FR-26 (the field record is kept apart from the issued design), FR-33 (settings and identifiers recorded for closeout), UX 8.3, decision D6. Screens: S-F4, S-F5.

**Core behaviour**
- "Report a change" on the device sheet offers Moved, Different equipment, Route changed and Other.
- Each report is saved at once as the recorded condition, with the affected identifiers, before and after values, actor, time and a short required reason.
- A photo can be attached to a report and is optional.
- A moved camera appears at its new position in Current installation as soon as the change is saved, without any review step.
- After a field change, the issued design, its package and its approval or bypass record are unchanged, checked by the revision's hash.
- Placing and moving on a touch screen use a fixed crosshair with "Place here" and four nudge buttons. Dragging is available and is never required.
- The device sheet shows the serial number, IP address and MAC address fields of story 4.3 for the installed unit, and filling one in asks for no reason.
- Adding a note or photo, or setting a mark, asks for no change reason.
- On desktop, the inspector's Work tab offers "Report a change" with the same four kinds.

**Access and restore**
- A revision restore leaves recorded positions, recorded identifiers and recorded field changes unchanged.
- Restoring a revision saved before a camera was moved in the field leaves its recorded position as it is and lists the camera for review.
- Designating a different current issued design leaves recorded positions and field changes unchanged.

**Evidence to record**
- On a real iPhone and a real Android phone, a camera is moved with the crosshair and the nudge buttons, without dragging.

Notes: Left to later stories: the checks a change flags (story 5.13); refusing a field change when no scope is active (story 5.25); a planned relocation (story 6.8); recorded removal (story 6.11); changes to ports and power connections (story 7.7).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R7, R8, R14
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.6: Report a change found on site"
