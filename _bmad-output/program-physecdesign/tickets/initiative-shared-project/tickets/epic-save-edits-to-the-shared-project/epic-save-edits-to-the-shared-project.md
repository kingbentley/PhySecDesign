---
tracker_id: "SCRUM-40"
type: epic
title: "Story 2.2: Save edits to the shared project and show the save state"
parent: "initiative-shared-project"
covers: ["R18", "R29"]
sources: ["_bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
refined: true
status: done
risk: high
---

# Story 2.2: Save edits to the shared project and show the save state

## Description

As a designer, I want my edits saved to the shared project automatically with a truthful status, so that I know my work is safe.

Version 6 story 2.1 built the path a change takes to the project's store and carries buildings and floors through it. This story carries everything else the workspace can edit, sends it without a Save button, and shows for each item whether the server holds it.

## Outcome

I know my work is safe.

## Invariants

- **INV-1 — One path:** The project's store shall change an item only through an operation that the access gate decided and that is applied whole, with its one change-log entry, or not at all.
- **INV-2 — True status:** The app shall show an edit as Saved only after the project's store has acknowledged that edit, or has been read or has answered in a way that shows it was made (E01-REQ-53, 54).
- **INV-3 — Nothing overwritten:** IF an operation names a version that is no longer the item's current one, THEN the project's store shall change nothing.
- **INV-4 — Nothing lost in silence:** IF a committed edit is not saved, THEN the app shall keep it on the open page, marked, until it is saved or the person changes or removes it.
- **INV-5 — No browser copy:** The app shall write no data of a shared project to the browser's storage.

## Items

What the workspace edits. Before this story only a building's and a floor's name and place are on the server (story 2.1); every other value is in the page's memory alone and is lost when the page closes.

| Item | Holds | One for |
| --- | --- | --- |
| Building, floor | As story 2.1 saves them | Each |
| Plan placement | Position, width, height, rotation, opacity, shown or hidden, locked, plan name, source file name, and a PDF's page number, page count, page label and sizes. Not the image | Each floor that has a drawing |
| Device | Type, label, name, position, bearing, mounting height, optics, model, catalogue entry, mounting, design intent, notes, Proposed or Existing, and its capacity inputs (a camera's bitrate, recorded percentage and power allocation; a switch's ports and power; whether another device needs a port) | Each |
| Route | Name, its two devices, waypoints, cable type, slack | Each |
| Obstruction | Wall or solid obstruction, name, points, height, whether it blocks views | Each |
| Zone | Name, type, outline, image-detail target and percentage | Each |
| Note | Title, text, measurements, and its device or point | Each |
| Analysis settings | The custom analysis area, if any, and the common target height | Each floor |
| Capacity settings | Retention | The project |

Not project data, and not saved: the floor shown, the selection, the tool, layer visibility, the coverage view and its image-detail switch, the map style and view, a measurement on the map, and a Google key.

## Requirements

"Item" means one row of the table above. "Edit" means a change a person makes to an item in the workspace.

**Saving**

- **E01-REQ-01 — Saved without a button (parent R18):** WHEN an Editor commits an edit to an item other than a building or a floor, the app shall send it to the project's store without the person asking for a save.
- **E01-REQ-02 — When an edit is committed (parent R18):** The app shall take an edit as committed when a dragged item or slider is released, a choice or a button is pressed, a drawing or a note is finished with its own button, or a typed value (a slider moved by keys included) is left, confirmed with Enter, or valid and unchanged for 2 seconds.
- **E01-REQ-03 — A drag is one change (parent R18):** WHILE an item or a slider is held, the app shall send none of its intermediate values.
- **E01-REQ-64 — Typing goes on (parent R18):** WHEN a typed value is sent because it was unchanged for 2 seconds, the app shall leave the field's text and the place in it as they are.
- **E01-REQ-62 — Not valid yet (parent R29):** WHILE a typed value is not valid, the app shall neither send, correct nor refuse it before the field is left.
- **E01-REQ-63 — A field that goes away (parent R29):** WHEN a field is taken off the page while it holds a typed value, the app shall commit the value when it is valid, and otherwise drop it together with its place in the count, except when the person may no longer edit (E01-REQ-31).
- **E01-REQ-04 — Items of their own (parent R18):** The project's store shall hold each row of the table Items as an item with its own version.
- **E01-REQ-05 — Seen by others (parent R18):** WHEN a member opens the project in another browser, the app shall show every item with its saved values.
- **E01-REQ-06 — Lasting (parent R29):** WHEN the browser has been closed and the service restarted, every acknowledged edit shall be there at the next opening.
- **E01-REQ-07 — Only what changed (parent R18):** WHEN an Editor changes part of an item, the operation shall name that item, the version it was based on and the changed values alone.
- **E01-REQ-08 — Edited again while saving (parent R18):** WHEN an item is edited while an earlier edit of it is on its way or unanswered, the app shall send the later value once the earlier one is saved, based on the version that save made.
- **E01-REQ-57 — Changed by someone else (parent R29):** IF an edit is refused, or read as not made or as changed since, because someone else changed or deleted the item, THEN the app shall keep that edit and every later edit of the item Unsaved and send none of them.
- **E01-REQ-09 — Delete (parent R18):** WHEN an Editor deletes a route, an obstruction or a zone, the project's store shall delete it as one operation.
- **E01-REQ-10 — Identifiers of deleted items (parent R29):** IF an addition names the identifier of a deleted item, THEN the project's store shall refuse it.
- **E01-REQ-11 — Wrong values (parent R29):** IF a value breaks the rules for its item, THEN the project's store shall refuse the operation naming the field, without cutting or adjusting the value.
- **E01-REQ-12 — Wrong references (parent R29):** IF an item names a floor that is not in the project, a route does not join two different devices of its own floor, or a note names a device that is not on its floor, THEN the project's store shall refuse the operation.
- **E01-REQ-13 — How many (parent R29):** IF an addition would give a floor more than 5,000 devices, 5,000 routes, 100 obstructions, 100 zones or 100 notes, THEN the project's store shall refuse it with the limit named.
- **E01-REQ-14 — Where a text came from (parent R18):** The project's store shall answer each text of an item with its source: agent when a token wrote it, file name or PDF text for what an import read, and otherwise member.
- **E01-REQ-15 — Who may not (parent R18):** IF a Viewer, a non-member or a read-only access token sends a change of any kind of item, THEN the server shall refuse it and save nothing.
- **E01-REQ-16 — Agents (parent R18):** WHEN a read-and-draft access token whose owner is an Editor sends a change of any kind of item, the project's store shall save it and mark it as made with that token.
- **E01-REQ-17 — Change log (parent R18):** WHEN an operation is applied, the project's store shall append one change-log entry with each item's values before and after, a deleted item's included.
- **E01-REQ-18 — Last activity (parent R18):** WHEN an edit of any kind of item is saved and the installation can be reached, both project lists shall show its time as the project's last activity.

**The save state**

- **E01-REQ-19 — On the item (parent R18):** WHEN an Editor commits an edit, the item's properties and its row beside the map, where it has one, shall show Saving while the edit is on its way or waits its turn, Unsaved while it is refused, unanswered or waiting for another item, and Saved once the store has acknowledged it.
- **E01-REQ-20 — In the header (parent R18):** WHILE an Editor has a shared project open, the header shall show one status: Unsaved with the number of such items when any edit is refused, unanswered, waiting for another item or typed and not yet committed, otherwise Saving with the number of items when any is on its way or waits its turn, otherwise Saved.
- **E01-REQ-21 — The list (parent R18):** WHEN a person chooses the save status, the app shall list each item not yet saved with its kind, its name, its building and floor where it has them, its state and the reason.
- **E01-REQ-22 — Go to it (parent R18):** WHEN a person chooses an item in that list, the app shall show the place where it is edited: its floor with the item selected; for analysis settings its floor with the combined coverage properties; for a placement its floor with the drawing's properties; for capacity settings the Capacity window; and for a deleted item, a floor or a building the floor alone.
- **E01-REQ-23 — Lost reply (parent R18):** IF a save of an item other than a building or a floor gets no answer, or an answer that says it may have been saved, THEN the app shall send the same request with the same operation identifier again by itself until it is answered.
- **E01-REQ-53 — Too old to send again (parent R29):** IF an unanswered request is more than 24 hours old, or is refused because of its identifier's time, THEN the app shall read the project and decide from what it holds whether that change was made.
- **E01-REQ-61 — Whose reading it is (parent R29):** The app shall take a reading of the project as an answer about an edit only when the session is then confirmed to be the page's account, and otherwise as no reading.
- **E01-REQ-24 — Applied once (parent R29):** WHEN a request that was applied within the last 24 hours arrives again, the project's store shall answer the first result and apply nothing.
- **E01-REQ-25 — Updating (parent R18):** WHEN a save is answered that the server is updating, or that its data is newer or older than the build, the app shall keep the edit Unsaved and send the same request with the same operation identifier again by itself.
- **E01-REQ-26 — Refused (parent R29):** IF the project's store refuses an edit for another reason than E01-REQ-57's, THEN the app shall keep the person's value on the page marked "not saved:" with the reason, and shall send the item's edits again, on the same base version, only when their values differ from the refused ones. An edit refused because a floor or the project holds the most items of its kind shall go again as it is WHEN the store saves a deletion of that kind there.
- **E01-REQ-27 — Refused deletion (parent R29):** IF the project's store refuses a deletion of an item that is still in the project, or a deletion that never went without an answer is refused because the person may no longer edit, THEN the app shall show the item again, marked with the reason.
- **E01-REQ-54 — Deleted already (parent R29):** WHEN a deletion is answered that the item is no longer in the project, the app shall take the deletion as done.
- **E01-REQ-58 — Deleting what is not there (parent R29):** WHEN an Editor deletes an item whose addition the project's store refused or that was never sent, or an item known to be deleted by someone else, the app shall drop every edit of it and send nothing.
- **E01-REQ-65 — Deleting what is on its way (parent R29):** WHILE the addition of an item is on its way or unanswered, the app shall hold a deletion of that item, send it once the addition is saved, and drop both when the project's store refuses the addition.
- **E01-REQ-28 — Waiting for another item (parent R29):** WHILE an edit names an item whose addition is not saved, the app shall hold that edit as Unsaved and send it once the addition is saved.
- **E01-REQ-29 — Buildings and floors count too (parent R18):** WHILE an addition or a rename of a building or a floor is being saved or may have been saved, the header status and its list shall include it.
- **E01-REQ-55 — A closed form (parent R29):** WHEN the form for a building or a floor is closed after a save without an answer, the app shall look for that change in the project, show it when it is there, and then take it off the list.
- **E01-REQ-30 — Session ended (parent R29):** IF a save is refused because the session ended or must first set up two-step verification, THEN the app shall keep every unsaved edit on the page and send it once the same account can use the page again.
- **E01-REQ-31 — No longer an Editor (parent R29):** IF a save is refused because the person may no longer edit, THEN the app shall keep the unsaved edits, a value still being typed included, and their list on the view-only page with the reason.
- **E01-REQ-52 — Refused after a lost reply (parent R29):** IF an edit without an answer is then refused before the project's store has looked at it (the session, two-step set-up, the person's role, or another account), THEN the app shall keep saying that it may have been saved and, for the role, read the project once to find out.

