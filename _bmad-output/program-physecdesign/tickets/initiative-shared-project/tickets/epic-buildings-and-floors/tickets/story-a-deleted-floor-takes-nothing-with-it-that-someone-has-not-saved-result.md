---
title: "A deleted floor takes nothing with it that someone has not saved"
ticket: 3
status: done
interactive: false
review: "the builder's own reading, then the separate review that the ticket asks for, CodeRabbit, and a second separate review of the fixes; every finding fixed but for one part of L3, see Review"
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
9. Ruling: the window closes when nothing is left to list, and opens from the line above the map, from the row in the list of floors, and from Compare or "Go to" of a name, and since the review of a drawing's place. Cost if wrong: buttons.

After the review (2027-01-01):

10. Ruling: the window of the deleted place is the one way to give up a name or a drawing's place there. `comparing` answers null for them, an open comparison gives way to the window, and `choose` answers "over". Walls, routes, zones, notes, devices and analysis settings keep the comparison. Cost if wrong: one more press, and the two names are not seen side by side there.
11. Ruling: no floor or building leaves the page's project but by `onPlaces`. `withTakenIn` takes no name away; a new floor that is let go, and a new building's first floor that the store no longer has, leave that way; a reading that no longer finds a name learns the deletion. Should the floor shown ever be missing with no other loaded, the one shown before stands in. Cost if wrong: a floor stays on a page until it is reloaded.
12. Ruling: a new floor or building refused for its name goes again where the deleted one that the page had held that name and nothing left holds it. A rename that was refused is not sent again. Cost if wrong: one Save by hand.
13. Ruling: on a phone the names on the line of a deleted floor are cut by style, and beside an open side panel "Nothing more can be saved on it. Choose another floor." is to a screen reader alone. Cost if wrong: a few style rules.

## Tests run

Container; server tests in `workerd`; Chromium. Nothing on Cloudflare.

- Type check: no error. Unit tests: 2,579, of which 2,571 passed and 8 skipped. `test:sites`: 4 passed. Build: succeeded.
- Server: 48 files (the names and change route, the queue, news, put-back, floors, deletion, and the tests over every route), 975 passed, 6 skipped. `project-place-deletion` again after its last edit: 23 passed.
- Browser, on the last build: `project-deleted-floor` 6; `view-only every-control` 10; all passed. `project-floors save-state` passed in a run in which `view-only` failed once: the new control list was not excluded from its walk (fixed, then the 10 above).
- Browser, before the last two small edits (the number of floors beside a building, and an added floor that is deleted before it opens): `project-changes project-news-changes` 60 passed; `unsaved-list conflict` 34 passed; `others-while-editing` 16, `project-news-told` 5 and `project-capacity` 5 each passed in a run that was stopped by the 590 s limit on a later file, which was run again.
- That stopped run left its test servers running. They were stopped by their process ids.
- Older tests changed: `project-changes.test.ts` (a deletion of a floor is now a known change), `project-save-names.test.ts` and `refusal-reasons.test.mjs` (the line for a deleted floor or building), `take-in.test.mjs` and `save-queue-helpers.ts` (a deleted place leaves by `onPlaces`).

## Review

The separate review by a fresh agent, and CodeRabbit (C1 to C5). Each finding was checked against the code and reproduced by a test that failed before its fix, but for the test findings and the words.

| Finding | Done | Shown by |
| --- | --- | --- |
| F1 (high): "Let it go" in an open comparison of a deleted floor's or building's name took the floor off the page, with what was unsaved on it; the page could then fail to load | rulings 10 and 11 | `tests/deleted-places.test.mjs` (the three cases, a reading before any check, the two ways a new floor leaves); browser, an open comparison with a wall on its way |
| F2: a drawing's place "let go" in a comparison was at once Unsaved again | ruling 10 | unit; browser, in the drag test |
| F3: "Let it all go" did nothing, without a word, for a new floor in a deleted building | the window is of the record that took the floor; "nothing to let go" and a lost right to edit are said | browser |
| F4 (tests): the random runs opened no comparison | they do now; a press on a deleted place is counted; after each step no floor or building has left a page but by `onPlaces` or the person's Remove. No further fault of the app was found | with the queue and `itemKinds.js` as before, seed 1 fails: "left the page, and not by onPlaces" (with an earlier check of the run taken out) |
| F5 (tests): nothing failed without the `madeOnSaved` guard | a unit test | fails with the guard removed |
| F6: a new floor refused for its name stayed refused after the floor that had it was deleted | ruling 12 | unit, with a deletion of a floor of another name |
| F7: the focus fell to the page with a row that went | it goes to "Manage", or else a row or a building of the list | browser, at both widths, "Manage" only |
| F8: the line above the map at 375 with an 80-character name | ruling 13 | browser at both widths, boxes measured |
| F9: a name typed in a new floor's form did not count as begun | it does, as does a floor's or the building's form there | browser; fails with that line alone removed |
| C1: a prepared report stayed after one of its floors was deleted | it is dropped, with a line that says to prepare it again | browser, a report of all floors |
| C2, C3: a single reading of what covers the line; checks not held off | polled; held off | `project-floors.spec.mjs` |
| C4: the orders test let a wall that was never saved be missing from the list or from the page | both are asked; a saved wall that another deleted stays excused | `project-place-deletion-orders.test.ts` |
| C5: the README said that the page deletes floors | it does not yet | read |

