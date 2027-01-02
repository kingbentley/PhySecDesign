---
tracker_id: "SCRUM-459"
id: 5
type: story
title: "Unsaved work on a deleted floor can be added again, and the whole is described"
parent: "epic-buildings-and-floors"
covers: ["E06-REQ-61", "E06-REQ-62", "E06-REQ-63", "E06-REQ-64", "E06-REQ-65", "E06-REQ-66", "E06-REQ-67", "E06-REQ-68"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [4]
refined: true
hitl: false
risk: high
---

# Unsaved work on a deleted floor can be added again, and the whole is described

## Description

The panel of a deleted floor gets its second way out. The floor is added again, as a new one, with everything that the page still has on it.

**Why.** Only an empty floor can be deleted. The one case in which much is lost is a person who worked on it without a connection.

**Kept edits** of a deleted floor stay in the offer. They can be copied or discarded.

**The whole** is then shown with two people, and the manual says how floors are loaded and deleted.

## Requirements

- **E06-REQ-61 — Added again (parent R1):** WHERE a deleted floor holds unsaved work, the app shall offer an Editor to add it again as a new floor with its name, its drawing's place, its analysis settings and every item that the page has on it, each under a new identifier.
- **E06-REQ-62 — Its building is gone too (parent R1):** WHERE the building of that floor was deleted too, the app shall add the floor in the building of that name, or else in a new one with that name.
- **E06-REQ-63 — The floor first (parent R1):** WHILE the store does not have a floor, the app shall hold back every addition on it, and say what it waits for.
- **E06-REQ-64 — All of it, or the old (parent R1):** WHEN a floor is added again, the app shall let the deleted one go only in the step in which the new one is on the page with everything.
- **E06-REQ-65 — If the new floor is refused (parent R1):** IF the server refuses the new floor or an item on it, THEN the app shall keep it on the page as Unsaved with the reason.
- **E06-REQ-66 — Kept for another account (parent R1):** WHEN the app keeps unsaved edits in the browser, it shall keep those on a deleted floor, and "Put back" shall leave them in the offer with that reason, to be copied or discarded.
- **E06-REQ-67 — Two people at once (parent R24):** WHEN two people delete one floor, or each one of the last two floors, at the same time, the project shall keep at least one floor, and each page shall say what became of its own deletion.
- **E06-REQ-68 — Manual (parent R1):** The user manual shall say how a floor or a building is deleted, what stands in the way, what happens to unsaved work on one that someone else deletes, and that floors are loaded when they are first opened.

The epic says what "loaded", "reading", "check", "news", "in use" and "begun" mean, and has the tables, the rulings and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (not loaded is not empty), INV-2 (each on its own floor), INV-3 (nothing unsaved goes unseen), INV-4 (deleted only on purpose and only empty), INV-5 (no more told than before). The invariants of version 6 stories 2.3, 2.4, 2.5 and 2.27 stay in force.
- Must not change: the two ways out that story 3 built; the form of kept edits; the order in which other items are sent.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E06-REQ-61, INV-2 | A deleted floor with unsaved devices, routes between them, a note on one, walls, a zone, changed analysis settings, a drawing's place, and a wall that a colleague had deleted while it was edited | One new floor with its name and all of these, each with a new identifier; the routes and the note name the new devices; the store has it after the saves, and nothing under an old identifier | Unit test; server test; browser test at both widths |
| E06-REQ-61 | The panel counts the items; a name alone; without the right to edit; pressed twice; while something is being drawn on it | The number; the offer without items; not offered; one floor; the line what to finish first | Unit test for each |
| E06-REQ-62 | The building deleted too; a new one of that name there by now; two floors of it added again | A new building with the floor as its first; in the one that is there; both in one building | Unit test for each; server test |
| E06-REQ-63 | The floor's addition without an answer, refused as the name is taken, refused as the project is full; then corrected | Nothing on it is sent before the floor is saved; each waits, with the line; then all go | Unit test for each |
| E06-REQ-64, INV-3 | The page fails as it shows the new floor; the role goes as the button is pressed | The old floor and all its items still listed; nothing done | Unit test for each |
| E06-REQ-65 | One device of the new floor refused | Unsaved with its reason; the rest saved | Unit test |
| E06-REQ-66 | Another account signs in while a page holds unsaved items on a deleted floor; the first is back: the offer, "Put back", Copy, Discard | Kept; left with the reason that it was deleted; copied; gone | Unit test; the random runs of putting back with deleted floors; browser test |
| E06-REQ-67 | Two people delete one floor, and each one of the last two, in both orders, with lost answers | One floor is left; each page says what became of its own | Server test; browser test |
| The whole | Every line of the epic's Done when, with two people at 1280 and at 375 | Met, with the floor readings counted | Browser test for the first; a walk through the app for the rest, in the result file |
| E06-REQ-68 | The manual's text | Chapters 5, 7 and 9, and the PDF | Read against the app, each step done as written |
|  | Put in once: a route that keeps an old device; the old floor let go first; an item sent before its floor; a kept edit of a deleted floor called saved | A test fails for each | Faults put in, named in the result file |

Verify: Cut the network of one page and place three devices and a cable route on an empty floor; delete that floor in another browser; connect again: the first page says so. Choose "Add it again as a new floor, with 4 items": both pages have a new floor of that name with the three devices, numbered by the server, and the route between the same two.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/epic-buildings-and-floors.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-1, FR-42, FR-60, FR-68
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 7.1 Plan workspace (S-03), 8.5 Connection loss and conflicts
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, row "Plan workspace with device inspector" (S-03)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-2, AD-5, AD-6, AD-7, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. It writes many items at once from what one page has, and lets the old ones go.
- Separate review: yes, a `bmad-code-review` by a fresh agent. Its first question: is there a moment, or an answer, after which an item is on neither floor?
- One check beyond the criteria: the random runs of stories 2 and 3 once with ten times the seeds, with floors added again among the steps.
- Words: "Add it again as a new floor, with ‹n› items", "‹floor› was added again and is being saved.", and the line of an item that waits, from the epic's Notes.
- Tests touched: `server-tests/put-back*`, `project-kept-random`, `project-save-names`, `project-floors-random`, `project-place-deletion`; `tests/put-back`, `kept-offer`, `place-deletion`; `browser-tests/project-deleted-floor`, `put-back`, `every-control`. New: `tests/floor-again.test.mjs`.
- Older browser tests that it could break: `put-back`, `kept-offer`, `another-account`, `project-changes` (a new floor that waits to be saved).
- Closes in `deferred-work.md`: what an edit of a deleted building or floor offers; kept edits that name floors.

**How it can be done with what is there** (read on 2027-01-01, `site-studio/src/`). Pointers, not a design.

- What is on the page of the deleted floor is what goes: after story 3 that is the person's alone. `objectOf`, `names` and `withDevicesOf` of `itemKinds.js` know how each kind names devices. The drawing's image goes with the floor's plan, as it is on this page alone.
- `choose` of the save queue does the same for one item: the new on the page first, the old let go second, in one step for the person. This is the same for all of a floor.
- `awaited` of the save queue holds back what names an item that is not saved: an addition has to wait for its floor in the same way. The line is there ("Waiting for ‹name› to be saved.").
- With its building gone, the floor goes as the first floor of a new building, whose addition makes both (`brings`).
- An entry of an item on a deleted floor is an addition or a change like any other, with `why` where the queue knows one. `decidePutBack` finds no place for it once the floor is gone from the project. The form keeps its number.
