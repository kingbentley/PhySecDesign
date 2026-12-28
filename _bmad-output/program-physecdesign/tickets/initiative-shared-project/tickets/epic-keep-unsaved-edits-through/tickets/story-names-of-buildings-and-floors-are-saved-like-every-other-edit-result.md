---
title: "Names of buildings and floors are saved like every other edit"
ticket: 8
status: built
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "1abf1a2176785180de39ac59cd650cce7cfc548f"
---

# Names of buildings and floors are saved like every other edit: result

Paths are under `site-studio/`. In a shared project, Save in the form of a building or a floor closes the form at once, and the queue saves the name as it saves a wall. The form's own saver (`createItemSaver`, its keys, records and closed forms) is gone. The browser's own project keeps its form's behaviour.

## What is where

- `src/sync/itemKinds.js`: the kinds `building` and `floor`, `namesIn` and `everyItemIn`, and the line of each refusal a name has of its own (`refusals`). A name's object is one for each name, so that another edit of a floor is no edit of its name.
- `src/sync/saveQueue.js`: no rule names a building or a floor. What it gained is general: `names` of any kind (`namesKind`), an addition that makes a second item (`brings`), a kind that is never deleted (`isKept`), `pressed`, `mayHold`, `saved`, `isHeld`, and `itemsOf` (which items of the page's project it watches).
- `src/projects/projectChanges.js`: the route's shape is translated at one place (`asItems`, `asRouteChange`); `formProblem` is what a form refuses (E03-REQ-43).
- `src/projects/sharedProject.js`: what the page does with names (`withAdded`, `withName`, `withoutPlace`, `nameSaved`).
- `src/FloorManager.jsx`, `src/App.jsx`: the form, the list's marks and buttons, opening an added floor once it is saved, choosing a name's row, Remove.

Under `src/`, the separate review's fixes included: 529 lines added and 860 removed against the baseline; 34,654 lines where there were 34,985. `shared/projectLimits.ts` holds the two limits, which `projectItems.ts` gives on as before.

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-28)

- A kind says how `names` is read (`namesKind`, devices unless it says otherwise) rather than `names` answering `{ item, id }`: a present test reads it as identifiers. Cost: one more property.
- The queue is told which items of the page's project it watches (`itemsOf`), and only the page's queue watches the names. The tests that build a queue of walls alone stay as they are. Cost: a queue made without it sees no name.
- A new building's first floor gets its entry as soon as it is on the page, but is not listed, counted or sent while the building is not saved. So its page object is known when the store's name for it is to be shown.
- A new floor's `buildingId` is among its values, so that it waits for its building by the general rule. It is in no text that is copied.
- A name whose addition was lost and then found not made keeps "may have been saved" once access is lost, and is not offered for removal, as the first request may still arrive. It is the rule a wall has.
- Remove is offered on a queued name that was never sent, also while its row says Saving, as E03-REQ-51 has it. It is not offered for one on its way.
- Removing a building or floor closes only a form of what goes with it.
- A name that was held is sent by "Save again" or by its form's Save. Save of an unchanged name from any form of the item counts as that press.
- "Saved name: ‹name›" shows under the field where the store's name differs from the page's, or the page has been given another since the form opened, and only where the page knows it: not where it is out of date, nor while a request for the item is open.
- The place in a name's row of the list keeps the name that the store had when last heard of, also after someone else renamed the item: it says which floor is meant.
- A new form opened by a second Enter is left as it is. The focus is on "Add floor" after the first, as E03-REQ-53 has it, so the second opens an empty form. One floor is made; the saved floor then does not open by itself, as a form was begun.
- A building's mark in the list of floors has a line of its own under the name: beside it, the name was cut to "A..." on a phone.

## Verification

`B` is `browser-tests/access-lost.spec.mjs`; `U`, `A`, `C`, `R` and `P` are as under "Present tests".

