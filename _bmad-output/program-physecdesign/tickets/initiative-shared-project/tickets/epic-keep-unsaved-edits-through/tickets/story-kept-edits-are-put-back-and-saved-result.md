---
title: "Kept edits are put back and saved"
ticket: 7
status: done
interactive: false
baseline_revision: "aff5d89bc6d7c5b3134a5249e4f72555902db6c8"
---

# Kept edits are put back and saved: result

Paths are under `site-studio/`. The story was built in three steps: the save queue's sendings without an answer became one list, then "Put back", then the user manual and the README (E03-REQ-38). A separate review followed, and a walk through the running app; both are at the end.

## First step: one list of unanswered sendings (2026-12-29)

### The list and its rule

The head of `src/sync/saveQueue.js` has it in full. Each item has `unanswered`, each sending `{ request, action, values, version, canArrive, isSought }`. It takes the place of `sentBefore`, `openAdditions`, `isDeletionOpen` and `lost`; `isMadeUp` is gone with them, as a request made up for a reading is never in the list. `madeOn`, `triesBefore` and `tried` stay: they say what the page's value was made on, how long to wait, and what was touched, which is not what a sending may still do.

- **In:** when it ends without an answer (`leftOpen`, the one place).
- **Out:** it can arrive only while the item is at the version it was made on. A save or `item_changed` takes every change and deletion; another refusal takes the sending answered, but for a name in use; a reading, or `item_not_found`, closes those that can no longer arrive and drops a deletion of an item that is there (`takeReading`).
- **An addition stays.** It can arrive while the store has nothing of the item. After the page's own deletion it cannot and still stays, as before: the refusal of its identifier is then read as "saved, and deleted since". So such an item is still not offered for removal, and `mayHold` still has its values.

The list is written in three statements: the push in `leftOpen`, `leave` and `takeReading`. Before, the four were written by eight statements in `leftOpen`, `settle` and `decide`. The file went from 929 to 981 lines; without comments from 579 to 598. It is simpler, not shorter.

### The changes of behaviour

| # | Fault of the queue at `aff5d89` | Steps | Fixed test (`server-tests/project-save-kept.test.ts`) |
| --- | --- | --- | --- |
| 1 | The one the ticket names. A change of the person's own that was made was missing from `sent`, and the line said that someone else changed the item | A height 4 is sent and found not made; the wall is removed before it goes again, so the deletion goes; the 4 arrives; a colleague changes the wall; the deletion is refused as changed, or gets no usable answer. Now: `changedSince`, `sent` 4, "This may have been saved, and was changed since." The deletion itself is not in `sent`, as the wall is there | "keeps a change of the person's own that arrived late, under a colleague's …"; beside it "says that a deletion met someone else's change, where one step alone came since …", which stays as before |
| 2 | A deletion that could no longer arrive was kept with the item added again | A deletion is found not made; a change then finds the item gone; it is removed from the page and the removal undone. The entry had `sent` null beside the new addition, and the offer would say "Its deletion may have been saved." | "keeps no deletion as sent with the item added again …" |
| 3 | The same after a refusal that the item is not found: earlier changes of a gone item stayed as able to arrive | A change is found not made; the wall is removed before it goes again; the deletion is answered `item_not_found`; the removal is undone. The entry had the old height in `sent`, and `mayHold` offered it | "takes a refusal that the item is gone for what a reading would find …", which also holds that a change answered `item_not_found` keeps the earlier one in `sent` |

Faults 2 and 3 are not in the ticket. They are the rule applied, and were fixed rather than copied. All three tests fail on `aff5d89`.

### Proof

**The comparison** (kept outside the repository) drives two queues through the same orders and compares after every step: requests, rows with their states, reasons and marks, what is put on the page or taken in, labels, waits, `kept()` (`sent` as a set), `isUnsent`, `isHeld`, `mayHold` (as a set), `saved`, `stored`, `unsaved` and `isUnanswered`. An order has 110 steps: all ten kinds, routes and notes that wait for a device; lost, late, unreadable, too-old, reused and thrown replies; readings that fail or are out of date; a colleague who changes, deletes and copies; a second tab in three orders of ten; the role going and coming; the session ending; Save again, Remove, undo of a deletion, a name in use, a full floor, a request that cannot be made. Half the orders stay with one item, as the rare courses were otherwise hardly reached.

