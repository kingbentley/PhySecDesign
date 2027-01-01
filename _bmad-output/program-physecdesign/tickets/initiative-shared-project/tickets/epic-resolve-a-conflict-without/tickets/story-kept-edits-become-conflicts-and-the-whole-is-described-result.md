---
title: "Kept edits become conflicts, and the whole is described"
ticket: 4
status: done
interactive: false
review: "medium"
baseline_revision: "e06b97053b128de6bfe6075d231563a740baeab8"
---

# Kept edits become conflicts, and the whole is described: result

Paths are under `site-studio/` unless said. "Put back" of a kept edit whose item was changed since puts it on the page as a conflict and sends nothing. It is compared and ended as any other. The user manual describes conflicts.

## What is where

- `src/account/putBack.js`: a new outcome, `conflict`, with the version the edit was made on (`asConflict`; the table at its head). `putBackKept` tells the queue before the page shows anything. A new reason of a row that stays, `unfit`.
- `src/sync/saveQueue.js`: `enterConflict`. `held` then has, for each value that the person changed, what its version had, or no such name; every other value is the saved one. `keptOf` keeps what belongs together whole.
- `src/sync/conflict.js`: the second table at the head; `compare` reads a name that `base` lacks as not known.
- `src/sync/unsavedReasons.js`: "not saved: this was changed since your edit."
- `docs/user-manual/` (chapters 6, 7, 9, 10, `COVERAGE.md`, the PDF), `site-studio/README.md`, and the dated sentences in the PRD (FR-42), UX (5.1, 8.5) and architecture (AD-5, AD-6).

## Verification & AC Proof

| ID | Verdict | Evidence |
| --- | --- | --- |
| E05-REQ-36 | met | `tests/put-back.test.mjs` (the table; two edits of one item; gone floor, item, device; news waiting; busy; a browser that gives nothing up); `server-tests/put-back-conflict.test.ts` (a change with and without an answer, an addition of the person's, settings added twice, a deletion, two tabs); `browser-tests/put-back.spec.mjs`, a wall's height and a floor's name at 1280 and 375 |
| E05-REQ-37 | met | `put-back-conflict`: without `base` and with it, and news after "Put back" |
| E05-REQ-38 | met | `put-back-conflict`: a lens, a drawing's rotation and a route's path alone, with nothing and with another part changed since; a switch's ports |
| E05-REQ-39 | met | `put-back-conflict`, "Beside the builds before": an entry with half a value; what this build writes, read by a copy of the check of the build before; a conflict kept again as another account signs in |
| E05-REQ-40 | met | the present tests of a kept edit of a deleted item |
| E05-REQ-41 | met | `browser-tests/conflict.spec.mjs`, two items without a connection, 1280 and 375 |
| E05-REQ-42 | met | `conflict.spec.mjs`, two browsers drag two cameras at once, ten times |
| E05-REQ-43 | met | the two present server tests, and a new one: three items with one stale, in each place |
| E05-REQ-44 | met | the manual, read against the source; the PDF built (79 pages) and pages 47, 51 to 56, 74, 75 and 77 looked at |
| INV-1 to INV-4 | met | `server-tests/put-back-random.test.ts`, below |
| INV-5 | met | the reasons and lines above; the row says "may have been saved" where a sending had no answer |

## Rulings (Claude, accepted on the product owner's instruction, 2027-01-01)

- Ruling: without `base`, every value that the person did not change counts as made from the saved one at "Put back", and not from nothing - a later change of it is then another's and is never offered as the person's - cost if wrong: none known.
- Ruling: a kept edit stays in the offer as "changed since" where there is nothing newer to compare with: news of the item still waits (in use), or the page is not known to have a newer version than the edit's - cost if wrong: one more press.
- Ruling: an addition that is there and was changed is a conflict made on version 1, the one an addition makes; a deletion of an addition that had no answer likewise. Settings and a drawing's place that another added too are made on none - cost if wrong: a deletion of that kind stays in the offer where the item is at version 1 with other values.
- Ruling: of a conflict whose version's values are not known, an entry written again has no sendings, and so no `base`. `why` still says that it may have been saved. Found by a check added to the random runs: else the values saved at the time were written as those of the edit's version, by which an earlier build, and this one, judge what they may send - cost if wrong: a comparison after a second "Put back" has nothing chosen, as before.
- Ruling: a conflict whose item a floor, building or device is gone for stays with "what it belongs to is not in the project.", not with "changed since" - the truer of today's lines.
- Ruling: a kept edit whose values make no item with the saved ones (more PoE ports than copper ports, say) says "not put back: its values do not fit what is saved now.", where it said that it could not be taken out of the browser - cost if wrong: one line.
- Ruling: a row that stayed as the page had another edit of the item, and would now be a conflict, shows its kept reason again; the next press compares it. Two older browser tests that read "changed since" there are changed - cost if wrong: one line.
- Ruling: no picture of the comparison is added to the manual: the scripts that take the pictures do not reach it.

## Tests

- Type check clean. `npm test`: 2284 passed.
- Server: `put-back*`, `project-save-*`, `project-conflict*`, `project-kept-random`, `project-news*`, `project-changes-client`, `project-obstructions`: 573 passed in 26 files. Why: each uses the queue or "Put back".
- Browser, Chromium, the built app: `put-back` with `conflict` (41: 39 passed, 2 new ones failed by a fault in their own helper and pass corrected), `another-account`, `connection`, `kept-offer` (82 passed at a 590 second limit, the last 2 run alone). Why: "Put back", what is kept, and the comparison.
- Older tests changed as the behaviour did: four expectations in `tests/put-back.test.mjs`, one line of `unfit` there; five in `server-tests/put-back.test.ts`; three in `browser-tests/put-back.spec.mjs`.
- Random runs of "Put back": 500 seeds, with comparisons drawn and pressed, also on what was drawn before, and B changing a compared item; also 5000 seeds once. New checks: what an entry says of a version is what the store had at it. Counted: conflicts put back, own values chosen, all shown as saved, let go, added again, deleted by choice, kept after a deletion, presses refused, and a conflict ended of each of the ten kinds.

## Faults put in

Each was seen to fail and taken out. The random runs catch: the edit sent as an ordinary one; no newer version asked for; kept names not marked; `base` rewritten from the page; a deletion conflict taken off the page; waiting news not asked; sendings written without `base`. The random runs do not catch, each with its fixed test in `put-back-conflict.test.ts`: `held` made on the saved version; an unknown value taken as the saved one; groups not kept whole; `compare` guessing; others' values counted as the person's; sendings not listed.

## Review

Inline, by the builder (no agent could be started): a cold pass over the diff of `src/` since e06b970, then the ticket, epic and `REVIEW.md`. No further finding. Before it, the random runs had found the one above on `base`. The separate review by a fresh agent is the orchestrator's.

## Not verified

- WebKit and the phone project: CI runs them.
- A real screen reader.
- The build before and this one side by side in a browser: `keptEdits.js` is not changed on this branch, and its check is copied into a test.
- Entries that earlier builds really wrote, from a browser: written by hand in the tests, in the form of that time.
- In the browser: a put-back deletion, addition or settings conflict; only the server tests have those.
- The manual was not walked through.
