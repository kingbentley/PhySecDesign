---
tracker_id: "SCRUM-423"
id: 2
type: story
title: "The page says whether an edit is saved"
parent: "epic-save-edits-to-the-shared-project"
covers: ["E01-REQ-02", "E01-REQ-19", "E01-REQ-20", "E01-REQ-47", "E01-REQ-62", "E01-REQ-63", "E01-REQ-64"]
invariants: ["INV-2", "INV-3", "INV-4"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [1]
refined: true
hitl: false
risk: high
---

# The page says whether an edit is saved

## Description

The page shows, for a wall and for the whole project, whether the server holds what the person did.

**When.** A typed value is saved when the field is left, on Enter, or after 2 seconds without typing if it is valid. The text stays as typed. A value that is not valid waits, without a word, until the field is left.

**What the person sees.** The wall's properties, its row beside the map and the header say Saving, Unsaved or Saved. A number half typed counts as Unsaved. Saved is said only after the server's answer.

**Undo and redo** go from a shared project until version 6 story 2.18: they would change the page and not the server.

## Requirements

- **E01-REQ-02 — When an edit is committed (parent R18):** The app shall take an edit as committed when a dragged item or slider is released, a choice or a button is pressed, a drawing or a note is finished with its own button, or a typed value (a slider moved by keys included) is left, confirmed with Enter, or valid and unchanged for 2 seconds.
- **E01-REQ-19 — On the item (parent R18):** WHEN an Editor commits an edit, the item's properties and its row beside the map, where it has one, shall show Saving while the edit is on its way or waits its turn, Unsaved while it is refused, unanswered or waiting for another item, and Saved once the store has acknowledged it.
- **E01-REQ-20 — In the header (parent R18):** WHILE an Editor has a shared project open, the header shall show one status: Unsaved with the number of such items when any edit is refused, unanswered, waiting for another item or typed and not yet committed, otherwise Saving with the number of items when any is on its way or waits its turn, otherwise Saved.
- **E01-REQ-47 — Undo and redo (parent R29):** The app shall not offer undo or redo in a shared project.
- **E01-REQ-62 — Not valid yet (parent R29):** WHILE a typed value is not valid, the app shall neither send, correct nor refuse it before the field is left.
- **E01-REQ-63 — A field that goes away (parent R29):** WHEN a field is taken off the page while it holds a typed value, the app shall commit the value when it is valid, and otherwise drop it together with its place in the count, except when the person may no longer edit (E01-REQ-31).
- **E01-REQ-64 — Typing goes on (parent R18):** WHEN a typed value is sent because it was unchanged for 2 seconds, the app shall leave the field's text and the place in it as they are.

## Invariants & Boundaries

- Binding invariants: INV-2, INV-3, INV-4, as the epic states them.
- Must not change: the limits and messages of the number fields; the package with no server, which keeps undo, redo and its own save status.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-02 | Type a height and leave the field; type and press Enter; type and wait 2 seconds | One request for each, and none before | Browser test that counts requests |
| E01-REQ-64 | Type "2.50" in a height and wait 2 seconds, then type on | One request with 2.5; the field still reads "2.50" with the caret where it was; the next digit joins it | Browser test |
| E01-REQ-62 | Type nothing, "-" or "0" in a height and wait 5 seconds; then leave the field | While in the field: no request, no message, the text as typed, "Unsaved 1"; on leaving, what the field does today: for the first two the earlier height is back, nothing is sent and the count is gone; for "0" the field takes 0.1 and that is sent once | Browser test that counts requests |
| E01-REQ-63 | With the field still in use, take the wall's properties away without leaving the field first (Escape, or the program), once with a valid height and once with none | The first is sent; the second is dropped with its count, and the height is as before | Browser test |
| E01-REQ-19, 20, INV-2 | Hold back the answer to a save, then let it come | "Saving" on the wall and "Saving 1" in the header, then "Saved" on both | Browser test, with an axe check of the status |
| E01-REQ-19, 20, INV-3, INV-4 | The server refuses; the server does not answer; the first of two edits is refused as stale | "Unsaved" on the wall and "Unsaved 1" in the header, the typed value still there, and never "Saved" | Browser test |
| E01-REQ-20 | Half type a wall's name and its height | "Unsaved 1" while it is typed, and no request at each key | Browser test |
| E01-REQ-20 | Start a wall and leave it unfinished | The header still says "Saved"; Cancel sends nothing | Browser test |
| E01-REQ-47 | A shared project's toolbar and the undo keys; the same with no server | No Undo or Redo, and the keys change nothing; with no server both work | Browser test |

Verify: Type a wall's height: the header says Unsaved, then Saving, then Saved, and says Saved only once the server has answered.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md, sections Items, Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-7; section 10)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. A fault says Saved for an edit that is lost.
- Extra check for a high-risk story: with answers held back in random order and some lost, 100 random edits of three walls are made. Every edit that was answered ends Saved and equal to the store; only one whose reply was lost, and those of the same wall after it, may say Unsaved, and the header's count is exactly theirs.
- The unit tests have no browser page to type in, so every check of a field is a browser test. Each later story checks its own fields: 6 a camera's and a device's capacity fields, 7 a zone's, a route's and the target height, 8 the plan's, 9 the Capacity window's.
- A wall's height passes on each valid keystroke today (`HeightField`), and so does a route's slack in story 7; both must be held back. The other number fields keep the text until they are left and must report typing.
- The save state follows the status language: a label and a shape, not colour alone (C3), on the shared chip (C17). Only an edit that is refused or unanswered is announced to a screen reader; typing, Saving and Saved are not.
- An edit that is refused or unanswered shows Unsaved from this story on. Its reason and the list are story 3, and sending it again is story 4.
- Undo leaves a shared project, so `project-changes.spec.mjs` "Undo" goes (story 2.1's E01-REQ-31 is then met because there is no undo), the steps in `view-only.spec.mjs` that press it change, and that test, which wants to see every entry of `EDITING`, must take Undo and Redo as shown with no server only.
