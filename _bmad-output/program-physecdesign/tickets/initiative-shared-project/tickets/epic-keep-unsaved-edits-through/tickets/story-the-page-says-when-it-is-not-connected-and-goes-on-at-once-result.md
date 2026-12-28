---
title: "The page says when it is not connected, and goes on at once"
ticket: 2
status: built
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "5c0f7801e41f3d26ab3be84c3e53de69eaa03a3f"
---

# The page says when it is not connected, and goes on at once: result

Paths are under `site-studio/`. A shared project's page shows "Not connected. Your entries are kept on this page until you are back online. Keep this page open." while the browser says that the network is gone or a request that it repeats gets no answer. What waits is tried at once when the network is back or the page is shown again. A reading of the session that finds nobody signed in, or set-up owed, reaches the page, and a reading that fails is made again.

## What is where

- `src/sync/connection.js`: `createConnection(window)` holds whether the page is connected. The request layer calls `noteAnswered()`, whoever repeats a request calls `noteNoAnswer()` and registers `watchUnanswered(fn)`; `onBack(run)` is "the network is back or the page is shown again".
- `src/sync/waits.js`: `createWait(later, kind)`, one wait at a time, with `now()`; `waitAfter` (2, 5, 15, then 30 seconds). The queue's tries, the closed forms' readings, the queue's two waits for the session and the page's reading made again use it.
- `saveQueue.js` `tryNow`, `isUnanswered`, `stopAs`; `projectChanges.js` the same for the queue as the page has it and for the saver, and `sendChange`.
- `main.jsx` `sessionLost`: the reading made again, `SESSION_ANOTHER`.
- `noAnswer: true` marks "no answer at all" on `changeOutcome`, `readProject`, `readProjectFor` and `readSession`.

## Verification

`B` is `browser-tests/connection.spec.mjs`, `U` is `server-tests/project-save-connection.test.ts`, `N` is `tests/connection.test.mjs`.

| ID | Test | Result |
| --- | --- | --- |
| E03-REQ-06, offline | B "With the network off" (1280 and 375; axe; shared class; told once) | Pass |
| E03-REQ-06, no answer | B "The browser says it is online and nothing answers"; U "what counts as not connected" | Pass |
| E03-REQ-06, INV-5 | U "a save with no answer; not one answered that the server updates, refused or answered 500" | Pass |
| E03-REQ-06, Viewer | B "A Viewer without a network" | Pass |
| E03-REQ-07 | B "nothing answers"; B "offline and the server answers"; U "connected again"; N | Pass |
| E03-REQ-08 | B "Four tries without an answer" (network back; shown again); U "at once", with the queue's own clock: 2, 5 and 15 seconds after, a reading of the project, the waits for the session, a closed form's look | Pass |
| E03-REQ-09 | U "offline and online ten times", "a try already on its way"; the random runs of story 2.2 again with these events (`project-save-settles`, `project-save-devices`) | Pass |
| E03-REQ-10 | B "A save refused for two-step set-up", "A floor's name refused for two-step set-up", "The network is back while the page waits"; U "the page hears of the session" | Pass |
| E03-REQ-10, INV-5 | B "Another account is signed in, then signs out" | Pass |
| E03-REQ-08, INV-2 | B "Five edits of five kinds" | Pass |

The extra case of the review: B "A reading of the session made again finds another account while an edit is unsaved".

