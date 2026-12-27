---
title: "A drawing's placement is saved, and the page says that the drawing is not"
ticket: 8
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "a14b064"
---

# A drawing's placement is saved, and the page says that the drawing is not: result

Paths are under `site-studio/`. Where a floor's drawing lies is saved by itself as one item for the floor, through the path that the other items use. The image, its data and a PDF's password are in no request and nothing the browser keeps. After a reload, and for another member, the page names the drawing that is missing; importing the same file and page again puts it at its saved place and sends nothing. The data format stays 1.

## Verification & AC Proof

`store` is `server-tests/project-drawing.test.ts`, `queue` is `server-tests/project-save-drawn.test.ts`, `unit` is `tests/drawing.test.mjs`, `browser` is `browser-tests/project-drawing.spec.mjs`.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-37, INV-2 | `placement` in `shared/savedItems.ts` and `src/sync/itemKinds.js`; `drawingStatus` in `src/App.jsx` | `browser` "An import, a drag, rotation, width, opacity, the lock and a two-point alignment"; `queue` "a drawing's placement is one change for each edit" | Pass |
| E01-REQ-37: alignment and its undo | `applyAlignment`, unchanged | the same browser test | Pass |
| E01-REQ-37, INV-5: no image or password | `values` of `placement` | the same browser test reads every request and the browser's storage; `unit` "no value of a placement holds the image" | Pass |
| E01-REQ-38 | `missingLine` in `src/App.jsx`; `FloorManager.jsx`; `src/reportPlan.js` | `browser` "After a reload the drawing is named as missing" (a second Editor, a Viewer, axe of the new lines); `unit` "the report names a drawing that it cannot show" | Pass; the report's text is checked by the unit test alone |
| E01-REQ-39 | `placeDrawing` in `src/App.jsx`; `src/drawing.js` | `browser` "The same image, or the same PDF and page, imported again"; `unit` (proportions, rounding) | Pass |
| E01-REQ-22 for placements | `select` of `placement` | `browser` "The plan's name, rotation, width, latitude and longitude" | Pass |
| E01-REQ-02, 20, 62 to 64 for placements | `SavedNumberField`, `SavedOpacitySlider`, `SavedText` | the same browser test | Pass |
| E01-REQ-40 | `src/coverageArea.js` | `unit` "the default analysis area"; `browser` "After a reload" compares the map's card before and after | Pass |
| E01-REQ-56 | `canMovePlan` in `AddressSearch.jsx` | `browser` the typed-values test | Pass |
| E01-REQ-41 for placements | `openAt`, `itemPoints` | `browser` "After a reload" (the map is at the placement) | Pass |
| E01-REQ-14 | `importedTexts` in `shared/savedItems.ts`; `written` and `isFilesName` in `server/project-room/savedItems.ts` | `store` "what an import read is from the file name or the PDF's text" | Pass |
| E01-REQ-11, 15 to 18, INV-1, INV-3, INV-4 | `shared/savedItems.ts`, `server/project-room/` | `store`, all five tests; `queue` "two pages that import the first drawing" and the two random runs, with placements | Pass |

**Faults put in and taken out again**, each making its test fail: a shared file's placement kept with no server; another file's image kept under a placement taken in; a name read from a file recorded as the member's; the area needing the image; a hidden placement exported as shown; no line in the report; other proportions ignored; control characters kept; the image among the values; a placement not named by its floor.

**Changed tests, for behaviour that changed on purpose:** the notices and the empty list name drawing positions; `editing-controls.mjs` takes "drawing not saved" in a floor's name; `view-only` looks at the controls once nothing is Saving, as aligning, locking and hiding are now saved; `project-drawn` moves the map on a phone when the zone's card covers every handle, as the longer notice makes the map shorter.

## Checks

On the final code (commit c72e904), but where a commit is named:

