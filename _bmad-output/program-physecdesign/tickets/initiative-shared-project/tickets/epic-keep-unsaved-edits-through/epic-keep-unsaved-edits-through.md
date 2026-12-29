---
tracker_id: "SCRUM-51"
type: epic
title: "Story 2.3: Keep unsaved edits through a lost connection, lost access or an ended session"
parent: "initiative-shared-project"
covers: ["R18", "R26", "R29"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md"]
companions: []
after: []
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
refined: true
risk: high
---

# Story 2.3: Keep unsaved edits through a lost connection, lost access or an ended session

## Description

As a designer, I want edits that could not be saved kept in front of me with the reason, so that nothing I typed disappears without my knowing.

Version 6 story 2.2 built the save queue, the save status, the list of unsaved edits, sending again, and saving after the same account signs in again. This story closes the ways in which an unsaved edit can still be lost, sent wrongly or stay out of reach: leaving the page, a lost network, lost access, and another account in the same browser.

## Outcome

Nothing I typed disappears without my knowing.

## Invariants

- **INV-1 — Its own account only:** The app shall show an unsaved edit to no other account than the one that made it, and send it for no other.
- **INV-2 — Not lost in silence:** IF the app is about to replace a page that holds an unsaved edit, THEN the app shall first keep the edit or have the person at the page agree to lose it.
- **INV-3 — Nothing overwritten:** The app shall send a kept edit only on the version of the item that the edit was made on, or on the one that the same person's own unanswered save made of it.
- **INV-4 — Little in the browser:** The app shall write nothing of a shared project to the browser's storage but the unsaved edits of an account whose page is replaced for another account. (Amended 2026-12-28, story 5's separate review: an edit whose change has no answer carries the saved values of its item that the change was made on.)
- **INV-5 — True words:** The app shall say "not saved" of an edit only when it knows that, and "may have been saved" of one without an answer.

INV-4 takes the place of story 2.2's INV-5, which allowed nothing at all.

## Requirements

"Unsaved edit" means an edit that the header counts as Saving or Unsaved, a half-typed value included. "Unfinished work" means what the header does not count: a shape, a path or an area being drawn, an alignment being made, a note's form with a change in it, and a name typed in the form of a building or a floor. "Kept edits" are unsaved edits that story 5 put in the browser's storage.

**Leaving the page**

- **E03-REQ-01 — Asked first (parent R29):** WHEN a person closes the page, reloads it or goes to another address while it holds an unsaved edit, the app shall have the browser show its leave-page warning. A reviewer link opened in the same tab is another address.
- **E03-REQ-02 — Unfinished work too (parent R29):** WHEN a person does the same while the page holds unfinished work, the app shall have the browser show its leave-page warning.
- **E03-REQ-03 — Not without a cause (parent R29):** WHILE the page holds neither, the app shall let the person leave without a warning.
- **E03-REQ-04 — Signing out asks (parent R29):** WHEN a person chooses Sign out while the page holds an unsaved edit or unfinished work, the app shall say what is lost and sign out only after the person confirms.
- **E03-REQ-05 — Signed out elsewhere (parent R29):** WHEN the session is found ended, or cannot be checked after a sign-out in another tab, while the page holds an unsaved edit or unfinished work, the app shall keep the page as it is under the session-ended dialog.

**The connection**

- **E03-REQ-06 — Not connected (parent R18):** WHEN the browser says that the network is gone, or a request that the page repeats by itself gets no answer, the app shall show an Editor the banner "Not connected. Your entries are kept on this page until you are back online. Keep this page open."
- **E03-REQ-07 — Connected again (parent R18):** WHEN the server answers a request of the project's page, or the browser says that the network is back and no such request is without an answer, the app shall take the banner away.
- **E03-REQ-08 — At once (parent R18):** WHEN the browser says that the network is back, or the page is shown again, the app shall at once try again what waits: saves, readings of the project and readings of the session.
- **E03-REQ-09 — Still once (parent R18):** WHILE one such try is under way, the app shall start no second one, however often the network or the page comes and goes.
- **E03-REQ-10 — The page hears of the session (parent R29):** WHEN a save or a reading is answered that nobody is signed in or that two-step set-up is owed, the app shall read the session itself, again after a while when that fails, until the dialog that is due is open or the session is in order.

**Access taken away**

- **E03-REQ-11 — Kept and marked (parent R26):** IF a save is refused because the person was made a Viewer, was removed from the project or was deactivated, THEN the app shall keep every unsaved edit on the page, each known not to be saved marked "not saved: access changed".
- **E03-REQ-12 — Not sent again (parent R26):** The app shall send no edit so marked by itself, also when the person may edit again.
- **E03-REQ-13 — Save again (parent R26):** WHEN the person may edit again while the page holds edits so marked, the app shall offer "Save again" in the list, which sends them on the versions they were made on. This is of an item on the map or its settings; a name is saved in its form. (Amended 2026-12-28: that exception falls with story 8, from which on "Save again" sends names of buildings and floors too.)
- **E03-REQ-39 — Hearing that access is back (parent R26):** WHEN the page is shown again, gets the focus or has its network back while it holds edits so marked, the app shall read the project for the person's role.
- **E03-REQ-14 — Copy an edit (parent R26):** WHEN a person chooses Copy at an Unsaved item in the list, the app shall put the item's text form on the clipboard and say so.
- **E03-REQ-15 — Copy all (parent R26):** WHEN a person chooses "Copy all" in a list with two or more Unsaved items, the app shall put the text form of each on the clipboard, in the order of the list.
- **E03-REQ-16 — The whole of it (parent R26):** The text form shall hold the item's kind, name, building and floor, its reason, and each value that the store does not have as the page has it, by the name the list uses, unrounded and uncut.
- **E03-REQ-17 — No clipboard (parent R26):** IF the browser does not let the app copy, THEN the app shall show the text form in a field, selected, for the person to copy.
- **E03-REQ-18 — Deactivated (parent R26):** WHEN the session was ended by deactivating the account while the page holds unsaved edits, the session-ended dialog shall say that access has changed and offer the list with Copy.
- **E03-REQ-19 — Reasons side by side (parent R26):** WHILE items are refused for different reasons, the list shall show them together, each with its own.

