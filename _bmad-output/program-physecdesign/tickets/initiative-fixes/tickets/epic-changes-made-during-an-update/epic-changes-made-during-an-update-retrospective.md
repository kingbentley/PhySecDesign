---
epic: epic-changes-made-during-an-update
date: 2026-12-24
verdict: accepted-with-open-items
criteria: declared
headless: true
---

# Retrospective: Changes made during an update are kept once, and one failing job does not stop the others

## Epic summary

| Ticket | Status | Requirements | Commits |
| --- | --- | --- | --- |
| 1.1 An interrupted change is made once and answered truthfully (SCRUM-418) | done | E01-REQ-01 to 07 | `cb698d1`, `a70bc9a` |
| 1.2 A person who is not signed in is told what may have happened (SCRUM-419) | done | E01-REQ-10 to 12, 21 to 23 | `87b7af9` |
| 1.3 A signed-in person sees what may have been saved (SCRUM-420) | done | E01-REQ-08, 09, 13 | `d8fb9a4`, `78d6ca8` |
| 1.4 A failed background job stops no other and is tried again (SCRUM-421) | done | E01-REQ-14 to 20 | `7295e97`, `6837224` |

No pending tickets. Sources checked: the epic, its four stories and result files with their reviews and verdicts, `deferred-work.md`, `accepted-limits.md`, the commits `develop..story/12.1`, `REVIEW.md`, `TESTING.md`, `AGENTS.md`, and the orchestrating session.

What went well: deliberate faults showed that the new tests can fail, and separate reviews by fresh agents found points the builders' own reviews had missed: six in story 1 (tests and records), four in story 3 (all in the pages) and four in story 4 (tests, comments and a record). In story 3 a further fresh review of the fixes found a serious fault that the fixes had made: a blank page that lost new recovery codes.

What did not: story 2 had no separate review. The orchestrator had said that there would be one and left it out without saying so; the product owner then accepted that for the signed-out pages only, and asked that it never be left out again.

The orchestrator walked through the running app after story 4, in Chromium: 17 states of a signed-out person, a standard person, a person who must set up two-step verification and an administrator, at 1280 and 375 pixels. Every line was as written and true, no page scrolled sideways, and no page error was raised.

## Environment improvements

1. **The separate review as a rule in `AGENTS.md`** (add). It was known only to the orchestrating session, and was missed once (story 2). Every built part gets one by a fresh agent, and a fix that changes how the page or the server keeps state is reviewed again (story 3, the fault made by its fixes).
2. **`REVIEW.md`: does something late reach the wrong person, or stay after it stopped being true?** (add) Story 3, F1, F3 and F4.
3. **`REVIEW.md`: does a test depend on the speed of the machine?** (add) Story 4, separate review, finding 2; and probably the one failure of `email-smtp-send.test.ts` (`deferred-work.md`).
4. **`AGENTS.md`, open items** (tighten). They name story 12.1 first, and say that Sofia must still refine it.

## Optional code follow-ups

- None beyond `deferred-work.md`.

## Verdict

**Accepted with open items.** Every requirement and every line of "Done when" has evidence in a result file, on local servers. Open until the pull request: the whole browser suite in both browsers and the self-hosted smoke run in Docker, which run in CI. Not verified anywhere: a deployed Cloudflare installation, including whether a stop's reason reaches the caller there and what `getAlarm` answers in a store started by its own alarm; a real update stopping a request while a page waits; a real phone and a screen reader.

## Assumptions

- The verdict rests on the result files' evidence, the orchestrator's reading of every source change, and the walkthrough. No other test was run again for this retrospective.
- The open items are accepted on the product owner's instruction to proceed with recommendations; the product owner can overrule.
- The effort level of the review agents is not known. Each was asked for at medium.
