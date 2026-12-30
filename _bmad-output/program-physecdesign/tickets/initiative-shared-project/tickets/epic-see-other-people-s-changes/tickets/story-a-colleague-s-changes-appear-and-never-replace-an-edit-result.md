---
title: "A colleague's changes appear and never replace an edit"
ticket: 2
status: built
interactive: false
review: "medium"
baseline_revision: "ba3a1d3"
---

# A colleague's changes appear and never replace an edit: result

Paths are under `site-studio/`. What a colleague or an agent saves is on an open page at its next check, about 3 seconds, without a reload. What the person has not saved, or has begun, is neither replaced nor sent over the colleague's change. **The separate review that `AGENTS.md` asks for has not been made:** the building agent had no tool to start one.

## What is where

- `src/sync/intake.js`: what becomes of another's change, without React or the queue, with the table of its states at its head; and the last news of each item in an answer (`latestOf`).
- `src/sync/saveQueue.js`: one way in, `takeNews`, a whole answer in one step. It does what the table says (`takeOne`), keeps news that has to wait, and judges it again at each turn, each edit and `judgeNews`. `theirs(item)` answers the news kept beside an edit; `known` answers what was taken in or is kept.
- `src/sync/itemKinds.js`: `withTakenIn` also adds and takes away.
- `src/projects/newsChecks.js`: the number moves only once `take` has taken the answer in.
- `src/projects/ProjectPage.jsx`, `src/App.jsx`: the checks hand their operations to the workspace's queue; the queue is told when something begun may have ended.

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E04-REQ-15 | met, the 5 seconds not measured | browser: every kind, on an Editor's page at 1280 and a Viewer's at 375, equal to a new opening; two browsers. The measure is story 4's |
| E04-REQ-16 | met | `project-save-news.test.ts`, "what is not edited is shown"; browser |
| E04-REQ-17 | met | browser: offline while 107 operations are saved; random runs with answers in parts |
| E04-REQ-18 | met | unit: twice, older, own save before and after its reply, from before the page's deletion |
| E04-REQ-19 | met | unit: saved, refused as changed, refused for its value, lost, during a look that fails |
| E04-REQ-20 | met | unit: made, not made and changed, made and changed since, a deletion both ways |
| E04-REQ-21 | met | unit: waiting, refused, held for the role, a deletion, another value, later news; browser |
| E04-REQ-22 | met | unit and random runs; ruling 2 |
| E04-REQ-23 | met, narrowed: see ruling 1 | unit: after no answer, after a refusal as full, deleted on the page since with nothing left to send, already deleted by another |
| E04-REQ-24, 25 | met | unit; browser: a half-typed height and a note's form, 1280 and 375 |
| E04-REQ-26 | met | unit; browser |
| E04-REQ-27 | met | browser, 1280 and 375 |
| E04-REQ-28 | met | browser, 1280 and 375: selection, focus, typed text, map place, an open window |

"Must not change": the queue's requests, state lists and items taken in were traced over every seed of the queue's random runs (`project-save-names-random`, `project-kept-random`, `put-back-random`) and of `project-save-queue`, `-devices`, `-drawn`, `-settles` and `-access`, on the queue before and after its change: the same, line for line. None of them takes news in.

## The table, questioned before it was built

The ticket has no table of states, only cases. The one built is at the head of `intake.js`. What it adds to or corrects in the cases:

- "Deleted it since" (E04-REQ-23, and case E04-REQ-23 of the ticket) cannot mean every deletion: one that waits behind the unanswered addition is listed and is sent (E01-REQ-65). Dropping it where a check came before the next repeat would have decided by a race of 2 and 3 seconds, and would have changed what is sent with nobody else at work (ruling 1).
- "Just as the person's unsaved edit has it" (E04-REQ-22) is not so of a deletion that was taken back, whatever the values (ruling 2).
- A deletion can take an item in use off the page though it is edited (ruling 3).
- News that comes late or twice is not newer and changes nothing. News that never comes is asked for again, as the number has not moved.
- "Shown a moment after it is dropped" holds for a shape, a typed value and a changed note. A handle let go without a move, and a form closed with nothing changed, are judged at the next check.
- What may have been saved ("changed since") is not turned into "not saved" by later news (ruling 4).

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-30)

