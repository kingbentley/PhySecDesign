---
tracker_id: "SCRUM-448"
id: 2
type: story
title: "A clash is shown side by side"
parent: "epic-resolve-a-conflict-without"
covers: ["E05-REQ-08", "E05-REQ-09", "E05-REQ-10", "E05-REQ-11", "E05-REQ-12", "E05-REQ-13", "E05-REQ-14", "E05-REQ-15", "E05-REQ-16", "E05-REQ-17", "E05-REQ-18", "E05-REQ-19", "E05-REQ-20"]
invariants: ["INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [1]
refined: true
hitl: false
risk: medium
---

# A clash is shown side by side

## Description

An item that someone else changed or deleted while the person edited it now reads Conflict, on the item, in the header with a count, and in the list. Compare opens a panel with both sides.

**Both sides, value by value.** The saved value stands beside the person's own for everything that differs, with who changed the item last and when. What the person changed is kept apart from what only the other person changed. Outlines and drawing places are said in measures and drawn in a small sketch.

**Nothing can be chosen yet.** The panel only shows. Choosing is story 3, on the same panel.

## Requirements

- **E05-REQ-08 — Conflict (parent R18):** WHEN someone else's change or deletion of an item keeps an edit of it from being saved, the app shall mark the item Conflict in place of Unsaved, wherever it shows the item's save state.
- **E05-REQ-09 — In the header (parent R18):** WHILE an item is in Conflict, the save status shall read Conflict with the number of such items.
- **E05-REQ-10 — In the list (parent R18):** The list of the save status shall hold every item that is Conflict, Unsaved or Saving, each with its own mark and reason, and Compare beside each in Conflict.
- **E05-REQ-11 — From the item (parent R21):** WHILE an item in Conflict is shown in the properties or in the Capacity window, or its name in the list of floors, the app shall offer Compare there.
- **E05-REQ-12 — Side by side (parent R21):** WHEN a person presses Compare, the app shall show, for each value of the item that is not the same on both sides, its name, the saved value and the person's own value.
- **E05-REQ-13 — Who and when (parent R21):** The comparison shall say who last changed or deleted the item, and when, as far as the server has told this page, and otherwise only that it was changed or deleted since.
- **E05-REQ-14 — Whose change (parent R21):** The comparison shall keep apart the values that the person changed and those that only someone else changed, and shall say of each value that the person changed whether the saved one was changed too, where that is known.
- **E05-REQ-15 — What belongs together (parent R21):** The comparison shall treat as one value what is only right together: a position; a drawing's file, place, size and rotation; a camera's lens, sensor width and field of view; a cable route's two devices and its path; an outline.
- **E05-REQ-16 — Outlines and places (parent R21):** The comparison shall describe an outline, a path and a drawing's place by their measures and by how far the two sides are apart, and shall draw both sides in one sketch.
- **E05-REQ-17 — Not heard yet (parent R21):** WHILE the page knows that an item was changed and not yet to what, the comparison shall say that the saved version is being loaded, and offer no choice.
- **E05-REQ-18 — Keys and screen readers (parent R18):** The comparison shall be usable with the keyboard alone, name each value and side to a screen reader, and announce once each change that comes while it is open.
- **E05-REQ-19 — Both widths (parent R21):** The comparison shall show each saved value beside the person's own at 1280 and at 375 wide, without scrolling sideways.
- **E05-REQ-20 — Only for this account (parent R21):** WHILE the list of unsaved edits is withheld because another account may be signed in, the app shall show no comparison.

The epic says what "Conflict", "the saved version", "the person's own values" and "the person changed" mean, and has the tables and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-5 (true words, and only what may be told). The invariants of version 6 stories 2.3, 2.4 and 2.27 stay in force.
- Must not change: what is sent, by any press; what the leave-page warning counts; the form of a name, but for E05-REQ-11; the list's Copy and Save again.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E05-REQ-08, 09 | Each cause: changed and deleted by news, by a refusal and by a reading; perhaps saved and changed or deleted since; a deletion taken back as the item was changed; settings that two people added; a typed text or an edit waiting on another item | Conflict for each of the first, Unsaved or Saving for the last; the header "Conflict 2" with an Unsaved and a Saving item beside them | Unit test for each |
| E05-REQ-09, 10 | One item each in Conflict, Unsaved and Saving; the conflict ends | The list has three rows with their marks, Copy at the first two and Compare at the first; the header then reads "Unsaved 1" | Browser test, 1280 and 375 wide |
| E05-REQ-11 | A conflict of a camera, a wall, a route, a zone, a note, a drawing, the analysis settings, a device in the Capacity window, the retention, a building's and a floor's name | Compare in each place opens that item's comparison; Rename of a name in Conflict opens it too | Unit test of the places; browser test for a wall, a name and the retention |
| E05-REQ-12, 14 | For each kind and each of its values: changed by the person, by the other, by both to other values, by both to the same, sent and set back; the saved value being one the person sent without an answer; what it was made on not known | The row of the epic's table (Notes, "What is compared") | Unit test over every value that `ITEM_KINDS` names, so that a new one cannot be left out |
| E05-REQ-13, INV-5 | A change by a colleague, two colleagues, an agent, the person's other window; to a page that is a Viewer's; found by a reading | The last one's name and the time; "someone else"; "This was changed since your edit." | Unit test; browser test for the first and the Viewer |
| E05-REQ-15 | The person moves a device north and the other moves it east; the lens by one and the sensor by the other; an end of a route and its path; a drawing moved and turned | One value with both sides whole | Unit test |
| E05-REQ-16 | Two outlines with the same number of corners, one corner 1.4 m apart; 100 corners; the default analysis area on one side; a path without a waypoint; two that differ by 1 mm | Two texts that are not alike, "up to 1.4 m apart"; no list of corners; "the default area"; "less than 0.01 m apart"; the sketch with a full and a broken line and its legend | Unit test; browser test looked at in a screenshot |
| E05-REQ-12 | A text of 4,000 characters with line breaks; an empty text; numbers that look alike when rounded; a name that is markup; a device that is not on the page | Whole; "left empty"; every decimal; shown as text; "a device that is not on this page" | Unit test |
| E05-REQ-17 | Opened just after a refusal, with the checks held off; the check then comes | "The saved version is being loaded."; then both sides, announced once | Browser test |
| E05-REQ-18 | Opened, read and closed with the keyboard; Escape; focus back at its button; a change that comes while it is open | Each value a group with its name, each side with its own; announced once; axe finds nothing new | Browser test; what a real screen reader says is not tested |
| E05-REQ-19 | The longest texts and names, at 1280, 375, and 1280 at 200% | Saved beside own, nothing wider than the screen, nothing cut | Browser test, with screenshots looked at |
| E05-REQ-20 | The comparison is open and another account signs in; the same person signs in again | Gone, nothing of the item to be read; still there | Browser test |
| INV-5 | Every reason the list can have for an item in Conflict, in the list, in the dialog of a deactivated person and in a kept edit | None asks for a reload, none says "not saved" of what may have been saved | Unit test over every reason |

Verify: In two browsers, move a camera in the first and rename it in the second while the second is without a connection; connect it again: the second reads "Conflict 1". Press Compare: the name stands under "Saved" and "Yours", the position under "Also changed", with the first person's name and the time. Do it again at 375 wide with the keyboard alone.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/epic-resolve-a-conflict-without.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-21, FR-42, NFR-2, NFR-3
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, row "Conflict" (S-F7)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-6, AD-7)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. It writes nothing to the store. A mistake shows a person the wrong value, or one side under the other's heading, on which story 3 then acts.
- Separate review: no. No data can be lost, overwritten or seen by the wrong person that the page did not have already; the comparison is reviewed with story 3, which acts on it, and with the whole.
- Tests likely affected: `tests/colleague-lines`, `tests/unsaved-text`, `tests/kept-text`, `tests/style-tokens`, `tests/ui-boundary`; every server test of the queue that reads a state or a reason (`project-save-*`, `project-changes-client`); browser: `unsaved-list`, `save-state`, `copying`, `project-news-changes`, `project-news-told`, `others-while-editing`, `access-lost`, `put-back`, `project-changes`, `project-capacity`, `project-drawing`, `project-drawn`, `project-devices`, `view-only`, `shared-classes`, `every-control` (Compare goes into `editing-controls.mjs`). New: `tests/conflict.test.mjs`, `browser-tests/conflict.spec.mjs`.

