---
title: "Kept edits and the change log agree with what the page shows"
ticket: 4
status: done
interactive: false
review: "medium"
baseline_revision: "7dcecd3"
---

# Kept edits and the change log agree with what the page shows: result

Paths are under `site-studio/`. "Put back" judges by what the page has heard from its checks, not by its opening, and an open offer's reasons follow what comes in. Tests hold that the change log is only added to. The time to the other page and the rows of a check are measured, the month's cost is worked out, and the manual says what people see. No separate review (the ticket); the author read the diff against `REVIEW.md`, as no agent could be started.

## What is where

- `src/account/putBack.js`, `src/sync/saveQueue.js` (`isBehind`): no second record; `known` as it was since story 2.
- `src/projects/newsChecks.js`: the last part of news says when its check was sent (`askedAt`). `src/App.jsx` keeps it as "when the page knows the project from", and tells the offer of each check.
- `src/account/KeptNotices.jsx`: keeps which rows a press left for the state of things, and judges them again after each drawing of an open panel.

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E04-REQ-38 | met | `tests/put-back.test.mjs` (2 new, 1 extended); `server-tests/put-back.test.ts` (4 new: changed, deleted, a floor added since, news waiting, an edit kept since the last check, one's own version not shown yet); `put-back-random.test.ts`, now with checks and items in use; `tests/news-checks.test.mjs` (1 new); browser, `put-back.spec.mjs`, the last test |
| E04-REQ-39 | met | the same browser test: both lines follow within 5 seconds, the focus and the text shown to be copied stay, the line above the notices stays empty. Its rows are in no live region. Not with a screen reader |
| E04-REQ-40 | met | `tests/change-log-append-only-sweep.test.mjs` (the sources, and 7 planted breakages); `server-tests/project-change-log.test.ts`, "every declared route", called by an administrator, an Editor, a Viewer and a token |
| E04-REQ-41 | met, as built by stories 2.1 and 2.2 | `project-change-log.test.ts` "holds who, their name then, ..." (renaming and removing the member leave it); `project-changes.test.ts` "in turn, also after the item was changed again, and ten at once: one change, one entry" and "one operation of two items with one stale ... no log entry" |
| E04-REQ-42 | met | below |
| E04-REQ-43 | met | manual chapters 1, 5, 6, 7 and 9, `README.md` of `site-studio/`, the PDF rebuilt (77 pages) and its changed pages looked at |

"Must not change": the outcomes for a page that has taken nothing in are the table's cases, unchanged and passing.

## Measured (E04-REQ-42)

20 trials on 2026-12-31: two browser contexts of Chromium on the locally run built Worker, 1280 wide, two accounts, one project; a random wait of up to 3 seconds before each. Times in milliseconds until the other browser showed the change, from the save's answer and, in brackets, from the last key or release. All 20 under 5 seconds; none was repeated. The slowest: 2,986 from the answer, 4,753 from the key (a typed value, which goes 2 seconds after the last key).

| Round | Height typed, left to the timer | Name and Enter | Wall drawn and saved | Camera dragged | Wall removed |
| --- | --- | --- | --- | --- | --- |
| 1 | 1698 (3734) | 2337 (2355) | 2112 (2157) | 1409 (1439) | 1248 (1283) |
| 2 | 1199 (3229) | 716 (739) | 2274 (2306) | 1015 (1044) | 1528 (1553) |
| 3 | 717 (2752) | 2984 (3003) | 2495 (2526) | 2175 (2204) | 2986 (3014) |
| 4 | 2721 (4753) | 22 (43) | 2377 (2405) | 146 (178) | 421 (445) |

The other page made 29 checks in the 87 seconds of the trials, and 19 in 60 seconds left alone (about 1,140 an hour). The script was temporary and is not committed. Rows of a check, by the store's own count (`project-news.test.ts`, "what a check costs in rows"): installation 9, room 5 with nothing new and 4 with one operation, none written; two requests to Durable Objects.

Cost, an estimate: `cloudflare-limits.md`, "The checks for changes". It counts the 3-second cadence, about 1,200 checks an hour; checks sent at once (a page back in view, an answer with more parts) come on top. Five people, expected: 0.15 US dollars a month beyond the plan; two: nothing. The worst case, objects awake all the while, stays at that only while the installation's object is awake less than about 11.3 hours a day; above that, 12.65. By reading the code nothing keeps an object from hibernating between checks. Nothing was run on Cloudflare.

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-31)