**The map (the ticket's warning).** Under the banner and the testing notice the map is 455 px high at 375 by 812, and 620 px at 1280 by 800. Two-point alignment on a phone needs 360 px (`MapCanvas.jsx`). Judged enough; the test holds it to 360. A banner that comes or goes while an alignment is being made resizes the map without fitting the drawing again. That was not tried.

Runs: type check and build pass; `npm test` passes; the server tests `project-save*` and `project-changes-client` pass. No file of `shared/` or a route changed. Chromium: `connection`, `save-settles`, `save-state`, `unsaved-list`, `project-page`, `leaving`, `two-step-required` and `session-in-place`, 238 pass, on the code before the build review's fixes.

Runs on the code after those fixes (`e30a8a7`): Chromium, the same files with the tests of `project-devices`, `project-drawn` and `view-only` that hold the page's repeats, 246 pass. WebKit, the same files with `signin`: 279 pass, 3 fail, 8 skipped. The three were new tests of `connection.spec.mjs` that filled a floor's name in a panel that a phone keeps out of sight; corrected.

Runs on the final code, after the separate review's fixes: type check and build pass; `npm test` 1,919 pass; `project-save*` and `project-changes-client` 235 pass. `connection`, `session-in-place`, `two-step-required`, `save-settles` and `leaving`: 192 pass in Chromium and 192 in WebKit. The faults of F2, F3, F5 and of the guard of another account were put in the build, and their five browser tests failed.

**Faults put in and taken out again**, each making a test fail: no try at once; the waits not begun again; a request sent anew keeping its old wait; a try under way sent again; an answer not heard; "online" taking the banner away while a request waits; a reading of the session not made again; nobody signed in and set-up owed not told; the line of another account kept; the banner for Editors alone; the page reloading for another account from a reading made again; a reply whose body stalls counted as none.

## Decisions (Claude, on the product owner's instruction)

- A reply that began counts as an answer, also when its body is cut off or does not arrive in time. The server was there.
- A reading of the session that is made again and finds another account leaves a page with unsaved work as it is. The first reading loads the page again, as before; the new tries must not add ways to lose an edit. Until story 5.
- A wait that finds another account, after set-up was owed, changes the line to "another account is signed in". The page is not told.
- The banner is for whoever sees the save status: an Editor, and anyone with an edit unsaved.
- The banner is the shared notice in a polite live region with no role, so that no other status becomes one of two. With a window open the page behind it is silent, and the banner is not announced there.
- Only a reading that the page makes by itself joins one under way. A reading that answers an event of the session (a message, a sign-in) is its own, as one begun earlier may say nothing of it.
- Shown again, the page's waiting reading of the session begins its wait again, as the visibility check reads the session at once. It also waits while such a check is under way.
- A reading of a closed form's change or of the project that got no answer counts for the banner; one that the page does not make again does not.

## For the next stories

- Story 4: `tryNow` and `onBack` are where the reading for marked edits belongs (E03-REQ-39). A reading of the project for a person who may no longer edit is not made again.
- Story 5: remove `SESSION_ANOTHER`; the queue's and the saver's lines for another account then become a reload.
- Browser tests know a repeat's timer by `run.waitFor === "repeat"`, a wait for the session by `"session"`.
- A new request that the project's page makes should call `noteAnswered()` when its reply begins; `postJson`, `readProject`, `readProjects` and `readSession` do already.

## Review

Build review at medium depth, one reviewer on Opus 5.6 (`claude-opus-5-6`), started with effort high (the reviewer cannot see its effort): no high finding; 1 medium, 5 low and two nits. All were taken up.

1. Medium, the guard against losing edits and the page's "at once" had no test: two browser tests, and a unit test for a request sent anew.
2. A stalled body counted as no answer for a save and a session read: now an answer.
3. "Set up two-step verification first" stayed after another account signed in: changed, with a test.
4. The guard's `null` reached callers that read it as "the dialog is open": `SESSION_ANOTHER`.
5. Shown again and then online started a second reading: it waits while one is under way.
6. The alignment warning had no answer: above.
- Nits: a comment of `setupState.js`; the Viewer test now waits for the page to have heard "offline".

No second reviewer checked the fixes; the separate review follows.

## Separate review

Of `503dcc5..e30a8a7`, by a fresh agent on Opus 5.6 with two review subagents, started by the agent that runs the story: no way to lose, double or misplace an edit; 3 medium, 7 low. All fixed in one commit, each new test seen to fail with its fault put in.

- F1, medium: the banner stayed after a request that nobody repeats. `onNoAnswer` is called only for a queue that is open, of a person who may edit, and for a closed form's look only while the saver is live.
- F2, medium: a project just delivered by the server showed the banner where the browser says it is offline. `connection.js` remembers an answer since the page's load or the last `offline` event.
- F3, medium: two reads of the session at once. `joinSessionRead` (`setupState.js`): the queue's wait and the page's reading made again join one under way; `forgetSessionRead` as the session changes; the workspace's "at once" runs a task after the page's own.
- F4: a try made at once starts the renewed wait's count again, and going on at once stays once.
- F5: with the set-up dialog open and the session then ended, the failed reading is made again.
- F6: a new wait for the session forgets that the last reading got no answer.
- F7, F8: the unit test of the waits expects them exactly; tests for the saver's waits, the role guard, a stopped queue and the two places that forget an open request's "no answer".
- F9: the browser test of another account signs it in before the refusal is given, and waits for the refusal and the reading.
- F10: the comment of `readJson`.

The check of these fixes is started by the agent that runs the story.

## Review of those fixes

Of `fa9cf35`, by a fresh agent on Opus 5.6 at low depth, started by the agent that runs the story: 3 low. All fixed in one commit, with story 3.

- The confirming read after a `session-changed` message could join a read sent before it, and open the session-ended dialog over a live session. Only the first read may join now; every later one, and one made again after it was retired, is a read of its own. The loop is `confirmedRead` in `src/sessionRead.js`, moved from `main.jsx` so that it can be tested (`tests/session-read.test.mjs`, seen to fail with the fault in). The read made again after a retired one (`readAfterRefusal`) has no test of its own. Nor has the `forgetSessionRead()` that story 3's review added to the handler of a `session-changed` message (`main.jsx`), by which the page's reading made again joins none sent before the message: a test would have to hold a visibility read, post the message and wait out the two seconds.
- Three guards had no unit test: `forgetSessionRead`, the end of an older read leaving the newer joinable (`tests/connection.test.mjs`), and `!queue.isStopped('access')` in `repeats` (`project-save-connection.test.ts`). Each new test seen to fail with its guard out.
- The browser test "Shown again while a wait for the session" depended on the machine's speed: the waits for the session are held until the page is shown.

## Not verified

- A real iPhone or iPad, a real network that drops, and a computer that wakes from sleep.
- Two-point alignment while the banner comes or goes.
- The whole browser and server suites (CI).
- Point 5 of the build review is tested through F3's two tests; that a wait is put off while a visibility check is under way has none of its own.