**Names of buildings and floors** (added 2026-12-28; in a shared project alone)

- **E03-REQ-41 — Closed at once (parent R18):** WHEN an Editor saves a name that the form of a building or a floor accepts, the app shall close the form at once and show the name in the list of floors, marked Saving while it is on its way or waits its turn.
- **E03-REQ-42 — One way to save (parent R18):** The app shall save an addition and a rename of a building or a floor by the rules that hold for an edit of any other item.
- **E03-REQ-43 — Refused in the form (parent R29):** IF a name is empty, too long, holds hidden characters, is another's beside it on the page or in the store as the page knows it, would replace someone else's name that the page has shown only since the form was opened, or would be one building or floor more than a project holds, THEN the form shall stay open with the reason and nothing shall be sent.
- **E03-REQ-44 — Refused afterwards (parent R29):** IF the project's store refuses a name, THEN the app shall keep it on the page, marked Unsaved, and in the list of unsaved edits with the reason.
- **E03-REQ-45 — Corrected from its row (parent R29):** WHEN an Editor chooses a building or a floor in the list of unsaved edits, the app shall open its form with the unsaved name in it and the focus in the field.
- **E03-REQ-46 — Saved again in its form (parent R29):** WHEN an Editor saves in its form a name that was refused, or that is marked for lost access, the app shall send it, also when it is unchanged, unless someone else changed or deleted the item.
- **E03-REQ-47 — Opened once it is saved (parent R29):** WHILE the addition of a floor, or of the building it came with, is not saved, the app shall list the floor and offer no way to open it.
- **E03-REQ-48 — A building with its first floor (parent R18):** The app shall send a new building and its first floor as one change and list the two as one unsaved edit.
- **E03-REQ-49 — A floor in a building not saved (parent R29):** WHILE the addition of a building is not saved, the app shall hold a floor added to it as Unsaved and send it once the building is saved.
- **E03-REQ-50 — Shown when nothing else was begun (parent R18):** WHEN an added floor, or an added building's first floor, is saved and the person has begun nothing else since they pressed Add, the app shall open it.
- **E03-REQ-51 — Removed (parent R29):** WHILE the project's store has nothing of an added building or floor and none of its additions may still arrive, the app shall offer an Editor to remove it from the page, for which nothing is sent.
- **E03-REQ-52 — Cancel (parent R29):** WHEN a person cancels the form, the app shall drop what was typed in it and nothing else.
- **E03-REQ-53 — The focus (parent R18):** WHEN the form of a shared project's building or floor closes by Save or Cancel, the app shall put the focus on the button that the form belongs to: the item's rename button, "Add floor" of that building, or "Add building".

**Another account**

- **E03-REQ-20 — Not shown (parent R29):** WHEN another account is signed in on the page or in another tab, the app shall show that account nothing of the earlier account's unsaved edits.
- **E03-REQ-21 — Not sent (parent R29):** WHILE another account is signed in in the browser, the app shall save none of the earlier account's edits.
- **E03-REQ-22 — Kept first (parent R29):** WHEN the page is to be replaced because another account is signed in, the app shall first write the page's unsaved edits to the browser's storage, bound to the earlier account and the project.
- **E03-REQ-23 — Cannot be kept (parent R29):** IF the browser does not take all of them, or the earlier account signed out in this browser, THEN the app shall write none and leave the page covered, with none of the edits shown, until the earlier account signs in again or the person at the page chooses to discard them.
- **E03-REQ-24 — The page hears of the account (parent R29):** WHEN a save or a reading is answered that another account is signed in, the app shall read the session itself, and go on with everything that waits when it is the page's account after all. (Amended 2026-12-28: "closed forms included" is gone, as since story 8 no form waits.)
- **E03-REQ-25 — Offered again (parent R29):** WHEN the earlier account is signed in again in the same browser, the project's page and the projects list shall say that edits were kept and until when.
- **E03-REQ-26 — Read and copied (parent R29):** WHEN the person opens that offer, the app shall list each kept edit with its values and its reason, with Copy and Copy all.
- **E03-REQ-27 — Discarded (parent R29):** WHEN the person chooses to discard the kept edits and confirms, the app shall remove them from the browser.
- **E03-REQ-28 — Seven days (parent R29):** WHEN kept edits are 7 days old, are dated in the future or cannot be read, the app shall remove them from the browser at the next page load or the next time a page is shown.
- **E03-REQ-29 — Signing out removes them (parent R29):** WHEN an account that has kept edits chooses Sign out, the app shall say so and, once confirmed, remove that account's kept edits and no other's.
- **E03-REQ-30 — A project out of reach (parent R26):** WHILE kept edits belong to a project that the person cannot open, the projects list and the page "Project not found" shall offer them with Copy and Discard.

**Putting them back**

