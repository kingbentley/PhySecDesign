---
epic: epic-see-other-people-s-changes
date: 2026-12-31
verdict: accepted-with-open-items
criteria: declared
headless: true
---

# Retrospective: see other people's changes (version 6 story 2.4, SCRUM-63)

## Epic summary

| Ticket | Status | Requirements | Commits |
| --- | --- | --- | --- |
| 1 The page hears of a changed access or session (SCRUM-441) | done | E04-REQ-01 to 14 | `c85ce22` to `ba3a1d3`, `8bd4b04` |
| 2 A colleague's changes appear and never replace an edit (SCRUM-442) | done | E04-REQ-15 to 28 | `3ad1389` to `ca957f1` |
| 3 What I am working on stays, and I am told who changed it (SCRUM-443) | done | E04-REQ-29 to 37 | `9421432` to `7dcecd3` |
| 4 Kept edits and the change log agree with the page (SCRUM-444) | done | E04-REQ-38 to 43 | `b869585` to `5fb5283` |
| The whole story: its review, CI's failures, older tests, walkthrough | | | `cb01504` to `1d4a49d` |

No pending tickets. Sources: the epic, its four stories and result files with the records of their reviews, the git log 2897320..1d4a49d, the CI runs of pull request 61 with the logs of the three jobs that did not pass on `5fb5283`, `deferred-work.md`, `accepted-limits.md`, `REVIEW.md`, `TESTING.md` and both `AGENTS.md`. No test was run for this file.

## Worth keeping

- **Taking a mechanism out.** Ticket 1's G1 ("deactivated" went to the dialog alone) and ticket 2's third round (`coming`, `over`, `passed` and two forms of saving gone, `saveQueue.js` 15 lines shorter). Ticket 2's next review, and the review of the whole story, found nothing high.
- **The table of states before the code, questioned in writing** (ticket 2, "The table, questioned before it was built"): it found cases that the ticket had wrong or left out.
- **Random runs with checked counts.** They found six faults in ticket 2 that no review had named, and the result file names what they do not catch.
- **Putting a wait in to find tests that rest on speed.** One temporary change found 21 tests that CI had not shown.

## What did not go well

- **Ticket 2 took three reviews and four rounds, the first two on one mechanism.** F3, F4, F5 and B6 of the first review were all the time between taking news in and drawing it. The fixes covered that time with four more states. The second review found C1, an edit written over a colleague's, in the same place, and M1 beside it. The rule on patching waited for a second review; the first had shown the common cause already.
- **Older tests rested on the page not hearing of a change.** They were found in four rounds: tickets 1 and 2 at their builds, ticket 2 again in its third round, and 21 more after CI's one full run. `TESTING.md` had a line on it since ticket 1, but it spoke of refusals and saves, not of a test that changes a session or a role itself. In CI only one failed for this reason (`project-data`, `webkit-iphone`); the other two failures of that run had causes of their own.
- **A shard was cancelled at 45 minutes** (`webkit-iphone`, 2 of 7, on `5fb5283`). "Install the browser" took 18 minutes, in the shards beside it half a minute. 210 of its 217 tests were behind it and none had failed.
- **Reviewers and builders that could start no agent.** Ticket 1's reviews were each made by one agent; the fixes of tickets 3 and 4 were read by their author alone. The review of the whole story covers all but its own fixes.

## Environment improvements

Applied, as the orchestrator asked for what will change a later agent's work. In order of worth:

1. **`AGENTS.md`, "Reviews and tests"** (tighten): the rule on patching also holds when one review finds several faults with one cause. Source: ticket 2, "F3 to F5, the cause" and "Third round".
2. **`TESTING.md`, the checks for changes** (replace the line): when to hold them off, and how to find a test that needs it. Source: ticket 4, "The full browser run on 5fb5283".
3. **`REVIEW.md`, the table of states** (tighten): "taken in" and "drawn" as two events. Source: as 1.
4. **`TESTING.md`: a stand-in goes on the class, and the test sees that it was called** (add). Source: ticket 4, the `put-back` failure. The cause is by reading, not proven.
5. **`TESTING.md`, the shards** (one sentence): what a cancelled shard is. The workflow stays: one slow install is no reason for a longer limit.

Not applied:

