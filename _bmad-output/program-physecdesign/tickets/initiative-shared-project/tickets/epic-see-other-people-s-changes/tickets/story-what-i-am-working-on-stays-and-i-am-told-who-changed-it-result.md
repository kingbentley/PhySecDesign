---
title: "What I am working on stays, and I am told who changed it"
ticket: 3
status: built
interactive: false
review: "medium"
baseline_revision: "ca957f1"
---

# What I am working on stays, and I am told who changed it: result

Paths are under `site-studio/`. The page now says, by name, what a colleague or an agent did to what the person is at; the list of unsaved edits names them; a number that only looks the same is sent when typed again; and "Undo last alignment" goes when someone else moves the drawing. **A separate review by a fresh agent has not been made yet.** The only review so far is the builder's own reading of the diff against `REVIEW.md`, as the builder could start no agents.

## What is where

No new mechanism decides anything: `intake.js` is unchanged, the page shows through the same `show`, and who did what is read from where it already was.

- `src/sync/saveQueue.js`: a row of an edit that is not sent has `by` of `theirs`; `onWaiting` says what of the kept news waits for an edit begun (a mark on the news itself, no list beside it); what a check's news shows has `by` and `at` on its way to `onTakeIn`; news that is not newer fills an empty `theirs` where a reading or a refusal had found the item stuck first (the third review's L2).
- `src/sync/colleagueLines.js`: the words, who is named, and which lines stand. No React.
- `src/sync/TheirLine.jsx`: the line under the heading of each properties panel.
- `src/App.jsx`: the selected item's last change; where each line is said (under the heading to a screen reader alone, else the short message, else My account's place); "Undo last alignment"; "in use" by kind of item (ruling 1).
- `src/sync/typedValues.js`: a field hears that its item was taken in, and compares with the unrounded value from then on.

## Requirements

"Browser" is `browser-tests/others-while-editing.spec.mjs` unless another file is named.

| ID | Verdict | Evidence |
| --- | --- | --- |
| E04-REQ-29 | met | browser: a typed name with its caret, a status select with the focus, a held bearing slider, the drawing dragged by its handle, a camera dragged by finger at 375, a wall being drawn. Already in `project-news-changes.spec.mjs`: a half-typed height and a note's form (1280, 375), a wall's corner and a camera held and dragged by mouse and finger, two fingers, the middle button, an analysis area drawn, an alignment applied, a drawing chosen in a file window |
| E04-REQ-30 | met | unit (`tests/colleague-lines.test.mjs`); `project-save-news`, "who is named"; browser: change and deletion, the line gone with an edit and with each way of giving up |
| E04-REQ-31 | met | unit; browser: the line with its time, gone when another item is chosen and when the item is edited |
| E04-REQ-32 | met | unit; browser, 1280 and 375 |
| E04-REQ-33 | met | unit: a person, an agent, one's own agent, one's own account; browser: a colleague and one's own other window. An agent only in the unit test |
| E04-REQ-34 | met | `project-save-news` (6); browser: "someone else" after a refusal, then the name |
| E04-REQ-35 | met, not with a screen reader | unit (one line for later changes); browser: told once under the heading, in the short message with the panel closed at 375, in a window of the page, in My account |
| E04-REQ-36 | met | `tests/typed-values.test.mjs` (4); browser: the drawing's width, the last digit taken off and typed again |
| E04-REQ-37 | met | browser: stays at another item's change, goes at a colleague's move of the drawing, and an alignment begun and cancelled |

Not covered by a test: that the lines are not shown while another account covers the page (read only: they are left out while the list is barred, as the unsaved edits' line is); the message of an own addition shown again (the queue's part is tested).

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
