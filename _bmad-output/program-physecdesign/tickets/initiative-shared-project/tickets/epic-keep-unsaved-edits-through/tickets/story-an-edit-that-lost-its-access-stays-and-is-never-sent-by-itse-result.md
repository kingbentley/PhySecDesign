---
title: "An edit that lost its access stays, and is never sent by itself"
ticket: 4
status: built
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "7dfc594f2346499e1225c6951f55c18df2618da3"
---

# An edit that lost its access stays, and is never sent by itself: result

Paths are under `site-studio/`. What is not saved when a person is made a Viewer, removed or deactivated is listed "not saved: access changed" and waits for "Save again"; the name of a building or a floor waits to be saved in its form. The page reads the person's role while it holds such edits. A deactivated person copies them in the session-ended dialog.

## What is where

- `src/sync/saveQueue.js`: `isMarked` on an item. A marked item is not sent by itself. `sendAgain()` sends only what a row offers (`again`). `lookAgain()` looks once more for what could not be looked for. A request without an answer of a marked item is looked for in the project, never sent again. A deletion not made after access was lost brings its item back.
- `src/projects/projectChanges.js`: for buildings and floors, `records`: one for each item, of the latest name asked for and not known to be saved. Rows, marks and copies are derived from it alone (`recordRow`, `write`, `lose`, `formOf`, `reopen`). The saver has no `sendAgain`.
- `src/FloorManager.jsx` `openHeld`, `src/App.jsx` `goToUnsaved`: choosing a held name's row opens its form with the name in it.
- `src/sync/typedValues.js`: a kept half-typed text stays until "Save again" (`takeUp`), or goes when the value is typed anew, set since, or its item is gone.
- `src/projects/ProjectPage.jsx`: `readRole`. `src/App.jsx`: when it is called, "Save again", the dialog's list and the focus from "View only".
- `src/sync/AccessList.jsx`, `accessListHost.js`: the list in the session-ended dialog. `src/main.jsx`: when the dialog has no list.
- `server/installation/signInStore.ts`, `sessionInfo`: the cookie of a session that a deactivation ended is not cleared while its hash is kept.

## Wording

- List: "Save again". Rows: "not saved: access changed"; "This may have been saved. Your access has changed."; "This may have been saved. Ask someone who can open the project to check."; a kept half-typed text that the browser gives no text for, "not a number".
- Dialog of a deactivated person: "Your access has changed, so these edits were not saved. You can still copy them.", and with an edit among them that may have been saved, "Your access has changed. You can still copy these edits."
- A held name of one who may edit again: "not saved: access changed. Choose this to save it in its form."
- A name typed over one without an answer, and not sent: "not saved: an earlier name has not been confirmed yet."
- A name that may have been saved and was changed or deleted since: the lines of `unsavedReasons.js` for that.

## Decisions (Claude, on the product owner's instruction)

