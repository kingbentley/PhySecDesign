---
ticket: 7
title: 'Story 1.12, pull request 24, round 4: wait for the header in the stacking test; raise the browser shard time limit'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/tickets/story-pr-24-round-2-plan.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The CI run on `14eca64` had two WebKit failures that block pull request 24's merge. In shard 2, the "Header stacking" test (`browser-tests/pending-input.spec.mjs`) threw `getComputedStyle … must be an instance of Element` in `headerLayer`: the prototype's address goes through three views, the project page's interim header (an `.app-header` with the account name), the prototype's header-less "Opening your workspace" view while the local project is restored (`App.jsx`, `!ready`), and the prototype's header; `openApp` returns on the first, so the first `headerLayer` can land on the second. Shard 3 was cancelled at the `browser-shard` job's 30-minute limit while still passing tests (23m41s the run before).

**Approach:** As ruled by the orchestrator (Claude, accepted on Kevin's instruction, 2026-12-07): in the Header stacking test only, after `openApp` and before the first `headerLayer`, wait for the prototype's Export button to be visible; `headerLayer` also waits for `.app-header` to be attached, with a comment that this guard alone is not enough and why. No assertion or application change. In `.github/workflows/test.yml`, raise `browser-shard`'s `timeout-minutes` from 30 to 45 and change nothing else; balancing shards by duration is separate work after the merge. One local commit, nothing pushed.

</frozen-after-approval>

## Implementation Notes

- `bmad-build`'s one-shot route. Worktree `story-1-12-pr-round-4-403052` at `14eca64`. No sprint-status change: a review fix inside story 1.12.
- The first pass stopped at the cause check, since the brief named "the page legitimately showing a view with no header" as a reason to stop: a wait for `.app-header` alone would succeed at once on the interim `project-page-header` (also z-index 600) and the test would then click that header's account trigger, which `<App>` replaces. The orchestrator ruled the fix above.
- Other helpers in the file: `drawnOverTrigger` is only called once My account, a dialog or the invite panel is visible, so the prototype is up; `typedNameBehind` tolerates a missing label. Neither changed. The Header stacking test is the only one in the file that opens `PROTOTYPE_PATH`.
- Files: `site-studio/browser-tests/pending-input.spec.mjs`, `.github/workflows/test.yml`, this record.
- After the review: `headerLayer` reads through `page.locator(".app-header").evaluate(...)`, which waits for an attached header and reads that same element in one step (no gap between a separate wait and a fresh `querySelector`); the Export wait is `exact: true`.
- Checks (local, Windows): `npm ci`, `npm run typecheck`, `npm run build` passed. `pending-input.spec.mjs` on `webkit-iphone` and on `chromium`: 21 passed each, before and again after the review patches. Header stacking on `webkit-iphone` with `--repeat-each=5`: 5 passed, before and after. No `EPERM`/`ECONNREFUSED` crash; the servers' TLS `UnknownCA` lines are log noise. The whole suite was not run.
- Reproduction: not reproduced. An in-page log on WebKit showed the three views: interim header from 879 ms, "Opening your workspace" (no `.app-header`) from 964 ms, prototype header after the restore; `openApp` usually returned only after the prototype's header was up, as its polling skipped the ~85 ms interim view. Delaying the restore's IndexedDB open by 3 s confirmed the header-less window; attempts to make the old test's first read land in it (also delaying the claim's open) kept the page from reaching the workspace view, so the old test's failure was not shown locally.
- Shard 3's slowdown (23m41s to over 30 minutes) was not investigated; which files grew was not checked.

## Review Triage Log

One Blind Hunter layer, a subagent started on model `opus` at effort `medium` (Kevin's instruction; set at launch). 8 findings (floor 3).

1. `headerLayer`'s separate wait and `querySelector` read leave a gap — **low, patched**: one `locator.evaluate`.
2. The Export wait is not exact (`Export design`, `Export materials CSV` contain it) — **low, patched** on the new wait; the test's later Export click is unchanged (it runs with the prototype's header alone on screen, and the brief limits changes to the wait).
3. The workflow comment does not explain the 45-minute limit — **low, rejected**: the ruling is to change nothing else in the workflow; the reason is in this record.
4. The slowdown behind the limit is not investigated — **low, rejected as a code change**: recorded above as not checked; it belongs to the shard-balancing work the orchestrator ruled separate.
5. The shard-balancing follow-up has no home — **deferred to the orchestrator**: ruled separate work after the merge; filing it (Jira or a record) is the orchestrator's step, reported.
6. The record is unfinished (status, checks, triage) — **false at commit**: completed here.
7. Other specs opening `PROTOTYPE_PATH` (`signin.spec.mjs` about 234–247 and 334, `session-in-place.spec.mjs:762`) may have the same interim-header race — **maybe-false, deferred to the orchestrator**: outside this round's file; settled by checking whether each acts on the header before the prototype's own is up (the `boundingBox()` of `.account-trigger` most of all). Reported, not changed.
8. The helper's precondition lives only in a comment — **low, rejected**: one caller, which waits as required; making the helper take a header locator goes beyond the ruling.
