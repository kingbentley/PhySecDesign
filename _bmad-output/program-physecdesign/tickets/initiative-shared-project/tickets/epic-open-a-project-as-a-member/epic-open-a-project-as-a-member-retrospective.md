---
epic: epic-open-a-project-as-a-member
date: 2026-12-24
verdict: accepted-with-open-items
criteria: declared
headless: true
---

# Retrospective: Open a project as a member and work in it together

## Epic summary

| Ticket | Status | Requirements | Commits |
| --- | --- | --- | --- |
| 1.1 A project starts with a named work scope (SCRUM-414) | done | E01-REQ-01 to 08 | `6d583a4`, `4e33ba2` |
| 1.2 Members open one shared copy (SCRUM-415) | done | E01-REQ-09 to 12, 24 to 26, 28, 33 | `cb1610d`, `6893d99` |
| 1.3 Editors save buildings and floors for everyone (SCRUM-416) | done | E01-REQ-13 to 23, 29 to 32, 34 to 36 | `56db66c`, `45a0fde` |
| 1.4 A Viewer sees the project with nothing to edit (SCRUM-417) | done | E01-REQ-27 | `6a683fd`, `3e89f4c` |

No pending tickets. `tickets.py trace` is clean: every requirement is covered and every result file names its own.

Sources checked: the epic, its four stories and result files with their reviews and verdicts, `deferred-work.md`, the commits `develop..story/2.1`, both `AGENTS.md` files, `site-studio/package.json`, the Playwright configuration, the CI workflow, and the orchestrating session.

What went well: each separate review, made after the builder's own, found real faults the first had missed (3, 4, 7 and 7 findings, none high). Deliberate faults showed that the new tests can fail.

## Environment improvements (all applied on 2026-12-24, on the product owner's instruction)

As applied: a local run's output is in a folder of its own in `site-studio/test-results/`, not `browser-tests/.local/`, and is kept for a week; the planning history is in `planning-history.md` in the program folder.

1. **Local browser runs keep the trace of a failure.** The one "Stale role" failure has no known cause because later runs cleared its trace (story 3's verdicts; `deferred-work.md`). CI already keeps traces. Action: give each local run its own output folder under the gitignored `browser-tests/.local/`, and remove old ones by age.
2. **A script for a browser run on the present build.** `test:browser` always builds, and `npx playwright test` without `--config` runs without the project's settings; that happened once in this epic (orchestrating session). Action: add `test:browser:built` to `site-studio/package.json`, which passes the configuration and does not build.
3. **`ticket` in a result file is the entry's number.** All four result files named the Jira key instead, so `tickets.py status` skipped them and showed finished stories as backlog (corrected on 2026-12-24). Action: one sentence under "Jira keys" in `AGENTS.md`; and look at `problems` in `tickets.py status` before a story is called done.
4. **A `REVIEW.md` with three questions that found faults here.**
   - Does any message state an outcome the page does not know? "Not saved" was shown for a change that may have been, or had been, saved (story 3, F1; story 4, 1a, 1b and 4).
   - Does a test's list of exclusions also hide something new? (story 4, finding 5)
   - Does a test that claims "every" reach each conditional state? (story 4, finding 2)
5. **A short `TESTING.md` for `site-studio`.** The rules for browser runs are in comments and in session memory: one run at a time because the ports are fixed, no build while a run serves `dist/`, affected files locally and the whole suite in CI, and new workspace controls in `editing-controls.mjs`. In story 4 a builder stopped and waited for the orchestrator's run for this reason.
6. **Shorten `AGENTS.md`.** "BMAD planning" tells the history of November's planning in long paragraphs that every session loads, and this epic used little of it. Its open items are out of date too: they start with story 12.1, and story 2.1 was built first. Action: keep the present state and where things are; move the history to a file in the program folder.

## Optional code follow-ups

- `site-studio/src/main.jsx`, near line 175: the second try to load a page does not ask again for a shared script that failed (`deferred-work.md`).
- `view-only.spec.mjs` takes about five minutes in each browser. If a CI shard becomes slow, split the file; Playwright gives a whole file to one shard.

## Verdict

**Accepted with open items.** Every requirement and every line of "Done when" has evidence in a result file, on local servers. Open until the pull request: the whole browser suite and the self-hosted smoke run in Docker, which run in CI. Not verified anywhere: the style capture past state 21 (a manual tool that never runs in CI; `deferred-work.md`), a deployed Cloudflare installation, a real phone, a screen reader and the real Google Maps script.

## Assumptions

- The verdict rests on the result files' evidence and the orchestrator's checks; no test was run again for this retrospective.
- The open items above are accepted on the product owner's instruction to proceed with recommendations; the product owner can overrule.
- The effort level of the review agents is not known. Each was asked for at medium.