**Against the queue at `aff5d89`** every difference found was one of the three faults above. As a comparison stops at an order's first difference, the large run is against that queue with the three changes made in its own four variables, and nothing else.

**The large run:** 112,000 orders (12,320,000 steps), four parts at the same time, on the committed queue against the patched one: **no step differed** and nothing was thrown. It reached the fixed case 241 times, a deletion looked for behind an earlier change 1,043 times and a name in use after no answer 187 times.

**Kept entries against the form** (`parseKept`): every kept edit of the run was checked, and 4,371 were refused. All are older than this step: the queue at `aff5d89` writes the same ones, the same number of each shape on the same 5,000 orders. It is in `deferred-work.md`.

**The comparison sees faults.** Put in one at a time, each in a copy, on about 600 orders:

| Fault put in | Orders that differed |
| --- | --- |
| A deletion found not made is kept as one that may have been saved | 4 |
| A later reading does not take away what an earlier one closed | 13 |
| A save or `item_changed` takes only the sending answered | 21 |
| A name in use takes the sending away | 1 |
| Every addition counts as one the latest reading was for | 3 |
| The sending on its way counts as an earlier change | 410 |
| An addition refused as used enters as one that can arrive | 8 |
| An addition counts as able to arrive once the item is held | 83 |
| A reading closes what is on the item's own version too | 201 |
| An item not found keeps what could arrive | 2 |
| The fixed case takes one version's step for two | 0 of 584; 6 of 4,334, and its fixed test fails |

A twelfth, listing a request again at each try, changed nothing: copies of one sending answer every question alike and leave together. The check for it only keeps the list from growing. The first run of the comparison also found a fault of the new code, before any commit: the open request counted as an earlier one.

### Rulings (Claude, accepted on the product owner's instruction, 2026-12-29)

- The open request stays in `asked`, which the retries need; it is in the list too, and the questions that mean earlier sendings leave it out by its request.
- Faults 2 and 3 are fixed, as above.
- A deletion looked for and found changed is `changedSince` only two or more versions on, with an earlier change that had no answer. One version on, none of those changes made it, or the reading would have found it so.
- A change answered `item_not_found` keeps the earlier sendings in the entry: they may have been made before the item was deleted.
- An addition never leaves the list (above), so that nothing else changes.
- A kept edit that `parseKept` refuses, older than this step and found by the comparison, is not fixed here: it would change what people see. It is in `deferred-work.md` for this story.
- `sent` lists the values before the deletions, as the older test reads it; its order among values is now the order in which they were sent.

### What the next step has to know

A kept edit enters the list with its `version`, `sent` and `base`, before the queue's first `take` of the page with the edit on it:

- For each of `sent`: `{ request: {}, action, values, version, canArrive: true, isSought: false }`, with `action` 'delete' for null, else 'add' when `version` is null and 'change' when it is not. The request is a new object for each: it only tells sendings apart.
- That is for an entry whose `why` is absent, 'access' or 'refused'. With another `why` the sendings cannot arrive, and such an edit is not put back.
- A sending can arrive only while the item's version is `version`. Where the item is at the next one and is `base` with one of `sent` over it, that sending made it (the ticket's Notes): the queue's own `isBefore` in `decide` compares with `held`, so `held` must be `{ version, values: base }` when the edit enters, or the judgement be made before and `held` taken from it.
- For a kept addition the list is what makes a used identifier read as "saved" (`additionsOf`).
- `changeOf` sends every value that an open change names, also one equal to what the store holds, once the sendings are in the list.
- The queue takes the page's state as opened for the store's (`take`), so the edit has to reach the page as a later state, as the ticket's Notes say.

