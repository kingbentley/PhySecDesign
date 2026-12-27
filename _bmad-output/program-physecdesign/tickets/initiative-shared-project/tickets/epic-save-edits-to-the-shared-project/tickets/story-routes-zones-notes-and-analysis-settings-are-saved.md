---
tracker_id: "SCRUM-428"
id: 7
type: story
title: "Routes, zones, notes and analysis settings are saved"
parent: "epic-save-edits-to-the-shared-project"
covers: ["E01-REQ-12", "E01-REQ-28", "E01-REQ-45"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [6]
refined: true
hitl: false
risk: medium
---

# Routes, zones, notes and analysis settings are saved

## Description

The other things a person draws or writes on a floor are saved as walls and devices are.

**Routes, zones and notes** are items of their own. **A floor's analysis settings**, the custom area and the common target height, are one item together, and have none until they are first changed.

**References.** A route joins two devices of its floor and a note may sit on one. The server checks both, and the page holds such an edit back until the device itself is saved.

**Not offered.** Saved notes cannot be deleted, and photos say that they are not available yet: version 6 stories 2.16 and 2.17 build evidence that cannot be changed.

## Requirements

- **E01-REQ-12 — Wrong references (parent R29):** IF an item names a floor that is not in the project, a route does not join two different devices of its own floor, or a note names a device that is not on its floor, THEN the project's store shall refuse the operation.
- **E01-REQ-28 — Waiting for another item (parent R29):** WHILE an edit names an item whose addition is not saved, the app shall hold that edit as Unsaved and send it once the addition is saved.
- **E01-REQ-45 — Survey photos (parent R29):** The note form of a shared project shall say, in place of adding photos, that photos are not available yet.

## Invariants & Boundaries

- Binding invariants: INV-1, INV-2, INV-3, INV-4, as the epic states them.
- Must not change: how lengths, zone results and coverage are computed; the note form's Cancel, which writes nothing.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01, 04, 09 for these kinds | Add, change and reload one of each; delete a route and a zone | Each kept with its last value; the two deletions are one operation each | Server test; browser test |
| E01-REQ-02, 03, 20 | Drag a waypoint, a zone corner and an area corner | One operation each, after the release | Browser test that counts requests |
| E01-REQ-02, 20, 62 to 64 for these kinds | Half type a zone's name and percentage, a route's name and slack and the common target height; then a value that is not valid; then select something else | "Unsaved 1" while typing and no request at each key; as in story 2 for each field | Browser test over every field |
| E01-REQ-22 | Choose unsaved analysis settings, a route, a zone and a note in the list, from another floor | The floor with the combined coverage properties open; the floor with the route, the zone, the note selected | Browser test |
| E01-REQ-04 | Set a target height and draw an area on a floor that never had settings; then "Use default area" | One item: version 1, 2 and 3; the height stays | Server test; browser test |
| E01-REQ-04 | Two pages make a floor's first settings at once | The second is refused as changed; the first stays | Server test |
| E01-REQ-12 | A route to itself, to a device of another floor and to none; a note on a device of another floor; an unknown floor | Each refused with the field named | Server test |
| E01-REQ-28 | Place a camera with its answer held back, then draw a route to it and write a note on it | Both Unsaved, waiting for the camera by its name, as its number is not final; sent after it, in order, and Saved | Browser test; unit test |
| E01-REQ-28 | The same, with the camera refused | Both stay Unsaved, waiting for it; nothing is sent for them. When the camera is removed, the route goes with it and the note becomes a pin at its place and is saved | Unit test; browser test |
| E01-REQ-28, 58, INV-3 | Point a saved route at a camera whose addition the store refused, then remove the camera | The route is back at its saved ends, on the page and in the store, and nothing is deleted | Unit test; browser test that counts requests |
| E01-REQ-45, 36 | A note opened by an Editor in a shared project; the same with no server | "Photos are not available yet in a shared project.", no file field, and no "Delete note" once it is saved; with no server both are there | Browser test |
| E01-REQ-11, 13 to 18, 35 for these kinds, INV-1 | As in story 1; a note's title left empty; 13 measurements; a zone whose outline crosses itself | As in story 1; each wrong value refused with the field named | Server test |
| INV-2 to INV-4 | One of each changed by someone else first | The stale reason on each, the value kept | Unit test for each kind; browser test for one |

Verify: Draw a route, a zone and an analysis area and write a note on a device: a second member who opens the project sees all four.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md, sections Items, Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 6 The status language
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. No new mechanism but the waiting edit; four kinds follow the path of stories 1 to 6.
- The photo controls leave a shared project, so the test that wants to see every entry of `EDITING` takes them as shown with no server only.
- A route's length and a zone's result are worked out, not saved. Saved summaries are story 2.14's.
- A note here can be edited, though the architecture calls evidence append-only (AD-5). Story 2.16 replaces it, so nothing is built that only this form needs.
- "Combined DORI" and the coverage view are what a person looks at, not project data; they stay on the page.
- The limits per floor are the prototype's own (`src/projectModel.js`, `src/survey.js`).
