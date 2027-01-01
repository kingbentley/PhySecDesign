---
tracker_id: "SCRUM-449"
id: 3
type: story
title: "I choose what to keep, and nothing is written over unseen"
parent: "epic-resolve-a-conflict-without"
covers: ["E05-REQ-21", "E05-REQ-22", "E05-REQ-23", "E05-REQ-24", "E05-REQ-25", "E05-REQ-26", "E05-REQ-27", "E05-REQ-28", "E05-REQ-29", "E05-REQ-30", "E05-REQ-31", "E05-REQ-32", "E05-REQ-33", "E05-REQ-34", "E05-REQ-35"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [2]
refined: true
hitl: false
risk: high
---

# I choose what to keep, and nothing is written over unseen

## Description

In the comparison the person now chooses, for each value they changed, the saved one or their own, and applies the choices with one button.

**What goes to the project.** Only the chosen own values, on the version that was compared. What only the other person changed always stays. With the saved value everywhere, nothing is sent.

**Never unseen.** If the item changes again before the button is pressed, or before the change is saved, nothing is written over it: the comparison shows the new values and asks again.

**Deleted items.** An item someone else deleted can be let go or added again as a new one. An item the person deleted and someone else changed can be kept or deleted as it is now.

## Requirements

- **E05-REQ-21 — For each value (parent R21):** The comparison shall let an Editor choose, for each value that the person changed, the saved value or their own.
- **E05-REQ-22 — What is chosen beforehand (parent R21):** The comparison shall have the person's own value chosen beforehand where the saved one is known to be as it was when the edit was made, and nothing chosen for every other value.
- **E05-REQ-23 — What only the other changed (parent R21):** The app shall keep the saved value of everything that only someone else changed, and the comparison shall say so.
- **E05-REQ-24 — Applied (parent R21):** WHEN a person applies the choices, the app shall show the item with the saved values and their own chosen ones over them, and send the chosen values alone, on the version that was compared.
- **E05-REQ-25 — All as saved (parent R21):** WHEN the saved value is applied for every value, the app shall end the conflict and send nothing.
- **E05-REQ-26 — Only what was seen (parent R21):** IF the saved version or the person's own values are no longer those that the comparison showed when a person applies the choices, THEN the app shall change and send nothing, and show the comparison as it is now.
- **E05-REQ-27 — A choice that no longer holds (parent R21):** WHEN the saved or the person's own value of a choice changes while the comparison is open, the app shall take that choice back and say that the item was changed again.
- **E05-REQ-28 — Changed once more (parent R21):** IF the item has been changed or deleted again when the chosen values are saved, THEN the app shall overwrite nothing and show a new conflict with the chosen values as the person's own.
- **E05-REQ-29 — Refused for another reason (parent R18):** IF the server refuses the chosen values for another reason, THEN the app shall keep them on the page as Unsaved with that reason.
- **E05-REQ-30 — Deleted by someone else (parent R21):** WHERE someone else deleted a wall, an obstruction, a cable route or a security zone that the person has edited, the comparison shall offer to let it go, or to add it again as a new item with the person's values.
- **E05-REQ-31 — Deleted by the person (parent R21):** WHERE the person deleted an item that someone else has changed, the comparison shall show what they changed, and offer to delete the item as it is now or to keep it.
- **E05-REQ-32 — While it is in use (parent R21):** IF the person has begun something else with the item that is no edit yet, THEN the app shall apply nothing and say what to finish first.
- **E05-REQ-33 — Without the right to edit (parent R21):** WHILE the person may only view the project, the comparison shall show both sides and offer no choice.
- **E05-REQ-34 — It stays (parent R21):** The app shall keep a conflict, with the person's own values, until the person has applied a choice, has set the item to what is saved, or someone else has saved just the person's values.
- **E05-REQ-35 — Afterwards (parent R18):** WHEN a choice was applied, the app shall close the comparison, move the focus to where it was opened from or else to the save status, and say what became of the item.

The epic says what "Conflict", "the saved version", "the person's own values" and "the person changed" mean, and has the tables and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (nothing written over unseen), INV-2 (no change taken back in silence), INV-3 (mine stays until I choose), INV-4 (a way out of every state), INV-5 (true words, and only what may be told). The invariants of version 6 stories 2.3, 2.4 and 2.27 stay in force.
- Must not change: on which version an ordinary edit goes; the order in which items are sent; what `intake.js` decides; what a page without conflicts sends, request for request.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E05-REQ-21, 22 | Each row of the epic's table "What is compared" | A choice where the table has one; one's own chosen beforehand only for "yes, no"; "Use these choices" with one missing does nothing and says so, with the focus at the first that is missing | Unit test for each; browser test, 1280 and 375 wide, by keyboard too |
| E05-REQ-23, 24, INV-1, INV-2 | For each kind: one value chosen as own and one as saved, while the other person also changed a third | One change with just the chosen own value, on the version shown; the store, both pages and a new opening have the same; the third as the other person left it | Unit test for each kind; browser test for a camera, a wall, a note and a drawing's place |
| E05-REQ-24, INV-2 | A position, a lens, a route's path, a drawing's place chosen as own, of which the other person changed another part | The whole as it was shown under "Yours" | Unit test for each |
| E05-REQ-25 | The saved value for all; own changes that were set back; settings that two people added, the saved ones for all | No request; the item as saved; Saved in the header; the next edit goes on the saved version | Unit test; browser test |
| E05-REQ-26, INV-1 | Between the drawing of the panel and the press: newer news, a deletion, news that waits as the item is being saved or looked for, an own edit, a role taken | Nothing sent, nothing changed; the line "Nothing was changed: …"; the new values shown | Unit test for each |
| E05-REQ-27 | Choices made for two values; the saved value of one changes; of another value; the own value changes by a text's two seconds | Only the choice that was between the changed values goes; one chosen beforehand too, as both have changed now; announced once | Unit test; browser test |
| E05-REQ-28, INV-1 | The item changes, or is deleted, after the press and before the store has the change; the same with the reply lost; three times in a row | Refused or found; a new conflict with the chosen own values and the newer saved ones; the store has the other person's | Unit test for each; browser test for the first |
| E05-REQ-29 | Own height with their target height that do not fit; a name that is taken by then; the item then corrected | Unsaved with the reason, the values on the page; sent on the version that was compared | Unit test; browser test for the name |
| E05-REQ-30 | A wall, a route and a zone deleted while edited: let go; added again; added again on a full floor; without a connection; pressed twice | Gone from the page; one new item with a new identifier and the person's values, selected; listed as Unsaved with the floor's reason, or sent later; one item | Unit test; server test for the identifier; browser test for a wall |
| E05-REQ-31 | A wall that the person deletes and the other changes, with and without an own edit before it: keep, delete, delete while it changes once more | Shown as saved; deleted on the version shown; a new comparison, the wall still in the store | Unit test; browser test |
| E05-REQ-32 | A text that is no number typed in a field of the item, a note's form with a change, its outline being drawn again, its drawing being aligned | Nothing applied; the line; after it is ended the same press works | Unit test for each; browser test for the note |
| E05-REQ-33 | The role goes while the comparison is open, and comes back | No choice, both sides stay; choices again, none of the earlier ones | Browser test |
| E05-REQ-34, INV-3, INV-4 | Every cell of the table below; closed without a choice; another floor shown; the network off for a while | In Conflict with the own values until one of the three ends | Unit test for each cell; random runs |
| E05-REQ-35 | Applied from the list, from the properties, from the Capacity window; the item gone; the last conflict and one of two | The comparison closed; the focus where it was opened, or at the status; the line once | Browser test |
| INV-1 to INV-4 | Random runs with the real project store: two people and an agent, every kind of item, edits, deletions, uses begun, lost and late replies, checks, roles, and a person who opens, chooses and applies at random moments, on what was drawn some steps before too | After each step: no value sent that was not chosen or edited since; no version written over whose values were not shown; no value that only the other changed taken back; at the end every conflict can be ended, and is, and store and pages agree. Counts at least: each cell of the table; each outcome of a press; each kind saved by a choice | Server test with counted outcomes, and faults put in |
| INV-1, INV-2 | Faults put in: the newest version sent in place of the one shown; own values not compared; unchanged values sent too; a choice kept over a changed value; the base taken for the saved version; the item left without a line | A test fails for each | Named in the result file |

Verify: Make the clash of story 2, but let both people also change the camera's height. In the second browser choose "Yours" for the name and "Saved" for the height, and use the choices: both pages show the second person's name with the first person's height and position. Make it again, and while the comparison is open change the height once more in the first browser: the choice for the height is gone, and nothing was written over.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/epic-resolve-a-conflict-without.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-21, FR-42, NFR-2, NFR-3
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, row "Conflict" (S-F7)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-6, AD-7)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. It is the one place where a person writes over a colleague's saved value on purpose. A fault writes over one that they did not see, or takes a change back that nobody chose to.
- Separate review: yes, a `bmad-code-review` by a fresh agent, with the comparison of story 2. Its first task is the table below: what comes late, twice or never, what the person sees in each cell, whose work it is, and whether each state can be left (`REVIEW.md`, last question).
- One check beyond the criteria: two people at one floor for ten minutes with the running app, one at 375 wide, both ending every conflict they get, with the network of one cut now and then; afterwards the change log is read for every value that one of them set and that is not the last: each was replaced by an edit or by a choice that the script noted. Written into the result file.
- Tests likely affected: `server-tests/project-save-*`, `project-news-random*` with `news-runs.ts`, `project-save-names`; browser: `conflict` (story 2), `unsaved-list`, `project-news-changes`, `others-while-editing`, `project-changes`, `access-lost`, `save-settles`, `every-control`, `view-only`, `project-walls`, `project-drawing`. New: `server-tests/project-conflict.test.ts` and `project-conflict-random.test.ts`.
- Closes in `deferred-work.md`: a name can be a conflict; the form's own rule (by the epic's ruling, nothing to build); an edit whose item was changed becomes a conflict. Row 4 of story 2.4 in `accepted-limits.md` goes: such an edit is ended with "Show what is saved".

