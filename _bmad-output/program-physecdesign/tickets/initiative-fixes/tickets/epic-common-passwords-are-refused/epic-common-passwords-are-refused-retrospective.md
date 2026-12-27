---
epic: epic-common-passwords-are-refused
date: 2026-12-27
verdict: accepted-with-open-items
criteria: declared
headless: true
---

# Retrospective: Common passwords are refused

## Epic summary

This epic is version 6 story 12.2. The table's 2.1 and 2.2 are the ticket tree's numbers for its two parts, not the version 6 stories 2.1 and 2.2.

| Ticket | Status | Requirements | Commits, with its result file |
| --- | --- | --- | --- |
| 2.1 A common password is refused at set-up and when accepting an invitation (SCRUM-431) | done | E02-REQ-01 to 09, 13 to 17, 19 | `a72de18` to `777017d`; the list made again in `4475f6a` |
| 2.2 A common password is refused when it is changed, reset or recovered (SCRUM-432) | done | E02-REQ-01, 10 to 16, 18, 20 | `c901e98` to `bb3c2d7`; the later findings in `eaab88b` to `7ca7152` |

No pending tickets. Sources checked: the epic, its two stories and result files with their reviews, `deferred-work.md`, `accepted-limits.md`, the commits `develop..6c92bb5`, the tests they name, `REVIEW.md`, `TESTING.md`, both `AGENTS.md` files, and what the orchestrating session reported.

What went well: the review of the whole story found what lies outside any one part, and its worst finding was fixed before the branch was pushed. The walkthrough covered all five places, with a dropped answer at set-up and in My account, and found no fault.

What did not:

- **A warning written down was not acted on.** The epic's Notes said that entries past about line 755,995 of the source may have been used by one person only, and asked for the line of the last entry. The build recorded line 797,085. Refinement, the build, its reviews and the separate review of the part let it pass. The whole-story review saw that the end of the list looked like private people's names. The list now stops at line 755,994. Because nothing had been pushed, the branch's commits were rewritten to hold only the new list; the hashes in the result files are the new ones.
- **A wrong cause was handed on.** The build that fails on Windows was put down to the server bundle, which this story had made larger. The session that was to fix it looked at the files left behind: their size was that of the client's chunk, so the fault is older than the story.
- **An old build was nearly walked through.** After a failed build `dist/` still holds something that runs. Only a look at the build's date avoided it.
- **The staging script of the reviews fails on this computer**, on the length of the ticket tree's paths. Each reviewer had to find a way round it.

## Environment improvements

All four were applied, because the orchestrator asked for what is worth keeping.

1. **`REVIEW.md`: did a warning in the ticket get an answer, or only a number?** (add) First part's result file, "The list"; second part's result file, "The findings of the later reviews", first row. A judgment, so no test: the list's own shape rules are tested already (`server-tests/common-password.test.ts`), and a rule finds shapes only.
2. **`TESTING.md`: see that the build is the present one** (add). From the orchestrating session. It names both files to look at, because the server is built first and every failure seen came after it (first part's result file, "The build on Windows").
3. **`TESTING.md`: name a cause from what failed** (add), and the Windows build fault as an entry of its own (move). It stood in the middle of the entry on browser tests. Same source.
4. **`AGENTS.md`: the staging script and long paths** (add). Tried on 2026-12-27 on this branch: `stage` failed without the three variables and worked with them, and so did `cleanup`. The variables change no setting.

Not proposed: a check of the list's source line in a test, which `tests/make-common-passwords.test.mjs` has already; and a rule on rewriting commits, which was right once and is not a habit to keep.

## Optional code follow-ups

- `npm run test:browser:built` could refuse a `dist/` older than the source. That would take the place of improvement 2 for browser runs.

## Closure check (Sofia)

Made against the result files and by reading the tests they name, not by a separate agent. No test was run again: the source has not changed since the runs recorded in the second part's result file.

| Requirement | Evidence | Proven |
| --- | --- | --- |
| E02-REQ-01 to 05 | `common-password.test.ts` "the check", and each route there and in `common-password-change.test.ts` | Yes |
| E02-REQ-06 | `common-password.test.ts` "the committed list" (15,402 entries), `tests/make-common-passwords.test.mjs` | Yes |
| E02-REQ-07 | 11 characters refused as before on every route ("keeps the earlier refusals", "keeps the present refusal"; for a reset link, "Weak password" in `reset-link-use.test.ts`); 12 accepted at set-up and with an invitation | Yes |
| E02-REQ-08 to 12 | One test for each place: more refusals than wrong attempts are allowed, nothing counted or hashed, then another password with the same code, link or session | Yes |
| E02-REQ-13 | "tells ... instead" for each of the five places | Yes |
| E02-REQ-14 to 16 | `setup`, `invitation`, `account`, `reset-page` and `recover` browser files, with `common-password-helpers.mjs`; the walkthrough | Yes, in the browser; no screen reader |
| E02-REQ-17 | `setup.spec.mjs` | Yes |
| E02-REQ-18 | `common-password-change.test.ts` "a password already in use" | Yes |
| E02-REQ-19 | `THIRD_PARTY_NOTICES.md`: source, commit, licence, copyright line | Yes |
| E02-REQ-20 | Manual chapters 1, 2, 3 and 6, each of the five places | Yes |
| INV-1 | The run of letters from q, looked for in replies, log lines and stored rows, at all five places | Yes |
| INV-2 | The same tests: `fetch` not called; `smoke:selfhost` finds the list in no browser file | Yes |

| Done when | Verdict |
| --- | --- |
| Refused at the five places, then another password with the same code, link or session | Met: the server tests, the browser tests and the walkthrough |
| A person whose password is in the list still signs in and uses it | Met: signs in, two-step verification on and off, recovery codes, an access token, a change |
| The refusal at set-up shown once under the self-hosted runtime, with the built server | Met: `npm run smoke:selfhost`, run again after the last fixes |
| Entries, source, licence and added size in story 1's result file | Met: "The list" there |
| Every source criterion | Met, through the requirements |
| The program's definition of done (C18) | **Open:** the whole browser suite, in both browsers, runs in CI on the pull request. The files that this story touches passed here in both |

**Deferred work.** Both entries of story 12.2 in `deferred-work.md` are done. One limit is accepted (`accepted-limits.md`, story 12.2). Nothing else is owned by this story.

`tickets.py status` and `trace` report no problem. To let `trace` find each identifier, the ranges in the two result files' tables were written out; nothing else in them changed.

## Verdict

**Accepted with open items.** Every requirement and every line of "Done when" has evidence, on local servers, but for C18. Open until the pull request is merged: a CI run of its last commit. Not verified anywhere: a screen reader, a real phone, and a deployed Cloudflare installation, where the list's first use was not timed.

## Assumptions

- A headless retrospective only proposes. The changes to `REVIEW.md`, `TESTING.md` and `AGENTS.md` were made because the orchestrator asked for them; the product owner can overrule each.
- The epic is set to done before the merge, as story 12.1's was, on the product owner's standing instruction to carry each story through. Its Jira issue was not touched.
- The near miss with the old build is known from the orchestrating session alone.
- The effort level of the review agents is not known; reviewers could not confirm it.
