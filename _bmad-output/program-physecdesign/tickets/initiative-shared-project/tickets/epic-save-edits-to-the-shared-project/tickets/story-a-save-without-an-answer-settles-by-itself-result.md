---
title: "A save without an answer settles by itself"
ticket: 4
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "4073536a15ca7b71437a9dd181280b56a770c1bc"
---

# A save without an answer settles by itself: result

Paths are under `site-studio/`. A save that got no answer is sent again by itself, with the same identifier, until it is answered. One that is too old for that is looked for in the project. Edits wait on the page while the session has ended, and go once the same person is back. Additions and renames of buildings and floors are in the same status and list; their form still settles them, and once it is closed the page looks for the change itself. The whole story was built: the cut before E01-REQ-29 and 55 was not made. No rule of the server changed.

## Verification & AC Proof

`settles` is `server-tests/project-save-settles.test.ts` and `client` is `server-tests/project-changes-client.test.ts` (unit tests of the page's part), `store` is `server-tests/project-obstructions.test.ts`, `browser` is `browser-tests/save-settles.spec.mjs`; each test is named by its first words.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-23 | `src/sync/saveQueue.js`, `leftOpen`, `tryLater`, `waitAfter` | `settles` "no answer five times running" (after 2, 5, 15, 30 and 30 seconds, one request); `browser` "The reply to a save is lost" | Pass |
| E01-REQ-24 | Unchanged: `server/objects/tokenOperations.ts` | `store` "a change whose reply was lost, then someone else's"; `browser` "The reply to a save is lost" (the wall is at version 2) | Pass |
| E01-REQ-53 | `src/sync/arrived.js`, `whatBecame`; `decide` in `saveQueue.js` | `settles` "too old to be sent again": additions, changes and deletions, each more than 24 hours old, refused as expired and refused as from the future; `browser` "Too old to be sent again" | Pass |
| E01-REQ-53, 57 | `decide`; `take` for an edit made as the reading ends | `settles` "with a second edit, or a deletion, waiting behind it", "an addition found changed" (two) | Pass |
| E01-REQ-61 | `readProjectFor` in `src/projects/projectsClient.js`; `lookFor` in `createItemQueue`, `src/projects/projectChanges.js` | `client` "the project is read first and the session after it"; `settles` "another account's, or a session"; `browser` "Another account is signed in" | Pass |
| E01-REQ-65 | `next` and `settle`; an item with an open request sends nothing else | `settles` "held while the addition", "the addition without an answer is then refused"; `browser` "A new wall removed" (two) | Pass |
| E01-REQ-29 | `tell` and `rowOf` in `createItemSaver`; `src/sync/unsavedList.js` | `client` "each kind of save"; `browser` "A floor added, its answer held back" | Pass |
| E01-REQ-55 | `lookForClosed` and `stillOpen` in `createItemSaver` | `client` "the form is closed", "closed, and" (two); `browser` "A floor without an answer, then Cancel" (three) | Pass |
| E01-REQ-30 | `resume` of the queue; `readInVain` in `src/projects/ProjectPage.jsx` | `browser` "The session ends with two edits", "The session asks for two-step set-up", both with the project not readable afterwards | Pass |
| E01-REQ-52 | `toLookFor`, `lookForAll` and `reasonOf` in `saveQueue.js`; `MAY_BE` in `src/sync/unsavedReasons.js` | `settles` "refused before the store looked, after a lost reply" (nine tests); `browser` "The session ends as a save", "The person is made a Viewer" and "removed" (two each) | Pass |
| INV-2 | One line for each state; "not saved:" only when it is known | `settles`, the random runs: no wall is Saved unless the store holds it so, and no line says "not saved:" of what is | Pass |
| INV-3 | A version that was read is the base of an edit only when this page's own change made it, or the page has shown it | `settles`, the random runs "with someone else at work"; `store` as above | Pass |
| INV-4 | An open request keeps the item's later edits | `settles`, `browser`, as above | Pass |
| Must not change: the form | `FloorManager.jsx`; some messages of the form changed, by the ruling on E01-REQ-52 (see "Separate review") | `project-changes`, `shared-project`, `view-only`, `project-page` in Chromium | Pass, but for two tests of `view-only` that named what this story changes |
| Accessibility | Shared classes; the form's field gets the focus from its row | axe on the status and the list with each new kind of row; `expectSharedClasses` | Pass |

Runs of the build, before the separate review (the runs after its fixes are under "Separate review"): type check and build pass; `npm test` 1,721 pass; the server files `project-save-queue`, `project-save-settles`, `project-changes`, `project-changes-client` and `project-obstructions` 182 pass. In Chromium `save-settles`, `save-state`, `unsaved-list`, `project-changes`, `shared-project`, `view-only`, `project-walls` and `project-page`: 104 pass. In the phone project (WebKit) `save-settles` and `unsaved-list`: 30 pass, and 4 are for the desktop alone. After these runs three tests were made stricter; they and the others on floors pass in both projects, with no change to the application.

Before the review's fixes, `session-in-place`, `pending-input`, `window-messages`, `project-data` and `two-step-required` passed in Chromium with the files above: 233. They were not run again; CI runs them, as it does the whole suites.

**Looked at** in the built app at 1280 and 375 px: a wall and a floor without an answer in the list, the floor's row chosen, its form closed with the project not readable, and the same for a person removed. On a phone the end of the form was out of sight after its row was chosen, and the focus stayed on the status; the form's field has the focus now.

**Extra check, high risk: random runs.** `settles` "160 random steps" runs a page's queue against a store that does what the server does: role and session first, then the identifier's age, the first result of a request made before, and the versions. The steps are edits, new walls and deletions; replies made and not made, lost, unreadable, "updating" and the other open answers; requests that arrive late; the session ended, two-step set-up, another account, the role lost, the person removed, and each given back; days that pass; a clock that is lost while a request is prepared, with edits meanwhile; readings that fail or are another account's; and the project read again while a request is open. At the end everything answers. In 150 runs each edit ends Saved and equal to the store, and no wall is added twice. In 150 more with someone else at work, their values are never written over unless the page has shown the same ones, and what stays Unsaved says that they changed or deleted the wall. Every fourth run is one where most replies cannot be read, and the floor holds five walls, so that it is full now and then. 2,500 runs of each pass on the final code.

The runs found two faults in the new code, both corrected: one unreadable answer counted as four, so that a value was called refused; and "someone else changed this" was said of this page's own request that had arrived late. The walls that such a late request changed are compared with the store only where the page has no line for them and has sent something for them since: see "Own request, late" below.

**Faults put in and taken out again**, each making its test fail:

- Queue, client and readings, 41: among them no repeat; wrong waits; old requests sent; expired, or an identifier used again, taken as a refusal; a read version as the base; a typed value ignored; the server's values not shown; no reading when the role goes; "not saved" of what may be; timers that multiply; a tight loop of readings, or after `not_signed_in`; another account's reading; the session not read; a newer save forgotten; a closed form not looked for; another person's name written over.
- Two were not caught at first (an edit in the moment before the page shows the store's values; timers that multiply), and a third was put in wrongly and then missed (looking again after the project is read). Tests were added and catch them.
- Browser, 10: nothing goes on when the project cannot be read after signing in, or the page does not say so; the server's values not shown; another account's reading taken; a floor not in the list; its building left folded; its field not in focus, or another form's; what became of a closed form's change not told, or told in two places. "Its field not in focus" and "told in two places" were not caught at first; the tests were made stricter and catch them.

## What the next stories can reuse

- **A new kind of item needs nothing here.** Sending again, looking, taking in the store's values and the lines work from `ITEM_KINDS`: `values`, `shown`, `list` and `limit`. `whatBecame` knows actions and versions alone.
- **A reading of the project for an edit** goes through `readProjectFor`, never `readProject`: that one answers for whoever is signed in.
- **Stories 6 to 9, a field or a drawing of an existing item**: `isInUse` in `App.jsx` tells the queue that an edit has begun that the page does not show yet. It covers typed values and a wall's shape drawn anew. A device being dragged, or a note's form, must be added there.
- **Story 6, a device's number**: `outcome.items` of a save has the item as the store holds it, but the page takes in values only through `onTakeIn`, which `decide` alone calls. A label that the server gives needs the same call in `settle`.
- **Story 7, a reference** ("Waiting for ‹device name› to be saved."): an open request of the device has `entry.asked`; the edit that names it waits in `next`.
- **Story 2.4**, others' changes without a reload: `whatBecame` and `decide` say what a reading means for an open request; `coming` keeps an edit made at that moment from going out on what was read.
- **Tests**: `server-tests/save-queue-helpers.ts` has the page with a queue; `heldRepeats` in `browser-tests/wall-helpers.mjs` keeps repeats and readings back until the test lets them come, so that no test waits for them; `withWalls`, `expectList`, `setRole` and `signInAgain` are there too.

## Rulings (Claude, builder)

- **When sending stops.** No answer, a 5xx and the open answers are sent again for as long as the page is open, up to 24 hours, as the server may come back. After four answers in a row that the page cannot read, it looks in the project in place of a fifth sending, and again every 30 seconds while that fails. While the project cannot be read either, the line is "This may have been saved. Reload the page to check.", which promises no repeat; a reload also brings the server's present build. Not made, it goes once more as a new request, for a network's own sign-in page may have answered; when that ends the same way it is "not saved: the server did not accept this change.", and goes again when it is edited. Cost if wrong: an edit to be made again.
- **A request refused for its time** is looked for at once, and later ones after 2, 5, 15 and 30 seconds, never in a tight loop. The reading also sets the page's clock, which is mostly the cause. This holds for a first sending too, though it was not made.
- **The project cannot be read after signing in again**: what waits goes all the same. Each request is checked by the server anyway.
- **Own request, late.** A request that was not made when the project was read can still arrive. When the new one is then refused as changed or used, the project is read once more: the page's own late change is taken as such, and the last value goes on its version. If it arrives after the edit was undone on the page, the store has it and the page does not know: accepted, as nothing short of story 2.4 shows it.
- **An addition refused by the gate at its first sending, and deleted meanwhile**: both are dropped (E01-REQ-58, "never sent"). The row for E01-REQ-65 keeps both, which holds where the addition had no answer before. Writing a wall for everyone only to delete it was not wanted.
- **A Viewer's reading decides.** Not there, or on the base version: "not saved: access changed". So the line "project read as a Viewer, still not known" is not used for items; "Your access has changed." is said while it is read and when it cannot be.
- **One reading** does for every request that is too old by then. It runs in the queue's turn, so nothing is sent meanwhile.
- **A field with a typed value, or a wall being redrawn**, counts as a later edit when the store's values would be shown: the page keeps the person's own and says that someone else changed it.
- **Refused for the role, and read as an Editor**: believed once until something is saved, so that the two cannot go on for ever.
- **The session renewed or not readable after `not_signed_in`**: the queue goes on after a while instead of once. Before, such an edit waited for the next one.
- **Forms.** A refused addition or rename is not in the list, as its form says it. One without an answer is Unsaved also while its form sends it again. The list shows the name that was typed. The line in the form's own list for a person who lost the role now follows what is known, and goes once the change is there; before, it told also a removed person to reload.
- **`operation_reused` after a lost reply** is looked for: only an operation that was made is kept, so it is no refusal.

## Review

Medium: two fresh reviewer subagents, both asked for on model `opus` at medium effort. Both reported Claude Opus 5.6; neither could confirm the effort, and one thought it lower. One had the queue, the client, their tests and the contracts with page and server; the other the page, the forms, the list and the browser tests. Between them every changed file was read, a few in part, with every changed line. The ten findings, two of them the same, hold and are fixed:

| Finding | Outcome |
| --- | --- |
| Medium, reproduced: a timer that came during a save's own reading of a closed form made a second reading, which then forgot that save's lost reply: the header said Saved, and the next save made a second floor | One reading at a time, whoever asks. `client` "a save from the form reads the project" |
| Medium, found by both: for a person who lost the role, the list of floors told by the name whether the save was made: silent when another building had that name, and "not saved" when someone had renamed it since | The saver says what became of it, by the item. `client` "the page is told what became"; `browser` "A floor that was not made" |
| Low, reproduced: a later value was replaced by the page's own first one, when that request came late | The page's own late request is known by its values. `settles` "the request not made when it was read" |
| Low, reproduced: several old requests multiplied their timers while the project could not be read | One timer for each. `settles` "several too old, and the project cannot be read" |
| Low: `operation_reused` for a repeat after a server's update was called "not saved" | Looked for. `settles` "sent again and refused as another request" |
| Test: "Lost reply, then a Viewer" waited for real timers | `heldRepeats` |
| Low: that person's line was read out twice | Told in the list of floors alone. `browser` "A floor that was not made" |
| Low: choosing a floor's row did nothing when its building was folded, and could put the focus in another form | The building is unfolded, and only the row's own form gets the focus. `browser` "A floor added, its answer held back" |

Nothing was rejected.

## Separate review

### First

A fresh agent's review of the built part. All its findings are fixed below; each new test was seen to fail with the fault in. Its own proof files were no longer on disk when the fixes were made, so the tests are written anew and its model was not run against the new code. `client`, `settles` and `browser` are as above.

| Finding | What was done | Proof |
| --- | --- | --- |
| F1, medium: a name typed after a lost save, and never sent, disappeared when the first was found saved | `saveName`: under another name the message carries no tie to the first; where the form is gone it is "not saved: access changed" | `client` "under another name, and again not answered" |
| F2, medium: a repeat refused before the store looked was called "not saved" | `saveName`: under its own name it is "This may have been saved. Save again in its form to check.", tied to its item (ruling in the epic) | `client` "sent again under its own name" |
| F3, medium: an edit that was saved stayed "not saved: access changed" | `sendOne` clears `kept` as it sends | `settles` "an edit that went in place of a deletion" |
| F4, low: owed two-step set-up read as a failed reading | `recordOutcome` says `setupRequired`; `stillOpen` shows the set-up line and keeps its timer; `lookFor` answers the refusal | `tests/project-page-client`; `client` "asks this person to set up"; `settles` "asks for two-step set-up as the project is read" |
| F5 (i), low: an addition that arrived after being refused as full was then called refused | `openAdditions` on the entry: its `item_exists` is settled by a reading, and what arrived late is the page's own (changed by the second review) | `settles` "refused as full, sent again" |
| F5 (ii), low: the same, deleted on the page meanwhile, stays in the store | Accepted limit until story 2.4 (ruling in the epic) | None: the page cannot see it |
| F5 (iii), low: an addition refused as full that then arrives because someone else made room is still said to be "not saved: this floor already has ...", until the item is edited or this page makes room | Accepted limit until story 2.4 (ruling in the epic; Claude, orchestrator, accepted on the product owner's instruction, 2026-12-25) | None: the page cannot see it |
| T1: nothing guarded `isOwn` or the version in `isBefore` | Two tests; the other person's height in the random runs is 2 to 5, and what counts as seen is stricter since the second review | `settles` "found with the values sent, on a later version", "two versions on" |
| T2: without `open.delete(form)` a new floor renamed an earlier one, unnoticed | A test | `client` "saved, its rename then refused" |
| T3: the random runs did not reach the hardest branches | Late and unreadable answers are likelier; a person edits a wall as the store's own is about to show; walls that came late are compared; the runs assert that the reload line was reached | `settles`, the random runs |
| T4: the random store's order was not the server's; behaviours could be removed unnoticed | Order: age, session, set-up, account, role. Eleven tests | `client` four (in the list of what is not saved), `settles` seven ("what a sending, and a reading, leave behind") |
| T5: two browser tests counted readings too early; one ran the real 15 seconds after a reload | `sentBy` comes first; `holdTimeouts` is set again after the reload | `browser` |

After the fixes: type check and build pass; `npm test` 1,722 pass; the server files `project-save-queue`, `project-save-settles`, `project-changes`, `project-changes-client` and `project-obstructions` 202 pass; 2,500 runs of each random kind pass. In Chromium `save-settles`, `unsaved-list`, `save-state`, `project-changes`, `shared-project`, `view-only`, `session-in-place` and `two-step-required`: 178 pass. In the phone project (WebKit) `save-settles`: 17 pass.

### Second

A second fresh agent's review of the fixes. All its findings are fixed; each new test was seen to fail on the code before.

| Finding | What was done | Proof |
| --- | --- | --- |
| 1, medium: an edit could be replaced by the store's value and called Saved, or said to be someone else's, when an addition other than the first left open arrived | `openAdditions` keeps the values of each. An item found at version 1 is this page's addition, so a later value goes on it; one found changed, where an addition with other values was left open, keeps the page's value as not saved | `settles` "two additions left open", "refused as full, then one too old", "arrives after all and someone else changes it", "an earlier addition arrives" |
| 2, low: other refusals made before the store looked still said "not saved" | Under its own name, only an unanswered repeat keeps the message it had. A role lost is told as before | `client` "sent again under its own name" |
| 3, low: a session found ended by the reading said "not saved" of what may have been saved; another name after a failed reading had the text of the first where the form is gone | Ruling extended; that name has "not saved: access changed" there | `client` "sent again, too old, and the session has ended" |
| 4, low: "not saved: someone else changed this" of a name that was, or may have been, saved | "This may have been saved, and was changed since" (ruling extended) | `client` "saved, renamed by someone else since" |
| 5, low: the accepted limit's text | With 1 fixed it says what remains: an addition deleted on the page meanwhile | Read against the code |
| T1, medium: the random runs no longer noticed a colleague's value written over, nor any lost edit | What counts as seen is the version last read or shown, or values the page's own change made; a value typed since an addition may not give way to the store's; the floor holds five walls. The old code of finding 1 fails in the committed runs (seed 35) | `settles`, the random runs |
| T2, low: two of the runs' counts were met too seldom | Removed, with their counters; directed tests cover both | `settles` "the request not made when it was read", "edited in the moment before the page shows it" |

After these fixes: type check and build pass; `npm test` 1,722 pass; the five server files above 208 pass; 2,500 runs of each random kind pass. In Chromium `save-settles`, `unsaved-list`, `project-changes` and `view-only`: 56 pass. In the phone project `save-settles`: 17 pass.

### Third

A third review, of the second review's fixes. Its finding is fixed; the new test was seen to fail on the code before, and each half of the fix has a test that fails without it. `settles` as above.

| Finding | What was done | Proof |
| --- | --- | --- |
| A new wall's edit that was saved was called "not saved: someone else changed this": the addition with the last value was made with its reply lost, someone else changed another value, and the reading came after the repeat was too old | An addition refused because its identifier is used is no longer kept among those left open. Where what is on the page is what one of them holds, the line is "may have been saved, and was changed since" | `settles` "an addition sent anew with the value typed last is made" |
| Test: the random runs did not check "not saved" of what is saved where someone else was at work | They record an addition that stored what was typed last, and refuse "someone else changed this" of it. With nobody else at work, a wall added late is compared at the end like any other, unless the page had deleted it by then (the accepted limit) | `settles`, the random runs; 2,500 seeds of each kind pass, and seed 1180 fails on the code before |

After these fixes: type check passes; `npm test` 1,722 pass; `project-save-settles`, `project-save-queue` and `project-changes-client` 169 pass; 2,500 runs of each random kind pass.

## Not verified, and leftover notes

- A real screen reader was not used, and touch and Google Maps were not tried.
- The 24 hours are tested with a clock of the test's own, not by waiting; the server's side of it is `project-changes`, older than this story.
- The session is read after the project. If another account signs in and the first is back between the two, the reading counts though it was the other's. That takes two sign-ins within one request. Owner: story 2.4, when the project's reply could name its account.
- After "another account is signed in in this browser" nothing goes by itself when the first account is back in another tab, but at the next edit: story 2.3, another account.
- The page does not hear at once that the network is back; the next try comes within 30 seconds: story 2.3, connection loss.
- The two notices still say that only buildings and floors are saved, and the header knows nothing of devices, routes and the rest: stories 6 to 9; nothing reaches `develop` before story 9.
- Closing the page with an open save gives no warning: story 2.3.
