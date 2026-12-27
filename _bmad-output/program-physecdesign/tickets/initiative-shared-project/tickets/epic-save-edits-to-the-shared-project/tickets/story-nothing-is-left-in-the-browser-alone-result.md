---
title: "Nothing is left in the browser alone"
ticket: 9
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "1ee8b7e"
---

# Nothing is left in the browser alone: result

Paths are under `site-studio/`. Retention is saved for the project through the path that every other item uses. A shared project's materials window and CSV file have quantities alone. The notices name what is not saved. A browser test uses every control that an Editor is shown and reads the project's change log after each one. The data format stays 1. The package with no server keeps its costs, prices and browser draft.

## Verification & AC Proof

`every` is `browser-tests/every-control.spec.mjs`, `capacity` is `browser-tests/project-capacity.spec.mjs`, `store` is `server-tests/project-capacity.test.ts`, `queue` is `server-tests/project-save-drawn.test.ts`; each test is named by its first words.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-42 | `capacity` in `shared/savedItems.ts`, `server/project-room/` and `ITEM_KINDS` of `src/sync/itemKinds.js`; `src/CapacityPanel.jsx` | `capacity` "Retention and each device's inputs": one operation for each value, the device's form shows the same, a second member sees the same figures; `store` "are one item of the project" | Pass |
| E01-REQ-43 | `QuantitiesPanel` in `src/MaterialsPanel.jsx`; `bomToCsv` in `src/materials.js` | `capacity` "Materials lists what is proposed and existing" (Editor and Viewer, window and file); `tests/materials.test.mjs` "a shared project's CSV" | Pass |
| E01-REQ-44 | `costsUnavailable` in `src/projects/sharedProject.js` | the same browser test: "Costs are not available yet in a shared project." | Pass |
| E01-REQ-46 | unchanged from story 2.1 | `browser-tests/shared-project.spec.mjs` "Not available yet" | Pass |
| E01-REQ-48, INV-5 | every kind through `src/sync/` | `every` "Every control of an Editor", with a drawing dropped on the map; `capacity`; `project-walls` and `project-drawing` read the browser's storage | Pass, see the notes on the method below |
| E01-REQ-49 | `src/projects/projectsClient.js`, `sharedProject.js`, `src/sync/SaveStatus.jsx` | `projects`, `shared-project`, `view-only`, `unsaved-list` read the new words; a search of `src/`, `shared/`, `server/`, the README and the manual for the old sentences finds nothing | Pass |
| E01-REQ-51 | | 20 saves of one reader's position by hand, on the locally run server (below) | 20 of 20 within 2 seconds, the slowest 66 ms |
| E01-REQ-05, 06 for every kind | | `store` "is changed, and after a restart another member reads every value": one item of every kind, the store evicted, a Viewer reads every item as it was last answered, and reading adds nothing to the log. `capacity` closes the first browser before the second member opens. A restart of a server (2026-12-26, the pull request's first fix round): the built Worker under `wrangler dev` on this computer, one device of two, a wall, a route, a zone, a note, a floor's analysis settings and drawing placement, the capacity settings and a renamed building; every process of the server stopped by force and a new one started on the same data folder | Pass: the whole project read after the restart equals the one before, but for the server's time. The self-hosted server was not restarted |
| E01-REQ-22 for capacity settings | `placeOf` in `src/sync/unsavedList.js`; `goToUnsaved` in `src/App.jsx` | `capacity` "Unsaved capacity settings are listed"; `queue` "the capacity settings are one change for each edit" | Pass |
| E01-REQ-02, 20, 62 to 64 in the Capacity window | `src/sync/typedValues.js`, unchanged for this | `capacity` "Half typed values count as unsaved": retention, a bitrate and a port count, each with Escape, then an empty one | Pass |
| INV-1 | `server/project-room/projectItems.ts` | `store` "take the whole days" and "are refused to a Viewer": a refusal changes no table; one log entry for each change | Pass |
| INV-2 to INV-4 | the queue | `queue` "capacity settings made by two pages"; the random runs with capacity settings in them: every edit ends Saved or says why, and what reads Saved the store holds | Pass |

**Faults put in and taken out again**, each making its test fail: any identifier taken for the project's capacity settings; another page's settings taken for this page's own; a change that loses the values it does not name; capacity settings never saved (`every` and `capacity`); a price word in the materials window; a control that no list names (`every`).

**How `every` reads "one new log entry" and "after a reload":**

- The change log is read from the test server's own SQLite file. Before and after each control it is as long as the edits made it.
- A control that changes the project adds one entry that names the item and, for a change, the values. A new building makes two changes in its entry, the building and its floor.
- The page is reloaded after each group of controls, not after each control. The project file made after the reload is compared with the one made before. The drawing is imported again after a reload, which adds no entry. A floor with no drawing keeps no position, so its blank plan's place is not compared.
- A control is known by "place / kind / name". Two fields of one name in different views of a window count as one. The test gives the reader a switch port first, so that the Capacity window's Unassigned view has a field.

**E01-REQ-51, the times** (milliseconds from the release of the marker to the server's answer, Chromium, 2026-12-26, a development measurement): 56, 55, 57, 53, 56, 56, 54, 66, 53, 54, 54, 54, 50, 54, 55, 54, 56, 55, 53, 53. The header read Saved 2 to 4 ms later. The store then held the device at version 21.

**Looked at** at 1280 and 375 pixels, as an Editor and a Viewer, with a temporary spec, deleted after: the workspace with its notice, the Materials window, the Capacity window's views, unsaved retention and bitrate, the list, and the window opened from the list. This found the "Existing" column of the materials table cut off on a phone, which is fixed.

## Faults found and fixed on the way

- **Two-point alignment on a phone.** The shorter notice makes a phone's map a little taller than the room that the alignment keeps clear for its guide (360 px). Leaflet then zoomed out until the drawing was a dot, and two WebKit tests failed. The first fix here moved the fault without removing it; the separate review's M1 below is the fix that holds. Google Maps is unchanged.
- **Materials table on a phone**: see above.

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-26)

- **Capacity settings are the kind `capacity`**, one item under the project's identifier, on no floor (`floorId` null), in the table of the other items. A second addition is refused as changed. A project has none until the retention is first changed, so opening a project sends nothing. Cost if wrong: a change of the item's shape before release.
- **The Capacity window shows how each value stands**: a mark and, when unsaved, its reason by the retention and by each device's name. The retention has no mark until it was changed once.
- **The CSV file leaves out its two cost columns and says nothing else.** A line about costs would break the file's shape. The window says it.
- **The materials window of a shared project** has two totals (proposed and existing equipment, metres of cable) and the columns Item, Proposed and Existing.
- **The list's line for unsaved capacity settings** reads "Capacity settings", and choosing it opens the Capacity window.
- **The notices and the empty list** use the epic's wording of 2026-12-24 unchanged. Costs and photos are not named: there is nothing of them to lose, and their places say that they are not available.
- **The browser store has no account at all.** With the `accountId` option of `useProjectStore` went the option of the IndexedDB adapter, the notice of a claim and the wait of a write for a claim. The store reads and writes only data that no account owns. The claim that clears another account's draft stays.
- **The manual's pictures were not retaken.** Three that showed costs and revisions are removed with their sections.

## Review

Medium: two fresh reviewer subagents, each asked for on model `opus` at high effort, as the product owner instructed. Both reported Claude Opus 5.6 (`claude-opus-5-6`); neither could tell its effort. One had the shared rules, the store, the queue, the unit and server tests and the contracts into the page; the other the page, the styles, the browser tests and the documents. They reviewed `1ee8b7e..a964fd1`. No high finding, and no defect in the application's behaviour.

All findings were fixed. None was rejected.

| Finding | Fixed in | Proof |
| --- | --- | --- |
| Medium (test): the Unassigned view's PoE field was never used | The reader gets a switch port before the controls are collected; both its fields are used | `every` |
| Medium (test): a control listed as saving nothing could save late and pass | The log's length is kept from control to control and checked before each and at each reload | `every` |
| Low (test): one use marked every control of a pattern, such as each window's Close | Each window, device and page has its own use, and a pattern that takes two controls fails | `every` |
| Low (test): the restart test compared only the changed values | Every item is compared with what was last answered | `store`; seen to fail |
| Medium (manual): "Review design" was described as showing a summary | Corrected | read |
| Low (manual): "a typed value is saved after two seconds" was too broad; a picture under the wrong heading; a note on the save status that was no longer true | Corrected, and the PDF rebuilt | read |
| Low: TESTING.md did not name the new test | Added | read |
| Low: two comments described what is gone (`main.jsx`, `App.jsx`) | Corrected | read |
| Low: the deferred-work entry was still open | Closed | read |

Found after the review by the server tests named `project*`: `itemKinds.js` listed the kinds once as it loaded, so a kind that a test adds later was not seen. The kinds are listed as they are asked for again.

No fix of this review changes how a page or the server keeps state, so none was reviewed again. The separate review's fixes of story 8 (`typedValues.js`) were part of what these two reviewers read.

## Leftover notes

| Note | Verdict |
| --- | --- |
| Ticket 6: the Capacity window holds its device fields; retention is not saved | Done |
| Tickets 6, 7: the notices and the empty list need their final wording | Done |
| Tickets 7, 8: the manual's statements on where a design is kept, and its PDF | Done; the `deferred-work.md` entry of ticket 6 is closed. Its pictures are still those of 2026-12-21 |
| Ticket 8: retention is not saved | Done |
| Ticket 6: two switches of floor within a quarter of a second | Unchanged: story 3.1 |
| Ticket 6: a project with very many devices reads every label | Unchanged: story 2.11 |
| Ticket 7: an item that only the store has is not shown; one changed by someone else is looked at when this page edits it | Story 2.4, for capacity settings too |
| Ticket 8: no placement of another member is taken in, so three guards have no test for one | Story 2.4 |
| Ticket 8: on a phone two-point alignment's guide lies over most of the drawing | Unchanged, as in the prototype; the zoom fault beside it is fixed |
| `src/projects/projectAddress.js`: its header comment | Corrected when `develop` is merged, by the orchestrator |

## Checks

All on this computer, on 2026-12-26.

- On the final code: `npm run typecheck` and `npm run build` pass; `npm test` 1,765 pass; `npm run test:sites` 4 pass.
- On the final code: server files named `project*` and `token-routes`, 465 pass and 6 skipped (skips that were there before).
- On the final code: the random queue suites of the `project-save*` files at 2,500 seeds each, 152 tests pass. The counts in the files are 150 and 30 again.
- Browser, `webkit-iphone`, 21 files of the workspace and its session and message dialogs, after story 8's review fixes: 319 pass, 13 skip (as those tests do on that project), 1 failed. It was `every`: on a phone the coverage card lay over a handle that the test drags. The test now takes the card out of the way, and passes.
- Browser, Chromium: `session-in-place`, `window-messages`, `may-have-been-saved`, `membership` and `admin-projects`, 118 pass.
- Browser, on the final code: `every` and `capacity` in Chromium and `webkit-iphone`, 10 pass.
- Browser, on the final code, Chromium: the 15 other affected files (`view-only`, `shared-project`, `projects`, `unsaved-list`, `project-drawing`, `project-drawn`, `project-devices`, `save-state`, `save-settles`, `project-page`, `project-data`, `device-labels`, `project-walls`, `project-changes`, `pending-input`), 234 pass.

## Not verified

- A restart of a self-hosted or deployed server: the restart was made with `wrangler dev` on this computer (see E01-REQ-05, 06), and the test in the repository evicts the project's store.
- Real Google Maps: its alignment fit was not changed, and its handles rest on the Leaflet tests.
- A real phone and a real screen reader.
- The manual's text was not followed on a fresh installation, and the scripts that take its pictures still walk the earlier pages.
- The 2-second figure at acceptance size: stories 2.11 and 10.2.
- The whole server and browser suites, and the browser tests on CI's Linux, where text wraps differently and the machine is slower: `every` takes about 5 minutes in Chromium here.

## Separate review

A separate review of this ticket and of `a964fd1` ran after `6da6586`. It found no high finding, two medium, seven low and some nits. All are fixed in one commit, "SCRUM-430 Story 2.2: the separate review's findings on the last ticket are fixed".

| Finding | What was done | Proof |
| --- | --- | --- |
| M1: the alignment dot was only moved: a 140 m drawing was 1261 px wide on a map of 414 px or less, and 79 px at 424 to 464 px | `fitPlanForAlignment` has one rule for every height: the clear room is the map's height less 200 px, between 160 and 360 px, with the drawing 80 px above the middle as before. On a phone the guide takes at most 55 % of the map's height (`styles.css`), so that the drawing shows above it | `project-drawing` "Two-point alignment on a phone shows the whole width": 140 m drawing at map heights 359, 360, 419, 420, 460 and 540 px, one width at all six, two points chosen with the mouse; seen to fail at 359 px before. The 50 m tests pass |
| M2: nothing proved that the owner is checked in every transaction | A test | `project-data-owner` "the owner is looked at in every transaction"; seen to fail with an adapter that looks once |
| L1: 45.72 shortened to 45.7 was not sent, and the header said Saved | While a field holds a text it passed on, the next number is compared with the one passed on. A camera field reads that text as it is | `typed-values`, three tests, the first seen to fail; `project-drawing` "A width typed with more decimals"; `project-devices` "A camera's number typed, sent, and then shortened" |
| L2: "Dismiss notification" raced the message | The message's timer is held, again after each reload | `every` |
| L3: fixed waits of 700 ms before points on the drawing | `mapStill` before each | `every`, `view-only` |
| L4: states that `every` does not open were not named | Named in its header with the tests that cover them; a test for the PDF that cannot be read and the pages of thumbnails, which had none; a name typed into a new route, zone and wall and read back from the log | `project-drawing` "A PDF that cannot be read"; `every` |
| L5: a disabled control could pass as saving nothing | It must be enabled before it is used | `every` |
| L6: the estimate editor with no server had no browser test | A test | `capacity` "No server: an accessory line is added" |
| L7: an axe exclusion covered the estimate's list | Removed; the quantities list passes without it | `view-only` |
| Nit: the reason given for "Open saved project" | Corrected | `every` |
| Nit: how long a Google key lasts | It is kept in the page's memory alone, until the project's page is reloaded or left. The window and the manual say so | read |
| Nit: README on photos and on undo; the manual's chapter 8 title and the revisions limit in `COVERAGE.md` | Corrected, and the PDF rebuilt | read |
| Nit: branches of `MaterialsPanel` for a person who may not edit | Removed, as only the build with no server draws it | `capacity` "No server" |

**Ruling (Claude, accepted on the product owner's instruction, 2026-12-26):** the guide of the alignment is made shorter on a phone, which the finding did not ask for. With the drawing's whole width on the map, the guide of 330 px lay over all of it on a map of about 360 px, so no point could be chosen. Its body scrolls. A map of 600 px or more, and every window wider than 850 px, are as before. Cost if wrong: one rule of CSS, and the guide's words take more scrolling.

This changes how a page keeps state (L1), so it was reviewed again by a fresh agent: see the second and third reviews below.

Checks (2026-12-26): type check and build pass; `npm test` 1769 pass; `typed-values`, `project-data-owner` and `project-storage` 46 pass; the manual's PDF rebuilt (67 pages). Browser, Chromium and `webkit-iphone`, on `every-control`, `view-only`, `project-drawing`, `project-devices`, `project-drawn`, `project-capacity`, `project-walls`, `unsaved-list`, `save-state` and `pending-input`: 227 pass, 13 skip and 2 fail, both `every-control` on a fault of the test as it was being written (the name typed into a new item); with that fixed, `every-control` passes in both.

Not verified: a real phone, where the guide's scrolling and the drawing's size have to be tried; Google Maps' fit for alignment, which is unchanged; a map lower than 359 px, as in a phone held sideways, where the drawing's height may pass the top of the map.

## Second review

A second separate review, of `0307fd8`, found the earlier findings fixed and three small points.

| Point | Verdict | What was done | Proof |
| --- | --- | --- | --- |
| A camera number whose shown text was typed again unchanged counted as passed on, so that typing it once more sent the rounded number | Fixed | A number counts as passed on only when it differs from the one before (`commit` in `typedValues.js`) | `typed-values` "does not count as passed on" and `project-devices` "A camera's shown number typed again unchanged"; both seen to fail before |
| On a map lower than 360 px the drawing is small and mostly under the address search | Fixed | At a width of 850 px or less the address search is hidden, from everyone, while the alignment waits for points on the drawing. It keeps its text and is back for the points on the map. The comment in `fitPlanForAlignment` and the test's title say what is true of lower maps | `project-drawing`, at 375 x 548: the search hidden, two points chosen well apart, the search back with its text at the map step; seen to fail before |
| Someone else's change smaller than what a field shows leaves the number sent in place | Deferred | Recorded in `deferred-work.md`, owner version 6 story 2.4 | read |

**Ruling (Claude, accepted on the product owner's instruction, 2026-12-26):** the address search makes way for the points on the drawing only. The manual does not say that it is there at that step, so it is unchanged.

## Third review

A third review, of `8997cb8`, found nothing high or medium, and found the change that keeps the value correct on every path. It left two small points, both fixed.

| Point | Verdict | What was done | Proof |
| --- | --- | --- | --- |
| The comment in `fitPlanForAlignment` said that the address search is taken away on a map lower than 360 px | Fixed | It says that the rule goes by width: 850 px or less, at any map height | read |
| The phone alignment test did not go back to the drawing step or cancel | Fixed | After "Match building" the test goes Back (the search hidden again), then Cancel (the search visible with its text) | `project-drawing`, Chromium and `webkit-iphone` |

## Whole-story review and the pull request's first fix round (2026-12-26)

A review of the whole story by a fresh agent, with pull request 53's first review and its CI run. Paths are under `site-studio/` unless they start otherwise.

| Finding | Verdict | What was done | Proof |
| --- | --- | --- | --- |
| F1 (medium): an edit made only by a touch drag was lost when the session had ended | Fixed | The workspace tells `main.jsx` when something is not saved (`onUnsaved`), which counts as something done, so the page stays under the session-ended dialog | `project-devices` "A camera moved by a touch drag alone", Chromium, with touches sent through its protocol; seen to fail without the fix |
| F2 (low): after `two_step_setup_required` or `account_changed` the queue could stay stopped | Fixed | The queue reads the session with the waits of a signed-out refusal and goes on once the page's account is signed in and owes no set-up (`createItemQueue`). The first account signed in again in another tab, before the page has loaded again, is covered for the queue; buildings' and floors' closed forms are story 2.3's | `project-save-queue`, two tests; seen to fail |
| F3: additions that can arrive late | Recorded | `deferred-work.md`, story 2.4 | read |
| F4: leftover notes with an owner and no entry | Recorded | `deferred-work.md`, one entry for each owner, but two each for stories 2.4 and 3.1; story 2.20's file points to the ruling on an imported device's identifier | read |
| F5: the root `AGENTS.md` was out of date | Fixed | Story 12.2 is next; 2.2 is built | read |
| F6 (low): no test of every refusal sentence | Fixed | `tests/refusal-reasons.test.mjs`, every kind and value | `npm test` |
| F7 (low): "Include survey photos" in a shared project's report window | Fixed | Left out of a shared project; the build with no server keeps it | `every-control` and `view-only`, which fail for a control their lists do not name |
| F8: two statements of the README were true only with no server | Fixed | They say so | read |
| F9: two stale lines in results | Fixed | | read |
| F10: the last fixes of tickets 2, 6 and 7 | Noted | A line in each of their results | read |

Verdicts on leftover notes without an entry: the installed `vite` 6.4.2 (ticket 8) was this computer's checkout alone, and a fresh `npm ci` installs 6.4.6, so nothing is done. That the exported file trims the spaces around a name (ticket 6) is answered by that ticket's ruling of 2026-12-25.

From the pull request's review: a refusal's field counts the request's own changes, also when a building's or a floor's comes first (`project-drawn-items`); one pixel of rounding is taken as one whatever the arithmetic makes of it (`drawing`); the README and the manual say when a typed value is taken and saved, and the manual's PDF is rebuilt; ticket 9's story file says that the window, not the CSV file, says that costs are not available; the restart was made (E01-REQ-05, 06 above).

CI at `4bc7ec6`: two browser tests of `project-data` (Chromium and `webkit-iphone`) failed because the helper signed out in a second tab before the first had sent the typed device name, two seconds after it was typed. The save was then refused, the page read that the other account was signed in and loaded again, as story 1.6 has it, and so showed the full sign-in page instead of the dialog. The helper now waits until the name is saved. `user-detail` "Last administrator" read the reason before the Users read was back; it now waits for it.

Local checks of the round: type check, build, `npm test` (1890) and `test:sites` pass; server files named `project-*`, 362 pass. Browser, both projects, `project-data`, `user-detail`, `project-drawing`, `session-in-place`, `project-devices`, `save-settles`, `every-control` and `view-only`: 374 pass, 6 skip and 2 fail, both in `webkit-iphone`. `every-control` failed once on a press of "Project & layers" that did not come through, once, run alone, on the test's own reading of the server's file while the server wrote it ("database is locked"; the reading now waits for the lock), and then passed. `session-in-place` "Read after a change refused: a sign-out-others with no answer" passed alone: in the failed run a read of the access tokens, still under way when the test ended the session, opened the dialog before the press. That test is older than this story and is unchanged. The two tests that failed in CI passed 5 times each in both projects.

## Third review of the pull request round

A review of `1eee0f3` by a fresh agent found no fault in the application's code and five findings. Four are fixed; one is recorded.

| Finding | Verdict | What was done | Proof |
| --- | --- | --- | --- |
| Nothing pinned that only one wait for the session runs at a time | Fixed | A test | `project-save-queue` "one wait for the session at a time"; seen to fail with `mine === turn` taken out |
| `session-in-place` "a sign-out-others with no answer" could have its dialog opened before the press | Fixed | The test waits for the read of the access tokens | `session-in-place`, Chromium and `webkit-iphone` |
| A shared project's report could advise leaving out survey photos, which its window does not offer | Fixed | The advice is given only for a report that holds photos | `tests/device-labels.test.mjs` "a report that is too large" |
| Statements in the README, a comment of `main.jsx` and this file | Fixed | Corrected | read |
| The queue learns things of the session that the page is not told | Recorded | `deferred-work.md`, story 2.3 | read |

## Walkthrough

Done on 2026-12-26 by the orchestrator, on the merged story (`4bc7ec6`), in Chromium at 1280 x 800 and 375 x 740, as an Editor who then became a Viewer. A script used the controls, and every step was looked at in pictures, 45 in all, which are not kept. No page error, and no page wider than the window.

- **Editor:** a drawing, a camera, a reader, a switch, a cable route, a wall, an obstruction, a zone, an analysis area, two notes and a second floor were made, said Saved, and were there after a reload. The page said that the drawing has to be imported again, and it came back at its saved place. The Capacity and Materials windows were opened; no capacity value was changed.
- **Server out of reach:** the changed name was marked Unsaved and listed with its reason, and was saved by itself once the server was back.
- **Session ended during an edit:** after signing in again in the dialog, the edit was there and saved.
- **Editor made a Viewer with an unsaved edit:** the page became view-only and still listed the edit, as one that may have been saved.
- **Viewer:** the design was shown, with no control that edits.
- **Seen, and older than this story:** on a phone the map's scale bar lies over the tools and the open project panel (`deferred-work.md`).

Not looked at in this walkthrough: real map images, a real phone, WebKit.
