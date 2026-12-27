---
title: 'CI: shard the browser tests, skip them for records-only changes'
route: 'oneshot'
status: 'done'
story: 'none (CI work, no Jira issue)'
baseline_commit: '9461019'
---

# CI speed-up, 2026-11-29

Workflow `bmad-build`, one-shot route (the catalog has no `bmad-quick-dev`). Only
`.github/workflows/test.yml` changed; the Playwright config, `serve.mjs` and `package.json` did not.

## Intent

The two browser jobs (one per Playwright project) took about 24 minutes each and bounded every pull
request. Kevin approved (2026-11-29): split each project across several runners with `--shard`, and
skip the browser jobs when a change touches only records.

## Timings read

Run 46348173069 (pull request 14, `story/1.6`, passing), from the list reporter's per-test times
summed by file, in seconds:

| File (tests) | chromium | webkit-iphone |
|---|---:|---:|
| account (27) | 145 | 140 |
| invitation (29) | 65 | 54 |
| pending-input (21) | 67 | 72 |
| second-step (34) | 662 | 666 |
| session-in-place (47) | 197 | 165 |
| session-use (25) | 79 | 80 |
| setup (17) | 48 | 39 |
| signin (21) | 63 | 54 |
| two-step (18) | 80 | 72 |
| total (239) | 1408 (23.5 min) | 1342 (22.4 min) |

Job wall-clock: chromium 24.6 min, webkit-iphone 23.6 min, `site-studio` 2.5 min. Before the first
test each browser job spends about 60 to 66 s: set-up and checkout 7 s, `npm ci` 9 s, browser install
19 s (chromium) or 32 s (webkit, mostly system packages), build 10 s, six servers 14 s.

## How Playwright 1.63 shards, and N

With `fullyParallel: false` each file of a project is one group. `filterForShard` splits the test
*count* (not time) into N equal ranges and puts each group in the shard where its first test falls;
files are in name order. second-step.spec.mjs starts at index 77 (the 78th test) and holds 34
tests, so:

| N | slowest shard (tests only, chromium) |
|---|---|
| 2 | 1136 s: five files including second-step |
| 3 | 939 s: account, invitation, pending-input, second-step |
| 4 | 859 s: second-step and session-in-place |
| 5 | 729 s: pending-input and second-step |
| 6 | 729 s: the same pair |
| 7 | 662 s: second-step alone |

N = 5 is the knee: within 67 s of the floor (second-step alone), with two fewer runners per project
than N = 7. (`PWTEST_SHARD_WEIGHTS` could move the boundaries, but it is an internal testing variable
and would need retuning with every added test; not used.)

The five shards, the same for both projects (checked with `--list`): 1 account + invitation (56
tests), 2 pending-input + second-step (55), 3 session-in-place (47), 4 session-use + setup (42), 5
signin + two-step (39). At today's 239 tests, shard 2 covers indexes 48 to 95, and the pairing holds
while second-step's first index stays in that range (the bounds move with the total); after adding
or removing many tests, rerun
`npx playwright test --config browser-tests/playwright.config.mjs --list --project chromium --shard=2/5`.

## Expected time

| | before | after (N = 5) |
|---|---|---|
| wall-clock, code change | about 24.6 min | about 14 min: shard 2 at about 13.3 min (12.2 to 12.3 min of tests plus about 65 s), after the `changes` job (about 20 s) |
| wall-clock, records only | about 24.6 min | about 2.5 min (`site-studio`) |
| runner-minutes, code change | about 51 (2 browser jobs, `site-studio`) | about 60 (10 shards: 46 min of tests plus 11 min of per-runner set-up; `site-studio`; `changes` and `browser` under 1 min) |
| jobs at once | 3 | up to 11 (`site-studio` and 10 shards) |

The repository is public, so GitHub's standard runners cost nothing; the extra runner-minutes matter
only for the account's limit on concurrent jobs (20 on the free plan): two pull requests running at
once would queue a little.

## Isolation between shards

Each shard is its own runner. The config generates the run id (`BROWSER_TESTS_RUN_ID`), each
server's set-up code and deployment key in that runner's process, starts that runner's six servers
on ports 8791 to 8796 (inspector ports + 1000) with state under that checkout's
`browser-tests/.local/`, and writes `test-results/` and `playwright-report/` in that checkout.
Nothing crosses runners. Trace artifacts are now named
`playwright-traces-<project>-shard-<i>`, unique per run.

## Records-only rule

