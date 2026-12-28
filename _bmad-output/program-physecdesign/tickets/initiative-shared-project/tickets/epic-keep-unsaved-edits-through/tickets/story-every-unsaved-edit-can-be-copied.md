---
tracker_id: "SCRUM-435"
id: 3
type: story
title: "Every unsaved edit can be copied"
parent: "epic-keep-unsaved-edits-through"
covers: ["E03-REQ-14", "E03-REQ-15", "E03-REQ-16", "E03-REQ-17", "E03-REQ-19"]
invariants: ["INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [2]
refined: true
hitl: false
risk: medium
---

# Every unsaved edit can be copied

## Description

A person can take an unsaved edit out of the page as text, to type it in again or send it to a colleague.

**Copy.** Every unsaved item in the list has a Copy button, whatever the reason, and the list a "Copy all". The text holds every value that is not saved, whole and by its name.

**On a phone, and without a clipboard.** The buttons fit a phone. Where the browser forbids copying, the text is shown in a field to be copied by hand.

## Requirements

- **E03-REQ-14 — Copy an edit (parent R26):** WHEN a person chooses Copy at an Unsaved item in the list, the app shall put the item's text form on the clipboard and say so.
- **E03-REQ-15 — Copy all (parent R26):** WHEN a person chooses "Copy all" in a list with two or more Unsaved items, the app shall put the text form of each on the clipboard, in the order of the list.
- **E03-REQ-16 — The whole of it (parent R26):** The text form shall hold the item's kind, name, building and floor, its reason, and each value that the store does not have as the page has it, by the name the list uses, unrounded and uncut.
- **E03-REQ-17 — No clipboard (parent R26):** IF the browser does not let the app copy, THEN the app shall show the text form in a field, selected, for the person to copy.
- **E03-REQ-19 — Reasons side by side (parent R26):** WHILE items are refused for different reasons, the list shall show them together, each with its own.

The epic says what "unsaved edit", "unfinished work" and "kept edits" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-5 (true words).
- Must not change: what the list shows, in which order and why; that a row chosen goes to its item; which edits are sent and when.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-14, 16 | An unsaved change and an unsaved addition of each of the eight kinds; a deletion; a half-typed text; a floor's name without an answer | On the clipboard: kind, name, place, reason and each unsaved value by its name; for a change only the changed ones; no identifier; a note of 5,000 characters with line breaks whole; a position with every decimal it has | Unit test of the text form for each kind and value; browser test that reads the clipboard |
| E03-REQ-16, INV-5 | An edit without an answer; one still being sent | "May have been saved" in the text, never "not saved"; no Copy at the second | Unit test; browser test |
| E03-REQ-15 | Four Unsaved items and one Saving | Four texts, in the list's order, an empty line between; "Copied." told to a screen reader | Browser test |
| E03-REQ-15 | One Unsaved item; none | No Copy all; the empty list as today | Browser test |
| E03-REQ-14 | Copy pressed while a height is being typed; a row that goes while Copy has the focus | The field keeps its text and its focus rules as today; the focus goes to the next row | Browser test |
| E03-REQ-17 | No clipboard in the browser; the clipboard refuses | The line and a field with the whole text as it was at the press, selected unless the person has typed or moved on since; Escape closes it and gives the focus back from inside it; never "Copied." | Browser test, 1280 and 375 wide; axe |
| E03-REQ-14 to 17 | The list at 1280, 375 and 320 wide, a name of 100 letters | At 375 and 320 each Copy button at least 44 pixels high; nothing cut off; the row still chooses its item | Browser test; axe; shared classes |
| E03-REQ-19 | One edit refused for its value, one because someone else changed the item, then the role lost with a third unsaved | Three rows, each with its own reason; Copy at each | Browser test |

Verify: Have the server refuse a wall's height and a note: Copy all puts both on the clipboard with their names, places, reasons and typed values.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-12, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. Nothing is sent or removed here. A value missing from the text would be lost by a person who trusts it.
- Write the text forms of all eight kinds into the result file and read them against `ITEM_KINDS`, so that no value is missing.
- `fields` in `src/sync/itemKinds.js` names each value ("the mounting height"). Its `called` for some values is shared, as latitude and longitude of a device are both "the position". Choices are held as codes; the page's words are in the panels and the catalogue.
- What is not saved of a change is what differs from `held` in `src/sync/saveQueue.js`; the page's rows do not carry it today.
- `copyText` in `src/ui/copyText.js` copies and says whether it could; each page keeps its own words and fallback. `InvitePanel.jsx` has a fallback field to follow. A plain HTTP address other than localhost has no clipboard at all.
- A row of the list is one button today (`SaveStatus.jsx`); Copy must stand beside it, not in it. The list keeps the focus on rows by `data-row`.
- Stories 4 and 6 show the same text and buttons in a dialog and a panel, so the text form belongs in a module of its own.
- `editing-controls.mjs` and `every-control.spec.mjs` need the new buttons, as ones that stay for a person who may only view.
