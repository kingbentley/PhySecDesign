---
title: "Kept edits become conflicts, and the whole is described"
ticket: 4
status: done
interactive: false
review: "medium"
baseline_revision: "e06b97053b128de6bfe6075d231563a740baeab8"
---

# Kept edits become conflicts, and the whole is described: result

Paths are under `site-studio/` unless said. "Put back" of a kept edit whose item was changed since puts it on the page as a conflict and sends nothing. It is compared and ended as any other. The user manual describes conflicts.

## What is where

- `src/account/putBack.js`: a new outcome, `conflict`, with the version the edit was made on (`asConflict`; the table at its head). `putBackKept` tells the queue before the page shows anything. A new reason of a row that stays, `unfit`.
- `src/sync/saveQueue.js`: `enterConflict`. `held` stays the saved version that the page shows; what the kept edit was made on is in `putBack`, read by `comparing` and `keptOf` ("The mixed `held`", below). `keptOf` keeps what belongs together whole.
- `src/sync/conflict.js`: the second table at the head; `compare` reads a name that `base` lacks as not known.
- `src/sync/unsavedReasons.js`: "not saved: this was changed since your edit."
- `docs/user-manual/` (chapters 6, 7, 9, 10, `COVERAGE.md`, the PDF), `site-studio/README.md`, and the dated sentences in the PRD (FR-42), UX (5.1, 8.5) and architecture (AD-5, AD-6).

## Verification & AC Proof

| ID | Verdict | Evidence |
| --- | --- | --- |
| E05-REQ-36 | met | `tests/put-back.test.mjs` (the table; two edits of one item; gone floor, item, device; news waiting; busy; a browser that gives nothing up); `server-tests/put-back-conflict.test.ts` (a change with and without an answer, an addition of the person's, settings added twice, a deletion, two tabs); `browser-tests/put-back.spec.mjs`, a wall's height and a floor's name at 1280 and 375 |
| E05-REQ-37 | met | `put-back-conflict`: without `base` and with it, and news after "Put back" |
| E05-REQ-38 | met | `put-back-conflict`: a lens, a drawing's rotation and a route's path alone, with nothing and with another part changed since; a switch's ports |
| E05-REQ-39 | met | `put-back-conflict`, "Beside the builds before": an entry with half a value; what this build writes, read by a copy of the check of the build before; a conflict kept again as another account signs in |
| E05-REQ-40 | met | the present tests of a kept edit of a deleted item |
| E05-REQ-41 | met | `browser-tests/conflict.spec.mjs`, two items without a connection, 1280 and 375 |
| E05-REQ-42 | met | `conflict.spec.mjs`, two browsers drag two cameras at once, ten times |
| E05-REQ-43 | met | the two present server tests, and a new one: three items with one stale, in each place |
| E05-REQ-44 | met | the manual, read against the source; the PDF built (79 pages) and pages 47, 51 to 56, 74, 75 and 77 looked at |
| INV-1 to INV-4 | met | `server-tests/put-back-random.test.ts`, below |
| INV-5 | met | the reasons and lines above; the row says "may have been saved" where a sending had no answer |

## Rulings (Claude, accepted on the product owner's instruction, 2027-01-01)

- Ruling: without `base`, every value that the person did not change counts as made from the saved one at "Put back", and not from nothing - a later change of it is then another's and is never offered as the person's - cost if wrong: none known.
- Ruling: a kept edit stays in the offer as "changed since" where there is nothing newer to compare with: news of the item still waits (in use), or the page is not known to have a newer version than the edit's - cost if wrong: one more press.
- Ruling: an addition that is there and was changed is a conflict made on version 1, the one an addition makes; a deletion of an addition that had no answer likewise. Settings and a drawing's place that another added too are made on none - cost if wrong: a deletion of that kind stays in the offer where the item is at version 1 with other values.
- Ruling: of a conflict whose version's values are not known, an entry written again has no sendings (an addition's aside), as an entry says both or neither. `why` still says that it may have been saved - cost if wrong: a comparison after a second "Put back" has nothing chosen, as before.
- Ruling: a conflict whose item a floor, building or device is gone for stays with "what it belongs to is not in the project.", not with "changed since" - the truer of today's lines.
- Ruling: a kept edit whose values make no item with the saved ones (more PoE ports than copper ports, say) says "not put back: its values do not fit what is saved now.", where it said that it could not be taken out of the browser - cost if wrong: one line.
- Ruling: a row that stayed as the page had another edit of the item, and would now be a conflict, shows its kept reason again; the next press compares it. Two older browser tests that read "changed since" there are changed - cost if wrong: one line.
- Ruling: no picture of the comparison is added to the manual: the scripts that take the pictures do not reach it.

## Tests

