---
title: "Kept edits are put back and saved"
ticket: 7
status: in-progress
interactive: false
baseline_revision: "aff5d89bc6d7c5b3134a5249e4f72555902db6c8"
---

# Kept edits are put back and saved: result

Paths are under `site-studio/`. Only the first step of the story is built: the save queue's sendings without an answer are one list. "Put back" and the manual are not begun.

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
