---
title: "I choose what to keep, and nothing is written over unseen"
ticket: 3
status: done
interactive: false
review: "medium"
baseline_revision: "41e1f9645806492e26a51f205de2c9e7ef28f09d"
---

# I choose what to keep, and nothing is written over unseen: result

Paths are under `site-studio/`. In the comparison a person now chooses, for each value that they changed, the saved one or their own, and applies the choices. The chosen own values alone are sent, on the version that was shown. A deleted item is let go or added again; a deletion of the person's is made on the version shown, or taken back.

## What is where

- `src/sync/saveQueue.js`: `choose(item, shown, use)`, the one way a press acts. It draws what waits, refuses (`over`, `viewer`, `inUse`, `changed`) and changes nothing, or takes the item as saved at the version shown, shows the saved values with the chosen own ones over them, and leaves the rest to the way of every other edit. `comparing` is the same reading as before. `unshow` and `hand` keep a chosen item listed when the page fails.
- `src/sync/conflict.js`: the table of states and events at the head; `isAsShown`, what "only what was seen" compares; `heldChoices`, what is chosen beforehand and what a change takes back; the units of the values.
- `src/sync/ComparePanel.jsx`, `compare.css`: the radios, the buttons, the refusal line. `App.jsx`: `pressCompare`, the line of a kept text, the toasts, the focus, the new item selected.
- `src/sync/itemKinds.js`: `isDeletable`; names of buildings and floors in `objectOf`; copper and PoE ports as one value.

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E05-REQ-21, 22 | met | `server-tests/project-conflict.test.ts`; `tests/conflict.test.mjs` (the epic's table); `browser-tests/conflict.spec.mjs`, 1280 and 375 by keyboard |
| E05-REQ-23, 24 | met | one test for each kind, twelve of them, with a position, a lens, a path and a drawing's place of which the other changed a part; every pair of rows of every kind mixed (`tests/conflict.test.mjs`); browser: camera, wall, note, drawing, name |
| E05-REQ-25 | met | the unit tests: all saved, set back, settings that two people add; browser: "Show what is saved" |
| E05-REQ-26 | met | each case of the ticket's row, and news waiting |
| E05-REQ-27 | met | `heldChoices`, also for a row that left and came back; browser, announced once |
| E05-REQ-28 | met | refused, heard of first, reply lost, three times in a row, deleted; browser |
| E05-REQ-29 | met | unit tests; browser: a name taken by then |
| E05-REQ-30 | met | a wall, a route and a zone: let go, added again, full floor, offline, twice; browser for a wall. The identifier is the caller's new one, in the unit tests and the browser; no test of the server's own was added, as the route refuses a used identifier already |
| E05-REQ-31 | met | keep, delete, delete while it changes once more, with and without an own edit; browser |
| E05-REQ-32 | met | the unit tests through `isInUse`; browser: a note's form. The number field, the outline and the alignment are the same `isInUse`, by reading |
| E05-REQ-33 | met | browser: the role goes and comes back |
| E05-REQ-34 | met | a unit test for the cells of the table; the random runs |
| E05-REQ-35 | met | browser: from the list, the properties and the Capacity window |
| INV-1 to INV-4 | met | `server-tests/project-conflict-random.test.ts`, below |

## Rulings (Claude, accepted on the product owner's instruction, 2027-01-01)

- Ruling: "the same deletion" is any deletion: it has no version, and an identifier is never used again, so an item is deleted once; who and when may be told later - cost if wrong: none known.
- Ruling: a text kept since the role was lost is something begun with the item (E05-REQ-32). Every press does nothing and says: choose "Save again" or type the value again. Also "Let it go", which would take the text away - cost if wrong: one more step.
- Ruling: the copper ports and PoE ports of a switch are one value, which E05-REQ-15 does not list: mixed, the page cannot read the switch (`capacity.js`) and the press threw. A camera's target height above its mounting height stays two values, as the server refuses it and E05-REQ-29 covers it. Of the other rules between values, a lens and its field of view, and a route's devices, were one already; obstruction and device types never change - cost if wrong: a person cannot keep one port count and take the other.
- Ruling: a number in the comparison has the unit that the properties show (m, degrees, mm, W, Mbps, %, days) - cost if wrong: one table.
- Ruling: "Let it go" says "‹item› was let go.": the epic's four lines have none for it - cost if wrong: one line.
- Ruling: the item added again is selected, on its floor, but not while something is being drawn, which selecting would drop - cost if wrong: the person finds it in the list.
- Ruling: a value that changed while nothing was chosen for it is also marked "Changed again: choose once more." - cost if wrong: a line where there was no choice to lose.
- Ruling: as an Editor again, what the rule chooses beforehand is chosen again; none of the person's earlier presses - cost if wrong: one press more or less.
- Ruling: "Delete it" that is refused gives the item back with the saved values of the version it was sent on: what the person had given up does not come back as theirs - cost if wrong: those values can no longer be copied.
- Ruling: a page that fails as it shows a choice lists the item as changed by someone else (also after "Delete it"), with the person's values to copy; after "Keep it" of a deletion the line of the deletion is gone - cost if wrong: a less exact line on a page that has to be reloaded.
- Ruling (after the separate review): what an addition may have saved counts as the person's change only while the base is still version 1, the one an addition made, and only for the names that the queue marked as tried because it cannot know which sending made it - an addition stays listed once it is known to be saved, and its values were offered as the person's own over a colleague's later ones - cost if wrong: a value that may have been the person's own save is shown under "Also changed", and stays as saved. A change whose reply was lost needs no such rule: once it is known to be saved it is no longer among the sendings that may arrive, which two new tests show.
- Ruling (after the separate review; the coordinator's): an edit of an item that came back after the person deleted it says that they want it. "Delete it" is gone, and it is an ordinary conflict; the table in `conflict.js` and the ticket's cell are corrected - cost if wrong: they remove it again, and choose again if it changed once more.
- Ruling (after the separate review): the item added again is not selected either while a note's form holds an edit or a tool is in the hand, which selecting would drop.
- Ruling (after the separate review; the coordinator's): the outline and tint belong to the side that is chosen, and to neither where none is; without a choice the two sides look alike.

## Tests

- Type check clean. `npm test`: 2273 passed.
- Server: `project-save-*`, `project-conflict*`, `project-kept-random`, `put-back*`, `project-news*`, `project-changes-client`: 525 passed in 24 files, `project-conflict` (65) and `project-conflict-random` (1) new. Why: each uses the queue.
- Browser, Chromium, the built app: `conflict` (12; 5 new, one of them at two widths). The affected files, 252 passed: `unsaved-list`, `put-back`, `copying`, `save-state`, `project-news-changes` (the list, Compare and a page that fails), `others-while-editing`, `project-changes` (names in conflict), `access-lost` (kept texts, roles), `view-only`, `every-control` (every control), `save-settles`, `project-drawing`, `project-devices`, `project-capacity` (the items and windows that show Compare). That run was before the fix of a row that names a value its item lacks; `conflict` was run again after it.
- Random runs, 500 seeds of 130 steps (the least count of a press refused as `changed` is now 1: how often it is met moves with the queue), two people and an agent on the real project store, and a person who opens, looks again and presses, also on what was drawn before. Counted: presses taken of both sides (own values about 1000, all saved about 1100), of a deleted item (let go about 260, added again about 290), of the person's deletion (delete 90, keep 85), refused (`changed`, `inUse`, `over`, `viewer`), each kind saved by a choice, each cell met. Every device in them is a camera.

## Faults put in

Each against `project-conflict.test.ts` and the random runs, and taken out. The unit tests catch every one. The random runs, as committed, also catch: the version shown not compared; every own value sent; what was tried sent too; the base taken for the saved version; the chosen values not queued (by a count); the role not asked (by a count); use not asked. The random runs do not catch, each with its fixed test in `project-conflict.test.ts`: own values not compared ("an own edit that is set and not yet drawn"; the runs caught it with an earlier mix of steps, seed 16); a choice kept over a changed value ("only the choice between the changed values goes"); waiting news not asked ("news that waits for an item in use"); a refused deletion bringing the old values back ("delete it, and it changes once more"); an item left out of the list when the page fails ("the page fails as it shows the result"; the runs have no failing page). The table and the ports: without the group, the test of every pair fails with "PoE ports cannot exceed copper ports."; with the chosen values put in place of what the kind reads of the object, "a reader's lens" fails.

## Review findings (CodeRabbit, on f54614e; all fixed in bb90ce1)

1. Ports mixed: one value, with the test of every pair of every kind.
2. All saved and a page that fails: the item stays listed and kept.
3. A choice whose row left and came back: taken back where a value changed in between.
4. The line of a missing choice stayed.
5. The focus was lost after a choice in the Capacity window.
6. The runs asserted no saved change of a choice.
7. The checks were not held off as the account changed in a browser test.
8. `every-control.spec.mjs` names the test of Compare. A Viewer's page was already asserted to hold Compare (`conflict.spec.mjs`, "a Viewer is told someone else").

## The check beyond the criteria

Two people at one floor for ten minutes with the built app, one at 1280 and one at 375 wide, editing heights and names of walls and cameras, removing walls, choosing at random in every comparison they got, the network of one cut 33 times. Its script is not in the repository. 629 turns; 72 choices ("Use these choices" 63, "Let it go" 6, "Keep it" 2, "Delete it" 1); 493 entries of the change log. Both ended "Saved". Every value that one of them set and that was replaced was replaced by the same person (249), by an edit made while their page showed it (177), by a choice that showed it under "Saved" (35), or by a deletion that saw or showed it (31): none unaccounted for. Two steps of the script timed out reading a field and were skipped. "Add it again" did not come up in the ten minutes; it did in a shorter run before, which the same reading of its log found in order.

## Review

First inline by the builder, which found and fixed: a chosen item was dropped from the list when the page failed; a deletion that failed was said to be someone else's; a row of a lens put a sensor width of nothing on a reader. Then the separate review by a fresh agent.

## Separate review

A fresh agent reviewed 8249bfc. Each finding was checked against the code and fixed in one commit (rulings: above).

| Finding | Done | Test |
| --- | --- | --- |
| M1 (medium, reproduced): a value that only the colleague changed was offered as the person's own, from an addition whose reply had been lost (E05-REQ-14, 23) | confirmed; `guessedOf` in `saveQueue.js`, by the ruling above | `project-conflict.test.ts`: an own addition with the reply come and lost; a later base; a sending never saved; and the case the additions are there for, sendings that differed |
| M2 (medium): "Add it again" selected the new item and dropped the unsaved text of a note's form | confirmed; not selected then, nor with a tool in the hand. A drawing, an outline and an alignment were held already; a floor's name form stays, as it is not part of the properties | `conflict.spec.mjs`, "Added again while a survey note's form has unsaved text" |
| L1: on a page that failed, the press said that the choices were being saved | confirmed; `choose` answers `{ isFailed }`, and the page says nothing of the item | unit; `conflict.spec.mjs`, "fails as it shows a choice" |
| L2: the table's cell for an own edit of an item the person had deleted | corrected in `conflict.js` and the ticket; behaviour unchanged | the unit test asserts that it is no longer a deletion |
| L3: "Finish or cancel what you are doing with this item first." stayed | cleared when the page is drawn again and nothing is in use any more. The panel is modal, so only what ends by itself can end while it is open | none: by reading |
| L4: guards that no test held | tests for `isDeletedHere` in `isAsShown`, `isBarred()`, the kind not deletable, `goOn()`, clearing `tried`. `comingBack` is taken out: `choose` has the page draw first, and the item is then on it. `entry.wanted = values` is taken out, and with it the filter of names that it had needed | each seen to fail with its guard removed |
| The coordinator's: "Yours" looked chosen while no radio was | the outline and tint follow the choice | screenshots at 1280 and 375 looked at; shared classes and axe in `conflict.spec.mjs` |

The reviewer's own probe: 5000 seeds, every accepted write judged value by value, 52 flagged, none a real overwriting (49 additions equal to one that the person had sent, 2 the same with a change, 1 false alarm).

### Second look at e06b970

The fixes hold, and no new way to lose or overwrite a value was found. 2500 further seeds of the choice runs: 21 writes flagged, all first settings equal to an addition that the person had sent, none a real overwriting. 32,000 mixes of chosen values over every kind sent just the chosen ones. Two items:

- The floor of "press refused changed" in `server-tests/news-runs.ts` had been lowered from 5 to 1. The runs now have the page hear of the agent's change of a compared item at once, and often press without drawing again; the floor is 100.
- A "Changed on both sides." over a colleague's change alone, after a lost addition, a refused change set back: accepted, row 8 of story 2.5 in `accepted-limits.md` (Claude, accepted on the product owner's instruction, 2027-01-01).

## Tests after the review fixes

- Type check clean; `npm test` 2273 passed.
- Server: `project-save-*`, `project-conflict*`, `project-kept-random`, `put-back*`, `project-news*`, `project-changes-client`: 537 passed in 24 files. Why: each uses the queue, whose `comparing` and `choose` changed.
- Browser, Chromium, the built app: `conflict` (14 passed; new: the note's form, the failed page). Also, as `App.jsx`, the panel and the queue changed: `project-news-changes` (pages that fail, a note's form), `put-back`, `unsaved-list` and `copying` (the queue's list and Compare), `save-state`, `view-only`, `access-lost` (roles and kept texts), `others-while-editing`, `project-drawing`, `project-capacity` (the windows with Compare), `shared-classes`. A first run of them all stopped at its 900 second limit with 103 of 217 passed and none failed; the rest were run again from `project-news-changes` on, 119 passed.
- Seen to fail without its fix: each of M1's four ways of putting it wrong (every addition counted, none, not asked for version 1, not filtered), L1, each guard of L4, and in the browser M2 and L1.

## For the next parts

- Story 4: `together` has the ports now (`deferred-work.md`).
- `choose` is for an item in conflict; a kept edit put back as a conflict gets all of it from there.

## Not verified

- WebKit and the phone project: CI runs them.
- A real screen reader.
- In the browser: "Let it go" and "Add it again" of a route, a zone and an obstruction; a number field, an outline or an alignment as what is in use.
- A switch's ports chosen in the browser.
- The orchestrator's walk in two browsers.
