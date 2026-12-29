---
tracker_id: "SCRUM-442"
id: 2
type: story
title: "A colleague's changes appear and never replace an edit"
parent: "epic-see-other-people-s-changes"
covers: ["E04-REQ-15", "E04-REQ-16", "E04-REQ-17", "E04-REQ-18", "E04-REQ-19", "E04-REQ-20", "E04-REQ-21", "E04-REQ-22", "E04-REQ-23", "E04-REQ-24", "E04-REQ-25", "E04-REQ-26", "E04-REQ-27", "E04-REQ-28"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [1]
refined: true
hitl: false
risk: high
---

# A colleague's changes appear and never replace an edit

## Description

What a colleague saves is on the page a few seconds later, without a reload: devices, walls, routes, zones, notes, settings, the place of a drawing, and the names of buildings and floors.

**One way in.** Every change of someone else comes to the page by one path, through the save queue, which knows what the person has edited, what is on its way and what had no answer. For each item it decides one of these: ignore it, show it, keep it for later, or keep the person's edit and mark it as not saved.

**What the person works on stays.** News of an item in use waits until they are done. An edit not yet saved is neither replaced nor sent over the colleague's change.

**Nothing jumps.** The map, the floor shown, the selection and the focus stay where they were.

## Requirements

- **E04-REQ-15 — Seen within 5 seconds (parent R2):** WHEN a change of any kind of item is saved in one browser, another browser that shows the project shall show it within 5 seconds, without a reload.
- **E04-REQ-16 — New and deleted items (parent R2):** WHEN news is of an item that the page does not have, or that an item was deleted, the app shall add the item to the end of its list, or take it away.
- **E04-REQ-17 — After an absence (parent R2):** WHEN a page was hidden or without a network, or a member opens the project after being away, the app shall show the project's present saved state, however many changes were made meanwhile.
- **E04-REQ-18 — Once and in order (parent R2):** IF news is of a version that the page already knows or has gone past, THEN the app shall ignore it.
- **E04-REQ-19 — Being saved (parent R27):** WHILE a request of the page for the item is on its way or is being looked for in the project, the app shall keep the news and judge it after that answer.
- **E04-REQ-20 — Sent without an answer (parent R27):** WHEN news is of an item whose save had no answer, the app shall decide from it, as from a reading of the project, whether that save was made.
- **E04-REQ-21 — Not saved yet (parent R27):** WHEN news is of an item with an edit that waits, was refused or lost its access, the app shall keep the person's value on the page, mark it "not saved" with the reason that the item was changed or deleted, and send nothing more of it.
- **E04-REQ-22 — The same value (parent R27):** WHEN the news makes the item just as the person's unsaved edit has it, the app shall take the edit as saved.
- **E04-REQ-23 — An own addition that arrives late (parent R27):** WHEN news shows an item whose addition the page had no answer for or was refused, the app shall count it as saved, and show it again where the person has deleted it since.
- **E04-REQ-24 — In use (parent R27):** WHILE an item is in use, the app shall keep the news of it back.
- **E04-REQ-25 — No longer in use (parent R27):** WHEN the use ends, the app shall show the news if nothing was edited, and treat the edit by E04-REQ-21 if something was.
- **E04-REQ-26 — Numbers of devices (parent R2):** WHEN news brings a device, the app shall show it under the server's label and give a provisional number that is now taken another one.
- **E04-REQ-27 — A drawing's place (parent R2):** WHEN news moves a floor's drawing, the app shall keep the drawing's image if the placement still names its file, and otherwise say that the drawing is missing.
- **E04-REQ-28 — Nothing else moves (parent R27):** WHEN news is taken in, the app shall leave the floor shown, the map's place and zoom, the selection of an item still there, the focus, an open window, and every item the news is not of, as they were.

The epic says what "check", "news" and "in use" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (my input stays), INV-2 (nothing overwritten), INV-3 (the same picture), INV-4 (only for this account, and no use). INV-1 to INV-5 of version 6 story 2.3 stay in force.
- Must not change: what is sent for an edit when nobody else is at work, request for request; what a reading decides about an open request (`whatBecame`); the form of kept edits; the browser's own project.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-15, 16, INV-3 | For each kind: one added, one changed, and one deleted where the store allows it, by a person and by an agent, seen by an Editor and by a Viewer | On the other page within 5 seconds, equal to what a new opening shows, with nothing listed as unsaved and nothing sent | Unit test for each kind; browser test for a device, wall, route, zone, note, settings, 1280 and 375 wide |
| E04-REQ-16 | A new building with its floor, a new floor, two names; a device on that new floor in the next operation; a route and the device it joins in one operation | In the list at the end, openable, never sent as the page's own; the device on it; the route drawn | Unit test; browser test |
| E04-REQ-17 | A page hidden, or without a network, while 250 operations are saved, one item changed 20 times and one added and deleted again; an opening after the same | The state of the store after the last part; the item at its last value; nothing of the one deleted | Server test with the page's modules; browser test with fewer |
| E04-REQ-18 | The same answer taken in twice; an answer with a version below the page's; news of the page's own save before and after its reply; news of an item the person has deleted, saved, from before that deletion | No change on the page and none sent | Unit test for each |
| E04-REQ-19 | News comes while a save of the item is on its way, and that is then saved, refused as changed, refused for its value, or lost; the same while the queue reads the project for it | Judged after it: ignored or shown; listed as changed; listed with the later reason; decided as a reading decides. No failure where the news settled what the reading was for | Unit test for each |
| E04-REQ-20, INV-2 | A save without an answer that was made; that was not made and someone else changed the item; made and changed since; a deletion without an answer | Saved, once; listed as changed; may have been saved and changed since; deleted, or taken back | Unit test; browser test for the first two |
| E04-REQ-21, INV-1, INV-2 | News of a changed and of a deleted item with an edit that waits behind another, one refused for its value, one marked for lost access, a deletion that waits, and one edit that touches another value than the news | The person's value on the page, listed as changed or deleted, with Copy; nothing sent, also by "Save again"; the deleted item is back; the colleague's value in the store | Unit test for each; browser test for two |
| E04-REQ-21 | Later news of the same item: changed again, then deleted | Still the person's value; the reason follows; the last values and person are kept beside it | Unit test |
| E04-REQ-21, 22 | Both people add the first analysis settings of a floor; with other values and with the same | The later is listed as changed; taken as saved | Unit test |
| E04-REQ-22 | Both type the same height; both delete the same wall | Nothing listed; one entry for each operation that was applied | Unit test; browser test |
| E04-REQ-23, INV-5 | An addition without an answer, or refused because the floor was full, arrives late; the same after the person has deleted it on the page | Shown and Saved, once; back on the page and in the store, with nothing listed | Unit test; server test with a held request |
| E04-REQ-24, 25, INV-1 | News of an item with a half-typed text, a changed note form, a handle held, its outline being drawn again, its drawing being aligned; then each dropped, and each finished | The input as it was; the news shown a moment after it is dropped; finished: the edit listed as changed and the colleague's value in the store | Unit test for each; browser test for the text and the note |
| E04-REQ-24 | The browser never says that a drag ended, as the window lost the focus | The news is shown at the next answer after the hold is known to be over | Unit test |
| E04-REQ-26 | A colleague places a camera while the person's own new camera has the same provisional number and no answer | Theirs has the server's number, the person's another one; no two alike, and both final once saved | Unit test; browser test |
| E04-REQ-27 | Someone else moves the drawing whose image is on the page; replaces it by another file; places the first drawing of the floor | The image moves; "placed on this floor, but the drawing is not saved yet"; the same line | Browser test, 1280 and 375 wide |
| E04-REQ-28 | News of 20 items while another item is selected, a window is open, the map is moved, or a field of another item has the focus | Selection, window, map place, focus and typed text as before; a floor the person looks at is not left | Browser test, 1280 and 375 wide |
| E04-REQ-15 to 28 | Random runs with the real project store: two people and an agent, every kind of item, edits, deletions, uses begun and ended, lost, late and doubled replies, checks, hidden pages, roles taken and given | At the end and with nothing open: every page equals the store or lists what differs; no version written over unseen; no edit gone without a reason; nothing made twice. Counts: each cell of the table and each kind of item met | Server test with counted outcomes, and faults put in |

Verify: In two browsers on one project, add a camera, move a wall and rename a floor in the first: the second shows all three within 5 seconds. With the second browser's network off, edit that wall in both and turn it on again: the first person's wall is in the store, the second person's edit is listed as not saved.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-6, AD-7)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. It is the one place where another person's data and this person's edits meet. A fault writes over a colleague's work, drops an edit, or shows something as saved that is not.
- Separate review: yes. Data could be lost or overwritten. The table below is reviewed first: what comes late, twice or never, what the person sees in each cell, and whether each state can be left (`REVIEW.md`, last question).
- Extra check for a high-risk story: two people at one floor for ten minutes with the running app, one at 375 wide, with the network of one cut now and then; afterwards both pages, a new opening and the change log are compared and the result written down.
- Closes in `deferred-work.md` the entries of 2.4 on one way in for others' changes, on `known` of the queue, on buildings, floors and names, and on the two exceptions to the save status; of "Others' changes, left from story 2.2" the parts on items not looked at, items only the store has, and placements. Closes row 12 of story 2.3 in `accepted-limits.md`.
- The table of the intake, a module without React (suggested `src/sync/intake.js`), one pure function from an item's state and its news to what is done; the first row that fits is taken. The queue has one method that takes the operations of an answer (suggested `takeNews`) and never goes on by itself, and `onTakeIn` tells the page:

| The item on this page | Changed or added by the news | Deleted by the news |
| --- | --- | --- |
| At this version or a later one; or its deletion is saved | nothing | nothing |
| A request for it is on its way, or being looked for in the project | kept; judged after the answer, the latest alone | the same |
| Its request had no answer | decided as by a reading (`decide`, `whatBecame`) | the same |
| The store had nothing of it, and it has an addition of the page's not saved | as a reading that finds it (`meet`): saved, or changed by someone else | the addition was made and is deleted: listed as saved and deleted since |
| Deleted on this page, and its addition may still arrive | shown again, as saved | nothing |
| Edited, waiting, refused or marked, and the news makes it as the edit has it | saved | saved, where the edit is a deletion |
| Edited, waiting, refused or marked | listed as changed; the news kept beside it | listed as deleted; the news kept beside it |
| Listed as changed or deleted already | the news kept beside it takes the place of the earlier; saved if it is as the edit has it | the same |
| In use, not a name | kept until the use ends | the same |
| None of these: not on the page | added at the end of its list | nothing |
| None of these | shown | taken away |

- Late: the first two rows. Twice: the first row. Never: an answer to the page's own request is brought to an end by the queue (15 seconds, then "no answer"); a use whose end is not heard is asked for again at each check.
- News of one answer is taken in at once, operations in order, so that a route never comes before its device. The page and the queue change in one step, as `onTakeIn` with `coming` does today; an edit made between the two makes the item "changed", as there.
- What the queue gives others rests on the news: `known`, `saved`, `mayHold` and `stored` answer the last values heard of, also those kept beside an item; `saved` answers null while news waits.
- A reading of the project that the queue made before the news came may answer after it. It decides only items whose request is still open, and never takes an item to a lower version. Today `decide` expects an open request and would fail where the news has settled it.
- When a use ends, nothing may tell the queue (a text dropped, a drag back to its place). Ask again after each drawing of the page while something is kept, and at each check.
- A building's or floor's object must be the one `namesIn` answers, and one taken in goes through `withTakenIn`. A new floor needs a blank plan, as `withAdded` gives it. The page's own floor that is not saved stays listed; its place in the list does not matter.
- A deletion by someone else is possible today for obstructions, routes and zones alone. Write the row for every kind all the same.
- The map does not draw again while a pointer is held on it (`press` in `MapCanvas.jsx`), so a drag of another item is not cut off. In `dragend` the hold is given up just before the edit is made: judge kept news in a later step, not in between.
- `useProjectHistory` takes news as `saved`, which is no edit and is admitted for a Viewer.
- Refactor nothing else in `saveQueue.js`. Proof for "must not change": the requests, rows and entries of the present random runs on the same seeds, with no news.
- Tests that matter: new `tests/intake.test.mjs`, `server-tests/project-intake.test.ts`, `server-tests/project-intake-random.test.ts` (as `put-back-random.test.ts` is made) and `browser-tests/others-changes.spec.mjs`; `server-tests/project-save-*.test.ts`, `put-back*.test.ts`, `project-changes-client.test.ts`; `tests/shared-project.test.mjs`; browser: `save-settles`, `unsaved-list`, `shared-project`, `project-drawing`, `view-only`.
- Left for story 3: telling, touch and the map's tools in every way, the number field, "Undo last alignment". Not merged without it.