**Pointers** (read on 2026-12-31)

- The comparison is a pure module without React, suggested `src/sync/conflict.js`: from what the edit was made on, the person's values, the saved ones and which were sent, to the rows of the epic's table. The queue answers those four for one item in one call, so that they are of one moment. Which values belong together goes into `itemKinds.js` beside `fields`; `PAIRS` of `unsavedText.js` is then a second list of the same and goes.
- The value's words are those of `unsavedText.js` (`WORDS`, `SHAPES`, `valueLines`). Lists of corners are the one thing that needs other words here; Copy keeps its corners.
- The state comes from the queue: `stateOf` where `stuck` is one of `OUTDATED` and no request is open. `notSaved` and `projectState` in `saveState.js` get the order Conflict, Unsaved, Saving. `SaveStatus.jsx`, `AccessList.jsx` and the announcement in `App.jsx` ask for `UNSAVED` by name in several places: Copy belongs to both states.
- The reasons `changed` and `changedSince` of `unsavedReasons.js` lose their sentences on reloading. `stillTrue` of `keptText.js` stays, as entries of an earlier build may hold them.
- The panel is built as `KeptPanel.jsx`: `PanelDialog`, `ui-` classes, its own style sheet with placement only. A colour for Conflict is a new token named for its role in `tokens.css`. The sketch takes its colours through CSS.
- Metres between two places: `alignment.js` has the projection; `routeLengthMeters` of `cables.js` the length. Look there before writing one.
- `TheirLine` stays for what is selected and not edited. An item in Conflict shows its reason and Compare where it shows its reasons today (`standingReasons`).
- The page keeps which item is open, and nothing of its values: they are read anew at each drawing. When the item leaves Conflict, the panel closes and says why (the epic's table of events).
