---
title: "A deleted floor takes nothing with it that someone has not saved"
ticket: 3
status: built
interactive: false
review: "by the builder's own reading and the runs below; the separate bmad-code-review that the ticket asks for is still to be done"
baseline_revision: "36bac09c7104040355ba8e851d3ea8eb53fe04dd"
---

# A deleted floor takes nothing with it that someone has not saved: result

Paths are under `site-studio/`. The change route deletes an empty floor, and a building without floors. A page on which the floor is not needed takes it from its list; one that shows it, or holds something unsaved or begun on it, keeps it, marked Deleted, until that is over. No page offers a deletion (story 4), and the save queue sends none.

## What is where

- `shared/projectItems.ts` (`deletePlace`, `deletedKind`), `shared/savedItems.ts` (`goesWithFloor`: the drawing's place and the analysis settings), `shared/refusal.ts` (`item_not_empty` with `standing`, `item_last`), `shared/routes.ts` (summary).
- `server/project-room/projectItems.ts` (`deletePlaces`, judged after every other change), `standsInWay.ts` (new: what stands in the way), `savedItems.ts` (`deleteWithFloor`), `changeLog.ts`, `ProjectRoom.ts` and `asTold.ts` (the names in a refusal), `server/objects/ObjectBase.ts`.
- `src/deletedPlaces.js` (new: the table of the page's floor, `liveProject`, `goneFloor`, `withoutPlaces`, `rowsOn`), `src/sync/saveQueue.js` (`learnGone`, `stopIfGone`, `judgePlaces`, `letGo`), `src/App.jsx`, `FloorManager.jsx`, `DeletedPanel.jsx` (new), `ReportExportPanel.jsx`, `sync/ComparePanel.jsx`, `sync/unsavedReasons.js`, `projects/newsChecks.js` (`gone`), `projects/sharedProject.js` (the words).
- `README.md` (the route and its refusals).

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E06-REQ-31, 34 | met | `server-tests/project-place-deletion.test.ts` |
| E06-REQ-32 | met | the same: each kind alone, from the list of kinds; 25 devices and 3 walls |
| E06-REQ-33 | met | the same: 1 and 25 floors |
| E06-REQ-35 to 39 | met | the same |
| E06-REQ-40 | met | the same (refused, naming the field); `tests/deleted-places.test.mjs`. See ruling 6 for an addition without an answer |
| E06-REQ-41 | met | the server test; `route-classes`, `gate-*`, `token-routes`, `signin-declarations`, `two-step-everyone` |
| E06-REQ-42 | met | unit tests; `browser-tests/project-deleted-floor.spec.mjs` at 1280 and 375 |
| E06-REQ-43, 44 | met, not every row in a browser | unit tests; browser: a wall half drawn, the drawing dragged with a mouse, a floor's name typed, the leave-page question. Not in a browser: a note's form, an alignment, a device dragged, anything by finger |
| E06-REQ-45 | met | unit test (bill of materials, capacity plan, project file); browser (the count of floors) |
| E06-REQ-46 | met | unit tests (also a Viewer, and busy); browser by keyboard at both widths, nothing sent |
| E06-REQ-47, 48 | met | unit tests; browser |
| E06-REQ-49 | met | unit test with the form's own rules |

## Every order of six steps (`server-tests/project-place-deletion-orders.test.ts`)

All 720 orders of: add a wall, delete it, delete the floor, add a floor, delete the building, ask for news; each with 8 of the 64 ways of giving the steps to two people, so 5,760 runs, every way in 90. Compared: the store, both pages and the change log. Floors deleted 3,408, buildings 746, refused as not empty 7,366, as not there 2,986, a deleted floor kept for unsaved work 3,116 times.

## Random runs (`server-tests/project-place-deletion-random.test.ts`)

250 orders of 220 steps: the floor runs of story 2 with deletions by either person's account and the agent. Checked after each step, besides what those runs check: no floor deleted that held anything and no building that had a floor; no page takes off a floor that it shows, has something begun on or lists something of; no new request for a place known to be deleted; no edit gone but by "Let it all go"; at the end no deleted floor left that nothing needs. Counts: floors deleted 3,174, buildings 461; refused as not empty 2,251, as the last 442, asked again and not there 507; a deletion met by a page that showed the floor 214, by one with unsaved work on it 871; let go 155, refused as busy 27 and to a Viewer 34.

The two nets of `take` (what went with its floor; an unsent addition taken for deleted) were not asserted as unreached inside the queue. What is asserted is that a floor is taken off only with nothing listed on it, and that no edit is gone.

## Faults put in

| Fault | Failed |
| --- | --- |
| The deletion judged by the version alone | 9 tests of `project-place-deletion` (the database's own references then refuse, as `internal_error`) |
| A kind left out of what blocks (zones) | `project-place-deletion`, "one of zone alone" |
| Floors judged before the items of one answer | the random run (seed 147). The unit tests and the orders do not see it |
| A floor taken away while shown | 3 unit tests, the random run. The orders do not see it |
| An addition dropped with its floor | 9 unit tests, the random run, the orders |
| A deleted floor counted | 2 unit tests. Neither run counts anything |
| In `App.jsx`, the floor shown and an open form not counted as needing it | all 6 browser tests |

## Found by the runs, and fixed

Each was a fault of this part as first written: a floor taken off while the page still held it was taken up again; news given again after a floor was taken off brought it back; an own addition of a building without an answer, deleted by another, was later added again; a floor learned deleted while a request was being made was still sent to; a refusal of an item on a floor that was not saved yet marked the floor deleted.

## Rulings (Claude, accepted on the product owner's instruction, 2027-01-01)

1. Ruling: a deletion of a building or a floor does not go through `intake.js`. The queue keeps one list of the deleted ones, and one function takes a floor off the page once nothing needs it; the ticket's pointer had the news wait as for an item in use. A name edit that is stuck would else have dropped the news. Cost if wrong: one function to move.
2. Ruling: `standing` is `counts` (`item`, and `type` for an obstruction) and `first`, each with `item`, `id`, `name`, and a device with its `label`, by which it is known on the map. Cost if wrong: one field for a program to ignore.
3. Ruling: a deleted floor stays while its deleted building is needed for itself (a new floor typed or not saved in it, or its name), as E06-REQ-43 says "in its building". The table's row names the building alone. Cost if wrong: one line of `judgePlaces`.
4. Ruling: a drawing's place and analysis settings that went with a floor stay on the page with it. Taken from it, a drawing's place would be added again. Cost if wrong: none seen.
5. Ruling: an edit of what is on a deleted floor says "its floor was deleted" also where another deleted the item first, and "Add it again as a new item" is not offered for it. Cost if wrong: one line each.
6. Ruling: an addition whose answer was lost, deleted by another before the repeat is answered, is listed as "saved, and has been deleted since", as since story 2.4; the ticket says it goes. It goes where the answer comes first. A building or a floor of the page's own goes in both cases. "What happens to a deleted wall" was not to change. Cost if wrong: a row of `intake.js`; `accepted-limits.md`, story 2.6, row 16.
7. Ruling: a refusal marks a floor or building deleted only where the store had it when the request was made. Of another, the line is the general one. Cost if wrong: a floor is marked one check later.
8. Ruling: "Let it all go" is refused while something there is on its way, being typed or being drawn. Cost if wrong: one more press.
9. Ruling: the window closes when nothing is left to list, and opens from the line above the map, from the row in the list of floors, and from Compare or "Go to" of a name. Cost if wrong: buttons.

## Tests run

Container; server tests in `workerd`; Chromium. Nothing on Cloudflare.

- Type check: no error. Unit tests: 2,579, of which 2,571 passed and 8 skipped. `test:sites`: 4 passed. Build: succeeded.
- Server: 48 files (the names and change route, the queue, news, put-back, floors, deletion, and the tests over every route), 975 passed, 6 skipped. `project-place-deletion` again after its last edit: 23 passed.
- Browser, on the last build: `project-deleted-floor` 6; `view-only every-control` 10; all passed. `project-floors save-state` passed in a run in which `view-only` failed once: the new control list was not excluded from its walk (fixed, then the 10 above).
- Browser, before the last two small edits (the number of floors beside a building, and an added floor that is deleted before it opens): `project-changes project-news-changes` 60 passed; `unsaved-list conflict` 34 passed; `others-while-editing` 16, `project-news-told` 5 and `project-capacity` 5 each passed in a run that was stopped by the 590 s limit on a later file, which was run again.
- That stopped run left its test servers running. They were stopped by their process ids.
- Older tests changed: `project-changes.test.ts` (a deletion of a floor is now a known change), `project-save-names.test.ts` and `refusal-reasons.test.mjs` (the line for a deleted floor or building), `take-in.test.mjs` and `save-queue-helpers.ts` (a deleted place leaves by `onPlaces`).

## Not checked

- WebKit (not installed here); a real screen reader; a finger's drag; Cloudflare.
- The other browser files are left to CI.
- The focus after "Let it all go" by a browser test.
- Screenshots at 375 of the line above the map, the row and the window were looked at (with a long name the line covers a good part of the map); none at 1280.