- **For the orchestrator:** an agent that was itself started may be unable to start others, so the orchestrator starts the reviewers of each part and of its fixes. It belongs in the brief of the next story.
- **No automatic check for improvement 2.** Whether a test means the page to hear of a change cannot be read from its text.
- **The commits `f470d4c` to `e5e1f02`, both included, carry a wrong model name** in the attribution line, by the orchestrating session. They are pushed and stay; nothing to learn beyond the brief's fixed text.

## Optional code follow-ups

- One record for each item of what the queue knows of the store (`deferred-work.md`, story 2.5's refinement).
- What starts the reading 1.1 s after the cookies are cleared, under the set-up dialog (`deferred-work.md`, story 2.5).

## Closure check (Sofia)

Made against the result files, with the names of some of their tests looked up in the code; not by a separate agent, as none could be started.

| Requirement | Evidence | Proven |
| --- | --- | --- |
| E04-REQ-01 to 14 | Ticket 1's table: `news-checks.test.mjs`, `project-news.test.ts`, `project-news.spec.mjs`, `connection.spec.mjs`. Walkthrough rows 7, 8 and 10 | Yes. REQ-11: a page on which nothing was done goes to the sign-in page, not the dialog (ticket 1, ruling 2) |
| E04-REQ-15 to 28 | Ticket 2's table and rounds: `project-save-news.test.ts`, the random runs, `project-news-changes.spec.mjs`. Rows 1, 9 and 11 | Yes. REQ-23 narrowed (ticket 2, ruling 1); limits in `accepted-limits.md`, story 2.4 |
| E04-REQ-29 to 37 | Ticket 3's table and second round: `others-while-editing.spec.mjs`, `colleague-lines.test.mjs`, `typed-values.test.mjs`; the held slider in ticket 4. Rows 2 to 6 and 12 | Yes, but REQ-35 not with a screen reader |
| E04-REQ-38 to 43 | Ticket 4's table and measurements: 20 of 20 under 5 seconds, the slowest 2,986 ms from the save's answer | Yes, on one computer with no network between |
| INV-1 to INV-3 | Checked at each step of the random runs, and by the browser tests of tickets 2 and 3 | Yes, with the accepted limits |
| INV-4, INV-5 | `project-news.test.ts` (the account named, `last_used_at` unchanged); `colleague-lines.test.mjs`, the lines in `project-news.spec.mjs` | Yes |

| Done when | Verdict |
| --- | --- |
| New, changed and deleted items of every kind on the other page within 5 seconds, 1280 and 375 wide | Met: `project-news-changes`, "of every kind" (an Editor at 1280, a Viewer at 375); times measured at 1280, and one at 375 (2.6 s) |
| What is typed, dragged, drawn or aligned stays, the page says who, neither value is lost | Met: tickets 2 and 3. Not tried: points put down by finger |
| A hidden or covered page sends no check; signed out at the same time as before | Met: ticket 1, E04-REQ-05 and 07 |
| A changed role, a removal or a sign-out seen within 5 seconds without a press | Met: walkthrough, 0.8 to 2.6 s |
| Every entry of `deferred-work.md` that story 2.4 owned is closed or has another owner | Met: the twelve entries, and the three added while it was built, are done |
| Every source criterion | Met, through the requirements. The restore of a revision is story 4.2's |
| The program's definition of done (C18) | Holds only with all checks passed on the pull request's last commit, which its merge requires. This file does not say that they have |

**Made after this check found no record of it:** ticket 2's ten minutes with two people, on 2026-12-31, no fault found (ticket 2's result file).

**Left open, each with an owner in `deferred-work.md`:** for story 2.5, five entries of ticket 2 and the refinement and the `connection` test that would fail on a slow machine; for stories 2.10 and 2.16, that a deletion leaves the values in the change log. What the refinement left to 2.5, 2.6, 2.10, 2.18, 4.2 and 8.5 is there too.

## Verdict

**Accepted with open items, as of the merge of pull request 61.** Every requirement has evidence. Until the merge the definition of done is open.

Not verified anywhere: a real phone, a screen reader, Google's map, self-hosted and Cloudflare runs, and so the real cost of the checks.

## Assumptions

- The epic and tickets 3 and 4 are set to done before the merge, as in stories 12.1 and 12.2, so that the records are true at the merge. If it is not merged, they go back.
- The skill has a headless retrospective only propose. The five changes were made because the orchestrator asked for them; the product owner can overrule each.
- The two new entries go to story 2.5 as the next story, and the one that works on two people's conflicts.
