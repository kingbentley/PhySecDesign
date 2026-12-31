---
tracker_id: "SCRUM-443"
id: 3
type: story
title: "What I am working on stays, and I am told who changed it"
parent: "epic-see-other-people-s-changes"
covers: ["E04-REQ-29", "E04-REQ-30", "E04-REQ-31", "E04-REQ-32", "E04-REQ-33", "E04-REQ-34", "E04-REQ-35", "E04-REQ-36", "E04-REQ-37"]
invariants: ["INV-1", "INV-2", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [2]
refined: true
hitl: false
risk: high
---

# What I am working on stays, and I am told who changed it

## Description

A person at work is not disturbed by a colleague's change, and knows about it when it matters.

**Undisturbed.** Typing, sliders, note forms, dragging by mouse or finger, drawing, reshaping and aligning go on as if nothing had come in.

**Told by name.** At the item the person works on or has selected, the page says who changed or deleted it. The list of unsaved edits names the person too. Changes elsewhere just appear.

**Two small faults on the way.** A number typed again is sent when someone else's value only looks the same, and "Undo last alignment" goes when someone else has moved the drawing, so that it cannot write over their placement.

## Requirements

- **E04-REQ-29 — Every way of working (parent R27):** WHILE a person types, uses a slider, fills in a note, drags with a mouse or a finger, draws, or aligns a drawing, incoming changes shall neither end that nor change what is typed or drawn.
- **E04-REQ-30 — Told while I work on it (parent R27):** WHEN news of an item in use is kept back, the app shall say at the item who changed or deleted it, for as long as that news waits.
- **E04-REQ-31 — Told of what I have selected (parent R27):** WHEN news changes the selected item, the app shall say at the item who changed it and at what time, until another item is chosen or the person edits it.
- **E04-REQ-32 — Deleted while selected (parent R27):** WHEN news deletes the selected item, the app shall show the floor's properties and say which item was deleted and by whom.
- **E04-REQ-33 — Who it was (parent R27):** The app shall name a person by their name at the time of the change, an agent by its token's name and its owner's, and the page's own account as "you, in another window".
- **E04-REQ-34 — In the list (parent R27):** WHERE the page knows who changed or deleted the item of an unsaved edit, the list of unsaved edits shall name them in place of "someone else".
- **E04-REQ-35 — Said once (parent R2):** WHEN the app says one of these, a screen reader shall announce it once, also under an open window, and not again for later changes while the line stands.
- **E04-REQ-36 — A number that looks the same (parent R27):** WHEN news changes a value by less than its field shows, the app shall send the person's next committed text of that field, also when it is the text they sent before.
- **E04-REQ-37 — Undo of an alignment (parent R27):** WHEN news changes a drawing's placement, the app shall take away "Undo last alignment" for that floor.

The epic says what "check", "news" and "in use" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (my input stays), INV-2 (nothing overwritten), INV-5 (true words). INV-1 to INV-5 of version 6 story 2.3 stay in force.
- Must not change: what story 2 decides for an item; the wording and place of the save status; what the header counts; the form's rule for the name of a building or a floor (E03-REQ-43).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-29, 30, INV-1 | A colleague changes the same item while the person types in a device field, in a number field, holds a slider, moves it with keys, writes in a note, drags a device, aims a camera, drags a corner, moves or resizes the drawing | Nothing of it moves or changes; the line names the colleague; at the end the edit is on the page, listed as not saved, and the colleague's value is in the store | Browser test, by mouse at 1280 and by touch at 375 wide |
| E04-REQ-29 | A colleague changes other items of the floor in the middle of each of these, and while a wall, a route, a zone and the analysis area are drawn, and at each step of a two-point alignment | The drag, the drawing and the guide go on to their end with every point; the others' changes are on the map afterwards | Browser test, mouse and touch |
| E04-REQ-29, 30 | The person gives up: clears the text, presses Escape, cancels the note, the drawing or the alignment | The news is shown and the line of E04-REQ-30 is gone | Browser test for two; unit test for the rest |
| E04-REQ-30, 32 | The item is deleted by a colleague while in use, and while only selected | The input stays and the line says that it cannot be saved; the floor's properties with "‹item› was deleted by ‹name›." | Browser test, 1280 and 375 wide |
| E04-REQ-31, INV-5 | A colleague changes the selected item twice; then another item is chosen; then the person edits the first | One line with the later time; gone; gone with the edit | Browser test |
| E04-REQ-33 | A change by a colleague who is renamed afterwards, by an agent, and by the same account in another window | The name at the time; the token's name and its owner; "you, in another window" | Unit test; browser test for the first and the last |
| E04-REQ-34 | An edit refused as changed before the check has come, and after it; the same kept for another account | "someone else", then the name within 5 seconds; the kept edit as before, with "someone else" | Unit test; browser test |
| E04-REQ-35 | Each line with the properties open, the panel closed at 375 wide, a window of the page open, and My account open | Announced once, in the place that is not silent then; at 375 wide as the short message too; not announced again for a second change | Browser test; what a real screen reader says is not tested |
| E04-REQ-36 | A width shown with one decimal: 45.72 sent, a colleague's 45.721 taken in, 45.72 typed again; the same with a camera's value; and a field nothing was typed in | 45.72 sent on the colleague's version; the same; nothing sent | Unit test; browser test for the width |
| E04-REQ-37, INV-2 | The person aligns the drawing, a colleague moves it; a colleague changes another floor's | "Undo last alignment" is gone; it stays | Browser test |
| E04-REQ-29 to 32 | The person is made a Viewer while news waits; another account signs in; the session ends | The input is kept and listed as story 2.3 says; no line names the item to the other account; the line is as before after the same account is back | Browser test for the first; unit test |

Verify: Begin to type a camera's name, and have a colleague move that camera: the text stays, and a line at the camera names the colleague. Clear the text again: the camera is at its new place. Do the same with a finger at 375 wide while dragging it.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-6, AD-7)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. Typed and drawn input is at stake, which nothing else keeps, on a phone too.
- Separate review: yes. What is typed or drawn and not yet saved could be lost or replaced. The review goes through each way of doing it (`REVIEW.md`, "every way of doing it" and "a number field").
- Closes in `deferred-work.md` the entry of 2.4 on a field that holds a number it sent, and of "Others' changes, left from story 2.2" its last part, the undo of an alignment.
- The words and the places are in the epic's Notes, "Being told". Use `ui-notice`, `AnnouncedLine` and the page's one short message; no new kind of message. The hosts that keep a line heard under a window are those of the unsaved edits' line (`windowNoticeHost`, `statusPlace` in `App.jsx`).
- The name comes on the row, beside the reason. The stored reasons in `unsavedReasons.js` stay as they are, as kept edits recognise them by their sentences (story 2.5 owns that).
- The number field: `SavedNumberField` gives the hook the rounded value, so a colleague's 45.721 over the page's 45.72 is no change to it and `sent` in `typedValues.js` stays. The field has to hear that the item's value was taken in, by the unrounded value or a count.
- The alignment: a placement is in use while the guide is open, so its news waits, and applying it makes an edit that is listed as changed. `alignmentUndo` holds the earlier placement and is written over the present one by its button; it goes when a placement of that floor is taken in or kept beside it.
- A line about news that waits goes when that news does. A line about the selected item says a past event with its time, which stays true; it goes with the selection.
- Not covered by a test: a real phone, a real screen reader, Google Maps (as in story 2.2).
- Tests that matter: new `browser-tests/others-while-editing.spec.mjs`; `tests/typed-values.test.mjs`; `server-tests/project-intake.test.ts`; browser: `project-drawing`, `project-devices`, `project-drawn`, `window-messages`, `unsaved-list`, `shared-classes`. A new control, if any, goes into `editing-controls.mjs`.
- The line about the selected item says "Last changed by ‹name›, ‹time›." (Claude, accepted on the product owner's instruction, 2026-12-31): one answer may hold several people's changes of an item, and only the last is named.
