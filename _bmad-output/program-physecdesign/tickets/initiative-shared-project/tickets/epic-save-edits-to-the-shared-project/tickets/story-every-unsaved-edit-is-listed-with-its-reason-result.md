---
title: "Every unsaved edit is listed with its reason"
ticket: 3
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "fe8ae5858d94432fed7631149159ddf188c1b59f"
---

# Every unsaved edit is listed with its reason: result

Paths are under `site-studio/`. The save status in the header is a button now. It opens a list of what is not saved: each item with its kind, name, building and floor, state and reason. Choosing one goes to it. A refused value stays with its reason, also in the wall's properties. A deletion that is refused brings the wall back. While the server updates, the edit is sent again by itself. No rule of the server changed, and the package with no server is as it was.

## Verification & AC Proof

`queue` is `server-tests/project-save-queue.test.ts`; `browser` is `browser-tests/unsaved-list.spec.mjs`, each test named by its first words.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-21 | `src/sync/unsavedList.js`, `listed`; `src/sync/SaveStatus.jsx`; `src/sync/saveQueue.js`, `reasonOf` | `browser` "The list" (four items on two floors), "Nothing unsaved", "At each width", "Focus"; `queue` "the list" | Pass |
| E01-REQ-22 | `placeOf` in `unsavedList.js`; `goToUnsaved` in `src/App.jsx` | `browser` "The list" (a wall on the other floor, 5 km away; a deletion), "A row is chosen while a height is typed"; `queue` "choosing one" | Pass for walls. The other kinds come with their stories |
| E01-REQ-25 | `sendLater` and `leftOpen` in `saveQueue.js`; `again` in `changeOutcome`, `src/projects/projectChanges.js` | `queue` "sent again by itself" (six tests, the three codes each); `browser` "The server is updating" | Pass |
| E01-REQ-26 | `settle` and `roomMade` in `saveQueue.js`; `refusalReason` in `src/sync/unsavedReasons.js` | `queue` "each reason the store has" (13 cases), "a full floor" (two); `browser` "Refused", "The floor is full" | Pass |
| E01-REQ-27 | `takeBackDeletions` in `saveQueue.js`; `withPutBack` in `src/sync/itemKinds.js` | `queue` "deletions that are not made"; `browser` "A deletion the store refuses", "The person is" (two) | Pass |
| E01-REQ-31 | `keep` in `src/sync/typedValues.js`; `reasonOf` | `browser` "The person is made a Viewer", "The person is removed", each by a real change of the membership; "The role goes" | Pass |
| E01-REQ-54 | `settle` | `queue` "the wall is not there any more"; `browser` "A deletion the store refuses" | Pass |
| E01-REQ-57 on the page, 58 | `takeBackDeletions` | `queue` "deleted after its change was refused", "a wall whose addition was refused"; `browser` "Someone else changed one wall", "A wall whose addition" | Pass |
| INV-2 | "not saved:" only when it is known; `reasonOf` | `queue` "every reply the change route declares": every code of `shared/refusal.ts`, five other replies and no answer | Pass |
| INV-3 | Unchanged: `error.current` is used nowhere | `browser` "Someone else changed one wall": the store read afterwards | Pass |
| INV-4 | `kept` in `saveQueue.js` | `queue`, `browser`, as for E01-REQ-27 and 31 | Pass |
| The list, the count and the marks agree | All three read the one answer of `notSaved`, `src/sync/saveState.js` | `browser` compares the header's number with the rows each time it reads the list; `queue` "140 random steps" | Pass |
| Accessibility | Shared classes; the button says whether the list is open; Escape and focus | axe on the status and the list in four states and on the reason in the properties; `expectSharedClasses`; `browser` "Focus", "Nothing is left to save" | Pass |

Runs before the separate review: type check and build pass; `npm test` 1,721 pass; the server files `project-save-queue`, `project-changes`, `project-changes-client` and `project-obstructions` 132 pass. In Chromium `unsaved-list`, `save-state`, `project-walls`, `project-changes`, `shared-project`, `view-only`, `project-page`, `session-in-place`, `pending-input`, `window-messages` and `project-data`: 176 pass. In the phone project (WebKit) `unsaved-list` and `save-state`: 30 pass, and 7 are for the desktop alone. The first WebKit run failed in "The role goes", whose test did not open the properties again on a phone; it was corrected and passes in both browsers, with no change to the application. The whole suites were not run here; CI runs them.

**Looked at** in the built app at 1280 and 375 px: an empty list, a refused wall, a wall that is back, the list with four items, the view-only page with it, and a wall gone to. That showed the reason in the properties cut off after one line, and the list wider than a window of 320 px. Both are corrected.

