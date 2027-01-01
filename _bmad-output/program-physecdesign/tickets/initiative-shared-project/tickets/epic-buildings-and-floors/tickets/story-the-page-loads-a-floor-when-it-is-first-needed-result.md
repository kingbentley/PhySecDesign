---
title: "The page loads a floor when it is first needed"
ticket: 2
status: done
interactive: false
review: "none by the builder beyond its own questions; a separate bmad-code-review at high depth by a fresh agent, and CodeRabbit; findings fixed"
baseline_revision: "5b8fdb8a14aa6666c244d441291f4cb2de14b910"
---

# The page loads a floor when it is first needed: result

Paths are under `site-studio/`. A shared project opens with the content of its first floor. Another floor is read when it is chosen, or when the project schedule, the bill of materials, the capacity plan, the report of all floors, the project file or "Put back" needs it. No server code and no route changed.

## What is where

- `src/floorLoaded.js`: `isLoaded(floor)`, `wholeProject(project)` (the whole project or null) and `floorsNotLoaded`. A floor that is not loaded is `{ id, buildingId, name, notLoaded: true, devicesTold }`: no drawing and no list.
- `src/projects/newsChecks.js`: the one line of checks and floor readings, with the epic's table at its head. `choose`, `need`, and the callbacks `askFloor` and `takeFloor`.
- `src/sync/saveQueue.js`: `unloaded` (the floors not loaded), news of them dropped in `takeNews`, and `load(floorId, items)`: entries first, then the page, in one step.
- `src/projects/sharedProject.js` (`sharedProjectModel` with `floorsRead`, `withLoaded`, `withoutCounts`), `ProjectPage.jsx` (the opening, the line's requests), `src/App.jsx`, `FloorManager.jsx`, `EveryFloor.jsx` (new), `floorTakenUp.js` (new: the rule "begun since", for an added floor and a read one), `ReportExportPanel.jsx`, `EquipmentPanel.jsx`, `account/putBack.js`, `KeptNotices.jsx`, `KeptPanel.jsx`.

## Every reader of the floors, and a floor that is not loaded

| Reader (in `src/`) | With a floor that is not loaded |
| --- | --- |
| `App.jsx`, the floor shown, and everything worked out from it (drawing, devices, routes, walls, zones, notes, coverage, analysis, map, inspectors) | Never reached: the floor shown is always loaded (`selectFloor` reads first; the fallback is the first loaded floor) |
| `App.jsx` `updateFloor` and the edits through it | The floor shown, or a device of the capacity window, which holds every floor |
| `App.jsx` `allDevices`, `allRoutes` (sidebar foot, Overview, Review of the build with no server) | Null: the foot says floors alone, the Overview says that devices and routes are counted once every floor is opened |
| `App.jsx` `saveSurvey` (the project's photo limit) | A shared project counts the floor shown: its notes hold no photo (`deferred-work.md`, story 2.16) |
| `App.jsx` `deviceById`, `labelInProject` (compare panel, unsaved list, kept edits) | Loaded floors alone; a device elsewhere is "not known", never "gone" |
| `App.jsx` `locateDevice`, `goToUnsaved`, `pressCompare` | Stop where `selectFloor` did not show the floor; each names a loaded one |
| `App.jsx` `place`, `withPlaced` (a new device's guess) | Devices of loaded floors and the labels the store has named |
| `App.jsx` `exportProject`, `exportMaterials` | Take the whole project as an argument; `exportPortableProject` refuses a part |
| `App.jsx` `removeFloor`, `addFloor`, `addBuilding`, `centerOnDesign`, undo, redo, restore, import of a project file, Review | Build with no server alone, where every floor is loaded |
| `App.jsx` `addShared` and the effect that opens an added floor | An added floor is loaded from the start |
| `FloorManager.jsx` rows | "Not opened yet" or "Opening…", the number of devices while it holds, no word of drawing, walls or obstructions. The remove question is of the build with no server |
| `EquipmentPanel.jsx` schedule and its count | `wholeProject`, else no list and no number |
| `MaterialsPanel.jsx`, `materials.js` `buildBOM` | Drawn inside `EveryFloor`; `buildBOM` throws on a floor not loaded |
| `CapacityPanel.jsx`, `capacity.js` | Drawn inside `EveryFloor`; `buildCapacityPlan` throws |
| `ReportExportPanel.jsx` | All floors and the project file wait (`readEveryFloor`); the report of the floor shown needs no other |
| `designReport.js` | Throws where a chosen floor is not loaded; gives the model's rules the chosen floors alone, as those would fill another with empty lists |
| `projectModel.js` `exportPortableProject` | Throws. `normalizeProject` otherwise runs only on the build with no server, on a file, or on one floor (`withLoaded`) |
| `deviceLabel.js` `unfinishedNumber` | Right as it is: a provisional number is only on a device this page added |
| `sync/itemKinds.js` `itemsIn`, `listOf` | Answer nothing of it, which the queue needs: it has no entry there |
| `sync/itemKinds.js` `withItems`, `withNumbers`, `withPlaced` (the count of devices) | Pass it over |
| `sync/itemKinds.js` `withItem`, `withPutBack`, `withTakenIn`, `withPlaced` (its floor) | Throw: a floor is never given a part of its content |
| `sync/itemKinds.js` `withNameTaken`, `sharedProject.js` `withName`, `withoutPlace`, `unsavedList.js`, `projectChanges.js` name rules, `saveQueue.js` `take` | Names and identifiers alone, which every floor has |
| `account/putBack.js` | An edit of such a floor is `notLoaded` and is not judged |
| `revisionComparison.js`, `reviewModel.js`, `RevisionPanel.jsx`, `RevisionReview.jsx`, `RevisionLayout.jsx` | Build with no server alone |

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E06-REQ-10 | met | `project-floors.spec.mjs`: one reading, at 1280 and 375; `every-floor.test.mjs` |
| E06-REQ-11, 12 | met | the same file: by keyboard, the row and the `status` line say it, the floor shown stays, at both widths |
| E06-REQ-13 | met | `floor-taken-up.test.mjs`: each way; `project-floors.spec.mjs`: a wall begun, the map moved; `save-state.spec.mjs` "Another floor, with a height typed and its field not left" |
| E06-REQ-14 | met | `floor-loading.test.mjs`; `project-floors.spec.mjs`: two chosen, the first answer late |
| E06-REQ-15 | met | browser: not read again; the floor runs assert that a floor once read stays loaded |
| E06-REQ-16, 17 | met | `every-floor.test.mjs`; `project-floors.spec.mjs`: a wall keeps the number, a device takes it |
| E06-REQ-18 | met | `project-floors.spec.mjs`: each of the five with floors not loaded, at both widths, the count, then the whole; one without a connection, closed and opened again; an export of floors that cannot be read. `every-floor.test.mjs`: each refuses a part |
| E06-REQ-19 | met | `floor-loading.test.mjs`: every cell of the table that does something, and 300 random orders with never two requests out |
| E06-REQ-20, 21 | met | `every-floor.test.mjs`; `floor-loading.test.mjs` (the number; a reading between two parts); `project-floors-random.test.ts`; `project-floors.spec.mjs` (before, while, just after) |
| E06-REQ-22 | met | `every-floor.test.mjs`: every kind, while an edit waits; `project-floors.spec.mjs`; the floor runs compare each floor taken in with what its reading held |
| E06-REQ-23 | met | `every-floor.test.mjs`: one answer and two; the floor runs assert that no floor that came by news is marked not loaded. No separate server test was written |
| E06-REQ-24 | met | `floor-loading.test.mjs`: each outcome; `project-floors.spec.mjs`: a Viewer's role and an ended session |
| E06-REQ-25, 26 | met | `floor-loading.test.mjs`; `project-floors.spec.mjs`: no answer, and four that cannot be used |
| E06-REQ-27 | met | `every-floor.test.mjs`, `put-back.test.mjs` (20,000 orders with a floor not loaded), `project-floors.spec.mjs`. The random runs against the store (`put-back-random.test.ts`) open with every floor |
| E06-REQ-28 | met | `every-floor.test.mjs`; `project-floors.spec.mjs`: "C-01 · provisional", then "C-06" |
| E06-REQ-29 | met | `project-floors.spec.mjs`: three floors with every kind of item and coverage, forward and back |
| E06-REQ-30 | met | unit tests; `test:sites`; the older browser tests that open the workspace with no server (`project-devices`, `project-drawn`, `project-capacity`, `device-labels`, `view-only`) |
| INV-1 | holds | no list on a floor not loaded; writers and totals throw; the faults below |
| INV-2 | holds | the line takes an answer only for the floor it asked for, besides `readProject`'s own rule; the floor runs assert each item's floor at every step |
| INV-3 | holds | a floor not loaded has nothing unsaved; loading lists, sends and deletes nothing; kept edits are read first |

## How the points of the ticket and the brief stand

- **A check due while many floors are read:** between two floors only when due, and at once after the last, as the epic decides. `floor-loading.test.mjs` has both.
- **The queue's look for a lost save:** it stays outside the line. It reads the floors of the items that are not saved, all of which are loaded on the page. What it finds of any other floor is judged for no item, as there is no entry; labels it reads are only remembered for the guess. A floor being loaded by the line has no entry until `load`, which is one step, so nothing of it can be half on the page. News of items with a request waits meanwhile, as before.
- **A floor's answer older or newer than the page's number:** with one line it is never older than the number. News after it is judged by version; an item deleted before the reading is not in it, and a later check's deletion takes away one that is. **This rests on the line:** nothing is kept of dropped news, so an old check answer given again after a floor was read would bring a deleted item back. The line cannot do that (one request, an abandoned answer counts for nothing, the number only goes on). The floor runs first did it, and failed; they now give an old answer again only where all of it was taken the first time.
- **Unsaved or kept edit:** an unsaved edit is always on a loaded floor. A kept edit's floor is read before it is judged; one that cannot be read stays with "not put back: its floor could not be loaded. Try again."
- **Undo step, saved revision:** a shared project has no undo beyond "Undo last alignment" (of the floor shown) and no revisions. With no server every floor is loaded.
- **Import:** a drawing goes onto the floor shown, and a floor is not changed while a file is being chosen or read. A project file can be opened only with no server.
- **A duplicated floor:** the app has no such action. "Add it again" is story 5's.
- **The reading for the role and the clock:** avoided without a new route (ruling below).
- **Phone width, keyboard, screen reader:** 1280 and 375 in the browser tests; a floor chosen by Enter; the lines are `status` regions that are always on the page.

## Faults put in

| Fault | Failed |
| --- | --- |
| News kept as if the floor were whole | 3 tests of `every-floor.test.mjs`; the floor runs ("The floor is not loaded.") |
| The page's number moved by a reading | 2 tests of `floor-loading.test.mjs`; the floor runs, seed 1 |
| A check beside a reading | 13 tests of `floor-loading.test.mjs`. The floor runs missed only one of their counts, so the fixed tests are the guard |
| A floor not loaded given empty lists | 9 tests of the two unit files; the floor runs, seed 1 |
| An answer taken for another floor | 2 tests of `floor-loading.test.mjs`. The floor runs do not catch it: their line is always given the right floor |
| A window that shows what there is (with `buildBOM`'s guard out) | `project-floors.spec.mjs`: the schedule and the other windows at both widths, and the window without a connection |
| No rule for "begun since" | `project-floors.spec.mjs`: the wall begun |

## Random runs (`server-tests/project-floors-random.test.ts`)

250 orders of 220 steps on the project's room: two pages with the queue and the line as the page has them, and an agent; four floors. Built on `news-runs.ts`, whose checks hold here too; added are those of the file's head, among them each accepted change judged value by value. Counts of the last run: floors read 1,500 (after changes of them 1,436, before any change 64), floors changed while read 167, read between two parts of a check 163, readings given up 117, without an answer 61, unusable 43, checks given up 273, floors chosen 570, windows 280, changes of a floor after it was read 5,893. News dropped: wall 1,196, device 787, note 619, route 607, zone 606, analysis 417, placement 373. Saved: wall 369, device 416, route 252, zone 325, note 274, analysis 416, placement 387, capacity 240, building 184, floor 441. Values replaced that were seen or the person's own 1,144, and none else.

The runs found one fault of their own harness (a reading dropped before the page looked at it) and the replayed answer above; none of the page.

## Older tests changed

- `browser-tests/project-floors.spec.mjs` (story 1's): the opening reads one floor, so its three tests of an opening that reads all were replaced. "Says how many it has read, opens with all three, reads each once" became the tests of the one reading, of the floor not read again, and of the windows' count and whole. "A second floor without an answer keeps the page out" became the floor that stays shown without an answer, and the windows that show nothing. "What a colleague changes while the second is read" became before, while and just after the reading, and keeps its changes on the two other floors. The 150,000 points test is unchanged.
- `tests/project-page-client.test.mjs`: the count of floors read at the opening is gone (`onRead`, `openingFloors`).
- No other older browser test needed a change. One failed and showed a fault in this part, fixed: see "Found on the way".

## Found on the way

A floor chosen while a typed value was in a field with the focus did not open (a scripted press, and any press in Safari, moves no focus). Choosing a floor used to take the field away, which sends its value; now the shown floor stays. Typed values are committed at the press, and the field that keeps the focus counts as begun only once its text or the focus changes.

## Rulings (Claude, accepted on the product owner's instruction, 2027-01-01)

- Ruling: the line and the floors' table are in `newsChecks.js`, not a second module - there is one line - cost if wrong: moving code.
- Ruling: not loaded is `notLoaded: true` with no list, and the queue keeps its own set of those floors - one is the page's, one decides news, and both change in one step of `load` - cost if wrong: one record less.
- Ruling: what changes a floor's content throws on one that is not loaded, and so do the totals and the files - a silent skip loses a kept edit or shows a short total - cost if wrong: an error that a person sees ("reload the page").
- Ruling: one rule for an added and a read floor, and it counts what is begun now, also begun before the press (a wall, an import, a ruler, a window), a changed note form, a file being chosen and an open comparison - a floor is not changed under a hand - cost if wrong: a second press (`accepted-limits.md`, row 13). This also changes when an added floor opens by itself.
- Ruling: typed values are committed as a floor is chosen - as by the switch that took their field away - cost if wrong: a value sent a moment earlier than its two seconds.
- Ruling: the reading for the role on an open project, and for the clock, asks for a floor with a new random identifier, so no floor's content comes with it (E06-REQ-03) - no new route - cost if wrong: one call site each. The members page's reading of the name is unchanged.
- Ruling: an answer without the floor counts towards the four and has a check first - no route deletes a floor yet - cost if wrong: story 3 replaces it.
- Ruling: "no such project" ends every wish for a floor - cost if wrong: one more press.
- Ruling: a window ends its need at the first floor that cannot be loaded; "Put back" goes on, and leaves the edits of that floor - cost if wrong: one function each.
- Ruling: floors without an answer count their own waits, apart from the checks', which go on between - else each answered check shortened them - cost if wrong: one counter.
- Ruling: a row being opened says "Opening…" without its number of devices; where the line stands is ruled below, after the reviews - cost if wrong: one line each.

## Tests run

Container, Chromium; on the built package and `workerd`. Nothing on Cloudflare.

- Type check: no error. Unit tests: 2,546 passed, 8 skipped, none failed. `test:sites`: 4 passed.
- Server: every file that imports a changed module, 28 files, 661 passed (the floor runs apart); then `project-floors-random project-news-random project-conflict-random` again after the last assertion added to `news-runs.ts`, 4 files passed. No server or shared code changed, so the tests over every route were left to CI.
- Browser, on the last build: `project-devices project-drawn project-drawing project-capacity project-walls` 52; `project-changes put-back view-only` 60; `project-floors shared-project view-only unsaved-list` 52; `save-settles project-changes` 39; `access-lost` 39; all passed. `project-floors` "before, while, just after" again after its last edit: passed.
- Browser, before `floorTakenUp.js` was moved out of `App.jsx` (no change of what it does): `save-state` 22; `project-news-changes conflict` 52; `every-control` 1; `project-page project-news others-while-editing project-news-told` 51; `device-labels save-settles kept-offer` 48; all passed.
- Browser, before typed values were committed at a press: `project-data`, in a run with `save-state unsaved-list shared-project` of 54 passed and the one failure above.
- Screenshots at 1280 and 375 of a floor being opened, and of a window that waits without a connection, were looked at.

## Not checked

- WebKit (not installed here); a real screen reader; Cloudflare.
- The other browser files, `connection`, `copying` and `leaving` among them, are left to CI.
- The epic's extra check of two people for ten minutes with a cut network.
- A floor near 10 MB read by choosing it, and how long a window takes for a project of many floors (story 2.11 measures).

## Review

The separate `bmad-code-review` that the ticket asks for was done on 2027-01-01, at high depth, by a fresh agent. No high finding; one medium and six low, all fixed:

- M1 (medium): with only a floor's reading cut, "Not connected" went at each answered check and came back, and the live region spoke each time. It now stays while a floor that is wanted had no answer, and goes with an answer to a floor's reading or with the last wish.
- L1: a reply whose body stalled or broke off counted as one that cannot be used, so four of them gave the floor up. `readProject` now says `isCutOff`, and the line takes it as no answer. The other callers do as before: the opening and the reading for the role show that the project could not be loaded, or nothing; the queue's look treats it as a reading it could not use (it is about what was saved, and was not made to change here); the clock takes only a reading that was found; the members page shows its failure.
- L2: "cannot be loaded" stayed after something else had loaded the floor, advised a reload, and could lie over the "Street" button. It shows only while the floor is not loaded, says "Choose it again to try again.", and lies under the bar of search and basemap. The other lines of this kind (the windows, the files, "Put back") advise no reload.
- L3: a project file was made although the role was lost while the floors were read. The wait now ends with the role, and the file is made only by a page that still offers it.
- L4: "Loading the floors of these edits…" stood without a reason without a connection. It has the windows' sentence under it.
- L5: at 375 the line lay over the coverage card and touched "Import site plan". It is placed by measured boxes at 375 and 1280, with coverage shown.
- L6: the project file's and the report's buttons lost the focus as they were disabled. While they wait they are `aria-disabled`, and a second press does nothing.
- Also: after "no such project", one who ended their need as they heard of it could start one more reading. Fixed.
- Tests added for the kept edits' panel closed while it loads floors, and for "Put back" with a floor that cannot be loaded. The test of a reading that says "Viewer" pressed a second time if the floor had not opened; it opens at the one press, and the test now says so.

The review's answers: the claim that a check's old answer given again after a floor was read would bring a deleted item back is right, and the line cannot give one; the random run that gives an old answer again only where all of it was taken was narrowed rightly.

CodeRabbit: four minor findings, all on tests, all fixed: checks are held off before the made-up refusals; the random runs drop the answer of a check that the line gave up; the report of the floor shown has to fail for want of a canvas and nothing else; a floor read twice is noted and asserted outside the callback.

### Rulings after the reviews (Claude, accepted on the product owner's instruction, 2027-01-01)

- Ruling: the line says "Choose it again to try again." - a press works, and a reload loses what is not saved - cost if wrong: one string.
- Ruling: the line stands under the search and basemap bar. On a phone or in a narrow window it takes the map hint's place, stands beside an open side panel, and the coverage card is lower and scrolls while the line shows, as a short map has no other room - cost if wrong: style rules in `shared-project.css`.
- Ruling: "Put back" without a connection uses the windows' sentence as it is ("This is shown once every floor is loaded.") - one sentence for one cause - cost if wrong: it speaks of showing where edits are put back; one string.

### Tests run after the reviews' fixes

- Type check: no error. Unit tests: 2,551 passed, 8 skipped, none failed.
- Server: `project-floors-random project-news-random project-news-random-2 project-conflict-random` (they use `news-runs.ts` and the line), 4 files passed; the files that use `projectsClient.js` or `connection.js` (`may-have-been-saved-text project-changes-client project-conflict project-floor-reading project-kept-random project-save-* put-back*`), 21 files, 596 passed.
- Browser, Chromium, on the last build: `project-floors` 27; `kept-offer project-capacity shared-project` 43; `put-back connection` 43; `view-only project-news project-data` 38; `leaving` 50; `copying project-devices` 38; all passed.
- Each new or changed test was seen to fail with its fault put in.
- Screenshots of the line at 1280 and 375 were looked at.
- Not checked: WebKit; a real screen reader; a phone shorter than 812 in a browser test.
