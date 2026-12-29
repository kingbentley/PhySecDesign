---
title: "Another account neither sees nor sends my unsaved edits"
ticket: 5
status: built
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "962699c7d872e47e5f7f695af252222ee9e3323e"
---

# Another account neither sees nor sends my unsaved edits: result

Paths are under `site-studio/`. When the session of a shared project's page is another account's, the page now writes its unsaved edits to the browser for its own account and is loaded again, or, where they cannot be kept, stays covered. Story 6 offers what is kept; this story is not merged without it.

## What is where

- `src/account/keptEdits.js`: the entry. Its head says what each part means, for stories 6 and 7. `parseKept` is the one check, of what is written and read; `writeKept` writes, reads back and leaves nothing when it cannot; `purgeKept`, `keptCount`, `removeKept`.
- `src/account/pageAccount.js`: what a page does when its session is another account's, one state machine with no React and no DOM.
- `src/sync/saveQueue.js`: `kept()` and `describe()`, what the queue says of its unsaved edits; `madeOn`, the version a value was made on where the store has since taken another's.
- `src/sync/typedValues.js`: `leaveAll()` takes each typed value as if its field were left; `typed()` answers the rest. `src/sync/unsavedWork.js`: `editsToKeep`, and `provide` by which the workspace says how its edits are had.
- `src/main.jsx`: `reloadAs` is the one way the page goes for another account; it asks the machine. `leaveFor` loads the page. The covered page is the session-ended dialog with its own line and "Discard them and go on". `SESSION_ANOTHER` is gone.
- `src/projects/projectChanges.js`: a save or a reading answered `account_changed` is told to the page, which reads its session; the queue waits for one only when it cannot be read. `src/projects/ProjectPage.jsx` does the same for its own reading.
- `src/AccountMenu.jsx`: the sign-out warning names the edits kept in the browser.

## The states and events

The state is of the page's account: **open**; **covered** (another account was found and the edits are not kept; nothing of them is shown or sent); **gone** (the page is being loaded again). Beside open and covered, **signed out**: another tab said that the account signed out, and no reading of the session sent since has found it signed in.

| Event | open | covered |
| --- | --- | --- |
| Another tab says "signed out", or Sign out is confirmed here with work on the page | signed out | signed out |
| A reading sent since the last sign-out finds the page's account | not signed out | not signed out |
| A reading sent before it finds the account | nothing | nothing |
| The page shows its account signed in | nothing | open, the page goes on |
| Another account is found, nothing unsaved | gone | nothing |
| Another account is found, signed out | covered, nothing written | nothing |
| Another account is found, the edits written and read back | gone | nothing |
| Another account is found, they are not | covered | nothing |
| "Discard them and go on" | nothing | gone |

While covered the page counts as holding work (`heldWork.keepAll`), whatever the workspace says: its queue is stopped and reports nothing more. So nothing replaces it and the browser asks before it is left. In gone nothing is done. `tests/page-account.test.mjs` has the table and 3,000 random orders.

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-28)

- The entry says why an edit is not saved as a code (`why`), with the line only for a value the store refused. The lines of the list speak of this page ("Reload the page to see the latest"), which is not true of a kept edit. A reason that only waited is not said.
- `action` has a fourth value, 'typed', for an item of which a field holds a text that is no value and nothing else waits.
- The version of a kept edit is the one its value was made on. Where a reading found the store's item someone else's, the queue now remembers the earlier one (`madeOn`); before, it held the other's.
- A half-typed value is taken as if its field were left only when it is a value. One that a field left would bring to its limit is kept as typed.
- A deletion that waited when the right to edit was lost is kept as the page holds it: taken back, with `deletionNotSaved`, and so not to be put back. A deletion that only waited, or had no answer, is kept as a deletion.
- `sent` holds what may have been saved as well as what may still arrive: also the sendings of an edit that a reading found changed or deleted since, and a deletion that a reading did not find made.
- A Sign out confirmed here with work on the page is taken as made, whether or not the server's answer comes: the person was told that the page forgets the edits. A reading sent later that finds them signed in undoes it.
- A sign-out heard from another tab is taken as the page's account's, as the message names none. It errs to covering the page.
- Covered, the dialog keeps its heading "Your session has ended", which is so of the page's account; the line takes the place of "What you were doing is kept on this page", which would be said to someone else. It has no "Sign out", whose warning would say how much is unsaved.
- Kept edits are removed as the person confirms the sign-out, before the request, as My account's unsaved name is (story 1.6, ruling 5). A sign-out that the server does not confirm leaves them gone.
- The page is hidden while the next one is loaded, once its edits are kept.
- 2026-12-28, from the separate review: an edit also holds `base`, the item's values at its version, wherever a sending with values has no answer (the epic's Notes; `keptEdits.js`). Where several additions of an item were open and it was found changed since, `base` is what the last one asked about would have made; such an edit is never put back.
- 2026-12-28: the review asked the check to refuse a change or a deletion with no version. A change never has none. A deletion does: of an addition that had no answer, which the page writes with that addition in `sent`. Refusing it would cover the page for an edit it can keep. So the check takes a deletion without a version only with such a sending, and not one taken back.

