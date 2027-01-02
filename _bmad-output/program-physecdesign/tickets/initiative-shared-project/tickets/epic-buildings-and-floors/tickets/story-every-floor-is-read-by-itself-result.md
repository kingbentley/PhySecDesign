---
title: "Every floor is read by itself"
ticket: 1
status: done
interactive: false
review: "medium by the builder; a separate bmad-code-review at high depth by a fresh agent, and CodeRabbit; findings fixed"
baseline_revision: "b7bf0b269c28ab06b8adecb361351deda6bb7e75"
---

# Every floor is read by itself: result

Paths are under `site-studio/`. A reading of a project answers the lists of buildings and floors, the items on no floor and the content of one floor. The page reads every floor, one after another, before it opens the workspace, and the queue's look for a lost save reads the floors of the items that are not saved. A floor holds at most 10 MB.

## What is where

- `shared/projects.ts`: the reply has `floors[].devices`, `projectItems` and `floor` (`{ floorId, items }`, or null where the floor asked for is not there) in place of `items`. `shared/routes.ts`: `floor` in the query, and the summaries.
- `server/project-room/projectItems.ts` (`read`), `savedItems.ts` (`read`, `checkSizes`), `ProjectRoom.ts`, `api/handlers.ts`. The refusal `item_floor_full`; `FLOOR_BYTES_MAX` in `shared/projectLimits.ts`.
- `src/projects/projectsClient.js`: `isOfFloor` (what an answer has to hold), `readProject` (10 s to begin, 60 s for the body), `readFloors` (several floors as one reading).
- `src/projects/ProjectPage.jsx` (the opening and its count), `projectChanges.js` (the queue's look), `src/sync/saveQueue.js` (an item of a floor that was not read is not judged; a refusal for size goes again after a deletion on its floor), `unsavedReasons.js` (the line).
- `src/MapCanvas.jsx`: a fault that a full floor brings out, see "Found on the way".
- Tests: `server-tests/project-floor-reading.test.ts` (new), `browser-tests/project-floors.spec.mjs` (new), `tests/project-page-client.test.mjs`; `server-tests/floor-reading-measure.mjs` (new, run by hand). The older helpers read every floor (`read`, `readWhole`), and the made-up readings of the queue's tests say which floors they read.

## Who asks "is it in the project", and what each does now

| Reader of the project's reply | Before | Now |
| --- | --- | --- |
| `ProjectPage.read`, the project not open yet: the first opening, Try again, and a reading after the session dialog when the opening had failed | One reading | `readFloors`: every floor, or nothing. Also when the reading is asked for the role alone (`keepFound`), so that such a reading can never open the workspace with one floor |
| `ProjectPage.read`, the project open (the session dialog's question, after a dialog closed) | One reading, its items not used | One reading, of the first floor; the role and the account are taken, the items are not |
| The queue's look for a lost save (`createItemQueue`, `lookFor`) | The whole project | The floors of every item not saved; an item of another floor is not judged, and `meet` and `takeFound` see only what was read |
| "Put back" (`account/putBack.js`) and the offer of kept edits | Judge by the page's project and `queue.known`, not by a reading | Unchanged: the page has every floor. Loading their floors first is story 2's (E06-REQ-27) |
| The queue's `lookAtClock` | The server's time | Unchanged; the reply carries the first floor |
| The members page (`admin/ProjectMembers.jsx`) | The project's name | Unchanged; the reply carries the first floor |
| A check (`readNews`), `intake.js` | Not a reading | Unchanged |
| Agents | `items` | `items` is gone, so a program written for it fails in reading rather than taking one floor for the project (README) |

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E06-REQ-01 | met | `project-floor-reading.test.ts`: three floors, none and each named, by an Editor, a Viewer and a token |
| E06-REQ-02 | met | the same file: a change between two readings; a change made straight after the store's one step is in no part of the answer |
| E06-REQ-03 | met | the same file: another project's floor, an identifier of nothing, one that is none (`invalid_input`, `floor`) |
| E06-REQ-04 | met | the same file: no member, a deactivated account, a token for another project, `ref` null but for a signed-in Editor, the session's last use unchanged; the tests that go over every route |
| E06-REQ-05 | met | the same file, at exactly 10,000,000 bytes and above it, characters of two bytes, another floor, what stands on no floor; the page's line and when it goes again |
| E06-REQ-06 | met | `tests/project-page-client.test.mjs`: one at a time, counted; `project-floors.spec.mjs`: "2 of 3 floors" |
| E06-REQ-07 | met | `project-page-client.test.mjs` (no answer, signed out, another account, not found, a floor that is gone, an answer of another floor, an item of another floor, the time limits); `project-floor-reading.test.ts` (a colleague's changes while the second floor is read, against the real store; a page and a server of different builds); `project-floors.spec.mjs`, Chromium |
| E06-REQ-08 | met | `project-floor-reading.test.ts`: a wall on the second floor, two open requests on two floors, a second reading that fails, a floor that is not in the project, a reading that does not say it read the floor; the news random runs, each floor a reading of its own, with looks at two floors counted |
| E06-REQ-09 | met | below |
| INV-1 | holds | the workspace opens only with every floor; the queue judges an item only where its floor was read |
| INV-2 | holds | `isOfFloor`; the store reads a floor by its identifier |
| INV-5 | holds | `asTold` covers the reply; the number of devices is what a reader of the project could count already |

Rows of the ticket's Verification beyond these:

- An update while pages are open: met by the reading code of the earlier build, written out in the test, and by this one's against the earlier reply. Neither can use the other's answer, and each takes it as any answer it cannot use. There is no reload on a new release today, and none was added.
- A project of 250 floors opens: about 1 s on the locally run server, through the API. Not opened in a browser.
- Faults put in, each failing at least one test: the floor's items asked for without the floor; the number read in a second call; an item of an unread floor judged; the size counted without the change; the size counted in characters; the size read for every operation; an item of another floor let through; a floor that is gone taken for one with nothing; nothing sent again once room is made; room made by a deletion on any floor; the body's limit not lengthened. The browser tests fail with an opening that reads the first floor alone.

## Measured (E06-REQ-09)

`node server-tests/floor-reading-measure.mjs`, on the built Worker under `workerd`; nothing was run on Cloudflare. A floor of 9,965 items, 9,999,777 bytes: an Editor's reply is 11,321,524 bytes, begun after 301 to 376 ms and whole after 330 to 404 ms; a Viewer's 10,302,646 bytes, 435 to 542 and 450 to 556 ms. A save on that floor took 6 to 22 ms. Rows, a floor of 5,000 devices: a reading 15,011; a save that makes the floor's items longer 5,012; one that makes nothing longer 11.

What it says of 128 MB: the process's peak rose by at most 82 MiB for one reading, and that figure holds the object, the Worker and what was not yet collected. With each heap held to 128 MiB, and once to 32 MiB, every step succeeded (with 8 MiB the process ended, so the setting acted). What one isolate takes was not measured; as every step succeeded with the heaps held, 10 MB stays. Not known: what Cloudflare does with several such readings at once (four rose the process by up to 220 MiB without a heap limit). The table is in `cloudflare-limits.md`.

The two full floors were also opened in Chromium, by a probe that is not kept: the workspace after 4.0 s, answering, with 24,826 shapes on the map.

## Found on the way

The page could not open a floor of many route points: `analysisAreaBounds` of `MapCanvas.jsx` passed every point as an argument of `Math.min`, and with a floor near 10 MB the call ran out of stack, and the page read "The project page could not be loaded". The fault is older than this story, and stood against its purpose, so it is fixed here: the bounds are taken one point at a time. `project-floors.spec.mjs` has a floor of 150,000 points, seen to fail without the fix.

## Rulings (Claude, accepted on the product owner's instruction, 2027-01-01)

- Ruling: the reply's names are `projectItems`, `floor` with `floorId` and `items`, and `devices` on each floor - the old name `items` is used for nothing else, so that no old reader takes a part for the whole - cost if wrong: renaming before any program uses them.
- Ruling: of several readings, the lists, the items on no floor and the number to ask from are the first's, the role and the server's time the last's. A floor added later is not read and comes with the checks, whole; one renamed keeps the first name until the check says the new one - the checks ask from the first number, so everything since is told again and what a later floor holds of it is ignored by its version - cost if wrong: the join, one function.
- Ruling: a floor that the first answer lists and its own answer does not have makes the opening fail ("could not be loaded", Try again); the next try does not list it - a floor is never joined as one with nothing on it - cost if wrong: one press after a rare deletion, which no route makes yet.
- Ruling: the look reads the floor of every item not saved, also of a floor that the store does not have yet, whose answer says so and counts as read - asking is one request, and knowing better than the server is a second rule - cost if wrong: a few readings in a rare case.
- Ruling: the queue takes `look`'s answer as saying nothing of a floor that it does not name in `floors`, and requires the set - the safe answer is the default - cost if wrong: a test's made-up reading has to say which floors it read.
- Ruling: the size is the sum of the stored values of the floor's items, read only where the operation made them longer in all; no counter is kept - a counter is a second record that can differ, and would need filling for stored projects - cost if wrong: about one row read for each item of the floor at a save that makes it longer (5,012 for 5,000 items).
- Ruling: an edit refused for size is sent again after a deletion of any kind on its floor, or when the person changes it, and not when something is made shorter - the page knows no sizes - cost if wrong: the edit stays listed longer than it has to (`accepted-limits.md`, story 2.6 row 11).
- Ruling: 10 seconds to begin and 60 for the body hold for every reading of a project, also the two that want the role or the name - one function, one rule - cost if wrong: such a reading may wait 60 s on a very slow link.
- Ruling: the count shows from the first floor read, and only where a project has more than one - cost if wrong: one line.

## Review

Requested: `medium`. Done by the builder: the two passes inline, as no agent could be started, and the questions of `REVIEW.md`. Fixed from that pass: the fault in `MapCanvas.jsx`. Left as limits: `accepted-limits.md`, story 2.6 rows 11 and 12. For later: `deferred-work.md`, "story 2.6, its first part".

The separate `bmad-code-review` that the ticket asks for was done on 2027-01-01, at high depth, by a fresh agent. Its first question, whether there is any way in which the app takes an item that it was not told of for one that is not there: no way was found. No high or medium finding; two low, both fixed:

- F1: the queue's look went on reading further floors after the queue was closed (the page left, or covered for another account). It now reads no further one.
- F2: the README's table of refusals for programs lacked `item_floor_full`.

CodeRabbit's round on the pull request: nine minor findings, one of them F1 again, all fixed. The other eight: an addition with a lost answer that was made and then deleted (the epic's table of deletion, part 3's Verification); who is told of a deletion (E06-REQ-41); the order of part 2's Verify steps; a port held by another container, and from when the 30 seconds count, in `selfhost-certificates.mjs`; what the memory measurement says (`cloudflare-limits.md` and above); the count of looks at two floors in the random runs; the README's `items` of a reading.

## Tests run

- Type check: no error. Unit tests: 2,482 passed, 8 skipped, none failed (run before the last change of `MapCanvas.jsx`, and again after it).
- Server, `project-* put-back call-retry account-store membership-store`: 40 files, 826 passed. The tests over every route (`route-classes gate-routes gate-input-and-via token-routes signin-declarations two-step-everyone token-gate token-secrets token-operations head-requests two-step-routes account-deactivation project-creation-setting`): 15 files, 331 passed, 6 skipped.
- Browser, Chromium: `project-page project-data shared-project view-only project-walls` 47; `put-back project-changes` 51; `save-settles project-news connection` 48; `conflict others-while-editing project-news-told` 38; `project-news-changes projects` (and `admin-projects`, which the name takes with it) 92; `project-floors` 4; all passed. All but the last ran before the change of `MapCanvas.jsx`, which alters how four numbers are worked out and nothing else. WebKit is not installed here. The other browser files are left to CI.

After the two reviews' fixes: type check, no error; unit tests, 2,482 passed, 8 skipped, none failed. Server: `project-floor-reading` and every file that uses the save queue, 23 files, 564 passed; after the later change of `news-runs.ts`, `project-floor-reading project-news-random project-conflict-random` again, 4 files, 20 passed (a half of the news runs looked at two floors 46 and 55 times; the minimum is 20). The new test of a closed queue fails without the fix. `selfhost-certificates.mjs` needs Docker and was not run: `node --check`, and its two patterns tried on both of Docker's lines. The web server counts the 30 seconds from its own start (`watchAutomatic` in `deploy/selfhost/web/run.mjs`), so the check now takes the time from the container's start to the line's own time stamp. No browser test was run again: of the app, only when the queue's look stops reading has changed.

## Not checked

- Cloudflare; WebKit and a phone's size; a real screen reader (the count is a `status` line, said at each floor).
- The older browser files that do not open a shared project's page, and `every-control.spec.mjs`: no control was added.
