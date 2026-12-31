---
tracker_id: "SCRUM-447"
id: 1
type: story
title: "What the page knows of the saved version has one place"
parent: "epic-resolve-a-conflict-without"
covers: ["E05-REQ-01", "E05-REQ-02", "E05-REQ-03", "E05-REQ-04", "E05-REQ-05", "E05-REQ-06", "E05-REQ-07"]
invariants: ["INV-1", "INV-3"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: []
refined: true
hitl: false
risk: high
---

# What the page knows of the saved version has one place

## Description

For each item the page has to know two things: the version that the person's value was made on, and the newest version that is saved. Today that knowledge is spread over several records that several ways in write to, and earlier faults came from one of them being left behind. This part puts it in one place, so that the next parts can show it to a person and act on it.

**Hardly anything to see.** The same requests go out and the same items are listed. Five small faults go on the way: an edit listed though the store has just that; settings that two people added, taken for one's own; an addition left waiting though its floor has room again; a copy of an edit that held a colleague's earlier values too; and a page that fails while it shows a change, which could then send old values.

## Requirements

- **E05-REQ-01 — The version it was made on (parent R21):** WHILE an edit is not saved, the app shall keep the version that the edit was made on, with the item's values at that version, whatever is heard of the item later.
- **E05-REQ-02 — The newest known (parent R21):** WHEN a reply, a reading or a check tells of a version of an item that has an unsaved edit, the app shall keep it as the saved version only if it is newer than the one it knows.
- **E05-REQ-03 — Just the same (parent R18):** WHEN a reading of the project finds an item just as the page has it, the app shall count the edit as saved.
- **E05-REQ-04 — Settings that two people add (parent R21):** WHEN a reading or a check finds a floor's analysis settings, a floor's drawing placement or the project's capacity settings at a later version than 1, and the page's own addition of them had no answer, the app shall take them as someone else's.
- **E05-REQ-05 — Room on a full floor (parent R18):** WHEN a check tells of the deletion of an item that the page never had, the app shall send again each addition of that kind that was refused because its floor was full.
- **E05-REQ-06 — What cannot be shown (parent R21):** IF the page fails while it puts on the page what the save queue gives it, THEN the app shall send nothing more from this page, keep every unsaved edit listed with Copy, and say that the page must be reloaded.
- **E05-REQ-07 — Nothing else changes (parent R18):** The app shall otherwise send the same requests, list the same items and show the same values as before this part.

The epic says what "Conflict", "the saved version", "the person's own values" and "the person changed" mean, and has the tables and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (nothing written over unseen), INV-3 (mine stays until I choose). The invariants of version 6 stories 2.3, 2.4 and 2.27 stay in force.
- Must not change: what `intake.js` decides (its table and its file); when a check, a reading or a repeat is made; the form of kept edits; the wording of every reason but the one new line.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E05-REQ-07 | The queue before and after the change, over every seed of the random runs that are there (`project-save-names-random`, `project-kept-random`, `put-back-random`, `project-news-random`, `project-news-random-2`) and the runs within `project-save-queue`, `-devices`, `-drawn`, `-settles` | Every request, list of states, item taken in and kept edit is the same, but for those that E05-REQ-02 to 06 change; each difference is named with its reason | A trace of both, compared line by line, not committed; the way it was made is in the result file |
| E05-REQ-01, INV-1 | An edit that waits, was refused as changed, was made and changed since, may have been saved and was changed since; then newer news, a reading and a reply | The version and values it was made on stay as they were, and no other version is ever sent | Unit test for each; the random runs |
| E05-REQ-01 | A save without an answer that was made, changed by someone else, and edited again by the person; then Copy, and the edit kept for the person | Copy and the kept edit hold the values that the person changed, and none that only the other changed | Unit test |
| E05-REQ-02 | News of version 4, then a reading at 3; a reading at 4, then news of 4 with a name; a reading that finds the item gone, then the news of its deletion | Version 4 stays; the name is added; deleted, and then by whom | Unit test for each |
| E05-REQ-03 | An addition without an answer, set since to the value that a reading then finds; the same with a deletion taken back | Saved, nothing listed, nothing sent; still listed | Unit test |
| E05-REQ-04, INV-1 | Own analysis settings without an answer; another adds others and later sets just the values of the person's; the person has edited them since, or not | Listed as changed since, with the saved values known and nothing said of what it was made on; saved | Unit test; the exemption for these kinds in `news-runs.ts` is taken out and the runs pass |
| E05-REQ-05 | A wall refused as the floor was full; news of the deletion of a wall that the page never had; the same while the floor is still full | Sent again once; refused again, and listed with the same reason | Unit test |
| E05-REQ-06, INV-3 | What the page does with a colleague's change, with a reply and with a reading throws once; then an edit, a check, "Save again", the network back | Nothing more is sent; each unsaved edit is listed and can be copied; the line of the epic; further checks count as answers that cannot be used | Unit test for each of the three; browser test for a colleague's change |
| INV-1, INV-3 | The present random runs | No version written over unseen, no edit gone without a reason, counts at least as today | Server test |
| | Each of these put in once: the older version kept in place of the newer; the base moved with the saved version; the deletion's floor asked for; the queue going on after the failure | A test fails for each | Faults put in, named in the result file |

Verify: In two browsers, change the height of one wall in both, the second without a connection, and connect it again: the second page lists its edit as not saved, with the first person's name, and the first person's height is in the store, as before this part. All server tests of the queue pass, and its random runs send the same requests as before.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-resolve-a-conflict-without/epic-resolve-a-conflict-without.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-21, FR-42, NFR-2, NFR-3
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, row "Conflict" (S-F7)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-6)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. It changes the records from which the queue takes the version it sends, and earlier faults came from there. What limits it: the store checks every version, and the traces show any other request.
- Separate review: yes, a `bmad-code-review` by a fresh agent. An edit could be sent over a version nobody saw, or go from the list. Give it the question: is there any path on which the version that is sent, and the values it is compared with, are not of the same version?
- One check beyond the criteria: the queue's own random runs once with ten times the seeds.
- Tests likely affected: `server-tests/project-save-*.test.ts`, `project-kept-random`, `put-back*`, `project-news-random*` with `news-runs.ts`, `project-changes-client`; `tests/intake`, `tests/kept-edits`, `tests/unsaved-text`. Browser: `project-news-changes`, `save-settles`, `unsaved-list`, `put-back`. Nothing in `shared/` or `server/` changes, so no route sweep.
- Closes in `deferred-work.md`: the four places; settings added by two people; a reading that lists what the store has; the full floor (both entries, but for the case in `accepted-limits.md`, story 2.5, row 2); the page that fails; reasons compared by their sentences; a changed item that keeps no present value. Rows 5 and 7 of story 2.4 in `accepted-limits.md` go.

