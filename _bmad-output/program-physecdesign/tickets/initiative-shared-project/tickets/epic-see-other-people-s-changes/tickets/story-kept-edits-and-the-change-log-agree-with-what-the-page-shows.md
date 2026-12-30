---
tracker_id: "SCRUM-444"
id: 4
type: story
title: "Kept edits and the change log agree with what the page shows"
parent: "epic-see-other-people-s-changes"
covers: ["E04-REQ-38", "E04-REQ-39", "E04-REQ-40", "E04-REQ-41", "E04-REQ-42", "E04-REQ-43"]
invariants: ["INV-2", "INV-3", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [3]
refined: true
hitl: false
risk: medium
---

# Kept edits and the change log agree with what the page shows

## Description

The last loose ends of living changes: what was kept, what is recorded, and what it costs.

**Kept edits.** Edits kept in the browser for an earlier account are judged by the project as the page now knows it, not by its opening. An open offer follows what comes in.

**The record.** A test holds that nothing in the product changes or removes an entry of the change log. A revision restore, when it exists, can then only add.

**Figures and manual.** The time from one page to the other is measured, and so are the requests and rows of the checks. The user manual says what people see.

## Requirements

- **E04-REQ-38 — Judged by the present (parent R27):** WHEN a person chooses "Put back", the app shall judge each kept edit by what the page last took in or keeps back, and take the time that check was sent as the time the page was read.
- **E04-REQ-39 — An open offer (parent R27):** WHILE the panel of kept edits is open after "Put back", the app shall work out its reasons again whenever news is taken in.
- **E04-REQ-40 — The record cannot be altered (parent R27):** The project's store shall have no statement that changes or removes a change-log entry, and the server no route that does.
- **E04-REQ-41 — One entry for each operation (parent R27):** WHEN an operation is applied, the project's store shall add one change-log entry with the actor's account and name at that time, the session, the time, and the values before and after.
- **E04-REQ-42 — Measured (parent R2):** WHEN one browser saves an item on the locally run server, the other shall show it within 5 seconds in 20 of 20 trials, with the times, and the requests and rows of a check, recorded.
- **E04-REQ-43 — Manual (parent R2):** The user manual shall say that others' changes appear by themselves, what happens to an item someone is working on, and when the page is not kept up to date.

The epic says what "check", "news" and "in use" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-2 (nothing overwritten), INV-3 (the same picture), INV-5 (true words). INV-1 to INV-5 of version 6 story 2.3 stay in force.
- Must not change: the outcomes of `putBack.js` for a page that has taken nothing in; the form of a kept entry; the change log's columns.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-38, INV-2 | A kept edit of an item that a colleague changed, deleted, or added its floor for, after the page was opened; news of the item still waiting as it is in use | Left as changed, as deleted; put back; judged by the waiting news. The store never refuses for a version the page could know | Unit test; random runs of put-back with news; browser test for the first |
| E04-REQ-38, INV-5 | An edit kept after the page was opened and before its last check; one kept after the last check was sent | Judged; left with "this page is older than this edit." and, a check later, judged | Unit test |
| E04-REQ-39 | After "Put back" has left one as "this page has another edit of it" and one as "changed since", that other edit is saved, and a colleague deletes the other item | Each row's line follows within 5 seconds, focus and a text shown for copying as they were | Browser test; unit test |
| E04-REQ-40 | The source of the server and the shared code; a copy in which an update or a deletion of the table, or a second writer, is put in | Only the one insertion and readings; the test fails for each | Unit test, as `activity-append-only-sweep.test.mjs` does for the activity log |
| E04-REQ-40 | Every declared route called by an administrator, an Editor, a Viewer and a token with the number of an entry | No entry changed or gone | Server test, or by the list of routes |
| E04-REQ-41 | An operation, its repeat, a refused one, one by a person who is then renamed and removed | One entry, none more, none, the entry as it was | The present tests, named in the result file |
| E04-REQ-42 | 20 changes of several kinds, two browsers, the local server | Each shown within 5 seconds of the save's answer; the time from typing or release recorded beside it (a typed change goes 2 seconds after the last key); the times recorded with the slowest | Browser run, recorded |
| E04-REQ-42 | A check with nothing new and one with one operation, counted by the store's own `rowsRead`, and the requests of a page in an hour by the clock | Written into the result file and into `cloudflare-limits.md` beside the limits | Server test; read |
| E04-REQ-43 | Chapters 7 and 9, the quick start and `README.md` | Each says what the build does; "reload the page to see the latest" stays only where it is still so; the PDF is rebuilt | Read |

Verify: Keep an edit of a wall for a person, have a colleague change that wall while the person's page with the offer is open, and choose Put back: the edit stays in the offer as changed since, without a reload.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-see-other-people-s-changes/epic-see-other-people-s-changes.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-6, AD-7; K8)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. "Put back" could leave an edit out, or say something untrue of it; the store's check of the version keeps it from writing over anything.
- Separate review: no. Nothing can be lost, overwritten or shown to the wrong person here. The review of the whole story covers it.
- Closes in `deferred-work.md` the entries of 2.4 on `openedAt` and on what "Put back" knows, and of "The check for other people's changes will learn first …" its last part, the open offer.
- `openedAt` in `App.jsx` is fixed at the opening. It becomes the time at which the last check that was answered was sent, one that brought nothing included. `known` of the queue answers what was last heard of since story 2.
- The panel gets `left` once, from the press (`KeptNotices.jsx`). Keep which rows were judged and work their outcomes out again with `decidePutBack` when something was taken in or an edit of the page was settled.
- The sweep: the table's name and its constant are in `changeLog.ts` alone, but for tests. State the only statements allowed: the creation, the index, the insertion and readings.
- Look up in the platform's documentation what rows read and the time that objects are kept awake cost on the paid plan, and enter both in `cloudflare-limits.md` with the date. Here the documentation could not be reached on 2026-12-29. No Cloudflare account is used. If the figure is not small against 5 US dollars a month for five people, tell the orchestrator before the pull request is ready.
- The epic's "Done when" is walked through by hand with two people at 1280 and 375 wide and written into the result file.
- Manual: `07-designing.md` ("What is saved", and a new short part on working at the same time), `09-troubleshooting.md` ("Someone else's change: reload the page to see the latest", and the rows of "A change stays Unsaved"), `01-quick-start.md` if it says that others' work needs a reload.
- Tests that matter: `tests/put-back.test.mjs`, `server-tests/put-back.test.ts`, `server-tests/put-back-random.test.ts`, a new `tests/change-log-append-only-sweep.test.mjs`, `server-tests/project-change-log.test.ts`; browser: `put-back`, `kept-offer`.