**How it can be done with what is there** (read on 2026-12-31). Pointers, not a design.

- A choice is an edit made on the saved version. The queue takes the item as saved (`settleAs` with `theirs`), shows the saved values with the chosen own ones over them (`show`), and lists it as edited; `changeOf` then sends just what differs, by the path of every other edit. Nothing else is needed for lost replies, a lost connection, a full floor, a refusal or a new conflict.
- One method of the queue does it, given the item, the saved version and the own values that were shown, and the names of the values to keep. It answers whether it did, or why not. It calls `drawNow` first, as news does, and then asks: is the item still in Conflict, with no request open, on its way or looked for, and no news waiting; is the saved version the one shown; are the own values those shown; may the person edit; is the item in use. Then all of it in one step. It is called from a press, never from inside a React render or effect.
- A deletion found by a reading has no version. Compare "deleted" with "deleted" there.
- `onTakeIn` replaces the page's object only while that has the values of `before`; so what `show` gives as `before` has to be what the page has at that moment.
- Adding again: the new item goes on the page first and the old one is let go second, in one step for the person, so that a failure in between leaves two and never none. `objectOf` makes the object, `withItem` adds it. The kinds are those that the route lets anyone delete.
- A deletion taken back has `kept`; "Delete it" is the person's deletion anew, on the saved version, and must not be taken for `deletion taken back` again.
- `isMarked` may be set on a conflict from a time without the right to edit; a choice clears it, or `next` passes the item over.
- What was chosen is kept by the panel alone, for each value with the two values it was made between; the queue knows nothing of it.
- "Undo last alignment" goes when a drawing's place is applied (E04-REQ-37), also with one's own.

