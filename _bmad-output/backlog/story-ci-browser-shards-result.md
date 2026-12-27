---
title: 'CI: split the second-step browser tests, eight shards, the user manual as records'
ticket: 'story-ci-browser-shards'
status: built
interactive: false
review: high
review_model: opus
baseline_revision: '34f023ce6b98fb86ea733e8d409b810ebb845d88'
---

# CI browser shards, 2026-12-26

Branch `chore/ci-browser-shards`. Figures and reasoning: the addition dated 2026-12-26 to
`_bmad-output/program-physecdesign/ci-speedup-2026-11-29.md`.

## Verification & AC Proof

| ID | Implementation | Executed test or command | Observed result |
|---|---|---|---|
| Split, no test dropped or renamed | `site-studio/browser-tests/second-step{,-back,-leave,-stale}.spec.mjs`, `second-step-helpers.mjs` | `playwright test --list` before and after, compared by project and title | 2,320 and 2,320; none missing or added. Second step: 49 per project before, 10 + 9 + 16 + 14 after |
| Each file runs alone | `beforeEachSecondStep`, `test-addresses.mjs` entries 16 to 19 | `test:browser:built` with one file and one project, eight runs | All passed: 10, 9, 16, 14 in each browser |
| Files run together | the same | `test:browser:built -- second-step` | 98 passed (16.4 min on the workstation) |
| Only waits that prove nothing are shortened | `confirmPreviousStep` in `two-step-helpers.mjs` | the runs above | Passed. The waits that show nothing is sent or reloaded (500 and 1,000 ms) are unchanged |
| Changed default path of the helper | `turnOnThroughApi` | `test:browser:built -- two-step.spec.mjs --project chromium` | Exit 0 |
| Eight shards, written the same everywhere | `.github/workflows/test.yml`, `tests/browser-shards-ci.test.mjs` | `--list --shard=i/8` for both projects; the new test with a seven-entry matrix planted, then without | Files per shard as modelled, 2,320 tests once each; the test failed on the plant and passed without it |
| User manual counts as records | `changes` job in `test.yml` | the job's script with a stand-in `git` on nine path lists | All as expected: manual, its pictures and tools `code=false`; anything else `true` |
| Build and unit checks | | `npm run typecheck`, `npm test`, `npm run build` | Passed; 1,892 unit tests |
| Real shard times, and the workflow on GitHub | | | NOT VERIFIED: only a CI run shows them |

Not run: the whole browser suite locally, server tests (no server code changed).

A first run of `second-step-leave.spec.mjs` failed on a missing import from the split; it was restored, the five
files were checked for undefined names with `tsc --checkJs`, and the file then passed.

## Review

Level `high`, reviewer target `opus`, asked for at high effort as the product owner's explicit instruction. Four
reviewers (control flow; removed behaviour and cross-file; test gaps; contract and standards) and one fresh gap
sweep. All five reported Claude Opus 5.6; they cannot see their own effort level. No fault that changes behaviour.

Fixed: the comments on shard order; the two records that listed the split as open; the stale pointer in
`second-step-page-text.test.ts`; no check that the shard numbers agree (new unit test); the follow-up had no entry
in `deferred-work.md`.

Not changed: `AGENTS.md` says the backlog folder holds three small fixes, which was already out of date; it is
project instructions, left for Kevin. No `story-ci-browser-shards.md` ticket file beside the plan (a plan and a
result were asked for).
