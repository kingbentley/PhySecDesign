---
title: "I delete an empty floor or building, and see what stands in the way"
ticket: 4
status: done
interactive: false
review: "the builder's own reading; the ticket asks for no separate review, and the review of the whole story covers this part"
baseline_revision: "a5829000ec31bc1f1917c51e02eef1786038eb4d"
---

# I delete an empty floor or building, and see what stands in the way: result

Paths are under `site-studio/`. In the managed list of a shared project an Editor deletes a building or a floor: the page asks once more, sends one request and waits. A refusal names what is there. A request without an answer is sent again as it was. Without a server, restoring a revision deletes no building or floor and renames none. No server file and nothing in `shared/` changed.

## What is where

- `src/placeDeletion.js` (new: the table of the request's states, whether it may be sent, the words of a refusal, the next floor and the focus), `src/DeletePlaceBox.jsx` and `src/place-delete.css` (new), `src/FloorManager.jsx` (the Delete control), `src/App.jsx` (the question, what follows the answer), `src/projects/projectChanges.js` (`deletePlace`; a refusal's `standing`), `src/sync/saveQueue.js` (`placeDeleted`, which learns the deletion as the news of it does), `src/projects/sharedProject.js` (the words).
- `src/restoredDesign.js` (new: what a restore puts on the page without a server), `README.md`.

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E06-REQ-50 | met | `browser-tests/delete-floor.spec.mjs` at 1280 and 375 (the question, Escape, Cancel, nothing sent); a Viewer has no control (`view-only.spec.mjs`, by `editing-controls.mjs`). During an alignment the list is disabled and inert as before: read, not tried |
| E06-REQ-51 | met | `tests/place-deletion.test.mjs` (a deleted floor that is still shown does not count); browser: the reason as the control's description, `aria-disabled`, a press sends nothing |
| E06-REQ-52 | met | unit tests (a wall not sent, Conflict, a name, a typed value, each form, a shape begun, another floor); browser: a wall half drawn, and a wall whose answer is held |
| E06-REQ-53 | met | unit tests; browser: "Deleting…", the floor as it was also after the page's own news of the deletion, a wall drawn meanwhile listed, told once. Another floor chosen while the answer is out: not tried in this part; the review of the whole story found a fault there and it is fixed (finding M1, section "Review of the whole story" of part 5's result file) |
| E06-REQ-54 | met | unit tests (1 and 25 records of three kinds, floors, renamed, the last one); browser at both widths (a device with a long name that is markup, a building with a floor, no scrolling sideways) |
| E06-REQ-55 | met | unit tests (the same request; then deleted, already gone, refused, session ended, role lost, identifier too old; a closed page); browser: then deleted, then refused. A hidden page: not tried |
| E06-REQ-56 | met | unit test (a colleague first; "already", and who did it from the news). Once the news has come the control is gone (story 3's tests) |
| E06-REQ-57 | met | unit tests; browser at both widths: the next floor not loaded, its reading held, the deleted one with its line until then; the last of a building. "Without an answer" was tried as a reading that is held, not lost |
| E06-REQ-58 | met | browser: the focus on the next floor's row, on "Add floor", on "Add building", on a refusal's heading, on Delete. That it is announced once: read, no screen reader |
| E06-REQ-59 | met | browser at 1280 and 375, keys alone, with the shared-class and axe checks and the widths measured; screenshots of a refusal were looked at |
| E06-REQ-60 | met | unit tests (also Undo, and a number given again); browser on the page with no server |

## Rulings (Claude, accepted on the product owner's instruction, 2027-01-02)

16. Ruling: the deletion is sent by itself, not through the save queue, one at a time, and is not kept once the page is closed. Cost if wrong: `accepted-limits.md`, story 2.6, rows 23 and 24.
17. Ruling: until its answer comes the page keeps the floor or building and shows "Deleting…" alone, also where the news of the deletion (the person's own or another's) has come first. A refusal of an addition there would otherwise say "someone else" of the person's own deletion. Cost if wrong: row 26.
18. Ruling: after a sending without an answer, a refusal by the store is said as the store's; one made before the store is asked (session, role, the identifier's age) is said as "may have been deleted"; where the news says that it is gone, that is said. Cost if wrong: one line in `placeDeletion.js`.
19. Ruling: an ended session or a lost role ends the request with its answer. It is not taken up after signing in again. Cost if wrong: one press.
20. Ruling: every building and floor has Delete but one that the store never had, which has Remove as before. One whose addition is on its way says "not saved yet" at a press. Cost if wrong: one condition.
21. Ruling: "the last one" counts what the store has, so a floor that is on the page alone does not count. Cost if wrong: one press that the store refuses.
22. Ruling: a reason not to send (the last one, something unsaved) is shown under the row at the press, as a heading that takes the focus; before a press the last one is a description of the control and its tooltip. Cost if wrong: a line that is always shown.
23. Ruling: the next floor is not opened where something has been begun meanwhile, a window is open or a field has the focus. The deleted floor stays with its line until the person chooses. Cost if wrong: one press.
24. Ruling: the focus moves only if it is still with the deletion. "The control in its place" is the next floor's row, not its Delete button. Cost if wrong: one line of `focusAfter`.
25. Ruling: while a floor or building is being deleted it is not renamed, and no floor is added to the building. Its drawing tools stay. Cost if wrong: row 25.
26. Ruling: on a phone the list stays open when the page opens the next floor after a deletion, so that the focus is on the list. Cost if wrong: one press to close it.
27. Ruling: in a restore, a device of a floor added since takes a new number where the revision brings its number back, with its routes and notes; two floors may then have one name; a restore past a project's limits is refused. The line always says that what was added stays. Cost if wrong: row 27.
28. Ruling: the random runs of the person's own deletion are runs of their own, so that no draw and no least number of the older runs changes. Cost if wrong: 100 s more in CI.