**Extra check, high risk: each line, what makes it untrue, and what takes it away**

| Line | Does the page know it? | What takes it away |
| --- | --- | --- |
| "Finish typing to save this." | Yes: a field holds a text | The field is left, or two seconds pass with a valid value |
| "… may have been saved." | It says that it does not know | An answer to the same request, when it is sent again; for a first lost reply only opening the page again, until story 4. "It is sent again by itself" is said only while it is |
| "… is updating", "… cannot open this project's data yet" | Yes, that the server answered so. The line does not say whether the edit was made, as the server does not know: it sends a change twice by itself, and the first may have been made and cut off (`server/objects/call.ts`) | The next answer. While nothing can be sent, "… may have been saved" is shown in its place |
| "someone else changed this", "someone else deleted this" | Yes: the store's refusal | A reload; deleting the item takes the second away. An item taken back keeps the first |
| "access changed" | Yes: a refusal, or the project read as a Viewer | The role given back. For a deletion that was taken back: the person's next edit or deletion of the wall, or an edit of it that was waiting: the wall then says how that one stands |
| "you were signed out", "set up two-step verification first", "another account is signed in" | Yes: a refusal before the store looked | The queue going on, after the project is read again or at the next edit |
| A value refused | Yes: the store's refusal | Another value. "This floor already has 100 …": also a deletion of that kind on that floor that the store saves |
| "this could not be sent" | Yes: no request was made | The next edit |

`queue` "140 random steps" checks this 40 times over with fixed random numbers: edits, drawings and deletions of three walls or more, each kind of answer, lost replies, another person's changes and deletions, the role lost and given back. At each step a wall without a row is as the store last answered it, each Unsaved one has a reason, and the list has as many rows as the header counts.

**Faults put in and taken out again**, each making its test fail:

- Queue and list, 34: among them a new identifier when sent again; not sent again; a repeat that looks like Saving; a lost reply forgotten; "sent again" promised to a Viewer; each kind of refused deletion not taken back; one without an answer taken back; the mark lost, or kept after an edit; the wall put back at the end; the wrong reason for a stop; the refused field not passed on; "not saved" for no answer; typed text lost; rows left out.
- Browser, 19: focus not given on; the row's place not kept up; Escape reaching the page; the list's text taking no focus; a press that leaves the field at once; the list closing while one works; the map not moved; the floor not shown; the heading not in focus; a wall not put back on the page; told at each change; kept text not told; one message replacing the other; the header counting the queue alone; a typed value not listed; no reason on the wall; a long name not broken; the list wider than the screen, or away from its button.
- Six were not caught at first ("a repeat that looks like Saving", "too old after a lost reply goes on", "the mark kept after an edit", "told at each change", "the map not moved", "kept text not told"). Their tests were made stricter and then caught them. A seventh, taking out a guard against selecting a deleted wall, made no difference, and the guard was taken out of the code.

## What the next stories can reuse

- **A new kind of item** has in `src/sync/itemKinds.js`, beside what story 1 named: `about` (kind and name in the list), `select` and `at` (what to select and where the map goes), `fields` (the name of each value and the rule it breaks) and `limit` (how many there may be, `per` floor or project; a deletion makes room by the same). The list, the reasons, the count and the return of a deleted item then need nothing more. `placeOf` answers `select`, which `goToUnsaved` in `App.jsx` gives to `choose`; analysis settings, a placement and the Capacity window need their own opening there. Its properties take `reasons={standingReasons(…)}` and a heading with `tabIndex={-1}` and `ui-focus-target`, which gets the focus.
- **A reference to something else** ("it names a device that is not on this floor", "Waiting for ‹device name› to be saved."): add the first to `refusalReason`; the second is a reason in `reasonOf`.
- **Story 4, sending again**: an open request is in `asked`. It may have been made, whatever the answer was. `leftOpen` sends again after 2, 5 and 15 seconds and then every 30, today only what the server asked for again, and a request that was already being sent again. To send every lost reply again, drop that condition (`if (again || asked.tries)`). `settle` keeps such a request when a refusal comes before the store looked, and sends the same one once it may; one too old stays, waiting for the reading of the project.
- **Story 4, buildings and floors**: one more list of rows for `notSaved`, with an entry in `ITEM_KINDS` or its own case in `listed` and `placeOf`.
- **Story 4, a deletion behind an edit without an answer** was not sent, but has the line of that edit until it settles.
- **A field**: `useTypedValue` takes `name`, what the list calls the field when its text is kept.
- **Tests**: `status`, `told`, `sentBy`, `stopClock`, `expectState` and `expectAccessible` are in `browser-tests/wall-helpers.mjs` now. In `unsaved-list.spec.mjs`, `expectList` reads the list and compares the header; `heldBack` holds one change; `setRole` changes the person's role for real.

