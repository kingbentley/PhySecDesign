---
title: "A colleague's changes appear and never replace an edit"
ticket: 2
status: done
interactive: false
review: "medium"
baseline_revision: "ba3a1d3"
---

# A colleague's changes appear and never replace an edit: result

Paths are under `site-studio/`. What a colleague or an agent saves is on an open page at its next check, about 3 seconds, without a reload. What the person has not saved, or has begun, is neither replaced nor sent over the colleague's change. The separate review was made in two halves after the build; what it found and what became of it is under "The separate reviews". The second review of those fixes (2026-12-30) is under "Third round": the mechanism it found failing again was simplified, not patched. A third review read that simplification ("Fourth round"). Sections before "Third round" say what was so then, corrected where it no longer holds.

## What is where

- `src/sync/intake.js`: what becomes of another's change, without React or the queue, with the table of its states at its head; and the last news of each item in an answer (`latestOf`).
- `src/sync/saveQueue.js`: one way in, `takeNews`, a whole answer in one step. It does what the table says (`takeOne`), keeps news that has to wait, and judges it again, in a microtask, at each turn, each edit and `judgeNews`. What it takes in the page draws at once (third round). `theirs(item)` answers the news kept beside an edit; `known` answers what was taken in or is kept.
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
8. ~~A drag on the map needed nothing.~~ Wrong (finding B2): see ruling 11.

## Tests run at the build (Chromium; type check clean)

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

## The separate reviews (2026-12-30)

Two reports on head `5dbf36c`: the queue and the store (F1 to F8), and the page and its tests (B1 to B6). All are fixed.

