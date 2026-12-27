---
title: 'CI: split the second-step browser tests, rebalance the shards, the user manual as records'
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
| Seven shards, written the same everywhere | `.github/workflows/test.yml`, `tests/browser-shards-ci.test.mjs` | `--list --shard=i/7` for both projects; the guard test was shown to fail on a matrix one short | Files per shard as modelled, 2,320 tests once each; the test failed on the plant and passed without it |
| User manual counts as records | `changes` job in `test.yml` | the job's script with a stand-in `git` on nine path lists | All as expected: manual, its pictures and tools `code=false`; anything else `true` |
| Build and unit checks | | `npm run typecheck`, `npm test`, `npm run build` | Passed; 1,892 unit tests |
| Real shard times, and the workflow on GitHub | | | NOT VERIFIED: only a CI run shows them |

Not run: the whole browser suite locally, server tests (no server code changed).

A first run of `second-step-leave.spec.mjs` failed on a missing import from the split; it was restored, the five
files were checked for undefined names with `tsc --checkJs`, and the file then passed.

## Second step, 2026-12-27

`develop` (`cd1faa9`, documents) was merged. `nextCode` and `confirmPreviousStep` remove the other waits (see the
record). `AGENTS.md`'s backlog line no longer gives a number.

| Check | Observed result |
|---|---|
| Changed browser files and the second-step files, chromium | 245 passed (25.4 min) |
| The same, webkit-iphone | 244 passed, 1 failed |
| `session-in-place.spec.mjs` again alone, webkit-iphone | 64 passed, 1 failed (another test, the same kind of fault) |
| The two tests that failed, eight times each, webkit-iphone, with this change | 13 passed, 3 failed |
| The same with `session-in-place.spec.mjs` and `two-step-helpers.mjs` as at `34f023c` | 13 passed, 3 failed |
| `tests/browser-shards-ci.test.mjs`, `npm test`, `npm run typecheck` | Passed; 1,892 unit tests |

The failures are in two tests of `session-in-place.spec.mjs`: `Another account, refused … (E1)` and `Wrong account:
Save name … (E11)`. Each signs a second account into the browser and then clicks "Save name"; a session read by the
app in between moves the page on first, so the button is gone. Neither account has two-step verification, so nothing
changed here reaches them, and the unchanged files failed as often. No change to the tests; entered in
`deferred-work.md`. CI passed both in run 52043878383.

## Third step, 2026-12-27: the two flaky tests

The session read described above was set off by a late request: the traces show My account's access-token list still
on its way when the test signed the second account in. Its refusal made the page read the session and move on, which
is what the app should do. `openMyAccount` and `typeNameInMyAccount` in `session-in-place.spec.mjs` now wait until the
list is shown and no request of the page's is unanswered, so every test with that order has it. No app change, no
retry, longer timeout or fixed wait.

| Check | Observed result |
|---|---|
| The two tests, 20 times each, webkit-iphone | 40 passed (before the change: 3 of 16 failed) |
| The two tests, 5 times each, chromium | 10 passed |
| `session-in-place.spec.mjs`, both browsers | 130 passed |

## Review of `0ad0c81`, and its fixes

A separate fresh reviewer, run by the orchestrating session, found no fault in the tests and two low findings,
both fixed: the shard guard test now also requires the matrix's projects to be the configuration's and no
`exclude:` (each shown failing on a broken copy of the workflow); and the workflow's comment no longer says that no
test reads a `.md` file. `npm test` 1,893 passed. The third step's test change is after that review.

## Review

Level `high`, reviewer target `opus`, asked for at high effort as the product owner's explicit instruction. Four
reviewers (control flow; removed behaviour and cross-file; test gaps; contract and standards) and one fresh gap
sweep. All five reported Claude Opus 5.6; they cannot see their own effort level. No fault that changes behaviour. These reviews cover the first step.

The second step had one fresh reviewer, `opus`, asked for at high effort; it reported Claude Opus 5.6. It found
no test made weaker, vacuous or newly flaky. Its five low findings are fixed: two comments that still spoke of
waiting for the next step; a sentence of the record about used-code tests; this section; the failing test's entry in
`deferred-work.md`; and the advice in `TESTING.md` about `currentCode` after `nextCode`.

Fixed: the comments on shard order; the two records that listed the split as open; the stale pointer in
`second-step-page-text.test.ts`; no check that the shard numbers agree (new unit test); the follow-up had no entry
in `deferred-work.md` (done in the second step).

Not changed: no `story-ci-browser-shards.md` ticket file beside the plan (a plan and a
result were asked for).