A first job, `changes`, lists the changed paths (`git diff --name-only --no-renames`, on a
`fetch-depth: 0`, `filter: blob:none` checkout) and outputs `code=false` only when every path is a
record: `_bmad-output/**`, `design-references/**`, `design-mockups/**`, `*.md` at any depth, and the
root `LICENSE`. Nothing in the build or the tests reads a `.md` file (checked: the `.md` names in
code are comments; the only `LICENSE` copied by a script is PDF.js's, from `node_modules`). Kept as
code on purpose: `experiments/**`, `site-studio/qa/**`, `.gitignore`, `.github/**` other than
Markdown. Every unlisted path, an empty diff, or a diff that cannot be worked out gives
`code=true`. The browser shards run only when `code` is `true`; `site-studio` always runs. A final
job, `browser`, always runs and passes only when the shards all passed, or when `changes` succeeded
with `code=false` and the shards were skipped; so it can never stay pending, and a failed `changes`
job fails it. A workflow-level `paths-ignore` was not used: it would skip `site-studio` too and
leave a required check unreported.

Cases, each run locally through the job's own script against this repository's history:

| Case | Range used | Result |
|---|---|---|
| records-only pull request (`4abd9b5...9461019`) | base...head | `code=false` |
| mixed pull request (story 1.6: code, tests, workflow, records) | base...head | `code=true` |
| records-only commit pushed to a pull request that changes code | base...head (the whole pull request) | `code=true` |
| push to `develop` after a merge (pull request 14's merge commit) | before..after | `code=true` |
| records-only push to `develop` (`2d1163d..9461019`) | before..after | `code=false` |
| workflow-file-only change (`6503694`) | before..after | `code=true` |
| first push of a new branch (before is all zeros) | none | `code=true`, everything runs |
| force-push whose old commit is gone | diff fails | `code=true`, everything runs |

A force-push to a pull request's branch is the ordinary pull request case (base...head of the new
head). A new branch with no pull request gets no CI (unchanged: `push` is limited to `main` and
`develop`). The gate's logic was checked for each combination of results (records skipped, all
passed, a shard failed, cancelled, `changes` failed).

## Check names

Old: `site-studio`, `browser (chromium)`, `browser (webkit-iphone)`. New: `site-studio`, `changes`,
`browser (chromium, shard 1 of 5)` to `browser (chromium, shard 5 of 5)`, the same five for
`webkit-iphone`, and `browser`. The old two browser names no longer report. Neither `main` nor
`develop` has branch protection (both 404) and the repository has no rulesets (read on 2026-11-29),
so no check is required today; if one is made required, `browser` is the one to require (when a
records-only change skips a matrix job, GitHub reports it under the unexpanded name, which cannot be
required usefully).

## Small wins considered, not made

- Caching the Playwright browser: the download itself is 8 s for Chromium and 2.5 s for WebKit
  (the rest of the install step is system packages, which `--with-deps` must still install); a
  cache restore of the same files costs a few seconds. No measurable gain.
- Starting only the shard's project's three servers: the six start together in about 14 s; filtering
  needs a config change for a few seconds per runner. Not made.
- A `concurrency` group cancelling a pull request's superseded run would free runners; it changes
  behaviour beyond the approved direction. Recorded as a follow-up.

## Verified, and what only GitHub can show

- The workflow parses (PyYAML 6.0.3, from uv's offline cache in a throwaway environment; actionlint
  is not installed): jobs `site-studio`, `changes`, `browser-shard`, `browser`, with the matrix,
  needs, conditions and artifact names above.
- `--list` for each shard of each project against the unsharded list: chromium 239 = 56 + 55 + 47 +
  42 + 39, webkit-iphone the same; sorted union identical to the full list, no test twice, no test of
  the other project, every file in exactly one shard.
- One shard run locally: see Implementation Notes.
- Only a run on GitHub after the push can show the matrix expanding, the `changes` output reaching
  the `if:`, the skipped and gate behaviour, and the real per-shard times.

## Follow-ups

- Split second-step.spec.mjs into two files of about 17 tests (about 5.5 min each). With N = 5 both
  halves would still fall in shard 2 (no gain); with N = 6 the slowest shard becomes second half +
  session-in-place, about 528 s of tests, so about 10 min wall-clock instead of about 14.
- Per-file isolation (each file its own installation) would let tests run in parallel inside a
  runner and make the shard count a time question rather than a count one.
- The unreviewed local branch `perf/browser-test-time` (an opt-in side-by-side local script; it
  reported little gain) is not part of this change.
- A `concurrency` group for pull requests (see above).

## Implementation Notes

- Matrix `project × shard` with `include` adding each project's browser; `fail-fast: false`;
  `workers: 1`, `retries: 0` and the 30-second test timeout unchanged. Shard job timeout lowered
  from 60 to 30 minutes (expected 14).
- Shard count 5 is written in the matrix list and in the run step; the job comment says so.
- Local shard run on the workstation, `npm run test:browser -- --project chromium --shard=1/5
  --output <scratch folder outside the repository>`: build, all six servers started, "Running 56
  tests using 1 worker, shard 1 of 5", 56 passed in 13.0 min (the workstation is slow; CI ran these
  two files in 3.5 min). The `TLS handshake failed: CertificateUnknown` lines in its log are the
  readiness probe meeting Wrangler's self-signed certificate, as in unsharded runs.