1. An edit that would go on a version the page does not show yet (its news waits, the item in use) is left as "this page is older than this edit." The queue sends on the version the page shows, which the store would refuse. News that says changed, deleted or saved is judged by at once.
2. An item that the page has held is no addition that may still arrive: with nothing known of it, it is deleted. Without this a deletion whose news waits was called "older than this edit".
3. When the reasons are worked out again, the lines "a later edit of it was" (and "was saved"), "it could not be taken out" and "copy" stay: they say what the press did. A row that would now go, or is saved, shows the reason it was kept with (`accepted-limits.md`, row 11).
4. "The time that check was sent" is taken of the last part of an answer only: before it the page does not know the whole.
5. One older assertion changed: in `put-back.spec.mjs`, "Beside the page's own unsaved edits", the row that said "this page has another edit of it" says "changed since" once that edit is saved (E04-REQ-39).

## Tests run (Chromium; type check clean)

- Unit: `npm test`, 2,239 passed. `npm run test:sites`, 4 passed.
- Server: `put-back*`, `project-save-*`, `project-kept-random`, `project-news*`, `project-change-log`, 384 passed in 18 files (the queue's `isBehind`, "Put back", the new tests). No route and nothing in `shared/` changed, so no route sweep.
- Browser: `put-back` and `kept-offer`, 51 passed (the offer); `project-news`, `project-news-changes` and `others-while-editing`, 64 passed (what `ProjectPage.jsx` and `App.jsx` do with a check).

After the review's fixes (2026-12-31): type check; `npm test`, 2,240 passed; server, `put-back`, `project-save`, `project-kept-random`, `project-news`, `project-change-log`, 384 passed in 18 files; browser, `others-while-editing`, `put-back` and `project-news`, 54 passed; `project-news-changes`, `project-changes`, `project-devices`, `project-drawing`, `project-drawn`, `project-walls`, `save-state` and `view-only`, 152 passed (before the changes to the older tests); the older tests changed after that, 22 passed.

## Faults put in

| Fault | Caught by |
| --- | --- |
| `isBehind` not asked | `server-tests/put-back.test.ts`, one's own version not shown yet. **Not by the random runs** |
| `mayArrive` without `isHeld` | the same file, with news waiting |
| The opening kept as when the page knows the project | browser ("older than this edit") |
| The reasons not worked out again | browser |
| An update, a deletion, a drop, a second or replacing writer, the table named elsewhere, a store emptied | the sweep's own cases |

## Review of the whole story, and its fixes (2026-12-31)

A fresh agent reviewed 2897320..5fb5283: 0 high, 1 medium, 6 low. CodeRabbit's two points on 5fb5283 and the WebKit failures of its full run are fixed in the same round. The fixes had no further separate review, as no agent could be started: the author read the diff against `REVIEW.md`. The orchestrator read the change of the sliders (`typedValues.js`, `App.jsx`, `CameraControls.jsx`) on 2026-12-31 and found no fault.

| Finding | What became of it | The test that fails without it |
| --- | --- | --- |
| M1, a slider pressed and not moved was not in use | Fixed (`sync/typedValues.js`): in use from press to release, also on `pointercancel`, a lost pointer capture and when the field goes; what waited is judged at the release. Both sliders | `others-while-editing`, "A slider pressed and not yet moved ...": fails with the grasp taken out, with no judging at the release, and with the drawing's opacity alone left out |
| L1, the manual on a sign-out | Chapters 7 and 9 say that the sign-in page may appear where nothing was unsaved; PDF rebuilt, pages 51 and 71 looked at. The sentence on a held slider is true since M1 | None (text) |
| L2, an offer after an empty check | Test added | `put-back`, "An edit kept after the last check ...": fails with the panel's subscription taken out |
| L3, tests on a slow machine | `SOON` in `put-back`; `centreOf` asks again until there is a box, for 10 s; the wait added for the finger test is out | The tests themselves; no fault was put in |
| L4, `README.md` on a full floor | Corrected | None (text) |
| L5, the whole history can be read | The route stays. Ruling in the epic's Notes; notes for stories 2.10 and 2.16 in `deferred-work.md` | None (ruling) |
| L6, leftovers | `queue.theirs` stays and says why (`deferred-work.md` names it for story 2.5); the comment in `App.jsx` and the indent in `MapCanvas.jsx` put right | None |
| CodeRabbit, 1,200 checks an hour called the most | Said to be the cadence, with the two causes of more; the month is called an estimate | None (text) |
| CodeRabbit, the sweep missed the table's own name | The statement rules see the literal name too | The sweep's planted deletion that names `change_log` |

Ruling (Claude, accepted on the product owner's instruction, 2026-12-31): the grasp ends by no `contextmenu` or window `blur`, as a finger held still may raise the first while it still holds; where a release is never told, the next press of the slider, or choosing another item, ends it.

### The full browser run on 5fb5283 (CI, WebKit) and the older tests

| Failure | Cause and fix |
| --- | --- |
| `project-news`, "A stale reading that says Viewer ...", iPhone size | The test's: the map's clicks close the properties on a phone, and the button is hidden. Reproduced in Chromium at that size with touch; the test looks for it hidden or not |
| `put-back`, "Where the browser gives no lock for tabs ...", WebKit | The test's, by reading: a panel that goes with its rows says that the real lock was given, so the stand-in on the `navigator.locks` object was lost (that WebKit made the object anew is not verified). Part 4's change of `KeptNotices.jsx` only judges and sets reasons, and closes nothing. The stand-in is on `LockManager.prototype` and the test sees that it was asked |
| `project-data`, the helper `endedInTabOne` | The test's: a check told tab 1 of the other account first. Reproduced in Chromium with tab 2 held 4 seconds; passes with the checks held off until the dialog |
| On 29c4b85, `project-news-changes`, "A wall put back by a refused removal and not yet drawn ..." | The test's: a check takes news in and draws in one step, also while the test holds drawing. Reproduced in Chromium with a 4 second wait; the checks are held off from before the colleague's change to the end. The other tests that hold drawing want the news, and make their change after the hold has begun |
| On 29c4b85, `save-settles`, "... asks for two-step set-up ..." | The test's: a check could find North saved before its request was sent again. Reproduced in Chromium at a 150 ms cadence, where the check came between the lost reply and the hold; the checks are held off from before the reply is lost to the end |
| On 15af7bc, `signin`, "opening and closing Revisions ..." (Chromium, shard 6): every expectation passed, then "apiResponse.json: Response has been disposed" | The tests' helpers: the test ends just after a reload, while a handler is still asking the server for the session, and closing the context breaks its request. Reproduced with a wait of 800 ms in `accountOf`, where the test after it failed with the same error. The handlers of the shared helpers that ask the server go through `untilClosed`, which is silent only once the context is closing; an error put into one during a test still fails it. The spec files' own handlers of checks and readings need none: their asking has ended before the test does |

Older tests were then searched for the same: with a 4 second wait put after each change of session, account or role (a temporary change, not committed), the files with a shared project's page were run in Chromium (`access-lost`, `another-account`, `connection`, `copying`, `device-labels`, `leaving`, `put-back`, `kept-offer`, `project-changes`, `project-data`, `project-devices`, `project-walls`, `save-settles`, `save-state`, `unsaved-list`, `view-only`, `session-in-place`, `session-use`). 22 runs of tests failed. 21 now hold the checks off (`withoutChecks`) and passed again with the wait: `access-lost` 3 (names and another member; the two sessions that only expired), `another-account` 1 (My account), `copying` 1 (a deletion without an answer), `kept-offer` 2 (not yet told), `leaving` 4 (another account; the two sign-out warnings; the sign-out in another tab), `put-back` 1 (the offer open), `project-changes` 1 (session ended), `project-devices` 1 (touch drag), `save-settles` 2 (a floor as a Viewer; two edits unsaved), `unsaved-list` 3 (both of "The person is ..."; the half-typed height), `view-only` 2 (refused save; lost reply). The 22nd, `connection`, "The session ends under the set-up dialog ...", is not of the checks and is unchanged: about 1.1 s after the cookies are cleared the page reads the session and the project and shows the session-ended dialog, with no check sent; a test slower than that there would not find the set-up dialog. What starts that reading is not known.

The wait does not reach every order: a check can also come between steps where none was put in.

So the search was made again with a build, never committed, in which a check follows the last after 150 ms instead of 3 seconds, in Chromium, over the files that open a shared project's page: the ones above and `another-account`, `project-news`, `project-news-changes`, `others-while-editing`, `project-drawing`, `project-drawn`, `project-capacity`, `every-control`, `membership`, `pending-input`, `project-members`, `project-page`, `projects`, `shared-project`, `signin`, `style-capture`, `two-step-required`, `administration-role-lost` (serial files also without `mode: "serial"` where one failure hid the rest). No fault of the app was found.

- **The test rested on no check coming** (27 runs of tests, now holding the checks off, or waiting for one before going offline): `access-lost` 1, `connection` 2, `copying` 2, `leaving` 1, `project-changes` 6, `project-devices` 4, `project-drawing` 1, `project-drawn` 2, `put-back` 2, `save-settles` 3, `unsaved-list` 3.
- **About the cadence, and left** (they fail at 150 ms and are right to): `project-news`, "A part of the news that takes longer than 10 seconds ..." (counts the checks); `save-settles`, "... made a Viewer ... cannot be read ..." (the waits between readings over 10 checks); `project-members`, "Standard Editor ..." (waits for the network to be idle).
- **Not of the checks:** `two-step-required`, "Dialogs not loaded (D-6)", the cloud image's (`deferred-work.md`).
- **Seen on the way:** in `connection`, "With the network off", a reply to a check already out as the network went took the "Not connected" line away until the next check failed, so the line was told twice. The page had an answer then; the test now goes offline just after the page has heard a check's reply (its `check-answered` event, not the response as the test sees it, which the page may handle later).

At the normal cadence, the source restored and built again: the twelve changed files, 271 passed.

## Walkthrough

Walked on 2026-12-31 by the orchestrator on the built app at 5fb5283, served locally (`serve.mjs`), Chromium driven by scripts step by step with the pages looked at; a separate browser for each person, all through the interface but for role changes and an administrator's sign-out, which went through the API.

| # | Width | What was done | What was seen |
| --- | --- | --- | --- |
| 1 | 1280, two Editors | A wall, a camera, a zone, an obstruction, a survey note, a reader, a cable route, a building added; a wall's height changed; a wall removed; a floor renamed | On the other page without a reload, each within 3.0 s of "Saved" (slowest 2.9 s) |
| 2 | 1280 | Ann types a height, Ben saves another | "Ben Walker changed this while you were working on it. Your input is kept. If you save it, it stays on this page as not saved."; focus and text stay; after Enter "Unsaved 1", "not saved: Ben Walker changed this. ..." with Copy; the store keeps Ben's |
| 3 | 1280 | Ann has an obstruction selected, Ben changes its height | Value shown after 2.4 s, "Last changed by Ben Walker, ‹time›." |
| 4 | 1280 | Ann holds a dragged camera, Ben moves it | Short message with the name; the marker stays under the pointer; let go: listed, with the name |
| 5 | 1280 | Ann types a zone's name, Ben removes the zone | "Ben Walker deleted this while you were working on it. ..."; then listed as deleted, with Copy |
| 6 | 1280 | Ann has an obstruction selected, Ben removes it | The floor's properties with "Obstruction 1 was deleted by Ben Walker." |
| 7 | 1280 | Offline and back | "Not connected. ..." at once; gone at once |
| 8 | 1280 | Made a Viewer, sees a colleague's move, made an Editor again, removed | 2.2 s, 2.6 s, 2.6 s, 2.6 s; "You no longer have access to this project. What you see here is not kept up to date." |
| 9 | 375, touch | A new wall appears; the conflict of row 2; the list | 2.6 s; text fits, nothing wider than the screen |
| 10 | 375 | Signed out by an administrator with a name typed; signed in again | "Your session has ended" after 0.8 s, naming the unsaved edit; saved after signing in, and on the other page |
| 11 | 1280 | Two edits made offline, session ended, another member signs in on that page, the first returns, a colleague changes one of the two, "Put back" | The other member is shown nothing of the first one's; one edit saved; the other stays with its reason, the colleague's value in the store |
| 12 | 1280 | A drawing imported and aligned; moved from the person's own second window | "Undo last alignment" goes; "Last changed by you, in another window, ‹time›." |

No fault found. Not walked by hand: a changed or deleted item of every kind (a wall, an obstruction, a zone, a camera and a drawing were), drawing and aligning while the same item changes, a page hidden, a deactivated account, WebKit, a real phone, a screen reader, Google's map.

Two further measurements by the orchestrator on 2026-12-31, on the built app at 5fb5283 (Chromium, 1280 wide, two people through the interface), after an outside test run by CodeRabbit left both inconclusive for reasons of its own probes. No code change follows from them.

1. E04-REQ-15, 42: 10 walls removed, each after a random wait of up to 3 seconds: each gone on the other page 214 to 2,594 ms after the save's answer.
2. E04-REQ-25: a height half typed (7.1) as a colleague saved 6: the text and the focus stayed and the line named the colleague; typed back to what it was and left, 6 was shown at once, with "Saved", nothing was sent by that page and the store was still at 6. A fixed test has the same: `others-while-editing`, "Given up with nothing edited ...".

## Not verified

WebKit; a phone's size for the new browser test (it sets 1280 wide); a screen reader; a real phone; Google's map; the whole browser suite; self-hosted and Cloudflare runs, so the measured times are of one computer with no network between; duration and hibernation on Cloudflare.