Changes to the random runs: a choice may replace a value that the comparison showed; "Add it again" is not pressed for what is on a deleted place, as the panel offers none; the deletion runs choose a floor to show more often (weight 7 to 14), as comparisons took steps and the least number of deleted floors kept as shown was no longer met. No least number was lowered.

### Tests run after the fixes

Container, `workerd`, Chromium. Type check: no error. Unit tests: 2,589, of which 2,581 passed and 8 skipped. Build: succeeded.

- Server: `project-place-deletion*`, `project-news-random*`, `project-floors-random`, `project-conflict-random`, `put-back*`, `project-save-names*`, `project-save-news`, `project-save-queue`: 247 tests in 14 files; one failed, as the names' test page did not take `onPlaces`. With that put right, `project-save-names*` and `project-save-access`: 61 passed.
- Deletion runs, 250 orders of 220 steps, all passed: floors deleted 3,045, buildings 464; refused as not empty 2,335, as the last 525; comparisons opened 730; presses on an item of a deleted place 15; a deletion met by a page that showed the floor 283, by one with unsaved work 622; let go 84.
- Browser, one run at a time: `project-deleted-floor` 11, `project-floors` 27, `conflict` 17, `project-changes` 25, `project-news-changes` 35, `view-only` 9, `every-control` 1, `unsaved-list` 17, all passed. A first run of `project-news-changes` was cut off by a time limit of 290 s that was too short; its servers were stopped by their process ids and it was run again.
- The new browser tests against the source from before the fixes: 7 of 11 failed, each of the new checks but F9's, which was tried alone.

### Second separate review, of the fixes (2027-01-02)

Each finding was checked against the code and reproduced by a test that failed before its fix, but for L2 and L3, which are findings on tests.