### Verification

Type check and build pass; `npm test` 2,055 pass. The server test files of the save queue, of changes and of kept edits (`project-save*`, `project-changes*`, `project-kept*`), 13 files run separately, four at a time: 338 pass. No test that was there is changed; four are new, in `project-save-kept`, for the three changes and for the one step that stays as it was. The first four cases that the ticket names were there already and pass.

Browser, `save-state`, `save-settles`, `access-lost`, `project-changes`, `project-devices`, `another-account` and `kept-offer`:

- **Chromium:** 169 passed, 1 failed and 13 of its serial file did not run. The one failure was `save-state` "The server may have made it …", whose page still said "Opening the project…" after 10 seconds, its project read unanswered in the trace, before the test made an edit. `save-state` run again alone on the same build: 22 pass. The cause is not known; story 6's result records the same kind.
- **WebKit (`webkit-iphone`):** 173 passed, 10 skipped, none failed.

**Not verified.** The comparison drives the queue alone: not the typed values, the storage or the page's React code, and its page is a list of items. Its two tabs share a store and nothing else. `requestFor` asking the server for the time, and the waits' own lengths against a real clock, are not run. A deletion refused twice over as unreadable is not reached by it, and was read in the code only. The other browser files are left to CI. No separate review yet.

## Second step: "Put back" (2026-12-29)

### What is built

"Put back" is in the panel of a project's kept edits, for a person who may edit the open project. It goes through `run` of `account/sessionFor.js` without `orSilent`, under the browser's lock for tabs where there is one, and is taken back by Escape, Close and the panel going. In one step, with no `await`, it reads the rows from storage, takes out what goes back or was saved, tells the queue once for each item (`queue.enter`), and puts the values on the page, where the queue finds the edits as it finds any other. `account/putBack.js` decides; `queue.known`, `queue.isUnsaved` and `queue.enter` are what the queue got.

### The table

The head of `src/account/putBack.js` has it in full. The first row that fits:

| The kept edit | Outcome, and what its row says |
| --- | --- |
| a half-typed text alone; a deletion that was taken back; a change of no value | only copied; its reason stands |
| the page has an unsaved edit of the item | "not put back: this page has another edit of it." |
| the store holds it as made, and nothing sent can still make it other | taken out; "‹name› was saved after all.", of a deletion "The deletion of ‹name› was saved after all." |
| a later kept edit of the item is put back, or was saved | "not put back: a later edit of it was." or "... was saved." |
| a later one could not be taken out of the browser | "not put back: it could not be taken out of the browser." |
| `why` says someone else changed or deleted it | "... changed since." or "... deleted since." |
| an addition the store has nothing of | put back; the queue learns from the store whether it had arrived |
| an addition that arrived as one of its sendings, at version 1 | put back as a change |
| the store has it at the kept version; or at the next, and it is `base` with one of `sent` over it | put back, on that version |
| the store has nothing of it, where the page can know that | "... deleted since."; of an unanswered addition's deletion "... nothing to delete." |
| the page was read before the edit was kept, or holds an earlier version, or an addition of its own may still arrive | "not put back: this page is older than this edit. Reload the page." |
| any other | "... changed since." |
| what it belongs to is not there; a new building or floor where the project is full | "not put back: what it belongs to is not in the project." or "... at most 100 buildings and 250 floors." |

"May have been saved" is said of a row that stays by the rule the offer has (`savedSubjects` of `account/keptText.js`), so an earlier change is still called one.

### Two faults "Put back" stood on

- `takeKept` answered "not taken" for an edit it had removed, when the reading back threw. It reads once more, writes the entry from before back only where what it finds is neither nothing nor an entry, and where it can neither read nor write answers "taken".
- The queue wrote a deletion with no version and no sending, which `parseKept` refuses. A deletion of an item that the page never had in the store, with nothing that may have been saved, now goes with it (`takeBackDeletions`).