## Review Triage Log

One reviewer subagent, `opus` (it reported Claude Opus 5.5 at low effort); no high or medium findings.

1. `git diff` quotes non-ASCII paths, so such a record counts as code — real, low, safe direction.
   Patched: `git -c core.quotePath=false diff`.
2. The record's "test 48 to 95" bound holds only at 239 tests, and "test 77" is an index — real,
   low, wording. Patched.
3. A skipped records-only pull request would have tested the merge commit, base included — not a
   defect: the base was tested on its own push or pull request. Rejected.

## Added 2026-12-26: seven shards, the second step split into four files, fewer waits for a code

The facts above are those of 2026-11-29 and are left as written. Plan and result:
`_bmad-output/backlog/story-ci-browser-shards-plan.md` and `story-ci-browser-shards-result.md`.

**Read from run 52043878383** (story 2.2, five shards, per-test times from the list reporter):
chromium 100.0 test minutes, webkit-iphone 96.5, over 1,160 tests each. Shard 3 of 5 held about 32
minutes, the others 14 to 21. `second-step.spec.mjs` alone was 18.5.

**Why so many tests took about 30 s.** An account's set-up confirmed the current authenticator code, so
the next sign-in or change had to wait for the next 30-second step (D-6). The server accepts one step
either side. So set-ups through the API now confirm with the previous step's code where a test goes on
to use one (`confirmPreviousStep`), and `nextCode` gives the code of the step after the last used one
without waiting for the clock to reach it. No browser test depended on the wait to show that a used code is
refused; `server-tests` cover that.
Changed: the second-step files, `may-have-been-saved`, `two-step`, `two-step-required`,
`session-in-place` and `reset-page`. `second-step.spec.mjs` is now four files: `second-step`, `-back`,
`-leave` and `-stale`. One test still waits once, up to 30 s, for its third code (`may-have-been-saved`,
turning two-step verification on).

**Other tests over 14 s** are left: they sit out the page's own 15-second limit for a reply
(`project-members`, `projects`, `admin-projects`, `account`, `setup`, `signin`), or are long walks
(`every-control`, `view-only`).

**Division.** Playwright 1.63 still divides by test count, one whole file per group. The order is not
plain name order: `trace` is a worker option, so the files that turn it off (`activity-agents`,
`settings-agent-access`, `style-capture`, `user-tokens`) form a group that comes last, and
`access-tokens`, with its own set, comes first.

**Estimates.** CI times above, except: each shortened second-step test is taken as 4 s, and each other
shortened test as its time on the workstation divided by the workstation's ratio to CI on unchanged
tests (1.54 chromium, 1.5 webkit). Totals: chromium 78.1 test minutes, webkit-iphone 75.5. Slowest
shard:

| Shards | chromium | webkit-iphone | jobs at once, with `site-studio` |
|---|---:|---:|---:|
| 5 | 18.1 | 18.1 | 11 |
| 6 | 20.6 | 22.0 | 13 |
| 7 (chosen) | 14.6 | 16.0 | 15 |
| 8 | 12.6 | 13.9 | 17 |
| 9 | 12.8 | 13.9 | 19 |
| 10 | 10.7 | 11.4 | 21, over the free plan's 20 |

Seven is the smallest count within about 2 minutes of eight, and leaves five of the 20 jobs for a
second run, which eight would leave three of. At seven, each shard in order:

| Shard | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---:|---:|---:|---:|---:|---:|---:|
| chromium | 9.2 | 14.6 | 12.6 | 13.9 | 6.5 | 13.3 | 8.0 |
| webkit-iphone | 8.1 | 16.0 | 12.3 | 13.3 | 6.7 | 11.5 | 7.5 |

A job adds about 1 to 2 minutes of set-up, install and build. With 1 to 40 tests added to files at
random, the slowest of seven was 16.0 in the middle case and 16.9 at worst (eight: 13.9). No file was
renamed to move it.

**Checks.** `--list --shard=i/7` for both projects: every test once, and the files of each shard as
modelled. Records only now includes `docs/user-manual/**`.

**A correction to "Records-only rule" above.** Unit tests do read `.md` files (`third-party-notices` reads
`THIRD_PARTY_NOTICES.md`, `recover-administrator` reads the app's `README.md`). The rule still holds: it skips
only the browser shards, and the `site-studio` job, which runs those tests, always runs.

**Measured, run 52073898313** (whole jobs, commit `2fc13fe`, all passed). Before, the slowest job took about 32 minutes.

| Shard | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---:|---:|---:|---:|---:|---:|---:|
| chromium | 10:27 | 17:22 | 12:29 | 15:19 | 7:39 | 15:48 | 7:46 |
| webkit-iphone | 11:53 | 20:55 | 15:14 | 13:20 | 9:09 | 15:16 | 9:55 |