**Devices**

- **E01-REQ-32 — Identity and label (parent R18):** The project's store shall hold each device under a random identifier that never changes, with its label as a value of its own.
- **E01-REQ-33 — The next number (parent R18):** WHEN a device is added, the project's store shall give it the label with the next number for its type in the project, so that no two devices share one.
- **E01-REQ-59 — A number not final yet (parent R29):** WHILE a device's addition is not saved, the app shall show its number as provisional and shall give it another when a device the server answers has that number.
- **E01-REQ-60 — No file with a number not final (parent R29):** WHILE a device's number is provisional, the app shall not make the project file or the design report and shall say why.
- **E01-REQ-34 — The label is what people see (parent R18):** The app shall show and search a device by its label wherever the prototype uses its identifier for that, the design report included.
- **E01-REQ-35 — Line breaks (parent R29):** The project's store shall keep the line breaks of a device's design intent and notes and of a note's text.
- **E01-REQ-36 — Not offered yet (parent R29):** The app shall not offer removing a device or a note of a shared project, except one whose addition the project's store refused or that was never sent.

**Drawings**

- **E01-REQ-37 — Placement without the image (parent R18):** WHEN an Editor imports, moves, aligns or changes a drawing, the app shall save its placement and say that the drawing itself is not saved.
- **E01-REQ-38 — The drawing is missing (parent R29):** WHILE a floor has a saved placement and its image is not on the page, the app shall name the drawing and say that it is not saved and, to an Editor, to import it again.
- **E01-REQ-39 — Imported again (parent R18):** WHEN an Editor imports the same file and page on such a floor, the app shall take the saved placement, plan name, opacity, lock and shown or hidden state, and shall send nothing unless its proportions differ from the saved ones by more than rounding.
- **E01-REQ-40 — One analysis area (parent R29):** WHILE a floor has a saved placement and no custom analysis area, the app shall use the placement's extent as the default area whether or not the image is on the page.
- **E01-REQ-41 — Where the map opens (parent R18):** WHEN a floor is shown, the map shall open at its saved placement or, with none, at its saved items.
- **E01-REQ-56 — Nothing to move (parent R29):** WHILE a floor has no saved placement, the app shall not offer moving its drawing.