| Finding | Done | Shown by |
| --- | --- | --- |
| M1 (medium): a new floor let go while its request was being made (it waits for the server's time) was taken out of the queue and sent all the same. Traced further: with no answer, `tryLater` found no entry for the key and threw, the catch of `sendOne` came to it a second time, and `run` stopped the queue (`notSent`) until the next edit | ruling 14 | `tests/deleted-places.test.mjs`, with the time read and not read; fails with the rule out |
| M2 (medium): a floor's addition without an answer, another name typed, the addition answered as used, the floor not found by the reading: it left the page with the typed name and no word (E06-REQ-44, INV-3) | ruling 15 | unit; fails with the old line in the reading's path |
| L1 (low): a project file that waited for a floor ended, with the words of a report, when the floor shown was deleted | the file goes on, made from the project as it is when its floors are there; a report that is being prepared ends as before | `browser-tests/project-deleted-floor.spec.mjs`; failed on the source from before |
| L2 (low): no test saw `learnGone` take the page's values as sent on a check's path, nor `judgeSoon()` gone from it | unit tests; the test page now gives the queue the project only where it is another, as `App.jsx` does | each fails with its fault in |
| L3 (low): the random runs reached no deletion learned from a reading, no first floor of a new building that the store no longer has, and no `isNameFreed` | the first two are reached and have a least number; `isNameFreed` is not (`deferred-work.md`) | below |

Found while fixing, and fixed with ruling 15:

- Where one answer of a check says both that a new building is saved and that its first floor is deleted, that floor has no sending of its own and is no longer "brought" by an unsaved addition. A first form of the fix would have left it on the page unmarked; the random run found it (seed 72).
- `learnGone` of a building stops the waiting addition of a floor in it and drops its sendings, before the floor itself is learned (`latestOf` puts buildings first). What each was added with is therefore taken before any is learned.

Every place that takes an entry out of `entries`:

| Path | A request being made | A request on its way or open |
| --- | --- | --- |
| `letGo`, a new floor in a deleted building | not refused: the rule of ruling 14 ends it | refused as busy while on its way; an open one is emptied first (`answered`) |
| `take`, a setting that is kept and that the store has nothing of | can happen: the rule ends it, in place of the `wanted = null` that was there | `isUnsent` is false for an item on its way or open |
| `forgetFloor` and the building's line of `judgePlaces` | an entry with an edit to send is listed, and keeps its floor or building; one without has nothing to send, and the rule ends its request too | the item on its way and those looked for keep it; an open one is listed |
| `load`, where the page fails to show the floor | none: the entries were added in the same step | none |

Rulings (Claude, accepted on the product owner's instruction, 2027-01-02):

What the mechanism is for: a page that learns that a floor or building is deleted keeps the person's unsaved work there until they give it up in one place, and takes the floor off only when nothing of it is unsaved, shown or begun on. Weighed: (a) not learning of a deletion from a reading, and waiting for the next check, which leaves a listed name whose buttons do nothing until a check succeeds; (b) refusing "Let it all go" while a request is being made, which has a person wait for something that will never be sent; (c) keeping rulings 10 and 11, which held everywhere the review tried them, and removing what both faults rested on, a step that relied on state that another step had cleared. (c) was taken.

14. Ruling: the queue acts only on an entry that `entries` still holds. The one place is where `sendOne` comes back from making the request, made or not: it is the only wait that an entry can be taken out in, so the answer's path needs no second check. No path has to empty an entry's fields for a request that is being made. Cost if wrong: a removal added later that reaches an item on its way would need the same line after `send`.
15. Ruling: `learnGone` does not work out what was sent: its caller says it. The check and the reading take it before anything is learned or decided (`madeAs`): of a new building's first floor what the page has; else, of the additions that may have been made, one that differs from the page where any does. A refusal says nothing, and `bring` says what the building's addition made the floor with. Cost if wrong: where two additions with different names may have been made and the store had the one on the page, the floor stays listed until the person lets it go (`accepted-limits.md`, story 2.6, row 22).

Changes to the random runs, in the deletion runs alone: new floors and buildings sometimes share a name; a new floor that is listed may be renamed; nothing let go may be sent unless edited again; a new name's reply is lost more often also after the store made it, and its request is more often too old; the deletion more often takes a floor whose name has no answer, and that page then reads before a check. No least number was lowered. Two least numbers were added, each of 1: a deletion learned from a reading (2 in the run) and a new building's first floor that the store no longer has (1). They are met in few seeds, so another change of the runs' draws may lose them. With the reading's `learnGone` out, or `bring`'s, the run fails on its count; with the first floor's rule of `madeAs` out, it fails at seed 2. With M1's or M2's fault put back the runs pass: the unit tests alone see those two.

### Tests run after the second review

Container, `workerd`, Chromium. Type check: no error. Unit tests: 2,598, of which 2,590 passed and 8 skipped. `test:sites`: 4 passed. Build: succeeded.

- Server: `project-place-deletion*`, `project-news-random*`, `project-floors-random`, `project-conflict-random`, `project-save-names*`, `project-save-queue*`, `project-save-news`, `project-save-access`, `put-back*`: 276 tests in 15 files, all passed.
- Deletion runs, 250 orders of 220 steps: floors deleted 3,119, buildings 446; refused as not empty 2,298, as the last 497; a deletion met by a page that showed the floor 296, by one with unsaved work 598; let go 75.
- Browser, one run at a time: `project-deleted-floor` 12, `project-floors` 27, `conflict` 17, all passed.

### Recheck of these fixes (2027-01-02)

The second reviewer tried its failing cases and new ones against the fixes: no finding. Eight faults put in one at a time each failed a unit test, and the new browser test fails on the panel from before. Six runs in Chromium of the project file and the report while the floor shown is deleted (1280 and 375, with cancel, close and a second press, and where the floor waited for is deleted too) ended as they should.

One thing holds only because the page hides Rename on a deleted place: a new building's first floor that was renamed after its building was learned deleted would have that name taken for saved. `deferred-work.md` has it for the fifth part.

## Not checked

- WebKit (not installed here); a real screen reader; a finger's drag; Cloudflare.
- The other browser files are left to CI.
- Cancel and a second press for a project file at 375.
- The focus after "Let it all go" by a browser test.
- The tests for F1, F2, F3 and C1 in a browser at 375; the focus of a Viewer, who has no "Manage", when a row goes; a report of one floor whose floor is deleted (the code path of a deleted floor shown).
- Screenshots at 375 of the line above the map, the row and the window were looked at (with a long name the line covers a good part of the map); none at 1280.
