---
tracker_id: "SCRUM-450"
id: 4
type: story
title: "Kept edits become conflicts, and the whole is described"
parent: "epic-resolve-a-conflict-without"
covers: ["E05-REQ-36", "E05-REQ-37", "E05-REQ-38", "E05-REQ-39", "E05-REQ-40", "E05-REQ-41", "E05-REQ-42", "E05-REQ-43", "E05-REQ-44"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [3]
refined: true
hitl: false
risk: high
---

# Kept edits become conflicts, and the whole is described

## Description

Edits that were kept in the browser, because another account signed in on the page, are offered to their person again. "Put back" left those whose item was changed since, to be copied only. Now it puts them on the page as conflicts, to be compared and chosen like any other.

**Careful with what is not known.** A kept edit holds the values that the person changed, and not always what they were before. Then nothing is chosen beforehand.

**The whole.** This part also shows, with two people and every criterion of the story, that different items never clash, that an operation is applied whole or not at all, and that an edit made without a connection becomes a conflict. The user manual says what Conflict means and what to do.

## Requirements

- **E05-REQ-36 — Put back as a conflict (parent R21):** WHEN a person chooses "Put back" for a kept edit whose item was changed since, the app shall put it on the page as a conflict and send nothing.
- **E05-REQ-37 — Not known is not guessed (parent R21):** WHERE the page does not know what a value was when a kept edit was made, the comparison shall have nothing chosen beforehand for it.
- **E05-REQ-38 — Kept whole (parent R21):** WHEN the app keeps an edit in the browser, it shall keep all of a value that belongs together (E05-REQ-15) if a part of it was changed.
- **E05-REQ-39 — Earlier kept edits (parent R18):** The app shall keep edits in the form it uses today, and read, offer and put back those that an earlier build kept.
- **E05-REQ-40 — Deleted since (parent R18):** WHEN the item of a kept edit was deleted since, "Put back" shall leave the edit in the offer, to be copied or discarded.
- **E05-REQ-41 — Made without a connection (parent R21):** WHEN a connection comes back and someone else has changed the item of an edit made meanwhile, the app shall show a conflict and leave their change as it is.
- **E05-REQ-42 — Different items (parent R21):** WHEN two people edit different items of one kind at once, the app shall save both edits and show no conflict.
- **E05-REQ-43 — Whole or not at all (parent R21):** IF one item of an operation that changes several is not at the version it names, THEN the project's store shall apply none of the operation's changes.
- **E05-REQ-44 — Manual (parent R18):** The user manual shall say what Conflict means, how to compare and choose, what is kept without asking, and what happens to a deleted item.

The epic says what "Conflict", "the saved version", "the person's own values" and "the person changed" mean, and has the tables and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (nothing written over unseen), INV-2 (no change taken back in silence), INV-3 (mine stays until I choose), INV-4 (a way out of every state), INV-5 (true words, and only what may be told). The invariants of version 6 stories 2.3, 2.4 and 2.27 stay in force.
- Must not change: which kept edits are put back and saved without a conflict, and their lines; how long edits are kept and for whom; that nothing is kept of what is saved in the project (story 2.3, INV-4).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E05-REQ-36, INV-1 | Kept changes, additions of settings and deletions whose item was changed since the edit; with `why` that says so and without; with a sending that had no answer | On the page in Conflict with the person's values, nothing sent, gone from the offer; "changed since your edit", or that it may have been saved | Unit test for each; browser test for a wall and a name |
| E05-REQ-36, INV-3 | Two kept edits of one item; one whose floor, building or device is gone; news of the item waiting as it is in use; an unsaved edit of the item on the page; the browser refuses to give the entry up | The latest as a conflict, the earlier left with today's line; left, each with its reason of today | Unit test for each |
| E05-REQ-36, INV-3 | A failure, and another tab, between taking an edit out of the browser and putting it on the page | At every moment the edit is in the browser or on the page | Unit test, as for "Put back" today |
| E05-REQ-37, INV-2 | A kept change of a height, the other has changed the name, and then the height too; the same with `base` | The height to be chosen, nothing beforehand; the name under "Also changed" or not shown, and never sent; with `base` as for an open page | Unit test |
| E05-REQ-37 | News of the item comes after it was put back: the height once more, another value | The new saved height, still to be chosen; the other value under "Also changed", never taken for the person's | Unit test |
| E05-REQ-38 | A kept edit of a lens alone, a drawing's rotation alone, a route's path alone; put back with nothing changed since, and with another part changed since | The whole of it kept; one change with what differs from the store; a comparison with that whole as one's own | Unit test |
| E05-REQ-39 | Entries as each earlier build wrote them, from the fixtures of `kept-edits`; an entry of this build read by the check of the build before | Offered and put back, those with half of such a value too, the missing part from what is saved and shown so; accepted | Unit test, with the old `parseKept` copied into the test |
| E05-REQ-39 | A conflict that is on the page as another account signs in | Kept with the values the person changed and the version the edit was made on, never the saved version's | Unit test; the random runs of `project-kept-random` |
| E05-REQ-40 | A kept edit of a wall deleted since | Left, "deleted since", with Copy and Discard | The present test |
| E05-REQ-41 | Two items edited without a connection, one of them changed meanwhile by someone else; the connection comes back | One saved, one in Conflict; the other person's value in the store; ended with "Yours" | Browser test, 1280 and 375 wide |
| E05-REQ-42 | Two browsers move two cameras at the same time, ten times | Both saved each time, no conflict | Browser test |
| E05-REQ-43 | An operation of three items with one stale, in each place | Nothing changed, no log entry, no kept result; every stale item answered | The two present server tests, run; a third item added to one of them |
| INV-1 to INV-4 | The random runs of "Put back" (`put-back-random`) with conflicts put back, compared and ended | As in story 3; each kept edit ends saved, let go by a choice, or in the offer | Server test with counted outcomes, and a fault put in |
| E05-REQ-44 | The manual | What the build does; every message in it is one that the page has | Read; the PDF built and its changed pages looked at |

Verify: Keep an edit of a wall for a person by signing in as another account, have a colleague change that wall, sign in as the first person again and choose "Put back": the wall reads Conflict, Compare shows both heights, and "Yours" saves the kept one.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/epic-resolve-a-conflict-without.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-21, FR-42, NFR-2, NFR-3
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, row "Conflict" (S-F7)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-6, AD-7)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. "Put back" takes an edit out of the browser, where it is safe for 7 days, and puts it on a page that a reload empties; and a wrong guess of what the edit was made on would send a colleague's value back.
- Separate review: yes, a `bmad-code-review` by a fresh agent of the "Put back" part. Then the review of the whole story by another, with these two questions besides `REVIEW.md`: is there any order of events after which a value that only a colleague changed is sent back by a page that did not choose it; and is there any item in Conflict that an Editor cannot end without a reload?
- One check beyond the criteria: two builds side by side. A page of the build before this story keeps edits, this build puts them back; this build keeps edits, and a tab of the build before does not remove them.
- Tests likely affected: `tests/put-back`, `tests/kept-edits`, `tests/kept-text`, `tests/kept-offer`; `server-tests/put-back*`, `project-kept-random`, `project-save-kept`, `project-changes`, `project-obstructions`; browser: `put-back`, `kept-offer`, `another-account`, `conflict`, `connection` (but for the test near line 328, which the orchestrator looks at).
- Closes in `deferred-work.md`: kept edits become conflicts; `base` beside a sending only; the number of the format.