Each has a fixed test that failed before. The random runs call `kept()` after every step over all ten kinds and check each entry with `parseKept`.

### Verification

| Case | Test | Result |
| --- | --- | --- |
| E03-REQ-31, 32: each kind, a minute with no request | `browser-tests/put-back.spec.mjs` at 1280 and 375; `server-tests/put-back.test.ts` | pass |
| A new device, a route and a note on it | both | pass |
| A floor's new name, a new building and a floor in it | both | pass |
| A name renamed since; a name another floor took | unit; browser for the second | pass |
| 100 buildings, 250 floors | `tests/put-back.test.mjs` | pass |
| E03-REQ-40: the page's own edit; two entries | unit; browser (a save under way, and a shape being edited) | pass |
| A 4 unanswered then 5; a new wall; changed by another since | unit; browser for the first | pass |
| A deletion refused for access | unit | pass |
| INV-1: another account signs in, then Put back | browser | pass |
| The network gone, then a reload | browser | pass |
| Another member changed one wall, deleted a second, left a third | browser, through a real take-over by another account | pass |
| Changed after the opening, before the press | both | pass |
| An addition whose floor, device or building is gone | unit | pass |
| E03-REQ-34: made; changed since; made and deleted | unit; browser for the first | pass |
| E03-REQ-35: two tabs, one after the other and at once | both | pass |
| E03-REQ-36: a Viewer; made one with the panel open | browser | pass |
| E03-REQ-37: a half-typed text | both | pass |
| E03-REQ-31 to 35 at random | `server-tests/put-back-random.test.ts` | pass, see below |
| E03-REQ-38: the manual | read | built in the third step |

**Random runs.** Two accounts, two tabs, another at work, lost and late replies, storage that fails in five ways, "Put back" at any step, all ten kinds. They check that A writes nothing over a version of B's that A had not seen, that each value, addition and deletion is in the store's past, in storage, or on a page as an unsaved edit, that nothing is made twice, that every kept entry is of the form, and at the end that what is still unsaved says why. 250 orders are in the file; **26,000 orders** (four parts at once) pass on the committed code.

Faults put in one at a time, in 250 orders:

| Fault | Caught as |
| --- | --- |
| An own change judged by the version alone, without the whole item | written over a version of B's (INV-3) |
| Put on the newest version the page knows | written over a version of B's (INV-3) |
| An edit that stays is taken out of storage too | a value nowhere (INV-2) |
| A saved addition made again under a new identifier | an identifier no press made (made twice) |
| An addition put back under a new identifier | the addition nowhere |
| The queue is not told the sendings without an answer | **not found by the random runs**; a fixed test fails |

### The build's review

Two reviewers, one round, each on `opus` at high effort: one cold on the code, one with the ticket and the tests. No high finding. All are fixed, each tested first where a unit test can reach it.

| Finding | Severity | What became of it |
| --- | --- | --- |
| An older kept addition of a device or a building beat a later kept edit of it | medium | Fixed: the edits of one item go at its addition's place, the latest first |
| "This may have been saved" was said of a value never sent | medium | Fixed: the offer's own rule is used |
| A deletion that went through was called "‹name› was saved" | medium | Fixed: "The deletion of ‹name› was saved after all." |
| Two verification rows had no browser test | medium | Added |
| The page's own test for an unsaved edit of an item was untested | medium | A browser test with a shape being edited. A half-typed field cannot be tried so: opening the panel leaves the field |
| An entry the page can make an object of and not read back | low | Fixed |
| A second tab acted on rows read before the first took them | low | Fixed |
| An edit could be neither in storage nor on the page where storage neither reads nor writes | low | Fixed |
| A press could do nothing and say nothing | low | Fixed |
| "a later edit of it was" and "not in the project" could be untrue | low | Fixed |
| Two assertions that could not fail; the random runs did not check the end | low | Fixed |
| A stale comment; "Nothing is left" above a new notice | low | Fixed |

The fixes change how edits are taken and judged. They have not had a second reading: the separate review of both steps is to come.

