---
ticket: "story-ci-browser-shards"
title: 'CI: split the second-step browser tests, rebalance the shards, the user manual as records'
type: 'chore'
created: '2026-12-26'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['_bmad-output/program-physecdesign/ci-speedup-2026-11-29.md', 'site-studio/TESTING.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The CI browser shards are uneven: in run 52043878383 shard 3 of 5 held about 32 test minutes in each browser and the others 14 to 21, with `second-step.spec.mjs` alone at 18.5. A pull request that changes only the user manual runs every test because of its PDF.

**Approach:** Split the second-step file by subject into three or four files with shared helpers, no test dropped, weakened or renamed. Shorten only waits that prove nothing by their length. Choose the number of shards from the measured per-file times and Playwright's own division, and update it everywhere it is written. Count `docs/user-manual/**` as records if nothing in the build or the tests reads it. No push, no Jira, no GitHub writes.

</frozen-after-approval>

## Added 2026-12-27

The product owner's side (the orchestrating session) asked for one more step on the same branch: merge
`develop`, remove the other waits for the next authenticator step where the wait is not tested, choose the
shard count again (the smallest within about 2 minutes of eight), and correct the backlog line in `AGENTS.md`.

