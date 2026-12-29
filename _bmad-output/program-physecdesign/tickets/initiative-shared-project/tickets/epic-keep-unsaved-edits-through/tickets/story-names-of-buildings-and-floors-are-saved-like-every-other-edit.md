---
tracker_id: "SCRUM-440"
id: 8
type: story
title: "Names of buildings and floors are saved like every other edit"
parent: "epic-keep-unsaved-edits-through"
covers: ["E03-REQ-13", "E03-REQ-41", "E03-REQ-42", "E03-REQ-43", "E03-REQ-44", "E03-REQ-45", "E03-REQ-46", "E03-REQ-47", "E03-REQ-48", "E03-REQ-49", "E03-REQ-50", "E03-REQ-51", "E03-REQ-52", "E03-REQ-53"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [4]
refined: true
hitl: false
risk: high
---

# Names of buildings and floors are saved like every other edit

## Description

In a shared project, Save in the form of a building or a floor closes the form at once. The name is then saved the way walls and devices are, and the form's own way of saving is taken out.

**In the list of floors.** The name shows there at once, marked Saving. The mark goes when it is saved. A new floor shows too, and can be opened once it is saved.

**When it is not saved.** The name stays on the page and in the list of unsaved edits with its reason, where it can be copied. Choosing it opens its form to correct it. A new building or floor that was refused can be removed.

**After lost access.** "Save again" sends names too.

**Less code.** One mechanism saves everything. The browser's own project, without a server, keeps its form as it is.

## Requirements

- **E03-REQ-13 — Save again (parent R26):** WHEN the person may edit again while the page holds edits so marked, the app shall offer "Save again" in the list, which sends them on the versions they were made on. Names of buildings and floors are among them from this story on.
- **E03-REQ-41 — Closed at once (parent R18):** WHEN an Editor saves a name that the form of a building or a floor accepts, the app shall close the form at once and show the name in the list of floors, marked Saving while it is on its way or waits its turn.
- **E03-REQ-42 — One way to save (parent R18):** The app shall save an addition and a rename of a building or a floor by the rules that hold for an edit of any other item.
- **E03-REQ-43 — Refused in the form (parent R29):** IF a name is empty, too long, holds hidden characters, is another's beside it on the page or in the store as the page knows it, would replace someone else's name that the page has shown only since the form was opened, or would be one building or floor more than a project holds, THEN the form shall stay open with the reason and nothing shall be sent.
- **E03-REQ-44 — Refused afterwards (parent R29):** IF the project's store refuses a name, THEN the app shall keep it on the page, marked Unsaved, and in the list of unsaved edits with the reason.
- **E03-REQ-45 — Corrected from its row (parent R29):** WHEN an Editor chooses a building or a floor in the list of unsaved edits, the app shall open its form with the unsaved name in it and the focus in the field.
- **E03-REQ-46 — Saved again in its form (parent R29):** WHEN an Editor saves in its form a name that was refused, or that is marked for lost access, the app shall send it, also when it is unchanged, unless someone else changed or deleted the item.
- **E03-REQ-47 — Opened once it is saved (parent R29):** WHILE the addition of a floor, or of the building it came with, is not saved, the app shall list the floor and offer no way to open it.
- **E03-REQ-48 — A building with its first floor (parent R18):** The app shall send a new building and its first floor as one change and list the two as one unsaved edit.
- **E03-REQ-49 — A floor in a building not saved (parent R29):** WHILE the addition of a building is not saved, the app shall hold a floor added to it as Unsaved and send it once the building is saved.
- **E03-REQ-50 — Shown when nothing else was begun (parent R18):** WHEN an added floor, or an added building's first floor, is saved and the person has begun nothing else since they pressed Add, the app shall open it.
- **E03-REQ-51 — Removed (parent R29):** WHILE the project's store has nothing of an added building or floor and none of its additions may still arrive, the app shall offer an Editor to remove it from the page, for which nothing is sent.
- **E03-REQ-52 — Cancel (parent R29):** WHEN a person cancels the form, the app shall drop what was typed in it and nothing else.
- **E03-REQ-53 — The focus (parent R18):** WHEN the form of a shared project's building or floor closes by Save or Cancel, the app shall put the focus on the button that the form belongs to: the item's rename button, "Add floor" of that building, or "Add building".

The epic says what "unsaved edit" and "unfinished work" mean, and has the rulings and the wording under "Names of buildings and floors" in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (its own account only), INV-2 (not lost in silence), INV-3 (nothing overwritten), INV-5 (true words).
- Must not change: the form, its undo and its floor removal in the browser's own project; the server, its rules for names and its answers; how every other item is sent, held, looked for and told; that a name typed and not yet saved with the form's button is unfinished work, which goes with the form when the role goes; that a shared project has no undo or redo.
- Non-goal: deleting a building or a floor that the store has (story 2.6); showing another person's names without a reload (story 2.4); keeping names for another account (story 5 of this epic).

## Verification

"Unit" is the real queue against a store that does what the server does with names. "Browser" is 1280 and 375 wide where it says so.

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-41, 42 | A rename of a building and of a floor, a new floor, a new building; replies held back, then let go | Each form closed before any reply; the name in the list of floors, Saving there and in the header, counted once; then no mark and the header Saved; one change-log entry each, and a second browser shows the names after a reload | Browser, both widths; axe |
| E03-REQ-41 | Enter twice, and a double click on Add | One floor, one entry | Browser |
| E03-REQ-42, INV-2 | The reply to a rename, to a new floor and to a new building is lost, once after it was made and once before | "May have been saved" and sent again by itself with the same identifier; then Saved, once; no form is needed | Unit; Browser for a new floor |
| E03-REQ-42 | A second name saved while the first is on its way, and while the first, a rename or an addition, has no answer | The last name is saved on the version that the first one made; never a second floor; one row throughout | Unit; Browser for the addition |
| E03-REQ-42 | A request over 24 hours old; the server updating; the session ended; two-step set-up owed; offline; and back | As for a wall, in the same words; the banner while there is no answer; saved by itself afterwards | Unit for each; Browser for the ended session and offline |
| E03-REQ-42, INV-3 | A colleague renamed the floor before the save, and between a lost reply and the reading | "someone else changed this", or "may have been saved, and was changed since"; their name in the store; no later name of that floor sent | Unit; Browser for the first |
| E03-REQ-42, INV-3 | An addition without an answer is found, renamed by a colleague, while its form is open with something typed; then Save, and Save again; in another run Cancel | Their name in the list of floors at once and as the saved name in the form; the first Save refused in the form, nothing sent; the second saved on their version. After Cancel: no row, and a later rename is saved | Unit; Browser |
| E03-REQ-42 | The store answers that the floor, or the new floor's building, is not there | "someone else deleted this"; "its building is no longer in the project"; sent once | Unit |
| E03-REQ-42 | A camera moved, a wall drawn and a placement changed on a floor, one whose name is 80 emoji too | No rename is sent | Unit; Browser reads the change log |
| E03-REQ-42, INV-3 | Two tabs of one person: one floor renamed in both; the same new name added in both | The later rename "someone else changed this"; the later addition "already uses this name"; nothing overwritten | Unit |
| E03-REQ-43 | Empty, 81 characters, only hidden characters; a name another beside it shows; the saved name of one whose rename is not saved, or may have been; the same name in another building; the 101st building, the 251st floor, and a building when there are 250 floors; the outdated saved name of a floor that someone else was found to have renamed | The form open with its reason and the text in it, no request; the other building's floor and the outdated name accepted | Unit; Browser for the first four and the saved name |
| E03-REQ-44 | A name that a colleague's floor took meanwhile, for a rename and for an addition | The form closed; the name in the list of floors marked Unsaved; "Unsaved 1"; its row with kind, building, saved name and reason; Copy gives the name; a screen reader is told once | Browser, both widths; axe |
| E03-REQ-45, 46 | The row of a refused rename, and of a refused new floor, chosen; the name corrected and saved; in another run saved unchanged after the colleague's floor was renamed | The form with the name in it and, for the rename, the saved name beside it; the focus in the field; then Saved, under the same identifier | Browser, both widths |
| E03-REQ-45 | The row chosen by a Viewer; the row chosen while a wall is being drawn | The list of floors, no form; the wall's drawing goes on and the floor shown stays | Browser |
| E03-REQ-44 | The saved name typed back over a refused one | Nothing sent; the row goes; Saved | Unit |
| E03-REQ-47, INV-5 | A new floor on its way, unanswered, refused and held; its button, its row in the list of unsaved edits, and every other control that opens a floor | None opens it; it says that it can be opened once it is saved, to a screen reader too; once saved it opens | Browser |
| E03-REQ-48 | A new building: on its way, refused, unanswered and found; renamed before it is saved | One request with both, one row, the header counts one; its first floor listed, with no rename until the building is saved; both saved or neither | Unit; Browser |
| E03-REQ-48 | A new building without an answer is found without its first floor | The building is saved; the floor goes from the page and nothing is sent for it | Unit |
| E03-REQ-48, INV-3 | A new building without an answer is found, its first floor renamed by a colleague | Their name is shown; a later rename goes on that version | Unit |
| E03-REQ-49 | A floor added to a building that is on its way, and to one that was refused and then corrected; two floors | "Waiting for ‹building› to be saved."; then the building first and the floors after it, once each | Unit; Browser |
| E03-REQ-50 | A new floor's save held back: nothing done meanwhile; a tool chosen, a camera dragged, another floor opened, a form begun, one in the list of floors too | Opened; in each other case the page stays as it is and says that the floor was added | Browser, the cases of "Slow save" |
| E03-REQ-51 | A refused new floor removed; a refused new building with a floor waiting in it; one never sent, after access came back | Gone from the page, the list and the count; nothing sent; no Remove at a saved one, one on its way, one that may have been saved, or a refused one of which an earlier addition may still arrive | Unit; Browser |
| E03-REQ-52 | Cancel, and Escape, in a form opened from a refused name's row, with another name typed; in one of an item whose save is under way | The refused name stays with its row; the save goes on | Unit; Browser |
| E03-REQ-53 | Save and Cancel for a rename, a new floor, a new building, and from a row | The focus as required, never on the page itself; a refusal that comes later does not move it | Browser |
| E03-REQ-13, 11, 12 | A rename, a new building and a floor in it, unsaved, in a run each as the person is made a Viewer, removed, deactivated; then the role back | All marked and none sent by itself; copied, in the dialog of a deactivated person too; after "Save again" each saved once, the building before its floor, on the version it was made on | Unit; Browser, by a real change of the membership |
| E03-REQ-13, INV-3 | The same with the floor renamed, or its new name taken, by a colleague meanwhile | "someone else changed this"; "already uses this name"; theirs in the store | Unit |
| E03-REQ-12, 46 | The role back, and one of two marked names saved unchanged in its form | That one Saved; the other still waits | Unit |
| INV-1 | Names unsaved, and another member signs in in the dialog | Nothing of the names on the other's page, and none in the store | Browser |
| INV-2 | A name Saving or Unsaved, then a reload and Sign out; with another name typed in the open form too | Asked each time, the name counted once, the typed one as unfinished work | Unit; Browser |
| INV-2, INV-3, INV-5 | Random runs: two tabs, renames and additions, a colleague's renames, lost and late replies, Save again, corrections, removals, a role that goes and comes and is learned late | See "What the random runs hold" in the Notes | Unit, 300 runs kept, at least 10,000 made once |
| Must not change | The browser's own project: rename, add, undo, remove a floor | As before | The present tests, unchanged |
| Less code | `createItemSaver` and what only it used | Not in `src/`, and `src/` has fewer lines than before the story | Read; `git diff --stat` |

Verify: Rename a floor and add another: both forms close at once and the names are saved. With a colleague's floor "Level 3" added since this page was opened, add "Level 3": it stays in the list as not saved, and choosing it opens its form, where another name saves it.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md, sections Requirements, Boundaries and Notes ("Names of buildings and floors")
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md, section Requirements (the rules for an edit of any item)
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/epic-open-a-project-as-a-member.md, section Requirements (E01-REQ-13, 16, 17, 23, 29, 30: names on the server)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-12)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. It replaces a mechanism that is just finished. A fault loses a name, makes a floor twice, or writes over a colleague's name; and one in the queue would touch every other item too.
- Extra check for a high-risk story: the random runs once against the server's own `ProjectItems.apply` in place of the test's store; and the change log read after each browser run, with no entry that nobody pressed for.
- Built in one go, in three commits that can be reviewed one by one: the queue and its unit tests; the form, the list and the page, with the old saver out; the browser tests. No state in between is merged.

