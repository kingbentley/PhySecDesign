---
title: "What I am working on stays, and I am told who changed it"
ticket: 3
status: built
interactive: false
review: "medium"
baseline_revision: "ca957f1"
---

# What I am working on stays, and I am told who changed it: result

Paths are under `site-studio/`. The page now says, by name, what a colleague or an agent did to what the person is at; the list of unsaved edits names them; a number that only looks the same is sent when typed again; and "Undo last alignment" goes when someone else moves the drawing. A separate review by a fresh agent has been made since (0 high, 2 medium, 8 low); what became of each finding is under "Second round" below. The fixes themselves have been read against `REVIEW.md` by their own author only, as neither round could start agents.

## What is where

No new mechanism decides anything: `intake.js` is unchanged, the page shows through the same `show`, and who did what is read from where it already was.

- `src/sync/saveQueue.js`: a row of an edit that is not sent has `by` of `theirs`; `onWaiting` says what of the kept news waits for an edit begun (a mark on the news itself, no list beside it); what a check's news shows has `by` and `at` on its way to `onTakeIn`; news that is not newer fills an empty `theirs` where a reading or a refusal had found the item stuck first (the third review's L2).
- `src/sync/colleagueLines.js`: the words, who is named, and which lines stand. No React.
- `src/sync/TheirLine.jsx`: the line under the heading of each properties panel, and in the Capacity window beside an item's row while its news waits (second round).
- `src/App.jsx`: the selected item's last change; where each line is said (under the heading to a screen reader alone, else the short message, else My account's place); "Undo last alignment"; "in use" by kind of item (ruling 1).
- `src/sync/typedValues.js`: a field hears that its item was taken in, and compares with the unrounded value from then on.

## Requirements

"Browser" is `browser-tests/others-while-editing.spec.mjs` unless another file is named.