- **E03-REQ-31 — Put back (parent R18):** WHEN an Editor chooses "Put back", the app shall make the kept edits the page's own unsaved edits, on the versions they were made on, and save them as any other.
- **E03-REQ-32 — Never by itself (parent R29):** The app shall put no kept edit back, and send none, before the person chooses it.
- **E03-REQ-33 — Changed meanwhile (parent R29):** IF an item was changed or deleted since the kept edit was made, THEN the app shall not put that edit back, but leave it in the offer with the reason and Copy.
- **E03-REQ-34 — Saved after all (parent R29):** WHEN the project already holds a kept edit as it was made, the app shall take it out of the offer and say that it was saved.
- **E03-REQ-35 — Saved once (parent R29):** WHEN the same kept edits are put back in two tabs, each of them shall be saved once.
- **E03-REQ-36 — View only (parent R26):** WHILE the person may not edit the project, the offer shall have no "Put back".
- **E03-REQ-37 — What is only copied (parent R29):** The offer shall show a half-typed text to be copied and not put back. (Amended 2026-12-28: a name of a building or a floor was here too; it is put back like any other edit, E03-REQ-31.)
- **E03-REQ-40 — One edit of an item (parent R29):** IF the page has an unsaved edit of the item, or a later kept edit of it is put back, THEN the app shall leave the kept edit in the offer with that reason and Copy.
- **E03-REQ-38 — Manual (parent R29):** The user manual shall say what happens to unsaved edits on leaving, without a network, when access changes and when another account signs in, how long they are kept, and how to remove them.

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | Leaving never loses an edit unasked | E03-REQ-01 to 05 | INV-2, INV-5 |
| 2 | The page says when it is not connected, and goes on at once | E03-REQ-06 to 10 | INV-2, INV-5 |
| 3 | Every unsaved edit can be copied | E03-REQ-14 to 17, 19 | INV-5 |
| 4 | An edit that lost its access stays, and is never sent by itself | E03-REQ-11 to 13, 18, 39 | INV-1, INV-2, INV-5 |
| 8 | Names of buildings and floors are saved like every other edit | E03-REQ-13 for names, 41 to 53 | INV-1, INV-2, INV-3, INV-5 |
| 5 | Another account neither sees nor sends my unsaved edits | E03-REQ-20 to 24, 28, 29 | INV-1, INV-2, INV-4, INV-5 |
| 6 | My kept edits are offered to me again | E03-REQ-25 to 27, 30 | INV-1, INV-2, INV-5 |
| 7 | Kept edits are put back and saved | E03-REQ-31 to 38, 40 | INV-1, INV-2, INV-3, INV-5 |

The rows are in build order: story 8 was added on 2026-12-28 and is built after 4 and before 5.

## Source criteria

As a designer, I want edits that could not be saved kept in front of me with the reason, so that nothing I typed disappears without my knowing.

Covers: FR-21, FR-68 (access changes), NFR-2. Screens: S-01.

**Core behaviour**
- With the connection lost, an edit shows Unsaved and stays on the page.
- The header status counts the unsaved items.
- When the connection returns, unsaved edits are sent again without the user doing anything and become Saved.
- Closing or reloading the page with unsaved items first shows the browser's leave-page warning.
- When the session ends while project edits are unsaved, they stay on the page and are saved after the same account signs in again.
**Refusals and edge cases**
- If the user's role is changed to Viewer, their membership is removed or their account is deactivated while they hold unsaved edits, the next save is refused.
- Those edits stay on the page marked "not saved: access changed", their values can be copied, and they are not sent again.
- Each refused item in the save-status list shows its own reason, and items refused for different reasons are listed together.
- If a different account signs in on that page, the earlier account's unsaved edits are not shown to it and are not sent.
- Those edits stay bound to the earlier account and are offered again only when that account signs in again in the same browser.

Notes: Left to later stories, each adding its own refusal reason to the list: "not saved: no active scope — reopen first" (story 5.25); "not saved: project archived" (story 6.16); "not saved: project was restored" (story 8.5). An edit that clashes on reconnection becomes a conflict in story 2.5.

**What is there already, and where the rest is met.** Read in the code and the tests on 2026-12-27; no test was run.

| Criterion | Today | Left to do |
| --- | --- | --- |
| Connection lost: Unsaved, and kept | Built. Tested with single replies dropped (`save-settles.spec.mjs`, `project-save-settles.test.ts`), never with the browser's network off | A test in story 2; the banner, E03-REQ-06, 07 |
| The header counts | Built and tested (`save-state`, `unsaved-list`) | None |
| Sent again by itself | Built and tested. After a long loss the next try may take 30 seconds, and no `online` event is heard | E03-REQ-08, 09 |
| Leave-page warning | Not there: nothing listens to `beforeunload` | E03-REQ-01 to 03 |
| Session ended, same account | Built and tested (`save-settles`, `save-state`). But a sign-out in another tab replaces the page, and the menu's Sign out drops the edits without a word | E03-REQ-04, 05, 10 |
| Role, membership or account taken away: the save is refused | Built: the gate answers `access_changed` for all three. The page is tested for a Viewer and for a removed member, not for a deactivated account with edits | A test in story 4; E03-REQ-18, 39 |
| Marked, copied, not sent again | The mark is built and tested. Nothing can be copied. The edits go by themselves once the role is back, and tests expect that | E03-REQ-11 to 17 |
| Reasons listed together | Built and tested (`unsaved-list` "The list", "Someone else changed one wall") | One more case in story 3, E03-REQ-19 |
| Another account neither sees nor sends them | Built by losing them: the page loads again as the other account (`reloadAs` in `main.jsx`). No test does it with a project's edits | E03-REQ-20 to 24 |
| Offered again to the earlier account | Not there. Only My account's name is kept so (`pendingInput.js`, story 1.6) | E03-REQ-25 to 37 |

