---
title: "What the page knows of the saved version has one place"
ticket: 1
status: done
interactive: false
review: "medium"
baseline_revision: "73bcdfb76c9bc4a23af3f15caf16257ba59f59f9"
---

# What the page knows of the saved version has one place: result

Paths are under `site-studio/`. Each item in the save queue now has two records of the store: `held`, the version that the page's value was made on and the only one ever sent, and `theirs`, the newest one heard of where that is another. `madeOn` is gone. Little is to be seen: five small faults go, and a page that fails as it is given what to show says so and sends nothing more.

## What is where

- `src/sync/saveQueue.js`: `heard` (the one writer of `theirs`), `holdAs` (of `held`, with `show`, `settleAs` and the new-entry literal), `decide`, `takeOne`, `takeFound` (a reading made for another item), `tell` with `hand` and `unshow` (the failed page). The comments at the head and at `entries` describe the records.
- `src/sync/unsavedReasons.js`: the one new line, `pageFailed`.
- `src/App.jsx`, `src/projects/sharedProject.js`, `src/projects/projectChanges.js`: the line under the header, "Put back" withheld after a failure, and a failure while a check's or a reading's values are worked out thrown from `onTakeIn`.

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E05-REQ-01 | met | `server-tests/project-save-saved.test.ts`: an edit that waits, was refused as changed, was made and changed since, may have been saved; then news, a reading and a reply. Copy and the kept edit hold the person's values alone |
| E05-REQ-02 | met | the same file: the three orders of the ticket, a reply that did not find the item, a reading made for another item, and what `stored` answers |
| E05-REQ-03 | met | the same file: an addition without an answer set since; the same with a deletion taken back |
| E05-REQ-04 | met | the same file, by a reading and by a check, edited since and not; the exemption in `server-tests/news-runs.ts` is gone and the runs pass |
| E05-REQ-05 | met | the same file; the case of `accepted-limits.md`, story 2.5, row 2, stays |
| E05-REQ-06, INV-3 | met | the same file for a colleague's change, a reply and a reading, and an edit, a check, "Save again", the network and the role back after each; `browser-tests/project-news-changes.spec.mjs` for a colleague's change in the built page. A component that fails while it draws is not covered (row 7 of story 2.5) |
| E05-REQ-07 | met, with the differences below | the trace |

## The trace (E05-REQ-07)

Kept outside the repository. A Vite plugin wraps `createSaveQueue` for the server test run and writes, for every queue of every test and seed, each request, reading asked for, list of states, item taken in, item put back, label, waiting news, refusal that stopped it and kept edit (when it changed), and apart from those what each question of the queue was answered. Identifiers come from the seed. The queue before the change was a copy of the old file, put in by the same plugin; the Vite and Vitest caches were removed before each run, as a cached module once stood in for the other queue without a sign. Files: `project-save-*`, `project-kept-random`, `put-back*`, `project-news-random*`, `project-changes-client`. The old queue against itself differed only in one test of a failing send, whose last line is sometimes written after the test ends.

A second variant of the new queue switched back, in the trace alone, each behaviour that a requirement changes. Against the old queue its requests, readings, items taken in and put back, and lists of states were the same over 9,894 queues (575,973 lines), but for:

| Difference | Where | Requirement |
| --- | --- | --- |
| The labels told again (`numbered`) are fewer: news of a version that is already known is ignored, where it was taken in again. No label differs at any other event of any queue | 38 queues | 02 |
| `saved`, the name that the store has of a building or a floor, in a row and in a kept edit's `place`: the newest heard of, where a check's conflict left the older one | rows and kept edits of names | 02 |
| `by` of a row: added where a check names what a reading had found; gone where a reading found a later version than the one a check had named | rows | 02 |
| A kept edit's `values`: those that differ from the version the edit was made on. A colleague's earlier values are gone from it, a value of the person's that equals the colleague's is now there, and a deletion that was taken back with nothing else is a deletion | kept edits | 01 |

No `version` and no `base` of a kept edit differs. Every difference between that variant and the queue as built is one of the switches: what a reading found counts when a check then tells of it (02), an item set to what a reading found is saved (02), a reading that finds an item as the page has it (03), settings at a later version than 1 (04), and a deletion of an item the page never had (05).

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-31)

