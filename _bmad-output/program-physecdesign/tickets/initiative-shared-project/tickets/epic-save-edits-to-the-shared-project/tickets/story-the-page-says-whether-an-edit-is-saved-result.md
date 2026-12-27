---
title: "The page says whether an edit is saved"
ticket: 2
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "f5482645df96437dd4fc365167458f2d8a91e4a3"
---

# The page says whether an edit is saved: result

Paths are under `site-studio/`. In a shared project the header, a wall's properties and its row say Saving, Unsaved or Saved. A typed name or height is sent once it is finished, not at each key. Undo and redo are gone from a shared project. The package with no server is as it was.

## Verification & AC Proof

`queue` is `server-tests/project-save-queue.test.ts`; `browser` is `browser-tests/save-state.spec.mjs`, each test named by its first words.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-02 | `src/sync/typedValues.js`, `useTypedValue`; `src/BarrierInspector.jsx` | `browser` "When a typed value is saved": left, Enter and two seconds, for the height and the name; one request each, none before, no second. "A press on the map" | Pass |
| E01-REQ-64 | `useTypedValue` keeps its text until the field is left | `browser` "Typing goes on": "2.50" stays and the next digit joins it; typing in the middle of both fields goes on there | Pass |
| E01-REQ-62 | `SavedHeightField`, `read` and `leave` | `browser` "Not valid yet": nothing, "-", 0 and 60 for 5 seconds, then left | Pass |
| E01-REQ-63 | `useTypedValue`, its clean-up; `src/App.jsx`, `editBarrier` | `browser` "A field that goes away"; "The session ends, and the role goes" for the exception | Pass |
| E01-REQ-19 | `src/sync/saveQueue.js`, `stateOf`; `src/sync/SaveMark.jsx` | `queue` "the save state"; `browser` "Held back", "The server refuses", "does not answer", "made it, and the reply is lost", "may have made it", "Two edits" | Pass |
| E01-REQ-20 | `src/sync/saveState.js`; the header in `src/App.jsx` | The same; `browser` "Half typed", "A wall not finished", "The header at each width" | Pass |
| E01-REQ-47 | `src/App.jsx`, `canUndo` | `browser` "Undo and redo", "No server"; `view-only.spec.mjs` "Every control" | Pass |
| INV-2 | Every state that is not known to be saved is Unsaved (`stateOf`); the queue is given an edit before the page is painted with it | `queue` "the save state": ten kinds of reply, five that stop the queue, the lost role, a request being prepared, a failure in the queue; `browser` reads every text the header shows from typing to answer | Pass |
| INV-3 | Unchanged from story 1 | `browser` "Two edits, the first refused as stale" | Pass |
| INV-4 | A refused or unanswered edit keeps its value and mark; so does a text half typed when the role goes, until it is given back | `browser` "The server …" (four), "The session ends, and the role goes" | Pass |
| Extra check, high risk | `queue`, "100 random edits of three walls" | 30 runs of 100 edits with fixed random numbers, up to 12 % of the replies lost, each step compared with a store of the test's own; runs with 0, 1, 2 and 3 walls that lost a reply all occur | Pass |
| Accessibility | A label and a shape for each state; only a refused or unanswered edit is announced, in the window or dialog on top when one is open | axe on the header's status, the properties' mark and the rows' marks, in each state; the announcements in "Held back" and "The server …" | Pass |

Runs before the separate review: type check and build pass; `npm test` 1,721 pass; the server files `project-save-queue`, `project-changes` and `project-obstructions` 107 pass. Browser files in Chromium: `save-state`, `project-walls`, `project-changes`, `shared-project`, `view-only`, `project-data`, `project-page`, `session-in-place`, `pending-input`, `window-messages`, `projects`, `admin-projects`, `membership`: 216 pass. In the phone project (WebKit): `project-walls`, `project-changes` and `shared-project` pass; `save-state` 15 pass and 2 are for the desktop alone. The first WebKit run failed in one test, "A field that goes away", which typed into properties that drawing on a phone had closed; the test now opens them, and passes in both browsers. No application code changed after these runs.

Runs after the separate review's fixes, on the final code: type check and build pass; `npm test` 1,721 pass; the same server files 107 pass. In Chromium `save-state`, `project-walls`, `project-changes`, `shared-project`, `view-only`, `project-page`, `session-in-place`, `session-use`, `pending-input`, `window-messages`, `membership`, `users-invite`, `shared-classes` and every file whose name has `account`, `access-tokens` or `two-step`: 368 pass. In the phone project `save-state`: 18 pass and 3 are for the desktop alone. The whole suites were not run here; CI runs them.

**Looked at** in the built app at 1280 and 375 px: saved, typing, saving two, and view-only with two unsaved, with a long name and an obstruction that blocks no view. That showed the account menu pushed off a phone's screen, rows wider than the panel, and the project's name squeezed out beside "View only"; all three are corrected.

