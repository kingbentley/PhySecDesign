---
title: "A clash is shown side by side"
ticket: 2
status: done
interactive: false
review: "none"
baseline_revision: "4afdbf3a6615113f4e5d3d47a9a1fe70bd7bdedd"
---

# A clash is shown side by side: result

Paths are under `site-studio/`. An item that someone else changed or deleted while the person edited it reads Conflict, on the item, in the header with a count, and in the list. "Compare" opens a panel with the saved values beside the person's own. The panel only shows: no press in it sends, settles or changes anything.

## What is where

- `src/sync/conflict.js`: the comparison, without React. `compare` gives one row for each value that differs, with whose change it is (`own`, `both`, `unknown`, `other`); `comparison` gives the words, the distance apart and the sketch; `whoLine` and `newsOf`, what is said of who and of a change.
- `src/sync/saveQueue.js`: `comparing(item)` answers, in one call and as copies, `base` (what the edit was made on), `mine`, `saved`, `by`, `at`, `sent`, `stuck` and `isDeletedHere`; `stateOf` answers Conflict; a Conflict row has `seen`, so that the page is drawn again when the saved version is another.
- `src/sync/itemKinds.js`: `together`, the values that are one. It replaces `PAIRS` of `unsavedText.js`.
- `src/sync/ComparePanel.jsx`, `compare.css`; `CompareButton.jsx`, which `TheirLine.jsx` draws in every properties panel and in the Capacity window; `FloorManager.jsx` for the names; `App.jsx` keeps which item is open and nothing of its values.
- `src/sync/saveState.js`, `SaveMark.jsx`, `theme/tokens.css` (three tokens for Conflict), `unsavedReasons.js` (the two sentences that asked for a reload are gone).

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E05-REQ-08 | met | `server-tests/project-save-compare.test.ts`, each cause; the older queue tests now expect Conflict. A page that failed reads Unsaved (ruling) |
| E05-REQ-09 | met | the same file; `tests/conflict.test.mjs`; `browser-tests/conflict.spec.mjs`, three rows |
| E05-REQ-10 | met | the same browser test, 1280 and 375 |
| E05-REQ-11 | met | `conflict.spec.mjs`: a wall's properties, a building's and a floor's name by Compare and by Rename, the retention and a device in the Capacity window. The other kinds use the same component (`TheirLine`), by reading |
| E05-REQ-12 | met | `tests/conflict.test.mjs`, over every name in `ITEM_KINDS`; long, empty, unrounded, markup and an unknown device |
| E05-REQ-13 | met | the same file; in the browser a colleague by name, a Viewer's "someone else" and a deletion |
| E05-REQ-14 | met | the same file, the epic's table for every value; the queue's side in `project-save-compare.test.ts` |
| E05-REQ-15 | met | `tests/conflict.test.mjs` |
| E05-REQ-16 | met | the same file; in the browser an outline of 100 corners and a drawing with the sketch, and the screenshots looked at |
| E05-REQ-17 | met | `conflict.spec.mjs`, checks held off |
| E05-REQ-18 | met | `conflict.spec.mjs`: keyboard alone at both widths, focus back, one announcement, axe. No real screen reader was used |
| E05-REQ-19 | met | `conflict.spec.mjs` at 1280, 375 and 640 wide (1280 at 200%); screenshots looked at |
| E05-REQ-20 | met | `conflict.spec.mjs`: another member signs in and the panel is gone; the same person after an ended session finds it |
| INV-5 | met | `tests/conflict.test.mjs`, every reason of an item in conflict in the list, in the dialog's filter and in a kept edit |

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-31)