### Rulings (Claude, accepted on the product owner's instruction, 2026-12-29)

- `queue.enter` takes the version and the sendings, not `base`: the judgement by the whole item is made before the call, and the queue then holds the store's item itself.
- That the store has nothing of an item is taken from the page only where it can know it. A page read before the edit was kept, or with an addition of its own that may still arrive, says to reload, and takes nothing out. Without this a kept deletion was dropped as saved (found by the random runs).
- Where a kept change also says that the item's deletion was not saved, its values go back and that line stays in the offer, as a half-typed text does (found by the random runs).
- A kept edit with `why` 'refused' is put back, refused again by the store and listed with that reason.
- Of a deletion saved after all the line names it as a deletion.
- A tab whose open panel goes because another took the last row says "Nothing is left to put back.", also where it was not pressed there: the ticket's "a tab that came second says that nothing is left".
- Only buildings and floors are counted for room. A floor's full list of another kind is the store's to refuse, with its line.

### Leftovers

`accepted-limits.md`, story 2.3, rows 19 to 23. `deferred-work.md`, "Deferred from: story 2.3, its seventh story, second step": the manual's words on "Put back", what story 2.4 must keep true for `known`, and the walk by hand with two accounts.

### Looked at by hand

The panel in the built app at 1280 and 375 wide, through screenshots of a temporary test: the rows, their reasons and values are readable, long reasons wrap, "Put back" and "Discard" stand one under the other and are reached by scrolling at 375, and "East was saved after all." shows above the notice and in the panel.

### Checks

On the committed code, on the Windows workstation:

- Type check and build pass; `npm test` 2,118 pass.
- The server test files of the save queue, of changes, of kept edits and of "Put back" (`project-save*`, `project-changes*`, `project-change-log`, `project-kept*`, `put-back*`), 16 files run separately, four at a time: 344 pass.
- Random runs: 26,000 orders pass. The faults in the table above were put in before the review's fixes.
- Browser, Chromium: `put-back`, `kept-offer` and `another-account`, 80 pass. No page stayed at "Opening the project…".

**Not verified.** WebKit, and every other browser file: CI runs them once the pull request is open. A plain HTTP address, where there is no lock for tabs, is tried only by calling the putting back twice in a unit test. The walk by hand with two accounts. The manual. No separate review yet.

## Third step: the manual (2026-12-29)

Chapters 6, 7 and 9 of `docs/user-manual/`, its coverage table and `site-studio/README.md` say what the build does with unsaved edits, and the PDF is rebuilt.

## Separate review (2026-12-29)

A fresh agent on Opus 5.6, with two helpers asked for at high effort, reviewed the story at `90294fe`. Its findings, and what became of each. Every one that is fixed has a test that fails with the fix, or the guard it tests, taken out.

| Finding | Severity | What became of it |
| --- | --- | --- |
| M1: a value put back to what the store holds was lost where the page was replaced again before that edit was sent, as `enter` listed a sending without marking the values as tried (INV-2) | medium | Fixed: one function, `list`, lists a sending for both callers. Fixed test in `server-tests/put-back.test.ts`; the random runs require that what was put back would be kept again the same |
| M2: nothing tested that `openedAt`, `keptAt` and `mayArrive` reach the decision | medium | Fixed: `putBackPage` builds the page for the app and the test helpers; unit, server and browser tests |
| L3: `openedAt` was when the workspace was mounted | low | Fixed: it is when the project was read |
| M3: nothing tested that a wall stays where the browser does not give up its new floor | medium | Unit test |
| M4: nothing tested what stays of an edit with a half-typed text and a deletion that was not saved; `takeKept` wrote an entry that the form refuses | medium | Unit test; `takeKept` now leaves such an entry whole |
| M5: nothing tested the way back from values to the page's object | medium | A round trip of every kind, a note's measurements and a placement's PDF source among them |
| L2: on a page older than the edit, a kept edit of a deleted item was called "changed since" | low | Fixed: it is called deleted |
| L4: "Nothing here can be put back" could be said where no row was judged | low | Fixed (`saidAfter`) |
| L5: a lock request that failed left the press checking | low | Fixed; browser test |
| L6: the limit on two tabs did not name the line a second tab can show for an addition | low | `accepted-limits.md`, story 2.3, row 19 |
| L7: the tests' store did not answer `item_changed` for settings, analysis and a placement that exist | low | Fixed |
| L8: a comment on where a sending enters, and "Three faults" above | low | Fixed |
| L9: nothing tested the condition that keeps a listed deletion where something may have been saved | low | Server test |
| L1: a deletion put back, with an unanswered change, refused for access, comes back under its old name | low | Accepted: `accepted-limits.md`, story 2.3, row 24. The person's own work only |

