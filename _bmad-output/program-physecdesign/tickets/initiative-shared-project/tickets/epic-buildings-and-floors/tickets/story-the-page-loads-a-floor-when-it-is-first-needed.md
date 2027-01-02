---
tracker_id: "SCRUM-456"
id: 2
type: story
title: "The page loads a floor when it is first needed"
parent: "epic-buildings-and-floors"
covers: ["E06-REQ-10", "E06-REQ-11", "E06-REQ-12", "E06-REQ-13", "E06-REQ-14", "E06-REQ-15", "E06-REQ-16", "E06-REQ-17", "E06-REQ-18", "E06-REQ-19", "E06-REQ-20", "E06-REQ-21", "E06-REQ-22", "E06-REQ-23", "E06-REQ-24", "E06-REQ-25", "E06-REQ-26", "E06-REQ-27", "E06-REQ-28", "E06-REQ-29", "E06-REQ-30"]
invariants: ["INV-1", "INV-2", "INV-3"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [1]
refined: true
hitl: false
risk: high
---

# The page loads a floor when it is first needed

## Description

The page now opens with the first floor alone. Another floor is read when a person chooses it, and is then kept.

**Nothing looks empty that is not.** A floor that is not loaded says so in the list. The schedule, the bill of materials, the capacity plan, the report of all floors and the project file wait until every floor is there.

**The floor shown stays** until the chosen one is whole. Who begins something meanwhile is not taken away from it.

**Changes by others** come as before. The page asks either what changed or for a floor, one at a time, so nothing falls between the two.

## Requirements

- **E06-REQ-10 — Opened with one floor (parent R1):** WHEN a person opens a project, the app shall read the list of buildings and floors and the content of the floor that it shows, and of no other.
- **E06-REQ-11 — Read when first opened (parent R1):** WHEN a person chooses a floor that is not loaded, the app shall read it and show it once its content is there.
- **E06-REQ-12 — The floor shown stays (parent R1):** WHILE the chosen floor is being read, the app shall keep the floor shown as it is, and say at the chosen floor and above the map which floor is being opened.
- **E06-REQ-13 — Not taken away (parent R1):** IF the person has begun something on the floor shown since they chose another, THEN the app shall not change the floor when the other is loaded, and say that it can be opened.
- **E06-REQ-14 — The last choice counts (parent R1):** WHEN a person chooses another floor while one is being read for an earlier choice, the app shall read and open only the one chosen last.
- **E06-REQ-15 — Kept (parent R1):** The app shall keep the content of a loaded floor for as long as the page is open.
- **E06-REQ-16 — Not loaded is said (parent R1):** WHILE a floor is not loaded, the app shall say so at the floor, and say nothing of its drawing, walls or obstructions there.
- **E06-REQ-17 — How many devices (parent R1):** WHILE a floor is not loaded, the app shall show the number of its devices only as long as no news of a device on it has come since the server told that number.
- **E06-REQ-18 — What needs every floor (parent R1):** WHEN a person opens the project schedule, the bill of materials or the capacity plan, or makes a report of all floors or a project file, the app shall first read every floor that is not loaded, and show or make nothing of it before all are there.
- **E06-REQ-19 — One request at a time (parent R1):** The app shall have either a check or a reading of a floor for the page under way, and never both.
- **E06-REQ-20 — News for a floor that is not loaded (parent R1):** WHEN news is of an item on a floor that is not loaded, the app shall put nothing of it on the page, and the floor shall stay not loaded.
- **E06-REQ-21 — News after a reading (parent R1):** WHEN a floor's content was taken in, the app shall go on asking for changes from the number that it had before that reading.
- **E06-REQ-22 — Nothing edited by loading (parent R1):** WHEN the app takes a floor's content in, the app shall show it in the same step, and count none of it as an edit or a deletion.
- **E06-REQ-23 — A new floor (parent R1):** WHEN news tells of a floor that the page does not have, the app shall show it as loaded, with what the same answer holds of it.
- **E06-REQ-24 — Who is asked for (parent R1):** WHEN the answer to a reading of a floor says that the role, the membership, the session or the account is another, the app shall do as after a check that says so.
- **E06-REQ-25 — No answer (parent R1):** WHEN a reading of a floor gets no answer, the app shall keep the floor as not loaded, say that the page is not connected, and read it again after the waits of a check.
- **E06-REQ-26 — An answer it cannot use (parent R1):** IF four readings of one floor in a row are answered with something the page cannot use, THEN the app shall stop reading it, and say at what was waiting for it that the floor cannot be loaded.
- **E06-REQ-27 — Kept edits on other floors (parent R1):** WHEN a person chooses "Put back", the app shall first read the floors of those kept edits that are in the project and not loaded, and judge no edit whose floor is not loaded.
- **E06-REQ-28 — A number that is a guess (parent R1):** WHERE a new device has no number from the server yet, the app shall work its guess out from the devices that it knows, mark it provisional, and show the server's number once it has come.
- **E06-REQ-29 — Each floor its own (parent R1):** WHEN a person goes from one floor to another, the app shall show that floor's own drawing placement, devices, routes, obstructions, zones, notes, analysis settings and results, and none of another floor.
- **E06-REQ-30 — Without a server (parent R1):** WHERE the app runs without a server, the app shall have every floor loaded from the start, and work as before.

The epic says what "loaded", "reading", "check", "news", "in use" and "begun" mean, and has the tables, the rulings and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (not loaded is not empty), INV-2 (each on its own floor), INV-3 (nothing unsaved goes unseen). The invariants of version 6 stories 2.3, 2.4, 2.5 and 2.27 stay in force.
- Must not change: what the save queue sends, request for request, for a page on which every floor is loaded; what `intake.js` decides of an item on a loaded floor; the checks' cadence while no floor is read.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E06-REQ-10, 16, 17 | A project of three floors at 1280 and 375; then news of a wall, and of a device, on the second | One reading, of the first floor; the other rows "Not opened yet · ‹n› devices" and no word of a drawing; after the device's news no number | Unit test; browser test |
| E06-REQ-11, 12, 15 | Choose the second floor, its answer held; the same again after it was open once | The first stays, with "Opening…" at the row and the line above the map, told once to a screen reader; then the second at its place on the map; no second reading | Browser test, by keyboard too |
| E06-REQ-13 | While it is read: a wall begun, a text typed, a device dragged, a note's form changed, the map moved | Not taken away, and the line that it can be opened; for the last, opened | Unit test for each; browser test for the wall |
| E06-REQ-14 | Two floors chosen quickly, the answer of the first late; the same the other way round | The one chosen last is shown; the first is not loaded | Unit test; browser test |
| E06-REQ-18, INV-1 | Each of the five, with two floors not loaded; the second reading without an answer; the window closed meanwhile; opened again | Nothing of it before all are there; the count; then whole: totals, search and files hold an item of every floor; nothing exported from a part | Unit test for each; browser test for each, at both widths |
| E06-REQ-19 to 21 | Every cell of the epic's table of a floor's states | As the table says; never two requests out | Unit test for each cell, in a module without React |
| E06-REQ-20, 21 | On a floor that is not loaded, being chosen, being read and just loaded, a colleague adds, changes, deletes, and adds and deletes an item; a check's long answer with a reading between its parts | After the next check the floor is as the store has it; nothing is shown that was deleted | Server test with the real store; browser test for the first three |
| E06-REQ-22, INV-3 | A floor with an item of each kind is loaded while an edit waits on another | No request, no item in the list of unsaved edits, no deletion; the edit goes as it would have | Unit test; browser test |
| E06-REQ-23 | A colleague adds a building, and a wall on its floor, in one answer and in two | Loaded, with the wall, and no reading | Server test |
| E06-REQ-24 | The reading names another account, an ended session, a deactivated account, the role of a Viewer, no such project | As after a check that says so | Unit test for each; browser test for the ended session and the Viewer |
| E06-REQ-25, 26 | No answer, then one; four that cannot be used; the row pressed again; the page hidden, and covered by a dialog | The table's waits and lines; the checks go on between; read again | Unit test; browser test for no answer |
| E06-REQ-27, INV-1 | Kept edits on a floor that is loaded, not loaded, not to be loaded, and no longer in the project | Put back; read first and then put back; left with its reason; left in the offer as today. None is called deleted or saved because its floor was not there | Unit test; the random runs of putting back; browser test for the second |
| E06-REQ-28 | A camera placed on the first floor where the second has C-01 to C-05 | A provisional number, then the server's, without a word of an edit | Unit test; browser test |
| E06-REQ-29, INV-2 | Three floors, each with every kind of item and coverage shown; from one to the next and back, the first time and later | Each has its own, and no result of the one before | Browser test |
| E06-REQ-30 | The package with no server, with several floors: every window, revisions, undo, export and import | As before | Unit test; the Sites build and its tests |
| E06-REQ-15, 20 to 23, 27 | Random runs with the real project store: two people and an agent, 4 floors, every kind of item, edits, deletions, floors chosen and given up, windows that need all, lost and late replies, checks in parts, roles, hiding; each accepted write is judged value by value: what it replaces was shown to that person or was their own | After each step: no item on a floor that the store does not have it on, no deletion that nobody made, no request for an item on a floor not loaded; at the end, with every floor opened, both pages are as the store. Counts at least, each above zero and written down: floors loaded before, between and after changes of them; readings given up; readings between two parts; news dropped; each kind | Server test with counted outcomes, and faults put in |
|  | Put in once: news kept as if the floor were whole; the page's number moved by a reading; a check beside a reading; a floor that is not loaded given empty lists; an answer taken for another floor; a window that shows what there is | A test fails for each | Faults put in, named in the result file |

Verify: Open a project with three floors, each with devices: two rows read "Not opened yet" with their number of devices. Have a colleague add a camera on the second floor, then open it: the camera is there. Cut the network and choose the third floor, which is not open: the floor shown stays, and the page says that it is not connected. Connect again. Open the bill of materials: "Loading every floor" is shown and then the quantities of all three.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/epic-buildings-and-floors.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-1, FR-42, FR-60, FR-68
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 7.1 Plan workspace (S-03), 8.5 Connection loss and conflicts
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, row "Plan workspace with device inspector" (S-03)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-2, AD-5, AD-6, AD-7, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high, the highest of the epic. A fault here loses a colleague's change, sends a deletion that nobody made, or puts out a bill of materials without a floor.
- Separate review: yes, a `bmad-code-review` by a fresh agent, with the epic's table of a floor's states as its first task. Its second: go over every use of `project.floors` and say what it does with a floor that is not loaded.
- One check beyond the criteria: two people for ten minutes in a project of ten floors, one at 375 wide, with the network of one cut now and then; afterwards both pages, with every floor opened, a new opening and the store are compared.
- Words: the lines of the epic's Notes under "List of floors", "Windows and files" and "Put back".
- Tests touched: `server-tests/news-runs.ts` with `project-news-random*`, `project-news*`, `project-save-*`, `project-changes-client`, `put-back*`, `project-kept-random`; `tests/news-checks`, `intake`, `take-in`, `put-back`, `kept-offer`, `shared-project`, `device-labels`, `materials`, `capacity`, `project-model`. New: `tests/floor-loading.test.mjs`, `tests/every-floor.test.mjs`, `server-tests/project-floors-random.test.ts`, `browser-tests/project-floors.spec.mjs`.
- Older browser tests that it could break: those that open a project with a second floor and read its row, its items or a total without opening it: `project-devices`, `project-drawn`, `project-drawing`, `project-changes`, `project-capacity`, `save-state`, `unsaved-list`, `put-back`, `view-only`, `shared-project`, `project-news-changes`, `conflict`, `every-control` with `editing-controls.mjs` (the names of the floors' rows). A test that holds the checks off (`withoutChecks`) must let a floor's reading through. To find those that rest on speed: put a second into the reading, in a build that is never committed.
- Closes in `deferred-work.md`: the project that may be too large; of kept edits that name floors, those not loaded; of the news of a deletion, the floors not loaded.
- Documents changed with this epic's refinement: UX 7.1, AD-6.

**How it can be done with what is there** (read on 2027-01-01, `site-studio/src/`). Pointers, not a design.

- `projects/newsChecks.js` has the line already: one request out, its abandoning, its waits, its silence, and the number that moves only once an answer is taken in. A reading of a floor is a second kind of request in it. Its table gets the floors' rows; `ProjectPage.jsx` gives it what to ask and who takes it.
- Opening a project seeds the save queue with an entry for each item, held and never seen, which `take` then meets as "as it was opened" and not as an edit. Loading a floor does the same: the entries first, then the floor's lists on the page, in one step (`drawNow`, `flushSync`, `takeSaved`), from outside a React render or effect. Should the page fail there, `hand` is the way it is dealt with. Not item by item through `onTakeIn`: 10,000 items would each copy the list.
- `take` reads what the page has. It must never see a floor with empty lists that is not loaded: with no entries for it nothing is sent, but a floor loaded in two steps would be read as the person's additions.
- `takeNews`: drop, before `judge`, the items whose floor is not loaded; names always go in. A deletion of an item that the page does not know says no floor, and is ignored already; of a device it takes the number of devices from every floor not loaded (none can be deleted before story 2.10).
- Whether a floor is loaded is asked of one function beside the project's model, and a second one answers the whole project or nothing. `EquipmentPanel` (its schedule), `QuantitiesPanel`, `CapacityPanel`, `ReportExportPanel` (all floors), `exportProject`, `exportMaterials`, the overview and the foot of the sidebar take theirs from it. So do `allDevices`, `allRoutes` and `locateDevice` in `App.jsx`.
- Two edits run the whole project through `normalizeProject` to check one shape (a wall and the analysis area). They need the floor alone.
- `withPlaced`, `withNumbers`, `withTakenIn`, `itemsIn`, `placesOf` and `unfinishedNumber` go over all floors.
- Opening the loaded floor unless something was begun is the rule of an added floor (`added` in `App.jsx`, E03-REQ-50): one rule for both.
- `decidePutBack` stays pure: it is told which floors are loaded, and its first row is the floor that is not. `KeptNotices.jsx` reads the floors before it asks for the browser's lock, and judges again under it.