**The table**, to stand at the head of the module (`conflict.js` or beside it) and to be extended first where it lacks a case. States of one item, with the panel open or not:

| State | Newer news, changed | News, deleted | Own edit | Set to what is saved, or news of just the own values | A press, for the version and values as they are now | A press for others | The role goes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Changed, saved version not known yet | both sides shown | deleted | own value, not known yet | not known yet | none is offered | nothing | no choice, shown on |
| Changed, both known | new saved values; choices between changed values go | deleted; all choices go | new own value; its choice goes | saved, the panel closes | all saved: saved. Else: being saved | nothing; shown as it is | no choice, shown on |
| Deleted by someone else | does not happen: an identifier is not used again; ignored | names who, if that was missing | new own value; stays deleted | the person deletes it too: over | let go: over. Add again: over, and a new item is being saved | nothing | no choice, shown on |
| Deleted by the person, changed by the other | new saved values | over: both deleted it | the item is back on the page, and an edit says that the person wants it: the conflict is then "Changed, both known", with no "Delete it" (corrected 2027-01-01 after the review) | over, only if the item is as saved and the person said "Keep it" | keep: saved. Delete: being deleted | nothing | no choice, shown on |
| Being saved after a choice | waits for the answer, then a new conflict | waits, then deleted | waits, and is sent after it on the version the save made | as for every save | there is no comparison | nothing | as for every save (story 2.3) |

| What else can come | In every state |
| --- | --- |
| A press twice | The second finds no conflict, or another version: nothing |
| The answer to the change is refused as changed or not found | Changed or deleted, with the chosen own values; the saved version not known until the check |
| Refused for another reason | Unsaved with that reason, made on the version that was compared; a newer change makes it a conflict again |
| No answer, a lost connection, an ended session | As for every save; the state stays |
| The panel is closed, or never opened | The state stays |
| A reload | The browser asks; then what is saved |
| The page fails while it shows the result | E05-REQ-06: nothing more is sent |
