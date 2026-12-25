---
title: "A finished wall is saved for everyone"
ticket: 1
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "833b1ab57e573125ced44811dd23c58bcb180022"
---

# A finished wall is saved for everyone: result

Paths are under `site-studio/`. A wall or a solid obstruction that an Editor draws, changes or deletes goes to the project's store through story 2.1's change route, and every member finds it there. The data format stays 1: a project made since story 2.1 opens as it is.

## Verification & AC Proof

`store` is `server-tests/project-obstructions.test.ts`, `queue` is `server-tests/project-save-queue.test.ts` (unit tests of the page's part), `browser` is `browser-tests/project-walls.spec.mjs` in Chromium.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-01, 04, 05, 09 | `server/project-room/savedItems.ts`; `src/sync/saveQueue.js`; `src/projects/sharedProject.js`, `sharedProjectModel` | `store:60`, `:92`, `:102`; `queue:95`, `:108`; `browser:108` | Pass |
| E01-REQ-06 | `savedItems.ts`, `read` | `store:60` (the store restarted; the log and every table the same); `browser:108` (the browser closed, a new one opened, nothing sent) | Pass |
| E01-REQ-03 | `src/MapCanvas.jsx` reports a drag at its end (unchanged) | `browser:149` | Pass |
| E01-REQ-07 | `saveQueue.js`, `changeOf`; `savedItems.ts`, `make` | `store:82`; `queue:108`; `browser:149`, `:227` | Pass |
| E01-REQ-08 | `saveQueue.js`, `run` and `settle` | `queue:151`, `:162`, `:170`; `browser:181` | Pass |
| E01-REQ-57, INV-3 (page) | `saveQueue.js`, `settle` | `queue:207`, `:223`; `browser:200` | Pass |
| E01-REQ-26 in the page's queue | `saveQueue.js`, `next` and `settle` | `queue:245`, `:256` | Pass |
| E01-REQ-10 | `savedItems.ts`, `uses` | `store:113`, `:135` | Pass |
| E01-REQ-11 | `shared/savedItems.ts`, `shared/outline.ts` | `store:162`, `:213`, `:218` | Pass |
| E01-REQ-13 | `savedItems.ts`, `checkLimits` | `store:236` | Pass |
| E01-REQ-14, 16 | `savedItems.ts`, `written` | `store:280`, `:82` | Pass |
| E01-REQ-15 | `server/installation/gate.ts` (unchanged) | `store:256`: add, change and delete by 22 kinds of refused caller and 5 admitted ones | Pass |
| E01-REQ-17, INV-1 | `server/project-room/projectItems.ts`, `apply`; `changeLog.ts` | `store:296`, `:325`, `:344` | Pass |
| E01-REQ-18 | `server/api/handlers.ts`, `projectChange` | `store:359` | Pass |
| INV-3 (store) | `projectItems.ts`, `check` | `store:310` | Pass |
| INV-5 | The queue writes nothing in the browser | `browser:108`: localStorage, sessionStorage, cookies, cache names and every IndexedDB row read as one text | Pass |
| A project of the build before | `CREATE TABLE IF NOT EXISTS` | `store:384`, against that build's tables written out in the test | Pass |
| The package with no server | `src/App.jsx`, `normalizeBarriers`; `src/projectModel.js` | `tests/project-model.test.mjs` unchanged; "No server" tests in `shared-project` and `view-only` | Pass |

Whole runs on the final code: type check and build pass; `npm test` 1,713 pass; `npm run test:server` 2,736 pass, 6 skipped, none of them this story's; in Chromium the files `projects`, `admin-projects`, `project-changes`, `project-data`, `shared-project`, `view-only`, `membership`, `project-page`, `project-walls`, `session-in-place`, `pending-input` and `window-messages`: 200 pass. `project-walls` also passes in the phone project (WebKit): 6.

**Looked at** in the built app at 1280 and 375 px after a reload: both shapes on the map, both rows in the list, the wall's properties and its corners. No console error.

**Faults put in and taken out again**, each making its test fail:

- Store: a deleted identifier usable again; no rule between values on a change; no limit on a floor; any version taken; every text given a new source; a deletion logged without its values; an earlier build's result not read; no check of the floor; names trimmed; points not counted; the gate letting any caller change a draft.
- Queue: `error.current` as the base; an unanswered edit not holding back; two operations at once; a good value not sent after the refusal; a refused value sent again; every value sent; the answer's version not taken; texts normalised on opening; a left page still told; a Viewer's page sending; items known by identifier alone; a stale request still sent; going on for ever, or never, after a renewed session; the wrong limit in words.
- Browser: each step of a drag as an edit; saved walls not shown; a copy kept in the browser; nothing sent after signing in again; a name made to fit the page.

## What the next stories can reuse

- **A new kind of item** needs: in `shared/savedItems.ts` the rules of its values, its add and change, its saved form and its entry in `SAVED_KINDS` (which values are texts, how many a floor holds, the rule between values); its add and change in `itemChange` (`shared/projectItems.ts`) and its name in `deleteItem` if it may be deleted; in `src/sync/itemKinds.js` where a floor keeps it, `shown` and `values`. The store, the log, versions, sources, deletion, the route and the queue need nothing more.
- **Rules without zod** go in `shared/itemLimits.ts` and `shared/outline.ts` (`lineProblem`, `outlineProblem`, `openRing`; zones and the analysis area already use them through `projectModel.js`). `keptText` in `savedItems.ts` is a text kept as sent; a kind with line breaks (E01-REQ-35) needs one that allows them.
- **Items named by their floor or the project** (stories 7 to 9): the table's key is identifier and kind, and the floor may be null. The code still has to let an addition use its floor's identifier (`ProjectItems.check`), and `perFloor` and the page's `itemsIn` have to take one of the whole project.
- **References between items** (E01-REQ-12, 28): the store checks an item's floor alone; the queue has no "waits for another item" yet. `next()` in `saveQueue.js` is the place.
- **The save state** (story 2): each entry of the queue holds `wanted`, `held`, `refused` and `stuck`, and `waiting` holds its turn. Nothing is told to the page yet. The refusal's reason is in `outcome.reason` in `settle`, and is not kept.
- **A save without an answer** (story 4): the entry keeps its `request`, with its operation identifier, and stays `stuck: 'unanswered'`. `resume()` already sends what a session or a role held back; App calls it when the project is read again.
- **Tests**: `callersOf`, `changeItem`, `deleteItem` in `server-tests/project-change-helpers.ts`; `browser-tests/workspace-helpers.mjs`, taken out of `view-only.spec.mjs`; `changesOf` and `store` in `project-walls.spec.mjs`.

## Rulings (Claude, builder)

- The queue compares the page's state with what the store holds. Every edit is caught, also of a control added later. Cost if wrong: a control that changes state without being an edit would send.
- One reply for every later kind: `items` and `deleted` beside `buildings` and `floors`, in the change's reply; `items` in the project's. A stored result of the build before gets both as empty.
- An obstruction's values are `type` (`wall` or `obstacle`, fixed once added), `name`, `points`, `height` and `blocksViews`. A wrong value is named `changes.0.values.height`.
- A name may be empty, as the prototype allows, and has at most 100 characters. It is kept exactly as sent, spaces and Unicode form included. A control character or half of one is refused: the store could not keep the latter. On the page a control character that is pasted becomes a space, in the person's own name alone.
- The identifiers of deleted items have a small table of their own. Their last values are in the change log alone.
- In a shared project the page makes only the edited wall fit its rules, and of it only what was edited. The prototype normalised every wall of the project at each edit, which would have rewritten other people's names.
- After `not_signed_in`, a lost role or another account the queue stops, and goes on when the project is read again with the Editor's role, or at the next edit. When the session was only renewed it goes on by itself, once. It is part of E01-REQ-30, taken here because the queue would otherwise lose its place.
- The card "Import a drawing for this floor" is not shown in a shared project on a floor with walls: it lay over them for a member who opens the project.
- `item_not_found` says "no such item" for every kind; `item_limit` names the floor's limit in its message.

## Review

Medium: two fresh reviewer subagents, both asked for on model `opus` at medium effort; both reported the model as Claude Opus 5.6. The effort was set at the start of each; a reviewer cannot confirm it. One had the server, the shared rules and the contract with the page; the other the page, the queue and the contracts crossing both. Every changed file was in a `Checked:` list, some of the test files by their diff alone.

| Finding | Outcome |
| --- | --- |
| Queue knew items by identifier alone; later kinds share their floor's | Fixed, `queue:397` |
| A deletion undone while its request was being prepared was still sent | Fixed, `queue:186` |
| Queue stayed stopped when the session was only renewed | Fixed, `queue:297` |
| README's refusal table spoke of buildings and floors only | Fixed |
| `changeOutcome` gave the buildings' limit for a full floor | Fixed, `queue:414` |
| Wrong reason in a test's comment | Fixed |
| "Important": an outline over 100 points still goes through the crossing check, before sign-in is checked | Rejected: with zod 4.6.6 the check does not run after a failed length, measured both on the same shape of schema (0 runs, with and without `abort`) and on `itemChange` (one issue for an outline that also has no area). `store:213` now holds that |

### Separate review

A review of the whole story by a fresh agent, after the build. Everything it found is fixed:

| Finding | Outcome |
| --- | --- |
| Two browser tests counted requests that hold only when the server answers faster than the test acts: the queue joins edits made while it is busy | Each edit now waits for its answer before the next, in the drag test too, where a late answer could have hidden a second request; the counts stay. Checked with every answer of the change route 1 to 2 seconds late |
| README: the outline's area and touching edges, the range of coordinates and the order of a new floor and its walls were not stated; walls were missing from what is saved for everyone | Stated |
| `ProjectItems.check` knew a second change of one item by identifier alone | By kind and identifier. One reply changes: a request that renames a floor and then a building by the floor's identifier is refused with `item_not_found`, no longer `invalid_input` |
| An exception in the queue's `requestFor`, `send` or `settle` dropped the edit | After the request may have gone, the item counts as not answered (`queue:354`); before, the queue stops and keeps it until `resume` or the next edit (`queue:372`) |
| Unused imports, a second `SavedItem` type, a room comment that left out the other items | Removed; corrected |

A second review of the fixes, by another fresh agent. Everything it found is fixed or handed over:

| Finding | Outcome |
| --- | --- |
| An edit, or a `resume`, that came while a request was being made was forgotten when making it then failed: the queue stopped over it | It is tried once more for each of these, and stops when nothing new came (`queue`, "after an edit, or a call to go on, that came meanwhile") |
| A value that is not a number never equalled itself, so the queue compared for ever | Compared as JSON sends it (`queue`, "a value that is not a number") |
| An exception in `onStopped` made `run` and `take` reject with nobody to catch it | Caught, thrown at once or later (`queue`, "the page fails when it is told") |
| README and the leftover note left out redoing a drawing that was undone | Stated |
| Three points for a save without an answer; the size of a project filled to its limits | In story 4's notes; in `deferred-work.md`, owner story 2.6 |

**A browser test that failed now and then** (`view-only`, "Every control", at the Measure tool, in WebKit). The fault was the test's. `clickMap` looked for a place free of devices while the map was still sliding to the place searched for; when the slide ended before the click, a device lay under it, was chosen, and measuring ended. `workspace-helpers.mjs` now waits until the map stands still. With the slide's frames held back so that this happens, the steps failed 5 times of 40 before and 0 of 40 after.

## Not verified, and leftover notes

- In WebKit (the phone project) only the new file was run; CI runs the rest. Dragging a corner on Google Maps was not tested; its code is unchanged.
- The self-hosted server was not started; the restart was tested in the Workers test runtime.
- The notices still say that only buildings and floors are saved. That is no longer true of walls; story 9 owns their wording, and nothing reaches `develop` before it.
- Until story 2, undo and redo stay: undoing a wall's change sends the earlier value as a new edit; undoing a saved deletion shows the wall again on this page, but its identifier is used, so it is refused and stays on the page alone. Redoing a drawing that was undone does the same, once the undoing had deleted the saved wall.
- Until story 2, a wall's name and height are sent as they are typed: a request for each valid keystroke, or for the last one while an earlier is on its way.
- Until story 3, a refused deletion is not shown again, and a refused edit is not marked. The page says "Applied", never "Saved".
- Until story 4, a wall whose save got no answer, or "updating", is not sent again while the page is open.
