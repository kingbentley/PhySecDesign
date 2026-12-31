---
tracker_id: ""
id: 1
type: story
title: "Only Editors are told who made a change, and only recent changes are answered"
parent: "epic-who-changed-it-is-told-to-editors"
covers: ["E27-REQ-01", "E27-REQ-02", "E27-REQ-03", "E27-REQ-04", "E27-REQ-05", "E27-REQ-06", "E27-REQ-07", "E27-REQ-08", "E27-REQ-09", "E27-REQ-10", "E27-REQ-11", "E27-REQ-12", "E27-REQ-13", "E27-REQ-14", "E27-REQ-15", "E27-REQ-16", "E27-REQ-17", "E27-REQ-18", "E27-REQ-19", "E27-REQ-20", "E27-REQ-21", "E27-REQ-22", "E27-REQ-23", "E27-REQ-24", "E27-REQ-25"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: []
refined: true
hitl: false
risk: high
---

# Only Editors are told who made a change, and only recent changes are answered

## Description

Who changed something, and what the project was before, are no longer handed to everyone who can open it.

**Who.** The server names the maker of a change to a signed-in Editor, and to the person who made it. For a Viewer's page and for every access token it leaves the name, the account ID and the token out, also beside each entered text. The page then says "someone else".

**What was.** The server answers a check only with changes of the last 72 hours. For an older number it says that the number is too old.

**Catching up.** A page that gets that answer reads the project again and takes the reading in as it takes in others' changes, so that nothing the person has not saved is lost.

The product owner decided the first two on 2026-12-31; they overrule two rulings of story 2.4.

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

**Only recent changes**

- **E27-REQ-12 — Three days (parent R26):** The server shall answer no check, whoever asks, with an operation that was applied more than 72 hours before the answer.
- **E27-REQ-13 — Too old (parent R2):** IF an operation that the answer to a check would hold was applied more than 72 hours before, THEN the server shall answer that the number is too old, with the number asked from, the caller's account and role, and no operation.
- **E27-REQ-14 — Nothing since is not too old (parent R2):** WHEN no operation follows the number asked from, the server shall answer the log's latest number and no operation, however long ago the last one was applied.
- **E27-REQ-15 — The log stays (parent R27):** The project's store shall keep every entry of the change log.

**The page reads again**

- **E27-REQ-16 — A new reading (parent R2):** WHEN a check of a page that is shown is answered that its number is too old, the app shall read the project with a request sent after that answer.
- **E27-REQ-17 — Taken in as news (parent R2):** WHEN that reading is answered for the page's account, the app shall take in every item of it in one step, by the rules by which it takes in the news of a check.
- **E27-REQ-18 — Deleted meanwhile (parent R2):** WHEN the reading lacks an item that the page knew, before the reading was sent, to be in the project's store, the app shall treat the item as one that a check says was deleted, whichever version of it the page knows.
- **E27-REQ-19 — Not taken for deleted (parent R27):** IF the reading lacks an item that the page did not know, before the reading was sent, to be in the store, THEN the app shall leave the item as it is.
- **E27-REQ-20 — Going on (parent R2):** WHEN the reading is taken in, the app shall ask the next check from the number that the reading names.
- **E27-REQ-21 — How new the page is (parent R27):** WHEN the reading is taken in, the app shall take the time at which it was sent as the time the page was read (E04-REQ-38).
- **E27-REQ-22 — A reading that fails (parent R2):** IF the reading gets no answer or one that the page cannot take in, THEN the app shall keep its number and do as after a check that ended so (E04-REQ-10 to 12, 14).
- **E27-REQ-23 — Nobody named (parent R27):** WHEN the reading changes or deletes an item that is in use or selected, the app shall say so without saying who did it.

**Written down**

- **E27-REQ-24 — The API (parent R26):** The API description and `README.md` shall say who is told who made a change, that changes older than 72 hours are not answered, and what a program does then.
- **E27-REQ-25 — The manual (parent R26):** The user manual shall say who sees names and who sees "someone else".

The epic says what "who made a change", "Editor" and "too old" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (withheld by the server), INV-2 (nothing of mine lost), INV-3 (no silent gap), INV-4 (true words). INV-1 to INV-5 of version 6 story 2.4 and of 2.3 stay in force.
- Must not change: the change log's table and its one writer; what is stored beside an entered text; the stored result of an operation; the parts of 100 operations or 1 MB; the table of `judge` (`intake.js`) for a check's news; when a check is sent, and that it is no use of the session.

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
| E27-REQ-12, 13, INV-3 | Entries of 4 days, 73 hours, 71 hours and 1 hour ago; asked from before each, by an Editor, a Viewer and a token | Too old with the number asked from, no operation and `isMore` false, for the first two; the operations for the others | Server test with the room's clock |
| E27-REQ-13 | An entry with an earlier time than the one before it, on either side of the limit, first and in the middle of a part; 250 operations of which the 150th is too old | No operation older than the limit in any reply; a part that would hold one is too old | Server test |
| E27-REQ-14 | A project last changed 90 days ago: opened and checked; then one change; a number later than the log's end; an empty log | Nothing and the latest number; that one change; nothing and the latest number; nothing and 0 | Server test |
| E27-REQ-15 | The log before and after checks of every kind | The same entries; the sweep of `change-log-append-only-sweep.test.mjs` passes unchanged | Server test; present test |
| E27-REQ-16, 17, 20, 21 | A page hidden while items of every kind are added, changed and deleted, a building added, a floor renamed, and the log's entries then put 5 days back; the page is shown | The project's present state within 5 seconds, without a reload; one reading; the next check from its number; the selection, focus, map and an open window as they were | Browser test at 1280 and 375 wide |
| E27-REQ-17, INV-2 | The same, with on the page: an edit that waits, one refused, one without an answer (made, and not made), an addition without an answer (arrived, and not), a deletion that waits, one that was taken back, a typed value, a note's open form, an item being dragged, an edit kept since the role was lost, and an open offer of kept edits; each on an item that others changed, deleted and left alone | Each stands afterwards as it does when a check brings the same: same place on the page, same line in the list, same requests sent | The random runs of news with "too old" as one more event, the outcome compared, names apart, with that of a twin that gets the same changes by checks; browser test of the edit that waits, the typed value and the deletion |
| E27-REQ-18, 19, INV-2 | While the reading is out: the page's own addition is saved; an own change is saved of an item that is then deleted by another before the reading is made; a reading for the role was already under way as the check was answered | The addition stays on the page and in the store; the item is gone; a second reading is sent, and only that one is taken in | Unit test of the queue; random runs; server-backed test |
| E27-REQ-18 | An item deleted meanwhile for which the page keeps news of a later version than it shows | Deleted | Unit test |
| E27-REQ-22 | The reading has no answer, is a 503, cannot be read, says "not found", that the session has ended, or names another account; the page is hidden, covered or left while it is out | The lines and waits of a check that ended so; the number not moved, and the next check asked from it again; nothing taken in after a cover or a leaving | Unit test of `newsChecks.js`, each cell of its table |
| E27-REQ-23 | The reading changes the item in use, changes the selected one, deletes the selected one | The three lines without a name, as in the Notes; the floor's properties for the deletion | Unit test of the lines; browser test of the last two |
| E27-REQ-24, 25 | `README.md`, the API description, the manual | Each says what the build does; the places in the Notes are changed | Read; the contract test |

Verify: Have an Editor move a wall while a Viewer has it selected: the Viewer's page says 'Last changed by someone else' with the time, another Editor's the name, and the reply in the Viewer's network list holds neither name nor account ID. Move the log's entries five days back behind an open page with an unsaved edit: the page shows the present project within 5 seconds, and the edit is still listed.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-who-changed-it-is-told-to-editors/epic-who-changed-it-is-told-to-editors.md, sections Requirements, Boundaries and Notes (the decisions and the wording)
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md, sections Requirements and Notes
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-2, FR-68, FR-69, FR-73, FR-74
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 8.5 Connection loss and conflicts, 17.1 What changes in the screens already designed, 18.4 Showing agent actions
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-6, AD-7, AD-12, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. A mistake shows a person's name to someone who must not see it, or takes an unsaved edit or a saved item off a page.
- Separate review: yes, one `bmad-code-review` by a fresh agent, since it is about who sees what. It is also the review of the whole story. Give it these two questions besides `REVIEW.md`: is there any reply in which a Viewer or a token still finds who made a change; and is there any order of events in which the new reading takes something off the page that is the person's or is in the store?
- One check beyond the criteria, as the risk is high: with the running app, an Editor, a Viewer and a token on one project, search every reply that the Viewer's browser and the token received in ten minutes of work for the Editor's name and account ID. Then have the Viewer made an Editor, leave unsaved edits, put the log's entries 5 days back, and compare page, store and a new opening. Write both into the result file.

**Where it is today**, read in the code on 2026-12-31. Pointers, not a design.

- `server/project-room/changeLog.ts` (`after`) reads the entries and `projectItems.ts` (`ProjectItems.news`) makes `by`; `ProjectRoom.ts` has the operations `readProject`, `readNews` and `changeItems`, all through `admittedOp`, which has the gate's decision (`admission.actor.via`, `admission.membership`). That is the one place through which every reply of a room goes, `item_changed` with its `current` among them (thrown as an `OperationRefusal`). Withhold there, once, and not route by route in `handlers.ts`.
- `membership` is `editor` for every administrator's session and the stored role for a token (`gate.ts`), so an Editor in the sense of the epic is `membership === "editor"` with `via === null`.
- The stored result of an operation (`TokenOperations.run`) keeps its references. Withhold from what is answered, not from what is stored.
- `ref` is a required text in `shared/enteredText.ts` and `by` a required object in `newsOperation`. Both become null where withheld, so that a program can tell "withheld" from "missing". No page code reads `ref`. A file's or a PDF's text has the importing member's account ID as its reference too, so the kind of source does not make it safe.
- The page tells news of a check from what a reading found by whether `by` is there: `tellOfTaken` and the effect on `alignmentUndo` in `App.jsx`, `named` and `who` in `colleagueLines.js`, the rows' `by` in `saveQueue.js`. A bare null would silently drop the line of a deletion, keep "Undo last alignment", and fail in `who`. Give the page a maker of its own for "withheld", and another for "a reading, which does not say", at the one place where answers enter (`takeNews` of `projectChanges.js`).
- Wording for a reading, which names nobody: in use, "This was changed while you were working on it. Your input is kept. If you save it, it stays on this page as not saved." and "This was deleted while you were working on it. Your input is kept on this page and cannot be saved."; selected, "This was changed since the page was last up to date." and "‹item› was deleted." A row of the list keeps the wording that a reading gives it today.
- "Too old" in the reply: a flag beside `isMore`, there only when it holds. The reply's schema is strict, so a flag that is always there would stop the checks of every page still open from the build before. The limit is one constant beside `NEWS_MAX`. Take the time from the room's `clock`, which a test replaces.
- `newsChecks.js`: "too old" is a new kind of answer, and its reading is a state like "reading" in the table at its head: no check until it has ended. Extend the table first. Asked while the page is hidden, nothing is read; the check on showing it gets the same answer. An answer after a cover, a sign-in or a sign-out counts for nothing, as an abandoned check's.
- `ProjectPage.jsx`: `readRole` with `anew` waits for a reading that is out and then makes one through `readShared`. The reading may not be one that began before the check was answered (E27-REQ-16): joined, it could lack an item that was saved meanwhile, and the page would take it for deleted. What the page knew to be in the store is taken before the request is sent, for the same reason. Its role goes through `heard` and `said` as now.
- `takeNews` of `saveQueue.js` with `latestOf` and `judge`: every item of the reading is news of its version; one that the page has already is ignored by the table. A deletion found by its absence has no version of its own. The table takes a deletion only at or above the version it knows, and that can rise while the deletion waits, by the answer to an own save made before the deletion. It must be taken all the same (E27-REQ-18), or the page would show a deleted item for good, as no later news of it comes. Settings, placements and capacity are never deleted, and an addition without an answer is not known to be in the store.
- `contents` of the opening are never replaced (`record.project`); the workspace keeps its own project. Do not mount it anew.

**Tests that change or matter**

- `server-tests/project-news.test.ts`: the first test expects names for a Viewer and for a read-only token. Its `entries` helper writes entries of time 1 into the log, which are too old from now on. Also `project-change-log`, `project-routes`, `project-changes`, `token-routes`, `news-runs.ts` with its two random files, and any that look for `ref`.
- `tests/`: `news-checks`, `intake`, `colleague-lines`, `project-page-client`, `change-log-append-only-sweep`.
- Browser: `project-news`, `project-news-changes`, and the others that expect a name on a Viewer's page. Answers made up by helpers (`project-test-helpers.mjs`, `wall-helpers.mjs`) need the new parts of the reply.
- Hold checks off by the method in `TESTING.md`. No test may wait for real hours: put the entries' times back.

**Documents that the builder changes with the build**

- `site-studio/README.md`: "The reply holds each item added or changed …. Each name says where it came from: `agent` with the token's identifier, or `member` with the account's." (section on buildings and floors): the kind of source, and a null reference for a token. The check for changes is not described there for agents: add it, with who is told, the 72 hours and "read the project again". The part on what others changed, if it names who.
- The summaries of the routes `project`, `projectNews` and `projectChange` in `shared/routes.ts`, from which the API description is made.
- `docs/user-manual/07-designing.md`: "What you are working on" (the two lines with *name*), "Who changed it" (names are for Editors, "someone else" for a Viewer, "you, in another window" for both), "When you both changed the same item" ("until the page has heard who it was"), and "Working at the same time": a page left for more than three days loads the project again by itself and keeps what is not saved. `05-projects-settings-and-activity.md`: what a **Viewer** sees, in the paragraph on the two roles. `06-signing-in-and-your-account.md`: what a read-only token is given, if it says so. `09-troubleshooting.md`: the rows "… *name* changed this." and "… *name* deleted this.". Then `COVERAGE.md` and the PDF.
- The product, UX and architecture documents belong to John, Sally and Winston. Add these sentences, dated 2026-12-31 and as the product owner's decision, changing nothing else:
  - PRD FR-68, after what a Viewer can do: "A Viewer is told that something was changed, and not by whom, unless it was by themselves."
  - PRD FR-73, after "A token never grants more than its owner's current role and membership": "A token is not told who made a change."
  - PRD FR-74, after "wherever the actor is shown": "to those who may see it: in a project, its Editors".
  - UX 8.5, "Incoming changes": "A Viewer reads "someone else" in place of the name." The same in 17.1, row "Every record of who did something", for changes to the project, and in 18.4.
  - Architecture AD-6, after the line of 2026-12-30: "It answers no operation older than 72 hours; the page then reads the project again and takes it in as it takes in a check's answer." AD-7: "Nobody gets old entries through the check. Who may see the history is settled with the screen that shows it." "Checking access", step 3, and AD-22, "What a token may do": who is told who made a change. "Text from outside" in AD-22 keeps the kind of source.
- `accepted-limits.md`, "Story 2.27", and `deferred-work.md`: written at the refinement; correct them where the build turns out otherwise.
- `AGENTS.md`, "Open items" and "Built so far": the orchestrator's.
