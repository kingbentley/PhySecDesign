---
epic: epic-save-edits-to-the-shared-project
date: 2026-12-26
verdict: accepted
criteria: declared
headless: true
---

# Retrospective: Save edits to the shared project and show the save state

## Epic summary

| Ticket | Status | Requirements | Built in, with its result file |
| --- | --- | --- | --- |
| 2.1 A finished wall is saved for everyone (SCRUM-422) | done | E01-REQ-01, 03 to 11, 13 to 18, 57 | `56336a9`, `211a96f` |
| 2.2 The page says whether an edit is saved (SCRUM-423) | done | E01-REQ-02, 19, 20, 47, 62 to 64 | `00a90a2`, `b192ad9` |
| 2.3 Every unsaved edit is listed with its reason (SCRUM-424) | done | E01-REQ-21, 22, 25 to 27, 31, 54, 58 | `001c29a`, `515c564` |
| 2.4 A save without an answer settles by itself (SCRUM-425) | done | E01-REQ-23, 24, 29, 30, 52, 53, 55, 61, 65 | `de95625`, `eb9a114` |
| 2.5 A device's label is no longer its identity (SCRUM-426) | done | E01-REQ-34, 50 | `a46d03b` |
| 2.6 Devices are saved, and the server numbers them (SCRUM-427) | done | E01-REQ-32, 33, 35, 36, 41, 59, 60 | `56297f4`, `59ff4a3` |
| 2.7 Routes, zones, notes and analysis settings are saved (SCRUM-428) | done | E01-REQ-12, 28, 45 | `d748043`, `a14b064` |
| 2.8 A drawing's placement is saved, and the page says that the drawing is not (SCRUM-429) | done | E01-REQ-37 to 40, 56 | `2daac23`, `1ee8b7e` |
| 2.9 Nothing is left in the browser alone (SCRUM-430) | done | E01-REQ-42 to 44, 46, 48, 49, 51 | `944465b`, `6da6586` |

No pending tickets. Sources checked: the epic, its nine stories and result files with their reviews, `deferred-work.md`, the commits `origin/develop..1eee0f3`, pull request 53 with its CI run at `4bc7ec6`, `REVIEW.md`, `TESTING.md`, both `AGENTS.md` files, and what the orchestrating session reported.

What went well:

- Every part had a separate review by a fresh agent, and each found real faults that the builder's own review had missed. Reviews of the fixes found more (ticket 4 had three rounds, ticket 9 three).
- Random runs of the page's queue found faults that no directed test had: two in ticket 4's new code, and later those at the seeds kept in ticket 6's tests. The whole-story review ran the real queue against the real store, 115 runs of 70 edits, with no disagreement.
- `every-control.spec.mjs` uses every control an Editor is shown and reads the change log after each one, so a control added later cannot stay unsaved without a test failing.

What did not:

- Two tests of `route-classes.test.ts` failed from ticket 7's build on (`d748043`) and were found only when `develop` was merged, as only the `project*` server files had been run (ticket 7, "Found at the merge").
- Three browser tests failed in CI at `4bc7ec6`. Two (`project-data`, one in each browser) signed out in a second tab while an edit was still to be sent; the third (`user-detail`) read a reason once, while the page was still checking (ticket 9, "Whole-story review").
- Leftovers with an owner stayed in the result files, and reached `deferred-work.md` only after the whole-story review (F4).
- An edit made only by a finger's drag was lost when the session had ended. No review of a single part could easily see it: the queue was right, and `main.jsx` was right for what it knew (F1).
- Typed numbers took a round of fixes in ticket 8 (M1) and two in ticket 9 (L1, second review), each with a review of its own.
- A run in the background hung for about an hour before anyone saw it, and long local browser runs on a busy computer failed for reasons outside the code (orchestrating session; ticket 9, "database is locked").

## Environment improvements (applied on 2026-12-26, as the orchestrator asked)

