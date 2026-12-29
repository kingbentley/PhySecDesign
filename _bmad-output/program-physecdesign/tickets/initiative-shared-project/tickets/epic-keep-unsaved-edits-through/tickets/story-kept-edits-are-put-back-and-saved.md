---
tracker_id: "SCRUM-439"
id: 7
type: story
title: "Kept edits are put back and saved"
parent: "epic-keep-unsaved-edits-through"
covers: ["E03-REQ-31", "E03-REQ-32", "E03-REQ-33", "E03-REQ-34", "E03-REQ-35", "E03-REQ-36", "E03-REQ-37", "E03-REQ-38", "E03-REQ-40"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [6]
refined: true
hitl: false
risk: high
---

# Kept edits are put back and saved

## Description

An Editor puts the kept edits back on the page with one press, and they are saved like any other.

**Put back.** Changes, additions and deletions, names of buildings and floors among them, become the page's own unsaved edits again, on the version they were made on. Nothing goes out before the press.

**Changed meanwhile.** An item that someone changed or deleted since is left alone. The edit stays in the offer to be read and copied. Choosing between the two values comes with version 6 story 2.5.

**Already saved.** What the project holds as it was typed leaves the offer, and the page says so.

The user manual tells what the whole of version 6 story 2.3 does.

## Requirements

- **E03-REQ-31 — Put back (parent R18):** WHEN an Editor chooses "Put back", the app shall make the kept edits the page's own unsaved edits, on the versions they were made on, and save them as any other.
- **E03-REQ-32 — Never by itself (parent R29):** The app shall put no kept edit back, and send none, before the person chooses it.
- **E03-REQ-33 — Changed meanwhile (parent R29):** IF an item was changed or deleted since the kept edit was made, THEN the app shall not put that edit back, but leave it in the offer with the reason and Copy.
- **E03-REQ-34 — Saved after all (parent R29):** WHEN the project already holds a kept edit as it was made, the app shall take it out of the offer and say that it was saved.
- **E03-REQ-35 — Saved once (parent R29):** WHEN the same kept edits are put back in two tabs, each of them shall be saved once.
- **E03-REQ-36 — View only (parent R26):** WHILE the person may not edit the project, the offer shall have no "Put back".
- **E03-REQ-37 — What is only copied (parent R29):** The offer shall show a half-typed text to be copied and not put back.
- **E03-REQ-38 — Manual (parent R29):** The user manual shall say what happens to unsaved edits on leaving, without a network, when access changes and when another account signs in, how long they are kept, and how to remove them.
- **E03-REQ-40 — One edit of an item (parent R29):** IF the page has an unsaved edit of the item, or a later kept edit of it is put back, THEN the app shall leave the kept edit in the offer with that reason and Copy.

The epic says what "unsaved edit", "unfinished work" and "kept edits" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (its own account only), INV-2 (not lost in silence), INV-3 (nothing overwritten), INV-5 (true words).
- Must not change: the offer for an account that may only view, but for its missing button; how an edit is sent and refused; the numbers the server gives to devices; the unsaved edits already on the page.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-31, 32 | A changed height, a new wall, a deleted zone, a new analysis area, retention, a placement; the first account opens the project and does nothing for a minute; then Put back | No request in that minute; then each Saved and equal to what was typed, one entry each in the change log under the first account; the offer and its storage gone | Browser test, 1280 and 375 wide |
| E03-REQ-31 | A new device, and a new route and a new note on it | The device first, then the two; the device's number from the server; no "Waiting" left | Browser test; unit test |
| E03-REQ-31 | A new name of a floor, a new building, and a new floor in it | One request for the building with its first floor, then the floor in it; the name on the version it was made on; none opened by itself; one entry each in the change log | Browser test; unit test |
| E03-REQ-33, INV-3 | A kept name of a floor that someone else renamed since; a kept new name that another floor has taken since | The first left in the offer, changed since; the second put back, refused by the store and in the list of unsaved edits with that reason, its row opening its form | Unit test; browser test for the second |
| E03-REQ-31 | A kept new building or floor, with 100 buildings or 250 floors on the page | Left in the offer with that reason; nothing sent | Unit test |
| E03-REQ-40, INV-2 | Put back while the page has an unsaved edit of another item, and one of the same item | Both saved; the kept edit of the same item stays in the offer with its reason, also once the page's own is saved | Unit test; browser test |
| E03-REQ-40, INV-2 | Two entries from two tabs, each with another height for one wall | The later one saved, the earlier in the offer with its reason and Copy | Unit test; browser test |
| E03-REQ-31, INV-3, INV-5 | A height 4 that was sent without an answer and made, then 5 typed and kept; the same with a new wall; the same, and changed by another member since | The 5 saved on the version that the 4 made; the wall once, with the 5; left in the offer, changed since | Unit test for each; browser test for the first |
| E03-REQ-31 | A deletion that was refused for access before it was kept | In the offer to be read; not deleted by Put back | Unit test |
| E03-REQ-31, INV-1 | The offer open, another account signs in in another tab, and Put back is pressed | Nothing saved for the other account; the edits are kept for the first again | Browser test |
| E03-REQ-31, INV-2 | Put back, and the network is gone; then a reload | Unsaved with the banner; the browser's warning | Browser test |
| E03-REQ-33, INV-3 | Another member changed one wall, deleted a second and left a third; Put back | The third Saved; the first two still offered with their reasons and Copy; the other member's value in the store | Browser test |
| E03-REQ-33, INV-3 | The item is changed after the project was opened and before Put back is pressed | The store refuses; "someone else changed this" in the list of unsaved edits, their value in the store | Browser test; unit test |
| E03-REQ-33 | A kept addition whose floor, device or building is no longer there, nor among the kept additions | Left in the offer with its reason; nothing sent | Unit test |
| E03-REQ-34, INV-5 | An edit that was on its way as the page went, and was made; the same, and changed by someone since; a new wall that was made and deleted since | "Saved after all", and gone from the offer; may have been saved and changed since; saved and deleted since. No second wall | Unit test for each; browser test for the first |
| E03-REQ-35 | Two tabs with the offer; Put back in both, one after the other and at once | One entry for each in the change log; none lost; a tab that came second says that nothing is left | Browser test; unit test |
| E03-REQ-36 | The first account comes back as a Viewer; and becomes one with the panel open | No Put back; Copy and Discard stay | Browser test |
| E03-REQ-37 | A half-typed text among the kept edits; Put back | It stays in the offer with Copy | Browser test |
| E03-REQ-31 to 35 | Random runs: edits, accounts that change, others at work, lost replies, Put back at any moment | No edit gone without being offered, saved or refused with its reason; no other person's value written over; nothing made twice | Unit test, on the random runs of story 2.2 |
| E03-REQ-38 | The manual's chapters on designing, on signing in and on troubleshooting, and the README | Each says what the build does; the sentence that a removed role's edits wait for the role is corrected; the PDF is rebuilt | Read |

Verify: Keep edits of two walls, have another member change one, and sign in as the first member: Put back saves the one, and the other stays in the offer as changed since, with the other member's value in the store.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-12, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. A fault writes over another person's work, makes an item twice, or loses the edits between storage and page.
- Extra check for a high-risk story: the whole of the epic's "Done when" walked through by hand with two accounts at 1280 and 375 wide, and written into the result file.
- Take the entry out of storage and put the edits on the page in one step, under the browser's lock for tabs (`navigator.locks`) where there is one, and see first that it is still there. A plain HTTP address has no such lock; the version and the identifier then keep each edit from being saved twice.
- The queue takes the page's state as opened for what the store holds, and any later state for an edit (`take` in `saveQueue.js`). So edits put back after the opening are found by themselves. What it needs besides is the base version: put back only an item whose version now is the kept one, or the one that the kept sending without an answer made.
- `whatBecame` in `src/sync/arrived.js` says what a version means. For a kept addition that had no answer, the queue has to know that it may have arrived (`openAdditions`), or a used identifier would be called a plain refusal.
- `ITEM_KINDS` has `shown`, `values`, `list`, `names` and `write`, from which an item of any kind is put on a floor. `withPutBack` puts deleted ones back.
- Names of buildings and floors are kinds of `ITEM_KINDS` since story 8, but are in no floor's list: a building and a floor are put into the project itself, a building with its first floor, before anything in them.
- A kept device has a number that was a guess; it is worked out again (`withPlaced`).
- 2026-12-28, from story 5's separate review (Claude, accepted on the product owner's instruction): an edit whose change had no answer holds `base`, the item's values at `version` (the head of `account/keptEdits.js`). Judge it as `whatBecame` does in the live queue, by the whole item: the store's item at the next version is this person's own only if it is `base` with one of `sent` over it. A version and the sent values alone are not enough (INV-3).
- First step, ruled 2026-12-28 (Claude, accepted on the product owner's instruction): one list of unanswered sendings, each with its action, its values and the version it was made on, takes the place of `sentBefore`, `openAdditions`, `isDeletionOpen` and `lost` in `sync/saveQueue.js`. This story puts kept edits back by exactly this, and five faults of story 5 came of keeping it in four places. Tests it must meet (the first four are in `server-tests/project-save-kept.test.ts`):
  - a deletion that can no longer arrive is not kept, the version's move found by a reading or by a refusal;
  - every earlier addition that may have been saved is kept once a reading finds the item changed since;
  - the person's own deletion that arrived late, under a later change without an answer, stays kept once the item is found gone;
  - the values of the request that `meet` makes up are not kept as sent;
  - left to be fixed here: the person's own change arrives late, a colleague changes the item, and the person's deletion is what is looked for. The change that was made must be in `sent`, and the list must not call it someone else's alone.
  Proof: requests, rows and entries as before on the same seeds, but for the last case.
- A kept deletion of an addition that had no answer has no `version`, and the addition's values in `sent`.
- The page's items are those of its opening; until story 2.4 nobody else's later change is on it. The store's check of the version is what holds.
- `error.current` of a refusal is still used nowhere (story 2.2).
- Manual: `docs/user-manual/06-signing-in-and-your-account.md` ("Sign out"), `07-designing.md` ("What is saved"; "Add buildings and floors", as story 8 changed the form), `09-troubleshooting.md` ("Part of my design is missing", "A change stays Unsaved"). Earlier stories note there what they changed only if this one is not merged with them.
- 2026-12-29, from story 6's separate review (Claude, accepted on the product owner's instruction): "Put back" goes through `run` of `account/sessionFor.js` (`forAccount` of `account/keptContext.js`), as "Discard" does: it does its work in `act`, without `orSilent`, shows that it is reading, takes one press at a time, and is taken back by Cancel, Escape, Close and the panel going (`pressFor` and `takeBack` in `account/KeptNotices.jsx`). `run` answers 'unknown', and does nothing, where a reading sent later than its own found another account or none; "Put back" relies on that.
- 2026-12-29, the same: `takeKept` (and `watch.discard`) answers the rows that it really took out. Put back those alone: one whose entry could not be written back stays in the offer and is not put on the page.
- 2026-12-29, the same: "‹name› was saved after all." cannot stand in a notice or a row when the last row goes, as the notice and the panel go with it. It stands in a live region of `KeptNotices.jsx` that is outside the notices, where the notice was, and is on the page from the start; while the panel is open and rows are left, in the panel too. It goes when the page is left.
