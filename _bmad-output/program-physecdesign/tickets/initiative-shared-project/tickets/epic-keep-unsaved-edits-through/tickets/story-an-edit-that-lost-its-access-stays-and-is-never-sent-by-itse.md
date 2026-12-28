---
tracker_id: "SCRUM-436"
id: 4
type: story
title: "An edit that lost its access stays, and is never sent by itself"
parent: "epic-keep-unsaved-edits-through"
covers: ["E03-REQ-11", "E03-REQ-12", "E03-REQ-13", "E03-REQ-18", "E03-REQ-39"]
invariants: ["INV-1", "INV-2", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [3]
refined: true
hitl: false
risk: high
---

# An edit that lost its access stays, and is never sent by itself

## Description

A person whose access was taken away keeps what they typed, and nothing goes out without them.

**Not sent.** Edits refused for access stay marked "not saved: access changed". When the role comes back they wait for "Save again". Today they go by themselves.

**Hearing of it.** While it holds such edits, the page asks for the person's role when it is shown again.

**Deactivated.** Such a person cannot sign in again, so the dialog that covers the page offers the list there, with Copy.

## Requirements

- **E03-REQ-11 — Kept and marked (parent R26):** IF a save is refused because the person was made a Viewer, was removed from the project or was deactivated, THEN the app shall keep every unsaved edit on the page, each known not to be saved marked "not saved: access changed".
- **E03-REQ-12 — Not sent again (parent R26):** The app shall send no edit so marked by itself, also when the person may edit again.
- **E03-REQ-13 — Save again (parent R26):** WHEN the person may edit again while the page holds edits so marked, the app shall offer "Save again" in the list, which sends them on the versions they were made on. This is of an item on the map or its settings; a name is saved in its form.
- **E03-REQ-18 — Deactivated (parent R26):** WHEN the session was ended by deactivating the account while the page holds unsaved edits, the session-ended dialog shall say that access has changed and offer the list with Copy.
- **E03-REQ-39 — Hearing that access is back (parent R26):** WHEN the page is shown again, gets the focus or has its network back while it holds edits so marked, the app shall read the project for the person's role.

The epic says what "unsaved edit", "unfinished work" and "kept edits" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (its own account only), INV-2 (not lost in silence), INV-5 (true words).
- Must not change: the reasons and their words; the access gate's answers; that a removed member keeps the project on the page as view only; that an edit without an answer is looked for and never called "not saved"; that a deletion refused for access brings the item back.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-11, 12, INV-2 | Two edits, an addition, a deletion and a half-typed height unsaved; then, in a run each, made a Viewer, removed, deactivated | All listed as "not saved: access changed", the deleted item back; one change request refused and none after it, also after 30 seconds, going offline and online, and showing the page again | Browser test for each, by a real change of the membership or the account, 1280 and 375 wide |
| E03-REQ-11, INV-5 | The same with one edit whose reply was lost | "May have been saved" for that one, settled by the one reading as today | Browser test |
| E03-REQ-39, 12, 13 | The role given back while the page is open; then the page hidden and shown; no sign-in | "Save again" in the list; no change request until it is chosen; then the edits and the addition Saved, on the versions they were made on | Browser test; the random runs of story 2.2, changed to press it |
| E03-REQ-39 | The page shown with the role still gone; with nothing marked | One reading and nothing else changes; no reading | Browser test; unit test |
| E03-REQ-13 | "Save again" with a deletion that was refused for access among the edits | Its item stays, its line goes, nothing is sent for it; the header then says Saved | Unit test; browser test |
| E03-REQ-12 | The role given back, and one marked wall edited again | That wall is Saved with both values; the others still wait | Unit test; browser test |
| E03-REQ-13 | The role given back; someone else changed one of the walls meanwhile | After "Save again": "someone else changed this", their value in the store | Unit test; browser test |
| E03-REQ-13 | A half-typed 4 and a half-typed 0, then "Save again" | The 4 saved, the 0 dropped with its row | Browser test |
| E03-REQ-18 | Deactivated with two edits unsaved, and the session read before the next save, as when the tab is shown again | The dialog with "Your access has changed", both edits with Copy and Copy all, no other part of the project; the sign-in form still there | Browser test, 1280 and 375 wide; axe |
| E03-REQ-18, INV-1 | The session only expired, with an edit unsaved; the person made a Viewer, and the session expired later | The dialog as today, without the list | Browser test |
| E03-REQ-18, INV-1 | The dialog with the list, and another member signs in in it | The list goes with the page; nothing of it on the other's page | Browser test |
| E03-REQ-18 | The session read with a deactivated session's cookie; then a reading of a project; then the same with an expired one | Signed out, the cookie not cleared; `access_changed`; signed out and cleared | Server test |

Verify: With two edits unsaved, make the person a Viewer: both are listed as not saved: access changed. Make them an Editor again and show the page again: Save again appears, and nothing is sent until it is chosen.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-12, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. A fault sends an edit after the person was told that it is not saved, loses it, or shows edits in the dialog to someone else.
- Extra check for a high-risk story: read the server's change log after each run and find no entry that the person had not chosen.
- `mayEditChanged`, `resume` and `isBack` in `src/sync/saveQueue.js`, and `takeUp` in `src/sync/typedValues.js`, send again today once the role is back. Tests that expect it: `save-state.spec.mjs` ("The session ends, and the role goes", "The two seconds run out"), and in `project-save-queue.test.ts` those that give the role back. They learn of the role by signing in again (`readAgain` in `workspace-helpers.mjs`), which this story's own tests must not need.
- A role taken and given back between two answers (`isBack`) follows the same rule: marked, then "Save again".
- `ProjectPage.jsx` has the reading that keeps the open project (`read({ keepFound: true })`) and takes the role from it. It is a reading that the page makes by itself, so it must not count as use of the session.
- `takeBackDeletions` gives the item back with the store's values, so nothing is left to send of it but the line (`kept`).
- `recordOutcome` in `projectsClient.js` says why `access_changed` on a reading can only mean a deactivation. A session that ended first in another way answers `not_signed_in`.
- `sessionInfo` in `server/installation/signInStore.ts` clears the cookie; `account-deactivation.test.ts` ("signs an old cookie out with success") expects that for a deactivated session, and `account-state.spec.mjs` walks through the dialog.
- Until story 5, another account that signs in still ends these edits.
- `editing-controls.mjs` and `every-control.spec.mjs` need "Save again", which saves.
