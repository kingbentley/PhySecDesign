---
title: "Kept edits and the change log agree with what the page shows"
ticket: 4
status: built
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

Cost: `cloudflare-limits.md`, "The checks for changes". Five people, expected: 0.15 US dollars a month beyond the plan; two: nothing. The worst case, objects awake all the while, stays at that only while the installation's object is awake less than about 11.3 hours a day; above that, 12.65. By reading the code nothing keeps an object from hibernating between checks. Nothing was run on Cloudflare.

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

## Faults put in

| Fault | Caught by |
| --- | --- |
| `isBehind` not asked | `server-tests/put-back.test.ts`, one's own version not shown yet. **Not by the random runs** |
| `mayArrive` without `isHeld` | the same file, with news waiting |
| The opening kept as when the page knows the project | browser ("older than this edit") |
| The reasons not worked out again | browser |
| An update, a deletion, a drop, a second or replacing writer, the table named elsewhere, a store emptied | the sweep's own cases |

## Walkthrough

To be done by the orchestrator.

## Not verified

WebKit; a phone's size for the new browser test (it sets 1280 wide); a screen reader; a real phone; Google's map; the whole browser suite; self-hosted and Cloudflare runs, so the measured times are of one computer with no network between; duration and hibernation on Cloudflare.