1. **`TESTING.md`: the server tests that look at every route** (add). Named, about a minute, after a change to `shared/` or to what a route takes or answers. Source: ticket 7.
2. **`TESTING.md`: a page that begins to do something by itself** (add). Look through the older tests that reach that moment; wait for the save or hold the timer; read a changing text with an assertion that waits. Source: the CI run at `4bc7ec6`.
3. **`TESTING.md`: long runs and faults of the computer** (add). A few files at a time with a time limit; which messages are the computer's, and what to do then. Source: the orchestrating session; ticket 9.
4. **`REVIEW.md`: does a rule about what a person did know every way of doing it?** (add) Source: whole-story review, F1.
5. **`REVIEW.md`: does a number field know its own value when it comes back changed?** (add) The five cases to try at once. Source: tickets 8 and 9.
6. **`AGENTS.md`: one review of the whole story before its pull request** (add), as it found what no review of a part did. Source: F1 to F10.
7. **`AGENTS.md`: a leftover goes into `deferred-work.md` in the same commit as its result file** (add). Source: F4.

No automated check was added. CI already runs every server test; what was missing was running the right five sooner.

## Optional code follow-ups

- The random test of the real queue against the real store was made by a reviewer and is not in the repository: the committed random runs use a store written for the test. Worth keeping as a server test before story 2.4 changes the queue.

## Closure check (2026-12-26, as Sofia)

Made against the result files, the tests they name and the code, not by a separate agent. No test was run for it but the files of improvement 1 with `hidden-names`: 154 pass, 6 skipped. "T1" is ticket 1; the tests are named in that ticket's "Verification & AC Proof".

| Requirement | Met in |
| --- | --- |
| E01-REQ-01, 04, 05, 06, 07, 14 to 18: saved by itself, as an item, for others, for good, with its source, rights and log | T1 for walls, T6 devices, T7 routes, zones, notes and analysis settings, T8 placements, T9 capacity settings and every kind after a restart |
| E01-REQ-02, 03, 62, 63, 64: when an edit is committed; typed values | T2; again for each kind's fields in T6 to T9 |
| E01-REQ-08, 57: edited again while saving; changed by someone else | T1; T3 on the page; T4 after a reading |
| E01-REQ-09, 10: deletion, and used identifiers | T1; T7 for routes and zones |
| E01-REQ-11, 13: wrong values; how many | T1, T6, T7; T8 and T9 for values |
| E01-REQ-12, 28: references, and waiting for another item | T7 |
| E01-REQ-19, 20: the state on the item and in the header | T2 |
| E01-REQ-21, 22: the list, and going to an item | T3; the way to each kind in T4 (buildings, floors), T6, T7, T8, T9 |
| E01-REQ-25, 26, 27, 31, 54, 58: updating, refusals and deletions | T3; T6 for a refused device |
| E01-REQ-23, 24, 53, 61, 65: a save without an answer | T4 |
| E01-REQ-29, 55: buildings and floors | T4 |
| E01-REQ-30, 52: session, set-up and role | T4; completed by the pull request's first fix round (T9, F1 and F2); T6 (F6) for the line while the person is barred |
| E01-REQ-32, 33, 35, 36, 59, 60: devices and their numbers | T6; T7 for a note's line breaks and removal |
| E01-REQ-34, 50: the label, and the exported file | T5 |
| E01-REQ-37 to 40, 56: drawings | T8 |
| E01-REQ-41: where the map opens | T6 for devices, T7 for the other items, T8 for a placement |
| E01-REQ-42, 43, 44, 46, 48, 49, 51: windows, notices, every control, time to save | T9 (20 of 20 saves within 2 seconds, the slowest 66 ms) |
| E01-REQ-45: photos | T7 |
| E01-REQ-47: undo and redo | T2 |
| INV-1, INV-3, INV-5 | T1, and again with each kind |
| INV-4 | T2 to T4, and again with each kind |
| INV-2 | T2 to T4, but for the exception below |