**Faults put in and taken out again**, each making its test fail:

- Queue and save state: the item on its way, a stuck item, a refused value or a stopped queue not told apart; the page not told after an answer; a failure in the queue left as Saving; Saving before Unsaved; a second row of an item hiding the first.
- Browser: a value sent at each key; the two seconds not begun again; the text rewritten when sent; a value not valid corrected after two seconds; a value dropped, or its count kept, when the field goes; one field for two walls; a removed wall put back; typing not in the header; the queue told after the paint (the header then reads Saved for a moment); saving announced; no announcement in an open window; a text dropped when the role goes, or not taken up when it is back; undo offered; typing held back with no server; an unfinished drawing counted; the map drawn again under a press; the phone's header on one line; Saved for an edit without an answer. "Saving announced" and "held back with no server" were not caught at first; their tests were made stricter and then caught them.

## What the next stories can reuse

- **The save state** is worked out from lists of rows `{ item, id, floorId, state }`, one row for each item not saved (`notSaved` and `projectState` in `src/sync/saveState.js`). There are two lists now: the queue's (`onStates`) and the typed values'. Buildings and floors (E01-REQ-29) are a third list for the same call.
- **Story 3** (reasons, the list): the queue's rows are made in one place, `tell`; the reason goes on the row there, from `stuck`, `refused` or the outcome that stopped the queue, which `settle` must then keep. `SaveMark` in the header becomes the button that opens the list. A text kept when the role goes has a row of the typed values; its text is not in the row yet (`keep` in `typedValues.js`).
- **Story 4** (sending again): an item that is sent again is `stuck: 'unanswered'` until it is answered, so it stays Unsaved without more work. `stateOf` looks at the item on its way first: for a repeat, `stuck` has to come before it.
- **Stories 6 to 9**, a field: `useTypedValue({ of, value, show, read, leave, onCommit })` gives its text and handlers, holds the value back, counts it, and commits it on leaving, on Enter, after two seconds or when the field goes. `read` says what is valid, `leave` what the field corrects on leaving. Give the field a `key` that changes with its item, and let `onCommit` change the item as it is by then, not a copy of the list (`editBarrier` in `App.jsx`). A slider moved by keys can use it too.
- **Stories 6 to 9**, an item: `saveStateOf({ item, id, floorId })` in `App.jsx` and `<SaveMark state=…>`.
- **Tests**: `browser-tests/wall-helpers.mjs`; in `save-state.spec.mjs`, `stopClock` (the page's clock, so that two seconds are the test's), `sentBy` (requests counted without waiting a set time) and `historyOf` (every text of the status).

## Rulings (Claude, builder)

- A wall whose field holds a typed value says Unsaved too, not the header alone. For: "Saved" beside a value that is not would be false. Against: E01-REQ-19 speaks of committed edits only.
- Each row says Saved also when nothing was edited. It is true, and rows look alike. Cost: 100 walls, 100 marks.
- When the queue stops (session, role, account, a request that cannot be made), everything that waits is Unsaved, not Saving.
- A text half typed when the role goes stays counted. When the role is given back, it is saved if valid and dropped if not, as if its field had been left. Story 3 lists it.
- A Viewer sees no status, unless something of theirs is still unsaved.
- With no server, and in a drawing not yet finished, each valid key is passed on at once, as before.
- Enter in the name keeps the focus there; in the height it leaves the field, as it always did.
- A finished drawing of an existing wall sends only what the drawing changed since it began. Before, it could put back a height typed just before.
- While a finger, a pen or a mouse's primary button is held down on the map, the map is drawn again only after it is let go. Without that, pressing the map to leave a field lost the press: a corner was not dragged, a wall not chosen. It holds for every item, on Google Maps too, and in the package with no server, where the same happened with a camera's number fields.
- On a header of 900 px or less, or 1,050 px beside "View only", the status has a line of its own under the buttons, and up to 620 px the brand's word gives way, so that the account menu stays on screen.
- A refused edit is announced as "Unsaved 1", the header's words; the reason comes with story 3.

## Review

Medium: two fresh reviewer subagents, both asked for on model `opus` at medium effort; both reported Claude Opus 5.6. The effort was set at the start of each; a reviewer cannot confirm it. One had `src/sync/`, the queue's tests and the contracts with the page; the other the page, the styles and the browser tests. Every changed file was in a `Checked:` list.

| Finding | Outcome |
| --- | --- |
| Medium: a press on the map that leaves a typed field is lost, as the map is drawn again under the pointer | Fixed in `src/MapCanvas.jsx`; `browser` "A press on the map" |
| Medium: `stopClock` fails when more than a second passes between its two steps | Fixed: another moment is taken |
| Medium: "Held back" checked a typed value while the real two seconds ran; "The session ends" the same, more weakly | Fixed: a text that is not valid, and the test's own clock |
| Low: from 501 to 600 px the header pushed the account menu off screen | Fixed; `browser` "The header at each width" |
| Low: on a phone the status moved the account button, and its panel could be cut off | Fixed, the same test |
| Nit: after `close()` the queue still told the page how items stand | Fixed |

