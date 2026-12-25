---
tracker_id: "SCRUM-425"
id: 4
type: story
title: "A save without an answer settles by itself"
parent: "epic-save-edits-to-the-shared-project"
covers: ["E01-REQ-23", "E01-REQ-24", "E01-REQ-29", "E01-REQ-30", "E01-REQ-52", "E01-REQ-53", "E01-REQ-55", "E01-REQ-61", "E01-REQ-65"]
invariants: ["INV-2", "INV-3", "INV-4"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [3]
refined: true
hitl: false
risk: high
---

# A save without an answer settles by itself

## Description

A save that got no answer may have been made. The page says so, and finds out by itself.

**No answer.** The same request is sent again with the same identifier, so it is made once. One too old to be sent again is looked for in the project.

**Session ended.** Edits stay on the page and are sent once the same account is back. One that had no answer before is still said to be possibly saved, whatever the refusal.

**Buildings and floors** saved by story 2.1's form are in the same status and list. The form still settles them; once it is closed, the page looks in the project itself.

## Requirements

- **E01-REQ-23 — Lost reply (parent R18):** IF a save of an item other than a building or a floor gets no answer, or an answer that says it may have been saved, THEN the app shall send the same request with the same operation identifier again by itself until it is answered.
- **E01-REQ-24 — Applied once (parent R29):** WHEN a request that was applied within the last 24 hours arrives again, the project's store shall answer the first result and apply nothing.
- **E01-REQ-29 — Buildings and floors count too (parent R18):** WHILE an addition or a rename of a building or a floor is being saved or may have been saved, the header status and its list shall include it.
- **E01-REQ-30 — Session ended (parent R29):** IF a save is refused because the session ended or must first set up two-step verification, THEN the app shall keep every unsaved edit on the page and send it once the same account can use the page again.
- **E01-REQ-52 — Refused after a lost reply (parent R29):** IF an edit without an answer is then refused before the project's store has looked at it (the session, two-step set-up, the person's role, or another account), THEN the app shall keep saying that it may have been saved and, for the role, read the project once to find out.
- **E01-REQ-53 — Too old to send again (parent R29):** IF an unanswered request is more than 24 hours old, or is refused because of its identifier's time, THEN the app shall read the project and decide from what it holds whether that change was made.
- **E01-REQ-55 — A closed form (parent R29):** WHEN the form for a building or a floor is closed after a save without an answer, the app shall look for that change in the project, show it when it is there, and then take it off the list.
- **E01-REQ-61 — Whose reading it is (parent R29):** The app shall take a reading of the project as an answer about an edit only when the session is then confirmed to be the page's account, and otherwise as no reading.
- **E01-REQ-65 — Deleting what is on its way (parent R29):** WHILE the addition of an item is on its way or unanswered, the app shall hold a deletion of that item, send it once the addition is saved, and drop both when the project's store refuses the addition.

## Invariants & Boundaries