| ID | Tested by |
| --- | --- |
| E03-REQ-41, 42 | U "one way to save"; P "At 1280/375 wide, replies held back" (one change-log entry each, a second browser, axe), "Lost reply to a new floor", "Session ended", "The network off and on again", "An added floor corrected … Enter twice"; `connection` |
| E03-REQ-42, INV-3 | U (colleague before the save and between a lost reply and the reading; found renamed with the form open, with Save and without; two tabs; not there; no rename for another edit, 80 emoji); P "A floor renamed by a colleague", "An addition found renamed", "Names refused in the form" (change log after a wall) |
| E03-REQ-43 | U "refused in the form"; P "Names refused in the form" |
| E03-REQ-44 to 46 | U "refused afterwards"; P "a name that a colleague's floor has taken", both widths |
| E03-REQ-45, a Viewer and a drawing | P "A row chosen while a wall is being drawn" |
| E03-REQ-47 | P held test (every button, the description), "A refused new floor can be removed"; `selectFloor` refuses in one place |
| E03-REQ-48, 49 | U "a building with its first floor"; P "A new building without a reply yet" |
| E03-REQ-50 | P "Slow save" (nothing else, a form begun in the list, a tool, a drag, another floor) |
| E03-REQ-51 | U "removed", "Remove pressed as the floor's own sending has begun"; P "A refused new floor can be removed" |
| E03-REQ-52, 53 | P held test, "a name that a colleague's floor has taken" (Cancel, Escape, the focus) |
| E03-REQ-13, 11, 12 | U "held when the right to edit is lost"; A; B "A rename, a new building and a floor in it unsaved" (Viewer, removed, deactivated), by real changes of the membership and the account |
| INV-1 | B "Names unsaved, and another member signs in" |
| INV-2 | `leaving` (the floor's name sent, refused, typed); P held test ("counted once") |
| INV-2, 3, 5, at random | R |
| Must not change | the tests of the other items; `view-only` "No server"; the unit tests of the browser's own project |
| Less code | `createItemSaver` is in no file; see "What is where" |

## Present tests

`U` is `server-tests/project-save-names.test.ts`, `A` `server-tests/project-save-access.test.ts`, `C` `server-tests/project-changes-client.test.ts`, `R` `server-tests/project-save-names-random.test.ts`, `P` `browser-tests/project-changes.spec.mjs`.

### Live on, with the queue in the saver's place

| Promise | Tested now |
| --- | --- |
| Held and listed when the role goes (rename, addition, removed member), not sent when it comes back | A "a rename, an addition and a removed member's are listed with Save again" |
| One still asking for the time | A "one whose request was still asking for the time" |
| Two names of one floor, one after the other, looked for | A "two names of one floor asked for one after the other". The queue has one request for an item at a time, so there are no two readings to answer in another order |
| The same name asked for again | A "the same name asked for again adds nothing" |
| Typed over a rename without an answer: on the version that one made | A "a name typed over a rename without an answer" |
| Over an addition that was made: no second floor, also when the rename is refused | A "a name typed over an addition that was made" |
| A held name stays as another item is saved | A "a held name stays as another item is saved" |
| An open request: the name it had is not "nothing to save" | A "with a request open for the floor" |
| "May have been saved": updating, removed member, project not readable | A "may have been saved: while the server updates"; "found changed since by one who has lost the role" |
| A building whose floor is gone | A "a new building whose floor is gone"; U "found without its first floor" |
| The random run | R, rewritten: see "Runs" |
| Someone else's name shown first and not written over | C "someone else's name" |
| What is sent; what a reply means | C "what is sent", "what a reply means" |
| The same request after a lost reply; a rename and never a second addition | C "a save whose reply was lost" |
| Too old to be sent again | C "a save without an answer whose identifier is too old" |
| A name saved while another account is signed in (browser before) | C "a refusal before the store looked", a unit test now |
| Whose reading it is; the clock; the most a project holds; the rules for names | C, the same titles (the clock's two tests of the saver are one over the queue with the page's real clock, and one for a session that has ended as the time is asked for: the request then goes by the best time there is and is refused, where the saver sent nothing) |
| Browser: refused, ended session, lost reply, slow save, wrong clock | P |
| `access-lost` "A floor's name refused as the role goes" | "A rename, a new building and a floor in it unsaved as the person is …" (three ways) |
| `connection` "The browser says it is online", "two-step set-up" | The first rewritten: a name's save brings the banner as a wall's does. The second has a new title, as the readings that fail are now the queue's, and the same counts |
| `copying`, the floor's name without an answer | The same test, with the queue's line |
| `leaving`, the floor's new name without an answer; the two on a floor's name refused | The same three, expecting the list |
| `save-settles`, a floor's lost answer | "A floor added, its answer held back and then lost" |
| `unsaved-list` "The role goes while a height alone is half typed" | The same title. The role is now read under the sign-in dialog, with no name refused beside it; the field is left as the dialog opens, so its value is taken and held |
| `view-only` "Refused save", "Lost reply, then a Viewer" | The same two, expecting the list |

### Gone with the mechanism

| Tests | Why |
| --- | --- |
| Keys and records of forms; "offered no form while its request has no answer"; `reopen`; "Cancel gives up a held name"; a held name given back; "earlier name not confirmed"; "Save again in its form to check" (most of the old names section of `project-save-access`, and `access-lost` "A form opened with a held name and cancelled") | A form holds no name, and one is offered at any time. Cancel drops what was typed and nothing else (E03-REQ-52, P) |
| A closed form looked for and never sent again, with its waits and lines (`project-changes-client`, most of "a save without an answer, then Cancel" and "in the list of what is not saved"; `project-save-connection`, three tests; `save-settles`, three tests; `view-only` "Role read for a closed form"; `leaving` "A closed form's rename found not made") | E01-REQ-55 falls (epic's Notes). A name without an answer is sent again by itself, as a wall is |
| A further rename, without a reload, of an item whose rename was refused or overtaken | As for a wall, until story 2.5. A refused one can be saved again in its form; an overtaken one cannot |
| `shared-project` "what a change answers goes into the model" | `withSavedItems` went with the saver. Its place has a test of `withAdded`, `withName` and `withoutPlace` |
| `unsaved-work` "a name whose own save is counted is not called unfinished" | A form closes at Save, so there is no name both counted and typed. "Counted once" is P, the held test at both widths |

### Changed although they are of other items (findings)

- `server-tests/project-save-drawn.test.ts`, "a change of the floor that is none of its settings": its example of such a change was the floor's name, which is an item now. It changes another property.
- `server-tests/save-queue-helpers.ts`, `addFloor`: the floor it puts on the page stands for one the store has, so it has no name, which would be a new addition.
- `tests/refusal-reasons.test.mjs` and `tests/unsaved-text.test.mjs` list every kind of item: the two new kinds are added, the refusal lines of names in a test of their own.

## Runs

On the code of the last commits, on the Windows workstation:

- `npm run typecheck` passes; `npm test`, 1,984 pass. `npm run build` ends without an error.
- Server tests of the queue, four processes at once, 260 pass: `project-save-queue` and `-settles` 122; `-drawn` and `-devices` 35; `-access`, `-connection`, `-unsaved` and `project-changes-client` 72; `project-save-names` 31 (with the random runs: 300 kept, and 20 against the server's own `ProjectItems.apply`).
- Once: 10,000 seeds against the test's store, and 3,000 against `ProjectItems.apply`, all pass. 10,000 against the server's rules did not fit the test's 600 seconds and was not finished.
- Faults put in one at a time, each caught: a second addition from one press; a colleague's name written over unseen; a held name sent by itself; a typed name lost. The first and third went unnoticed by the run at first: its checks ran inside `ask`, where the queue takes a thrown error for a request without an answer.
- Browser, Chromium then `webkit-iphone`, the eleven files of `project-changes`, `access-lost`, `save-settles`, `leaving`, `unsaved-list`, `connection`, `copying`, `view-only`, `shared-project`, `project-devices` and `every-control`: all pass (WebKit skips 4 and 6 tests that are Chromium's alone, as before). Some ran again after a fix of the test, named below.
- A fault of the computer, not of the code: `wrangler dev` of a test server ended with `EPERM` on its registry file (`%APPDATA%\xdg.config\.wrangler\registry\site-studio`), and every test after it failed to connect. It happened in `project-changes` (Chromium), in the temporary walkthrough and in `leaving` (WebKit, 44 tests). Each file passed run again alone. One `save-settles` test once ended with "Target crashed" inside axe and passed run again.
- Looked at in the running app at 1280 and 375 wide with a temporary spec, then deleted: the forms closed at once, the marks, the lines and the row's form as worded. One fault was seen and fixed: a building's name cut to "A..." beside its mark on a phone.

Found by the browser runs and changed:

- A real fault of this story's own: `App.jsx` had lost the line that declares `working`, and no project page opened. Neither the type check nor the build sees it in a `.jsx` file.
- Tests of other things whose setting changed (findings): `project-devices` "A floor added while a camera's number comes in" (the floor's addition now waits its turn behind the camera's save, as one queue sends one request at a time); `unsaved-list` "a height alone is half typed" (the floor's name is told as any edit, and listed in the order edited); `connection` (two tests: a name's save brings the banner and reads the session as a wall's does).

## Review

The build's own review, at medium depth, two reviewers on Opus 5.6 (`claude-opus-5-6`), each started with effort high as the product owner asked. A reviewer cannot read its own effort by name: one said it could not see it, the other that it sees only a number. Neither found a high fault, nor a way in the queue to make a building or floor twice, write over an unseen name, send a held name by itself or leave something Saving. One ran its own random runs with requests that arrive late, 4,000 seeds in two tabs, with no failure. All fixed, the tests first and seen to fail (the CSS and the test gaps excepted):

1. Medium, both reviewers: Remove did not ask the queue again at the press, so a floor sent a moment before was taken from the page and saved by the store. Fixed (`nameRemoved`).
2. Medium, the toast named an added floor by the name typed at Add, after it had been corrected.
3. Medium, "Saved name" did not reach a screen reader and was hard to read: now the field's description, in the muted text colour, checked with axe.
4. Low, "Saved name" was stated while the page did not know it.
5. Low, a held name whose request was open, saved unchanged in its form, was not sent. It changes how the queue keeps state.
6. Low, of two floors added one after the other only the second was announced.
7. Low, Remove beside an open form of a new floor left the focus on the page.
8. Low, tests: "Enter twice" was not tried; one `view-only` assertion accepted an untrue line; the random run did not fail on a removed item being sent.
9. Low, to judge: the list's place keeps an outdated name. Kept, see Rulings.

## Separate review

A separate review of `1abf1a2..1ca1442` by a fresh agent on Opus 5.6, whose two helpers were asked for at high effort. All was fixed on 2026-12-28, the tests first and seen to fail; where a finding was a missing test, the fault was put in or the old test read.

| Finding | What became of it |
| --- | --- |
| M1: a colleague's spelling was written over without the form's one refusal, as the guard ignored letter case | Fixed (`formProblem`). `project-changes-client` "someone else's name" |
| M2: a rename sent again and refused for a name in use, whose first sending then arrived, left the next name "someone else changed this" though nobody had | Fixed (`settle` of `saveQueue.js`): its values are kept as ones that may arrive. `project-save-names`. It changes how the queue keeps state |
| M3: the kept random run passed with each of seven faults put in | Rewritten; see "Runs". All seven are caught |
| M4: the clock's promise had no test | `project-changes-client` "the server's clock", with the page's real clock; the ended session too |
| L1: a held Enter acted on what had just taken the focus, and sent a name whose row was only chosen | Fixed: a repeated keydown of Enter in the list of floors does nothing, a press that began on the row too. P "A held Enter" |
| L2: `unsaved-list` no longer tested its title | The role goes with the half-typed height alone |
| L3: the contrast exclusion had grown to the whole list of floors | The marks, the waiting line and the saved name are judged again; an Unsaved mark on a floor's row is checked in `view-only` |
| L4: assertions too loose, and browser cases of the ticket's table missing | Added: the focus after "Add building", after Cancel of a new floor and of a new building, and after a late refusal; an unanswered and a waiting floor that do not open; a reload with a name Saving and one Unsaved; a camera moved and a placement changed, read in the change log; "until the project can be read"; "told once". `connection` has exact counts again |
| L5: leftovers | Taken out or made one: the unused imports and texts, `changeOutcome`'s `item`, the rules' `same` and `problem`, the limits and "Ground floor" as text, a comment |
| L6: records | `deferred-work.md`, `accepted-limits.md` and this file brought up to date |

Rulings (Claude, accepted on the product owner's instruction, 2026-12-28):

- A refused sending is kept as one that may arrive when the refusal is `item_name_taken`, and not for every refusal: every other rule refuses the same change on the same version each time, so for no other kind of item is anything changed (`project-save-queue`, a wall's value put back). `item_limit` is given to additions alone, whose values are kept already.
- The person who puts the saved name back after such a refusal has it sent, as it is what stops the first sending from arriving.
- `changeOutcome` gives the server's words as the reason of a refusal, and none for no answer: the lines the page shows are the queue's.

Seen on the way and fixed in the tests: "Names refused in the form" could begin its wall before the new floor had opened, and "Slow save, nothing else" could let go a request the page had not yet sent.

The seven faults and the random run that catches them (300 runs): Remove offered while an earlier addition may arrive; `pressed` ignoring a held name with an open request; a found building not bringing its first floor; Remove not asking the queue at the press; a floor not waiting for its building; the store's name not taken onto the page; "not saved" said of what may still arrive.

Runs after these fixes:

- `npm run typecheck` passes; `npm test`, 1,984 pass; `npm run build` ends without an error.
- Server tests, four processes at once: `project-save-queue` and `-settles` 123; `-drawn` and `-devices` 35; `-access`, `-connection`, `-unsaved` and `project-changes-client` 73; `project-save-names` 32. The route tests and `project-changes`, as `shared/` changed: pass.
- Once: 10,000 seeds of the new random run against the test's store, in four parts, run as a bundle under Node; all pass.
- Browser, on the build of these fixes: `project-changes`, `unsaved-list`, `view-only`, `save-settles` and `connection`, Chromium then `webkit-iphone`. In Chromium `project-changes` passed (25); the other four passed but for two tests that the fixes had changed, which passed once corrected. In `webkit-iphone` 76 passed, 4 skipped as Chromium's alone, and two tests failed on assertions tightened here: they passed once corrected, run alone in both browsers. WebKit sends a request whose connection was reset a second time itself, so `connection` counts readings a second or more apart.

## Check of the fixes

A separate check of `1ca1442..14c0a3f` by one reviewer on Opus 5.6, with no helpers: nothing above low; M1, M2 and L1 are right; 115,231 random runs after the fix; the other kinds' traces are the same as at `1abf1a2`. Its findings, all done on 2026-12-28:

| Finding | What became of it |
| --- | --- |
| The condition of M2 named `item_limit`, which a change never meets | `item_name_taken` alone; no change of behaviour |
| No test of what M2's condition leaves out | `project-save-queue`: a wall's change sent again and refused as `invalid_input`, the old value put back, sends nothing; seen to fail with the condition on the code taken out |
| "Save again" can need a second press after two refusals for access | Accepted: `accepted-limits.md`, story 2.3 row 6 |
| This check is to be recorded here | This section |

## Left over

- A name is saved in its turn: behind another edit on its way, it shows Saving until that one is answered. Before, the form's saver sent beside the queue.
- The kept random run does not catch the faults that the separate review's M1 and M2 found; `project-changes-client` "someone else's name" and `project-save-names` "a sending refused for a name that is then freed" do.
- A rename that was sent again and refused for a name in use is said to be "not saved" though the first sending may still be made, once the name is freed. It is what is said of a refused addition (`deferred-work.md`, story 2.2's review, F3); the person's next name then goes on what it made.
- The accepted limits left: two tabs that give one floor the same name, and a second press of "Save again" (`accepted-limits.md`, story 2.3 rows 4 and 6).
- What is left to later stories is in `deferred-work.md`, "Deferred from: story 2.3, its eighth story".

## Not verified

- A real iPhone or iPad, and a screen reader.
- The browser files that do not use these forms, and the whole server suite (CI).
- A held Enter is tried with Playwright's repeated keydown, not with a keyboard.
- How long the moment is in a real browser between a reply and the list being drawn, in which Remove could be pressed; the press now asks the queue, and a unit test covers that.