- `npm run typecheck` and `npm run build`: pass. `npm test`: 1,768 pass. `npm run test:sites`: 4 pass.
- Server files named `project*` and `token-routes` (commit 8703df3): 404 pass.
- The random queue suites at 2,500 seeds each, the drawn-items run with placements in it, also over a store that both members edit (commit 8703df3): the 150 tests of the `project-save*` files pass.
- The affected browser files, 19 of them, on commit 3ab7523: Chromium 357 pass; `webkit-iphone` 344 pass and 13 skip, as those tests do on that project.
- `project-drawing` again on the final code: 4 pass in Chromium, 4 in `webkit-iphone`.
- The pages were looked at at 1280 and 375 pixels with a temporary spec, deleted after: just imported, missing after a reload for an Editor and a Viewer, imported again, hidden, and the unsaved list. This found the line on the drawing cut off on a phone, and the map's line lying under the coverage card there; both are fixed.

The three tests that failed in `webkit-iphone` on this computer (`shared-project` "Earlier draft" and "On this page only", `view-only` "Every control"), and `project-page` "Data on the page only", which failed here at `a14b064` too, were faults of the tests. They pressed fixed places on the map, and here the notice wraps so that a phone's map is about 330 pixels high: the tool bar lay over the place pressed, and the three corners of the obstruction, under the coverage card, became one. They now press places that nothing covers. No check was taken out or loosened. The fix is commit 3ab7523.

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-26)

- **A placement's limits are the project file's** (`normalizePlan`): width and height 0.1 to 100,000, rotation -360 to 360, opacity 0 to 1; texts 240 characters, a page label 100. A text read from a file is cut to these and has its control characters replaced on the page before it is compared or sent, as the person cannot correct it.
- **"Position saved."** is said only when the placement is Saved (INV-2). While it is not, the line is "The drawing itself is not saved yet."
- **The same proportions** means within one pixel on the image's shorter side.
- **The same file** means the same file name and, for a PDF, page number. The saved page data stays when the image comes back.
- **Matching applies only to a floor whose image is not on the page**, and only in a shared project. Replacing a drawing that is there is a new drawing, as before.
- **Where the line shows:** the sidebar's drawing row, the list of floors, the properties, the card over an empty floor and, on a floor with items, the hint at the top of the map. The report says "‹file name› is placed on this floor, but drawings are not saved yet.", cutting the name and never the sentence.
- **Without the image**, two-point alignment is off; position, size, opacity, lock and shown state can still be changed. A Viewer gets no show button for a drawing that is not there.
- **A missing drawing with no floor plan in a no-server build:** a shared project's file opened there has no drawing on such a floor, so that nothing there behaves as if it had one.
- **Another file's placement taken in** from the store drops the page's image, and the drawing is then named as missing.
- **A plan's name** is recorded as read from the file when it is sent with a file name, or is the name an import gives that file. A name typed before the placement's first save left the page goes with the file name and is recorded as the file's, as the epic's ruling on names has it: the less trusted of the two sources.
- **The source's reference** of a text read from a file is the member's account, as no file is stored yet.
- **The notices** name "drawing positions" among what is saved, and were shortened elsewhere ("This build saves buildings, …", "Not for real project data.") so that they wrap to no more lines on a phone than before: one line more had pushed the map down and failed browser tests. Ticket 9 owns their final wording.
- **On a phone the map's line of a missing drawing is not drawn while a coverage or zone card is there**, as it would lie half under the card. The list of floors, the drawing's row and the properties say it.

## Review

Medium: two fresh reviewer subagents, each asked for on model `opus` at high effort, as the product owner instructed. Both reported Claude Opus 5.6 (`claude-opus-5-6`); neither could tell its effort. One had the shared rules, the store, the queue and the contracts between them; the other the page, its tests and the documents. No high finding.

All findings were fixed, but for the part of one that a ruling keeps.

| Finding | Fixed in | Proof |
| --- | --- | --- |
| Medium: a shared project's file opened with no server said untrue things of a drawing it does not hold | `withoutMissingDrawings`, on opening a file | `unit`; seen to fail |
| Medium: a placement taken in could be shown with another file's image | `write` of `placement` | `unit`; seen to fail |
| Low: no browser check of the default area without the image, or of the map's hint | "After a reload" | the report's picture is not read in a browser |
| Low: a name the import read could be recorded as the member's | `isFilesName` | `store`; seen to fail. A name typed before the first save left stays the file's: see the ruling |
| Low: README had no placement request; the route's summary left kinds out | README, `shared/routes.ts` | read |
| Nit: two comments out of date | the comments | read |

The separate review is recorded below, under "Separate review".

## Leftover notes