| Done when | Met in |
| --- | --- |
| One item of every kind, the browser closed, the service restarted, a second member sees every value, no drawing claimed as saved | T9, in parts and not as one walk: `project-capacity.test.ts` (every kind, the store restarted, read by a Viewer), a server stopped and started again under `wrangler dev`, and `project-capacity.spec.mjs` (the first browser closed). The drawing: T8 and the notices in T9 |
| Every control, saved after a reload or with its reason | T9, `every-control.spec.mjs`; the reload is after each group of controls |
| A lost reply: Unsaved, sent again, Saved, one entry in the log | T4, `save-settles.spec.mjs` "The reply to a save is lost" (one change in the store); the one log entry in `project-changes.test.ts` |
| A refused edit keeps its value and reason, and the header does not say Saved | T3, `unsaved-list.spec.mjs` "Refused" |
| Every source criterion | Through the requirements, by the epic's table "Where each criterion is met" |
| The program's definition of done (C18) | Met on 2026-12-26: CI passed whole at `1741de6`, the commit that was merged. See below for the run before |

**Not met, or not wholly:**

1. **C18, the browser tests.** Met since this check was written. The run at `4bc7ec6` failed in three of the ten browser jobs; the causes are fixed in `1eee0f3`. CI then passed whole at `1741de6`, the commit that was merged (pull request 53, 2026-12-26). The server suite and the self-hosted checks passed in both runs.
2. **The walkthrough.** Ticket 9's story file asks for one, of each kind as an Editor and a Viewer at 1280 and 375 pixels, before the pull request. It was done on 2026-12-26 and is recorded in ticket 9's result file, "Walkthrough"; no capacity value was changed in it.
3. **INV-2, one accepted exception.** An addition without an answer, or refused for a full floor or project, and then deleted on the page, may still arrive: the page says Saved while the store holds the item. Accepted until story 2.4 (epic, Notes, 2026-12-25; `deferred-work.md`).
4. **Standing rule 17 (C17), put off.** The workspace's new fields and notices do not use the shared classes, so that one screen keeps one look. Owner: the Epic 3 stories (`deferred-work.md`).

**Leftovers.** Every note in the nine result files was read again. Each is done in a later ticket, ruled on in its file, or in `deferred-work.md` with an owner: stories 2.3, 2.4, 2.6, 2.11, 3.1 and 4.15, and Epic 3. Three had neither and are added there now: two browser tests that failed once each on this computer; real devices, a screen reader and real Google Maps (story 10.6); and the manual's pictures with their scripts (the next edition). Kept in the plan and not repeated there: the drawing's image (2.9), numbers not used again (2.10), notes as entries (2.16), photos (2.17), undo (2.18), costs (4.5).

`tickets.py status` on the initiative reports no problems, and all nine tickets are done. `tickets.py trace` finds every requirement covered and nothing dangling. It says `clean: false` only because four result files write identifiers in short ("E01-REQ-01, 04, 05, 09", "INV-2 to INV-4"); each was found by reading.

## Verdict

**Accepted.** Every requirement has evidence in a result file, on local servers. The open item, a CI run of the last commit, was met before the merge. Not verified anywhere: a deployed Cloudflare installation, a restart of a self-hosted server, a real phone, a screen reader, Firefox and real Google Maps.

The epic's own status is not set to done here; that waits for the product owner's confirmation or the merge.

## Assumptions

- A headless retrospective only proposes. These changes to `REVIEW.md`, `TESTING.md`, `AGENTS.md` and `deferred-work.md` were made because the orchestrator asked for them; the product owner can overrule each.
- Improvement 6 adds a review and changes no rule that was there.
- The hour that a run hung, the network buffers and esbuild's temporary file are known from the orchestrating session alone.
- The effort level of the review agents is not known; reviewers could not confirm it.
