---
title: "Unsaved work on a deleted floor can be added again, and the whole is described"
ticket: 5
status: done
interactive: false
review: "the builder's own reading; a separate review and a walk through the app, whose findings are fixed (section \"Separate review\"); the fixes were not reviewed again"
baseline_revision: "f09617d1c129fea67c4d01325aef38ece620fab2"
---

# Unsaved work on a deleted floor can be added again, and the whole is described: result

Paths are under `site-studio/`. The window of a deleted floor with unsaved work has "Add it again as a new floor". The page puts a new floor on with everything that it has on the deleted one, each under a new identifier, and only then gives up the old floor's work, in one step. Additions on a floor that the store does not have wait for the floor. A kept edit on a deleted floor stays in the offer. The manual says how floors are loaded and deleted. No server file and nothing in `shared/` changed.

## What is where

- `src/floorAgain.js` (new: the floor that is made from the deleted one, its building, the new identifiers and device numbers), `src/sync/saveQueue.js` (`addAgain`; `claim` and `giveUp`, which `letGo` and `addAgain` share; an addition waits for its floor; the name of a new building's first floor goes with the building's addition; `hasGone`), `src/App.jsx`, `src/DeletedPanel.jsx`, `src/FloorManager.jsx` (Remove asks first where something goes with it), `src/account/putBack.js` (`deletedUnder`), `src/projects/projectChanges.js`, `src/projects/sharedProject.js` (the words, `withAdded` with the floor's name), `src/sync/itemKinds.js` (`floorKinds`).
- `docs/user-manual/`: chapters 5 to 9, `COVERAGE.md`, the edition line, the picture of the list of buildings and floors, and the PDF.

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E06-REQ-61 | met | `tests/floor-again.test.mjs` (every kind that a floor holds, no old identifier anywhere, a name alone, pressed twice, busy); `server-tests/project-floor-again.test.ts` (the store's values are the page's, numbers from the server); `browser-tests/project-floor-again.spec.mjs` at 1280 and 375, by keyboard, three cameras and a route placed without a connection |
| E06-REQ-62 | met | unit (a new building; the one of that name in other letters); server (two floors of a deleted building into one new building) |
| E06-REQ-63 | met | unit (no answer; name taken; project full; corrected, all go; after a reload, by kept edits put back); `tests/deleted-places.test.mjs`; browser (name taken, at both widths) |
| E06-REQ-64 | met | unit (the page throws as it draws; does not draw; the role goes; on its way): the old floor and every row as they were, nothing sent |
| E06-REQ-65 | met | unit (one device of the new floor refused: it and the route on it stay, the rest is saved); browser (the floor refused for its name) |
| E06-REQ-66 | met | `tests/put-back.test.mjs`, `tests/floor-again.test.mjs`; `server-tests/put-back-random.test.ts`, which now deletes floors; browser (another member signs in: Put back leaves them, Copy, Discard) |
| E06-REQ-67 | met | `server-tests/project-floor-again.test.ts`: one floor and each one of the last two, both orders, the answer of neither, either or both lost (16 cases, the queue and its deletion on the project's room); browser (the last two) |
| E06-REQ-68 | met, steps not followed by hand | the manual; the quoted texts against the source; the steps of deletion run once in the app and their texts read; the PDF built (90 pages), pages 64 to 69 looked at |

"The whole", first line of Done when: `browser-tests/project-floor-again.spec.mjs`, two people, three buildings and ten floors, at 1280 and 375: one reading at opening, each other floor asked for once, the schedule, the report of all floors and the project file hold all ten; Materials and Capacity open without a further reading. The rest of the walk is the orchestrator's.

What is on its way or looked for on the old floor refuses the press, with a line. A save without an answer is given up with the rest, and the page says that some of it may have been saved. Undo and redo: a shared project has none, so no earlier step can bring an old identifier back.

## Rulings (Claude, accepted on the product owner's instruction, 2027-01-02)

29. Ruling: the queue takes the step itself (`addAgain`): it checks as "Let it all go" does, has the page draw the new floor while it sends and judges nothing, and only then gives up the old floor's work. Cost if wrong: one method.
30. Ruling: a floor added again is opened only once the store has it, as every new floor (E03-REQ-47), and then as one that was added (E03-REQ-50). "Go to" for an item on it goes to the floor's row. Cost if wrong: `accepted-limits.md`, story 2.6, row 28.
31. Ruling: "Remove" of a new floor or building that has something unsaved on it asks first. Before this part such a floor could hold nothing, and one press would now drop all of it. Cost if wrong: one press more.
32. Ruling: the button counts the items that a floor keeps in lists. A drawing's place and the analysis settings go too and are not counted; nor does the button say "with 0 items". Cost if wrong: one line.
33. Ruling: "busy" is what is on its way or looked for, and what is begun (a shape, a note, a typed value, a name in a form), and a text kept since the role was lost. Cost if wrong: one press more.
34. Ruling: where something on the floor names an item that is not on it, nothing is added and the page says so. No way to this is known: a device cannot be deleted in a shared project. Cost if wrong: `deferred-work.md`.
35. Ruling: "the building of that name" is the first on the page, not deleted, by the store's own rule for one name, saved or not. A new building's first floor is sent under the floor's name, not "Ground floor". Cost if wrong: one line of `floorAgain.js`.
36. Ruling: a kept edit is on a deleted floor where the page knows of the deletion, or where the project, read after the edit was kept, has no such floor and no kept addition makes it. A kept addition of the deleted floor itself stays too. Three expectations of `put-back` changed from "what it belongs to is not in the project" to this. Cost if wrong: row 32.
37. Ruling: the list of requests made on a saved floor (`madeOnSaved`, story 3) is taken out. With additions waiting for their floor, no request is made on a floor or in a building that the store does not have. Cost if wrong: a floor marked deleted one check too early.
38. Ruling: a new floor in a deleted building that is let go takes with it all that the queue knows of it. Cost if wrong: none seen.
39. Ruling: `known` answers nothing for what is on a deleted floor, as `saved` and `mayHold` did already. Cost if wrong: one condition.
40. Ruling: the random runs with floors added again are runs of their own (as ruling 28), and no least number asks for a route added again or for a second building of a deleted one's name, which too few runs reach. Fixed tests have both.
41. Ruling: two changes to the model of the random runs, each for a failure that was the model's and happens without this part: what was let go and stayed on the page as it was, set to the same value, is no edit in the deletion runs too (seeds 823 and 2465); and a page that was just drawn is looked at only once what that has the queue judge is judged (seeds 283 and 1735). Seed 283 failed the same way on the source from before.
42. Ruling: in the window of a deleted building there is one button for each of its floors with something unsaved, which names the floor; a floor's own window keeps its words. The window closes after each press, so a second floor needs the window again. Cost if wrong: one press more for each further floor.
43. Ruling: `isHolding` stays, against finding L4. It does change a result: where the queue had stopped and a request of the deleted floor was due to be sent again, `take` of the new floor clears the stop and would send that request before the old floor is let go. A unit test now fails without it, and the comments say what it is for. `show` may throw or answer false only when it did not draw, as written at `addAgain`. Cost if wrong: one variable.
44. Ruling: "Let it all go" answers a page that failed as "Add it again" does (finding L1), as both end in `giveUp`. Cost if wrong: one line.
45. Ruling: the buttons of the window wrap in their row, and below 600 px lie one below the other. A floor's name longer than the window breaks inside its button, which grows. Cost if wrong: one rule of `shared-project.css`.

## Separate review

The findings of the separate review (M1, L1 to L4, and two more) and of a walk through the app (W1), fixed in one round, 2027-01-02. Nothing of how data is kept changed: nothing in `shared/`, no server file, and neither the form of kept edits nor what is sent for an item.

| ID | Finding | What was done | Test that fails without it |
| --- | --- | --- | --- |
| M1 | A deleted building's window lists all floors, but its one button added one floor and did not say which | One button for each floor with something unsaved (ruling 42); the manual | `project-floor-again`, the building with two floors, at 1280 and 375 |
| W1 | The window's buttons cut their texts off; a long one ran out of the window on the left | Ruling 45 | `expectWholeButtons` in the floor's window and the building's, at both widths, with names of 80 letters. It measures where the text and the button lie: `scrollWidth` did not see a row that ran out to the left |
| L1 | A page that failed as the old work was let go still said it was added again | `addAgain` and `letGo` answer `isFailed`; no message (ruling 44) | unit, both ways out |
| L2 | Items of a new building's first floor named a floor that has no row | The line names the building | unit |
| L3 | Guards without a test | A test for each | unit: looked for in the project (`claim`, both ways out); `known` of a deleted floor's drawing's place; `taken` in `floorAgain`; `hasGone` of a new floor that was let go (`dropped`). Browser: a text kept since the role was lost, and "Save again" followed as the line says |
| L4 | `isHolding` seemed to change nothing | Kept (ruling 43) | unit: nothing of the deleted floor is sent between the new floor and the letting go |
| More | A first `compose` that throws said that something is missing | `made` stays undefined there | `project-floor-again`, the name taken: a made-up failure of the identifiers |
| More | The manual said "For an Editor" of adding again only | Said of "Let it all go" too | none: manual |

Each of these tests was seen to fail with its line taken out or put back as before, then the line was restored.

The manual's chapter 7 says the buttons of a building's window, that the window closes after each press, the waiting line of a new building, and the line about a typed text. The PDF was built again with `docs/user-manual/tools/build-pdf.mjs` (91 pages), and page 67 was looked at.

Tests after these fixes (container, `workerd`, Chromium, nothing on Cloudflare): type check no error; build succeeded; unit tests 2,655, of which 2,647 passed and 8 skipped (`tests/floor-again.test.mjs`: 27); `test:sites` 4 passed; server `project-floor-again* put-back*` 74 in 5 files, all passed; browser `project-floor-again project-deleted-floor delete-floor shared-classes` 46, all passed.

Not checked after the fixes: WebKit; a real screen reader; a finger; the other browser and server files, which CI runs; the manual was not followed step by step by hand.

## Found while building, and fixed

| Found by | What | Fix |
| --- | --- | --- |
| the new random runs | A new floor in a deleted building, let go with "Let it all go" (story 3's code): its drawing's place was taken for deleted by the person. It could hold nothing before this part | ruling 38 |
| the put-back runs, with floors deleted | A kept addition of a floor that the page had dropped as deleted was taken out of the browser and then not taken up by the page: lost | ruling 36, `hasGone` |
| ten times the seeds, seed 672 (also on the source from before) | After "Let it all go", `known` said that the store held the drawing's place as the page had it | ruling 39 |

## Faults put in

Run once each, then taken out.

| Fault | Failed |
| --- | --- |
| A route that keeps its old devices | 6 unit tests, 2 server tests of `project-floor-again` |
| The old floor let go first | 11 unit tests, 2 server tests, the random run |
| An item sent before its floor | 6 unit tests. The server tests answer at once and do not see it |
| A kept edit of a deleted floor called saved | 1 unit test, the put-back runs |

## Random runs with ten times the seeds

2,500 orders of 220 steps each of: the floor runs (story 2), all passed; the deletion runs (story 3); the runs with floors added again. The first run found the faults of the table above and of ruling 41. The second, after the fixes: 22 of 30 ranges of 250 passed, and 8 failed on a least number alone, which is set for one range (`deleted floor kept as shown` 25 or 29 of 30; `deletion learned from a reading` or `first floor of a new building that the store no longer has` 0 of 1). No check of a run failed.

## Older tests changed

`tests/deleted-places.test.mjs`: ruling 7's test had an item sent on a floor that was not saved, which now waits. `tests/put-back.test.mjs` and `server-tests/put-back.test.ts`: ruling 36. `server-tests/put-back-helpers.ts` takes `onPlaces` and can delete a floor.

## Tests run

Container, `workerd`, Chromium. Nothing on Cloudflare. Type check: no error. Build: succeeded. Unit tests: 2,649, of which 2,641 passed and 8 skipped (`tests/floor-again.test.mjs` alone: 21). `test:sites`: 4 passed.

- Server: `project-place-deletion*`, `project-news-random*`, `project-floors-random`, `project-conflict-random`, `put-back*`, `project-kept-random`, `project-save*`, `project-floor*`: 512 tests in 28 files, all passed.
- Browser, on the last build but for a comment, one run at a time: `project-floor-again` 8; `project-deleted-floor delete-floor` 21; `conflict project-news-changes` 52; `put-back view-only` 35; `every-control` 1; all passed.
- Browser, on a build before the last small edits (the look of the question of Remove, and `known`): `project-floors project-changes shared-project shared-classes` 73; `another-account unsaved-list` 53; `kept-offer every-control` 32; all passed.
- One run of `put-back view-only every-control` together was stopped by the 590 s limit; its servers were stopped by their process ids and the files were run in two runs.

## Not checked

- WebKit (not installed here); a real screen reader; a finger; Cloudflare.
- The walk through the app for the lines of Done when after the first (the orchestrator's).
- The manual was not followed step by step by hand.
- In a browser: a Viewer at the window of a deleted floor (a unit test has the queue's refusal, and the page gives no button); the new floor in a new building; a note with photos.
- The other browser files, which are left to CI.

## Review of the whole story

The findings of the review of the whole of story 2.6 (at d03ba94), each checked against the code, fixed in one round, 2027-01-02. Nothing of how data is kept changed: nothing in `shared/`, no server file, and neither the form of kept edits nor what is sent. Paths are under `site-studio/` where not said otherwise.

| ID | Finding | What was done | Test that fails without it |
| --- | --- | --- | --- |
| M1 | A floor chosen while the answer to one's own deletion was out, and still being read as the answer came, gave way to the next floor in the list (E06-REQ-14) | `followDeletion` (`src/App.jsx`) opens no next floor while a floor is chosen (ruling 46) | `delete-floor`, "a floor chosen while the answer is out", at 1280 and 375 |
| L1 | Where the news of one's own deletion came before its answer, the export window offered the report of the deleted floor, and Preview failed | The window is given no floor that is gone, whoever deleted it | `delete-floor`, "the export window offers no report of the floor shown", at 1280 and 375 |
| L2 | `accepted-limits.md`, story 2.6, row 12, said that a page of the earlier build goes on checking | Corrected. Read in the source at eab60cb: its check's schema names no deleted floor or building, so each answer that tells of one is unusable, and after four the page says to reload | none: a record |
| L3 | Two lines of `src/restoredDesign.js` had no test | The restore test has two cameras to renumber and a cable between them | `place-deletion`, "the added floor and the new names stay" |
| L4 | Three lines without a test | One assertion or test each: a deletion refused as two-step verification is owed; "the server is updating" is not "not connected"; an addition refused earlier takes "its floor was deleted" | `place-deletion` (two), `deleted-places` |
| L5 | The manual left out "*name* may have been deleted." | A row in chapter 7's table; the PDF built again (91 pages) | none: manual |
| L6 | The epic had one block twice | The second copy, equal line for line, removed | none: a record |
| More | The rule for a name's form open on a floor or building stood three times | `isFormOpenOn` in `src/deletedPlaces.js`, used by all three (ruling 47) | `place-deletion`, "a value typed, a name typed in a form"; no new test |

Each new browser test and assertion was seen to fail with its line taken out or put back as before, then the line was restored.

### Rulings (Claude, accepted on the product owner's instruction, 2027-01-02)

46. Ruling: after one's own deletion of the floor shown, a floor that the person chose and that is still being read counts over the next one in the list. The deleted floor stays, with its line, until that floor is there. Cost if wrong, or if that floor cannot be read: the deleted floor stays shown and the person chooses again.
47. Ruling: the three places that ask whether a name's form is open on a place use one function. The renaming of a floor in a building stays asked apart, by the two places that count a building's floors. Cost if wrong: one function.

### Tests run

Container, `workerd`, Chromium. Nothing on Cloudflare. Type check: no error. Build: succeeded. Unit tests: 2,657, of which 2,649 passed and 8 skipped. Browser: `delete-floor project-deleted-floor` 25; `project-floors project-floor-again pending-input` 59; all passed.

Not checked: WebKit; a real screen reader; a finger; the server suite and the other browser files, which CI runs.

## Walk through the app

By the orchestrator, 2027-01-02, Chromium against the built Worker on this computer, on the source of the last fixes above. Two people with accounts, an Editor and an administrator, and a Viewer, in one project on three pages at once, at 1280 and at 375 wide; each step looked at as a picture or read from the page.

| What was done | What was seen |
| --- | --- |
| A floor with a camera and a wall deleted; a building with a floor deleted | Refused, with what is there, by name |
| The Editor without a connection places two cameras on Loft and presses Delete for Cellar; the other deletes Loft; the connection comes back | "It is not known yet whether Cellar was deleted. This page asks again by itself.", and then "Cellar deleted."; Loft stays with its line and "2 items not saved" |
| The Viewer, who has Loft open | "Loft was deleted by someone else"; no control to delete or manage |
| The Editor is made a Viewer with the window of Loft open, and an Editor again | Add again and Let it all go leave the window, and come back; nothing is lost |
| Add it again | One new floor with both cameras, saved and opened; the other two see it, the store holds each once |
| A camera on Shed without a connection; the other deletes Shed and its building | Added again into a new building of that name |
| Let it all go | Nothing is sent; the floor goes once another is chosen |
| Three floors of 9.7 MB (760 routes of 500 points, 3,000 of 60) | The project opens in 1.2 s, and each other floor in about 3 s after it is chosen; checks go on |
| Two people at random for 10, 6 and 5 minutes, each now and then without a connection: cameras, floors added, deleted and chosen, added again | 469 cameras placed, 469 stored once under 469 numbers, and both pages agree with the store floor by floor; no error on a page. Few floors were added again (3) |

Found: the texts of the window's buttons were cut off (W1 above, fixed and looked at again). A second click of a double click on "Add it again" falls on what lies under the window, as it does for every window; no second floor is made.

Not walked: WebKit, a finger, a screen reader, an access token, and a page of the earlier build.

## Pull request review, second round

Six minor comments on pull request 65, each checked against the code, 2027-01-02. Nothing of how data is kept changed. Paths are under `site-studio/` where not said otherwise.

| Comment | What was done |
| --- | --- |
| A refusal of one's own deletion that came after the page was closed still changed the role and called the session handler | `src/projects/projectChanges.js` passes it on only while the page is open, as a save's refusal is (ruling 48). `tests/place-deletion.test.mjs`, "a refusal that comes after the page was closed", fails without it |
| `storeWrong` was asserted after a deletion alone | `server-tests/news-runs.ts` asserts it after each step and after `answerAll`. Seen to fail with a note made by an ordinary save |
| The height of the line was measured once after a change of layout | `browser-tests/project-deleted-floor.spec.mjs` polls it. Seen to fail at both widths with an impossible limit |
| The made store of "Put back" refused a floor's deletion for a device or a note alone | `server-tests/put-back-helpers.ts` asks `goesWithFloor`, as the server does. Floors deleted in `put-back-random`: 248 (279 before), least number 10; no change of the mix |
| "A refused name goes again" came up 3 times in 250 orders, least number 1 | The mix of `ownDeletionRuns` alone (ruling 49): 27 times, least number 10 |
| The root `README.md` listed built things as "Specified, not built" | Moved: others' edits appearing and the resolving of conflicts; the self-hosted set-up and Docker images (story 2.21). Recovery and updates from the interface stay there |

The mix: a new floor more often takes a shared name that the agent has just taken (0.65 for 0.35, 0.9 for 0.6); the person waits for the answer; the page makes a check before it deletes the floor that has the name; and a deletion is chosen more often (11 for 8), without which "deleted floor kept as shown" fell below its least number of 30 (it is 40 now, 34 before). With seeds 251 to 500, tried once and not kept, the name went again 16 times. The runs with floors added again keep their mix, and their counts are the same as before. The other two least numbers of 1, in the runs of part 3, are not touched: this mix is not theirs.

### Rulings (Claude, accepted on the product owner's instruction, 2027-01-02)

48. Ruling: a refusal that comes after the page was closed says nothing of the person to it. The deletion still ends with its outcome, and a page that stopped only while another account was signed in learns of its role or session by its next request. Cost if wrong: that page learns it one request later.
49. Ruling: the changed mix is for the runs that ask for the count, not for those with floors added again. Cost if wrong: one condition in `news-runs.ts`.

### Tests run

Container, `workerd`, Chromium. Nothing on Cloudflare. Type check: no error. Build: succeeded. Unit tests: 2,658, of which 2,650 passed and 8 skipped. Server: `project-conflict-random`, `project-floor-again*`, `project-floors-random`, `project-news-random*`, `project-place-deletion*`, `put-back*`: 86 tests in 12 files, all passed. Browser: `project-deleted-floor` 12, all passed.
