---
tracker_id: "SCRUM-437"
id: 5
type: story
title: "Another account neither sees nor sends my unsaved edits"
parent: "epic-keep-unsaved-edits-through"
covers: ["E03-REQ-20", "E03-REQ-21", "E03-REQ-22", "E03-REQ-23", "E03-REQ-24", "E03-REQ-28", "E03-REQ-29"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [8]
refined: true
hitl: false
risk: high
---

# Another account neither sees nor sends my unsaved edits

## Description

When someone else signs in, the page is replaced, and the first person's unsaved edits are neither shown nor sent. They are also not lost.

**Kept.** Just before the page goes, its unsaved edits are written to the browser, bound to the first account and the project. Nothing else is, and nothing is when all is saved.

**When the browser cannot keep them,** or the first account had signed out in another tab, nothing is written. The page stays, covered, until the first account signs in again or the person there discards them.

**Not for ever.** Kept edits go after 7 days, and when their account signs out and confirms.

Story 6 offers them back. This story is not merged without it.

## Requirements

- **E03-REQ-20 — Not shown (parent R29):** WHEN another account is signed in on the page or in another tab, the app shall show that account nothing of the earlier account's unsaved edits.
- **E03-REQ-21 — Not sent (parent R29):** WHILE another account is signed in in the browser, the app shall save none of the earlier account's edits.
- **E03-REQ-22 — Kept first (parent R29):** WHEN the page is to be replaced because another account is signed in, the app shall first write the page's unsaved edits to the browser's storage, bound to the earlier account and the project.
- **E03-REQ-23 — Cannot be kept (parent R29):** IF the browser does not take all of them, or the earlier account signed out in this browser, THEN the app shall write none and leave the page covered, with none of the edits shown, until the earlier account signs in again or the person at the page chooses to discard them.
- **E03-REQ-24 — The page hears of the account (parent R29):** WHEN a save or a reading is answered that another account is signed in, the app shall read the session itself, and go on with everything that waits when it is the page's account after all.
- **E03-REQ-28 — Seven days (parent R29):** WHEN kept edits are 7 days old, are dated in the future or cannot be read, the app shall remove them from the browser at the next page load or the next time a page is shown.
- **E03-REQ-29 — Signing out removes them (parent R29):** WHEN an account that has kept edits chooses Sign out, the app shall say so and, once confirmed, remove that account's kept edits and no other's.

The epic says what "unsaved edit", "unfinished work" and "kept edits" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (its own account only), INV-2 (not lost in silence), INV-4 (little in the browser), INV-5 (true words).
- Must not change: the reload that gives another account its own page, but for the case above; My account's unsaved name and its storage; the claim that clears an earlier build's draft; what an ended session does for the same account.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-20, 22, INV-1 | Four edits unsaved: a change, an addition, a deletion, a half-typed text; the session ends; another member signs in in the dialog | The page loads as that member. No text of the edits, no count and no notice on the project's page, the projects list or My account. Storage holds one entry under the first account | Browser test, 1280 and 375 wide |
| E03-REQ-20, 22 | The same by each other way: the other account signs in in another tab and this one is shown; a save answered `account_changed`; a request refused as not signed in while the other is signed in; a change on My account that finds the other | The same | Browser test for each |
| E03-REQ-21, INV-1 | Each of those runs | The store has none of the edits; no request with the second account's session carries one that is saved; the change log names the second account nowhere | Browser test; server test that a change naming the first account is refused under the second's session |
| E03-REQ-21 | A save is on its way as the page goes, and is made | Kept as one that may have been saved; one entry in the change log, under the first account | Browser test |
| E03-REQ-22, INV-4 | The entry, read as text; and storage in every run where all is saved, the session ends, or the same account signs in again | Exactly the parts the epic names: no email, account name, project name, image, key or token; else nothing of the project | Browser test; unit test of the form |
| E03-REQ-22 | An edit of each kind, a new name of a building, a new building and a new floor in it among them; edits refused for access, as someone else's change and for their value; a valid half-typed value | All in the entry with their base versions and reasons, the new building with its first floor's identifier and name, the last as an edit; "may have been saved" of none that is known to be refused | Unit test; browser test |
| E03-REQ-22, INV-5 | A height 4 sent without an answer, then 5 typed | The entry has the 5, the 4 that was sent, and the version both were made on | Unit test |
| E03-REQ-22 | Two tabs with different edits of one project, both replaced | Two entries, neither lost | Browser test |
| E03-REQ-23, INV-2 | Storage that throws, that is full, and that takes a value and does not give it back | The page stays covered with the line; no edit is seen; nothing half written is left. The first account signs in: all is Saved | Browser test for each, 1280 and 375 wide; axe |
| E03-REQ-23, INV-4 | Edits unsaved in one tab; the first account signs out in a second, confirmed; another member signs in, in either tab | The first tab is covered with the line and shows no edit; the browser's storage holds nothing of the project | Browser test for each |
| E03-REQ-20, 23, INV-1 | The first account deactivated, so that the dialog lists its edits; then another member signs in: once with storage as usual, once with storage that throws | The list is gone at once; the other's page; the cover without the list | Browser test |
| E03-REQ-23 | The same, then "Discard them and go on"; and the tab hidden and shown before that | The other account's page; still covered | Browser test |
| E03-REQ-24 | A save, and a reading for an edit without an answer, answered as another account's, and the first account is back before the page reads the session | Nothing kept or replaced; the save goes and the other edit is looked for, by itself | Browser test; unit test |
| E03-REQ-28 | An entry 6 days 23 hours old, one of 7 days, one from the future, one that is no JSON, one of an unknown format, a key of another feature; then a load, and in a second run the page shown | The first and the last stay; the others go, whoever is signed in | Unit test with a clock of its own; browser test |
| E03-REQ-29 | The first account signs in again and signs out: Cancel, then confirmed | Asked, with the number; Cancel keeps them; confirmed, a look through the browser's storage finds none | Browser test |
| E03-REQ-29, INV-1 | The second account signs out | No warning, and the first account's entry stays | Browser test |

Verify: With an edit unsaved and the session ended, sign in as another member: no trace of the edit on the page, none in the store, and the browser's storage holds it under the first account alone.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-12, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. A fault shows or sends one person's edits to or for another, or loses them.
- Extra check for a high-risk story: search the page's text, its accessible names, its title, its requests and its storage for a word that only the first person's edit has, after every way of changing accounts.
- `reloadAs` in `src/main.jsx` is the one way the page goes for another account; all callers are to pass through the keeping. Follow each: `accountChanged`, `readAfterRefusal`, `refusedOnLoad`, `signedInAgain`, `applyChecked`.
- The queue holds the edits (`src/sync/saveQueue.js`: `wanted`, `held`, `refused`, `stuck`, `asked`, `openAdditions`), names of buildings and floors among them since story 8, and the fields their texts (`typedValues.js`). Each is to say what it has; a kept edit's base is `held.version`, never one that a refusal named.
- An edit without an answer is kept with what was sent, so that story 7 can see whether it was made.
- `src/account/pendingInput.js` has the shape to follow: storage given as an argument, every access in try and catch, the form checked on reading, the purge at each load and each time the page is shown, with 7 days as 604,800,000 ms. Its `purgePending` must not take the new keys for its own, nor the other way round.
- Write the entry, read it back and compare before the page goes: some browsers take a value without keeping it.
- While the page is covered because nothing could be kept, each reading of the session still finds the other account. It must not load the page again.
- `claimProjectData` runs for the other account after the load and clears IndexedDB alone.
- From this story on the queue tells the page of `account_changed` too, and the wait for the first account in `createItemQueue` (`waitForSession`) is left only for a session that cannot be read.
- Tests that read storage to find nothing of a project (`project-walls`, `project-drawing`) stay right: they change no account.
- Architecture AD-12 gets the dated sentence that the epic words.