- "Save again" never sends a deletion refused for access or found not made after access was lost: its item comes back (ruled by the agent that runs the story; in the epic's Notes).
- "Save again" never sends the name of a building or a floor (ruled by the agent that runs the story; in the epic's Notes, and E03-REQ-13 is amended there and in the ticket). Cost: one more step for a name.
- Names are one record for each item (epic's Notes). An addition is its form's until the form closes, and from then on another one there is another item. A form opened from a row holds the name: the row stays while it is open, and nothing is sent before Save. A name held for access stays listed until the store has it, or the person who may edit cancels its form or saves another name in its place. Nothing else lets it go: no refusal, no missing answer, no other row or form. A name saved over a held one and refused, or found not made, gives the held one back. A form is not offered while its place is unknown (a building that the page does not hold), or opened while a save is under way in the list of floors.
- A name not sent because an earlier one is without an answer stays as a record, with a line of its own, until an Editor closes the form: then the earlier one is the record again.
- A name held for the right to edit is never answered "saved" by "nothing to save": the page may not have the item's name of now.
- "Save again" sends what is marked at the press; a form's save that was still asking for the time when the role was lost is not sent.
- A sign-in or second step in the dialog takes the list away as a success begins, and where it may have made a session, until a reading says that nobody is signed in; where it may have, the other tabs are told too. A password step that asks for a code is followed by a reading, which brings the list back.
- The dialog has no list from the moment a sign-in in it has completed, while the read after it failed, and while what another tab said of the session is unread (INV-1).
- The dialog's line says "not saved" only when every item of the list is known not saved (INV-5).
- "Save again" sends nothing that is on its way, without an answer or listed with another reason. A value the store had refused is not offered; once room is made for one refused as full, it is offered.
- A kept half-typed text is dropped when its value was typed anew or changed since: saving it would write over the later value.
- A name refused for access is told to a screen reader by the list of floors alone.
- With the list gone for a session that may be another's, what was told of the edits goes from the dialog too.
- The text of `EDITING` in `editing-controls.mjs` has "Save again" in a list of its own, which the walk of `every-control.spec.mjs` does not meet; `access-lost.spec.mjs` shows what it saves.

## Verification & AC Proof

`B` is `browser-tests/access-lost.spec.mjs`, `U` is `server-tests/project-save-access.test.ts`, `T` is `tests/typed-values.test.mjs`.

| ID | Implementation | Test | Result |
| --- | --- | --- | --- |
| E03-REQ-11, 12, INV-2 | `saveQueue.js`, `typedValues.js` | B "A person … with five edits unsaved" (three ways, 1280 and 375); U "held when the right to edit is lost" | Pass |
| E03-REQ-11, INV-5 | `saveQueue.js` `reasonOf` | B "A reply lost, then the person …" (three ways) | Pass |
| E03-REQ-39, 12, 13 | `ProjectPage.jsx` `readRole`, `App.jsx` | B "The role given back"; random runs of story 2.2, which press it | Pass |
| E03-REQ-39, role still gone, nothing marked | `App.jsx` | B "While edits are held, the page reads the project once"; "A removed member … each return" | Pass |
| E03-REQ-13, deletion | `sendAgain`, `takeBackDeletions` | U (two deletion rows, "Save again sends the edits"); B "Save again with a deletion" | Pass |
| E03-REQ-12, one edited again | `take` | U; B "Save again with a deletion" | Pass |
| E03-REQ-13, changed by another | `saveQueue.js` | U; B "Save again with a deletion" | Pass |
| E03-REQ-13, half-typed 4 and 0 | `typedValues.js` | B "A half-typed 4"; T | Pass |
| E03-REQ-18 | `AccessList.jsx`, `main.jsx` | B "Deactivated, and the session read" (1280, 375; axe; Escape); "A deactivated person who stays" | Pass |
| E03-REQ-18, INV-1 | `projectsClient.js`, `main.jsx` | B "A session that only expired" (two); "The dialog with the list"; "The list goes while"; "Another member signs in … cannot be read"; a lost sign-in and a lost second step; "as the network is back"; `tests/signin-client.test.mjs` | Pass |
| E03-REQ-18, server | `sessionInfo` | `account-deactivation` "signs an old cookie out with success …" | Pass |
| Names of buildings and floors | `projectChanges.js` | U "a name … refused for access", "names at random in two tabs"; B "A floor's name refused" | Pass |

## The extra check (the server's change log)

The browser tests read the project's `change_log` from the test server's store after the run (`browser-tests/change-log.mjs`). Where nothing was chosen, it has no entry for what was held. After "Save again", or a form's Save for a name, it has one entry for each edit that was sent, and none for a deletion. No entry was found that the person had not chosen.

## Runs

On the code of `8a49caa`, on the Windows workstation:

- `npm run typecheck` passes; `npm test`, 1,984 pass.
- Server tests of the saver and the queue, four processes at once, 287 pass: `project-save-access` and `project-changes-client` 100, `project-save-queue` and `project-save-settles` 122, `project-save-devices` and `project-save-connection` 37, `project-save-drawn` and `project-save-unsaved` 28.
- `npm run build` ends without an error.
- `access-lost.spec.mjs` and `project-changes.spec.mjs`, on the build of this code: Chromium, 46 pass; WebKit (`webkit-iphone`), 46 pass.

Earlier, as recorded above: 10,000 seeds of the names' random run of the third review, and more than 15,000 of the one written after the fourth, passed once.

## Review

Build review at medium depth, one reviewer on Opus 5.6 (`claude-opus-5-6`), started with effort high (the reviewer cannot see its effort): 1 high, 4 medium, 3 low. All fixed.

1. High, a name sent by "Save again" without an answer and not found left the list: kept and marked.
2. Medium, the same for an unanswered name whose form closed as the role went: fixed with 1.
3. Medium, a second name over an unanswered rename was hidden and later called someone else's change: one row with the later name, sent on the version the first made.
4. Medium, a removed member's second name was not marked: `project_not_found` counts as lost access.
5. Medium, "Save again" refused before the store looked left a name that could not be sent: only the store's own refusal gives a line.
6. Low, a marked edit whose request was being made went by itself: checked after the wait.
7. Low, a "Save again" that did nothing: the mark goes only as the name is asked for.
8. Low, names were tested only with a reading that failed: cases added.

Separate review of `b66419b..8d494fe`, by a fresh agent on Opus 5.6 with three review subagents, started by the agent that runs the story: 2 high, 10 medium, 3 low. All fixed.

1. High, as build finding 6.
2. High, as build findings 1 and 2.
3. Medium, two names for one item: as build finding 3; a look never replaces a later typed name.
4. Medium, as build finding 5.
5. Medium (INV-1), the dialog's list stayed after another account's sign-in with a failed session read: no list then, and the read is made again.
6. Medium, the reading of why the session ended had a refused change sent again under the dialog: that reading raises nothing while the session is ended.
7. Medium, a removed member's page read twice at each return: the record stays as it is, and a failed look is made once more (`lookAgain`).
8. Medium, the focus fell to the page as "View only" went: to the save status.
9. Medium, two older browser tests expected the old behaviour: changed.
10. Medium, missing tests: added.
11. Medium, weakened tests of story 2.2: put right; the random runs see what is sent.
12. Low, the reading of why was not repeated for a person who stays: it is, with waits.
13. Low, Escape did not close the shown text in the dialog: it does.
14. Low, `project_not_found` for a resend, and three lines of part 3's records: done.
15. Ruling on deletions: the first decision above.

The random runs were then made to have the role go and come at any moment, with an unknown clock and names of floors. They found four more faults, all fixed: "Save again" sent an edit that was on its way (a deletion among them); it unmarked a value the store had refused; a name asked for earlier was marked over a later one; and a kept name that a look found changed left the list.

Third review, of `e79c582..ebc1925`, by a fresh agent on Opus 5.6 with two review subagents, started by the agent that runs the story: the queue held in about 1,200 hostile random runs; the names did not, and the dialog had two gaps: 2 high, 8 medium, 4 low. All fixed.

- F1 to F5 (names that left the list, or were sent by themselves): the ruling on names, built in `createItemSaver`.
- F6, a lost sign-in reply in the dialog; F7, the line told of an edit stayed in the dialog: the last two decisions above.
- F8, "not saved:" of a name that may have been saved, for a removed member: a message without it, and the removed test case is back.
- F9, the names' random run could not fail for a name sent by itself: it can, and 10,000 seeds passed once (300 kept).
- F10, the devices' and drawn runs missed a held edit's first sending: a record of their own of what is held, seen to fail without the guards.
- F11 to F14: the repeated session reading at once when the network is back; the list comes back when a later reading says signed out; a removed person's look is made again after the dialog; two tests that passed with the fault in.

Fourth review, of `ebc1925..e66fd92`, by a fresh agent on Opus 5.6, started by the agent that runs the story, with 30,000 random runs: the ruling on names then in force broke its promise in three ways, and there were further findings. All dealt with.

- F1 ("Save again" made a second floor), F2 (it wrote over a colleague's name): the new ruling, "Save again" sends no name.
- F3, a held name left the list as another item was saved: a save lets go only the records of the items in its answer.
- F4, F5: no record goes while another request of its item is open or on its way; "nothing to save" looks at every one.
- F6 (a form's save and its own record's request on its way): cannot happen without "Save again", as a form takes no second save.
- F7: the line of its own. F9, the same name sent again and answered `updating`: "may have been saved".
- F8 fell away with "Save again" for names.
- D1, other tabs are told of an unsure sign-in; D2, the removed browser test is back; D3, a reading that says signed out clears both flags; D4, the waits begin again as the network is back; D5, the list goes as a success begins; D6, the line told of an edit is cleared whenever the list goes or comes; D7, tests added; D8, the fixed wait had been replaced in `3016e10`, after the commit reviewed.
- The names' random run was written anew after the reviewer's: two tabs, a colleague's renames, a role learned late, and nothing sent without a form's Save. More than 15,000 seeds passed once (see "Runs"); 300 kept.

A fifth and a sixth check followed. Their findings were fixed in `9e43587` and `cbe3996`.

Seventh check, of `9e43587..cbe3996`: three medium faults in `createItemSaver`, each reproduced. All fixed in `747627c`, each with a fixed test in `U` seen to fail without its fix.

- M1, a saved name stayed listed as not saved: the same name added again while the closed form's look found the first request not made took that for the end of the save under way and gave the held name back. The look no longer settles the record that the save is for, unless it is marked.
- M2, the Cancel of an ordinary form threw away a held name that it never showed. A marked record hands on no `wasOpened` of its own.
- M3 (older), one form added a second floor: a re-sent addition turned out saved and the rename after it was refused, so the form forgot what it had added. It is kept before the refusal is thrown.

The random run takes up what a page has heard late at times, and runs seed 890 too; that seed fails on the module of `748c623`.

Build review of `747627c`, one reviewer on Opus 5.6 (`claude-opus-5-6`), started with effort high (the reviewer cannot see its effort): 1 medium, 3 low.

1. Medium, M2 remained where the held form's own save got no answer, and M1's fix opened one more way into it. Fixed in `8a49caa`: a form that closes holds no name. A test seen to fail without it. With it, M2's own test passes by either line.
2. Low (older), a name the store has had is listed as not saved for an addition that someone else then renamed: accepted limit, below.
3. Low, seed 890 guards none of the three fixes; the fixed tests do. No change.
4. Low, the "marked" half of M1's condition had no test: added in `8a49caa`, seen to fail without it.

`8a49caa` has had no review of its own. The reviewer had tried the same line in a copy, with the test file as it then was and 7,000 biased seeds.

A browser test added in `cbe3996`, "The dialog goes while a second step is on its way", failed every time, also with the saver of `cbe3996`. It could not pass: while a second step is on its way the dialog holds back every reading of the session, and it is drawn beside the page, so a reviewer link does not close it either. The test now shows the same promise, that the other tabs are told, from the full sign-in page, which a reviewer link does replace (`1d2abcd`; seen to fail without the line in `SignInPage.jsx`). Nothing the app does was found to reach that line from the dialog.

## Left over

Accepted limits of story 2.3, in `accepted-limits.md` (Claude, accepted on the product owner's instruction, 2026-12-28):

- A second Cancel is needed where a save was refused for access while the role went and came back and the form stayed open.
- A request that arrives after its time-out can let a held name go when it equals the name the item had then.
- Two tabs that give one floor the same name at once can take each other's save for their own.
- A name the store has had can be listed as not saved, for an addition that someone else then renamed.

Also:

- A dialog for a deactivated person in a browser with no tab channel: `accepted-limits.md`.
- With an edit without an answer and the role lost, a network's return can read the project twice at once: once by the queue and once for the role.
- Two names of one floor, the earlier without an answer: the row shows the later one, so the earlier "may have been saved" is not listed while both are open.
- A name typed into a form and not sent when the role goes is unfinished work: it goes with the form, as before.
- Choosing a held name's row while another form in the list of floors has something typed replaces that form, as its own rename button would.
- A name typed over an addition without an answer, in its new form after that addition was found not made: should the first request arrive later still, there would be two floors.
- A form whose name the person's own earlier save had overtaken can be answered "someone else changed this".
- In a random run without any marking, the devices' and drawn runs do not end; with one guard out they fail at once.
- What is left to later stories is in `deferred-work.md`, "Deferred from: story 2.3, its fourth story".

## Not verified

- Whether seed 2159 of the names' random run still reaches the fault it was kept for: the run's sequences changed. A fixed test holds that case ("stays listed as another floor is saved").
- A real iPhone or iPad, and a screen reader.
- The whole browser and server suites (CI). `every-control.spec.mjs` was not run on this code.