## Random runs (`server-tests/project-place-deletion-own-random.test.ts`)

250 orders of 220 steps: the deletion runs of story 3, with each person also deleting from their page, and more new floors refused for their name. Counts, with the mix of steps as changed in the second review of pull request 65 (part 5's result file): own deletions of a floor 361 and of a building 87; done 38, refused 188, already gone 133, refused by something other than the store 72, not sent as something was begun 9, "may have been" 8; 202 requests had no answer; 313 were not asked for because of unsaved work. A refused name went again 27 times (3 before the change). Checked besides: no deletion is sent of a place with something unsaved on it, and no page takes off a place whose deletion is not answered. One change to the model in these runs alone: what was let go and stayed on the page as it was, set to the same value, is no edit (seed 212 failed without it).

The older runs are as they were, and passed.

## Faults put in

| Fault | Failed |
| --- | --- |
| A refusal after no answer said as "not deleted" | 1 unit test |
| What is begun not asked again as the request is sent | 1 unit test |
| A request without an answer not sent again | 3 unit tests |
| Unsaved rows not counted | 2 unit tests |
| No new number in a restore | 1 unit test |
| In `App.jsx`: nothing counts as unsaved | browser, the unsaved test |
| In `App.jsx`: the page marks a place whose deletion is not answered | browser, the held test |
| In `App.jsx`: the next floor not opened | browser, both widths |
| In `App.jsx`: a restore puts the revision's design in place | browser, the test with no server |

The new unit and browser tests are all of new code, and could not pass without it.

## Older tests changed

`shared-project.spec.mjs`: a shared project's list now has three Delete buttons, and still no Remove. `design-walk.mjs`, `editing-controls.mjs` and `every-control.spec.mjs`: the Delete controls, the question's "Delete" (saves one deletion of a floor) and "Close".

## Tests run

Container, `workerd`, Chromium. Nothing on Cloudflare. Type check: no error. Unit tests: 2,625, of which 2,617 passed and 8 skipped (`tests/place-deletion.test.mjs` alone: 26). `test:sites`: 4 passed. Build: succeeded.

- Server: `project-place-deletion*`, `project-news-random*`, `project-floors-random`, `project-conflict-random`, `put-back*`, `project-save-names*`, `project-save-queue*`, `project-save-news`, `project-save-access`: 277 tests in 16 files, all passed.
- Browser, one run at a time: `every-control` and `view-only` 10; `project-deleted-floor` and `project-floors` 39; `project-changes`, `put-back` and `unsaved-list` 68; `shared-classes`, `project-news-changes` and `shared-project`: all passed but one test of `shared-project`, which expected no Delete control (changed as above, then 7 of 7 passed). After the last edits: `delete-floor`, `project-deleted-floor`, `shared-project` and `view-only`, 37 passed.
- `every-control` was not run again after the last edit, which counts the last floor without filtering the whole list.

## Not checked

- WebKit (not installed here); a real screen reader; a finger; Cloudflare.
- The other browser files, which are left to CI.
- In a browser: the controls during an alignment, a hidden page, leaving the page while a deletion is out, another floor chosen while it is out, a prepared report over the person's own deletion.
- A restore that would pass a project's limits.
