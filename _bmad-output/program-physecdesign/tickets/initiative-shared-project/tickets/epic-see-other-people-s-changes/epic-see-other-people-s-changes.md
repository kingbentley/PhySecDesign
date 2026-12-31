---
tracker_id: "SCRUM-63"
type: epic
title: "Story 2.4: See other people's changes within seconds"
parent: "initiative-shared-project"
covers: ["R2", "R27"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/cloudflare-limits.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md"]
companions: []
after: []
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
refined: true
status: done
risk: high
---

# Story 2.4: See other people's changes within seconds

## Description

As a designer, I want changes saved by someone else to appear without reloading, so that we work from the same picture.

Version 6 stories 2.1 to 2.3 save every edit, record each in the change log, and keep an edit that could not be saved. An open page still shows the project as it was opened. This story lets the page ask every few seconds what others have saved, shows it, and leaves alone what the person is working on.

## Outcome

We work from the same picture.

## Invariants

- **INV-1 — My input stays:** The app shall not replace, move or drop anything the person at the page has typed, drawn, dragged or edited and not saved because someone else's change arrived.
- **INV-2 — Nothing overwritten:** The app shall send an edit only on the version of the item that the page showed when the edit was made, or on one that the same person's own save made of it since.
- **INV-3 — The same picture:** WHILE an item is neither edited, in use nor being saved on the page, the app shall show it as the project's store had it at the last answer that the page took in.
- **INV-4 — Only for this account, and no use:** The app shall take in an answer only when the server names the page's account in it, and the server shall not count a check as use of the session.
- **INV-5 — True words:** The app shall say who changed an item only from the change log, and shall say when it can no longer keep the page up to date.

INV-1 to INV-5 of version 6 story 2.3 stay in force for unsaved and kept edits.

## Requirements

"Check" means the request that the page makes by itself to ask what has changed. "News" means what its answer says of one item: its values after a change, or that it was deleted, with who did it and when. "In use" means that the person has begun something with the item that is no edit yet: a text typed in one of its fields and not committed, a changed note form, a drag of it or of one of its handles, its shape being drawn again, or an alignment of the floor's drawing being made. "Edit" and "item" are as in version 6 story 2.2, names of buildings and floors included.

**Asking**

- **E04-REQ-01 — Every 3 seconds (parent R2):** WHILE a shared project's page is shown and E04-REQ-05 does not hold, the app shall send a check 3 seconds after the last one ended.
- **E04-REQ-02 — At once (parent R2):** WHEN the page is shown again, gets the focus, has its network back or loses a dialog that covered it, the app shall send a check at once.
- **E04-REQ-03 — One at a time (parent R2):** WHILE a check is under way, the app shall send no second one, however many events ask for it.
- **E04-REQ-04 — What the answer holds (parent R2, R27):** WHEN a member or a member's access token asks what changed after a number of the change log, the server shall answer the number now reached, the caller's account and role, and each later operation in order with who made it, when, and each of its items as the operation left it or as deleted.
- **E04-REQ-05 — Not asked (parent R2):** WHILE the page is hidden, covered by the session-ended or the set-up dialog, covered for another account, or in the middle of a sign-in or a sign-out, the app shall send no check.
- **E04-REQ-06 — Much to tell (parent R2):** IF more than 100 operations or about 1 MB of them follow the number asked from, THEN the server shall answer the earliest of them and say that there are more, and the app shall ask for the next at once.
- **E04-REQ-07 — No use of the session (parent R2):** The server shall leave a session's last use, and so its end, as it was when it answers a check, whatever the page sent it for.
- **E04-REQ-08 — Whose answer it is (parent R27):** The server shall name the account it answers in every reading of a project, every check, and every refusal for a deactivated account; the app shall take an answer that names another account as none and read its session.
- **E04-REQ-09 — The role (parent R2):** WHEN a check answers another role than the page has, the app shall let the person edit, or only view, from then on, by the rules of version 6 story 2.3 for edits that lost their access.
- **E04-REQ-10 — No longer a member (parent R2):** WHEN a check is answered that the person has no such project, the app shall keep the project on the page as view only, say that it is not kept up to date, and check every 30 seconds until the person has access again.
- **E04-REQ-11 — Session ended (parent R2):** WHEN a check is answered that the session has ended, the app shall stop checking and show the session-ended dialog.
- **E04-REQ-12 — No answer (parent R2):** WHEN a check gets no answer, the app shall say that the page is not connected, to a Viewer in words of their own, and check again after 2, 5, 15 and then every 30 seconds, or at once by E04-REQ-02.
- **E04-REQ-13 — Reading is not sending (parent R27):** The app shall send no refused, stopped or marked edit because a check was made or answered.
- **E04-REQ-14 — Answers it cannot use (parent R2):** IF four checks in a row are answered with something the page cannot read, THEN the app shall say that other people's changes cannot be loaded and that a reload shows the latest, until a check succeeds.

**Taking in**

- **E04-REQ-15 — Seen within 5 seconds (parent R2):** WHEN a change of any kind of item is saved in one browser, another browser that shows the project shall show it within 5 seconds, without a reload.
- **E04-REQ-16 — New and deleted items (parent R2):** WHEN news is of an item that the page does not have, or that an item was deleted, the app shall add the item to the end of its list, or take it away.
- **E04-REQ-17 — After an absence (parent R2):** WHEN a page was hidden or without a network, or a member opens the project after being away, the app shall show the project's present saved state, however many changes were made meanwhile.
- **E04-REQ-18 — Once and in order (parent R2):** IF news is of a version that the page already knows or has gone past, THEN the app shall ignore it.
- **E04-REQ-19 — Being saved (parent R27):** WHILE a request of the page for the item is on its way or is being looked for in the project, the app shall keep the news and judge it after that answer.
- **E04-REQ-20 — Sent without an answer (parent R27):** WHEN news is of an item whose save had no answer, the app shall decide from it, as from a reading of the project, whether that save was made.
- **E04-REQ-21 — Not saved yet (parent R27):** WHEN news is of an item with an edit that waits, was refused or lost its access, the app shall keep the person's value on the page, mark it "not saved" with the reason that the item was changed or deleted, and send nothing more of it.
- **E04-REQ-22 — The same value (parent R27):** WHEN the news makes the item just as the person's unsaved edit has it, the app shall take the edit as saved.
- **E04-REQ-23 — An own addition that arrives late (parent R27):** WHEN news shows an item whose addition the page had no answer for or was refused, the app shall count it as saved, and show it again where the person has deleted it since.
- **E04-REQ-24 — In use (parent R27):** WHILE an item is in use, the app shall keep the news of it back.
- **E04-REQ-25 — No longer in use (parent R27):** WHEN the use ends, the app shall show the news if nothing was edited, and treat the edit by E04-REQ-21 if something was.
- **E04-REQ-26 — Numbers of devices (parent R2):** WHEN news brings a device, the app shall show it under the server's label and give a provisional number that is now taken another one.
- **E04-REQ-27 — A drawing's place (parent R2):** WHEN news moves a floor's drawing, the app shall keep the drawing's image if the placement still names its file, and otherwise say that the drawing is missing.
- **E04-REQ-28 — Nothing else moves (parent R27):** WHEN news is taken in, the app shall leave the floor shown, the map's place and zoom, the selection of an item still there, the focus, an open window, and every item the news is not of, as they were.

**While I work, and being told**

- **E04-REQ-29 — Every way of working (parent R27):** WHILE a person types, uses a slider, fills in a note, drags with a mouse or a finger, draws, or aligns a drawing, incoming changes shall neither end that nor change what is typed or drawn.
- **E04-REQ-30 — Told while I work on it (parent R27):** WHEN news of an item in use is kept back, the app shall say at the item who changed or deleted it, for as long as that news waits.
- **E04-REQ-31 — Told of what I have selected (parent R27):** WHEN news changes the selected item, the app shall say at the item who changed it and at what time, until another item is chosen or the person edits it.
- **E04-REQ-32 — Deleted while selected (parent R27):** WHEN news deletes the selected item, the app shall show the floor's properties and say which item was deleted and by whom.
- **E04-REQ-33 — Who it was (parent R27):** The app shall name a person by their name at the time of the change, an agent by its token's name and its owner's, and the page's own account as "you, in another window".
- **E04-REQ-34 — In the list (parent R27):** WHERE the page knows who changed or deleted the item of an unsaved edit, the list of unsaved edits shall name them in place of "someone else".
- **E04-REQ-35 — Said once (parent R2):** WHEN the app says one of these, a screen reader shall announce it once, also under an open window, and not again for later changes while the line stands.
- **E04-REQ-36 — A number that looks the same (parent R27):** WHEN news changes a value by less than its field shows, the app shall send the person's next committed text of that field, also when it is the text they sent before.
- **E04-REQ-37 — Undo of an alignment (parent R27):** WHEN news changes a drawing's placement, the app shall take away "Undo last alignment" for that floor.

**Kept edits, the record and the figures**

- **E04-REQ-38 — Judged by the present (parent R27):** WHEN a person chooses "Put back", the app shall judge each kept edit by what the page last took in or keeps back, and take the time that check was sent as the time the page was read.
- **E04-REQ-39 — An open offer (parent R27):** WHILE the panel of kept edits is open after "Put back", the app shall work out its reasons again whenever news is taken in.
- **E04-REQ-40 — The record cannot be altered (parent R27):** The project's store shall have no statement that changes or removes a change-log entry, and the server no route that does.
- **E04-REQ-41 — One entry for each operation (parent R27):** WHEN an operation is applied, the project's store shall add one change-log entry with the actor's account and name at that time, the session, the time, and the values before and after.
- **E04-REQ-42 — Measured (parent R2):** WHEN one browser saves an item on the locally run server, the other shall show it within 5 seconds in 20 of 20 trials, with the times, and the requests and rows of a check, recorded.
- **E04-REQ-43 — Manual (parent R2):** The user manual shall say that others' changes appear by themselves, what happens to an item someone is working on, and when the page is not kept up to date.

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | The page hears of a changed access or session within seconds | E04-REQ-01 to 14 | INV-4, INV-5 |
| 2 | A colleague's changes appear and never replace an edit | E04-REQ-15 to 28 | INV-1 to INV-4 |
| 3 | What I am working on stays, and I am told who changed it | E04-REQ-29 to 37 | INV-1, INV-2, INV-5 |
| 4 | Kept edits and the change log agree with what the page shows | E04-REQ-38 to 43 | INV-2, INV-3, INV-5 |

## Source criteria

As a designer, I want changes saved by someone else to appear without reloading, so that we work from the same picture.

Covers: FR-2, FR-69, AD-6, AD-7.

**Core behaviour**
- With two browsers on one project, a change saved in one is shown in the other within 5 seconds, without a reload.
- A tab that regains focus checks for changes at once.
- Each accepted operation adds one change-log entry with the actor's account and name at that time, the session, the time, and the values before and after.
- A member who opens the project after being away sees the current saved state, however many changes were made meanwhile.
**Refusals and edge cases**
- While a form is being filled in or an item is being dragged, an incoming change to that item does not replace the local input.
- The user is told that the item was updated and by whom.
- A hidden tab does not check for changes.
- The automatic check for changes, including the one made when a tab regains focus, does not extend the session.
- When the session ends, the page stops checking for changes and shows the sign-in prompt of story 1.6.
- A change-log entry cannot be edited or removed through any route.
**Access and restore**
- A revision restore adds entries to the change log and removes none.

**What is there already, and where the rest is met.** Read in the code and the tests on 2026-12-29; no test was run.

| Criterion | Today | Left to do |
| --- | --- | --- |
| Shown in the other browser within 5 seconds | Not there. The page reads the project at its opening, after a dialog that covered it, and for its own open requests; a later reading "goes nowhere" but for the role (`SharedWorkspace` in `App.jsx`) | E04-REQ-01 to 06, 15 to 28 |
| Focus checks at once | Only while edits are marked for lost access (E03-REQ-39) | E04-REQ-02 |
| One log entry with account, name then, session, time, before and after | Built by story 2.1 for buildings and floors and 2.2 for the rest (`changeLog.ts`, `ProjectRoom.ts`). Tested by `project-change-log.test.ts` "holds who, their name then, …" and `project-changes.test.ts` (one entry for a repeat, none for a refusal) | None but keeping it: E04-REQ-41 |
| The present state after an absence | Built for an opening: the whole project is read | For an open page: E04-REQ-06, 17 |
| Local input is not replaced; told by whom | The queue already keeps a reading's values from an item in use (`isInUse`), for its own open requests alone. Nobody is named | E04-REQ-24, 25, 29 to 35 |
| A hidden tab does not check | Nothing checks yet | E04-REQ-05 |
| The check does not extend the session | A GET records no use (`session-use-routes.test.ts`) | A test of the new route: E04-REQ-07 |
| Ended session: stops, and the sign-in prompt | The dialog is built (stories 1.6, 2.3) | E04-REQ-11 |
| No route edits or removes an entry | True: `changeLog.ts` only inserts, and no route reaches the table. No test holds it; the sweep there is covers the installation's activity log only | E04-REQ-40 |
| A revision restore adds entries and removes none | A shared project has no revisions, so nothing restores. What a restore may do goes through the one writer | E04-REQ-40; the restore itself is story 4.2's (`deferred-work.md`) |

## Done when

- With two people in one project at 1280 and 375 wide, a new, a changed and a deleted item of every kind that can be made, changed or deleted, a new building and a new name of a floor appear on the other page within 5 seconds, without a reload.
- Whatever one person is typing, dragging, drawing or aligning when the other changes the same item is still there afterwards, the page says who changed it, and neither person's value is lost: the saved one is in the store, the other on the page, marked and to be copied.
- A page that is hidden, or covered by a dialog or for another account, sends no check; one left open and untouched is signed out at the same time as before.
- A person made a Viewer, made an Editor, removed or signed out sees that within 5 seconds without pressing anything.
- Every entry of `deferred-work.md` that version 6 story 2.4 owned is closed or has another owner.
- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- Non-goal: showing both values side by side and choosing between them (story 2.5). Until then an edit whose item was changed stays on the page, is listed with who changed it, can be copied, and is never sent; a reload shows the saved value and loses the edit after the browser has asked. This is what story 2.2 does today after a refusal (E01-REQ-57); it now comes some seconds earlier.
- Non-goal: a push channel, showing who else is there, or another person's cursor.
- Non-goal: a list of past changes. Nothing on the page shows the change log.
- Non-goal: deleting a building, a floor (2.6), a device (2.10) or a note (2.16), so nobody's deletion of one arrives. Those stories say what the page does when it is the floor shown.
- Non-goal: undo and redo in a shared project (2.18). There is none, so another person's change meets no undo list but "Undo last alignment" (E04-REQ-37).
- Non-goal: reading one floor at a time (2.6), the drawing's image (2.8, 2.9), photos (2.17), revisions (4.1, 4.2), an archived (6.16) or a restored project (8.5).
- Must not change: how an edit is sent and refused, and on which version (2.2); what is kept for another account and in which form (2.3); the one writer of the change log; the package with no server.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R2, R27
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.4: See other people's changes within seconds"; stories 2.5, 2.6, 2.18 and 4.2 for the boundary
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-2, FR-21, FR-69, NFR-2
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 5.1 Project frame (S-01), 6 The status language, 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-2, AD-5, AD-6, AD-7, AD-12; K8
- limits — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/cloudflare-limits.md, rows Workers Paid and Durable Objects Paid
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md and _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md, sections Requirements and Notes
- deferred — _bmad-output/program-physecdesign/deferred-work.md, the twelve entries of 2026-12-26 to 2026-12-29 owned by version 6 story 2.4; _bmad-output/program-physecdesign/accepted-limits.md, "Story 2.3: Keep unsaved edits", rows 1, 12 and 13

## Notes

Every decision below is of 2026-12-29 and is Claude's, accepted on the product owner's instruction to decide and record without asking. The product owner can overrule any of them.

- Decision: refined on the settled path. The criteria, UX 8.5, AD-6 and AD-7 say what happens; no epic PRD, UX or architecture is written.
- Decision: there is no prerequisite. No open fix story, no other story and no missing server capability has to come first. The change log has a rising number for each entry and holds each item before and after, with who and when, so the answer to a check can be made from it with no new table, column or data format.

**Asking**

- Decision: a check asks a route of its own what came after the number the page has, and gets the change log's entries from there. Reading the whole project each time was weighed: it needs no new route, but costs a row for each item every 3 seconds, sends about half a megabyte for 1,000 items at every change, and does not say who made it. Asking "has anything changed?" and then reading the whole was weighed too, and fails for the same two reasons.
- Decision: the answer has a limit of 100 operations or about 1 MB, whichever comes first, and always at least one operation. The page asks again at once for the rest. So there is one way in for news however long the page was away, and no second one by a whole reading. Each part is a state that the project really had. Cost: a page that is 1,000 operations behind makes 10 requests.
- Decision: the project's reading at the opening answers the number it was made at, in the same step of the store, so that nothing falls between the opening and the first check.
- Decision: 3 seconds from the end of one check to the next (AD-6). With a request each way that keeps a change within 5 seconds of its saving. No longer wait for a project in which nothing happens: a page nobody uses is signed out by the session's own end, and then stops.
- Decision: cost. A check is one request to the Worker and two to Durable Objects, the installation's and the project's. A page shown for an hour makes about 1,200 checks, more where it comes back into view or an answer has more parts, as both check at once. Estimated for two people, 6 hours a day on 21 days: about 302,000 Worker requests of the 10 million included, and about 605,000 Durable Object requests of the 1 million included; a fourth such person passes that million, at 0.15 US dollars for each further million (`cloudflare-limits.md`). By reading the code a check with nothing new reads about 10 rows, and one with news a row more for each operation. Story 4 counts them. Not known: `cloudflare-limits.md` has no figure for rows or for the time an object is kept awake, and the check keeps two awake while a page is shown; story 4 looks them up.
- Decision: "the project's reply names its account" is not enough for row 1 of story 2.3's accepted limits, though the entry says so. A deactivated account gets a refusal, `access_changed`, not the reply, and that names nobody. So that refusal names the account too, when the gate gives it for a session that a deactivation ended. Whoever holds that session's cookie is that account, so it tells nothing new. This settles rows 1 and 13.
- Decision: the page reads the project in one request then. "Project not found" still has the session read after it, as that refusal cannot tell whose answer it is; it is rare.
- Decision: the names of the people who changed something are shown to every member, Viewers and read-only tokens included, with the account's identifier but never the email. FR-69 attributes edits, UX 8.5 names who saved, and the identifier is in every saved text already (`ref`). To be overruled now rather than later: tokens and pages come to rely on it. **Overruled on 2026-12-31 by the product owner:** only Editors of the project are told who changed something; story 2.27 builds it, before story 2.5.
- Decision: a removed member's page stays, as ruled in stories 2.1 and 2.3, and now says that it is not kept up to date. It asks every 30 seconds, not every 3.
- Decision: a Viewer now hears of a lost connection, though story 2.3 ruled that one with no entries does not. A page that others' changes no longer reach must not look up to date.
- Decision: a check is no part of "going on". Today every new reading of the project has the queue go on. From story 1 on it goes on only when told to: after the session is the person's again, when the role is back, with an edit, "Save again", or a wait that ran out.
- Decision (2026-12-31, after the review of the whole story; Claude, accepted on the product owner's instruction; the product owner may overrule it): every member of the project, a Viewer among them, and a member's read-only token may read the project's whole change history through the check's route (`since=0`): each operation with who made it, people since removed included, and values changed or deleted since. Sources: PRD FR-68, "A Viewer can open and search the project", and FR-2, the same persisted project according to membership; FR-73, a token grants no more than its owner's role and membership; architecture AD-7, the change log is history and feed, and "Checking access", a Viewer may read and search, with AD-22, a read-only token may use read routes. A reviewer link reads one fixed revision only and cannot call this route. None of these documents says that a member or a token must not read the history. FR-68 also keeps the complete portable backup, which holds history, from a Viewer: the route gives no files and no backup. Cost: what a member deleted or corrected can still be asked for by every later member. **Overruled on 2026-12-31 by the product owner:** nobody gets the whole history through the check's route. By story 2.27 it answers only what is still so, and no earlier or deleted value. The log itself stays stored.

**Taking in**

- Decision: the version of an item says whether news is new; no number is added to a save's reply. Versions only rise, identifiers are never used twice, and checks come one at a time.
- Decision: an item with an unsent edit is never merged with news, also when the two touch different values. INV-2, UX 8.5 ("Nothing is merged silently") and the store's own check, which is by item, say so. Cost: a colleague who moves a camera while its name is being typed leaves that name unsaved until story 2.5 or a reload.
- Decision: such an edit keeps the news beside it (values, version, who, when), and later news takes its place. Story 2.5 shows it; the kept form of an entry in the browser is not changed.
- Decision: news of an item in use waits whole, not value by value. Selecting an item, or having the focus in a field with nothing typed, is no use: the new value is shown at once and the next key goes on from it.
- Decision: the name of a building or a floor is shown at once also while its form is open, as story 2.3 ruled: the form holds its own text and refuses the next Save once (E03-REQ-43).
- Decision: an item that a person deleted while its addition had no answer, and which arrives after all, comes back to the page and is said to have been saved after all. The store has it, and the header must not say Saved over a page without it (row 12 of story 2.3's accepted limits). A person deletes it again if it is not wanted.
- Decision: new items go to the end of their list. After a reload the order is the store's, which may differ where two people added at once. Accepted.

**Being told**

- Decision: the page tells of a change only where it touches what the person is at: the item in use or selected, or one with an unsaved edit. Everything else just appears. A message for each of a colleague's edits would cover the map all day.
- Decision: where. In the item's properties, under its heading, as a notice. Where these are not on the screen, as on a phone with the panel closed or while a shape is drawn, the page's short message at the top says it, for its 4.5 seconds; the notice is there when the panel is opened, if it still holds.
- Decision: wording, for the product owner to change at will. In use: "‹name› changed this while you were working on it. Your input is kept. If you save it, it stays on this page as not saved." In use and deleted: "‹name› deleted this while you were working on it. Your input is kept on this page and cannot be saved." Selected: "Last changed by ‹name›, ‹time›." (Claude, accepted on the product owner's instruction, 2026-12-31; before, "Changed by ...": several people's changes can come in one answer, as after a hidden page, and the line names the last of them only.) Deleted: "‹item› was deleted by ‹name›." An agent: "‹token name›, an agent of ‹owner›". The own account: "you, in another window". An own item that arrived late: "‹item› was saved after all and is shown again." In the list: "not saved: ‹name› changed this. Reload the page to see the latest. Reloading loses your edit." and "not saved: ‹name› deleted this.". A Viewer without a connection: "Not connected. Changes other people make are not shown until you are back online." Unreadable answers: "Other people's changes cannot be loaded at the moment. Reload the page to see the latest." No longer a member: "You no longer have access to this project. What you see here is not kept up to date."

**Slicing**

- Decision: four stories in one lane and one pull request. All change `App.jsx`, `ProjectPage.jsx` or `src/sync/`. The intake (2) is the riskiest and comes as early as it can: it needs the check, and the check must first know whose answer it has, when to be silent, and that it does not set a stopped queue going (1). Telling (3) needs who and what from the intake. Story 1 is no layer: it makes a changed role, a removal and an ended session show by themselves.
- Decision: one large second story rather than two by kinds of item. The number the page has moves on for all kinds at once, so a story that took in walls and passed over floors would lose the floors' news.
- Decision: separate reviews of stories 1, 2 and 3, each with its reason in its Notes; none of story 4 beyond the review of the whole story, as the store's version check holds whatever "Put back" judges.
- Decision: the check and the intake are each a module without React with a table of states and events at its head and random runs with checked counts from the start (`TESTING.md`, "Random runs").
- Where each deferred entry goes. Typed number: 3. Two exceptions to the save status: 2. Others' changes left from 2.2: the account 1, items not looked at, items only the store has and placements 2, the undo of an alignment 3. What the check learns first: 1, the open offer 4. Buildings, floors and names: 2. `known` of the queue: 2, used by 4. Resuming at every reading: 1. One way in: 2. `openedAt`: 4. Two requests, and the account: 1. One shared reading: 1. A covered page: 1. None moves to another story.
- What stories 2.5, 2.6, 2.10, 2.18, 4.2 and 8.5 must know is in `deferred-work.md`, "Deferred from: story 2.4, its refinement".
- Left from the pull request of story 2.3 for this branch, and in no story here: `lateSignOut` in `browser-tests/another-account.spec.mjs`, and the note in story 2.3's retrospective that its checks were green (the orchestrator's handover of 2026-12-29).
- Not checked by a separate agent: the refining agent had no other to send. It went through the set and dependency checks itself, and `tickets.py trace` reports no gap.