**For the queue** (`src/sync/saveQueue.js`, `itemKinds.js`)

- Two new kinds in `ITEM_KINDS`, `building` and `floor`, whose one changed value is the name. Give the queue no rule for names that another kind could not use: if one seems needed, look again.
- The change route takes `rename` with `name`, not `change` with `values`, an addition without `values`, and answers `buildings` and `floors` beside `items`; so does a reading. Translate both at one place, where `createItemQueue` sends and reads, so that the queue sees one shape. `settle`, `leftOpen`, `decide` and `whatBecame` ask for `add`, `change` and `delete` by name.
- A floor's object on the page is made anew by every edit on that floor. The object given to the queue must be the same one as long as the name is (as `settingsOf` and `placementOf` do), or each wall drawn would look like an edit of the name.
- A floor that is missing from the page is never a deletion to send: the server has none for it. Only one the store has nothing of can go. `isUnsent` also answers yes for a refused item with an earlier addition left open (`openAdditions`); for these kinds that must be no, or a removed floor could still arrive.
- A new building's entry carries its first floor. The floor's own entry begins, held as the store answered it, when the building is saved or found, and the page shows the floor's name as the store answered it from that moment.
- `names` answers devices only, and `awaited` looks for devices. Let it answer items of any kind, so that a new floor names its building.
- A save of an unchanged name from the form (E03-REQ-46) is not seen by `take`, which compares values, and `isRefused` would hold it. The queue needs to be told of that press for that item.
- `isInUse` does not answer for the form of a building or a floor: it would leave the item stuck as someone else's change though nothing was saved in the form. The store's name is taken in, and the form compares: it knows the name that the page showed as it was opened, and refuses a Save once when the page shows another by then.
- For E03-REQ-43 the queue answers which names the store has for an item, or may come to have: what it holds, what is on its way or without an answer.
- `refusalReason` needs `item_name_taken`, `item_limit` for these kinds (the refusal does not say which of the two limits it was) and `item_not_found` of a new floor's building.