| Note | Verdict |
| --- | --- |
| Ticket 7: a saved drawing placement must come before the items as the opening place | Done |
| Ticket 7: a placement needs the store check that named `analysis` alone | Done: `namedByFloor` |
| Ticket 7: retention is not saved; the manual's statements on where a design is kept, and its PDF | Ticket 9. The manual's chapter 7 says what this ticket changed; the PDF is not rebuilt |
| Ticket 7: an item that only the store has is not shown; one changed by someone else is looked at when this page edits it | Story 2.4, for placements too |
| The image and original of a drawing; comparing files by hash | Story 2.9 |
| A plan image as a data address in an exported file | Unchanged: a local download, no request |
| On a phone, two-point alignment's panel lies over most of the drawing | As in the prototype; the browser test gives its points to the map itself. Not changed |

## What the next tickets can reuse

- An item named by its floor needs `namedByFloor` in `SAVED_KINDS` and in `ITEM_KINDS`; the store and the queue need nothing more.
- A value that is an object with texts in it takes `nestedTexts`.

## Not verified

- Real Google Maps: the plan's handles and its held report there rest on the Leaflet tests.
- A real phone and a real screen reader.
- A PDF from another program with a password: the test makes its own, with the standard handler's revision 2.
- The report's line in a browser: its pages are pictures, so a unit test reads the line.
- The whole server and browser suites, and the browser tests on CI's Linux, where text wraps differently.
- The installed `vite` is 6.4.2 and `package.json` asks for 6.4.6 (seen by a reviewer, checked). The builds and browser tests here ran on 6.4.2.

## Separate review

A separate review of `a14b064..1ee8b7e` ran on 2026-12-26 at medium depth. Its reviewers were asked for on model `opus` at high effort and both reported `claude-opus-5-6`. All findings are fixed in one commit, "SCRUM-429 Story 2.2: the separate review's findings on drawing placements are fixed". Paths are under `site-studio/`. Each new unit and browser test was seen to fail without its fix.

| Finding | What was done | Proof |
| --- | --- | --- |
| M1 (E01-REQ-64, from 8b79825): the width was rewritten while typed, as the page passes a rounded value back and the field took it for someone else's; rarer for a camera's field of view | `typedValues.js` takes the value of the one render that the field's own commit brought about as its own, whatever rounding made of it. A commit that changes nothing leaves a later value of someone else's to be shown. Width still passes its rounded value: the hook's fix covers it, and every other field that rounds, clamps or works out its value (rotation, position, opacity, the camera's numbers and sliders, zone, wall, route and analysis numbers, the typed texts and the Capacity window's) goes through the same hook | `typed-values` "a value that the field's own commit brought about", two tests; `project-drawing` "A width typed with more decimals" |
| M2: the reason why a placement is not saved was cut to one grey line in the drawing's properties | Both headers of the drawing's properties have a class, and `save-state.css` gives their reason the look of the others' | `project-drawing` "Two Editors import a floor's first drawing": the whole reason, and axe. `view-only` no longer leaves `.save-reason` and `.drawing-line` out of its contrast rule; the older grey lines of the header (the file's name, a device's name) stay left out |
| M3 (E01-REQ-38): on a desktop the map's line of a missing drawing was cut at both ends for a long file name | `.app .drawing-hint` takes more than one row, within 90 % of the map | `project-drawing` "The map's line of a missing drawing lies whole inside the map", which also finds no control under the line |
| L1: an empty plan name left the focused heading empty | The heading is the file's name then, in a shared project | the M2 test |
| Nit: a second Editor who was never used | Removed; the M2 test has its own two | read |
| Nit: a PDF name of 241 to 243 characters had another plan name on the page than in the store | `keptDrawing` works the name out from the texts it has cut | `drawing` "the name of a file that was cut" |
| Nit: with no server the "Align plan" hint no longer showed on a floor without an image | The condition on an image is a shared project's alone | read; not tested |

## Leftover note from the separate review

| Note | Owner |
| --- | --- |
| No placement of another member is ever taken in today, as one is always `changedFirst` or `changedSince` (`saveQueue.js`), so `heldOnMap`, `openIds` and the undo of an alignment have no test for a placement | Story 2.4, which brings others' changes in, has to test them |
