---
tracker_id: "SCRUM-455"
id: 1
type: story
title: "Every floor is read by itself"
parent: "epic-buildings-and-floors"
covers: ["E06-REQ-01", "E06-REQ-02", "E06-REQ-03", "E06-REQ-04", "E06-REQ-05", "E06-REQ-06", "E06-REQ-07", "E06-REQ-08", "E06-REQ-09"]
invariants: ["INV-1", "INV-2", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/cloudflare-limits.md"]
after: []
refined: true
hitl: false
risk: high
---

# Every floor is read by itself

## Description

The reading of a project now answers the lists of buildings and floors and the content of one floor. Nothing else of the page changes: it reads each floor in turn before it opens the workspace, and the workspace has the whole project, as today. So the new reading is used and reviewed before anything rests on a floor that is not there.

**Large projects open.** Today one answer holds every item. From now on the largest answer is one floor, and a floor holds at most 10 MB.

**A save without an answer** is looked for on its own floor, and an item of a floor that was not read is never taken for missing.

## Requirements

- **E06-REQ-01 — One floor in a reading (parent R1):** WHEN a member or a member's access token reads a project, the server shall answer its buildings, its floors with the number of devices on each, its items that stand on no floor, and the content of one floor: the one asked for, or the first.
- **E06-REQ-02 — Which floor, and as of when (parent R1):** The server shall name the floor whose content it answers, and read all of an answer and the change log's number in one step of the project's store.
- **E06-REQ-03 — A floor that is not there (parent R1):** IF the floor asked for is not in the project, THEN the server shall answer the project without the content of any floor.
- **E06-REQ-04 — As every reading (parent R1):** The server shall answer a reading of a floor by the rules for access, for who is told who entered a text, and for the use of a session that hold for a reading of the project.
- **E06-REQ-05 — The most that a floor holds (parent R1):** IF a change would leave a floor's items taking more than 10 MB of the store and more than before the change, THEN the server shall refuse it.
- **E06-REQ-06 — One after another (parent R1):** WHEN the app needs the content of several floors, the app shall read one floor at a time and say how many it has read.
- **E06-REQ-07 — Whole, or not at all (parent R1):** The app shall use the content of a floor only from an answer that came whole, names the floor asked for and the page's account, and holds no item of another floor.
- **E06-REQ-08 — Looking for a lost save (parent R1):** WHEN the app looks in the project for what became of a save without an answer, the app shall read the floor of that item, and shall take no item for missing on a floor that it did not read.
- **E06-REQ-09 — Measured (parent R1):** WHEN a floor that holds 10 MB is read on the locally run server, the reading shall succeed, with its size, its time and the rows read recorded.

The epic says what "loaded", "reading", "check", "news", "in use" and "begun" mean, and has the tables, the rulings and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (not loaded is not empty), INV-2 (each on its own floor), INV-5 (no more told than before). The invariants of version 6 stories 2.3, 2.4, 2.5 and 2.27 stay in force.
- Must not change: what a reading answers of an item; who is told who entered a text; what a check answers; what the save queue decides once it has a reading.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E06-REQ-01, 02 | Three floors with items on each and capacity settings; no floor named, each named, by an Editor, a Viewer, a token | The lists with the number of devices, the capacity settings, and the items of that floor alone, with its identifier and the number of the change log | Server test |
| E06-REQ-02 | A change between two readings; one reading | Lists, floor and number are of one moment: the number is that of the last change that the floor shows | Server test: the store is changed between two calls, never within one |
| E06-REQ-03 | A floor of another project; an identifier of nothing; one that is no identifier | No floor in the answer, and the other project's is not said to exist; the last is refused as wrong input | Server test |
| E06-REQ-04, INV-5 | No member, a Viewer, a deactivated account, a token for another project; a text another person entered | As for the reading before this story; the reference null but for a signed-in Editor; the session's last use unchanged | Server tests, and those that go over every route |
| E06-REQ-05 | A floor at 10 MB: a device added, a route made longer, one made shorter, a name changed to one as long; a floor above it from before | Refused, refused, saved, saved; on the last, only what makes it larger is refused. The page lists the edit as Unsaved with the line | Server test for each; unit test for the line |
| E06-REQ-06, 07 | Three floors; the second gets no answer, is cut off in its body, names another floor, holds an item of another floor, is for another account | Read again after "Try again", or the session read; the workspace opens only with all three; never with two | Unit test for each; browser test for the first |
| E06-REQ-07 | A colleague changes, adds and deletes items on the first and the third floor while the second is read | Once open, the page has the store's state after its first check | Server test with the real store; browser test |
| E06-REQ-08, INV-1 | A wall without an answer on floor 2, the reading answers floor 2; two open requests on two floors; the second reading fails; the floor is not in the project | Judged as today; both floors read; nothing decided and looked for again later; the item is taken as not there | Unit test for each; the present random runs, with readings by floor |
| E06-REQ-09 | A floor filled to 10 MB with devices, routes and walls, on the locally run server, by an Editor and by a Viewer, whose answer is made over for them; the save of one wall on that floor | Each succeeds; bytes, time and rows read are in the result file; the reading begins within 10 seconds. If the 128 MB of an object or a Worker are not enough by what is measured, the limit goes down, and the epic, the wording and `accepted-limits.md` with it | A script kept beside the server tests, run once |
| E06-REQ-07, INV-1 | An update while pages are open: a page of the build before reads from this server; a page of this build reads from the server before | The earlier page cannot use the answer: it takes no item for missing or deleted, shows no empty project, sends nothing twice under a new identifier, and its unsaved edits stay listed. This page likewise. Each says what the page says today when it cannot use an answer | Server or unit test with the earlier build's own reading code, kept as a copy in the test |
|  | Put in once: the floor's items asked for without the floor; the number read in a second step; an item of an unread floor taken for missing; the size counted without the change | A test fails for each | Faults put in, named in the result file |

Verify: Open a project of three floors: "Opening the project… 2 of 3 floors" is shown while it opens, and all three floors have what they had. In the browser's network panel there is one reading for each floor, and each answer holds the items of one floor. Fill two floors with about 10 MB each: the project opens.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-buildings-and-floors/epic-buildings-and-floors.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-1, FR-42, FR-60, FR-68
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 7.1 Plan workspace (S-03), 8.5 Connection loss and conflicts
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, row "Plan workspace with device inspector" (S-03)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-2, AD-5, AD-6, AD-7, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. Every page opens by this reading, and the save queue judges lost saves by it.
- Separate review: yes, a `bmad-code-review` by a fresh agent. Its first question: is there any way in which the app takes an item that it was not told of for one that is not there?
- One check beyond the criteria: a project with 250 floors opens, with the time recorded.
- Words: "Opening the project… 2 of 3 floors", in place of the line that is there; the line and the server's message for a floor that holds too much, from the epic's Notes.
- Tests touched: `server-tests/project-routes`, `project-store`, `project-room`, `project-change-helpers.ts`, `project-changes-client`, `project-save-settles`, `project-news-present`, `project-news-told`, `news-runs.ts`, `call-retry`; `tests/projects-client`, `project-page-client`, `shared-project`, `connection`, `refusal-reasons`. After it the tests that go over every route (`TESTING.md`). New: `server-tests/project-floor-reading.test.ts`.
- Older browser tests that it could break: those that make up or hold a project's reading: `project-page`, `project-data`, `project-changes`, `shared-project`, `put-back`, `save-settles`, `view-only`, through `wall-helpers.mjs`, `news-helpers.mjs` and `project-test-helpers.mjs`.
- Closes nothing in `deferred-work.md` alone; with story 2 the project that may be too large.

**How it can be done with what is there** (read on 2027-01-01, `site-studio/`). Pointers, not a design.

- `GET /api/v1/project` (`shared/routes.ts`, `projectReadInput`) takes a second, optional identifier. `projectReply` loses `items`; the floor's items and those on no floor each get a name of their own. No route is new; the declaration, its summary and its strict input are what the route tests read.
- `readProject` of `server/project-room/ProjectRoom.ts` is one synchronous step already. `SavedItems.read` gets the floor; the index `items_place` begins with it. `asTold` covers the reply as it is.
- The size: `checkLimits` of `savedItems.ts` is the place, after all changes are made. It sums the bytes of `content` on the floors that the operation made larger. A code of its own, beginning with `item_`, so that the page reads it as settled (`changeOutcome`).
- The page's reading has 10 seconds in all (`LIST_TIMEOUT_MS`). A floor gets what a check has: 10 seconds to begin and 60 for its body.
- `ProjectPage.jsx` reads the floors one after another and joins them before it sets the record; the number to ask from is that of the first reading. What a later floor holds of after that number is told again by the checks and ignored by its version.
- The queue's `look` is told the floors of the items in its list, and answers which floors it read. `decide` and `meet` go by item, so readings of two moments do no harm.
- The reading for the person's role (`keepFound`) needs no floor but takes the first: no more than today.
