---
tracker_id: "SCRUM-85"
type: epic
title: "Story 2.6: Buildings and floors on the server, with guarded deletion"
parent: "initiative-shared-project"
covers: ["R1", "R24"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/cloudflare-limits.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md"]
companions: []
after: []
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
refined: true
risk: high
---

# Story 2.6: Buildings and floors on the server, with guarded deletion

## Description

As a designer, I want buildings and floors kept as separate records, so that each floor's content stays independent and nothing referenced can be deleted by accident.

Buildings and floors are records on the server since version 6 story 2.1, and every other item names its floor since 2.2. Two things are missing. The page reads the whole project at once, which a full project may make too large to open. And nobody can delete a building or a floor. This story reads each floor by itself, when it is first opened, and lets an empty floor or building be deleted, with what stands in the way listed.

## Outcome

Each floor's content stays independent and nothing referenced can be deleted by accident.

## Invariants

- **INV-1 — Not loaded is not empty:** The app shall never show, count, export, compare, judge or send a floor that is not loaded as one that holds nothing.
- **INV-2 — Each on its own floor:** The app shall show and change an item only on the floor that the project's store has it on.
- **INV-3 — Nothing unsaved goes unseen:** The app shall keep everything that a person has not saved on the page, listed and to be copied, until they let it go or it is saved, whatever becomes of its floor.
- **INV-4 — Deleted only on purpose and only empty:** The project's store shall delete a building or a floor only by a request that names it, and only when nothing that the request leaves there uses it.
- **INV-5 — No more told than before:** The server shall tell nobody through a reading, a check or a refusal more of who did what, or of earlier and deleted values, than version 6 story 2.27 allows.

The invariants of version 6 stories 2.3, 2.4, 2.5 and 2.27 stay in force.

## Requirements

A floor is "loaded" when the page has all that the project holds of it, and "not loaded" when it has the floor's name and building alone. "Reading" means asking the server for the content of a floor. "Check", "news", "in use", "begun", "edit" and "item" are as in version 6 story 2.4, "kept edit" as in 2.3, "Conflict" as in 2.5. "Unsaved" includes what is in Conflict. 10 MB is 10,000,000 bytes of the values as they are stored.

**Each floor is read by itself**

- **E06-REQ-01 — One floor in a reading (parent R1):** WHEN a member or a member's access token reads a project, the server shall answer its buildings, its floors with the number of devices on each, its items that stand on no floor, and the content of one floor: the one asked for, or the first.
- **E06-REQ-02 — Which floor, and as of when (parent R1):** The server shall name the floor whose content it answers, and read all of an answer and the change log's number in one step of the project's store.
- **E06-REQ-03 — A floor that is not there (parent R1):** IF the floor asked for is not in the project, THEN the server shall answer the project without the content of any floor.
- **E06-REQ-04 — As every reading (parent R1):** The server shall answer a reading of a floor by the rules for access, for who is told who entered a text, and for the use of a session that hold for a reading of the project.
- **E06-REQ-05 — The most that a floor holds (parent R1):** IF a change would leave a floor's items taking more than 10 MB of the store and more than before the change, THEN the server shall refuse it.
- **E06-REQ-06 — One after another (parent R1):** WHEN the app needs the content of several floors, the app shall read one floor at a time and say how many it has read.
- **E06-REQ-07 — Whole, or not at all (parent R1):** The app shall use the content of a floor only from an answer that came whole, names the floor asked for and the page's account, and holds no item of another floor.
- **E06-REQ-08 — Looking for a lost save (parent R1):** WHEN the app looks in the project for what became of a save without an answer, the app shall read the floor of that item, and shall take no item for missing on a floor that it did not read.
- **E06-REQ-09 — Measured (parent R1):** WHEN a floor that holds 10 MB is read on the locally run server, the reading shall succeed, with its size, its time and the rows read recorded.

**One floor at a time on the page**

- **E06-REQ-10 — Opened with one floor (parent R1):** WHEN a person opens a project, the app shall read the list of buildings and floors and the content of the floor that it shows, and of no other.
- **E06-REQ-11 — Read when first opened (parent R1):** WHEN a person chooses a floor that is not loaded, the app shall read it and show it once its content is there.
- **E06-REQ-12 — The floor shown stays (parent R1):** WHILE the chosen floor is being read, the app shall keep the floor shown as it is, and say at the chosen floor and above the map which floor is being opened.
- **E06-REQ-13 — Not taken away (parent R1):** IF the person has begun something on the floor shown since they chose another, THEN the app shall not change the floor when the other is loaded, and say that it can be opened.
- **E06-REQ-14 — The last choice counts (parent R1):** WHEN a person chooses another floor while one is being read for an earlier choice, the app shall read and open only the one chosen last.
- **E06-REQ-15 — Kept (parent R1):** The app shall keep the content of a loaded floor for as long as the page is open.
- **E06-REQ-16 — Not loaded is said (parent R1):** WHILE a floor is not loaded, the app shall say so at the floor, and say nothing of its drawing, walls or obstructions there.
- **E06-REQ-17 — How many devices (parent R1):** WHILE a floor is not loaded, the app shall show the number of its devices only as long as no news of a device on it has come since the server told that number.
- **E06-REQ-18 — What needs every floor (parent R1):** WHEN a person opens the project schedule, the bill of materials or the capacity plan, or makes a report of all floors or a project file, the app shall first read every floor that is not loaded, and show or make nothing of it before all are there.
- **E06-REQ-19 — One request at a time (parent R1):** The app shall have either a check or a reading of a floor for the page under way, and never both.
- **E06-REQ-20 — News for a floor that is not loaded (parent R1):** WHEN news is of an item on a floor that is not loaded, the app shall put nothing of it on the page, and the floor shall stay not loaded.
- **E06-REQ-21 — News after a reading (parent R1):** WHEN a floor's content was taken in, the app shall go on asking for changes from the number that it had before that reading.
- **E06-REQ-22 — Nothing edited by loading (parent R1):** WHEN the app takes a floor's content in, the app shall show it in the same step, and count none of it as an edit or a deletion.
- **E06-REQ-23 — A new floor (parent R1):** WHEN news tells of a floor that the page does not have, the app shall show it as loaded, with what the same answer holds of it.
- **E06-REQ-24 — Who is asked for (parent R1):** WHEN the answer to a reading of a floor says that the role, the membership, the session or the account is another, the app shall do as after a check that says so.
- **E06-REQ-25 — No answer (parent R1):** WHEN a reading of a floor gets no answer, the app shall keep the floor as not loaded, say that the page is not connected, and read it again after the waits of a check.
- **E06-REQ-26 — An answer it cannot use (parent R1):** IF four readings of one floor in a row are answered with something the page cannot use, THEN the app shall stop reading it, and say at what was waiting for it that the floor cannot be loaded.
- **E06-REQ-27 — Kept edits on other floors (parent R1):** WHEN a person chooses "Put back", the app shall first read the floors of those kept edits that are in the project and not loaded, and judge no edit whose floor is not loaded.
- **E06-REQ-28 — A number that is a guess (parent R1):** WHERE a new device has no number from the server yet, the app shall work its guess out from the devices that it knows, mark it provisional, and show the server's number once it has come.
- **E06-REQ-29 — Each floor its own (parent R1):** WHEN a person goes from one floor to another, the app shall show that floor's own drawing placement, devices, routes, obstructions, zones, notes, analysis settings and results, and none of another floor.
- **E06-REQ-30 — Without a server (parent R1):** WHERE the app runs without a server, the app shall have every floor loaded from the start, and work as before.

**Deletion, and the page of someone else**

- **E06-REQ-31 — An empty floor (parent R24):** WHEN an Editor or a token that may change the project deletes a floor that holds no device, route, wall, obstruction, zone or note, the project's store shall delete the floor with the place of its drawing and its analysis settings, in one step with one change-log entry.
- **E06-REQ-32 — A floor that is used (parent R24):** IF a floor that is to be deleted holds any device, route, wall, obstruction, zone or note, THEN the project's store shall refuse, and answer how many of each kind it holds and the first 20 of them by kind, identifier and name.
- **E06-REQ-33 — A building with floors (parent R24):** IF a building that is to be deleted has a floor, THEN the project's store shall refuse, and answer how many it has and the first 20 by identifier and name.
- **E06-REQ-34 — A building without floors (parent R24):** WHEN an Editor or a token that may change the project deletes a building that has no floor, the project's store shall delete it.
- **E06-REQ-35 — The last one (parent R24):** IF an operation would leave the project without a floor or without a building, THEN the project's store shall refuse it with that reason, whatever the last one holds.
- **E06-REQ-36 — Judged by the store (parent R24):** The project's store shall judge a deletion by what the whole operation leaves in the project at that moment, and never by what a page showed.
- **E06-REQ-37 — Whole or not at all (parent R24):** IF a deletion is refused, THEN the project's store shall leave every record as it was.
- **E06-REQ-38 — Never used again (parent R1):** The project's store shall keep the identifier of every deleted building and floor, and refuse to use it for a new item.
- **E06-REQ-39 — Sent twice (parent R24):** WHEN the same deletion is sent again with its operation identifier, the project's store shall answer its first result.
- **E06-REQ-40 — Too late for the floor (parent R24):** IF an item is added to a floor, or a floor to a building, that has been deleted, THEN the project's store shall refuse it, and the app shall keep it on the page as Unsaved with the reason that its floor or building was deleted.
- **E06-REQ-41 — Who is told (parent R24):** The server shall tell who deleted a building or a floor to signed-in Editors, and to the signed-in person who deleted it, also as a Viewer, and to no one else, and shall send with a check no name of a deleted one.
- **E06-REQ-42 — Goes from the page (parent R1):** WHEN news tells that a floor or a building was deleted, and the page neither shows it nor holds anything unsaved or begun on it, the app shall take it from the page.
- **E06-REQ-43 — Stays while it is needed (parent R1):** WHILE a deleted floor is shown, or the page holds something unsaved or begun on it or in its building, the app shall keep the floor and its building on the page, mark them Deleted, and say who deleted them as far as it is told.
- **E06-REQ-44 — Nothing dropped (parent R1):** The app shall drop no unsaved edit, no addition not yet sent, no open form, no drag and no drawing because its floor or building was deleted.
- **E06-REQ-45 — No part of the project (parent R1):** WHILE a deleted floor stays on the page, the app shall leave it out of every count, schedule, bill of materials, capacity plan, report and project file.
- **E06-REQ-46 — A way out (parent R1):** WHILE a deleted floor or building holds something unsaved, the app shall offer a list of it with Copy, and "Let it all go".
- **E06-REQ-47 — Leaves afterwards (parent R1):** WHEN nothing unsaved or begun is left on a deleted floor and another floor is shown, the app shall take the deleted floor from the page.
- **E06-REQ-48 — Deleted while it is opened (parent R1):** IF the floor that a person chose is found deleted before it is shown, THEN the app shall keep the floor shown and say that the other was deleted.
- **E06-REQ-49 — Its name is free (parent R1):** WHEN a building or a floor is known to be deleted, the app shall let its name be used for another.

**A person deletes**

- **E06-REQ-50 — Offered to an Editor (parent R24):** WHILE a person who may edit manages the list of buildings and floors, the app shall offer to delete each, and ask once more before it sends the deletion.
- **E06-REQ-51 — The last one is said (parent R24):** WHILE the project has one floor or one building, the app shall say at its Delete control why it cannot be deleted, and send nothing.
- **E06-REQ-52 — Nothing unsaved on it (parent R24):** IF the page holds something unsaved or begun on the floor or in the building, THEN the app shall not send its deletion, and say what to finish first.
- **E06-REQ-53 — Only once it is done (parent R24):** The app shall keep a floor or a building as it is until the server has answered that it was deleted.
- **E06-REQ-54 — What stands in the way (parent R24):** WHEN a deletion is refused because of what is there, the app shall show how many of each kind there are, the names it was given and how many more there are.
- **E06-REQ-55 — Not known yet (parent R24):** WHEN a deletion gets no answer, the app shall send the same request again until it is answered, and say that it is not known whether the floor or building was deleted.
- **E06-REQ-56 — Already gone (parent R24):** WHEN the answer is that the floor or building is no longer there, the app shall say that it was deleted already.
- **E06-REQ-57 — Afterwards (parent R1):** WHEN a person has deleted the floor that is shown, the app shall open the next floor in the list, or else the one before it, by E06-REQ-11.
- **E06-REQ-58 — Focus and announcement (parent R24):** WHEN a deletion has ended, the app shall say once what became of it, and move the focus to the control that the list has in its place.
- **E06-REQ-59 — Both widths, by keyboard (parent R24):** The app shall let a person delete, cancel and read a refusal with the keyboard alone, at 1280 and at 375 wide, without scrolling sideways.
- **E06-REQ-60 — A revision deletes nothing (parent R1):** WHEN a person restores a named revision, the app shall delete no building or floor and rename none.

**Unsaved work on a deleted floor, and the whole**

- **E06-REQ-61 — Added again (parent R1):** WHERE a deleted floor holds unsaved work, the app shall offer an Editor to add it again as a new floor with its name, its drawing's place, its analysis settings and every item that the page has on it, each under a new identifier.
- **E06-REQ-62 — Its building is gone too (parent R1):** WHERE the building of that floor was deleted too, the app shall add the floor in the building of that name, or else in a new one with that name.
- **E06-REQ-63 — The floor first (parent R1):** WHILE the store does not have a floor, the app shall hold back every addition on it, and say what it waits for.
- **E06-REQ-64 — All of it, or the old (parent R1):** WHEN a floor is added again, the app shall let the deleted one go only in the step in which the new one is on the page with everything.
- **E06-REQ-65 — If the new floor is refused (parent R1):** IF the server refuses the new floor or an item on it, THEN the app shall keep it on the page as Unsaved with the reason.
- **E06-REQ-66 — Kept for another account (parent R1):** WHEN the app keeps unsaved edits in the browser, it shall keep those on a deleted floor, and "Put back" shall leave them in the offer with that reason, to be copied or discarded.
- **E06-REQ-67 — Two people at once (parent R24):** WHEN two people delete one floor, or each one of the last two floors, at the same time, the project shall keep at least one floor, and each page shall say what became of its own deletion.
- **E06-REQ-68 — Manual (parent R1):** The user manual shall say how a floor or a building is deleted, what stands in the way, what happens to unsaved work on one that someone else deletes, and that floors are loaded when they are first opened.

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | Every floor is read by itself | E06-REQ-01 to 09 | INV-1, INV-2, INV-5 |
| 2 | The page loads a floor when it is first needed | E06-REQ-10 to 30 | INV-1, INV-2, INV-3 |
| 3 | A deleted floor takes nothing with it that someone has not saved | E06-REQ-31 to 49 | INV-1, INV-3, INV-4, INV-5 |
| 4 | I delete an empty floor or building, and see what stands in the way | E06-REQ-50 to 60 | INV-3, INV-4 |
| 5 | Unsaved work on a deleted floor can be added again, and the whole is described | E06-REQ-61 to 68 | INV-1 to INV-5 |

## Source criteria

As a designer, I want buildings and floors kept as separate records, so that each floor's content stays independent and nothing referenced can be deleted by accident.

Covers: FR-1, FR-60. Screens: S-03 left panel.

**Core behaviour**
- With several floors, switching between them shows each floor's own drawing placement, equipment, routes, obstructions, zones, notes and analysis settings.
- Content and results from one floor never appear on another.
- A renamed floor or building keeps its identity.
- A new floor that reuses an earlier name has a new identity.
- Opening a project loads its list of buildings and floors and the content of the selected floor only.
- Another floor's content is requested when that floor is first opened.
- A floor that holds no device, route, obstruction, zone or note can be deleted.
- A building with no floors can be deleted.
**Refusals and edge cases**
- Deleting a floor that holds any device, route, obstruction, zone or note is refused, the blocking records are listed, and the floor and its content are unchanged.
- Hiding layers or clearing the visible plan does not make a floor eligible for deletion.
- Deleting a building that still has a floor is refused, with its floors listed.
- The last remaining floor of a project, and the last remaining building, cannot be deleted, and the reason is shown. (CB-04 · reading)
- A deletion requested from a stale view, after content was added to the floor in another browser, is refused with the new content listed.
- A refused deletion never deletes or moves any other record.
**Access and restore**
- A revision restore deletes no building or floor and renames none. (CB-05 · reading)

Notes: Left to later stories, each adding its own blocking record to the deletion rule: a stored plan (story 2.9); survey entries (story 2.16); a saved revision that holds the floor (story 4.1); a floor-level site check with an attempt (story 5.16); a closeout record that holds the floor (story 5.24); a removed device's last location (story 6.11); annotations (story 7.5); a closet (story 7.6); a riser reference (story 7.9). Undoing a floor or building deletion is story 2.18. The plan-switch timing is story 2.11.

**What is there already, and where the rest is met.** Read in the code on 2027-01-01; no test was run.

| Criterion | Today | Left to do |
| --- | --- | --- |
| Each floor shows its own content | Every item names its floor in the store, and the page holds them by floor | It has to hold for a floor that is loaded late: E06-REQ-07, 22, 29 |
| Nothing of one floor on another | The same | The same |
| A rename keeps the identity; a new floor of an old name has a new one | Built by story 2.1 | For a deleted floor's identifier: E06-REQ-38 |
| The list and the selected floor only | The reading answers every item of the project | E06-REQ-01, 10 |
| Another floor when it is first opened | Not there | E06-REQ-11 to 30 |
| An empty floor, an empty building can be deleted | No route does it, and the page offers it only without a server | E06-REQ-31, 34, 50 to 59 |
| Refused with the records listed; hidden layers do not count | Not there. Layers are the page's alone | E06-REQ-32, 33, 36, 54 |
| The last floor and the last building | Not there | E06-REQ-35, 51 |
| From a stale view | Not there | E06-REQ-36: the store looks at what it holds then |
| A refusal moves nothing | An operation is whole or nothing (AD-5) | E06-REQ-37 |
| A revision restore deletes none and renames none | The package with no server puts the whole earlier design in place, so it does both. A shared project has no revisions | E06-REQ-60; in a shared project story 4.2's |

**What is there already, and where the rest is met.** Read in the code on 2027-01-01; no test was run.

| Criterion | Today | Left to do |
| --- | --- | --- |
| Each floor shows its own content | Every item names its floor in the store, and the page holds them by floor | It has to hold for a floor that is loaded late: E06-REQ-07, 22, 29 |
| Nothing of one floor on another | The same | The same |
| A rename keeps the identity; a new floor of an old name has a new one | Built by story 2.1 | For a deleted floor's identifier: E06-REQ-38 |
| The list and the selected floor only | The reading answers every item of the project | E06-REQ-01, 10 |
| Another floor when it is first opened | Not there | E06-REQ-11 to 30 |
| An empty floor, an empty building can be deleted | No route does it, and the page offers it only without a server | E06-REQ-31, 34, 50 to 59 |
| Refused with the records listed; hidden layers do not count | Not there. Layers are the page's alone | E06-REQ-32, 33, 36, 54 |
| The last floor and the last building | Not there | E06-REQ-35, 51 |
| From a stale view | Not there | E06-REQ-36: the store looks at what it holds then |
| A refusal moves nothing | An operation is whole or nothing (AD-5) | E06-REQ-37 |
| A revision restore deletes none and renames none | The package with no server puts the whole earlier design in place, so it does both. A shared project has no revisions | E06-REQ-60; in a shared project story 4.2's |

## Done when

- With two people in one project of three buildings and ten floors, at 1280 and 375 wide, opening it asks for one floor; each other floor is asked for once, when it is first opened; the schedule, the bill of materials, the capacity plan, the report of all floors and the project file hold every floor, and none is ever shown or made from a part.
- A change that a colleague makes on any floor, before, while and after the other person's page reads that floor, is there once the floor is open and the next check is answered.
- A project filled to 10 MB on each of several floors opens, and each of those floors opens.
- A floor or a building that holds anything is never deleted, by any order of two people's requests; what stands in the way is listed.
- Whatever a person has typed, drawn, dragged or not saved on a floor that someone else deletes is still listed, can be copied, and can be added again as a new floor.
- Every entry of `deferred-work.md` that version 6 story 2.6 owned is closed or has another owner.
- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- Non-goal: undo of a deletion (2.18). The change log keeps what that needs.
- Non-goal: the blocking records of later stories: a stored plan (2.9), survey entries (2.16), a saved revision (4.1), a site check (5.16), a closeout record (5.24), a removed device's last location (6.11), annotations (7.5), a closet (7.6), a riser reference (7.9). Each adds its own, in the one place that story 3 makes for it.
- Non-goal: deleting a floor with what is on it, moving items to another floor, and retiring a floor that was used (FR-60).
- Non-goal: dropping a loaded floor from the page again, loading floors before they are needed, and remembering the floor that was open last.
- Non-goal: the time in which a plan is switched (2.11), and the drawing's image (2.8, 2.9).
- Non-goal: a search or a schedule worked out by the server (2.10, 3.6).
- Must not change: how an edit is sent and refused; what a check answers of an item; the one writer of the change log; the form of kept edits; removing a floor in the package with no server.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R1, R24
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.6: Buildings and floors on the server, with guarded deletion"
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-1, FR-42, FR-60, FR-68, FR-73
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 7.1 Plan workspace (S-03), 8.5 Connection loss and conflicts
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, row "Plan workspace with device inspector" (S-03)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-2, AD-5, AD-6, AD-7, AD-22; section 11
- limits — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/cloudflare-limits.md, rows Workers and Durable Objects
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md and _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/epic-resolve-a-conflict-without.md, sections Requirements and Notes
- deferred — _bmad-output/program-physecdesign/deferred-work.md, the entries owned by version 6 story 2.6, and "Deferred from: story 2.6, its refinement"

## Notes

Every decision below is Claude's, accepted on the product owner's instruction, 2027-01-01. The product owner can overrule any of them.

- Decision: refined on the settled path. FR-1, FR-60, the criteria, UX 7.1 and architecture section 11 ("Summaries first, then one floor") say what happens; no epic PRD, UX or architecture is written.
- Decision: there is no prerequisite. No fix story in Epic 12 is needed first, and the one writer, the numbers of the change log, the versions and the kept identifiers that this rests on are built. Two deferred entries wait for "the next story that changes how `saveQueue.js` keeps data", which is this one. They were weighed: judging each accepted write value by value goes into the random runs of story 2, as its net. The size of the module and the deletion that is taken back with an older own value stay deferred: this story changes neither `decide` nor the rollback, and a repair of the second has failed once.

**Reading and news: one line of requests**

- Decision: a floor is read by the reading of the project that is there, given the floor's identifier, and no new route is made. It always answers the lists too, about 50 kB for the fullest project. Cost: those bytes again with each floor. For it: one route, one set of rules for who is told what, one place to get wrong.
- Decision: the whole list of items goes from the reply, and the floor's content comes under a name of its own with the floor's identifier. An agent written for the earlier reply then fails in reading it, and does not take one floor for the project. Cost: such an agent has to be changed. None is known outside the tests.
- Decision: the page has one line of requests: a check, or a reading of a floor, never both. This is the one mechanism. Two requests at once were weighed: news that arrives while a floor is read would have to be kept for it, and an item deleted between two answers could come back to the page. With one line neither can happen, and nothing has to be kept:

  1. A check moves the page's number; a reading of a floor does not. So at the end of a reading the page's number is never later than the number the floor was read at, and every change made since is still to be told.
  2. What a later check tells of the floor is at least as new as the reading, as a check sends only what is still so at its own time (E27-REQ-12). News of a version that the page has is ignored by the rule that is there (`intake.js`); news of an item that the page does not have is of one added since.
  3. News for a floor that is not loaded is dropped, and nothing is lost: the floor will be read later than that check, and the reading holds it. Nothing is kept of it, so nothing can be taken for the whole.
  4. A long answer of a check in parts may have a reading between two parts. The parts are judged together after the last, which was answered after the reading, so what the floor lost meanwhile is told there as deleted.

- Decision: the floors that are not loaded are those of the opening, less those read since. A floor that comes by news was added after the page's number, and so was everything on it; the same answer holds it whole. One that the person adds is loaded from the start. So the set only gets smaller, and a window that once had every floor has it from then on.
- Decision: a loaded floor is never dropped. The save queue takes an item that is gone from the page for a deletion; a floor that goes and comes back would need a guard in each of its places. Cost: a page on which every floor was opened holds the whole project in memory, as every page does today.
- Decision: the floor shown stays until the chosen one is whole. Switching at once to an empty map was weighed. Every place of the workspace that reads the floor shown would then have to know one that is shown and not loaded, which is the fault that INV-1 is about. Cost: between the press and the floor, mostly under half a second, the earlier floor is still there, with a line above it that names the one being opened.
- Decision: there is no state "failed". A floor that could not be read is not loaded, is asked for again while it is wanted, and is no longer asked for after four answers that cannot be used. Pressing it again starts anew.

- Decision (the orchestrator's check of this plan): "then a check at once" in the table holds for a floor that was chosen. Where several floors are wanted, a check goes between two of them only when it is due, and at once after the last. Nothing rests on the check's coming sooner, and it would double the requests of a window that needs every floor.

The order of the line: the floor chosen last; then a check that is due; then the other floors that are wanted. A choice ends whatever is under way and takes its place; the check is asked again after it, from the same number.

| State of a floor | Chosen, or needed by a window or "Put back" | The turn of this floor | Its answer, whole | Its answer without the floor | No answer | An answer that cannot be used | Another floor chosen | Hidden | Covered by a dialog, signing in or out | News of an item on it | News of its deletion |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Not loaded | wanted | does not happen | a late one: nothing | nothing | nothing | nothing | stays | stays | stays | dropped; no device count if it is a device | it goes from the list |
| Wanted | stays; the last choice first | being read | a late one: nothing | nothing | nothing | nothing | not loaded, unless a window or "Put back" needs it | waits | waits | dropped | goes; "‹floor› was deleted by ‹name›." |
| Being read | stays | does not happen | taken in and drawn in one step: loaded; opened if it was chosen last and nothing was begun since; then a check at once | not loaded; a check at once, which tells of the deletion | wanted, after the waits of a check; "Not connected" | wanted, after the same waits; after four, not loaded and said so | abandoned, then as "Wanted" | goes on, and is taken | abandoned: wanted, and asked anew afterwards | does not happen: no check is under way | does not happen |
| Loaded | opened at once | does not happen | does not happen | does not happen | does not happen | does not happen | stays | stays | stays | judged as today | story 3's table |

| What else can come | What happens |
| --- | --- |
| The answer names another account, or says that the session ended or the account was deactivated | Nothing of it is taken; the session is read, as after a check |
| It says another role, or that the person is no member | The role is taken as a check's. "No such project": the page stays as it is, view only, and its floors that are not loaded cannot be opened |
| An answer after the page was left, or after it was abandoned | Nothing |
| The same answer twice | Does not happen: one request has one answer, and a repeat is a new reading |
| The page fails as it is given the floor | As for every failure to show (E05-REQ-06): nothing more is sent, and the page says to reload |
| A press between taking in and drawing | Cannot be: one step, as for news |
| A reading of the save queue for a lost answer, at the same time | It is outside the line, as today. It decides only about items with an open request, and those are on loaded floors; news of them waits meanwhile |
| The role goes while a floor is read | The floor is read all the same: a Viewer may open it |

**What reads floors that are not shown**

| What | With a floor that is not loaded |
| --- | --- |
| The list of buildings and floors | "Not opened yet", with the number of devices of the last reading, or without it once news of a device there came |
| Project overview and the line at the foot of the sidebar | Buildings and floors are counted. Devices and routes only once every floor is loaded |
| Equipment: the catalog | Needs none |
| Equipment: the project schedule and its search; "Locate" | Every floor is read first |
| Bill of materials and its CSV (the estimate) | Every floor is read first |
| Capacity, with its switches and devices on other floors | Every floor is read first |
| Report of the current floor | Needs none: the floor shown is loaded |
| Report of all floors; project file | Every floor is read at the press, and the file is made after that, or not at all |
| Named revisions, comparison, review, opening a project file | Not in a shared project. Without a server every floor is there. Story 4.1 makes a revision on the server |
| Undo and redo | Not in a shared project (2.18). "Undo last alignment" is of the floor shown |
| "Go to" and Compare in the list of unsaved edits | An unsaved edit is always on a loaded floor |
| Kept edits | The offer needs none, as an entry holds the name and place. "Put back" reads their floors first |
| Looking for a lost save | Reads the floor of the item |
| Device numbers | The server gives them from all devices. The page's guess knows only its own, and is marked provisional until then |
| Cable routes, notes on a device | Name devices of their own floor alone |
| Deletion | The store judges; the page never does |
| An agent | One reading gives one floor and names it; the list has all of them |

- Decision: what needs every floor waits for all of them. Showing it with the floors there are and a line "3 of 12" was weighed: a bill of materials that is short by a floor looks like a bill of materials. Cost: the first opening of these windows takes a reading for each floor, about 30 in the PRD's larger property, and they cannot be used without a connection until then.
- Decision: a floor that is not loaded has no lists on the page, and not empty ones. A reader that nobody thought of then fails in a test, where an empty list would give a wrong answer without a word. Cost: one that the tests miss fails in front of a person.
- Decision: a floor holds at most 10 MB. By the limits for each kind, a floor could hold 5,000 routes of 500 points, over 100 MB. An answer in parts was weighed: a floor read over several moments has no one version point, and a route could come without its device. By estimate from the limits, not measured, a floor with 5,000 devices, 5,000 ordinary routes and every wall, zone and note takes about 9 MB, so nobody is expected to meet the limit. An operation that makes a floor no larger is never refused, so one that is over it already can be worked on. Story 1 measures the reading, and lowers the figure if it does not hold.

**Deletion**

- Decision: a floor's drawing place and its analysis settings do not stand in the way and are deleted with it. They are settings of the floor and no records on it, and the criterion does not name them. FR-60 names "plan content": that is the stored plan, which story 2.9 adds. The entry of the change log holds both as they were, for 2.18.
- Decision: every kind of item on a floor stands in the way unless it says that it goes with the floor. So a kind that a later story adds blocks a deletion by itself, and forgetting it refuses too much and never too little. What is no item of a floor, such as a revision, is added in the same module.
- Decision: 20 records are named and all are counted. A list of 5,000 devices helps nobody, and a refusal stays small.
- Decision: the reason "the last one" goes before "it holds something". Emptying the last floor would not help.
- Decision: "the last floor" is the last of the project. The last floor of a building can be deleted if the project has another; the building is then empty, and can be deleted or given a new floor.
- Decision: an operation is judged by what it leaves. One that deletes a floor's last wall and the floor is made; one that adds a wall to the floor it deletes is refused.
- Decision: a token that may change the project may delete an empty building or floor, as it may a wall. AD-22 asks that a person can reverse it: until 2.18 by adding the floor again, which was empty. Cost: the drawing's place has to be set again.
- Decision: the save queue sends no deletion of a building or a floor, as today. A deletion is a request that the person waits for, and nothing goes from the page before it is answered. It is refused often, by design, and a floor that goes and comes back would have to be undone on the page with all that is on it. So no deletion is ever taken back, kept for another account or in conflict, and `isKept` stays true. Cost: no deletion without a connection.
- Decision: what the page does with a deletion is the same whoever made it, by news or by the answer to one's own request. Both go through one function.

| The page's floor | News or answer: deleted | It is then |
| --- | --- | --- |
| Not loaded, or loaded and neither shown nor holding anything | goes | gone |
| Shown, nothing unsaved or begun | stays, marked Deleted; the line above the map | gone once another floor is shown. After one's own deletion the page opens another by itself |
| Shown, something typed, dragged or drawn | stays, and the work goes on; ended as an edit it is Unsaved | as the next row |
| Shown or not, with unsaved edits, additions not sent, or a name not saved | stays; each stays in the list, with its reason | gone once each was let go, removed or added again, and another floor is shown |
| Its name's form is open with a text typed | stays until the form is closed | as the other rows |
| An addition on it is on its way | the answer decides: it was made before the deletion, and then either the floor was not empty and is not deleted, or the item was deleted since, with the floor or before it, and is told as deleted; or it is refused as the floor is gone | refused: Unsaved with that reason; told as deleted: it goes as any item that someone else deleted |
| An addition on it had no answer | sent again, as every one; refused, or answered with the first success (AD-5) | refused: Unsaved with that reason; answered with the first success: it was saved and has been deleted since. Where that answer comes before the news of the deletion, it goes as any item that someone else deleted; where the news comes first, it is listed as "saved, and has been deleted since". A building or a floor of the page's own goes in both cases |
| A new floor in a deleted building, not saved | the building stays with it | both gone once it is removed |
| The same news again, or the answer after the news | nothing | as it was |
| News of an item on it after its deletion | does not happen: the store refuses additions; what was deleted with it is told as deleted | as it was |

- Decision: this is the way of version 6 story 2.4 for an item in use: the news of the deletion waits while the floor is in use, and "in use" for a floor means shown, or holding something. No new state is made. The page does not go to another floor by itself when a colleague deletes the one that is shown: that would take away what a hand is on, and the other floor may not be loaded.
- Decision: in one answer, deletions are taken in with items first, floors next and buildings last, so that a floor is judged when the page knows that its items are gone.
- Decision: both of two people who delete the same floor get what they wanted; the second reads that it was deleted already. Of two who delete the last two floors, the second is refused by the store, which makes one change at a time.
- Decision: "Add it again" is offered for a floor with unsaved work, and copies what the page has on it. The store held nothing on the floor when it was deleted, so what the page still has is the person's alone, or what they edited after someone deleted it; the button says how many items. New identifiers for all of it, as FR-42 wants. To leave it out was weighed: an hour of work without a connection on a floor that a colleague thought empty could then only be copied as text.
- Decision: a deleted building or floor whose name alone is unsaved opens the same panel from Compare. A building without floors has nothing to add again but its name; the panel offers only "Let it all go".
- Decision: a restore in the package with no server keeps every building and floor that is there now, with its present name, and brings back those of the revision that are gone. A floor that is not in the revision stays as it is. Cost: a restored design is then not the revision to the letter, and the page says so.

**Wording, for the product owner to change at will**

- List of floors: "Not opened yet"; "Not opened yet · 12 devices"; "Opening…"; "Deleted". Above the map: "Opening ‹floor›…". Begun meanwhile: "‹floor› can be opened now." Cannot be used: "‹floor› cannot be loaded at the moment. Choose it again to try again." (said only while the floor is not loaded; it was "Reload the page to try again." until the reviews of story 2: a press works, and a reload loses what is not saved. Claude, accepted on the product owner's instruction, 2027-01-01)
- Windows and files: "Loading every floor: 3 of 12." Without a connection, under it, "Not connected. This is shown once every floor is loaded." After four answers: "Not every floor can be loaded at the moment, so this is not shown." for a file: "Nothing was exported: not every floor can be loaded at the moment." Overview: "Devices and cable routes are counted once every floor has been opened."
- "Put back": "Loading the floors of these edits…"; of an edit whose floor could not be loaded: "not put back: its floor could not be loaded. Try again."
- A floor that holds too much: "not saved: this floor’s items take more room than one floor can hold (10 MB)."
- Deleting: control "Delete ‹name›"; question "Delete “‹name›”?", for a floor "Only an empty floor can be deleted. The place of its drawing and its analysis settings are deleted with it. This cannot be undone.", for a building "Only a building without floors can be deleted. This cannot be undone."; buttons "Delete" and "Cancel"; meanwhile "Deleting…".
- Not offered: "A project keeps at least one floor." "A project keeps at least one building." Unsaved on it: "Something on this floor is not saved yet. Wait until it is, or let it go, then delete the floor." (for a building "in this building" and "the building").
- Refused: "“‹floor›” was not deleted. It holds 2 devices and 1 wall:" with the names, and "and 14 more". "“‹building›” was not deleted. It has 2 floors:". "“‹name›” was not deleted: it was renamed in the meantime." "“‹name›” was not deleted: ‹reason›." Done: "‹name› deleted." Already: "‹name› was deleted already." No answer: "It is not known yet whether ‹name› was deleted. This page asks again by itself." A refusal after that, other than by the store: "‹name› may have been deleted. The list shows it once the page is up to date."
- Deleted by someone else: in the list "Deleted by ‹name›"; above the map "‹floor› was deleted by ‹name›. Nothing more can be saved on it. Choose another floor."; one's own "You deleted this floor. Choose another floor."; reason in the list of unsaved edits "not saved: its floor was deleted." and "not saved: its building was deleted."; "‹floor› was deleted by ‹name›. 3 items on it are not saved." A Viewer reads "someone else".
- Panel: title "‹floor› was deleted"; "What you have not saved on it:"; "Add it again as a new floor, with 3 items"; "Let it all go"; "Close". Afterwards "‹floor› was added again and is being saved." "‹floor› was let go." An item that waits: the line that is there, "Waiting for ‹floor› to be saved."
- Restore without a server: "Restored ‹revision›. Buildings and floors added since stay, and names are as they are now. Undo returns to your previous draft."
- Server, for a program: "This still holds items. Nothing was deleted." "A project keeps at least one floor and one building. Nothing was deleted." "This floor’s items take more room than one floor can hold (10 MB). Nothing was changed."

**Slicing**

- Decision: five stories in one lane and one pull request, as 1, 2 and 3 all change the reading and the queue. Story 1 reads floors apart and still loads all of them before the page opens, so the page's other parts do not change and a full project opens. Story 2 lets the page open with one; it is the riskiest, and comes on a reading that was reviewed. Story 3 makes a deletion safe for the page of someone else before there is a button. Story 4 is the button. Story 5 gives unsaved work a way back. After each the app works whole; merged only whole.
- Decision: separate reviews of stories 1, 2, 3 and 5; none of 4, which keeps and decides nothing. One of the whole.
- Decision: each table stands at the head of a module without React, and random runs with checked counts go with stories 2 and 3.
- Where each deferred entry goes: the project that may be too large, stories 1 and 2; kept edits that name floors, 2 and 5; deletion of names in the queue, `mayHold` among it, 3; news of a deletion and for floors not loaded, 2 and 3; what an edit of a deleted building or floor offers, 3 and 5.

**What was taken out, and not guarded**

- A floor shown and not loaded; a floor that failed; a floor dropped again; news kept for a later reading; a floor read in parts; a deletion shown before it is made; a page that goes to another floor by itself because of someone else.

**Checked by the refining agent alone.** It could start no other. It made the ticket, set and dependency checks and questioned the tables itself. Found so and put right: deletions in one answer have to go from items to buildings; a floor added by news is whole already; the page's guess of a device number would be wrong on most placements, which is accepted; a deleted floor that stays must not be counted; a page whose only loaded floor is deleted has nothing to show but that floor.