**Windows, and what is not there yet**

- **E01-REQ-42 — Capacity (parent R18):** The Capacity window shall show and save retention and each device's capacity inputs as the server holds them.
- **E01-REQ-43 — Materials (parent R18):** The Materials window and its CSV file shall list equipment and cable quantities from the project's items with no price, cost, accessory or labour line.
- **E01-REQ-44 — Costs (parent R29):** The Materials window of a shared project shall say that costs are not available yet.
- **E01-REQ-45 — Survey photos (parent R29):** The note form of a shared project shall say, in place of adding photos, that photos are not available yet.
- **E01-REQ-46 — Revisions and review (parent R29):** The app shall keep saying that named revisions, review and opening a project file are not available yet in a shared project.
- **E01-REQ-47 — Undo and redo (parent R29):** The app shall not offer undo or redo in a shared project.
- **E01-REQ-48 — Nothing left in the browser alone (parent R29):** Apart from the image of a drawing, every control of a shared project that changes project data shall save it to the server.
- **E01-REQ-49 — What the build says of itself (parent R29):** The notices on the projects list and in an open project shall name what is still not saved, and nothing that is.
- **E01-REQ-50 — The exported file (parent R18):** WHEN an Editor exports the project file, its devices, routes and notes shall name each device by its label, so that the file stays a version 2 prototype file.
- **E01-REQ-51 — Time to save (parent R18):** WHEN one item is saved on the locally run server, the acknowledgement shall come within 2 seconds in at least 19 of 20 trials, with the results recorded.

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | A finished wall is saved for everyone | E01-REQ-01, 03 to 11, 13 to 18, 57 | INV-1, INV-3, INV-5 |
| 2 | The page says whether an edit is saved | E01-REQ-02, 19, 20, 47, 62 to 64 | INV-2 to INV-4 |
| 3 | Every unsaved edit is listed with its reason | E01-REQ-21, 22, 25 to 27, 31, 54, 58 | INV-2 to INV-4 |
| 4 | A save without an answer settles by itself | E01-REQ-23, 24, 29, 30, 52, 53, 55, 61, 65 | INV-2 to INV-4 |
| 5 | A device's label is no longer its identity | E01-REQ-34, 50 | INV-5 |
| 6 | Devices are saved, and the server numbers them | E01-REQ-32, 33, 35, 36, 41, 59, 60 | INV-1 to INV-4 |
| 7 | Routes, zones, notes and analysis settings are saved | E01-REQ-12, 28, 45 | INV-1 to INV-4 |
| 8 | A drawing's placement is saved, and the page says that the drawing is not | E01-REQ-37 to 40, 56 | INV-1 to INV-5 |
| 9 | Nothing is left in the browser alone | E01-REQ-42 to 44, 46, 48, 49, 51 | INV-1 to INV-5 |