## Done when

- With a value of each kind of item unsaved, no way of leaving the page that the app can see loses one without asking first or keeping it: closing, reloading, another address, Sign out here, a sign-out in another tab, and another account here or in another tab.
- With the browser's network off and on again, an edit is Saved within a few seconds, with one entry in the change log.
- An Editor who loses access reads and copies each unsaved value, on a phone's width too, and nothing is sent until they choose it.
- A second account that signs in on the page finds nothing of the first account's edits, on the page or sent in its name; the first account gets them back in the same browser and saves them.
- After a confirmed sign-out in any tab, and after 7 days, the browser's storage holds none of them, also when another account signs in next.
- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- Non-goal: getting edits back after the browser or the tab was closed. NFR-2 does not promise it, and no copy is made for it.
- Non-goal: working without a network after the page is closed (FR-21).
- Non-goal: showing another person's value beside mine, and choosing between the two (story 2.5). Until then an edit whose item was changed stays as it is, can be copied, and is never sent.
- Non-goal: showing others' changes, or a changed role, without a save or a reload (2.4); the reasons of stories 5.25, 6.16 and 8.5; the frame of story 3.1.
- Non-goal: keeping unfinished work or a drawing's image for an account that comes back.
- Non-goal: a copy on the server of what is not saved.
- Non-goal: deleting a building or a floor that the store has (2.6). Only one it has nothing of can be removed from the page (E03-REQ-51).
- Must not change: how edits are sent, in which order and on which version (story 2.2); the access gate's answers; My account's unsaved name, which keeps its own notice and its own rules; the package with no server.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R18, R26, R29
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.3: Keep unsaved edits through a lost connection, lost access or an ended session"
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, story 1.6, and the choices CA-20 and CA-48
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-21, FR-67, FR-68, NFR-2
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 5.1 Project frame (S-01), 6 The status language, 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-5, AD-12, AD-20
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md, sections Requirements and Notes
- deferred — _bmad-output/program-physecdesign/deferred-work.md, the two entries of 2026-12-26 owned by version 6 story 2.3
- browser — https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event

## Notes

Every decision below dated 2026-12-27 is Claude's, on the product owner's instruction of that day to weigh the choices and decide. The product owner can overrule any of them.

- Decision: 2026-12-27, refined on the settled path. The criteria, story 1.6's rules for pending input (CA-20, CA-48), whose notes leave "pending project edits kept the same way" to this story, UX 8.5 and AD-12 settle what happens. No epic PRD, UX or architecture is written.

**Leaving**

