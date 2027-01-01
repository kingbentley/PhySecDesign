---
epic: epic-resolve-a-conflict-without
date: 2027-01-01
verdict: accepted-with-open-items
criteria: declared
headless: true
---

# Retrospective: resolve a conflict without losing either edit (version 6 story 2.5, SCRUM-75)

The verdict is `accepted-with-open-items`. It was `rejected` in the first draft, as the fixes from the review of the whole story were still being made; they are in d398dd1 and a2adebd. It holds on the condition that CI passes whole, browser tests included, on the commit that is merged: the pull request is not merged otherwise.

## Epic summary

| Ticket | Status | Requirements | Commits |
| --- | --- | --- | --- |
| 1 What the page knows of the saved version has one place (SCRUM-447) | done | E05-REQ-01 to 07 | `b1a20e1` to `1c3db1b` |
| 2 A clash is shown side by side (SCRUM-448) | done | E05-REQ-08 to 20 | `41e1f96` |
| 3 I choose what to keep, and nothing is written over unseen (SCRUM-449) | done | E05-REQ-21 to 35 | `f54614e` to `e06b970`, `c3c8aee` |
| 4 Kept edits become conflicts, and the whole is described (SCRUM-450) | done | E05-REQ-36 to 44 | `a081a6b`, `951edd2` to `a2adebd` |

No pending tickets. Sources: the epic, its four result files, the git log up to `ab3b3ee`, pull request 64 with its review comments and CI runs, `deferred-work.md`, `accepted-limits.md`, `REVIEW.md`, `TESTING.md`, both `AGENTS.md` files, and what the orchestrating session reported. No test was run for this file.

## Worth keeping

- **Two records, each with one writer, before anything was built on them** (part 1). The trace of the old queue against the new, over 9,894 queues, showed that nothing else had changed, and found a fact that was being lost (`isToldOf`).
- **Taking a mechanism out after one review.** Part 4's `held` had two meanings, and three faults came of it. By the rule in `AGENTS.md` it was replaced by a field of its own (`putBack`) and not guarded in each reader.
- **Judging each accepted write value by value.** The reviewer's probe in part 3 looked at 5000 seeds and flagged 52 writes, none a real overwriting. It settled what reading had left open.
- **Reviewing a fix again, however small.** Four lines for an old, rare fault (d398dd1) stopped the queue in another case; the check of that commit alone found it. The lines were taken out (a2adebd), and the old fault is in `deferred-work.md`.
- **Looking at the page.** "Yours" looked chosen while no choice was made (part 3); no test had found it. The walk in two browsers found two lines that said different things of one edit (part 4).

## What did not go well

- **Random runs passed over faults that they were made for.** In part 1 they edited again any wall said to be refused. In part 4 they forgot a typed value that the person had never been offered (F1). In part 3 a press on old values hardly came up, and its least number was lowered from 5 to 1.
- **Written rules were not followed.** CodeRabbit found three in part 3: checks not held off as an account changed, saved replies not counted, a control without a mention in `every-control.spec.mjs`. All are in `TESTING.md`; no new text would help.
- **One test of a requirement could not fail** (E05-REQ-20, part 2), though the part's result file lists many faults put in. None of them was for that requirement.
- **Browser tests were written for Chromium alone,** the only browser installed there. The review of the whole story found places that would likely fail in WebKit.
- **Long browser runs were cut by their time limit** (parts 3 and 4), and their remainder was run again.

## Environment improvements (applied with this file)

In order of worth:

1. **`TESTING.md`, "Random runs"** (tighten): a least number is never lowered to make a run pass. Source: part 3, "Second look at e06b970"; `c3c8aee`.
2. **`TESTING.md`, "Random runs"** (add): what a run forgets or allows has its reason checked. Source: part 4, F1; part 1, second look, 1.
3. **`REVIEW.md`, the table of states** (tighten): one meaning for each field. Source: part 4, "The mixed `held`".
4. **`TESTING.md`, "When you add something"** (tighten): measure again until it is right; Tab passes buttons over in WebKit. Source: the review of the whole story; comments in `project-devices.spec.mjs`.
5. **`TESTING.md`, "Browser tests"** (tighten): how many tests fit in ten minutes. Source: part 3, "Tests after the review fixes"; part 4, "Tests".

Left out:

- **The test that could not fail:** `TESTING.md` already asks that each new test be seen to fail.
- **The colour of "Yours":** found once, by the looking at screenshots that is done already.
- **Keeping a reviewer's probe:** better done by putting its check into the random runs (below) than by a rule.
- **`AGENTS.md`:** nothing. Its rule on a mechanism with several faults worked as it stands.

## Optional code follow-ups

- Put the value-by-value judgement of accepted writes into `server-tests/news-runs.ts`, which checks whole versions. Settings equal to an addition that the person had sent were flagged there without cause.

## Verdict

**Accepted with open items.** Every requirement is marked met in a result file, no entry of `deferred-work.md` that story 2.5 owned is open, and the findings of the review of the whole story are closed. What is left of the program's definition of done (C18), the whole of CI on the last commit, is the condition of the merge.

Open items that do not stand against it:

- "Done when" names seven kinds to be tried by two people at two widths. All were, the analysis settings by hand on d398dd1 (part 4's result file); no browser test ends a conflict of those, the queue's own tests do it for every kind.
- Not verified anywhere: a real phone, a real screen reader, entries of kept edits that an earlier build really wrote.

## Assumptions

- Known from the orchestrating session alone: the review of the whole story and its findings (WebKit, the test of E05-REQ-20), that the least number was lowered to have the run pass (by a reviewer's count it was 4 in 500 seeds; the changed mix of steps gave 257), and how often runs were cut beyond the two in the result files. The result file of part 3 gives as the reason that the count moves with the queue.
- The faults in WebKit are by reading; no run has shown them.
- The improvements are text and were not tried. All five were applied.