| Finding | What became of it | A test that fails without it |
| --- | --- | --- |
| F1, B1: first settings begun before a colleague's came were sent over them | "In use" is asked before "not known", also of an item the page has nothing of (ruling 9) | `project-save-news`, "wait while in use"; `intake`; browser, "An analysis area being drawn" |
| F2: a colleague's change of a new building's floor listed as the person's, and their wall deleted | What another's addition makes is no addition and no edit of the person's while the store is not known to hold it; a check's partial items take no floor away; nothing that may be in the store is deleted because its floor left the page (ruling 10) | `project-save-news`, "what goes from the page without the person" (3) |
| F3: a change of one's own new device was not shown, and listed | What is taken in replaces the page's item by identifier and values; a label is no value | `project-save-news`, "shown after the reply" (2) |
| F4: an edit neither sent nor listed | An item with something yet to be drawn is not "as it was opened" | "set in the moment between the news and its drawing" |
| F5: `theirs` without who and when, the wrong version, or older than a reading | `over` is one object of what was held and what was said; a reading that finds a later version takes the place of `theirs` | "two answers before one drawing"; "a later reading of the project" |
| F6: listed though the page is as the store has it | Set to `theirs`, or news as an unanswered save has it: saved | "listed only while the store differs" (2); "an addition without an answer" |
| F7: `mayHold` | It has `theirs` and the news that waits | "mayHold has the values kept beside the edit" |
| F8: tests of `known` and of older news | Added | "known answers the news" |
| B2: a press held still was no use of the item | The map says the press itself, to its end (ruling 11) | browser: held still by mouse and by finger; the release by the browser's menu and by lost focus; a drawing aligned |
| B3: a key lost in a note's measurement | A measurement keeps the row in its place | browser, "A key typed in a note's measurement" |
| B4: a colleague's change took the focus off the map | The marker that had it has it again, and the map does not move; not on Google's map (accepted limits, row 6) | browser, "A camera's marker with the keyboard's focus" |
| B5: a new floor not opened | What is taken in goes into what was shown at Add too | browser, "A new floor is opened once saved" |
| B6: two saves wrote a list as last drawn | They write the list as it is by then | browser, "in the moment before the page has drawn" (the wall; the note's save was read only) |
| Missing tests | A dialog that opens while the session cannot be read; E04-REQ-20 and 22 in the browser; the page's own "in use" for a drag, a drawing and an alignment | each seen to fail with its fault put in |

**F3 to F5, the cause.** All three are the time between telling the page and its drawing. They were first covered in the queue (`coming`, `before`, `over`, `passed`); the third round took the time out instead.

**Found beside the findings, and fixed:**

- Two answers before one drawing, the first drawn alone, listed an untouched item as changed (CodeRabbit). It did happen. `over.passed` keeps what was told before; three tests.
- An item that a refusal found deleted was still answered by `known` with its old values (random runs).
- A colleague's change was not shown after a deletion had been taken back, its line had gone and its sending was still listed (random runs).
- News older than news that still waits took its place. Real checks cannot do that, as they come one at a time (random runs).
- An addition without an answer, set since to what a colleague made of it, was listed as changed (random runs).
- What was taken in was looked for by the identifier passed with it; it is now the identifier of the object it replaces. `tests/take-in.test.mjs` takes in a change and a deletion of every kind through the queue.

**CodeRabbit's review of `bd93c17`:** rows shown before names are looked for at 375 wide; the random runs' set-up checked by identifier; the cell "no answer: deleted" was met less because of F6 and both cells are now counted; a line in `App.jsx` on why a return looks for held edits only by way of a check; the count of open rows in `accepted-limits.md`. Not taken (the coordinator's answer): a deferred entry for the 5 seconds and the cost, which are story 4's E04-REQ-42.

## Rulings of the reviews (Claude, accepted on the product owner's instruction, 2026-12-30)

9. News of an item the page has nothing of waits while that item is in use.
10. A deletion is sent only for what the person deleted. An item that may be in the store and left the page with its floor is kept by the queue and not deleted. What the person had not yet sent on a floor that another deletes is for story 2.6 (`deferred-work.md`).
11. A press on anything that can be dragged on the map is a use of its item from the press until the press ends, however it ends; the map tells it.
12. News that makes an item as the person's unsaved edit has it saves it, also where a save of it is without an answer.
13. A measurement's row is kept by its label, value and unit, and by its place for the rest (third round; by place alone before).

## The random runs of the first fixes

2,400 runs, about 260 s, replaced in the third round; the faults that they were shown to catch are listed again there for the present runs.

## Tests run after the reviews' fixes (Chromium; type check clean)

- Unit: `npm test`, 2,215 passed.
- Server: `project-save-*`, `project-kept-random`, `put-back*`, `project-changes*`, `project-news*`, 400 passed in 18 files. No route and nothing in `shared/` changed.
- Browser, on the built Worker of these fixes, 312 passed: `project-news-changes` (22; 11 new) and `access-lost` (39; 1 added back) for what changed and what a deactivation shows; the files that press or drag on the map or that the queue's and the page's changes reach: `project-news.spec` (17), `project-walls` and `project-drawn` (15), `project-devices` and `project-drawing` (32), `every-control` (1), `view-only` and `save-settles` (23), `shared-project` and `project-data` (19), `save-state` and `unsaved-list` (39), `leaving`, `kept-offer`, `put-back` and `project-capacity` (105).

## Third round: the second review's findings (2026-12-30)

Two reports on head `c18b037`: the queue (M1, M2, L1 to L5) and the page (C1 to C7). C1 was B2's fault again and M1 a second one in F5's mechanism, so by `AGENTS.md` the mechanism was simplified.

**What it is for** (Claude, accepted on the product owner's instruction). A colleague's change was taken in at one moment and drawn later; `coming`, `before`, `over`, `passed` and B6's forms covered what a person does in between, and F3, F4, F5, C1, B6, L1, L3 and L4 all came from that time. So the time goes: what is taken in is on the page and on the map in the same step, before any press or key can come.

**How.** The queue calls `drawNow` before it decides on news or a reading; `App.jsx` renders what is set and not drawn (`flushSync`), so that an edit made just now is the queue's. It then decides, and `onTakeIn` is rendered at once (`flushSync`). `MapCanvas` draws in a layout effect. None of this works inside React's work, so news is judged in a microtask; readings and replies are after an await already. The test page records a call to draw made while it is inside a call of the queue (`brokenRule` in `save-queue-helpers.ts`), and the random runs do the same.

**Taken out:** `coming`, `over`, `passed`, `LEAVING`, `takeKept`, the line that rewrote `theirs` after a reading, and the two functional forms of saving a wall and a note (B6). `before` is now only the object that `withTakenIn` replaces, not state of the queue.

**Kept:** `isWhole` of `bring` and `decide`. The review found no test that noticed it gone. One does now: news of a new building that waits and is replaced by news naming the building alone would take its floor, and the person's wall on it, off the page. `withTakenIn`'s comparison of values is kept, but it is no second guard for INV-2: it keeps the person's value on the page while the queue has moved to the store's version, so that value would be sent over it. `drawNow` is the only guard.

**Size of `saveQueue.js`:** 1,240 lines before, 1,225 after (without comments and empty lines 767 and 753; 77,334 and 75,376 bytes).

| Finding | What became of it | A test that fails without it |
| --- | --- | --- |
| C1: an item pressed before the map had the news wrote over it | Gone with the time between | browser, "A wall's corner dragged at once" (seen to fail on the old build: "Saved", the colleague's corner gone) |
| M1: a reading older than a check took a listed edit for saved | A reading passes over an item that has `theirs` | `project-save-news`, "a reading older than what a check said", "a reading newer" |
| M2: nothing tested an edit not yet drawn as news comes | Tested for the queue and for `withTakenIn` | `project-save-news`, "set and not drawn"; `take-in`, "changed or removed since" |
| L1: F5 and F6 after an unanswered addition found changed | Gone: the change is shown and the next edit made on it | `project-save-news`, "without an answer, found changed" |
| L2: an addition sent for a deleted wall | Listed as "saved, and deleted since"; nothing sent | `project-save-news`, "the old deletion arrives" |
| L3: a new floor's name replaced by the older one | Gone | `project-save-news`, "a new floor is renamed" (the moment it came from cannot be set up any more) |
| L4: a value told and not drawn taken for a drawing | Gone with `passed` | `project-save-news`, "two answers, then the value of the first" (the same) |
| L5: a seed did not repeat | Identifiers from the seed; two runs gave identical counts | by hand |
| C2: two browser tests would fail at a phone's size | 1280 wide in both | the phone-size run below |
| C3: a drawing chosen replaced a colleague's first placement | The floor's placement is in use while the Import or PDF window is open and while a file is read | browser, "while the person is choosing a PDF page" and "an image" |
| C4: a second finger ended the first one's use | What is pressed is a set, cleared when the last pointer is let go | browser, "Two fingers on two cameras" |
| C5: the next key in another measurement | Rows matched by content, by place for the rest | browser, "deletes the measurement above it" |
| C6: the middle button was no press | Buttons 0 and 1; comment corrected | browser, "the mouse's middle button" |
| C7: the note not saved in its test; a fixed wait | The note is saved too; no fixed wait | browser, "saved just after" |

The tests of C3 to C6 were run with the old behaviour put back and failed.

### Rulings of this round (Claude, accepted on the product owner's instruction, 2026-12-30)

14. News is judged in a microtask, never in the caller's stack. Cost if wrong: a colleague's change is a microtask later.
15. `drawNow` is not called before a reply: a reply takes in only a new building's floor, which the page cannot have renamed before that step. No test could be made to fail for it.
16. C4 by a set of what is pressed, not an item for each pointer: smaller, and the same for the person. Leaflet starts no drag while another is held, so a marker that is not pressed, drawn late because of a press, cannot be dragged meanwhile. Google's map was not tried.
17. C3 covers the page's own Import window too. The computer's file window opened by "Replace drawing" or "Import drawing" is not known to the page: accepted limits, row 8, for the product owner to choose. (Not accepted, and closed in the fourth round.)
18. News of a deletion that is judged as a reading does, of an item that the page still shows, lists it as "saved, and deleted since" and nothing more of it is sent, no addition of its identifier either.

One record for each item in place of `held`, `theirs`, `madeOn` and the waiting news is in `deferred-work.md` (story 2.5).

### The random runs now

1,000 runs of 130 steps in two files (`news-runs.ts`), about 60 s beside each other (the 2,400 before took about 260 s). The page takes in news at once, as `App.jsx` does; an edit, a number and a put-back may wait for the next drawing. Added: requests refused as expired; readings that hold what the store had when asked for; an item neither listed nor at work is as last told; `known` is not older than that; what a check said stands beside a listed item alone; no identifier known to be deleted is added again. Only a page that something happened to is checked. The rarest cells have a minimum of 1 in each half ("own addition: restore, used, forget", "edited: deleted -> wait", a deleted addition back); each has a fixed test, and the seeds repeat, so a count does not move until the code does.

| Fault put in | Random runs | Fixed tests |
| --- | --- | --- |
| no `drawNow` before news | caught | caught |
| no `drawNow` before a reading | **not caught** | `project-save-settles`, "an addition found changed, and the wall edited as the reading comes" |
| news judged in the caller's stack | caught | caught |
| M1 | caught | caught |
| L2 | **not caught** | `project-save-news`, "a deletion taken back, its line gone" |
| `isWhole` gone | **not caught** | `project-save-news`, "news of a new building that waits" |
| `withTakenIn` by identifier alone | **not caught** (`drawNow` comes first) | `take-in`, "what the page has changed or removed since" |
| `stuck` not asked before sending | **not caught** | `project-save-news`, "news while the request is still being made" |
| `theirs` not kept at a conflict | caught | caught |
| a request out not waited for | caught | caught |

### Tests of this round (Chromium; type check clean)

- Unit: `npm test`, 2,216 passed.
- Server: `project-save-*`, `project-kept-random`, `put-back*`, `project-changes*`, `project-news*`, 403 passed in 19 files, 78 s. No route and nothing in `shared/` changed.
- Browser, on the built Worker of this round, 455 passed: `project-news-changes` (28; 6 new tests), `project-news.spec` and `access-lost`; `project-walls`, `project-drawn`, `project-devices`, `project-drawing` and `device-labels` (50; zones, routes, coverage, drawings and the Google map's stand-in); `every-control`, `view-only`, `save-settles` (24); `shared-project`, `project-data`, `save-state`, `unsaved-list` (58); `leaving`, `kept-offer`, `put-back`, `project-capacity` (105); `project-changes` (25), `may-have-been-saved`, `pending-input`, `another-account`, `connection`, `window-messages`. All draw the workspace or take in news.
- At a phone's size with touch in Chromium: `project-news-changes` (28) and the two older tests changed below, passed.

Two older tests failed, each because a check can tell the page first what the test says it has not heard. Both now hold the checks off, as `TESTING.md` says:

- `project-changes`, "a name that a colleague's floor has taken": failed the same way on the source of `c18b037`; it was not in the earlier rounds' last list. The page shows the colleague's floors once a check comes, and the form then refuses the name. Checks answer "no news".
- `access-lost`, "The role given back": failed once in this run and passed alone; a check can tell the page its role before "shown again". Checks are held off from the role being given back to the page being shown.

### Not verified

- The separate review of this round.
- The 5 seconds and the cost of a check (story 4). A check's answer with news now draws twice at most in one task; the time of that was not measured.
- WebKit (the finger's tests are Chromium's alone); the whole browser suite; Google's map, its drawing in the layout effect and its presses included; a real phone; a screen reader; a walk by hand.

## Fourth round: the third review's findings and CodeRabbit's on `e5e1f02` (2026-12-30)

The third review found no high, two medium and two low faults. L2 (the person's name after a reading) and the report's three items for part 3 stay with SCRUM-443.

| Finding | What became of it | A test that fails without it |
| --- | --- | --- |
| M1: no test noticed the page's own `drawNow` gone | Test added; the two sentences that called `withTakenIn`'s comparison a second guard corrected | browser, "A typed height committed by its timer" (with `drawNow` emptied in `App.jsx`: "Saved") |
| M2: a colleague's placement replaced from the computer's file window (accepted limit 8, not accepted) | The floor is in use from the file input's `click` until the import is done or `cancel` comes; a native `cancel` listener, as React calls `onCancel` on no input. Nothing the person sees changes. Row 8 now holds what remains: a browser without `cancel` | browser, "file window is open", chosen and dismissed (without the listener the second fails; without the `click` both) |
| L1: a wall put back was dropped by saving a new one at once | In a shared project the new wall alone is added to the list as it is by then | browser, "A wall put back by a refused removal" |
| A new building's floor not brought by a check was caught by the random runs alone | Fixed test | `project-save-news`, "a new building's floor renamed since" |
| CodeRabbit: an addition refused as full was not sent again when a colleague's deletion made room | A deletion that a check tells of, or that a refused change finds (`item_not_found`), makes room as the page's own does. The store counts as the page takes it to: by kind and floor, at an addition. Buildings and floors are deleted by no request, so a full project gets no room this way. Three rare cases are in `deferred-work.md` | `project-save-news`, "shown, or of an item with an edit" (the refused change's part fails alone too) |
| CodeRabbit: the random runs did not check both pages' noted failures at every step | `news-runs.ts` does | none; the check is cheap and only says which step |
| CodeRabbit: the fault table named no fixed test for the misses | Named, each seen to fail with its fault in | |
| CodeRabbit: accepted limits, story 2.4 | Rows 4 to 8 give the full path; rows 5 and 7 have entries in `deferred-work.md`, row 4 points at the one that exists; the legend's path of DW corrected | |

Tests (Chromium; type check clean): `npm test`, 2,216 passed; server `project-save-*`, `project-kept-random`, `put-back*`, `project-news*`, 362 passed in 17 files (no route and nothing in `shared/` changed); browser, on the built Worker of these fixes, `project-news-changes` (32; 4 new), `project-walls` and `project-drawn` (15) in one run, which a time limit of this session's then stopped, and `view-only`, `project-drawing`, `save-state`, `unsaved-list`, `project-capacity`, `put-back` and `every-control`, 82 passed, in another.

Not verified: a real file window (the tests fire `cancel` themselves; the review saw Chromium's own reach the listener), WebKit, a phone's size for the four new browser tests (they set 1280 wide), the whole browser suite, a separate review of this round.

## The ticket's extra check: ten minutes with two people (2026-12-31)

Made by the orchestrator on the built app at d5238dc (application code as at cb01504), served locally: two Editors at one floor through the interface, driven by a script with random choices, Chromium, one at 1280 wide and one at 375 with touch. For ten minutes each added (the wide page only), renamed, removed and changed the height of walls, some half typed for up to 4 seconds, and dragged cameras (the wide page only), with 1 to 5 seconds between; the network of the page at 375 was cut 13 times for 4 to 18 seconds. A page with four edits unsaved was reloaded, which happened once on each.

| Compared at the end | Result |
| --- | --- |
| The change log, read from 0 and put together, with the store | Equal in every item, version and value; 295 operations, numbers always rising |
| Each page with a new opening at the same width (names and heights of the walls, places of the cameras) | Equal but for the edits that the page's own list names as not saved: 1 on the wide page, 3 on the other, each "‹name› deleted this" or "‹name› changed this" |
| The two new openings with each other | Equal |
| Saves | 273 sent, 12 refused; no error raised in either page |

No fault found. Nine of 25 tries to drag a camera did nothing, as the legend or its card lay over the camera at that moment. Not covered: the other kinds of items, WebKit, a real phone, a real network.
