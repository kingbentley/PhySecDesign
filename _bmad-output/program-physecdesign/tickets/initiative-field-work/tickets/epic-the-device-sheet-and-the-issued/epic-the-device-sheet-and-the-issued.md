---
tracker_id: "SCRUM-55"
type: epic
title: "Story 5.3: The device sheet and the issued reference"
parent: "initiative-field-work"
covers: ["R1", "R7", "R16", "R25"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.3: The device sheet and the issued reference

## Description

As a technician, I want to see what is recorded on site beside what the issued design requires, so that I know what to do at each device and can see where the site differs.

## Outcome

I know what to do at each device and can see where the site differs.

## Source criteria

As a technician, I want to see what is recorded on site beside what the issued design requires, so that I know what to do at each device and can see where the site differs.

Covers: FR-2 (views), FR-26, FR-41 (base), FR-61, UX 5.3, decision D2. Screens: S-F3, S-03.

**Core behaviour**
- The device sheet shows identity and lifecycle, then states what to do in one sentence. For a Proposed device the sentence begins "Add new" and gives the type, mounting, height and aim from the current issued design.
- The device sheet lists the device's requirements from the current issued design, not from the working draft.
- "Compare with issued" shows issued and recorded values side by side for each field where they differ.
- "Compare with issued" says "No differences" when there are none.
- In Installation view the map has an issued reference toggle. When on, each device's issued position appears as a ghost outline, with a line to the recorded position where the two differ.
- On desktop, the inspector's Work tab shows the same sentence, requirements and "Compare with issued", in place of its "not available yet" text.

**Refusals and edge cases**
- When nothing is issued for the active scope, the device sheet reads "Not issued — no requirements" and shows no draft values as requirements.
- When nothing is issued, "Compare with issued" and the issued reference toggle are unavailable and say why.
- A device added after the design was issued reads "Not in the issued design" in the comparison. (CD-03 · value)

**Evidence to record**
- On a real iPhone and a real Android phone, the device sheet, the comparison and the issued reference toggle are opened and read.

Notes: Left to later stories: condition on the device sheet (story 6.1); the wording for planned actions other than Add new (story 6.8); the device's connection, closet and port (story 7.6).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R1, R7, R16, R25
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.3: The device sheet and the issued reference"