**Where it is today** (`site-studio/src/sync/saveQueue.js`, read on 2026-12-31). Pointers, not a design.

- `held` is what an edit was made on, but in `decide`, at `if (!isOwn)`, it becomes someone else's version and `madeOn` takes the first. `theirs` is set in `takeOne` alone. So after a reading or a refusal there is no `theirs`, and `known`, `described`, `keptOf`, `notStored` and `mayHold` each ask in their own way.
- Wanted: `held` always the version the page's value was made on; `theirs`, `{ version, values, by, at }`, always the newest saved one where it is another, and otherwise not there; `madeOn` gone. One function writes `theirs`: older is ignored, the same version adds only `by` and `at` where they were missing. `decide` gives it what the reading found also where it says `changedFirst`, `changedSince` or `deletedSince`; a reading knows no version of an item that is gone, and names nobody.
- `newsKept` stays as it is: a box of news not yet judged.
- `known` answers `theirs` before `held` already. `keptValues` (`stored`) means what the store holds, and is to do the same. The check in `news-runs.ts` that `theirs` always says who has to allow a reading's.
- In `decide`, `isAnothers` lets a later version pass as one's own if an addition had the same values. At a later version than 1 nothing tells them apart, so it is someone else's; where the page has just those values, E05-REQ-03 settles it.
- `latestOf` gives a deletion of an unknown item no floor, and `judge` ignores it. `roomMade` with no floor known is to free that kind on every floor: one that is still full is refused again and nothing is lost.
- `tell` empties `takenIn` before `onTakeIn` returns. After a throw the page still has the old object, which the next `take` reads as the person's edit back to the old value, or as a deletion, on the new version. That is why the queue has to stop for good: `goOn` must not clear it, and `takeNews` answers false from then on, which brings the "cannot be loaded" line of `newsChecks.js` by itself. The same holds for `onPutBack` and `onNumbered`.
- `entry.kept` holds a sentence, and `whyKept` and `takeBackDeletions` compare it with `REASONS`. It becomes a code, with the line only where the server's refusal gave one.
- The comment at the head of the file and at `entries` describes the records: rewrite it with them.
- Documents: none. The manual gets the line of E05-REQ-06 in story 4.
