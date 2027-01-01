---
tracker_id: "SCRUM-457"
id: 3
type: story
title: "A deleted floor takes nothing with it that someone has not saved"
parent: "epic-buildings-and-floors"
covers: ["E06-REQ-31", "E06-REQ-32", "E06-REQ-33", "E06-REQ-34", "E06-REQ-35", "E06-REQ-36", "E06-REQ-37", "E06-REQ-38", "E06-REQ-39", "E06-REQ-40", "E06-REQ-41", "E06-REQ-42", "E06-REQ-43", "E06-REQ-44", "E06-REQ-45", "E06-REQ-46", "E06-REQ-47", "E06-REQ-48", "E06-REQ-49"]
invariants: ["INV-1", "INV-3", "INV-4", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [2]
refined: true
hitl: false
risk: high
---

# A deleted floor takes nothing with it that someone has not saved

## Description

The change route takes the deletion of a building and a floor. The store judges by what it holds at that moment. No page offers the deletion yet: that is story 4. A program can do it with a token, and so can the tests.

**What goes.** An empty floor, with the place of its drawing and its analysis settings; a building without floors. Never the last floor or the last building.

**What is refused** says why: what the floor or building holds, how many of each, and the first 20 by name.

**On the page of someone else** a deleted floor just goes if nobody there needs it. If it is shown, or holds anything unsaved, it stays, marked Deleted, until that is over. Nothing typed, drawn or dragged is taken away.

## Requirements

- **E06-REQ-31 — An empty floor (parent R24):** WHEN an Editor or a token that may change the project deletes a floor that holds no device, route, wall, obstruction, zone or note, the project's store shall delete the floor with the place of its drawing and its analysis settings, in one step with one change-log entry.
- **E06-REQ-32 — A floor that is used (parent R24):** IF a floor that is to be deleted holds any device, route, wall, obstruction, zone or note, THEN the project's store shall refuse, and answer how many of each kind it holds and the first 20 of them by kind, identifier and name.
- **E06-REQ-33 — A building with floors (parent R24):** IF a building that is to be deleted has a floor, THEN the project's store shall refuse, and answer how many it has and the first 20 by identifier and name.
- **E06-REQ-34 — A building without floors (parent R24):** WHEN an Editor or a token that may change the project deletes a building that has no floor, the project's store shall delete it.
- **E06-REQ-35 — The last one (parent R24):** IF an operation would leave the project without a floor or without a building, THEN the project's store shall refuse it with that reason, whatever the last one holds.
- **E06-REQ-36 — Judged by the store (parent R24):** The project's store shall judge a deletion by what the whole operation leaves in the project at that moment, and never by what a page showed.
- **E06-REQ-37 — Whole or not at all (parent R24):** IF a deletion is refused, THEN the project's store shall leave every record as it was.
- **E06-REQ-38 — Never used again (parent R1):** The project's store shall keep the identifier of every deleted building and floor, and refuse to use it for a new item.
- **E06-REQ-39 — Sent twice (parent R24):** WHEN the same deletion is sent again with its operation identifier, the project's store shall answer its first result.
- **E06-REQ-40 — Too late for the floor (parent R24):** IF an item is added to a floor, or a floor to a building, that has been deleted, THEN the project's store shall refuse it, and the app shall keep it on the page as Unsaved with the reason that its floor or building was deleted.
- **E06-REQ-41 — Who is told (parent R24):** The server shall tell who deleted a building or a floor to signed-in Editors, and to the signed-in person who deleted it, also as a Viewer, and to no one else, and shall send with a check no name of a deleted one.
- **E06-REQ-42 — Goes from the page (parent R1):** WHEN news tells that a floor or a building was deleted, and the page neither shows it nor holds anything unsaved or begun on it, the app shall take it from the page.
- **E06-REQ-43 — Stays while it is needed (parent R1):** WHILE a deleted floor is shown, or the page holds something unsaved or begun on it or in its building, the app shall keep the floor and its building on the page, mark them Deleted, and say who deleted them as far as it is told.
- **E06-REQ-44 — Nothing dropped (parent R1):** The app shall drop no unsaved edit, no addition not yet sent, no open form, no drag and no drawing because its floor or building was deleted.
- **E06-REQ-45 — No part of the project (parent R1):** WHILE a deleted floor stays on the page, the app shall leave it out of every count, schedule, bill of materials, capacity plan, report and project file.
- **E06-REQ-46 — A way out (parent R1):** WHILE a deleted floor or building holds something unsaved, the app shall offer a list of it with Copy, and "Let it all go".
- **E06-REQ-47 — Leaves afterwards (parent R1):** WHEN nothing unsaved or begun is left on a deleted floor and another floor is shown, the app shall take the deleted floor from the page.
- **E06-REQ-48 — Deleted while it is opened (parent R1):** IF the floor that a person chose is found deleted before it is shown, THEN the app shall keep the floor shown and say that the other was deleted.
- **E06-REQ-49 — Its name is free (parent R1):** WHEN a building or a floor is known to be deleted, the app shall let its name be used for another.

The epic says what "loaded", "reading", "check", "news", "in use" and "begun" mean, and has the tables, the rulings and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (not loaded is not empty), INV-3 (nothing unsaved goes unseen), INV-4 (deleted only on purpose and only empty), INV-5 (no more told than before). The invariants of version 6 stories 2.3, 2.4, 2.5 and 2.27 stay in force.
- Must not change: what the store does with every other change; the order and the form of a check's answer, but for the kinds it may say were deleted; that the save queue sends no deletion of a building or a floor; what happens to a deleted wall, route or zone.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E06-REQ-31, 34, 36 | An empty floor; one with a drawing's place and analysis settings; an empty building; a floor and its building in one operation; a floor with its last wall in one operation | Deleted, with one entry of the change log that holds each as it was; the next number of the log | Server test |
| E06-REQ-32, INV-4 | A floor with one device, route, wall, solid obstruction, zone, note, each alone; with 25 devices and 3 walls; an item added after the caller read the floor | Refused; the kinds with their numbers, the first 20 by kind, identifier and name; the added item among them; the floor and every item as before | Server test for each kind, made from the list of kinds so that a new one is tested by itself |
| E06-REQ-33 | A building with one and with 25 floors, empty and not | Refused, with its floors | Server test |
| E06-REQ-35 | The last floor, empty and full; the last two in one operation; the last building; the last floor of one building of two | Refused as the last; refused; refused as the last; deleted | Server test |
| E06-REQ-36, 37 | An old version after a rename; a floor that gets a wall in the same operation; a refused deletion together with a change of a wall | Refused as changed, with the floor as it is; refused; the wall unchanged, no entry in the log | Server test |
| E06-REQ-38 | A new floor, building, wall and device under the identifier of a deleted floor; the drawing's place under it | Refused | Server test |
| E06-REQ-39 | The same request twice; a third time after the floor's name was given to another; another request for the deleted floor | The first answer twice; the same; not found | Server test |
| E06-REQ-40 | A wall, a device, settings on a deleted floor; a floor in a deleted building; the page's addition on its way as the floor goes, and one without an answer | Refused, naming the floor; on the page Unsaved with the line, and not sent again by itself | Server test; unit test for each |
| E06-REQ-39, 40 | An addition is made and its answer lost, or held back; another person then deletes the item, with its floor or before it; the addition is sent again, or its answer comes | The first success, and the item is not added again; it was saved and has been deleted since, and is not listed as refused. Where that answer comes before the news of the deletion, it goes from the page as any item that someone else deleted; where the news comes first, it is listed as "saved, and has been deleted since". A building or a floor of the page's own goes in both cases | Server test; unit test |
| E06-REQ-41, INV-5 | A check and a refusal, as an Editor, a Viewer, the Viewer who was an Editor as they deleted it, a token | Who deleted it to the signed-in Editor and to the person themselves alone; kind, identifier, version and time to the rest; the texts of a refusal as in a reading; no name of the floor in a check | Server test; the tests that go over every route |
| E06-REQ-42 | A floor not loaded, loaded, wanted; a building with it in one answer, in any order of the store's entries | Gone from the list; the floor shown, the focus, the map and the selection as they were | Unit test; browser test at both widths |
| E06-REQ-43, 44, INV-3 | Each row of the epic's table of deletion, for a mouse, a finger and keys: a wall half drawn, a device dragged, a text typed, a note's form, an alignment, the floor's name typed in its form, a new floor typed in its building, an addition not sent, one on its way, one without an answer, an edit of the drawing's place | The floor stays with the line; the work goes on and ends as Unsaved with its reason; nothing is gone without a word | Unit test for each row; browser test for a wall, a drag, a form and a reload's question |
| E06-REQ-45, INV-1 | A deleted floor with unsaved devices stays while the schedule, quantities, capacity, report and project file are opened | None holds it or its items; the number of floors neither | Unit test; browser test for one |
| E06-REQ-46 | Unsaved items on a deleted floor: the panel; Copy; let all go, with the floor shown and not; without the right to edit; while another of them is being drawn | The list as in the save status; copied; all gone from the page and the list, nothing sent; no "Let it all go"; the line what to finish first | Unit test; browser test at both widths, by keyboard |
| E06-REQ-47 | The last unsaved item let go while it is shown; then another floor chosen; one chosen first and the last item let go after | Stays; gone; gone at once | Unit test; browser test |
| E06-REQ-48 | Chosen, its answer held, and deleted; the only loaded floor deleted and no other loaded | The floor shown stays, with the line; the deleted one stays shown until another is loaded | Unit test; browser test for the second |
| E06-REQ-49 | The name of a deleted floor given to another floor, also where the page's own addition or rename of the deleted one had no answer | Taken by the form and saved | Unit test |
| INV-3, INV-4 | The random runs of story 2 with deletions of floors and buildings by either person and by the agent, refused ones and both people's at once | After each step: no floor deleted that held anything; every value typed and not saved is listed or was let go by a press; no item shown as part of a floor not its own; at the end no deleted floor is left that is not shown and has nothing unsaved. Counts of deletions made, refused for each reason, met by a page that showed the floor, and by one with unsaved work on it | Server test with counted outcomes, and faults put in |
|  | Put in once: the deletion judged by the version alone; a new kind left out of what blocks; the floors judged before the items in one answer; a floor taken away while shown; an addition dropped with its floor; a deleted floor counted | A test fails for each | Faults put in, named in the result file |

Verify: With a token, delete an empty floor while a second person has it open and a third has another floor open: on the third page it goes from the list; the second page keeps it, says who deleted it, and lets it go once another floor is chosen. Do it again while the second person draws a wall: the wall can be finished and is listed as not saved, "its floor was deleted". Try to delete a floor with a device: refused, with the device named.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/epic-buildings-and-floors.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-1, FR-42, FR-60, FR-68
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 7.1 Plan workspace (S-03), 8.5 Connection loss and conflicts
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, row "Plan workspace with device inspector" (S-03)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-2, AD-5, AD-6, AD-7, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. A fault deletes a floor that is used, or takes a person's unsaved work from the page with it.
- Separate review: yes, a `bmad-code-review` by a fresh agent, with the epic's table of deletion as its first task. Its second: for each thing that a person can have begun on a floor, by mouse, finger and keys, where is it after the floor was deleted?
- One check beyond the criteria: a script that, for every order of six steps of two people on two floors (add a wall, delete it, delete the floor, add a floor, delete the building, ask for news), compares the store, both pages and the log.
- Words: the lines of the epic's Notes under "Deleted by someone else" and "Panel", but for "Add it again", and the two messages for a program.
- Tests touched: `server-tests/project-changes`, `project-store`, `project-room`, `project-drawn-items`, `project-drawing`, `project-change-log`, `project-news-present`, `project-news-told`, `project-save-names*`, `project-save-news`, `project-save-access`, `put-back*`; `tests/intake`, `take-in`, `colleague-lines`, `refusal-reasons`, `unsaved-text`, `floor-loading`, `every-floor`. After it the tests that go over every route. New: `server-tests/project-place-deletion.test.ts`, `browser-tests/project-deleted-floor.spec.mjs`.
- Older browser tests that it could break: `project-changes` and `project-news-changes` (the list of floors), `others-while-editing`, `project-news-told`, `unsaved-list`, `conflict` (Compare of a name), `view-only` and `every-control` (the new panel's controls).
- Closes in `deferred-work.md`: deletion of buildings and floors in the queue, with `mayHold`; news of their deletion; of what an edit of a deleted one offers, letting it go.

**How it can be done with what is there** (read on 2027-01-01, `site-studio/`). Pointers, not a design.

- `deleteItem` (`shared/savedItems.ts`) is of walls, routes and zones. Buildings and floors get a deletion of their own beside `rename` in `shared/projectItems.ts`, with an identifier and a version. The kinds that `changedItems` and `newsOperation` may call deleted get `building`, `floor`, `placement` and `analysis`.
- What stands in the way: one module of the project room. A kind of `SAVED_KINDS` blocks unless it says that it goes with its floor, as `placement` and `analysis` do. A later story that adds records which are no items adds a question to that module's list, each with how it is called and its first records.
- `ProjectItems.apply` makes the other changes first, then the floors, then the buildings, and judges what is left; the tables refer to one another, so the order matters to the database too. `check` stays first: the version, and "not found".
- The identifiers go into `deleted_items`, whose key has the kind; `uses` looks there. The two settings go in under their own kinds.
- `LoggedChange` gets a building and a floor with nothing after; `changed`, `operationNews` and `news` follow. No column and no table is new, so no conversion of data (AD-20).
- The refusal: a code each for "holds something" and "the last one", beginning with `item_`; what stands in the way goes beside `current`, and through `asTold` in `admittedOp` as that does.
- On the page, `isInUse` is asked of no name today (`App.jsx`). For the news of a deletion of a building or a floor, and for that alone, it answers whether the floor is shown or anything of it is unsaved, typed or open in a form. The news then waits in `newsKept`, `onWaiting` says so to `colleagueLines.js`, and `judgeNews` takes it in when that ends. For a rename nothing changes: the floor that is shown must not be "in use" to a comparison of its name.
- `latestOf` puts buildings first and floors second. Deletions have to go the other way round, after everything else.
- `take` drops what went with its floor, and takes an unsent addition for deleted. Neither may come up now, as such a floor stays; leave both as a net and assert in the random runs that they are not reached with unsaved work.
- `isKept` stays true for both kinds, and its comment says why. `mayHold` answers nothing for an entry that is `isGone`.
- `roomMade` has no limit for names: a deletion of a floor or a building frees room for an addition of either that was refused because the project was full.
- The mark for the whole project (story 2's function) leaves a deleted floor out; it asks the news that waits.