- Ruling: a reading made for another item also gives its newer version to an item that is stopped, and counts it saved where it is as the page has it (`takeFound`) - E05-REQ-02 and 03 say "a reading", not only the one made for the item - cost if wrong: a few lines; the checks say the same seconds later.
- Ruling: an item set to what a reading found is saved, as it was for what a check said - `theirs` is the newest saved one, whoever told it - cost if wrong: an edit counts as saved on a version that the store has left since, which the next check shows.
- Ruling: a name that a check gave goes when a reading finds a later version; the row then says "someone else" - the page does not know who made that one (INV-5) - cost if wrong: a name is missing where it was the same person again.
- Ruling: `isToldOf` was added to an entry. The old `theirs` also said "a check has spoken of this, so a reading may be older"; with readings writing it too, that fact was lost and an older reading could judge the item again. The traces found it.
- Ruling: an addition found made and changed since counts as changed by the person each value that its sendings held differently, also where the last one sent has it - which sending made the version is not known - found by `project-kept-random`, where a typed height dropped out of the kept edit.
- Ruling: `stored` offers the newest heard of and then the version the page's value was made on - the newest may name a device that the page does not have, and a route or note would then be pointed at it - found by the drawn runs at ten times the seeds (seed 164), which the usual seeds do not reach.
- Difference from the ticket: it says that `takeNews` answering false brings the "cannot be loaded" line. `newsChecks.js` counts only a throw, so `takeNews` throws once the page has failed. The line under the header then says the epic's words, which go before "cannot be loaded".
- Ruling: after a failure, a row that only waited says the new line; one whose request had no answer says that it may have been saved; one that someone else changed or deleted keeps its line. "Save again" goes, and "Put back" is withheld, as it would take kept edits out of the browser onto a page that can send nothing.
- Ruling: what was not shown goes back to what the page had, with the store's newer one as `theirs`, and is taken as shown when the page is found with it after all. Cost: on a page that had applied it and failed afterwards, an edit of that very item before any other edit is listed against the older version. It is never sent.
- Ruling: `theirs` of an item found "used" (its identifier taken, nothing there) is a deletion too.

## Tests

- Type check clean. `npm test`: 2252 passed.
- Server: 436 passed in 21 files (`project-save-*`, `project-kept-random`, `put-back*`, `project-news*`, `project-changes-client`).
- Browser, Chromium, the built app: `project-news-changes` (33, one new), `save-settles`, `unsaved-list`, `put-back` (52 together).
- Ten times the seeds, once, before the last three small fixes (`names`, `kept`, `put-back`, `news`, `queue`, `devices`, `drawn`, `settles`): 161 passed and 6 failed. One was this change's (seed 164, above; the drawn runs at ten times the seeds pass since: 22 of 22). The other five fail in the same words with the old queue on the same seed, and are in `deferred-work.md`.
- Changed in the run harnesses: the three two-member runs count a version as seen when the page holds just its values (E05-REQ-03); `news-runs.ts` allows a `theirs` that says neither who nor when, and of a deletion no version, and lost its exemption.

## Faults put in

Each against `project-save-saved.test.ts`, taken out after: the older version kept in place of the newer (3 fail); the base moved with the saved version (3); the deletion's floor asked for (1); the queue going on after the failure, both guards (4); no settling for just the same (2); a later version of settings taken for one's own (2); what was not shown left as shown (1); no name kept for an addition sent with two values (1); `stored` offering the newest alone (1). In the built page, the queue going on after the failure fails the browser test.

## Review

By the builder, inline: no agent can be started from here. It added two guards (an entry listed twice in one failed batch; what was to be shown kept after the item was saved). The separate review by a fresh agent is still to come, with the ticket's question. By reading and by the runs: `held` can have values that are not the store's at its version in one place only, an addition found changed since whose several sendings differed; such an entry is stopped, and nothing of it is sent.

## For the next parts

`theirs` has no `by`, `at` after a reading, no `version` for a deletion that a reading or a reply found, and is absent after a refusal until the next check (`deferred-work.md`).

## Not verified

- WebKit and the phone project: CI runs them.
- A failure of a component while it draws (`accepted-limits.md`, story 2.5, row 7).
- A failure thrown by `onNumbered` alone has no test of its own; it goes through the same function as the two that have.
- The orchestrator's walk in two browsers (the ticket's "Verify"); `project-news-changes`, "Two browsers", passes and is that walk.