1. An own addition that a check shows is put back where the person deleted it and nothing of that deletion was kept to be sent (after a refusal as full, say, or a reading that had not found the addition; row 12 of story 2.3's accepted limits). A deletion that still waits behind its addition goes on the version the addition made. This narrows E04-REQ-23 and the epic's ruling on it; the product owner is to be told. Cost if wrong: an item that was deleted stays deleted where the epic would have it back.
2. A deletion that was taken back is made only by another's deletion. Before this the values alone decided, and the person's deletion was dropped without a word (found by the random runs).
3. Where another's deletion would make a taken-back deletion, and the item is in use, the news waits (found by the random runs).
4. News of an item listed as "changed since" or "deleted since" keeps that line.
5. An own addition that news shows deleted is listed as "saved, and has been deleted since".
6. An answer that the workspace throws on counts as one that the page cannot use: the same waits, and the line after four.
7. A typed text kept since the role was lost counts as in use (`accepted-limits.md`).
8. A drag on the map needed nothing: `MapCanvas.jsx` already draws nothing while a pointer is down.

## Tests run (Chromium; type check clean)

- Unit: `npm test`, 2,202 passed, with `intake.test.mjs` (18) and the two new tests of `news-checks.test.mjs`.
- Server: the `project-save-*`, `project-kept-random`, `put-back*`, `project-changes*` and `project-news*` files, 381 passed. New: `project-save-news` (27) and `project-news-random` (1). No route and nothing in `shared/` changed, so no route sweep.
- Random runs: 1,200 runs of 130 steps, two people and an agent on the project's room, about 90 s. At least: a change shown 10,000; added 7,500; not newer 11,000; an edit kept and listed 7,400; waiting for a request 5,800; in use 1,500; each kind saved 600; 100 or more of every other cell but seven rarer ones, each met. Every count is asserted.
- Browser, new: `project-news-changes` (11), passed.
- Browser, older files that open a shared project: see "Older browser tests".

## Faults put in

| Fault | Caught by |
| --- | --- |
| An edit replaced by the news | random runs |
| Shown while in use (table) | random runs |
| Shown while in use (`App.jsx`) | browser, "A half-typed height" |
| Judged while its request is out | random runs |
| Older news taken | the runs' counts |
| An edit made before the news was drawn sent on it | random runs |
| A deleted addition not restored | the runs' counts |
| A save without an answer not read | the runs' counts; `project-save-news` |
| A taken-back deletion counted as made by equal values | random runs |
| A deleted item's later news judged | the runs' counts |
| Sent though stopped while its request was being made | **not by the random runs**; `project-save-news` |
| Kept news not judged after the reply | **not by the random runs**; `project-save-news` |
| Converted and taken item by item | `project-save-news`, "cannot be read" |
| The number moved before the answer was taken | `news-checks.test.mjs` |

## Size of the change to `saveQueue.js`

About 170 lines. The decision is in `intake.js`; what is left in the queue needs its own lists: the sendings, what is waiting, the deletions and the page's updates. No existing path was restructured.

## Older browser tests

The 30 files of `browser-tests/` that open a shared project and whose tests the intake could break were run, a few at a time. Nine tests failed, each because a check now tells the page first what the test expects a save, a repeat or a reading to tell it. Each was read before it was changed; all pass.

| Tests | What a check now does first | Change |
| --- | --- | --- |
| `save-settles`: "The reply to a save is lost", "A new wall removed while its addition is without an answer" | shows that the change was made (E04-REQ-20), before it is sent again | checks held off (`withoutChecks`) |
| `save-settles`, "The person is made a Viewer / removed" (4) | the same, before the reading | held off; then answered with no news |
| `save-state`, "made it, and the reply is lost" | the same | held off |
| `access-lost`, "Save again with a deletion" | says of a wall held for the role that it was changed (E04-REQ-21), so "Save again" does not send it | answered with no news (`withoutNews`) |
| `view-only`, "Lost reply, then a Viewer" | shows that the name was saved | answered with no news |

A person therefore sees, earlier than before: a save without an answer shown as saved within seconds, and an edit whose item a colleague changed marked before anything is pressed.

## Not verified

- The separate review of this story, and a second one of story 1's last fixes.
- The 5 seconds and the cost of a check (story 4).
- WebKit; the whole browser suite; self-hosted and Cloudflare runs; a walk by hand; a screen reader; Google's map.