A requirement that speaks of every kind of item belongs to the first story that builds it. Each later story shows it again for the kinds it adds.

## Source criteria

As a designer, I want my edits saved to the shared project automatically with a truthful status, so that I know my work is safe.

Covers: FR-21, NFR-2, AD-5. Screens: S-01.

**Core behaviour**
- An edit to anything the prototype can edit (a building, floor, plan placement, device, route, obstruction, zone, note, analysis setting or capacity input) is saved to the server when it is committed, with no Save button.
- Opened in a second browser, the project shows the saved value.
- A committed edit shows Saving on its item, then Saved once the server has acknowledged it.
- The saved value survives closing the browser and restarting the service.
- Each building, floor, plan placement, device, route, obstruction, zone and note is saved as its own versioned item, and each floor's analysis settings are one item.
- While an item is dragged, intermediate positions are not saved; the completed move is saved as one change.
- The save status is a small element in the existing prototype header showing Saving, Saved or Unsaved with a count.
- Choosing the save status opens a list of the items not yet saved.
- A saved edit updates the project's last activity in the project list.
- An Editor can still delete a route, an obstruction or a zone as in the prototype, and each deletion is saved as one operation.
- Capacity inputs (retention, and each camera's bitrate, recorded percentage and power allocation) are saved to the server, and the prototype's Capacity dialog works from the saved values. (CB-02 · reading)
- The prototype's Materials dialog lists equipment and cable quantities from the saved records and offers no cost entry.
- Cost entry, named revisions and review are not offered in a shared project: each says that the feature is not available yet. (CB-03 · reading)
**Refusals and edge cases**
- A save whose reply was lost is retried with the same operation identifier, and the change is applied once only.
- Apart from plan images, no control in a shared project keeps project data only in the browser.
**Evidence to record**
- On the locally run server, a single-item save is acknowledged within 2 seconds in at least 19 of 20 trials, and the results are recorded as a development measurement.

Notes: Left to later stories: lost connections, lost access and ended sessions (story 2.3); the Conflict state (story 2.5); guarded deletion of floors and buildings (story 2.6), of devices (story 2.10) and of survey entries (story 2.16); plan images on the server (story 2.9); named revisions (story 4.1); cost entry in the estimate (story 4.5); capacity estimates in place of the Capacity dialog (story 4.6); review (story 4.8); the status in the project frame (story 3.1); the 2-second target against the large fixture (story 2.11) and at acceptance (story 10.2).

**Where each criterion is met**

| Criterion | Requirements |
| --- | --- |
| Anything editable is saved when committed, with no Save button | E01-REQ-01, 02, 48, 62 to 64. Buildings and floors keep story 2.1's form, whose Add and Save buttons finish the typing |
| A second browser shows the saved value | E01-REQ-05 |
| Saving, then Saved, on the item | E01-REQ-19. A building or a floor shows it in its form, the header and the list |
| Survives closing and a restart | E01-REQ-06 |
| Own versioned items | E01-REQ-04, 32 |
| A drag is one change | E01-REQ-03 |
| Status in the header with a count | E01-REQ-20, 29 |
| List of items not yet saved | E01-REQ-21, 22, 29 |
| Last activity | E01-REQ-18 |
| Delete a route, an obstruction, a zone | E01-REQ-09, 10, 27, 54, 58, 65 |
| Capacity inputs and dialog | E01-REQ-42 |
| Materials without cost entry | E01-REQ-43 |
| Cost entry, revisions and review say not available yet | E01-REQ-44, 46 |
| Lost reply retried and applied once | E01-REQ-23, 24, 52, 53, 61; for buildings and floors story 2.1's form, with E01-REQ-55 |
| Nothing only in the browser but plan images | E01-REQ-48, with 36, 45 and 47 |
| 2 seconds in 19 of 20 trials | E01-REQ-51 |

## Done when

- An Editor changes one item of every kind in one browser and closes it; after the service restarts, a second member sees every value, and no drawing is claimed as saved.
- A test goes through every control the workspace shows an Editor and finds, for each that changes the project, that what it changed is on the server after a reload, or the stated reason why it saves nothing.
- With the reply to a save lost, the page says Unsaved, sends the same request again by itself and then says Saved, and the change log holds one entry.
- With the server refusing an edit, its value stays on the page with the reason, and the header does not say Saved.
- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- Non-goal: a banner for a lost connection, the warning on leaving the page, copying a refused value, and another account's edits (story 2.3); others' changes without a reload (2.4); the Conflict state and choosing between two values (2.5).
- Non-goal: loading one floor at a time and deleting buildings or floors (2.6); looking up the property (2.7); the drawing's image and original (2.9); lifecycle rules, "Room or area", device search, positions past the 180 degree line and the guarded deletion of devices (2.10).
- Non-goal: routes that outlive their device (2.15); notes as entries with an author, which cannot be edited (2.16); photos (2.17); undo and redo of saved edits (2.18); importing a project file (2.20).
- Known until story 2.3: when another account signs in in the browser, or the person signs out in another tab, the open page is replaced (`src/main.jsx`) and its unsaved edits are lost.
- Taken here from story 2.3, because an edit with no Save button must settle by itself: sending again after a lost reply and after signing in again, the refused save after a change of role, and a reason for each item in the list.
- Non-goal: the status in the project frame (3.1); named revisions (4.1); costs (4.5); new capacity figures (4.6); review (4.8); speed at acceptance size (2.11, 10.2).
- Restore (C9): nothing can restore a revision yet. When story 4.2 builds it, placements, Proposed devices, routes, obstructions, zones, analysis settings and capacity inputs return to the revision's values; notes and the recorded attributes of Existing devices stay as they are.
- Must not change: the package with no server (Sites) keeps its browser draft, undo, costs, photos and every control; how buildings and floors are added and renamed in their form, where Cancel still never writes; the access rules of story 1.19.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R18, R29
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.2: Save edits to the shared project and show the save state"
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-21, NFR-2
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 5.1 Project frame (S-01), 6 The status language, 8.5 Connection loss and conflicts, 17.1 What changes in the screens already designed
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-2, AD-5, AD-7, AD-12, AD-20, AD-22, section 10
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/epic-open-a-project-as-a-member.md, sections Requirements and Notes
- deferred — _bmad-output/program-physecdesign/deferred-work.md, the entry on `useProjectStore`'s `accountId` option

## Notes

- Decision: 2026-12-24, inception held on the settled path. PRD 1.4 (FR-21, NFR-2), UX 0.6 (S-01, the status language) and architecture 3.5 (AD-5, AD-7, AD-22) settle what is saved, the states and the operation, so no epic PRD, UX or architecture was written (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, story 12.1 is merged into `develop` before this is built. It changed how the server answers a change it may have made, which E01-REQ-23 relies on (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, nine stories in one lane, one pull request. All change `src/App.jsx` or the shared rules, so none runs beside another. The two checks found three stories of the first drafts too large, and each became two. Nothing is merged before story 9: until then the header would say Saved while other edits are not (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, every kind but buildings and floors is kept in one table of the project's store: identifier, kind, floor, version, order, and the values as JSON checked by the shared rules. Buildings and floors keep their tables. The architecture leaves tables open. One table gives one path for versions, deletion and the log, and a later field needs no new column; the price is that the database itself checks no single value (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, the data format stays 1. The new tables are made when absent. A floor with no saved placement or analysis settings, and a project with no capacity settings, read as the defaults, and the first save makes version 1. So a project made since story 2.1 opens as it is and no installation is created again. Raising the format would make every existing store refuse until Epic 9 can convert it. An older build put back over newer data would not notice the new items; that is accepted before the first release (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, the one change route gets three actions for the new kinds: add with all values, change with the changed values alone, delete with the version. A placement and analysis settings are named by their floor, capacity settings by the project. Sending the changed values alone keeps the source of every other text (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, a device's identifier is a random one and its label a value (architecture section 10: "Labels such as C-04 are data"). The prototype uses the label as the identifier, so two people who place a camera at once would make the same one. The server gives the number, one above the highest of that type in the project; until the answer comes the page shows a guess, marked as provisional, that gives way when a device from the server has the number, so that no two devices on a page ever share one. Story 2.10 adds that a deleted device's number is not used again; here no saved device can be deleted (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, undo and redo are not offered in a shared project until story 2.18, which records them as reversals. Left as they are, they would change the page and not the server. Sending the earlier values as new edits was not chosen: undoing an addition needs a device deletion this story does not build, and undoing a deletion needs the identifier back. "Undo last alignment" stays: it is an ordinary edit of the placement (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, removing a saved device or note is not offered, as deleting a floor is not. One the server refused or never got can be removed, or it would stay on the page and hold up the project file for good; routes and notes that were never saved follow the prototype: the route goes with it and the note becomes a pin at its place. A saved route or note that was pointed at it returns to its saved ends or place, because dropping it would delete it for everyone. The source leaves both to stories 2.10 and 2.16 and names only routes, obstructions and zones here. Removing a device in the prototype also deletes its routes and moves its notes, which stories 2.15 and 2.19 replace (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, a note is saved as an item that can be edited, as its source criterion says. Story 2.16 replaces it with entries that cannot, so no author or scope is added to it here. Photos in a note are not offered: a note's six photos can reach about 4 MB, over the 1 MB a request may hold, and story 2.17 stores them as files (Claude, accepted on the product owner's instruction, 2026-12-24).
- Source conflict: 2026-12-24, story 2.8's note says that until story 2.9 the plan image "stays in the browser's own storage"; story 2.1 ruled that a shared project keeps nothing there.
- Decision: 2026-12-24, on that conflict: the image stays in the page's memory alone and is imported again after a reload. A stored copy would be private data to clear for each account, for a few stories' use. Story 2.8 may rule otherwise (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, showing, hiding and fading a drawing belong to its placement and so change for everyone, as the prototype keeps them with the plan. A drawing saved as hidden stays hidden when it is imported again, with the button that shows it. A Viewer still hides it for themselves alone (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, an unanswered save is sent again after 2, 5 and 15 seconds and then every 30 seconds while the page is open. One operation is on its way at a time, in the order the edits were made; an edit without an answer, or refused as someone else's change (E01-REQ-57), holds back later edits of the same item, and an addition not saved holds back those that name it. After any other refusal the item's present values go out on the same base version as soon as they differ from the refused ones, also when they were typed before the refusal came. `error.current` of a refusal is shown to nobody and is never taken as a base version before story 2.5: an edit sent on it would write over what the other person did (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, for a request over 24 hours old, or refused as expired, the project is read once more, and the answer follows from what it holds (Claude, accepted on the product owner's instruction, 2026-12-24). In full:
  - An addition. There with the sent values: saved. There with others: saved, and changed since; with no later edit waiting the page takes the server's values, and otherwise E01-REQ-57 holds. The version such an addition made is 1, never the one read. Not there: sent as a new request with the same item identifier; an answer that the identifier is used then means that it was saved and has been deleted since.
  - A change. Version one above its base with the sent values: saved. Version still its base: sent as a new request. Version one above with other values: someone else changed it first (E01-REQ-57). Version further on: it may have been saved and was changed since, and E01-REQ-57 holds for later edits. Gone: it may have been saved and was deleted since, and the same holds. A version that was read is never taken as the base of an edit made before the reading.
  - A deletion. Gone: done. There on its base version: sent as a new request. There on a later one: not made, as for a refused deletion (E01-REQ-27). In every case, an Editor who deletes an item known to be changed by someone else gets it back as for a refused deletion.
- Decision: 2026-12-24, a value that is valid is sent after 2 seconds, and its text stays as typed; one that is not valid waits, and when the field is left the field treats it as today (puts the earlier value or the nearest limit back, with its message). When the person loses the Editor role, the typed text is listed as not saved (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, unsaved edits are sent again once the same account has signed in again on the page. Story 2.3 names this, the refused save after a change of role and a reason for each item too; it keeps the warning on leaving, the banner, copying, and another account. Without it an edit would stay Unsaved with nothing the person could do (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, no cost is shown in a shared project, the catalogue's planning prices included, so that no figure looks like the project's own. The CSV file leaves out its two cost columns (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, a Viewer sees no save status, having nothing to save. One who lost the Editor role with edits unsaved keeps it (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, a read-and-draft token may delete routes, obstructions and zones. A person can reverse that only from story 2.18 on; until then the log keeps the values (Claude, accepted on the product owner's instruction, 2026-12-24).
- Source conflict: 2026-12-24, story 2.20 says that an imported device "keeps the identifier and label it had in the file"; with random identifiers (architecture section 10) it can keep the label alone.
- Decision: 2026-12-24, on that conflict: the architecture holds, and story 2.20's refinement says that the label is kept (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, the server sets a text's source by its field and by who acts: a token's texts are agent; of a member's import, the source file name and a plan name sent together with a source file name are file name and the page label is PDF text; every other text is member (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, a drawing not yet finished and a note form not yet saved are not edits, so the header does not count them; Cancel drops them, as today. A number half typed in a field is counted (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, the code that sends edits is in `src/sync/`, where the architecture puts the operation queue (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, what a finished drawing or form says at once stays "applied"; "saved" is said by the item's mark and the header alone, once it is true (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, wording of the save state, for the product owner to change at will. Header: "Saved", "Saving 2", "Unsaved 3". List: title "Not saved yet"; empty "All edits are saved. Drawings are not: import them again after you reload the page. A note, a shape or a name you have not finished is not saved."; a deletion "‹name› (deleted)". Reasons: "Finish typing to save this."; no answer "The server has not confirmed this, so it may have been saved. It is sent again by itself and is never saved twice."; no answer, then signed out "This may have been saved. It is checked when you sign in again with the same account."; no answer, then two-step set-up is asked for "This may have been saved. It is checked when you have set up two-step verification."; no answer, then another account "This may have been saved. Another account is signed in in this browser."; no answer, then the role lost and the project read as a Viewer, still not known "This may have been saved. Reload the page to check."; the same, read as no longer a member "This may have been saved. Ask someone who can open the project to check."; the same, not readable "This may have been saved. Your access has changed."; read as changed since "This may have been saved, and was changed since. Reload the page to see the latest."; read as deleted since "This may have been saved, and was deleted since."; an addition found used "This was saved, and has been deleted since."; a building or a floor without an answer, form open "This may have been saved. Save again in its form to check.", form closed and the project not readable "This may have been saved. Reload the page to check."; "Site Survey Design is updating. This is sent again by itself."; data newer or older than the build "The server cannot open this project's data yet. This is sent again by itself."; "Waiting for ‹device name› to be saved."; a number not final "‹number› · provisional"; the project file and the report "‹device name› has no final number yet. Export again once it is saved or removed."; "not saved: someone else changed this. Reload the page to see the latest. Reloading loses your edit."; "not saved: someone else deleted this."; "not saved: access changed"; "not saved: another account is signed in in this browser"; "not saved: you were signed out. This is sent when you sign in again with the same account."; "not saved: set up two-step verification first. This is sent when you have."; a value still typed when the role is lost "not saved: access changed"; "not saved: use ‹n› characters or fewer."; "not saved: ‹field› must be from ‹least› to ‹most›."; "not saved: this outline crosses itself."; "not saved: it names a device that is not on this floor."; "not saved: the server did not accept ‹field›.", and with no field named "not saved: the server did not accept this change."; "not saved: this floor already has ‹n› ‹kind›, the most it can hold." (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, wording for drawings, windows and notices, for the product owner to change at will. Placement: "Position saved. The drawing itself is not saved yet."; missing, to an Editor "‹file name› is placed on this floor, but the drawing is not saved yet. Import it again to see it.", to a Viewer "‹file name› is placed on this floor, but drawings are not saved yet."; costs "Costs are not available yet in a shared project."; photos "Photos are not available yet in a shared project."; the projects list's and an Editor's notice "This build does not save drawings: import them again after you reload the page. An edit made just before you close the page may be lost. Do not use it for real project data."; a Viewer's notice "This build does not save drawings. Do not use it for real project data." The label stays "Testing only" (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-25, an edit refused because the floor or the project is full is not held to its values (E01-REQ-26): the refusal is about the others, and the person may never touch the refused item again. When the store saves a deletion of the same kind on that floor, or anywhere in the project for a limit of the project, every edit of that kind refused there for the limit goes again as it is, the first edited first; when the limit is met again they are refused again with its line (Claude, orchestrator).
- Decision: 2026-12-25, a building's or floor's form sends a save without an answer again under the same name and is refused before the project's store looks (the session, two-step set-up, another account, or any other such refusal): E01-REQ-52 wins over story 4's "the form's messages do not change" in this case. The open form shows, without "not saved:", the line of the list, "This may have been saved. Save again in its form to check." The same holds when the reading that follows such a save finds the session ended, the form being open or opened again. And when that reading finds the item changed by someone else after the name may have been saved, the form says "This may have been saved, and was changed since. Reload the page to see the latest.", also where its form is gone; one changed before the save could be made stays "not saved:". Every other form message stays (Claude, orchestrator, accepted on the product owner's instruction, 2026-12-25).
- Decision: 2026-12-25, accepted limit until story 2.4 shows items that the store has and the page has not: an addition without an answer that a reading did not find, or that was refused as more than the floor or the project holds, may still arrive at any later time (the second once room has been made). If the item was deleted on the page meanwhile, both are dropped (E01-REQ-65), so the store then holds it while the page says Saved (Claude, orchestrator, accepted on the product owner's instruction, 2026-12-25).
- Decision: 2026-12-25, the second half of that limit: an addition refused as more than the floor or the project holds may still arrive because someone else made room. The page then goes on saying "not saved: this floor already has ‹n› ‹kind›, the most it can hold." of an item that is in the store, until the item is edited or this page makes room. Accepted until story 2.4 (Claude, orchestrator, accepted on the product owner's instruction, 2026-12-25).
- Decision: 2026-12-25, the store alone gives a device its label. An operation that carries a `label`, in an addition or a change, is refused naming the field, and no device of story 6 can have its label changed. So every stored label is a prefix, a hyphen and a number, which the exported file always accepts. The rule for the next number is one function that the store and the page's guess both use, and the number is given in the addition's own transaction (Claude, orchestrator, accepted on the product owner's instruction, 2026-12-25).
- Finding: 2026-12-24, read in the code. `src/projectModel.js` rebuilds a project by cutting long text, turning line breaks in device text into spaces and dropping fields it does not know. Opening a shared project, finishing a wall and the design report all run through it. A saved value must not be changed there, nor a device's label lost.
- Finding: 2026-12-24, read in the code. Every edit but buildings and floors reaches the page's state through `setProject` in `src/App.jsx`. Comparing that state with what the server holds, item by item, would catch every committed edit, also of a control added later without thought. The builder of story 1 decides. It does not see a value still in its field: the plan's number fields, the camera's, the capacity fields, the target height, and a zone's name and percentage keep it to themselves until they are left, so they must report typing for the header to be true. A wall's height and a route's slack do the reverse and pass on each valid keystroke, as do the text fields of a device, a wall, a route and the plan's name; those must be held back until they are committed.
- Finding: 2026-12-24, read in the code. `item_not_found` and `item_limit` in `shared/refusal.ts` speak of buildings and floors only, and `error.current` can hold only those two kinds. Both are widened.
- Not taken from the check: refusing text over a field's length on the page. The prototype's fields stop at their limit while the person types or pastes, where they can see it; the store refuses, and never cuts.
- Files each story mainly changes. 1: `shared/projectItems.ts`, `shared/refusal.ts`, a new shared module for outlines, `server/project-room/`, `src/App.jsx`, `src/sync/` (new). 2: `src/sync/`, `App.jsx`, `BarrierInspector.jsx`, the number fields, `projectStorage.js`. 3: `src/sync/`, a new list component, `App.jsx`. 4: `src/sync/`, `projectChanges.js`, `ProjectPage.jsx`, `App.jsx`. 5: `App.jsx`, `MapCanvas.jsx`, `projectModel.js`, `designReport.js`, `reportPlan.js` and each panel that shows a device. 6: `shared/`, `server/project-room/`, `App.jsx`, `CameraControls.jsx`, `ReportExportPanel.jsx`. 7: `shared/`, `server/project-room/`, `App.jsx`, `RouteInspector.jsx`, `ZoneInspector.jsx`, `SurveyInspector.jsx`, `CombinedCoveragePanel.jsx`. 8: `shared/`, `server/project-room/`, `App.jsx`, `projectModel.js`, `coverageArea.js`, `FloorManager.jsx`, `AddressSearch.jsx`, `reportPlan.js`. 9: `shared/`, `server/project-room/`, `App.jsx`, `MaterialsPanel.jsx`, `materials.js`, `CapacityPanel.jsx`, `projectStorage.js`, `sharedProject.js`, `projectsClient.js`, `README.md`, the browser tests.
- Checked: 2026-12-24, by three separate agents against the sources and the code. The first check found 20 faults and 15 further points; all were taken up but the one above, and story 1 was cut so that its first part still runs from the page to the store. The second found twelve points, all taken up: chiefly a later edit sent on the version of a refusal, which would have written over another person's work; "not saved" said of an edit that may have been saved; device numbers guessed twice on one page; when a half-typed value is sent; tests that would pass with the fault present; and the third story, too large, now stories 3 and 4. A third agent checked the changed parts alone and found 16 more faults in how these rules meet each other, all taken up: chiefly a corrected value that would never have gone out, a saved route deleted with a refused device, and the page that reloads for another account. That last revision was not checked again.
- Closure check: 2026-12-26, as Sofia, against the result files, the tests they name and the code, not by a separate agent. All nine stories are done, and each of the 65 requirements has test evidence on local servers. INV-2 has one accepted exception until story 2.4. Open: a CI run of the commit with the pull request's first fixes, and the recorded walkthrough. Where each requirement and each line of "Done when" is met, and the verdict on what is left, are in the retrospective beside this file. The epic is not set to done yet.
