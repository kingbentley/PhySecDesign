---
tracker_id: "SCRUM-446"
id: 1
type: story
title: "Only Editors are told who made a change, and a check tells only the present"
parent: "epic-who-made-a-change-and-what-it-was-before"
covers: ["E27-REQ-01", "E27-REQ-02", "E27-REQ-03", "E27-REQ-04", "E27-REQ-05", "E27-REQ-06", "E27-REQ-07", "E27-REQ-08", "E27-REQ-09", "E27-REQ-10", "E27-REQ-11", "E27-REQ-12", "E27-REQ-13", "E27-REQ-14", "E27-REQ-15", "E27-REQ-16", "E27-REQ-17", "E27-REQ-18", "E27-REQ-19", "E27-REQ-20", "E27-REQ-21", "E27-REQ-22", "E27-REQ-23"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: []
refined: true
hitl: false
risk: high
---

# Only Editors are told who made a change, and a check tells only the present

## Description

Who changed something, and what the project was before, are no longer handed to everyone who can open it.

**Who.** The server names the maker of a change to a signed-in Editor, and to the person who made it. For a Viewer's page and for every access token it leaves the name, the account ID and the token out, also beside each entered text. The page then says "someone else".

**What was.** The server answers a check only with what is still so: each item as it is now, and of a deleted one that it was deleted. Earlier values stay in the stored change log and go to nobody.

**The page.** It hears less and shows the same. When it has much to catch up on, it takes the parts of the answer in together.

The product owner decided on 2026-12-31 that only Editors are told and that nobody gets the whole history; both overrule rulings of story 2.4.

## Requirements

**Who made a change**

- **E27-REQ-01 — Editors are told (parent R27):** WHEN an Editor's check is answered, the server shall name who made each operation, as it does today.
- **E27-REQ-02 — Viewers are not (parent R26):** WHEN a Viewer's check is answered, the server shall say of each operation of another account only that its maker is withheld.
- **E27-REQ-03 — One's own (parent R27):** WHEN a Viewer's check is answered, the server shall name the maker of each operation that the Viewer's own account made.
- **E27-REQ-04 — Agents are not (parent R26):** WHEN an access token's check is answered, the server shall say of every operation only that its maker is withheld.
- **E27-REQ-05 — Nor by the texts (parent R26):** WHEN the server sends items of a project to anyone but an Editor, in a reading, a check, a save's reply or the refusal of a save, it shall withhold the reference of who entered each text.
- **E27-REQ-06 — Where a text came from stays (parent R27):** The server shall send with each entered text its kind of source, such as a member, an agent or an imported file, to everyone it sends the text.
- **E27-REQ-07 — Whose answer it is stays (parent R2):** The server shall name the caller's own account in each reading and check, and in the refusals of E04-REQ-08.
- **E27-REQ-08 — By the present role (parent R26):** The server shall decide what it withholds from the role that the access gate found for that very request.

**What the page says**

- **E27-REQ-09 — "Someone else" (parent R27):** WHERE the maker of a change is withheld, the app shall say "someone else" in the place of the name.
- **E27-REQ-10 — The rest is the same (parent R2):** The app shall treat news whose maker is withheld as it treats any other news in everything but the name.
- **E27-REQ-11 — A role that changes (parent R26):** WHEN the person's role changes, the app shall leave a line that it already shows as it is until that line ends by the rules of story 2.4.

**Only the present**

- **E27-REQ-12 — As it is now (parent R26):** WHEN the server answers a check, it shall send an added or changed item only in the version that the project's store holds at that moment.
- **E27-REQ-13 — Deleted (parent R26):** WHEN the server answers a check, it shall send of an item since deleted only its kind, its identifier and the version that was deleted, in the operation that deleted it.
- **E27-REQ-14 — Nothing left (parent R26):** The server shall leave out of the answer to a check an operation of which E27-REQ-12 and 13 leave nothing.
- **E27-REQ-15 — The number moves on (parent R2):** The server shall answer as the number reached that of the last operation it looked at, sent or left out, and the log's latest where none follows.
- **E27-REQ-16 — One bound (parent R2):** The server shall look for one answer at no more than 100 operations or about 1 MB of the log, whichever comes first, and at one at least (E04-REQ-06).
- **E27-REQ-17 — Parts together (parent R2):** WHEN an answer says that there are more, the app shall take its operations in only together with those of the parts that follow, in one step, once the last part has come.
- **E27-REQ-18 — The role at once (parent R2):** WHEN any part comes, the app shall take the role from it at once (E04-REQ-09).
- **E27-REQ-19 — What others name comes first (parent R2):** WHEN the app takes in the operations of a check, it shall take in buildings, then floors, then devices, then every other item.
- **E27-REQ-20 — The log stays (parent R27):** The project's store shall keep every entry of the change log, with the values before and after.

**A program that sends back what it read**

- **E27-REQ-21 — An unchanged text (parent R27):** WHEN an access token's change sends a text that is just as stored, the project's store shall keep where that text came from and the reference of who entered it.

**Written down**

- **E27-REQ-22 — The API (parent R26):** The API description and `README.md` shall say who is told who made a change, what a check leaves out, and that the parts of an answer belong together.
- **E27-REQ-23 — The manual (parent R26):** The user manual shall say who sees names and who sees "someone else".

The epic says what "who made a change" and "Editor" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (withheld by the server), INV-2 (no earlier value), INV-3 (the same picture), INV-4 (true words). INV-1 to INV-5 of version 6 story 2.4 and of 2.3 stay in force: nothing the person has not saved is replaced, dropped or sent.
- Must not change: the change log's table and its one writer; the stored result of an operation; what is stored beside an entered text, but for E27-REQ-21; the table of `judge` (`intake.js`); when a check is sent, and that it is no use of the session.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E27-REQ-01, 07, 08 | An Editor, an administrator who is no member, and an administrator whose stored membership is Viewer ask for changes by two people and an agent | Account ID, name then and token name of each, as today; the caller's own account named | Server test |
| E27-REQ-02 to 08, INV-1 | A project in which four people and an agent added, renamed, changed and deleted items of every kind, imports included. A Viewer, a Viewer's and an Editor's read-only token, and an Editor's read-and-draft token call the reading, the check, a save, its repeat and a save refused with `item_changed` (each caller what it may) | The raw text of every reply holds no account ID and no name of anyone else, no token identifier and no token name but, for the Viewer, of their own token. Each entered text has its kind of source | Server test over the text of the replies, with the list of project routes taken from the declarations, so that a route added later fails it until it is looked at |
| E27-REQ-03, 04 | A Viewer who was an Editor and made changes, one of them by their token; the same account's read-only token | The Viewer: named as the maker of both. The token: withheld for both | Server test |
| E27-REQ-08 | An Editor is made a Viewer between two checks, and Editor again | Names, withheld, names, each from the next request on | Server test |
| E27-REQ-02, 05 | A result of an operation stored before this story, with references, repeated by a read-and-draft token | The same items, the references withheld | Server test |
| E27-REQ-09, 10, INV-4 | A Viewer with a wall selected; another changes it, then deletes it. The Viewer's own second session, still an Editor's at the time, had changed it before | "Last changed by someone else, ‹time›."; the floor's properties with "‹item› was deleted by someone else."; "you, in another window" for the own change | Browser test at 1280 and 375 wide; unit test of the lines |
| E27-REQ-10 | An Editor made a Viewer with an edit unsaved, a value half typed, and "Undo last alignment" on offer; another changes those items and moves the drawing | The edit listed with "someone else changed this", the typed value kept, the undo gone | Unit test; browser test |
| E27-REQ-11 | A line with a name on the page as the role goes, and one with "someone else" as it comes back; the other person then changes the item once more | The line as today when the role goes; no name is asked for; after the next change the name | Browser test |
| E27-REQ-12 to 14, INV-2 | Items of every kind, buildings and floors included, each value set to a text or number used once: added, changed three times, some deleted, settings and a placement changed; asked from 0 and from every number, by an Editor, a Viewer and a token | Each item only at its present version, in the operation that made it; of the deleted ones kind, identifier and deleted version; no operation without a change; no replaced or deleted value in the raw text of any reply | Server test |
| E27-REQ-12 | An operation of three changes of which one item was changed since and one deleted; an item that others changed as the check was asked | The one that is still so, with who and when of that operation; the present version, once | Server test |
| E27-REQ-15, 16 | 250 operations that all change one item, then nothing; the same with one more item changed in the 150th; a number later than the log's end; an empty log | Three answers, the numbers 100, 200 and 250, more to come after the first two, one operation in all; two; nothing and the latest number; nothing and 0 | Server test; the present tests of parts, with entries whose items are in the store |
| E27-REQ-16 | An operation of over 1 MB, all replaced since | An empty answer with its number, and the next part asked for | Server test |
| E27-REQ-17, 19, INV-3 | More than 100 operations while the page is hidden: a building, a floor and a device added, a wall, a route and a note put on them, then building, floor and device changed at the very end; asked in parts, one of them empty | Nothing of it shown before the last part, then all of it in one step; the wall on its floor, the route and the note at the device; the names of who last changed each | Browser test; unit test of the order |
| E27-REQ-17, 18 | Between two parts: the role goes; no answer; the page is hidden and shown, covered and back, its project left; the taking in fails once; the person saves an item | The role at once; the parts kept and the rest asked from the number reached; nothing taken in once left; the parts taken in with the next good answer; the own save not undone | Unit test of `newsChecks.js`, each new cell of its table |
| E27-REQ-12 to 19, INV-3 | Random operations on a room, checked from random numbers in parts, with more operations between the parts | The last thing said of each item, its values, version, who and when, folded from the parts, is the same as folded from the whole log after that number, and is the store's | Random test beside `project-news-random.test.ts`, with the count of what was left out checked |
| INV-3, INV-1 to 3 of 2.4 | The random runs of two pages and an agent as they are, with parts taken in together | Everything they check today | `news-runs.ts` |
| An own save without an answer | It was made, and a colleague changed the item since; an own addition the same, and one that was deleted since; within one part and over two | Listed as may have been saved and changed since, or as saved and deleted since; the same in both cases; nothing sent | Unit test of the queue |
| E27-REQ-20 | The log before and after checks of every kind | The same entries with their values before and after; `change-log-append-only-sweep.test.mjs` unchanged | Server test; present test |
| E27-REQ-21 | A read-and-draft token reads the project and sends each item of every kind back, each text as its value; then with one text changed; then a text with its source as it was read | Saved, each text's source and reference as before; that one text now the agent's; refused with the value named, as today | Server test |
| E27-REQ-22, 23 | `README.md`, the API description, the manual | Each says what the build does; the places in the Notes are changed | Read; the contract test |

Verify: Have an Editor move a wall while a Viewer has it selected: the Viewer's page says 'Last changed by someone else' with the time, another Editor's the name. Then ask the check's route from number 0 as the Viewer: the reply holds the wall's present place, neither an earlier place nor a deleted item's values, and no name or account ID but the Viewer's own.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-who-made-a-change-and-what-it-was-before/epic-who-made-a-change-and-what-it-was-before.md, sections Requirements, Boundaries and Notes (the decisions and the wording)
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md, sections Requirements and Notes
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-2, FR-68, FR-69, FR-73, FR-74
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 8.5 Connection loss and conflicts, 17.1 What changes in the screens already designed, 18.4 Showing agent actions
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-6, AD-7, AD-12, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. A mistake in the first half shows a person's name to someone who must not see it. The second half has become small: a mistake there leaves an item on a page as it was until a reload, or shows an earlier value; no unsaved edit is touched, and the store still refuses an edit made on an older version.
- Separate review: yes, one `bmad-code-review` by a fresh agent, since it is about who sees what. It is also the review of the whole story. Give it these two questions besides `REVIEW.md`: is there any reply in which a Viewer or a token still finds who made a change; and is there any order of events after which a page lacks an item, or shows an earlier one, that the store holds?
- One check beyond the criteria, as the risk is high: with the running app, an Editor, a Viewer and a token on one project, search every reply that the Viewer's browser and the token received in ten minutes of work for the Editor's name and account ID. Then hide a page, make some 150 changes by a token, show it, and compare page, store and a new opening. Write both into the result file.

**Where it is today**, read in the code on 2026-12-31. Pointers, not a design.

- `server/project-room/changeLog.ts` (`after`) reads the entries and `projectItems.ts` (`ProjectItems.news`) makes `by`; `ProjectRoom.ts` has the operations `readProject`, `readNews` and `changeItems`, all through `admittedOp`, which has the gate's decision (`admission.actor.via`, `admission.membership`). That is the one place through which every reply of a room goes, `item_changed` with its `current` among them (thrown as an `OperationRefusal`). Withhold there, once, and not route by route in `handlers.ts`.
- `membership` is `editor` for every administrator's session and the stored role for a token (`gate.ts`), so an Editor in the sense of the epic is `membership === "editor"` with `via === null`.
- The stored result of an operation (`TokenOperations.run`) keeps its references. Withhold from what is answered, not from what is stored.
- `ref` is a required text in `shared/enteredText.ts` and `by` a required object in `newsOperation`. Both become null where withheld, so that a program can tell "withheld" from "missing". No page code reads `ref`. A file's or a PDF's text has the importing member's account ID as its reference too, so the kind of source does not make it safe.
- The page tells news of a check from what a reading found by whether `by` is there: `tellOfTaken` and the effect on `alignmentUndo` in `App.jsx`, `named` and `who` in `colleagueLines.js`, the rows' `by` in `saveQueue.js`. A bare null would silently drop the line of a deletion, keep "Undo last alignment", and fail in `who`. Give the page a maker of its own for "withheld" at the one place where answers enter (`takeNews` of `projectChanges.js`). What a reading finds stays without a maker, as today.
- `ChangeLog.after` reads the entries and `readNews` answers. The number reached is now that of the last operation sent (`operations.at(-1)?.sequence`); it must be that of the last one read. The versions are asked by kind and identifier: settings and a placement have their floor's identifier, and capacity the project's.
- A part of 100 operations of 100 changes asks for up to 10,000 versions. Count the rows of such a part and of an ordinary check, and write them beside the figures of E04-REQ-42; a check with nothing new must cost what it costs today.
- `newsChecks.js` is the place to keep the parts: it has the number, and its table says what an abandoned or failed request leaves. Extend the table first. The number may move with each part as long as the parts read are kept; `askedAt` is the last part's, as now. The role goes to the page with every part (`heard` in `ProjectPage.jsx`).
- `latestOf` in `intake.js` puts buildings first and floors next; devices come third from now on. An own route whose addition had no answer is judged by whether the page has its devices (`namesMissing` in `saveQueue.js`).
- `withTakenIn` in `itemKinds.js` passes over an item whose floor the page does not have, and the queue then forgets that it was shown. That is the reason for E27-REQ-17.
- E27-REQ-21: `written` in `savedItems.ts` keeps the source of rows and nested texts that are as before, and not that of a plain text; `rename` in `projectItems.ts` never does.

**Tests that change or matter**

- `server-tests/project-news.test.ts`: the first test expects names for a Viewer and for a read-only token, and the change of a wall that is deleted since. Its `entries` helper writes entries of buildings that are not in the store: they are left out from now on. Also `project-change-log`, `project-routes`, `project-changes`, `token-routes`, and any that look for `ref`; `news-runs.ts` takes in part by part.
- `tests/`: `news-checks`, `intake`, `colleague-lines`, `project-page-client`, `change-log-append-only-sweep`.
- Browser: `project-news`, `project-news-changes`, and the others that expect a name on a Viewer's page. Answers made up by helpers (`project-test-helpers.mjs`, `wall-helpers.mjs`) need the new parts of the reply.
- Hold checks off by the method in `TESTING.md`.

**Documents that the builder changes with the build**

- `site-studio/README.md`: "The reply holds each item added or changed …. Each name says where it came from: `agent` with the token's identifier, or `member` with the account's." (section on buildings and floors): the kind of source, and a null reference for a token. The check for changes is not described there for agents: add it, with who is told, that only the present is sent, that an answer may be empty and have more to come, and that an item may stand on a floor or name a device of a later part. The part on what others changed, if it names who.
- The summaries of the routes `project`, `projectNews` and `projectChange` in `shared/routes.ts`, from which the API description is made.
- `docs/user-manual/07-designing.md`: "What you are working on" (the two lines with *name*), "Who changed it" (names are for Editors, "someone else" for a Viewer, "you, in another window" for both), "When you both changed the same item" ("until the page has heard who it was"). `05-projects-settings-and-activity.md`: what a **Viewer** sees, in the paragraph on the two roles. `06-signing-in-and-your-account.md`: what a read-only token is given, if it says so. `09-troubleshooting.md`: the rows "… *name* changed this." and "… *name* deleted this.". Then `COVERAGE.md` and the PDF.
- The product, UX and architecture documents belong to John, Sally and Winston. Add these sentences, dated 2026-12-31 and as the product owner's decision, changing nothing else:
  - PRD FR-68, after what a Viewer can do: "A Viewer is told that something was changed, and not by whom, unless it was by themselves."
  - PRD FR-73, after "A token never grants more than its owner's current role and membership": "A token is not told who made a change."
  - PRD FR-74, after "wherever the actor is shown": "to those who may see it: in a project, its Editors".
  - UX 8.5, "Incoming changes": "A Viewer reads "someone else" in place of the name." The same in 17.1, row "Every record of who did something", for changes to the project, and in 18.4.
  - Architecture AD-6, after the line of 2026-12-30: "It answers only what is still so: each item as it is now, and of a deleted one that it was deleted. The page takes the parts of a long answer in together." AD-7: "Nobody gets an earlier or a deleted value through the check. Who may see the history is settled with the screen that shows it." "Checking access", step 3, and AD-22, "What a token may do": who is told who made a change. "Text from outside" in AD-22 keeps the kind of source.
- `accepted-limits.md`, "Story 2.27", and `deferred-work.md`: written at the refinement; correct them where the build turns out otherwise.
- `AGENTS.md`, "Open items" and "Built so far": the orchestrator's.