Also fixed, from `deferred-work.md`: the review page showed "[object Object]" for a refusal of the deployed Worker.

**The random runs had not held devices or routes** (found by the pull request's review). The set-up used operation ids that the run's counter made again, so both cameras were answered as earlier operations and never added, and the route was refused. The figures of the second step above, and its table of faults put in, were of runs without them. The set-up now has ids of its own and is checked, and a deletion is judged by the tab that sent it.

Rulings (Claude, accepted on the product owner's instruction, 2026-12-29):

- `list` marks the values of a change as tried for both callers, but not those of a change listed for a deletion that is put back: the page does not have what that change said, and a deletion that is taken back would be kept again as a change to the old values.
- L5 releases the press and does not catch the failure: no words of the panel would be true of it, and the next press is taken.

## Walk through the running app (2026-12-29)

By the orchestrator, in Chromium, with two people, at 1280 and 375 wide, before the review's fixes.

- Offline and back: the edit was saved 0.1 s after the connection.
- A taken floor name was refused after the form had closed, and was corrected from its row.
- Access lost and given back: nothing was sent before "Save again".
- Four unsaved edits, the session ended, another member signed in: nothing of them was on that page.
- Back as the first: the notice was on the first page, the projects list and the project.
- "Put back" saved three. The wall that the other member had changed stayed as "This may have been saved, and was changed since.", with the other's value in the store.
- "Sign out" asked, and then removed the last one from the browser.

Noticed and accepted (`accepted-limits.md`, story 2.3, rows 25 and 26): "You can no longer edit this project." can stand for a moment after access is back; "Put back" stays where nothing left can go back.

## Checks after the review

On the fixed code, on the Windows workstation:

- Type check and build pass; `npm test` 2,127 pass.
- The server test files of the save queue, of changes, of kept edits and of "Put back", 16 files, four processes at most: 349 pass.
- Random runs, with the set-up fixed and a value now and then put back to what the store holds: 20,000 orders in four parts pass. With the marking of M1 taken out they fail within 250 orders; without that step of the runs they did not fail.
- Browser, Chromium: `put-back`, `kept-offer` and `another-account`, 82 pass.
- Browser, WebKit (`webkit-iphone`): `put-back`, 19 pass.

**Not verified.** Every other browser file, the review page in a browser among them: CI runs them. The fixes have had no second reading by another agent. A plain HTTP address is tried only by a unit test. The walk through the app was made before these fixes.

## Review of the whole story (2026-12-29)

A fresh agent on Opus 5.6, with two helpers asked for at high effort, reviewed `origin/develop...8d9c9c0`: 1 high, 3 medium, the rest low. CodeRabbit reviewed the pull request. Every finding was judged, and this is what became of each.

| Finding | Severity | What became of it |
| --- | --- | --- |
| F1: a sign-out confirmed late on a covered page left the page covered for the next account (INV-1, E03-REQ-20, 22) | high | Fixed: a covered page leaves then, and a page shown signed out or not to be checked is no account's (`left` of `pageAccount.js`). Unit, random and browser tests |
| F2: the same late answer dropped edits made after signing in again (INV-2) | medium | Fixed: the session is read and nothing is taken as signed out. Unit, random and browser tests |
| F3: the dialog of a deactivated person named a wrong cause, advised a reload and asked for a sign-in | medium | Fixed: lost access is named only where it is the only reason, its rows and Copy say what the offer says, and its first line says that the account was deactivated. Browser test |
| F4: "All edits are saved." stood beside "edits … may not be saved" | medium | Fixed: "Nothing on this page is waiting to be saved." |
| F5: a reading that still found the account while its confirmed sign-out was on its way cleared the mark (INV-1, INV-4) | low | Fixed: no reading clears it until the answer. Unit, random and browser tests |
| CodeRabbit: a `signed-out` message whose reading could not be checked drew a deactivated person's edits (INV-1) | | Fixed: withheld until a reading sent since says that nobody is signed in (`isInDoubt` of `sessionFor.js`), and read again by itself. Unit and browser tests |
| CodeRabbit: Discard without the lock of Put back; a write back that neither throws nor keeps; rows of the panel keyed by place; a read counted as answered only once its rules were loaded; a yes-or-no value that is neither; a date's zone in a test; a target size written out; the PDF window's failure outside the shared parts; one sentence of the DORI ticket | | Fixed, with tests for the write back, the rows, the read and the value. The head of `keptEdits.js` says what holds without a lock |
| CodeRabbit: the floor list's Remove button without the shared button classes | | Not changed: it and its neighbours have one shape in a prototype stylesheet, and the shared button would give each a border; the story that rebuilds the list converts them together |
| CodeRabbit: a deactivated person's edits in a browser without a tab channel | | Stays accepted (`accepted-limits.md`, story 2.3, row 1); story 2.4 is to have the project's reply name its account |
| CodeRabbit: an opacity past 15 digits; `mayHold` of a deleted item | | Not changed: the slider cannot make such a value, and nothing asks `mayHold` of a deleted item |
| The testing notice was out of date; a half-typed opacity read differently in the list and in Copy; the manual left out "Project not found", four reasons and when the same name can be tried again; a class without a rule; no test put back an edit kept as refused | low | Fixed; the manual's PDF rebuilt |
| The other small faults of state and words, code written more than once, and an error while the workspace draws itself | low | Accepted: `accepted-limits.md`, story 2.3, rows 27, 29 and 30 |

What a later story has to know is in `deferred-work.md`, under "story 2.3, the review of the whole story".

A check of the first fix and of `e297e2d`, by one reviewer on Opus 5.6 without helpers, found `e297e2d` right and one medium fault in the fix: a person who signed in on the full sign-in page was not counted as having signed in, so that an older sign-out confirmed afterwards was applied to them and their edits went unasked (INV-2). Fixed: a page that takes another account counts a sign-in. Also fixed: a sign-out whose client code could not be loaded left its choice behind. Its other small findings are accepted (row 28). The fix of that fault has had no reading by another agent.

Rulings (Claude, accepted on the product owner's instruction, 2026-12-29):

- After a sign-out confirmed late that is not applied, the other tabs are told that the session changed, not that it was signed out.
- A deactivated account's first line in the dialog is "Your account has been deactivated, so you cannot sign in again." It is not said while the session may be another's.

Checks after these fixes, on the Windows workstation:

- Type check and build pass; `npm test` 2,138 pass; the random orders of `pageAccount.js` with 1,000,000 seeds pass.
- Server test files `project-kept-random`, `project-save-kept`, `put-back`, `put-back-random` and `setup-client`: 80 pass.
- Browser, Chromium, the files that the fixes could break, 437 tests: 427 passed, and the other 10 passed on a second run. Eight had failed because the new testing notice says "Unsaved", which `another-account.spec.mjs` looked for in the whole page: it now leaves the notices out. The other two passed unchanged: in one the project page's code did not load ("The project page could not be loaded"), in the other the page was loaded again while the test was still changing its visibility. Why is not known for either.

**Not verified.** WebKit and the other browser files: CI runs them. No look by eye at the new words or at the PDF window's failure.
