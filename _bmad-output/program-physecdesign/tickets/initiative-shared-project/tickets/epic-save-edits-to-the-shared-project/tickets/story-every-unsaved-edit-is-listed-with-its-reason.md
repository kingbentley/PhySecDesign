---
tracker_id: "SCRUM-424"
id: 3
type: story
title: "Every unsaved edit is listed with its reason"
parent: "epic-save-edits-to-the-shared-project"
covers: ["E01-REQ-21", "E01-REQ-22", "E01-REQ-25", "E01-REQ-26", "E01-REQ-27", "E01-REQ-31", "E01-REQ-54", "E01-REQ-58"]
invariants: ["INV-2", "INV-3", "INV-4"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [2]
refined: true
hitl: false
risk: high
---

# Every unsaved edit is listed with its reason

## Description

When something is not saved, the person can see what, where and why.

**The list.** Choosing the status in the header lists each item not yet saved, with its floor, its state and the reason. Choosing one goes to it.

**Refused.** The value stays on the page with "not saved:" and the reason, and goes out again only once it is changed. When someone else changed the item, nothing more of it is sent. A refused deletion brings the item back.

**Not a refusal.** While the server updates, the edit waits and is sent again by itself.

A save whose reply was lost shows Unsaved here too; story 4 settles it.

## Requirements

- **E01-REQ-21 — The list (parent R18):** WHEN a person chooses the save status, the app shall list each item not yet saved with its kind, its name, its building and floor where it has them, its state and the reason.
- **E01-REQ-22 — Go to it (parent R18):** WHEN a person chooses an item in that list, the app shall show the place where it is edited: its floor with the item selected; for analysis settings its floor with the combined coverage properties; for a placement its floor with the drawing's properties; for capacity settings the Capacity window; and for a deleted item, a floor or a building the floor alone.
- **E01-REQ-25 — Updating (parent R18):** WHEN a save is answered that the server is updating, or that its data is newer or older than the build, the app shall keep the edit Unsaved and send the same request with the same operation identifier again by itself.
- **E01-REQ-26 — Refused (parent R29):** IF the project's store refuses an edit for another reason than E01-REQ-57's, THEN the app shall keep the person's value on the page marked "not saved:" with the reason, and shall send the item's edits again, on the same base version, only when their values differ from the refused ones. An edit refused because a floor or the project holds the most items of its kind shall go again as it is WHEN the store saves a deletion of that kind there.
- **E01-REQ-27 — Refused deletion (parent R29):** IF the project's store refuses a deletion of an item that is still in the project, or a deletion that never went without an answer is refused because the person may no longer edit, THEN the app shall show the item again, marked with the reason.
- **E01-REQ-31 — No longer an Editor (parent R29):** IF a save is refused because the person may no longer edit, THEN the app shall keep the unsaved edits, a value still being typed included, and their list on the view-only page with the reason.
- **E01-REQ-54 — Deleted already (parent R29):** WHEN a deletion is answered that the item is no longer in the project, the app shall take the deletion as done.
- **E01-REQ-58 — Deleting what is not there (parent R29):** WHEN an Editor deletes an item whose addition the project's store refused or that was never sent, or an item known to be deleted by someone else, the app shall drop every edit of it and send nothing.

## Invariants & Boundaries

- Binding invariants: INV-2, INV-3, INV-4, as the epic states them.
- Must not change: the form for buildings and floors and its messages; what a Viewer sees with nothing unsaved.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-21, 22 | One wall being saved, one refused, one with a height half typed, one deletion held back, on two floors | The list has a row for each with kind, name, building and floor, state and reason; choosing the refused one shows its floor with it selected, and the deletion its floor alone | Browser test, with an axe check, at desktop and phone width |
| E01-REQ-21 | Open the list with nothing unsaved; again with a wall half drawn | The line for an empty list, true also with a drawing on the page and with the unfinished wall | Browser test |
| E01-REQ-25 | `updating`, `data_newer_than_build` and `update_not_completed`, each twice and then an answer, and once after a lost reply | Every sending has the same identifier and body; Unsaved, the first with the updating line and the others with the line on the project's data; sent again by itself, then Saved; no "not saved:" | Unit test; browser test for one |
| E01-REQ-26 | A value the store refuses, for each reason it has; then the value corrected | The typed value stays with its own reason; no second request until it is changed; other walls are still saved | Unit test for each reason; browser test for one |
| E01-REQ-57 on the page, INV-3, INV-4 | A wall changed by someone else, and one deleted by someone else; then two more edits of each | The reason on each, the person's last value kept, the other person's in the store, and no further request | Browser test that counts requests |
| E01-REQ-27 | Delete a wall that someone else has changed; delete one after being made a Viewer | The wall is back on the map and in its list, marked with the reason | Browser test |
| E01-REQ-54 | Delete a wall that someone else has deleted | It stays gone, and the header says Saved | Browser test; unit test |
| E01-REQ-57, 58, 27 for a deletion | Delete a wall whose change was refused because someone else deleted it; delete one whose change was refused because someone else changed it | The first goes, nothing is sent, and the header says Saved; the second is back on the map with the reason, and nothing is sent | Browser test that counts requests |
| E01-REQ-58 | Draw a wall whose addition the store refuses, and delete it; do the same with one that was not sent yet | Both go from the page and the list; no request for the deletion; Saved | Browser test that counts requests; unit test |
| E01-REQ-31 | The person is made a Viewer, and in a second run removed from the project, with two edits unsaved and a height half typed | The page is view-only; all three stay listed as "not saved: access changed", the typed text with them; nothing more is sent | Browser test |
| INV-2 | Each reply the change route declares, a 5xx and an unreadable reply | Saved for a success alone, and for a deletion answered `item_not_found` (E01-REQ-54) | Unit test over every refusal code |

Verify: Have another member change a wall first, then change it: the header says Unsaved 1, the list says that someone else changed it, and the typed value is still there.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md, sections Items, Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-12, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. A wrong line here tells a person that work is safe when it is not, or lost when it is saved.
- Extra check for a high-risk story: `REVIEW.md`'s first and fourth questions are answered for each line of the list, with what takes the line away.
- Settled by standing rule 11: "updating", and data newer or older than the build, are not refusals and are sent again by themselves.
- The meaning of each reply is in `src/projects/projectChanges.js` (`changeOutcome`); it is shared with the new sending, not written twice.
- `error.current` holds the other person's version and value. It is not used before story 2.5: an edit sent on that version would write over their work.
- Left to story 2.3: copying a refused value. Left to story 2.5: Conflict in place of "someone else changed this".
- Until story 2.4 a page learns of others' changes only by a reload, so two people on one item will meet that refusal often.
