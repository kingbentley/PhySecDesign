---
tracker_id: "SCRUM-75"
type: epic
title: "Story 2.5: Resolve a conflict without losing either edit"
parent: "initiative-shared-project"
covers: ["R18", "R21"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md"]
companions: []
after: []
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
refined: true
status: done
risk: high
---

# Story 2.5: Resolve a conflict without losing either edit

## Description

As a designer, I want a clash on the same item shown side by side, so that I can choose what to keep.

Today an edit of an item that someone else has changed or deleted stays on the page as Unsaved. It is never sent, and the person can only copy it and reload. This story shows such an item as a Conflict, sets the saved values beside the person's own, and lets the person choose for each value what to keep. An edit that was kept in the browser and meets a changed item becomes a conflict too.

## Outcome

I can choose what to keep.

## Invariants

- **INV-1 — Nothing written over unseen:** The app shall send a change or a deletion of an item in Conflict only on the version whose values the person was shown when they chose.
- **INV-2 — No change taken back in silence:** The app shall send no value of an item in Conflict that the person did not choose in the comparison.
- **INV-3 — Mine stays until I choose:** The app shall keep the person's own values of an item in Conflict on the page until E05-REQ-34 lets them go.
- **INV-4 — A way out of every state:** WHILE an item is in Conflict and the person may edit, the app shall offer a choice that ends it as soon as the saved version is known.
- **INV-5 — True words, and only what may be told:** The app shall say in the comparison only what the server told this page for this account, and shall say of nothing that it was not saved, or who did it, where the page does not know that.

INV-1 to INV-5 of version 6 stories 2.3 and 2.4, and INV-1 to INV-4 of 2.27, stay in force.

## Requirements

"Conflict" is the state of an item with an edit that is not saved because someone else changed or deleted the item since the edit was made. "The saved version" is the newest version of the item that the page has heard of. "The person's own values" are those the page has. "The person changed" a value if it differs from the version that the edit was made on, or was sent and may have been saved. "Check", "news", "in use", "edit" and "item" are as in version 6 story 2.4, "kept edit" as in 2.3. "Someone else" includes an agent, and the person's own account in another window.

**What the page knows of the store**

- **E05-REQ-01 — The version it was made on (parent R21):** WHILE an edit is not saved, the app shall keep the version that the edit was made on, with the item's values at that version, whatever is heard of the item later.
- **E05-REQ-02 — The newest known (parent R21):** WHEN a reply, a reading or a check tells of a version of an item that has an unsaved edit, the app shall keep it as the saved version only if it is newer than the one it knows.
- **E05-REQ-03 — Just the same (parent R18):** WHEN a reading of the project finds an item just as the page has it, the app shall count the edit as saved.
- **E05-REQ-04 — Settings that two people add (parent R21):** WHEN a reading or a check finds a floor's analysis settings, a floor's drawing placement or the project's capacity settings at a later version than 1, and the page's own addition of them had no answer, the app shall take them as someone else's.
- **E05-REQ-05 — Room on a full floor (parent R18):** WHEN a check tells of the deletion of an item that the page never had, the app shall send again each addition of that kind that was refused because its floor was full.
- **E05-REQ-06 — What cannot be shown (parent R21):** IF the page fails while it puts on the page what the save queue gives it, THEN the app shall send nothing more from this page, keep every unsaved edit listed with Copy, and say that the page must be reloaded.
- **E05-REQ-07 — Nothing else changes (parent R18):** The app shall otherwise send the same requests, list the same items and show the same values as before this part.

**A clash is shown**

- **E05-REQ-08 — Conflict (parent R18):** WHEN someone else's change or deletion of an item keeps an edit of it from being saved, the app shall mark the item Conflict in place of Unsaved, wherever it shows the item's save state.
- **E05-REQ-09 — In the header (parent R18):** WHILE an item is in Conflict, the save status shall read Conflict with the number of such items.
- **E05-REQ-10 — In the list (parent R18):** The list of the save status shall hold every item that is Conflict, Unsaved or Saving, each with its own mark and reason, and Compare beside each in Conflict.
- **E05-REQ-11 — From the item (parent R21):** WHILE an item in Conflict is shown in the properties or in the Capacity window, or its name in the list of floors, the app shall offer Compare there.
- **E05-REQ-12 — Side by side (parent R21):** WHEN a person presses Compare, the app shall show, for each value of the item that is not the same on both sides, its name, the saved value and the person's own value.
- **E05-REQ-13 — Who and when (parent R21):** The comparison shall say who last changed or deleted the item, and when, as far as the server has told this page, and otherwise only that it was changed or deleted since.
- **E05-REQ-14 — Whose change (parent R21):** The comparison shall keep apart the values that the person changed and those that only someone else changed, and shall say of each value that the person changed whether the saved one was changed too, where that is known.
- **E05-REQ-15 — What belongs together (parent R21):** The comparison shall treat as one value what is only right together: a position; a drawing's file, place, size and rotation; a camera's lens, sensor width and field of view; a cable route's two devices and its path; an outline.
- **E05-REQ-16 — Outlines and places (parent R21):** The comparison shall describe an outline, a path and a drawing's place by their measures and by how far the two sides are apart, and shall draw both sides in one sketch.
- **E05-REQ-17 — Not heard yet (parent R21):** WHILE the page knows that an item was changed and not yet to what, the comparison shall say that the saved version is being loaded, and offer no choice.
- **E05-REQ-18 — Keys and screen readers (parent R18):** The comparison shall be usable with the keyboard alone, name each value and side to a screen reader, and announce once each change that comes while it is open.
- **E05-REQ-19 — Both widths (parent R21):** The comparison shall show each saved value beside the person's own at 1280 and at 375 wide, without scrolling sideways.
- **E05-REQ-20 — Only for this account (parent R21):** WHILE the list of unsaved edits is withheld because another account may be signed in, the app shall show no comparison.

**A person chooses**

- **E05-REQ-21 — For each value (parent R21):** The comparison shall let an Editor choose, for each value that the person changed, the saved value or their own.
- **E05-REQ-22 — What is chosen beforehand (parent R21):** The comparison shall have the person's own value chosen beforehand where the saved one is known to be as it was when the edit was made, and nothing chosen for every other value.
- **E05-REQ-23 — What only the other changed (parent R21):** The app shall keep the saved value of everything that only someone else changed, and the comparison shall say so.
- **E05-REQ-24 — Applied (parent R21):** WHEN a person applies the choices, the app shall show the item with the saved values and their own chosen ones over them, and send the chosen values alone, on the version that was compared.
- **E05-REQ-25 — All as saved (parent R21):** WHEN the saved value is applied for every value, the app shall end the conflict and send nothing.
- **E05-REQ-26 — Only what was seen (parent R21):** IF the saved version or the person's own values are no longer those that the comparison showed when a person applies the choices, THEN the app shall change and send nothing, and show the comparison as it is now.
- **E05-REQ-27 — A choice that no longer holds (parent R21):** WHEN the saved or the person's own value of a choice changes while the comparison is open, the app shall take that choice back and say that the item was changed again.
- **E05-REQ-28 — Changed once more (parent R21):** IF the item has been changed or deleted again when the chosen values are saved, THEN the app shall overwrite nothing and show a new conflict with the chosen values as the person's own.
- **E05-REQ-29 — Refused for another reason (parent R18):** IF the server refuses the chosen values for another reason, THEN the app shall keep them on the page as Unsaved with that reason.
- **E05-REQ-30 — Deleted by someone else (parent R21):** WHERE someone else deleted a wall, an obstruction, a cable route or a security zone that the person has edited, the comparison shall offer to let it go, or to add it again as a new item with the person's values.
- **E05-REQ-31 — Deleted by the person (parent R21):** WHERE the person deleted an item that someone else has changed, the comparison shall show what they changed, and offer to delete the item as it is now or to keep it.
- **E05-REQ-32 — While it is in use (parent R21):** IF the person has begun something else with the item that is no edit yet, THEN the app shall apply nothing and say what to finish first.
- **E05-REQ-33 — Without the right to edit (parent R21):** WHILE the person may only view the project, the comparison shall show both sides and offer no choice.
- **E05-REQ-34 — It stays (parent R21):** The app shall keep a conflict, with the person's own values, until the person has applied a choice, has set the item to what is saved, or someone else has saved just the person's values.
- **E05-REQ-35 — Afterwards (parent R18):** WHEN a choice was applied, the app shall close the comparison, move the focus to where it was opened from or else to the save status, and say what became of the item.

**Kept edits, and the whole**

- **E05-REQ-36 — Put back as a conflict (parent R21):** WHEN a person chooses "Put back" for a kept edit whose item was changed since, the app shall put it on the page as a conflict and send nothing.
- **E05-REQ-37 — Not known is not guessed (parent R21):** WHERE the page does not know what a value was when a kept edit was made, the comparison shall have nothing chosen beforehand for it.
- **E05-REQ-38 — Kept whole (parent R21):** WHEN the app keeps an edit in the browser, it shall keep all of a value that belongs together (E05-REQ-15) if a part of it was changed.
- **E05-REQ-39 — Earlier kept edits (parent R18):** The app shall keep edits in the form it uses today, and read, offer and put back those that an earlier build kept.
- **E05-REQ-40 — Deleted since (parent R18):** WHEN the item of a kept edit was deleted since, "Put back" shall leave the edit in the offer, to be copied or discarded.
- **E05-REQ-41 — Made without a connection (parent R21):** WHEN a connection comes back and someone else has changed the item of an edit made meanwhile, the app shall show a conflict and leave their change as it is.
- **E05-REQ-42 — Different items (parent R21):** WHEN two people edit different items of one kind at once, the app shall save both edits and show no conflict.
- **E05-REQ-43 — Whole or not at all (parent R21):** IF one item of an operation that changes several is not at the version it names, THEN the project's store shall apply none of the operation's changes.
- **E05-REQ-44 — Manual (parent R18):** The user manual shall say what Conflict means, how to compare and choose, what is kept without asking, and what happens to a deleted item.

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | What the page knows of the saved version has one place | E05-REQ-01 to 07 | INV-1, INV-3 |
| 2 | A clash is shown side by side | E05-REQ-08 to 20 | INV-5 |
| 3 | I choose what to keep, and nothing is written over unseen | E05-REQ-21 to 35 | INV-1 to INV-5 |
| 4 | Kept edits become conflicts, and the whole is described | E05-REQ-36 to 44 | INV-1 to INV-5 |

## Source criteria

As a designer, I want a clash on the same item shown side by side, so that I can choose what to keep.

Covers: FR-42, FR-21 (Conflict status). Screens: S-F7 pattern on desktop.

**Core behaviour**
- When two browsers edit the same camera and both save, the first save is accepted and the second becomes a conflict.
- The conflict is shown on the item and keeps its pending values.
- When two browsers edit different cameras and both save, both succeed.
- The header save status shows Conflict with a count, and its list includes the conflicting items.
- Opening a conflict shows, for each field that differs, the saved value, who saved it and when, beside the pending value.
- For each field the user keeps the saved value or reapplies their own.
- Choosing the saved value for every field clears the conflict and saves nothing.
**Refusals and edge cases**
- Saving the reapplied choices checks the item's version again; if the item has changed once more, a new conflict is shown and nothing is overwritten.
- An edit left Unsaved during a lost connection, whose item someone else changed meanwhile, becomes a conflict on reconnection and does not overwrite the other person's change.
- A conflict stays on the page until the user resolves it, and is never merged or dropped without the user's choice.
- An operation that changes several items is applied completely or not at all: if one of its items conflicts, none of its changes is saved.

**What is there already, and where the rest is met.** Read in the code and the tests on 2026-12-31; no test was run.

| Criterion | Today | Left to do |
| --- | --- | --- |
| Two edit one camera: the first is saved, the second is a conflict | The second is refused, or marked before it is sent, and never sent again (E04-REQ-21). It reads Unsaved | E05-REQ-08 |
| Shown on the item, keeps its values | The values stay; the mark is "Unsaved" | E05-REQ-08, 11, 34 |
| Two edit different cameras: both succeed | So, by the item's own version | A test: E05-REQ-42 |
| The header shows Conflict with a count, and the list has the items | Neither | E05-REQ-09, 10 |
| Each value that differs: saved, by whom and when, beside the pending one | The queue has the saved values with who and when (`theirs`); no page reads them | E05-REQ-12 to 20 |
| For each value, keep the saved one or reapply one's own | Not there | E05-REQ-21 to 24 |
| All saved: the conflict goes and nothing is sent | Only by typing the saved values (E04-REQ-22) | E05-REQ-25 |
| The version is checked again; changed once more is a new conflict | The store checks every change | E05-REQ-26 to 28 |
| An edit left Unsaved without a connection | The check on reconnection marks it (E04-REQ-17, 21) | It becomes a conflict: E05-REQ-41 |
| Stays until resolved, never merged or dropped | It stays; only a reload ends it | E05-REQ-34 |
| An operation of several items is whole or nothing | Built by stories 2.1 and 2.2, and tested: `server-tests/project-changes.test.ts`, "one operation of two items with one stale, in either order: neither changes ...", and `server-tests/project-obstructions.test.ts`, "an operation of two items with one stale or wrong changes neither ...". The page sends one item in an operation; an agent may send several | None but keeping it: E05-REQ-43 |

## Done when

- Two people at one project, at 1280 and 375 wide, change the same camera, wall, note, drawing's place, analysis settings, capacity settings and floor name: the second sees Conflict, compares, and ends each by the saved values, by their own, and by some of each where the item has several values; the store and both pages then agree.
- After every choice the store holds what the other person saved in every value that the comparison did not offer.
- A comparison that is open while the other person changes or deletes the item again sends nothing that was chosen before.
- No order of events leaves an item in Conflict that a person who may edit cannot end without a reload.
- An edit kept in the browser whose item was changed since is put back as a conflict and ended in the same way.
- Every entry of `deferred-work.md` that version 6 story 2.5 owned is closed or has another owner, but for the test in `connection.spec.mjs`, which the orchestrator looks at.
- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- Non-goal: a new route, or a new field of the server's replies. The page has what it needs from the check.
- Non-goal: a history of an item, what a value was before a colleague changed it, or what a deleted item held. The server tells nobody (story 2.27), and the comparison says nothing of it.
- Non-goal: merging within one value, such as two versions of a note's text or single corners of an outline.
- Non-goal: a choice for several items at once.
- Non-goal: keeping a conflict through a reload. As for every unsaved edit, the browser asks before the page goes (story 2.3).
- Non-goal: adding a deleted device, survey note, building or floor again. Nobody can delete one yet; stories 2.6, 2.10 and 2.16 settle it (`deferred-work.md`).
- Non-goal: undo of a choice (2.18), and conflicts of what is not built, such as ports, checklists, issues and imports.
- Must not change: what is sent for an edit when nobody else is at work, request for request; on which version an edit goes; what `intake.js` decides for an item; the form of kept edits; the package with no server.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R18, R21
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.5: Resolve a conflict without losing either edit"
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-21, FR-42, FR-68, NFR-2, NFR-3
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 5.1 Project frame (S-01), 6 The status language, 8.5 Connection loss and conflicts, 11 Components
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, row "Conflict" (S-F7)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-5, AD-6, AD-7, AD-22
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md and _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-who-made-a-change-and-what-it-was-before/epic-who-made-a-change-and-what-it-was-before.md, sections Requirements and Notes
- before — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md, sections Requirements and Notes
- deferred — _bmad-output/program-physecdesign/deferred-work.md, the entries owned by version 6 story 2.5; _bmad-output/program-physecdesign/accepted-limits.md, "Story 2.4", rows 4, 5 and 7, and "Story 2.5"

## Notes

Every decision below is of 2026-12-31 and is Claude's, accepted on the product owner's instruction to decide and record without asking. The product owner can overrule any of them.

- Decision: refined on the settled path. The criteria, FR-42, UX 8.5 and AD-5 say what happens; no epic PRD, UX or architecture is written. The screen follows the canvas's Conflict screen in substance and the panel of kept edits in build.
- Decision: there is no prerequisite. Story 2.27 is merged, no fix story is open that this needs, and the server does all that is asked of it.
- Fixed by the product owner (2026-12-31, story 2.27): only Editors are told who made a change, a Viewer's page says "someone else", tokens are told nobody, and nobody gets earlier or deleted values through the check.

**What the page knows**

- Decision: two records for each item, not one and not today's four. The comparison needs both the version the edit was made on and the newest saved one, so one record cannot do. Today `held` is the first in most cases and the second in one, where `madeOn` then holds the first; `theirs` is the second, but not when a reading or a refusal found it. From story 1 on, `held` is always what the page's value was made on, and the only version ever sent; `theirs` is always the newest saved one where that is another; `madeOn` goes. One function writes `theirs` and ignores what is not newer. The news that waits stays apart: it is not yet judged, and is no knowledge.
- Decision: it is done first, as a part of its own. Against it: it touches the code that all earlier faults came from, and changes nothing people see. For it: this story adds two more writers (the choice, and a kept edit put back) and a reader that shows both to a person, and both high faults of story 2.4's reviews were one place left behind. A wrong base would make the comparison send a colleague's value back. The risk is held by comparing every request, row and entry of the present random runs before and after.

**What is compared**

- Decision: three values are looked at: that of the version the edit was made on, the person's, and the saved one. From them each value of the item is one of these:

| The person changed it | The saved one changed | Shown | Choice |
| --- | --- | --- | --- |
| no | no | no | none |
| yes | no | both sides | one's own chosen beforehand |
| no | yes | the saved value, under "Also changed" | none: the saved value stays |
| yes | yes, to another value | both sides | nothing chosen beforehand |
| yes | yes, to the same | no | none |
| yes, and what it was is not known | not known | both sides, where they differ | nothing chosen beforehand |
| yes, more than once, and the saved value is one that the person sent without an answer | not known: it may be their own save | both sides | nothing chosen beforehand |

- Decision: a value that only the other person changed is shown and not offered. There is no own value to reapply, and what the page still has is only what it was before. Offering it would let one press take a colleague's change back. Whoever wants that edits the item afterwards.
- Decision: one's own value is chosen beforehand where the saved one is as it was. The usual clash is a camera moved by one and named by the other; it then takes one press. That press, with every value in view, is the person's choice: nothing is merged before it.
- Decision: where what a value was made on is not known. For an open page it always is, but for an item that two people added (settings, a drawing's place) and for a kept edit without `base`. It is not guessed: nothing is chosen beforehand.
- Decision: a value that was sent and may have been saved counts as changed by the person, also if they have set it back since. Else their setting back would be passed over.
- Decision: what belongs together is one value, whole from one side, and is shown whole. A device's latitude and longitude: two moves mixed give a place nobody chose. A drawing's file, PDF page, place, width, height and rotation: an alignment sets them all for one file. A camera's lens, sensor width and field of view: the server refuses them if they do not fit. A route's two devices and its path. An outline, a note's list of measurements, a note's place, an analysis area: each is one stored value already. All others stand alone, a drawing's name, opacity, visibility and lock among them. Cost: with one's own drawing place, a rotation that only the other person made goes; both sides show the rotation, so it is not in silence.
- Decision: outlines. An outline or a path is said as its number of points, its length and for a closed one its area, and how far the two sides are apart at most ("up to 1.4 m apart", never the same text for two that differ). A small sketch shows both at one scale, the saved one as a full line and one's own as a broken line, with a legend. The page's map keeps showing one's own. Drawing the saved shape on the map was weighed: it needs a new layer in both map providers. Coordinates in a list were weighed too: nobody can compare them.
- Decision: a drawing's place is said as position, width, height and rotation, with its outline in the sketch. The image itself is not saved (story 2.9), so the comparison shows only the file's name.
- Decision: who and when is said once for the item, as "last changed by": the server names only who made the present version (E27-REQ-12), so nobody can say who set each value. The criterion's "who saved it" is met for the version that is shown.

**Each kind of conflict**

| Conflict | The person sees | Choices | What each sends |
| --- | --- | --- | --- |
| Changed by someone else, before or after the page tried to save (`changed`) | Both sides | A side for each own value | The chosen own values as a change of the saved version; nothing if none |
| Perhaps saved, and changed since (`changedSince`) | The same, and that it may have been saved | The same | The same |
| Deleted by someone else while the person edited (`deleted`); perhaps saved, or saved, and deleted since (`deletedSince`, `used`) | Who deleted it and when, and the person's own values | Let it go; add it again as a new item | Nothing; an addition with a new identifier and the person's values |
| The person deleted what someone else changed | The item is back on the page (as today); what was changed | Keep it; delete it | Nothing; a deletion of the saved version. With other own values of it unsaved, they are offered as above |
| Both deleted it | Nothing: it is done (E04-REQ-22) | None | Nothing |
| The name of a building or a floor | Both names | A side | A rename of the saved version. If the name is taken by then: Unsaved with that reason, and corrected in its form |
| The name of the project | Never a conflict: a shared project's page does not change it | None | Nothing |
| Settings or a drawing's place that two people added | Both sides, nothing chosen beforehand | A side for each value that differs | A change of the saved version |
| A kept edit put back, its item changed since | As changed, "changed since your edit" | As changed | As changed |
| A kept edit of an item deleted since | It stays in the offer with that reason | Copy; Discard | Nothing |
| An edit made without a connection | As changed or deleted, once the connection is back | As above | As above |
| Known to be changed, and not yet to what: after a refusal, until the next check, about 3 seconds | "The saved version is being loaded." | None yet; it can be closed | Nothing |

- Decision: "add it again" is offered. The criterion says "reapplies their own", and without it an edit of a deleted item could only be lost. It makes a new item, as FR-42 says that a stale tab must not recreate a removed one and an identifier is never used again: it is a person's press after being told. If the floor is full, the new item is listed as Unsaved with that reason, and nothing is gone.
- Decision: a kept edit of a deleted item stays in the offer. It holds only the changed values, so no whole item can be made of it.
- Decision: the form of a name keeps its own rule for a change since it was opened (E03-REQ-43). It is the same choice in small: the first Save is refused, the form shows "Saved name: …", and only a second Save replaces it. A window for one value over a form that is open would be a second step for nothing. A name that is in Conflict opens the comparison from Rename.
- Decision: the reply that refuses a change holds the item as it is now (`current`), and the page goes on not reading it. The next check brings the same with who and when, about 3 seconds later. Reading it would be one more way into the queue.

**While it is open**

- Decision: the comparison is a panel over the page (`PanelDialog`, as the panel of kept edits), at the width of the page on a phone. UX 8.5 asks for a side panel on desktop; the properties beside the map leave 256 pixels for two columns at 1280, and names, capacity settings and deleted items have no properties there. While it is open nothing else on the page can be edited, which takes several orders of events away. The map stays in view behind it where there is room.
- Decision: one rule for all that moves. A choice holds for the two values it was made between. When either changes, the choice goes, a line says so, and what is applied names the version and the own values that were shown; the queue compares both again and does nothing if either is another by then. There is no lock and no timer.

| Event | What becomes of the open comparison |
| --- | --- |
| The item is changed again | It shows the new saved values and the name; choices whose values changed go; "‹name› changed this again. Look at the marked values once more." |
| The item is deleted | It becomes the one for a deleted item; every choice goes |
| Someone saves just the person's values | The conflict is over: it closes and says "This is saved now: the same values were saved by someone else." |
| The person's role goes to Viewer | Both sides stay, the choices go, "You can no longer edit this project. You can still copy your values from the list." Back as an Editor, choices are offered again |
| The session ends, the same person signs in again | It stays under the dialog, and is there afterwards |
| Another account may be signed in | It closes (E05-REQ-20). The edits are kept as story 2.3 says, and what was chosen and not applied is gone |
| The connection is lost | It stays and can be applied: the change waits as every edit does, and the store checks its version when it goes. "Not connected" stands as today |
| The reply to the applied change is lost | As for every save: the same request again until it is answered (AD-5); found changed since, it is a new conflict |
| The person edits the item further | Not from this window's page while the panel is open. A text whose two seconds run out, or an edit before it was opened, is the own value then, and a choice made against the earlier one goes |
| The page is reloaded | The browser asks first. The conflict is gone, and the saved values are shown |
| It is closed without a choice | The item stays in Conflict; choices not applied are forgotten |

- Decision: a Viewer cannot end a conflict. They can copy, and a reload shows what is saved, as for every edit left when the right to edit went (story 2.3).

**What may be told**

- Decision: the comparison shows only the present version and the person's own values. That "someone else changed this value" is worked out on the page from the version it was given earlier. No earlier value is shown as the colleague's old one, and of a deleted item only the person's own.
- Decision: the name comes from the check, "someone else" where it withholds it. Names told while the person was an Editor stay (E27-REQ-11). Where a reading found the change, or a kept edit was put back, the page cannot know who it was, and it may have been the person: it says "This was changed since your edit."

**Wording, for the product owner to change at will**

- Status: "Conflict 2". Conflict goes before Unsaved, Unsaved before Saving, and each counts its own; the list has all of them. The mark has its own icon and its own colour token, and never colour alone.
- Reasons in the list: "not saved: ‹name› changed this." "not saved: ‹name› deleted this." "not saved: this was changed since your edit." (put back). "This may have been saved, and was changed since." "This may have been saved, and was deleted since." "This was saved, and has been deleted since." The sentences that ask for a reload go. Button: "Compare".
- Panel: title "Compare: ‹item›". Under it "Last changed by ‹name›, ‹time›.", "Deleted by ‹name›, ‹time›." or "This was changed since your edit." Columns "Saved" and "Yours". Of a value changed on both sides: "Changed on both sides."; by the person alone: "The saved value is as it was when you made your edit."; where that is not known, nothing. Neither says "you both": the other change may be the person's own, from another window. The part without choices: "Also changed, and kept as saved".
- Buttons: "Use these choices" and "Close". Pressed with a choice missing: "Choose “Saved” or “Yours” for each value first." Only saved values changed: "You have no other value here than what is saved." and "Show what is saved" as the button.
- Deleted: "Your values are not in the project." with "Add it again as a new item" and "Let it go". The person's deletion: "You deleted this. It was changed since." with "Delete it" and "Keep it".
- Waiting: "The saved version is being loaded." In use: "Finish or cancel what you are doing with this item first." Changed as it was applied: "Nothing was changed: ‹name› changed this in the meantime. Compare again."
- Afterwards: "‹item›: your choices are being saved.", "‹item› is shown as saved.", "‹item› was added again.", "‹item› is being deleted."
- The page that failed (E05-REQ-06): "This page cannot go on: a change could not be shown. Copy what is not saved, then reload the page."

**Slicing**

- Decision: four stories in one lane and one pull request, as all change `saveQueue.js` or `App.jsx`. Story 1 makes what the others read right. Story 2 shows and can change nothing in the store. Story 3 is the riskiest, and comes on ground that was reviewed. Story 4 brings in the second source of conflicts and closes the epic. After each the branch works: after 2 a conflict can be looked at and ended by a reload, as today; after 3 kept edits are left in the offer, as today. Merged only whole.
- Decision: separate reviews of stories 1, 3 and 4, none of 2; and one of the whole.
- Decision: story 3's states and events are a table in a module without React, with random runs with checked counts from the start; the comparison itself is a pure function tested value by value.
- Where each deferred entry goes; `deferred-work.md` has the reason at each. From story 2.3: edits and kept edits as conflicts, stories 2 to 4; a name as a conflict, 2 and 3; `base` and the number of the kept form, 4; reasons as sentences, 1; a changed item without its present value, 1 and 2; the form's own rule, closed by the ruling above. From 2.4: an edit whose item was changed, 2 and 3; the four places, 1; settings that two people add, 1; a reading that finds the same, 1; a full floor, 1 and an accepted limit. From 2.27: a page that fails while it shows a change, 1; a full floor, 1. The test in `connection.spec.mjs` stays with the orchestrator.
- Decision: reasons by code. In the queue, the reason of a deletion taken back becomes a code (story 1), so nothing there compares sentences any more. The filter over sentences in `keptText.js` stays: it reads lines that an earlier build may have kept for 7 days, and what the server said. A test goes over every reason of today.
- Decision: the form of kept edits is not changed. The names of the values a person changed are in `values`, and that is all that is needed to never send another's value back; `base` would only allow a choice beforehand. A new number of the form would make a tab still open from the build before remove the entries of a newer one.
- Not checked by a separate agent: the refining agent could start none. It went through the ticket, set and dependency checks and an adversarial reading of the tables itself, inline.