- Type check clean. `npm test`: 2284 passed.
- Server: `put-back*`, `project-save-*`, `project-conflict*`, `project-kept-random`, `project-news*`, `project-changes-client`, `project-obstructions`: 573 passed in 26 files. Why: each uses the queue or "Put back".
- Browser, Chromium, the built app: `put-back` with `conflict` (41: 39 passed, 2 new ones failed by a fault in their own helper and pass corrected), `another-account`, `connection`, `kept-offer` (82 passed at a 590 second limit, the last 2 run alone). Why: "Put back", what is kept, and the comparison.
- Older tests changed as the behaviour did: four expectations in `tests/put-back.test.mjs`, one line of `unfit` there; five in `server-tests/put-back.test.ts`; three in `browser-tests/put-back.spec.mjs`.
- Random runs of "Put back": 500 seeds, with comparisons drawn and pressed, also on what was drawn before, and B changing a compared item; also 5000 seeds once. New checks: what an entry says of a version is what the store had at it. Counted: conflicts put back, own values chosen, all shown as saved, let go, added again, deleted by choice, kept after a deletion, presses refused, and a conflict ended of each of the ten kinds.

## Faults put in

Each was seen to fail and taken out. The random runs catch: the edit sent as an ordinary one; no newer version asked for; kept names not marked; `base` rewritten from the page; a deletion conflict taken off the page; waiting news not asked; sendings written without `base`. The random runs do not catch, each with its fixed test in `put-back-conflict.test.ts`: `held` made on the saved version; an unknown value taken as the saved one; groups not kept whole; `compare` guessing; others' values counted as the person's; sendings not listed.

## Review

Inline, by the builder (no agent could be started): a cold pass over the diff of `src/` since e06b970, then the ticket, epic and `REVIEW.md`. No further finding. Before it, the random runs had found the one above on `base`. The separate review by a fresh agent is the orchestrator's.

## The mixed `held`

The first build gave a put-back conflict a `held` that mixed two versions: the kept one's number, what that version had for the values that the person changed, and the saved values for the rest. Three faults came of it: `base` written with saved values (found by the builder), F1 and F4. What the mechanism was for: to have the comparison know what the edit was made on, and an entry written again keep that version. Only those two need it.

Taken out (Claude, accepted on the product owner's instruction, 2027-01-01, on the coordinator's ruling). `held` is what it always was: the version of what the page shows, and what the store had at it. What the kept edit was made on is `putBack`: `{ version, base, names, sent, isDelete }`. `comparing` builds the comparison's base from it, and `keptOf` writes the entry from it; `settleAs` (a choice or a settling), a deletion found made and `unshow` are the only others that clear or restore it. Nothing is sent from it. Weighed against keeping the mix and guarding each reader: every reader of `held` would have to know of it, as `keptOf` did not.

Readers of `held`, each checked for the changed meaning: `changeOf`, `next`, `openOf`, `decide`, `meet` and `sendAgain` do not act on a stuck item, and `held` is the shown version now; `heard`, `holdAs`, `takeFound`, `takeOne` and `isBehind` compare versions, which is now right for these items too; `take` and `mayHold` read the saved version as `theirs`, or as `held` where nothing newer was heard of (`savedOf`); `known`, `newestOf`, `saved`, `keptValues`, `isUnsent`, `isHeld`, `isBrought`, `takeBackDeletions` and `bring` need no change; `notStored` counts the names that the entry set also where the saved value is the same; `described` and `keptOf` answer the kept version; `guessedOf` adds nothing, as a saved version is past the first.

## Separate review

A fresh agent reviewed bf09f7e. Its runs: 8000 seeds, 46,635 accepted changes, 98,606 replaced values, none that had never been shown to the person.

| Finding | Done | Test |
| --- | --- | --- |
| F1 (medium): a value that the person set back to what its version had was shown as the colleague's, and dropped | confirmed; each name that the entry sets is the person's (`own` of `compare`) | `put-back-conflict`, "a name that the person set back"; the random runs now put back past values and forget only what was offered or is saved |
| F2 (medium): a page that failed as it first drew the result lost the edit (a later drawing is row 10 of `accepted-limits.md`) | confirmed, also for a failure while React draws, which `flushSync` does not answer: `showDrawn` (`App.jsx`) asks whether the page drew the new project; `putBackKept` then writes the entries back (`holdKept`) and throws on; also where the queue says that the page failed. Weighed against taking out only after the page has shown: that order leaves an edit on the page and in the browser when the browser refuses, and needs the lock over a later step | unit: a change that throws, a failed queue; browser: a fault as React writes the height, which failed without the check |
| F3 (low): a put-back deletion showed no rows and did not say why | a line says that what was changed is not known; with `base`, what was changed is listed. Row 9 of `accepted-limits.md` | `put-back-conflict`; browser |
| F4 (low): `sent: [{}]` | the entry's own sendings are written again as they were | `put-back-conflict`, the deletion with a sending |
| F5 (low): an earlier edit under one that does not fit was said to be kept by the browser | "not put back: a later edit of it does not fit what is saved now." | `tests/put-back.test.mjs` |
| F6 (low): kept again, "someone else changed this" | every kept edit with `why` 'changed' now says "this was changed since", or "It has been changed since.": an entry says neither who nor whether it was a conflict that was put back, and the form is not changed | `tests/kept-text.test.mjs` |
| F7 (low): a kept deletion could be put back once | it is written again as a deletion, without `deletionNotSaved`, while it waits for the choice; the build before leaves it by its `why` | `put-back-conflict`, another account signs in |
| F8 (low): the manual | corrected (chapters 6, 7); the PDF built, pages 47 and 54 looked at | read |
| Faults that no test caught | a fixed test for each that still exists: names not counted as changed, `isToldOf`, `putBack` not cleared, `why` 'changedSince' without a sending, sendings not filtered by name | each fault seen to fail |