| ID | Verdict | Evidence |
| --- | --- | --- |
| E04-REQ-29 | met | browser: a typed name with its caret, a status select with the focus, a held bearing slider, the drawing dragged by its handle, a camera dragged by finger at 375, a wall being drawn. Already in `project-news-changes.spec.mjs`: a half-typed height and a note's form (1280, 375), a wall's corner and a camera held and dragged by mouse and finger, two fingers, the middle button, an analysis area drawn, an alignment applied, a drawing chosen in a file window |
| E04-REQ-30 | met since the second round (in the first another floor's drawing was said to be in use, and the Capacity window had no line) | unit (`tests/colleague-lines.test.mjs`); `project-save-news`, "who is named"; browser: change and deletion, the line gone with an edit and with each way of giving up, another floor's drawing and analysis settings, the Capacity window |
| E04-REQ-31 | met since the second round (a change over an own addition without an answer named nobody) | unit; `project-save-news`; browser: the line, "Last changed by ‹name›, ‹time›.", gone when another item is chosen and when the item is edited |
| E04-REQ-32 | met | unit; browser, 1280 and 375 |
| E04-REQ-33 | met | unit: a person, an agent, one's own agent, one's own account; browser: a colleague and one's own other window. An agent only in the unit test |
| E04-REQ-34 | met | `project-save-news` (6); browser: "someone else" after a refusal, then the name |
| E04-REQ-35 | met, not with a screen reader | unit (one line for later changes); browser: told once under the heading, in the short message with the panel closed at 375, in a window of the page, in My account |
| E04-REQ-36 | met since the second round (a step there and back after a change the field showed wrote the rounded value) | `tests/typed-values.test.mjs` (6); browser: the drawing's width, the last digit taken off and typed again; its latitude, a step up and down |
| E04-REQ-37 | met | browser: stays at another item's change, goes at a colleague's move of the drawing, and an alignment begun and cancelled |

Not covered by a test: that the lines are not shown while another account covers the page (they are left out while the list is barred, as the unsaved edits' line is; the review ran it by hand). The message of an own addition shown again has a browser test since the second round.

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-30)

1. "In use" is by kind of item. Before, an analysis area being drawn also held the floor's drawing, and an alignment or a file window also the analysis settings, as both have the floor's identifier; the line would then have told of input that the colleague's change does not touch.
2. News that waits for a request of the page's own is not said, also while the item is in use: it may be that very save, heard of before its answer, and would be told as "you, in another window".
3. Who made an item stuck before a check said of it is taken from the news of that deletion, or of the version that a reading already holds. Never from news of the version that a refused edit was made on, which may be the page's own save heard of late.
4. The short message and what is announced have the item's name in front ("North: ..."). A comma closes a name with words after one before a verb ("Scout, an agent of Ann, changed this"). An agent of one's own is named as an agent.
5. "The line is not on the screen" is asked of the line itself, so one scrolled out of the panel is said by the short message too.
6. A reason already told with "someone else" is not told again when the name comes.
7. The epic's "‹item› was saved after all and is shown again." had not been built with story 2; it is said now.
8. While only the window to choose a drawing is open, a colleague's placement says the in-use line, as the drawing counts as in use there (story 2, C3).

## Where the builder is least sure

- `takeOne` filling `theirs` for a stuck item (ruling 3): `theirs` also feeds `known`, `mayHold` and "set to theirs is saved".
- The mark `isForUse` on kept news: news that waits for two reasons, or is replaced while it waits.
- `useTypedValue`: the mark that another changed the value is set while drawing, and depends on the field being drawn with what was taken in.
- Where a line is said: the effect in `App.jsx` runs when the set of lines changes, and asks the page's layout what can be seen.
- A press on the map is a use: a change that arrives during a mere click says the in-use line for that moment, then takes it away.

## Tests run (Chromium; type check clean)

- Unit: `npm test`, 2,226 passed (new: `colleague-lines.test.mjs`, 7; `typed-values.test.mjs`, 4 new). `npm run test:sites`, 4 passed.
- Server: `project-save-*`, `project-kept-random`, `put-back*`, `project-news*`, 369 passed in 17 files (the queue changed). No route and nothing in `shared/` changed, so no route sweep.
- Browser, new: `others-while-editing.spec.mjs` (12), passed on the final build. Its helpers and those of `project-news-changes` are in `news-helpers.mjs`.
- Browser, older, run because the change can alter what they read (lines, reasons with a name, fields, announcements): `project-news-changes`, `project-news`, `project-walls`, `project-capacity`, `every-control`, `project-changes`, `project-drawing`, `project-drawn`, `project-devices`, `unsaved-list`, `access-lost`, `put-back`, `copying`, `save-settles`, `window-messages`, `view-only`, `save-state`, `shared-classes`. All passed in their last run; some ran before the last small edits of `App.jsx`, after which `others-while-editing`, `project-drawing`, `window-messages` and `shared-classes` were run again (39 passed).
- Changed assertions: `project-news-changes` and one test of `copying` expected "someone else changed this" where a check has said who (E04-REQ-34).

## Faults put in

| Fault | Caught by |
| --- | --- |
| News that waits for a request said as in use | `project-save-news` |
| A refused edit named from the news of its own version | `project-save-news` |
| `theirs` not filled after a reading or a refusal | `project-save-news` (2) |
| Compared with the rounded value | `typed-values.test.mjs` |
| What was taken in not heard by the fields | browser, the width |
| "Undo last alignment" kept | browser, the drawing |
| Never the short message | browser, "With the panel closed" |

## Not verified

WebKit; a real phone; a screen reader; Google's map; the whole browser suite; self-hosted and Cloudflare runs; a walk by hand. Drawing with points put down by finger, and a route's and a zone's drawing, as a colleague changes something (the mechanism holds nothing of a shape not yet saved). E04-REQ-38 to 43 and the user manual are story 4's.

## Second round: the review of part 3 (2026-12-31)

All fixed; none became an accepted limit. "Browser" is `others-while-editing.spec.mjs` unless another is named. Each test was seen to fail with its fix taken out.

| Finding | What became of it | Test that fails without it |
| --- | --- | --- |
| M1: another floor's drawing said to be worked on | `placement` and `analysis` are in use only for the floor shown (`isInUse`) | browser, "Another floor's drawing and analysis settings" (each of the two faulted by itself) |
| M2: a number stepped up and down wrote the rounded value | compared with the exact value only where the change did not show (`typedValues.js`) | `typed-values.test.mjs`, "a value the field shows changed"; browser, the latitude in "A width that a colleague changes" |
| L1: no line in the Capacity window | `TheirLine` beside the retention and beside a device's row, while the news waits | browser, "Capacity window" (the retention's and the row's each faulted by itself) |
| L2: two people in one answer, one named | "Last changed by ‹name›, ‹time›."; epic wording and story note corrected | `colleague-lines.test.mjs`; browser (`CHANGED_BY`) |
| L3, and CodeRabbit on `saveQueue.js`: no name over an own addition | `decide` hands `{ by, at }` to `show` | `project-save-news`, "over an own addition without an answer" |
| L4: room found by a reading not used | `decide` makes room on `deletedSince`; the entry in `deferred-work.md` now has two rare cases, not three | `project-save-news`, "room made by a deletion that a reading finds" |
| L5: focus to the page | to the inspector's heading where it was in the inspector; else left | browser, "A wall deleted", 1280 (moves); at 375 it is elsewhere and stays |
| L6: an added floor not opened | what another's change sets of the selection, the active zone and the undo of an alignment goes into `begun.work` | `project-news-changes`, "A new floor is opened", now with the selected wall deleted (the selection alone faulted) |
| L7: in-use line up to 3 s after a press let go | `judgeNews()` as the held set is cleared | browser, "Given up", the corner, with the checks held off |
| CodeRabbit on `colleagueLines.js` | `namedBy` and `unnamed` gone: the rows stay plain (`plainItems`) for telling once, and the name is put in what is drawn | `colleague-lines.test.mjs`, names "not" and "a" |
| L8: news waiting for a reading said as in use | test only | `project-save-news`, "while the project is read for it" |
| L8: "Undo last alignment" kept while their change waits | test only; the effect stays, as the story asks | browser, "The drawing", a width typed as they move it |
| L8: "in use" by floor again | test only | browser, "Another floor", the area being drawn |
| L8: the reason told again as the name comes | test only | browser, "An edit refused before the check" |
| L8: `moved` never reset | test only | `typed-values.test.mjs`, "is over with the next commit" |
| L8: "saved after all and is shown again" | test only | browser, "A new wall removed while its addition had no answer" |

Corrected of the first round's text above: E04-REQ-30, 31 and 36 were not met as it said, and "Changed by ..." is now "Last changed by ...". Ruling 6 holds, by comparing the plain reasons.

Not verified in this round: what the first round's "Not verified" lists. Not made to fail by themselves: the `activeZoneId` and alignment-undo parts of L6.

Tests run in this round: type check clean; `npm test` 2,229 passed; `npm run test:sites` 4; server `project-save-*`, `project-kept-random`, `put-back*`, `project-news*` 371 in 17 files; browser, Chromium, `others-while-editing` (15), and `project-news-changes`, `project-capacity`, `copying`, `unsaved-list` (69), `access-lost`, `put-back`, `save-settles`, `window-messages`, `shared-classes` (90), `project-drawing`, `project-drawn`, `project-devices`, `project-walls` (47).

One browser test failed now and then: "A wall's corner and a camera pressed by finger" (`project-news-changes`), at measuring the second marker (no box), once in the run of 69 and once in five repeats; 12 repeats of it then passed, and 12 on the code before this round. The likely reason, not shown, is that the marker was measured as the map drew anew; the test now waits for the map to be still there, as its first step does, and passed 10 times by mouse and 10 by finger.