**Pointers** (read on 2026-12-31)

- `decidePutBack` (`src/account/putBack.js`) answers `changed` in two places: where `why` says so, and in `byVersion`. Both become a new outcome that is taken as `put` is (`noPlace`, `isBehind`, `claimed`, `leftBehind`, the taking out of the browser), and goes on the page as a conflict. `deleted` stays. Extend the table at its head first.
- `enter` of the queue tells it of an edit before the page shows it. Without more it would be sent on the present version: that is the one fault to keep out. The queue has to have it as `stuck` and with `theirs` before `take` sees it.
- What it was made on: the kept `version`, and `base` where the entry has it. Without `base` the page shows the saved values with the kept ones over them, only the names in `values` count as the person's, and for these what they were is not known. A later change of any other value is then known to be the other person's, as the page had it at the time it was put back.
- The kept form: `values` may hold more names than today, which every build reads (`isValues`); `base` may not be there without a sending, or the build before removes the whole entry (`isEdit`). So nothing is added to the form.
- `keptOf` completes a device's position by hand today. It takes the groups of `itemKinds.js` instead (story 2), for every kind.
- `isHeldAsMade` asks every value in `values`: with whole groups an edit may read as a conflict where it read as saved before, if someone changed another part since. That is right: the person sees both.
- The page's own unsaved edits line and the panel's own lines say what became of each edit; "Nothing here can be put back" must not be said after a conflict was put on the page.

**Documents that the builder changes with the build**

- `docs/user-manual/07-designing.md`: "What is saved" (the four states and what Conflict means), "See and copy what is not saved" (Compare), "What you are working on" (the line on input that "stays on this page as not saved" stays true), "When you both changed the same item" (rewritten: compare, choose, what is kept without asking, deleted items, "someone else"), "If someone else signs in" where "Put back" is described, and the renaming of a floor. `09-troubleshooting.md`: the rows "… changed this." and "… deleted this.", "A change stays Unsaved", a new row for the page that cannot go on. `10-glossary.md`: Conflict. `COVERAGE.md` and the PDF.
- `site-studio/README.md`: the paragraph on the list of what is not saved; for agents nothing new.
- The product, UX and architecture documents belong to John, Sally and Winston. Add these sentences, dated 2026-12-31 and as "Claude, accepted on the product owner's instruction", changing nothing else:
  - PRD FR-42, after "check again when saving": "A value that only the other person changed stays as saved and is not offered. An edit of an item that was deleted may be added again as a new item, never under the old identity."
  - UX 8.5, "Conflict": "On desktop and phone it is a panel over the page. Where the saved value is as it was when the edit was made, the user's own is chosen beforehand; where both changed it, nothing is. Values that only the other person changed are listed and stay. If the item changes while the comparison is open, the choices between changed values are taken back. A deleted item can be let go or added again as a new one." UX 5.1, "Save status": "Conflict is shown before Unsaved, and Unsaved before Saving."
  - Architecture AD-5: "The page keeps the version and values that an edit was made on beside the newest saved ones. A resolved conflict is an ordinary change of the saved version that was compared, with the chosen values alone; it needs no route of its own." AD-6: "An incoming change of an item with an unsaved edit makes it a conflict."
- `accepted-limits.md`, "Story 2.5", and `deferred-work.md`: written at the refinement; correct them where the build turns out otherwise.
- `AGENTS.md`, "Open items" and "Built so far": the orchestrator's.
