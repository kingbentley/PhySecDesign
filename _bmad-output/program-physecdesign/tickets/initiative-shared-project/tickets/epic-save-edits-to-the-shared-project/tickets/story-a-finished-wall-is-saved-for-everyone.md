---
tracker_id: "SCRUM-422"
id: 1
type: story
title: "A finished wall is saved for everyone"
parent: "epic-save-edits-to-the-shared-project"
covers: ["E01-REQ-01", "E01-REQ-03", "E01-REQ-04", "E01-REQ-05", "E01-REQ-06", "E01-REQ-07", "E01-REQ-08", "E01-REQ-09", "E01-REQ-10", "E01-REQ-11", "E01-REQ-13", "E01-REQ-14", "E01-REQ-15", "E01-REQ-16", "E01-REQ-17", "E01-REQ-18", "E01-REQ-57"]
invariants: ["INV-1", "INV-3", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: []
refined: true
hitl: false
risk: high
---

# A finished wall is saved for everyone

## Description

What an Editor draws as a wall or a solid obstruction is kept on the server without a Save button.

**The path.** Adding, changing and deleting go through story 2.1's one change route, each as one operation with an identifier and a base version. The project's store gets the table that every later kind of item uses.

**The page.** A drawing that is finished, a choice, a released drag and a deletion are sent at once. A second edit waits until the first is saved and builds on it; when someone else changed the wall first, neither is sent again. Opening the project shows what the store holds.

What a person sees of saving, and typed values, are story 2. Devices, routes and the rest are still lost when the page closes, so nothing reaches `develop` before story 9.

## Requirements

- **E01-REQ-01 — Saved without a button (parent R18):** WHEN an Editor commits an edit to an item other than a building or a floor, the app shall send it to the project's store without the person asking for a save.
- **E01-REQ-03 — A drag is one change (parent R18):** WHILE an item or a slider is held, the app shall send none of its intermediate values.
- **E01-REQ-04 — Items of their own (parent R18):** The project's store shall hold each row of the table Items as an item with its own version.
- **E01-REQ-05 — Seen by others (parent R18):** WHEN a member opens the project in another browser, the app shall show every item with its saved values.
- **E01-REQ-06 — Lasting (parent R29):** WHEN the browser has been closed and the service restarted, every acknowledged edit shall be there at the next opening.
- **E01-REQ-07 — Only what changed (parent R18):** WHEN an Editor changes part of an item, the operation shall name that item, the version it was based on and the changed values alone.
- **E01-REQ-08 — Edited again while saving (parent R18):** WHEN an item is edited while an earlier edit of it is on its way or unanswered, the app shall send the later value once the earlier one is saved, based on the version that save made.
- **E01-REQ-09 — Delete (parent R18):** WHEN an Editor deletes a route, an obstruction or a zone, the project's store shall delete it as one operation.
- **E01-REQ-10 — Identifiers of deleted items (parent R29):** IF an addition names the identifier of a deleted item, THEN the project's store shall refuse it.
- **E01-REQ-11 — Wrong values (parent R29):** IF a value breaks the rules for its item, THEN the project's store shall refuse the operation naming the field, without cutting or adjusting the value.
- **E01-REQ-13 — How many (parent R29):** IF an addition would give a floor more than 5,000 devices, 5,000 routes, 100 obstructions, 100 zones or 100 notes, THEN the project's store shall refuse it with the limit named.
- **E01-REQ-14 — Where a text came from (parent R18):** The project's store shall answer each text of an item with its source: agent when a token wrote it, file name or PDF text for what an import read, and otherwise member.
- **E01-REQ-15 — Who may not (parent R18):** IF a Viewer, a non-member or a read-only access token sends a change of any kind of item, THEN the server shall refuse it and save nothing.
- **E01-REQ-16 — Agents (parent R18):** WHEN a read-and-draft access token whose owner is an Editor sends a change of any kind of item, the project's store shall save it and mark it as made with that token.
- **E01-REQ-17 — Change log (parent R18):** WHEN an operation is applied, the project's store shall append one change-log entry with each item's values before and after, a deleted item's included.
- **E01-REQ-18 — Last activity (parent R18):** WHEN an edit of any kind of item is saved and the installation can be reached, both project lists shall show its time as the project's last activity.
- **E01-REQ-57 — Changed by someone else (parent R29):** IF an edit is refused, or read as not made or as changed since, because someone else changed or deleted the item, THEN the app shall keep that edit and every later edit of the item Unsaved and send none of them.

## Invariants & Boundaries

- Binding invariants: INV-1, INV-3, INV-5, as the epic states them.
- Must not change: how buildings and floors are added and renamed; what a wall does to camera coverage; the package with no server.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01, 04, 05, 09 | Draw a wall and an obstruction, clear "Blocks camera views" on one, delete the other; open the project as a second member | The wall is there with its last values, the deleted one is gone; one item and one version for each | Server test; browser test with two members |
| E01-REQ-06 | Close the browser, restart the store, open the project | The same walls, and nothing added to the change log | Server test with a restart; browser test |
| E01-REQ-03 | Drag a corner through ten positions and release it | No request while it is held; one after, with the last position | Browser test that counts requests |
| E01-REQ-07 | Change the height alone | The request holds the identifier, the base version and the height; the name keeps its source | Server test; unit test of the page's part |
| E01-REQ-08 | Change a wall twice, the first answer held back and then given | The second request is sent after the answer, on the version it gave; the second value stays | Unit test; browser test |
| E01-REQ-57, INV-3 | Change a wall twice, the first held back and then refused because another member changed it | No second request, also after a third change; the store holds the other member's value; the page holds the person's last one | Unit test; browser test that counts requests |
| E01-REQ-26 in the page's queue | Send a bad value, set a good one while it is on its way, then let the refusal come | The good value goes out by itself on the same base version, and is saved | Unit test |
| E01-REQ-10 | Delete a wall, then add one with its identifier; the same deletion sent twice | The addition is refused as used; the second deletion with the same operation answers the first result | Server test |
| E01-REQ-11 | A wall of one point, an outline that crosses itself, a height of 0 and of 51, a name one character too long | Each refused with the field named; nothing saved or cut | Server test on the shared rules |
| E01-REQ-13 | The 101st obstruction on a floor | Refused, with the limit of 100 named | Server test |
| E01-REQ-14, 16 | A read-and-draft token of an Editor adds a wall; a member then renames it | Name source agent with the token, then member with the account | Server test |
| E01-REQ-15 | Each action as a Viewer, a non-member, with a read-only token, with a draft token of a Viewer, from another origin, and from a page of another account | Refused; items, log and project row the same before and after | Server test |
| E01-REQ-17, INV-1 | An addition, a change and a deletion; an operation of two items with one stale; a log entry made to fail | One entry each with the values before and after; for the pair and the failure, nothing changed | Server test |
| E01-REQ-18 | A wall saved | Both project lists show its time | Server test |
| INV-3 | Two pages change one wall from one version | The second is refused with the wall as it is now; the first value stays | Server test |
| INV-5 | Every step above in a shared project | The browser's storage holds nothing of the project | Browser test |

Verify: Draw a wall in one browser: a second member who opens the project sees it. Drag its corner: only the final shape is sent.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md, sections Items, Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 6 The status language
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-2, AD-5, AD-7, AD-12, AD-20, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. The shape of every later kind of item, and the access rules over it.
- A refusal for a stale version carries the current one (`error.current`). Taking it as the base of the next edit would write over the other person's work.
- Extra check for a high-risk story: the route is run with each action against every kind of caller, and the store compared before and after.
- Walls come first because they have every way of editing (drawing, dragging, typing, a choice, deleting) and depend on no other item.
- A project made since story 2.1 opens with this build and takes a wall without being created again: tested with a store filled by the build before.
- The rules for outlines (crossing edges, shortest edge, area) are in `src/projectModel.js`. They move to `shared/` so that page and server use one copy (C6); zones and the analysis area need them in story 7.
- The prototype's identifiers have a prefix (`barrier-…`); the server takes a bare UUID.