**For the page**

- `FloorManager.jsx` serves both projects. In a shared one Save hands the name over and closes; nothing in it waits, so `openReason`, `onRefused`, `onEditorClosed`, `onEditorDiscarded`, the standing refusal and `reveal.form` have no use left. `createSaver`, `formRows`, `lookedFor`, `saidInList`, the `formRows` of `wouldBeLost`, `named` in the rows, `accessInForm`, `earlierUnconfirmed` and `mayBeInForm` go with them.
- `saveAdded` in `App.jsx` compares what was begun since the press, and leaves out a field in the list of floors, as the form stayed open. A form opened there since the press now counts as begun. The rest stays, waiting for the queue's word that the item is saved in place of the saver's promise. Only the last addition may open.
- `goToUnsaved` opens the row's floor today and so ends a drawing under way. For a building or a floor it opens the list of floors alone.
- `normalizeProject` throws for more than 100 buildings or 250 floors, and the report and the exported file run through it. That is why the form checks the limits.
- `serverClock`, `changeOutcome` and `SHARED_NAME_RULES` stay.
- README, "Choose the status in the header": its sentence on a building or a floor without an answer becomes untrue and changes here. The manual changes in story 7.
- `editing-controls.mjs` and `every-control.spec.mjs` need Remove, which saves nothing.
- With the result file: close row 2 of story 2.1 in `accepted-limits.md`, bring the second entry of "its fourth story" in `deferred-work.md` up to date, and say there what stories 2.4 (others' floors and names have to be taken in), 2.5 (a name can be a conflict) and 2.6 (deletion; a building found without its first floor) have to know.

**What the random runs hold**

- No request goes for a marked name without "Save again" or its form's Save. No name goes that nobody saved.
- One press makes at most one building or floor, whatever was lost, repeated or renamed after it.
- Every name saved in a form is in the store, was there and has been renamed by the colleague since, was replaced by a later one of the person's for the same item, was removed by the person, or is listed with a reason.
- No name of the colleague's is written over that the page had not shown.
- "not saved:" is never said of a name whose latest sending the store made.
- At the end, with everything answered, nothing is Saving.

**Present tests**

Live on, as promises, with the queue in the saver's place:

- `project-save-access.test.ts`: held and listed when the role goes, for a rename, an addition, a removed member and one still asking for the time; not sent when it comes back; two names of one floor asked for one after the other, with readings answered in the other order; the same name asked for again; a name typed over a rename without an answer goes on the version that one made; over an addition that was made it makes no second floor, also when that rename is refused; a held name stays as another item is saved; an open request for the item means that the name it had is not "nothing to save"; "may have been saved" while the server updates, for a removed member and for a project that cannot be read; a building whose floor is gone. The random run, with its two tabs, its colleague and its late role, is rewritten for the promises above. All tests of the other items stay as they are.
- `project-changes-client.test.ts`: someone else's name shown first and not written over; what is sent; what a reply means; the same request after a lost reply; a rename and never a second addition; too old to be sent again; whose reading it is; the clock; the most a project holds; the rules for names.
- Browser: `project-changes` (all but "Cancel after a lost change"), `access-lost` ("A floor's name refused as the role goes"), `connection` ("The browser says it is online", "two-step set-up"), `copying` (the floor's name without an answer), `leaving` (the floor's new name without an answer, and the two on a floor's name refused), `save-settles` (a floor's lost answer), `unsaved-list` ("The role goes while a height alone is half typed": the floor's name is now told like any other edit), `view-only` ("Refused save", "Lost reply, then a Viewer"). Where they expect the open form, they expect the list.

Go with the mechanism:

- The keys and records of forms; a form that is not offered while its request has no answer; `reopen`, and Cancel that gives up a held name ("A form opened with a held name and cancelled"); a held name given back when a later one in its place is refused, as the later one now stays itself; a closed form that is looked for and never sent again (E01-REQ-55), with its waits and lines; a name found not made that leaves the list (also in `leaving`, "A closed form's rename found not made"); a further rename, without a reload, of an item whose rename was refused or overtaken by someone else's (as for a wall, until story 2.5); "Save again in its form to check"; "an earlier name has not been confirmed yet"; "Role read for a closed form".