## Rulings (Claude, builder)

- The list is no dialog. It stays open beside the work until it is closed, so that a value still being typed can be seen in it: opening it takes the focus from the field, which saves the value or drops it. Choosing an item closes it.
- After choosing an item the focus is on the heading of its properties; for a deleted one, on the status. The map goes to the wall, as it may be far from where the floor opens.
- The list also shows what is being saved, without a reason. The header counts the Unsaved ones alone when there are any (E01-REQ-20), so the list can have more rows than its number.
- A first lost reply says only "The server has not confirmed this, so it may have been saved." That it is sent again by itself is true from story 4 on. A request that is being sent again and then gets no answer goes on being sent, and has the whole line.
- A Viewer's page brings back every deletion that was not sent, not the refused one alone: none of them can be made any more. When the role is given back they are not made by themselves, as the wall is on the page again; the line stays until the person changes or deletes the wall. Against: the person has to delete twice.
- An answer that the server is updating, or cannot open its data, leaves it open whether the edit was made. So a deletion that got it is not taken back when the role goes, but says that it may have been saved, and goes again under its own identifier once the person may edit. A wall whose addition got it, and that was then deleted, comes back when the role goes.
- A full floor (Claude, orchestrator; in the epic's rulings): when the store saves a deletion there, every wall refused for the limit goes again as it is, the first edited first. This is an exception to E01-REQ-26. A deletion of a wall that is not there any more counts as made, so it does the same. The limit is `per` floor or project in `itemKinds.js`.
- A deletion refused for any reason brings the wall back; one after which someone may sign in again does not, as it is still to be sent.
- "‹name› is back: its deletion is not saved." is said when a wall comes back, in place of "Barrier removed.". The words are new.
- "not saved: this could not be sent. It is sent again with your next edit." is new, for a request that the page could not make.
- A refusal is told to a screen reader with the item's name and reason, once for each reason; several at once with each reason once.
- The reason is also under the heading of the wall's properties. A field in use is not spoken of there.
- The project being gone for a person (`project_not_found`) makes the page view-only, as `access_changed` does.

## Review

Medium: two fresh reviewer subagents, both asked for on model `opus` at medium effort. Both reported Claude Opus 5.6. The effort was set at the start of each; neither could confirm it. One had the queue, the reasons, the rules and the contracts with the page and the server; the other the page, the list, the styles and the browser tests. Every changed file was in a `Checked:` list. All 16 findings hold and are fixed:

| Finding | Outcome |
| --- | --- |
| Medium: "access changed" stayed on a wall whose own edit was saved since, and hid the line of a refused value, which was then sent again unchanged | An answer to the wall's own edit takes the line away, and a refused value stays refused with its line first. `queue` "taken back with an edit of its own" |
| Medium: a deletion that waited behind an edit without an answer was said to be possibly saved, and did not come back when the role went | It comes back; the line is that of the edit. `queue` "a deletion that waits behind" |
| Medium: Escape right after a click on the status in Safari, or after a click on the list's text, threw away a wall being drawn | The status takes the focus of its click, and the list that of a click on its text. `browser` "Nothing unsaved" |
| Medium: a press on a row did nothing when the field that it left changed the rows above | The field is left at the click. `browser` "A row is chosen while a height is typed" |
| Low: several walls came back in another order | In their places. `queue` "several taken back" |
| Low: a Viewer could read "sent again with your next edit" | "access changed". `queue` "the queue itself fails" |
| Low: after rows above it had gone, the focus skipped one | Its place is kept up. `browser` "Focus", now with five rows |
| Low: a text kept alone was not told to a screen reader; "You can no longer edit" and "is back" replaced each other | Told; said together. `browser` "The role goes", "The person is" |
| Low: from 901 to 1,050 px an Editor's list opened away from its button | Under it. `browser` "At each width", for an Editor too |
| Low: the test of the updating server could move its clock before the page waited | It waits for the page first |
| Nits: a comment that said the opposite of what `again` relies on, two comments badly wrapped, a wrong file name, two unused helpers in the tests, the list's button missing from `editing-controls.mjs` | Corrected; the check of every control opens the list |

The first four and the two after them were tried with a test that failed on the code before, or with the fault put back.

### Separate review

A review of the whole part by a fresh agent, after the build. All eight findings were confirmed and are fixed. The tests named for the first five failed on the code before.

| Finding | Outcome |
| --- | --- |
| High, rare: `updating` and the two answers on the data were taken as proof that nothing was made. An edit that was made then went again under a second identifier; a deleted wall could stay in the project while the page said Saved | Any such request counts as possibly made: it keeps its identifier through every stop, and says that it may have been saved while it cannot be sent. `queue` "made though the answer was that the server is updating" (three answers, six stops, an addition, a change, a deletion and an addition deleted since); the random runs now have such answers after the store made the edit, and found the fault on the code before ("one item, added twice"). The test and the comments that said the opposite are corrected |
| Medium: a wall refused for a full floor was never sent after room was made | It goes again, as ruled above. `queue` "a full floor"; `browser` "The floor is full" |
| Low: a wall that came back kept "access changed" when its own edit was later stopped for another reason | The present reason wins, and while that edit is on its way the wall says Saving. `queue` "taken back with an edit of its own" |
| Low: of two refused deletions the second message replaced the first | The message counts both while it is up. `browser` "Two deletions refused" |
| Low: in a window not in front, the focus that the list had moved itself was not remembered | It is noted where it is moved. `browser` "Focus in a window that is not in front", which stands in for such a window by keeping the focus events from the page |
| Test: a height could be saved by its two seconds before the click | That timer is held |
| Test: a message that shows for 4.5 seconds was looked for late | Its timer is held, and it is looked at first |
| Test: the last row never went while one before it stayed | Added to `browser` "Focus" |

Looked through for other uses of real time: `changesOf`, in all files that use it, now also holds the page's 15 seconds for an answer, which could run out while a test held a reply back.

`view-only` "Nothing changes" failed once in these runs. The trace showed the fault in the test, which is older: it pressed "Fit plan" 64 ms after another press had begun a zoom, and Leaflet passes over a request to zoom during a zoom, so the first picture of the map was taken at another zoom than the second. With the press put into the zoom on purpose, the old test fails with the same numbers and the corrected one, which waits until the map stands still, passes.

Eight more faults were put into the queue (room made on any floor, for any kind or any refusal, in the wrong order, or not after a deletion already done; an open deletion taken back; an old reason first; a new identifier after a stop), and each made its test fail.

Runs after these fixes: type check and build pass; `npm test` 1,721 pass; `project-save-queue`, `project-changes`, `project-changes-client` and `project-obstructions` 135 pass. In Chromium `unsaved-list`, `save-state`, `project-walls` and `view-only` pass: 55, and the one named above, which passes since its correction. In the phone project `unsaved-list`: 14 pass, and 4 are for the desktop alone.

A repeat review of those fixes, by another fresh agent, with 6,000 random runs of the queue against a simulated store: no lost edit, no second identifier, no second item and no false Saved. Its two findings, both low, are fixed:

| Finding | Outcome |
| --- | --- |
| Low, reproduced: a wall's height was changed while another wall was on its way, and the wall then deleted. When the store refused that deletion, the wall came back with the new height, said that it may have been saved though that edit was never sent, and nothing sent it | An edit that the deletion had gone in place of waits again, and goes by itself. Only an edit that waits has the present reason; any other the one its deletion was taken back for. `queue` "a deletion refused after an edit that had not been sent", which failed on the code before |
| Test: the tests held back every timer of 15 seconds, which is also how long the queue waits before its third repeat, so no browser test could see that repeat | The timer of a request is now known by what it does. `browser` "The server is updating" goes on to the third repeat; with the old helper it fails |

Runs after these fixes: type check and build pass; `npm test` 1,721 pass; `project-save-queue` and `project-changes-client` 97 pass. In Chromium `unsaved-list` and `save-state` pass.

## Not verified, and leftover notes

- A real screen reader was not used; the announcements are checked as text in a live region. Touch was not tried by hand.
- Google Maps was not tried: going to a wall calls the same function of the map there.
- An outline that crosses itself cannot be made on the page, which refuses it first; its line is tested in `queue` alone. So are the limits in "use 100 characters or fewer." and "from 0.1 to 50.".
- Whether the page goes on by itself after two-step set-up in the dialog was not tested: story 4 (E01-REQ-30).
- A first lost reply stays Unsaved until the page is opened again: story 4.
- The empty list says "All edits are saved", while devices, routes and the rest are not on the server yet: stories 6 to 9; nothing reaches `develop` before story 9. The same holds for the notices.
- Choosing an item while a wall, a zone or a route is being drawn ends that drawing, as choosing one beside the map always did. Owner: story 3.1, the project frame.
- Closing the page with unsaved edits gives no warning, and a refused value cannot be copied: story 2.3.
- Unsaved edits of the browser's own tab are all the list knows: what others are saving is not in it (story 2.4).