## The coordinator's walk, 2027-01-01

Two real browsers on the built app, an Editor at 1280 wide and another at 375, on bf09f7e. Walked, and as it should be: a camera that both changed, changed again while compared, a press with a choice missing, Yours for the name and Saved for the height, the colleague's tilt kept; a wall that the other deleted, added again, and another let go; a deletion of one's own of a wall that the other changed, kept once and deleted once; the role taken while comparing (no choices, "someone else" for what came after) and given back (nothing chosen); an edit made without a connection, another person signing in in the same browser (sees nothing of it), the first back, Put back, compared, saved. No error in either page's console.

Found: for a put-back edit with a sending, the comparison said both "This was changed since your edit." and "This may have been saved, and was changed since." Only the second is shown now (browser test).

A second walk on d398dd1, for the kinds that "Done when" names and the first had not: two real browsers again, 1280 and 375 wide. One changes the analysis settings, a survey note's title and text, the drawing's place, the capacity settings and a floor's name without a connection; the other changes the same five meanwhile; the first comes back. Five conflicts, each with the other's name; ended by one's own (analysis, capacity), by the saved one (drawing, floor) and by some of each (the note). The store and both pages then agreed. Done once with the desktop as the second and once with the phone. No error in either page's console, nothing found.

## Tests after the review fixes

- Type check clean; `npm test` 2284 passed.
- Server: `put-back*`, `project-save-*`, `project-conflict*`, `project-kept-random`, `project-news*`, `project-changes-client`, `project-obstructions`: 584 passed in 26 files.
- Random runs of "Put back": 500 seeds in the suite, 5000 once.
- Browser, Chromium, the built app: `put-back` 26, `conflict` 17, `another-account` with `kept-offer` 67, all passed.
- Faults put in again: each is caught by a fixed test or the random runs.

## Review of the whole story

A second look at ab3b3ee and a fresh agent's review of the whole story. Neither found anything high in the app. 6000 random runs with the role lost and given back: no value lost or written over unseen, and every conflict ended. The ticket's two extra questions: no order of events was found after which a value that only a colleague changed is sent back by a page that did not choose it (accepted limit 1 apart), and no item in Conflict that an Editor cannot end without a reload (a failed page apart).

| Finding | Done |
| --- | --- |
| M1: the keyboard tests of `conflict` need Tab to reach buttons, which WebKit passes over | `tabTo` focuses outside Chromium |
| M2: a marker measured once, while news may redraw it | `mapStill` and `centreOf` |
| M3: E05-REQ-20 had no test that fails | the browser keeps nothing as another account signs in, so that the page stays covered with its list withheld; the panel must be gone. Seen to fail without `!isBarred` |
| Second look L1: a put-back deletion, renamed and deleted again: the name was not shown and "Keep it" dropped it | the comparison takes the deletion's own values only while nothing else was changed; unit test |
| Second look L3: later news hid that earlier changes are not known | "What was changed before you put this back is not known here." (browser test) |
| Story L1 (older than this story): a deletion that waited, its earlier change arrived late, then taken back for the role: the item came back as it was before that change, and "Save again" sent it over | not fixed: a first fix was taken out after the check of d398dd1; in `deferred-work.md` |
| Story L3: both delete while the comparison is open: "This is saved now." | "This is deleted now: someone else deleted it too." (browser test) |
| Documents and comments | the notice quoted in chapter 1, the PDF built; UX 8.5 says only the panel over the page; four comments; row 10 of `accepted-limits.md`; `deferred-work.md` on the size of `saveQueue.js` |

The check of d398dd1 found a high fault in it, in the fix of story L1 in `decide`, and two low ones: the block is taken out, and the sequence of the high one has a fixed test, seen to fail with the block. 3001 further random runs: no value replaced that was never shown to the person.

Tests after it: type check clean; `npm test` 2284; the server files as above, 586 in 26 files; Chromium `conflict` 17 and `put-back` 26, and both again with a phone's size and touch (a configuration that was not committed).

## Not verified

- WebKit and the phone project: CI runs them. `conflict` and `put-back` were run in Chromium with a phone's size.
- A real screen reader.
- The build before and this one side by side in a browser: the form and its check (`parseKept`) are not changed on this branch, which adds only `holdKept` to `keptEdits.js`; the check is copied into a test.
- WebKit: no test of this story has run in it here.
- Entries that earlier builds really wrote, from a browser: written by hand in the tests, in the form of that time.
- In the browser: a put-back addition or settings conflict; only the server tests have those.
- The manual was not walked through.