- Decision: 2026-12-27, unfinished work warns too, though the criterion names unsaved items only. A note typed for five minutes is what a person would miss most. The header still does not count it (story 2.2's ruling). Cost: a warning for a shape just begun.
- Decision: 2026-12-27, the warning is the browser's own; no app can word it. A browser shows it only once the person has done something on the page.
- Finding: 2026-12-27, Safari on an iPhone or iPad has no leave-page warning (MDN's compatibility data, WebKit bug 219102), and MDN calls the event unreliable on phones in general.
- Decision: 2026-12-27, that limit is accepted. The header says Unsaved, and an edit is unsaved only for seconds unless something is wrong. Writing the edits to storage as every page closes was weighed: it would leave a customer's design data on shared computers in the ordinary case, for something NFR-2 does not promise. Cost: on those devices an unsaved edit can be lost by closing the page.
- Decision: 2026-12-27, a page that the app itself loads again, for another account, shows no warning, as staying would leave one person's page open to another. From story 5 on its edits are kept first.
- Decision: 2026-12-27, Sign out with something unsaved uses story 1.6's warning. Confirmed, the edits are gone, as CA-48 has it. A shared computer is why people sign out, so nothing is kept then.
- Decision: 2026-12-27, a sign-out in another tab does not drop this page's edits. Story 1.6 drops an unsaved name there, because that tab warned of it; nobody was warned of these. The page stays, covered, under the session-ended dialog, and the same account can go on. Nothing is written to storage for it, also not when another account signs in after that: the person signed out on purpose, so CA-48 holds, and the page stays covered (E03-REQ-23). Cost: that tab stays covered until someone signs in, discards the edits or closes it. A browser that cannot tell its tabs of a sign-out cannot tell this case from an ended session, and keeps them.

**The connection**

- Decision: 2026-12-27, "not connected" means that the browser says so, or that the server gives no answer at all to a request that the page repeats. An answer of any kind, an update's included, is a connection. So the banner says only what the page knows. A browser that calls itself offline while the server answers stops nothing: requests still go.
- Decision: 2026-12-27, a Viewer sees no banner, having no entries. One who still holds unsaved edits does.
- Decision: 2026-12-27, after the network is back, or the page is shown again, the waits begin again at 2 seconds, so that a first try that comes too early does not cost 30. Only what stands open is tried; nothing new is sent, and a request keeps its identifier.

**Access**

- Decision: 2026-12-27, an edit refused for access is not sent by itself when the role comes back. The criterion says "they are not sent again"; story 2.2 sends them. The person was told that they are not saved and may have passed the values on, so a silent save later would surprise. "Save again" sends them all on one press. Editing such an item again sends that item, as any edit does. An edit without an answer is still looked for, and "may have been saved" is still said of it (story 2.2, E01-REQ-52). Cost: one press after a role was taken by mistake; and tests of story 2.2 change with it.
- Decision: 2026-12-27, the page hears that a role is back by reading the project when it is shown again, gets the focus or has its network back, and only while it holds marked edits. Without that nothing would tell it before story 2.4, and "Save again" would never come. Such a reading is no use of the session.
- Decision: 2026-12-27, a deletion refused for access has brought its item back (story 2.2). "Save again" does not delete it, as the page shows it as there; it takes the line away, and the person deletes again. Copy says "its deletion was not saved". Kept for another account it can be read and is not put back. A deletion that still waited, or had no answer, is kept as a deletion and is put back as one.
- Decision: 2026-12-27, a half-typed text kept as the role went is taken by "Save again" as if its field had been left: saved when valid, dropped otherwise.
- Decision: 2026-12-27, the project stays on the page as view only, for a removed member too, as ruled in story 2.1. The page had it already, and taking it away would not take it back. It is gone at the next load.
- Decision: 2026-12-27, a deactivated person cannot sign in, so the dialog that covers the page would put their edits out of reach. For them alone the dialog lists the edits with Copy, without the rest of the project. The page knows a deactivation for certain: only then does the gate answer a reading with `access_changed`. Cost: until that tab is closed, whoever sits there can read those edits.
- Decision: 2026-12-27, the session read no longer clears the cookie of a session that a deactivation ended. Today it does, so a page that reads the session before its next save can no longer learn why it was refused. The cookie opens nothing, its holder is told the same by the gate already, and the next sign-in replaces it. A test of story 1.9 expects the clearing and changes with it.
- Decision: 2026-12-27, not covered: a person whose session has simply ended and who can no longer sign in, for a forgotten password say, cannot copy from under the dialog. Showing edits there to anyone would undo what the cover is for. They can reset the password in another tab.
- Decision: 2026-12-27, Copy is at every Unsaved item, whatever its reason, as a value refused for another reason needs it as much (left over from story 2.2). It is a button of its own beside the row, at least 44 pixels high on a phone, and copies plain text. Positions are "latitude, longitude", one to a line; a device that another item names goes by its label; choices are in the words the page shows; a deletion says "deleted".

**Names of buildings and floors** (story 8)

The first decision is the product owner's own. The others are Claude's, accepted on the product owner's instruction, 2026-12-28.

- Decision: 2026-12-28 (the product owner), the names of buildings and floors are saved the way walls and devices are, through the save queue, and no longer through a form that waits for the server. Save closes the form at once; the name shows in the list of floors as Saving, then as saved. One that is not saved stays in the list of unsaved edits with the reason, to be corrected or copied there. A new floor shows at once and can be opened only once it is saved; so do a new building and its first floor. A name whose access was lost is sent by "Save again", and a kept name can be put back. Reason: the form's own saver needed seven reviews in story 4, and nearly all late faults lay there, while the queue held. Cost: one more story before story 5, work of story 4 on names that is replaced, and a refusal that comes after the form has closed.
- Decision: 2026-12-28, what it supersedes in earlier epics, which are closed and are not edited. Of version 6 story 2.2: E01-REQ-55 (a closed form is looked for and never sent again) falls; the exception for buildings and floors in E01-REQ-01 and 23 falls, the form's button being what commits the name; E01-REQ-22 for a building or a floor gives way to E03-REQ-45; the ruling that such a save is sent again only from its form, and the wording for its open form, fall. E01-REQ-19 holds for names as E03-REQ-41 and 44 say, and E01-REQ-29 as for any item. Of version 6 story 2.1: its E01-REQ-23 (a refused name stays on the page with "not saved:" and the reason) holds, in the lists in place of the form. Its accepted limit goes, that Cancel after a lost reply can leave the page without a floor that was saved.
- Decision: 2026-12-28, why "Save again" may now send names, which a review of story 4 had found to make a second floor and to write over a colleague's name. Both came from the form's saver. The queue keeps an item's identifier, and sends only on a version that the page opened with or that its own work made.
- Decision: 2026-12-28, the queue gets no rule of its own for names. What differs is in the two new kinds and in the form.
- Decision: 2026-12-28, a refused or unsent name is shown on this page as the item's name wherever the page names it: the lists, a place, the report, the exported file. So it is for a wall. Cost: a report made then has a name that nobody else sees. The header says Unsaved.
- Decision: 2026-12-28, "the same name" is judged in the form against each other building, or floor of the building, by the server's own rule, and against every name it may have: the one on the page, the one the store has, and one that is without an answer. So a name that another rename frees can be used once that rename is saved, and not before. Letting the second wait for the first in the queue was weighed: two floors that exchange their names would then wait for each other. Cost: a wait of a moment, or until the connection is back. The saved name of an item that someone else is known to have changed or deleted does not count, as it is out of date; the store decides.
- Decision: 2026-12-28, a refusal afterwards then comes only from what the page does not know: another person's or another tab's change, or a full project. It is told as every refused edit is, to a screen reader too, and does not move the focus.
- Decision: 2026-12-28, a refused name is not tried again by itself, as nothing tells the page that the other name has gone. Save in its form tries it again, unchanged too.
- Decision: 2026-12-28, a refused rename is given up by typing the saved name back. The form names the saved one where the page shows another. No further button is made for it.
- Decision: 2026-12-28, an added building or floor that the store refused, or that was never sent, can be removed in the list of floors under "Manage", as a refused device can; a building goes with the floors that wait in it. Without it a refused floor could leave the page only by a reload. No question is asked before it, as only a name is lost. One that may have been saved, or of which an earlier addition may still arrive, cannot be removed; its name can be corrected.
- Decision: 2026-12-28, a new building and its first floor are one edit, one row and one request, as the server takes them. The first floor can be renamed once the building is saved. Cost: without a connection that one name waits.
- Decision: 2026-12-28, a floor can be added to a building that is not saved yet, and waits for it as a route waits for its device. A floor that is not saved cannot be opened, so nothing on it ever has to wait.
- Decision: 2026-12-28, once saved, an added floor opens by itself if the person has begun nothing else since, as it does today. The product owner was told only that it can be opened then. Leaving it closed was weighed: it would take out more code, and cost a press after every new floor.
- Decision: 2026-12-28, the row in the list of floors shows Saving and Unsaved, for its name alone; the reason is in the list of unsaved edits. It shows no "Saved": on a floor's row that could be read as said of everything on the floor. The header says Saved.
- Decision: 2026-12-28, choosing a name in the list of unsaved edits opens the list of floors and, for an Editor, the form; for a Viewer the list alone. The floor shown on the map stays, so that a drawing under way is not ended. A form that is open with something typed gives way, as it does to another rename button today. While an alignment is being made the list of floors takes nothing, and no form opens.
- Decision: 2026-12-28, Cancel gives up what was typed in the form. A name that was saved in it before is no longer the form's, and a save under way is not called back.
- Decision: 2026-12-28, when the page reads another person's name for an item whose form is open, it shows that name at once, and the next Save in the form is refused there, once, with "not saved: someone else changed this." The person has then seen the name, and a second Save replaces it. An unsaved rename that someone else's change has overtaken is held as for any item: no later name of that item is sent until the page is reloaded, or story 2.5 offers the choice. Cost: until now a new form could rename it without a reload.
- Decision: 2026-12-28, names are in no undo or redo, as a shared project has none (story 2.2, E01-REQ-47). Story 2.18 decides for names with the rest. The browser's own project keeps its form, its undo and its removal of floors.
- Decision: 2026-12-28, a name typed and not yet saved with the form's button stays unfinished work. It goes with the form when the role goes, as before, and is asked about on leaving.
- Decision: 2026-12-28, one story, not two. Renames first and additions after was weighed: in between, two mechanisms would save the name of one floor and hand its version to each other, and that is where faults like those of story 4 would come from. The change is large, but much of it is code and tests taken out.
- Decision: 2026-12-28, wording, for the product owner to change at will. In the form: the present sentences after "not saved:"; for a name still in use "another floor in this building is still saved under this name. Use it once that floor's new name is saved.", or "another building is still saved under this name. Use it once that building's new name is saved."; "a project holds at most 100 buildings and 250 floors."; under the field "Saved name: ‹name›". In the list of unsaved edits: "not saved: another floor in this building already uses this name.", "not saved: another building already uses this name.", "not saved: a project holds at most 100 buildings and 250 floors.", "not saved: its building is no longer in the project.", "Waiting for ‹building› to be saved."; everything else as for any item. At a new floor "Can be opened once it is saved."; "Remove ‹name›", then "‹name› removed."; once saved "‹name› added." as today.

**Another account**

- Decision: 2026-12-27, the edits go to the browser's `localStorage`, as the unsaved name does. The criterion asks for "the same browser", so memory and the tab's own storage are too short-lived. `localStorage` is written in one step before the page goes, and tells the other tabs. A page writes one entry of its own, so that two tabs never write over each other: `site-survey-design:unsaved:‹account›:‹random›`. It holds its format number, the project's identifier, the time, and for each edit the item, its kind, name and place, what was done, the version it was made on, the values not saved, the values of each sending that had no answer, and its reason; for a new building also its first floor's identifier and name (added 2026-12-28). No account name, no project name, no image, no key, no password.
- Decision: 2026-12-28 (Claude, accepted on the product owner's instruction, story 5's separate review), an edit also holds `base`: all the values of its item as the store had them at the edit's version, there exactly when a sending with values has no answer. By the version and the sent values alone, the person's own unanswered save cannot be told from a colleague's change that sets the same value and more, and story 7 would write over the colleague's. With `base` it judges by the whole item, as the live queue does (`whatBecame`). It is added now, as later it would need a new format, which removes the older entries. Cost: the entry holds saved values of the item. A colleague's item that is wholly the same cannot be told, which is accepted.
- Decision: 2026-12-27, bound by account and project. An installation has its own address, and storage belongs to an address; identifiers are random and never used by two installations.
- Decision: 2026-12-27, kept for 7 days, the period and the purge of CA-48. Shorter was weighed: 24 hours would lose Friday's edit on Monday.
- Decision: 2026-12-27, what a shared computer exposes is accepted. The app never shows kept edits to another account, but someone who opens the browser's developer tools can read them for up to 7 days: names of walls and devices, positions, notes. That is security design data. It happens only when another person signs in over unsaved work, and it ends when the account puts them back, discards them or signs out. Encrypting them with a key that the server gives only to that account was weighed: it needs a new route and a key fetched before it is needed, and is not done for the proof of concept.
- Decision: 2026-12-27, every edit in the list is kept, those refused for access or changed by someone else too. A value half typed and valid is first taken as if its field were left; any other is kept as text. One that was on its way is kept as "may have been saved". Unfinished work and images are not kept; that loss is accepted, and the offer says so.
- Decision: 2026-12-27, a person other than the one who made the edits may discard them, where they cannot be kept. They could close the tab as well, and the page must not hold up the computer for good. This is the one case in which another than their author agrees to the loss.
- Decision: 2026-12-27, all or nothing. When storage is full, blocked or fails, the page is not replaced. It stays covered, says that it still holds edits of the earlier account which this browser does not keep, and offers to sign in as that account or to discard them and go on. The other account learns that there are edits, not what they are. Cost: that person has one more press, or uses another tab.
- Decision: 2026-12-27, site data that a person clears, or that the browser removes, is gone, and the app cannot tell. Accepted.
- Decision: 2026-12-27, a page that learns from a save or a reading that another account is signed in reads the session at once and is replaced, in place of staying with the line "another account is signed in in this browser". Story 2.2 let it stay because the edits would have been lost. This settles its two leftovers on that line and on closed forms.

**Offered and put back**

- Decision: 2026-12-27, offered means a notice, never a save. Days may have passed, and the person should see what goes out.
- Decision: 2026-12-27, the notice is on the project's page and on the projects list, which is where a sign-in leads. The list names the project from its own rows. Administration shows nothing. Cost: someone who works only there does not hear of it. A sign-in that would open the person's only project stays on the list while edits of another project are kept, or they could run out unseen.
- Decision: 2026-12-27, one "Put back" and one "Discard" for all kept edits of a project, not for each. A route needs its device, so single choices would need rules of their own. After "Put back" the person can change or delete any of them.
- Decision: 2026-12-27, until story 2.5, an item that was changed or deleted since is left out of "Put back" and stays in the offer to be read and copied. Whether it was is decided by the version, with story 2.2's rule for what a reading means (`whatBecame`). A version that the person's own unanswered save made is no one else's change: a later value of theirs goes on it. Cost: until story 2.5 the person types the others in again.
- Decision: 2026-12-27, two kept edits of one item, from two tabs: the later one is put back and the earlier stays in the offer. An edit already on the page wins over a kept one. The offer says "this was changed since", without saying by whom, as it may have been the same person in another tab.
- Decision: 2026-12-27, two tabs that press "Put back" at once: the browser's lock for tabs decides where there is one. Without it both may take the edits, and the version and the identifier let the store save each once; the other tab then says that it was changed.
- Decision: 2026-12-27, kept edits leave the storage at "Put back", and from then on are unsaved edits of the page, with the leave-page warning. Leaving them there until each is saved would offer them twice.
- Decision: 2026-12-27, a name of a building or a floor, and a half-typed text, can only be copied: a name is saved by its form, and a half-typed text was never a value. Cost: typing a few words again. (Amended 2026-12-28: it holds for the half-typed text alone; a name is put back since story 8.)

**Wording**, for the product owner to change at will

- Decision: 2026-12-27, signing out: "Sign out and lose what is not saved?"; "‹n› edits of this project may not be saved. If you sign out, this page forgets them."; "What you have begun and not finished is lost too."; for kept edits "‹n› edits kept in this browser may not be saved. Signing out removes them."; buttons "Sign out" and "Cancel". The warning for a name alone stays as it is.
- Decision: 2026-12-27, the list: "Copy", "Copy all", "Copied.", "Save again"; without a clipboard "Copying is not allowed here. This is the text as it was when you pressed Copy: select it and copy it."; in the dialog of a deactivated person "Your access has changed, so these edits were not saved. You can still copy them."
- Decision: 2026-12-28, the text shown without a clipboard is a picture of the moment Copy was pressed, and its line says so, so that it cannot become untrue. It stays until it is closed (button or Escape), Copy or Copy all is pressed again, or the list closes. A field being typed in is left like any other when the text takes the focus, and its value is saved, brought to its limit or dropped. A second press keeps the present text until the new answer is known. A refusal that comes late takes the focus only if nothing was typed and the focus did not move since the press. On closing, the focus goes from inside the text to the button pressed, else to the save status. It replaces part 3's machinery of holding a typed value and taking away a stale text, in which a review found faults.
- Decision: 2026-12-28, "Save again" never sends a deletion that was refused for access or found not made after access was lost. Its item is brought back in that case too, as for every deletion refused for access, with its line: one rule. It replaces, for an edit held on the page, the sentence above that a deletion that still waited or had no answer is kept as a deletion; what is kept for another account is as before.
- Superseded by story 8 (see "Names of buildings and floors"), and in force until it is built. Decision: 2026-12-28 (Claude, on the product owner's instruction), "Save again" never sends the name of a building or a floor: a name is saved by its form, as kept names already are (E03-REQ-37), and E03-REQ-13 says so. A held name stays listed, marked, with Copy. Once the person may edit again its row says to choose it, which opens the form with the name typed in it: the item's rename form, or the form for a new floor or building, or the rename form of the item that the addition it was typed over turned out to make. The row stays while the form is open, and nothing is sent before Save. A name held for access stays listed until the store has it, or the person who may edit cancels its form or saves another name in its place. Nothing else lets it go: no refusal, no missing answer, no other row or form. For a Viewer, choosing the row goes to the floor. Cost: one more step for a name.
- Superseded by story 8 likewise. Decision: 2026-12-28 (Claude, on the product owner's instruction), for those names the page keeps one record for each item: the latest name the person asked to have saved and that is not known to be saved. One not yet held for access goes when the store is known to have it, when another name is asked for of that item or in the same open form, or when an Editor's save is refused or found not made (E01-REQ-55). A name held for access stays listed until the store has it, or the person who may edit cancels its form or saves another name in its place. Nothing else lets it go: no refusal, no missing answer, no other row or form.
- Decision: 2026-12-27, another account, not kept: "This page still holds edits of the account that was signed in here before. They are not kept in this browser."; button "Discard them and go on".
- Decision: 2026-12-27, the offer: "‹n› edits you made here may not be saved. They are kept in this browser until ‹date›." with "Show them"; on the projects list "‹n› edits in ‹project› may not be saved. They are kept in this browser until ‹date›.", or "in a project that you cannot open"; the panel's title "Edits that may not be saved"; "Put back"; "Discard", then "Discard these edits? They cannot be brought back."; "‹name› was saved after all."; "not saved: this was changed since."; "not saved: this was deleted since."; "This may have been saved, and was changed since."; "not put back: this page has another edit of it."; "not put back: a later edit of it was."; "not put back: a project holds at most 100 buildings and 250 floors." (added 2026-12-28); "The deletion of ‹name› was not saved."; "Shapes, notes and names you had not finished were not kept."
- Decision: 2026-12-29 (Claude, accepted on the product owner's instruction, the separate review of story 6), wording of the offer. Where no sending without an answer holds the values shown, the reason says "An earlier change of it may have been saved." and what was sent is listed under "Sent without an answer:", on the row and in Copy; where a sending holds them it is "This may have been saved." as before. Where the person's own deletion may have been saved and the item is gone, "It has been deleted since." in place of "Someone else deleted it.". While "Show them" or "Discard" reads the session: "Checking the sign-in…".

**Slicing**

- Decision: 2026-12-27, seven stories in one lane, one pull request. All change `src/main.jsx`, `src/App.jsx` or `src/sync/`. The first gives the one check of what is unsaved that the others use. The riskiest part, another account, comes fifth, because it needs that check and must not replace the page before edits can be kept; so story 2 does not yet tell the page of another account. Story 5 is not merged without story 6: edits would be kept that nobody is offered.
- Decision: 2026-12-27, keeping (5), offering (6) and putting back (7) are three stories. Together they are too large for one review, and each fails in its own way: shown to the wrong person, lost, written over someone's work.
- Decision: 2026-12-27, copying (3) and lost access (4) are two stories. The check found them too large as one, and the offer needs only the copying.
- Files each story mainly changes. 1: `src/main.jsx`, `src/App.jsx`, `src/AccountMenu.jsx`, `SignInPage.jsx`, `FloorManager.jsx`. 2: `src/sync/saveQueue.js`, `src/projects/projectChanges.js`, `projectsClient.js`, `App.jsx`, `main.jsx`. 3: `SaveStatus.jsx`, `itemKinds.js`, a new module for the text form. 4: `saveQueue.js`, `typedValues.js`, `SaveStatus.jsx`, `projectChanges.js`, `main.jsx`, `server/installation/signInStore.ts`. 5: a new module beside `src/account/pendingInput.js`, `main.jsx`, `App.jsx`, `projectChanges.js`, `AccountMenu.jsx`. 6: a new panel, `App.jsx`, `ProjectPage.jsx`, `ProjectsPage.jsx`. 7: `saveQueue.js`, `App.jsx`, the panel, the manual.
- Story 5 adds one dated sentence to AD-12: unsaved edits of an account whose page another account takes over are kept in the browser, for that account alone, for 7 days.
- What stories 2.4, 2.5, 2.6, 5.25, 6.16 and 8.5 must know is in `deferred-work.md`, "Deferred from: story 2.3, its refinement".

- Decision: 2026-12-28 (names through the queue is the product owner's decision; the place of the story is Claude's, accepted on the product owner's instruction), an eighth story, built after 4 and before 5. Story 5 writes what the queue holds to the browser, so names have to be there first. Files it mainly changes: `saveQueue.js`, `itemKinds.js`, `projectChanges.js`, `FloorManager.jsx`, `App.jsx`, `unsavedReasons.js`, `unsavedWork.js`, `unsavedList.js`. Where older lines of these Notes speak of seven stories, or of `projectChanges.js` for story 5, this holds.

**Check**

- Checked: 2026-12-28, story 8 and the changes with it, by one separate agent (Opus 5.6; its effort is not known) against the code. It found 10 points, 3 of them high: a colleague's name for a new building's first floor written over unseen; two promises of the random runs that right behaviour would break; and an open form that left an added floor stuck as not saved. All were taken up. The corrected text was not checked again.
- Checked: 2026-12-27, by one separate agent (Opus 5.6; its effort is not known) against the sources and the code. It found 17 points, 4 of them high: edits written to the browser after a sign-out in another tab; "Save again" that would never have come; a person's own unanswered save taken for someone else's change; and two edits of one item without a rule. All were taken up but one: requirements that join two results with "and" stay as they are, as in story 12.2. The corrected text was not checked again.
- Decision: 2026-12-29, wording after the review of the whole story, in place of story 2.2's where it differs. The empty list: "Nothing on this page is waiting to be saved. Drawings are never saved: import them again after you reload the page. A note, a shape or a name you have not finished is not saved." The testing notice: "…If you leave the page while it says Saving or Unsaved, those edits are lost.…". The session-ended dialog of a deactivated account: "Your account has been deactivated, so you cannot sign in again." That dialog names lost access as the cause only where it is the only one, and leaves out what asks the person to do something on the page (Claude, accepted on the product owner's instruction, 2026-12-29).