- Ruling: "was sent and may have been saved" is read from the sendings without an answer and the additions that may have been made, not from the queue's `tried` - `tried` also holds the names of a change that the store refused as made on an old version, which would show a value that only the colleague changed as the person's own - cost if wrong: a value that was saved, then changed by another and not edited since is shown under "Also changed".
- Ruling: after the page failed to show something no item reads Conflict and there is no Compare - what could not be shown may be what the comparison would have to show, and a fault while drawing takes the page away - cost if wrong: such an item is only listed and copied, as E05-REQ-06 says.
- Ruling: while the list is barred the panel is not on the page and nothing of it can be read; it is there again for the person's own session, and the page is reloaded for another's - the epic's table has both "it closes" for another account and "it stays" for the same person - cost if wrong: it returns after a doubt about the session that came to nothing.
- Ruling: the drawing's width, height and rotation carry "m" and "°"; a device's position says how far apart the two are; what only another changed has no sketch and no side of the person's - their page has only what the value was before, which is not theirs - cost if wrong: an outline that the other redrew is said by its measures alone.
- Ruling: "You have no other value here than what is saved." stands in the panel now, without the button that story 3 adds - without it an item whose own values are all as saved shows nothing of "Yours" and no reason - cost if wrong: one line.
- Ruling: the sentence under "Testing only" says "while it says Saving, Unsaved or Conflict" - an item in conflict is lost by leaving too - cost if wrong: one line and three tests.
- Ruling: a name's Rename opens the comparison and no form, as the ticket says; until story 3 only a reload ends a name's conflict, where typing the saved name did before.
- Ruling: the announcement of the header leaves out the item whose comparison is open, which tells of its changes itself.
- Difference from the ticket: it suggests the four things `base`, `mine`, `saved`, `sent`; the call also answers `by`, `at`, `stuck` and `isDeletedHere`, so that all of the panel is of one moment.

## Tests

- Type check clean. `npm test`: 2272 passed.
- Server: `project-save-*`, `project-kept-random`, `put-back*`, `project-news*`, `project-changes-client`: 459 passed in 22 files, `project-save-compare` (14, new) among them.
- Browser, Chromium, the built app: `conflict` (7, new), and the affected files. The first run of them had 26 failures, each an expectation of "Unsaved" for an item that is now in Conflict, and 30 tests of serial files not reached. The expectations were changed, and the eight files run again: see "The second browser run".

## The second browser run

Chromium, the built app. First run, the affected files: `conflict`, `unsaved-list`, `save-state`, `copying`, `project-news-changes`, `project-news-told`, `others-while-editing`, `access-lost`, `put-back`, `project-changes`, `project-capacity`, `project-drawing`, `project-drawn`, `project-devices`, `view-only`, `shared-classes`, `every-control`, `shared-project`, `projects` (the pattern took `admin-projects` too), `save-settles`: 295 passed, 26 failed, 30 not reached. Second run, the eight files with failures: 147 passed, 2 failed (the same kind of expectation, hidden behind the first ones), 10 not reached. Then `project-devices` (23 passed), the drawing-alignment test of `project-news-changes` (passed) and `conflict` (7 passed).

## Faults put in

Each seen to fail its test and taken out. In `conflict.js`: the two sides swapped; a side of the person's for what only another changed; what was sent not counted; the saved value not asked whether it was sent; a value of unknown base chosen as the person's own; "own" never told; no grouping; an outline measured at its corners alone. In `saveQueue.js`: a waiting deletion not heard; the queue's own objects handed out; another base; Conflict on a failed page; no sendings; no `seen` on the row. The separate review of the story reads this part with story 3's.

## Review

None separate, by the ticket. By the builder, inline, as no agent can be started from here. Found and fixed: `comparing` handed out the queue's own values; the panel was made before a function that it needs, which took the page away on the first press; the side names scrolled out of view in a long value; the Compare button filled a whole table cell.

## For the next parts

- `comparing` is the one reading; story 3's "only what was seen" (E05-REQ-26) can compare its `saved.version` and `mine` with what the panel showed. A deletion's `saved` has no version.
- A row's `whose` is what is chosen beforehand: `own` has the person's value, `both` and `unknown` nothing, `other` is not offered.
- A change refused as made on an old version and set back since is still in the queue's `tried`, so Copy and a kept edit have it. What story 3 sends must be the chosen values alone, not what differs by `tried`.
- A typed text kept since the role was lost is not in the comparison (`deferred-work.md`).

## Not verified

- WebKit and the phone project: CI runs them.
- A real screen reader.
- Compare from a route's, a zone's, a note's, the drawing's and the analysis settings' properties in the browser; they draw the same component.
- The orchestrator's walk in two browsers.