Nothing was rejected.

### Separate review

A review of the whole part by a fresh agent, after the build. All five findings hold, and are fixed. Each new test but the last failed on the code before.

| Finding | Outcome |
| --- | --- |
| Medium: when the two seconds ran out between the page becoming view-only and the field's clean-up, the text was lost and no longer counted | While the person may not edit, nothing is committed or cleared by the timer, by leaving or by Enter, so the clean-up keeps the text. `browser` "The two seconds run out just as the role goes" ends the two seconds at that moment |
| Low: a right press on the map held back its drawing, and its release may never come | Only the primary button holds. The context menu ends a mouse's press, and a window that loses the focus ends its own, the Google frame's window too. Each pointer is counted, so the first of two fingers to be lifted ends nothing. `browser` "Another button, and a window left" |
| Low: with "View only" and the status, a long account name was cut off from 851 px and the project's name hardly shown | Two lines for both up to 1,050 px, and up to 900 px for the status alone. Up to 1,400 px the stage badge gives way, and with both also the product's name. The review asked for about 950 px; the longer names of the test showed the same fault above that, for an Editor too |
| Low: the test of the header's widths had no "View only" and no long names; "A press on the map" could pass after two real seconds | Both added, with 851, 900 and wider widths, and the project's name measured; the press is made while the page's clock stands still |
| Low: with My account or another dialog open, "Unsaved 1" was announced on the page behind it | Said in the dialog on top. Each shared dialog (`ModalDialog`, and `PanelDialog`, which My account uses) has an empty live region for it, found through `statusPlace` in `src/modalLayer.js`. `browser` "With My account open" |
| A missing test: another floor chosen while a height is typed | `browser` "Another floor": one request, for the right wall. It passed on the code before; a field that drops its value makes it fail |

Leaving the field or Enter at the moment of the first finding cannot be tried in a browser: the field is taken off in the same step that shows "View only". The code covers both. The check that the page may edit and the one of the project's store are set in one step of the page, with nothing running between them.

A repeat review of those fixes, by another fresh agent. Both findings were reproduced, and are fixed:

| Finding | Outcome |
| --- | --- |
| Medium: the browser's own drag, begun on the map (the "OpenStreetMap" link in its corner), ends without a release. The mouse then counted as held, and the map was not drawn again until the next click | A cancelled pointer of a mouse, and the end of a drag, let go of that window's mouse too, the Google frame's included. The start of a drag does not, as the map refuses the browser's drag of its own images and goes on with the press. `browser` "A link dragged off the map", which failed on the code before |
| Medium: "Another button, and a window left" failed when two seconds passed between typing and the press | The test holds back the two seconds' timer alone. With 2.5 seconds put between the two it failed before and passes now |

Looked at and left: letting go of the right button during a drag with the left one ends the wait early, which no one does by accident and which costs one lost drag. In a window under about 350 px the account button passes the edge of the screen; `develop` has the same up to 385 px, so it is older: story 3.1, the project frame.

Runs after these fixes: type check and build pass; `npm test` 1,721 pass; `save-state` and `view-only` pass in Chromium.

## Not verified, and leftover notes

- The press on the map is tested with a mouse in Chromium alone. By touch it is tested with made-up events alone, and on Google Maps not at all.
- A real screen reader was not used; the announcements are checked as text in a live region.
- In WebKit (the phone project) only the four files above were run, and after the last fixes only `save-state`; CI runs the rest.
- `develop` brought a test, `tests/access-checks.test.mjs`, that failed on a Windows checkout, as it did not read Windows line ends. Corrected in one line on `story/2.2`; the check itself is unchanged.
- The header says Saved while devices, routes and the rest are not on the server, and the notices still say that only buildings and floors are saved: stories 6 to 9; nothing reaches `develop` before story 9.
- An addition or rename of a building or a floor is not in the status: story 4.
- A wall that someone else deleted, and that the person then deletes too, stays "Unsaved 1" with no row to show it; so does a refused deletion: story 3.
- An edit without an answer stays Unsaved until the page is opened again: story 4.
- Unsaved edits are lost without a warning when the page is closed, or replaced after a sign-out: story 2.3.
- In a window under about 350 px the account button passes the edge of the screen. Older than this story; owner story 3.1, the project frame.
- A Viewer's header without a status is still tight between 620 and about 700 px. Older than this story; owner story 3.1, the project frame.
- The short message at the top ("Wall applied") lies over the header for 4.5 seconds, and so over part of the status. The marks on the wall stay in sight. Its place is older than this story; owner story 3.1.

After the last fixes above, the state handling was looked at again by the whole-story review of 2026-12-26 (a random test of the real queue against the real store, 115 runs of 70 edits, no disagreement).