- Binding invariants: INV-2, INV-3, INV-4, as the epic states them.
- Must not change: the form for buildings and floors, its messages, that it sends nothing by itself, and that Cancel never writes; what story 12.1 made other pages say.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-23, 24 | The change is made and its reply dropped; and answered `may_have_been_saved` | Unsaved with "may have been saved"; the same request is sent again by itself; then Saved; one item, one log entry | Browser test; server test |
| E01-REQ-23 | No answer five times running | Sent after 2, 5 and 15 seconds and then every 30, each time the same request | Unit test with a clock of its own |
| E01-REQ-53 | An addition more than 24 hours old, and one refused `operation_expired`: there as sent; there with other values; not there; not there and its identifier used | Saved; Saved with the server's values on the page; sent as a new request; "has been deleted since" | Unit test for each |
| E01-REQ-53, 57, INV-3 | The same with a second edit or a deletion waiting behind it, and the item changed by someone else since | Nothing more is sent; both edits stay on the page; the other person's value stays in the store | Unit test for each |
| E01-REQ-53 | A change, the same: one version on with the sent values; one on with others; the base version; further on; gone | Saved; "someone else changed this"; sent as a new request; "was changed since"; "was deleted since" | Unit test for each |
| E01-REQ-53 | A deletion, the same: gone; there on its base; there on a later version | Done; sent as a new request; the item is back with the reason | Unit test for each |
| E01-REQ-61 | An edit without an answer; the project is read while the browser's session is another account's, and while the session cannot be read | The reading settles nothing: "may have been saved", the role as it was, and nothing sent for the other account | Unit test; browser test with the session changed by a request, so that no other tab tells the page |
| E01-REQ-65 | Delete a wall whose addition is held back, then answered; the same with its reply dropped | The deletion waits, then goes on the version the addition made; the wall is gone in the store; one entry each | Unit test; browser test |
| E01-REQ-65 | The same, and the addition is refused by the store; and by the gate for the session | Dropped both, and Saved; kept both, and sent after signing in again | Unit test |
| E01-REQ-29 | Add a floor with the answer held back, then dropped | "Saving 1", then "Unsaved 1" with the floor's name and the line that points to its form; nothing sent by itself; Saved once the form settles it | Browser test |
| E01-REQ-55 | The same, then Cancel: once with the floor made, once not, once with the project not readable | The floor appears and the row goes; the row goes; the row stays and says to reload. No second addition is sent | Browser test |
| E01-REQ-30, INV-4 | The session ends, and in a second run asks for two-step set-up, with two edits unsaved; the person completes it in the dialog | Both stay on the page, each run with its own reason, and are then sent and saved | Browser test |
| E01-REQ-52, INV-2 | An edit made but its reply dropped; then, in a run each, the session ends, two-step set-up is asked for, the answer is that another account is signed in, the person is made a Viewer, the person is removed; the last two also with the project not readable | "This may have been saved" with the line for that run, never "not saved:", and nobody removed is told to reload; for the Viewer the one reading settles what it can; after the first two are settled, Saved and one log entry. A deletion without an answer does not bring the item back | Browser test for the session, the Viewer and the removal; unit test for each |
| INV-3 | A lost reply to a change, then someone else's change, then the repeat | The first result is answered; the other person's value stays in the store | Server test |

Verify: Lose the reply to a wall's save: the header says Unsaved 1, the list says why, and it turns to Saved by itself, with one entry in the change log.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md, sections Items, Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-12, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. A fault doubles a change, or says "not saved" of one that is.
- Extra check for a high-risk story: the random check of story 2 is run again, now with every edit ending Saved and equal to the store.
- The gate refuses for the session, set-up, account and role before the project's store looks (`server/installation/gate.ts`, `decide`), so such a refusal says nothing about an earlier sending. `projectChanges.js` keeps the two apart already (`settled`).
- `projectChanges.js` already has the server's clock and the reading of a project after a lost change. They are shared with the new sending, not written twice.
- The reading of a project names no account (`projectReadInput`), so it answers whoever is signed in in the browser. The session read (`readSession`) answers the account.
- The project page reads the project again after a sign-in in the dialog (`ProjectPage.jsx`); that is the moment to send again.
- FR-21 asks to recheck the current state before retrying. The store does that in its one step, by the identifier and the version, so no separate reading is needed within 24 hours.
- When another account signs in in the browser, or the person signs out in another tab, `src/main.jsx` replaces the page and its unsaved edits go. Story 2.3 changes that; no line here promises otherwise.
- The change route answers a Viewer and a person who was removed alike (`access_changed`), so the page reads the project once to tell them apart.
- Left to story 2.3: the banner, the warning on leaving, another account's own edits.
- If this proves too much for one session, the cut is before buildings and floors (E01-REQ-29, 55).
- Handed over by story 1's second separate review (2026-12-24): an answer that is unreadable every time would be sent again for ever, so decide when to stop.
- The same: a request refused because of its identifier's time (`operation_expired`, `operation_from_future`) is today kept as a refused value (`settle` in `saveQueue.js`) and not sent again. E01-REQ-53 replaces that.
- The same: when the project cannot be read after signing in again, nothing calls the queue's `resume`, so waiting edits stay until the next edit.
