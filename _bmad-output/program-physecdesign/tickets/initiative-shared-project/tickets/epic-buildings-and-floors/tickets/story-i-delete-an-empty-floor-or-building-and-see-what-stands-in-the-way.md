---
tracker_id: "SCRUM-458"
id: 4
type: story
title: "I delete an empty floor or building, and see what stands in the way"
parent: "epic-buildings-and-floors"
covers: ["E06-REQ-50", "E06-REQ-51", "E06-REQ-52", "E06-REQ-53", "E06-REQ-54", "E06-REQ-55", "E06-REQ-56", "E06-REQ-57", "E06-REQ-58", "E06-REQ-59", "E06-REQ-60"]
invariants: ["INV-3", "INV-4"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [3]
refined: true
hitl: false
risk: medium
---

# I delete an empty floor or building, and see what stands in the way

## Description

In the managed list each building and floor gets a Delete control. The page asks once more, sends the request, and waits.

**Refused** means that nothing has changed. The page shows what the floor holds, with names and numbers, so that the person can look at it.

**No answer** is said as it is: nobody knows yet whether it was deleted. The page asks again with the same request, so it is never done twice.

**Without a server** a named revision that is restored no longer takes away floors that were added since, nor puts old names back.

## Requirements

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

The epic says what "loaded", "reading", "check", "news", "in use" and "begun" mean, and has the tables, the rulings and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-3 (nothing unsaved goes unseen), INV-4 (deleted only on purpose and only empty). The invariants of version 6 stories 2.3, 2.4, 2.5 and 2.27 stay in force.
- Must not change: removing a floor in the package with no server, with its question and its undo; the Remove control of a building or floor that was never saved; what the store decides.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E06-REQ-50 | Manage, then Delete at a floor and at a building; Cancel; Escape; a Viewer; during an alignment | The question with its words; nothing sent; no control; not usable | Browser test |
| E06-REQ-51 | One floor; one building with two floors; a second floor that is a deleted one still shown | The reason at the control, read by a screen reader; a press sends nothing | Unit test; browser test |
| E06-REQ-52, INV-3 | A device not sent, one in Conflict, a name not saved, a wall half drawn, a form open; the same on another floor | The line, nothing sent; sent | Unit test for each; browser test for two |
| E06-REQ-53 | The answer held: another floor chosen, an item added on the floor, a colleague's news of it, the page's own news of the deletion before the answer | "Deleting…"; the floor as it was; afterwards by story 3's table; told once | Unit test for each; browser test |
| E06-REQ-54 | Refused for 1 and for 25 records of three kinds; for floors; as renamed since; as the last one | The lines; numbers and names, "and ‹n› more"; the floor as it was, another floor and the map untouched | Unit test for the lines; browser test at both widths |
| E06-REQ-55 | No answer, then deleted, refused, not found, session ended, role lost; the page hidden; the same request in the end | "not known yet"; the same identifier each time; then what became of it, and never "not deleted" where it may have been | Unit test for each; browser test for the first two |
| E06-REQ-56 | A colleague deleted it first, before and after the news came | "was deleted already"; or the control is gone | Unit test |
| E06-REQ-57 | The floor shown is deleted: another loaded, none loaded, the next without an answer, the only one of its building | The next floor is opened, and the deleted one goes then; until then it stays with its line | Unit test; browser test for the first two |
| E06-REQ-58, 59 | After a deletion, a refusal and Cancel: for a floor between two, the last of a building, a building; at 1280 and 375; axe | The focus on the next floor's control, else on "Add floor" or "Add building"; on the refusal's heading; on Delete. One announcement | Browser test, keys alone, with the shared-class and axe checks |
| E06-REQ-60 | Without a server: a revision, then a floor added, one removed, a building renamed, a wall moved; restore; undo | The added floor and the new name stay, the removed floor is back, the wall is as in the revision; undo gives the design before the restore | Unit test; a look at the page with no server |

Verify: Press Manage and delete an empty floor: after "Deleting…" it is gone and the focus is on the next control of the list. Try a floor that a colleague has just put a camera on: refused, with the camera named, and the floor is as it was. With one floor left, the control says why it cannot be deleted. Do the first two at 375 wide with the keyboard alone.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/epic-buildings-and-floors.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-1, FR-42, FR-60, FR-68
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 7.1 Plan workspace (S-03), 8.5 Connection loss and conflicts
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, row "Plan workspace with device inspector" (S-03)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-2, AD-5, AD-6, AD-7, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. The store alone decides, so a fault here misleads a person and deletes nothing that is used.
- Separate review: no. What could lose data was reviewed with stories 2 and 3, and the page holds nothing new but a question and an answer. The review of the whole story looks at it.
- Words: the lines of the epic's Notes under "Deleting", "Not offered", "Refused" and "Restore without a server".
- Tests touched: `tests/project-history`, `project-model`, `shared-project`; `browser-tests/editing-controls.mjs` and `every-control` (two new controls, what each saves), `view-only` (they are gone for a Viewer), `shared-classes`. New: `tests/place-deletion.test.mjs`, `browser-tests/delete-floor.spec.mjs`.
- Older browser tests that it could break: `project-changes`, `shared-project` (the managed list), `put-back`, `unsaved-list` (the list's controls and focus).
- Closes nothing in `deferred-work.md`.

**How it can be done with what is there** (read on 2027-01-01, `site-studio/src/`). Pointers, not a design.

- `FloorManager.jsx` has a question for removing a floor without a server, a Remove control for what was never saved, and `focusNext` for the focus. The shared project's Delete is a third case with a handler of its own; the words differ on purpose.
- The request is made as the queue makes one (`operationIdFor`, `sendChange`, `changeOutcome` of `projectChanges.js`) and repeated by `waitAfter`. Its states (asked, sent, not known, answered) are a small table in a module without React: each answer, the news before it, a second press, the page left.
- Once deleted, or found gone, it goes to the same function as the news of it (story 3), with the version that was named. Then a check at once.
- Whether anything is unsaved on the floor is story 3's question, without "is shown".
- `restoreRevision` in `App.jsx` puts the revision's design in place as it is. A function beside `projectHistory.js` joins it with the present buildings and floors by identifier.
