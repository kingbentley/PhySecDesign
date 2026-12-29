---
tracker_id: "SCRUM-433"
id: 1
type: story
title: "Leaving never loses an edit unasked"
parent: "epic-keep-unsaved-edits-through"
covers: ["E03-REQ-01", "E03-REQ-02", "E03-REQ-03", "E03-REQ-04", "E03-REQ-05"]
invariants: ["INV-2", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: []
refined: true
hitl: false
risk: high
---

# Leaving never loses an edit unasked

## Description

A person who leaves the page while something is not saved is asked first.

**Closing, reloading, another address.** The browser shows its own warning. It does so for unsaved edits and for work begun and not finished, and never without a cause.

**Sign out.** The account menu and the session-ended dialog say what is lost, and sign out only once the person confirms.

**A sign-out in another tab.** Today the page is replaced by the sign-in page and its edits are gone. From here on it stays as it is under the session-ended dialog, and goes on when the same account signs in again.

## Requirements

- **E03-REQ-01 — Asked first (parent R29):** WHEN a person closes the page, reloads it or goes to another address while it holds an unsaved edit, the app shall have the browser show its leave-page warning. A reviewer link opened in the same tab is another address.
- **E03-REQ-02 — Unfinished work too (parent R29):** WHEN a person does the same while the page holds unfinished work, the app shall have the browser show its leave-page warning.
- **E03-REQ-03 — Not without a cause (parent R29):** WHILE the page holds neither, the app shall let the person leave without a warning.
- **E03-REQ-04 — Signing out asks (parent R29):** WHEN a person chooses Sign out while the page holds an unsaved edit or unfinished work, the app shall say what is lost and sign out only after the person confirms.
- **E03-REQ-05 — Signed out elsewhere (parent R29):** WHEN the session is found ended, or cannot be checked after a sign-out in another tab, while the page holds an unsaved edit or unfinished work, the app shall keep the page as it is under the session-ended dialog.

The epic says what "unsaved edit", "unfinished work" and "kept edits" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-2 (not lost in silence), INV-5 (true words).
- Must not change: when a session found ended opens the full sign-in page because nothing is unsaved; My account's unsaved name, its warning and its removal; the reload for another account, until story 5; the package with no server, which has no warning.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-01 | A wall's height refused; one on its way; one without an answer; one half typed. In a run each: reload, a link to another address, closing the tab | The browser's warning each time. Staying leaves page and edit as they were; leaving goes | Browser test, 1280 and 375 wide |
| E03-REQ-02 | Nothing unsaved, and in a run each: a wall half drawn, a route, a zone, an analysis area, a wall's shape drawn anew, an alignment begun, a new note with a title typed, a saved note with a changed text, a floor's name typed in its form | The warning each time; none once it is cancelled or finished and saved | Browser test for each |
| E03-REQ-03 | Everything Saved; a note opened and not changed; a form opened with nothing typed; a Viewer; the projects list | No warning | Browser test |
| E03-REQ-03 | The page loads again by itself for another account, with an edit unsaved | No warning: the page is the other account's | Browser test |
| E03-REQ-04 | Sign out in the menu with two edits unsaved, then Cancel; again, then confirmed | The number is named, and that they "may not be saved"; Cancel keeps page, session and edits; confirmed, the person is signed out with no browser warning, and nothing is in the browser's storage | Browser test, 1280 and 375 wide; axe |
| E03-REQ-04 | The same with only unfinished work; with an unsaved name on My account as well; with everything Saved | Says that it is lost; names both; signs out without asking | Browser test |
| E03-REQ-04 | Sign out in the session-ended dialog, and in the dialog that asks for two-step set-up, with an edit unsaved | The same warning in each dialog | Browser test |
| E03-REQ-04, INV-5 | Sign out with one edit on its way and one without an answer | Both counted; neither is called not saved | Browser test |
| E03-REQ-01, INV-2 | A reviewer link opened by its hash in the project's tab, with an edit unsaved: stay, then leave | The browser's warning; staying leaves the page and the edit; leaving opens the review | Browser test |
| E03-REQ-04 | Confirmed, and the server does not confirm the sign-out | "You may still be signed in. Sign out again."; the edits are still on the page and are not said to be gone | Browser test |
| E03-REQ-05, INV-2 | Two tabs of one account, a wall's height unsaved in the first, refused by nobody but held back; sign out in the second | The first shows the session-ended dialog over the page, never the sign-in page; after signing in there as the same account the height is Saved, one entry in the change log | Browser test, 1280 and 375 wide |
| E03-REQ-05 | The same with only a note half written; and with the session's reading answered 500 | The dialog each time, the note still there; never the project uncovered, and never "Sign-in cannot be checked" in its place | Browser test |
| E03-REQ-05 | The same with nothing unsaved | The full sign-in page, as today | Existing browser tests |

Verify: With a wall's height unsaved, reload the page: the browser asks first. Stay, and sign out in another tab: the dialog opens, and after signing in again the height is saved.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-12, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. A fault here loses an edit, or leaves one person's page open under another's session.
- Extra check for a high-risk story: go through every place that calls `applySession`, `reloadAs` or `location.reload` in `src/main.jsx`, and write in the result file for each what happens to an unsaved edit.
- One answer to "what would be lost" is made here, for the warning, the sign-out and the session: the rows of `notSaved` (`src/sync/saveState.js`) and the unfinished work. `historyLocked` in `App.jsx` names the drawings, `editedNote` the note's form. A new note counts as changed from the start there (`dirty` in `SurveyInspector.jsx`); one with nothing typed is not to warn. The form of buildings and floors keeps its text to itself today.
- `onUnsaved` tells `main.jsx` that something was done; it does not say when that has ended. The page needs to know both.
- `applyChecked` and `readAfterRefusal` in `main.jsx` show the full sign-in page after a `signed-out` message. `endedFrom` is what makes the dialog's state.
- `reloadAs` loads the page by script, and a browser asks then too. The listener must be gone by that moment, or a person could stay on another's page.
- After a confirmed sign-out the edits go only once the server has confirmed it. The unsaved name goes before the request (story 1.6, ruling 5); that stays.
- The browser asks only after the person has done something on the page, so a test must click or type first. Playwright's `dialog` event has the type `beforeunload`.
- The phone project of the browser tests is WebKit on a computer. It may show a warning that a real iPhone does not; the epic accepts that.
- A reviewer link opened by its hash in an open project's tab replaces the page in `Signed` with no warning from the browser. Loading the page at that address by script brings the browser's own question; when the person stays, the hash is put back.
- `window-messages`, `session-in-place` and `project-data` sign out or reload with work on the page; look through them for steps that now meet a warning.
