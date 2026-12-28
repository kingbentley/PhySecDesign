---
tracker_id: "SCRUM-438"
id: 6
type: story
title: "My kept edits are offered to me again"
parent: "epic-keep-unsaved-edits-through"
covers: ["E03-REQ-25", "E03-REQ-26", "E03-REQ-27", "E03-REQ-30"]
invariants: ["INV-1", "INV-2", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [5]
refined: true
hitl: false
risk: high
---

# My kept edits are offered to me again

## Description

The person whose edits were kept is told when they are back, and can read them, copy them or throw them away.

**The notice.** The project's page says how many edits were not saved and until when the browser keeps them. The projects list says the same, with the project's name, as a sign-in often leads there.

**The panel.** It lists each edit with its values, its reason, Copy and Copy all. "Discard" asks once more.

**A project they can no longer open** has its edits offered on the projects list.

Putting edits back on the page is story 7.

## Requirements

- **E03-REQ-25 — Offered again (parent R29):** WHEN the earlier account is signed in again in the same browser, the project's page and the projects list shall say that edits were kept and until when.
- **E03-REQ-26 — Read and copied (parent R29):** WHEN the person opens that offer, the app shall list each kept edit with its values and its reason, with Copy and Copy all.
- **E03-REQ-27 — Discarded (parent R29):** WHEN the person chooses to discard the kept edits and confirms, the app shall remove them from the browser.
- **E03-REQ-30 — A project out of reach (parent R26):** WHILE kept edits belong to a project that the person cannot open, the projects list and the page "Project not found" shall offer them with Copy and Discard.

The epic says what "unsaved edit", "unfinished work" and "kept edits" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (its own account only), INV-2 (not lost in silence), INV-5 (true words).
- Must not change: My account's notice for an unsaved name, which may show at the same time; that the projects list opens the one project a person has, but while edits of another project are kept; what other accounts see.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-25, INV-1 | Story 5's four edits; the second account opens the project and the list; then the first account signs in, in the same tab and in a new one | Nothing for the second; for the first the notice with 4, "may not be saved" and the date, in both | Browser test, 1280 and 375 wide; axe; shared classes |
| E03-REQ-25 | Two entries of one project from two tabs; edits in two projects | One notice with the sum; a line for each project on the list | Browser test |
| E03-REQ-25 | A person with one project signs in at the front page | The project opens and shows the notice | Browser test |
| E03-REQ-26 | An edit of each kind, a deletion, a half-typed text, a floor's new name, a new building with its first floor, one that may have been saved | Each with kind, name, place, values and its reason; "may have been saved" and never "not saved" for the last; Copy gives story 3's text | Browser test; unit test |
| E03-REQ-26 | The panel with 40 edits at 375 wide, a note of 5,000 characters among them | It scrolls, nothing is cut off, Escape and Close give the focus back to "Show them" | Browser test |
| E03-REQ-26 | An edit whose name or note holds markup | Shown as text | Browser test |
| E03-REQ-27 | Discard, then Cancel; Discard, then confirmed | All still there; notice and panel gone, storage empty of them, the project unchanged | Browser test, 1280 and 375 wide |
| E03-REQ-27, INV-1 | Discard while another account's edits are kept too | Those stay | Browser test |
| E03-REQ-27 | The offer open in two tabs, discarded in one | It goes in the other | Browser test |
| E03-REQ-26, INV-2 | The page left with the offer open or not looked at | No warning; still offered the next time | Browser test |
| E03-REQ-30 | The first account was removed from the project meanwhile; and its list is cut at its limit without the project | The list offers the edits "in a project that you cannot open" with Copy and Discard; no name and no link of the project | Browser test; unit test for the cut list |
| E03-REQ-30, INV-2 | Removed from the project with kept edits, and with one other project left: a sign-in at the front page; then the first project's address | The list, not the other project, with the offer; "Project not found" with the offer | Browser test |
| E03-REQ-30, INV-5 | The projects list cannot be read | Nothing is said of a project out of reach until it is read | Browser test |
| INV-5 | Kept edits 7 days old while the page is open, and the page shown again | Notice and panel go | Browser test with the page's clock |

Verify: After story 5's check, sign in as the first member: the project says that one edit may not be saved, shows its values, copies them, and discards it when told to.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-12, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. A fault shows one person's edits to another, or throws them away.
- Extra check for a high-risk story: repeat story 5's search for the first person's word as the second account with the notice and the panel built.
- Uses what story 5 keeps, read by the account's own key only, and story 3's text form and Copy. The list's rows in `SaveStatus.jsx` and the panel show the same things; share the row, not the words around it.
- `PendingNotice` in `src/AccountMenu.jsx` is the notice for a name, with its place under the header on each page. `PanelDialog` is the shared panel.
- `offerPending` in `main.jsx` shows when an offer is made and taken back, also by another tab's `storage` event.
- The notice takes height from the map, as story 2's banner does; both can show at once.
- A project is out of reach only when the list was read whole and does not have it, or when opening it says "Project not found". A list cut at 2,000 projects cannot tell; the line then says no more than that it is not in the list.
- `editing-controls.mjs` and `every-control.spec.mjs` need the new buttons.