## Verification

`B` is `browser-tests/another-account.spec.mjs`, `R` `server-tests/project-kept-random.test.ts`, `K` `server-tests/project-save-kept.test.ts`, `F` `tests/kept-edits.test.mjs`, `M` `tests/page-account.test.mjs`.

| Line of the ticket | Tested by |
| --- | --- |
| E03-REQ-20, 22, INV-1: four edits, the session ends, another signs in in the dialog | B "Four edits unsaved …", 1280 and 375 |
| E03-REQ-20, 22: each other way | B "Another account, where …": another tab's sign-in and this one shown, a save answered `account_changed`, a request refused as not signed in, My account, another tab's sign-in page, a sign-in whose reply is lost |
| E03-REQ-21, INV-1 | B (the store, the change log, the requests); `server-tests/project-changes.test.ts` "refuses a change that names another account" |
| E03-REQ-21: a save on its way, made | B "A save on its way …" |
| E03-REQ-22, INV-4: the entry as text, and nothing where all is saved, the session ends or the same account signs in | B (the form's parts), "All saved, then …"; F |
| E03-REQ-22: each kind, names, refusals, a half-typed value | K; F "An entry of each form …" |
| E03-REQ-22, INV-5: 4 sent without an answer, then 5 | K |
| E03-REQ-22: two tabs | B "Two tabs …" |
| E03-REQ-23, INV-2: storage that throws, is full, keeps nothing | B "Storage that …", each at 1280 and 375, with axe; F |
| E03-REQ-23, INV-4: signed out in a second tab | B "Edits unsaved in one tab …", either tab |
| E03-REQ-20, 23: deactivated | B "The first account deactivated …", both storages |
| E03-REQ-23: discard, after hidden and shown | B "Discard them and go on …" |
| E03-REQ-24 | B "A save, and a reading …"; `project-save-queue` "another account's refusal is told to the page", "gone for another account", "a reading for an edit without an answer" |
| E03-REQ-28 | F "The purge …"; B "Kept edits 7 days old …" |
| E03-REQ-29, INV-1 | B "The second account signs out …"; F |

**The random run** (`R`): 1,500 orders of two tabs, two accounts, storage that works, throws, is full or keeps nothing, lost, late and too-old replies, readings answered out of turn, sign-outs and a colleague. Faults put in one at a time, each making it fail: no read-back; a sign-out not heeded; a typed text left out; the sending on its way left out of `sent`; the version a reading found in place of the one the value was made on; the page going though nothing was kept; a held-back edit left out.

Also caught after the review: a change found not made left out of `sent`.

**What is not verified.** Whether a Google map's own elements show during the reload that follows a keeping (the page is hidden by `visibility`, and no Google key was at hand). A browser other than Chromium and WebKit; a browser with no tab channel; a phone's own browser; storage that a browser itself removes. The random run does not model names of buildings and floors (their kept form is in `K`), the role taken away, two-step set-up's dialog, or the session-ended dialog's own course; the browser tests cover the dialog.

**Runs on the final code.** Type check and build pass; `npm test` 2,000 pass; the server files `project-save*`, `project-changes*` and `project-kept-random` 302 pass; the random run once with 25,000 orders passes. Browser, the files touched and those that change accounts (`another-account`, `connection`, `save-settles`, `project-data`, `leaving`, `access-lost`, `session-in-place`, `pending-input`, `reset-page`): 276 pass in Chromium (in two parts, the three files with a failure run again whole) and 276 in webkit-iphone (in two parts). One "Page crashed" while a page loaded, before its test began, passed when run alone. The other browser files were left to CI. With the earlier `src/`, 12 of 13 tried tests of `another-account` failed; the one that passed (E03-REQ-24) was made to hold the old wait, and then fails with the old handling of `account_changed`.

**Older tests changed** as the page now goes for another account: the queue tests of `account_changed` in `project-save-queue`, `-connection` and `-settles`; three tests of `connection`; one of `save-settles`; one of `project-data` holds its save.

## Review

Level medium, two fresh reviewers, each asked for `opus` at effort high. Both ran on Claude Opus 5.6 (`claude-opus-5-6`); neither could name its effort level. No second round was made here: a separate agent reviews the part.

**Page side:** 3 findings, all confirmed and fixed, tests first.

- F1, high: a covered page whose only edit was a typed value counted as holding nothing once the queue was stopped, so a later sign-out could take the page, and the edit, away. Fixed by `keepAll`; B "Covered with nothing unsaved but a value typed …". The second part it proposed, resetting the machine whenever the page leaves the signed-in kinds, was not made: a covered page holds work, so no path leaves them.
- F2, medium: a sign-out from this tab whose reply was lost did not stop the writing. Fixed; B "Sign out confirmed here and its answer lost …".
- F3, low to medium: on a covered page another account's sign-in left the dialog as it was, once with "cannot be checked" for good. Fixed; B "Covered already …". The failed-read case of it has no test of its own.

**Data side:** 5 findings and 1 question.

- 1, medium, and 2, low: `sent` was empty for edits that may have been saved, and a deletion found not made dropped out. Fixed; K.
- 3, low: `madeOn` went stale once the edit was found saved. Fixed; K.
- 4, low: a value put back was left out when its deletion was taken back. Fixed; K.
- 5, low: the random run did not check what it claimed of `sent`. Fixed.
- Question, on a deletion that waited when access was lost: ruled above.

**Looked at in the running app,** 1280 and 375 wide, with a spec deleted afterwards. The covered page shows the dialog alone over a plain backdrop: heading, the line, the sign-in form, "Discard them and go on". The other person's page is their own, "Saved", with no notice. The sign-out question reads "1 edit kept in this browser may not be saved. Signing out removes it." One fault was seen and fixed: the discard button was 24 px high; it is now 48 px, and the browser test holds it to 44 px or more.

## What stories 6 and 7 have to know

See the head of `keptEdits.js` and `deferred-work.md`, "Deferred from: story 2.3, its fifth story". In short: one entry for each page that was replaced, under `site-survey-design:unsaved:‹account›:‹random›`; read them with `parseKept` and purge first; `version` and `sent` are what `whatBecame` needs; 'access' is never sent by itself; `deletionNotSaved` with `delete` is not put back; `typed` is only copied; a new building has its first floor's identifier and name; a route's and a note's devices are identifiers. A later version of the form takes a new `v`, or what an earlier build kept is removed by the purge as unreadable.

## Left over

In `deferred-work.md` (same section) and `accepted-limits.md`, story 2.3, rows 7 to 13. The deferred entry on an error while the workspace draws itself was not taken: edits are written only as the page goes for another account (INV-4).

## Separate review, 2026-12-28

A fresh agent reviewed the part at `6cc0c24` (Claude Opus 5.6), with two helpers asked for at effort high. The fixes were made by another agent (Claude Sonnet 5.6), tests first.

| # | Finding | What became of it |
| --- | --- | --- |
| 1 | Medium: a covered page went on asking the project why the session ended, under the other account's session; a deactivation of that account would have marked the first person's edits for lost access | Fixed: not asked while the list is barred. B "Covered, and the other account deactivated …". No other request of a covered page was found: its queue is closed, and the other readings are of the session. What is left is row 13 of the limits |
| 2 | Medium: an entry could not tell the person's own unanswered save from a colleague's change that sets the same value and more | Fixed: `base`. K; F. The wholly identical case is row 11 |
| 2 | The check took forms that the page never writes | Fixed: no change without a version, and no `__proto__`, `constructor` or `prototype` among the names of values. A deletion without a version is taken only as the ruling above says |
| 3 | Medium, tests: "an edit of each kind" did not go through `kept()` | K "has an edit of each kind of item …", all ten kinds, a device moved in latitude alone among them |
| 4 | Low: a deletion that could no longer arrive stayed in `sent` | Fixed in both places. K; R |
| 5 | Low: earlier additions dropped out of `sent` once a reading found the item changed since | Fixed. K; R. One list of unanswered sendings is ruled as the first step of story 7 (below) |
| 6 | Low: a session reading answered while a confirmed Sign out was on its way undid it | Fixed: `requestSignOut` says when a sign-out is not confirmed, and the page takes it as made again. B "A session reading answered while …" |
| 7 | Low: the covered dialog showed the first account's two-step line | Fixed. B "Covered after a two-step set-up …" |
| 8 | Low, tests: the My account way saved nothing, and the random run missed faults | The way saves a name. The run: below |
| 9 | Older, low: an addition found not made and then deleted is dropped with no row | Accepted, row 12: no plain fix, as a row would have to say something that is not known. It is so for any hold, not lost access alone |

Also from round 7 of the Epic 12 limits: the comment on the two-step offer's end, and the Create project form takes the held state and says whether it is typed in, by props. Its two browser files are unchanged.

**The random run was weaker than it said.** Its walls had identifiers that are no UUIDs, so the page read no reply to a save as saved: nothing it checked had followed a success. With UUIDs it now holds `base`'s height, the reason against the page's list, a deletion not saved, and of `sent` both ways: every sending that may have been saved or may still arrive, and no other than one made on that version and not answered. It starts two courses that chance hardly reached (a deletion not found made; two additions of one wall), lets nothing arrive that was refused as too old, and names the one case it passes over (row 12).

**Faults put in one at a time.** Caught: a false sending in `sent`; `lost` left out; `isDeletionOpen` left out; finding 4 put back where a reading finds the change, and in both places; finding 5 put back; `why` never given; every edit marked `deletionNotSaved`; a late reading clearing a sign-out; a covered page taking another account. Not caught by the run: finding 4 put back at the refusal alone, which needs a role lost and given back, which the run does not model (K "drops such a deletion also where …" catches it); and `base` taken from the store's present values in place of the earlier version's, which needs a course the run does not reach (K "keeps the values of the version that the person's own addition made …").

## Separate check of the fixes, 2026-12-28

One fresh reviewer (Claude Opus 5.6, no helpers) checked `0d3667f..579e359`. Nothing above low. In about 33 million kept edits the check of an entry never refused what the page writes, and the ordinary case of one account was the same as at `0d3667f` on 26,704 seeds.

| # | Finding | What became of it |
| --- | --- | --- |
| L1 | New: the person's own deletion that arrives late dropped out of `sent` once a reading found the item gone | Fixed. K "keeps a deletion of the person's own that arrived late …" |
| L2 | A person who signs in again while their own lost sign-out is under way was taken as signed out once more when it ended, and the page covered | Fixed: not told again where the account has signed in in place since the sign-out was confirmed. B "Signed in again in place …" |
| L3 | With `anew`, the role reading sent its own after the wait without asking whether the page was covered by then | Fixed: asked after the wait. B "Asking why the session ended with a reading under way …" |
| L4 | The request that `meet` makes up has values that were never sent, and they were kept as sent | Fixed: left out. K "keeps no values as sent that were never sent …" |
| L5 | The person's own change that was made is missing from `sent` when a deletion is what is looked for, and the list says that someone else changed it | Not fixed here, by ruling: story 7 |

Ruled (Claude, accepted on the product owner's instruction, 2026-12-28): L1, L4, L5 and findings 4 and 5 have one cause, that what may still arrive is kept in `sentBefore`, `openAdditions`, `isDeletionOpen` and `lost`. One list of unanswered sendings replaces the four as the first step of story 7, and L5 is settled there (`deferred-work.md`; the Notes of story 7's ticket).

**Runs after the fixes.** Type check and build pass; `npm test` 2,008 pass; the server files `project-save*`, `project-changes*` and `project-kept-random` 312 pass; the random run with 25,000 orders, in five parts, passes. Browser: `another-account` 33 pass in Chromium; `administration-role-lost` and `admin-projects`, unchanged, passed in Chromium after the form's change (108 tests; the sign-in in place was changed in `main.jsx` after that run); the three files in webkit-iphone 140 pass and 1 fails: `administration-role-lost` "Settings: every group is held …", where a focused checkbox reads as inactive. It fails alone too, and the same way with the source at `0d3667f`, so it is older than these fixes; it is not looked into here

**Still not verified.** As above under Verification, and: what a gate answers to a save carried by another account's deactivated session is read in the code, not run.
