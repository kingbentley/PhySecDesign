---
ticket: 11
title: 'Story 1.17: pull request 34, review round 1'
type: 'bugfix'
created: '2026-12-18'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit left ten open threads on pull request 34 and Codacy reports 19 issues. One is a fault on the Settings page: a read that began before a later test message was answered can overwrite that test's state. The rest are gaps in the README, in tests or their set-up, and in one record.

**Approach:** Check each against the code, fix what holds in one commit, and give the reason for what is rejected.

1. README: the Cloudflare and self-hosted sections say that an installation made before story 1.17 must be created again, and what stored data to remove.
2. Settings page: a read that began before a later test was answered leaves the Email group's state alone, in both places that read it.
3. Server tests: a preset `SITE_STUDIO_TEST_EMAIL_PORT` that is not a plain port stops the run.
4. The stand-in closes its second listener when the first cannot start.
5. `email-job.test.ts`: the reset secret is noted before the injected send throws.
6. `email-job.test.ts`: the Settings read must answer 200 and its declared reply.
7. `reset-page.spec.mjs`: "Go to sign in" is clicked on both refused pages.
8. `session-in-place.spec.mjs`: the late reply must have been read by the page before the checks.
9. `emailed-reset-links.test.ts`: the two uses overlap at the store's one wait.
10. The email job's matrix: a restart before, and after, the started marker commits.
11. Codacy: five changes in `emailJob.ts` with no change of behaviour; the other 14 looked at one by one.

**Out:** visible wording, security and access rules, suppression comments, Jira, `sprint-status.yaml`.

</frozen-after-approval>

## Implementation Notes

- **Workflow:** `bmad-build`, one-shot route. The brief named `bmad-quick-dev`, which BMAD 6.12.4 does not have here; `bmad-build` is its standard flow and was used for the same round of story 1.16.
- **Fix 2:** the page counts the tests whose answer says what became of the group (`tested`, `keyRefused`). After any other answer (the limit, no answer, a stale version) nothing newer is shown or read, so an earlier read is still taken.
- **Fix 8:** the reply counter moved from `session-in-place.spec.mjs` to `browser-tests/handled-replies.mjs`, since `email.spec.mjs` needs it too. `recover.spec.mjs` keeps its own, which wraps `fetch`.
- **Fix 9:** the two uses can overlap. `use` finds the link, waits for the email key, then decides again in one step; the installation object can take the second request during that wait.
- **Fix 1:** the Cloudflare step rests on Cloudflare's documentation of `wrangler delete` and was not run.

## Review Triage Log

Two passes, both asked for on `opus` at medium effort (the tool does not report what ran): the Blind Hunter (B1 to B13, in its order) and the verification gap reader, which also traced `SettingsPage.jsx` and `emailJob.ts` (V1 to V6). The patches made after the review were tested, not reviewed again.

- B1, V6 (low, defer): a page read that started before a Reload, or before another read of the same version, can still overwrite it. Older than this round; `deferred-work.md`.
- B2, V4 (low, reject): when the read after a test fails, an earlier read has been discarded too, so the group keeps its older state until the next read. It takes two tests and a failed read, the line still says what became of the test, and keeping the earlier read would show a state from before the later test. The comment now says so.
- B3 (low, reject): `read` takes a newer version and `readEmailState` does not. The first replaces fields and version, so a newer version matters; the second only draws the state, which the later test's own answer or read brings.
- B4, V1, V2 (low, patch): a second test refused for the key, and one refused for the limit, are now in the first browser test. Each failed with its half of the rule broken.
- V3 (low, reject): a newer version read after a test has no test of its own. The comparison is the one saves already use.
- B5 (closed): the verdicts are in `review-whole-story.md`.
- B6, B7 (low, patch): the two matrix rows say "before the outcome is recorded" and "within its 15 minutes".
- B8, B9, B10 (low, patch): the README says a supplied key is used, names the older fault, and says the Cloudflare step was not tried.
- B11 (low, patch): a use that waits alone goes on after 20 seconds, so the count reports it.
- B12 (false): the branch without a link cannot be reached: `ROWS_PER_RUN` links are made and at most that many rows taken. The reviewer says so too.
- B13 (low, patch in part): the counter's comment says once for a page. The short wait after it stays copied, as in other files.
- V5 (low, defer): a page read still on its way removes the line of a test that did not change the state (the limit, no answer, a stale version). Older than this round; `deferred-work.md`.
## Orchestrator's verdicts (2026-12-18; Claude, accepted on Kevin's instruction)

Commit `643e56f` was merged into `story/1.17`; the merged tree equals the tree the session tested, so its checks were not run again. Read by the orchestrator: the report, and the diff of `SettingsPage.jsx`, `emailJob.ts`, the README, the stand-in and the one-use test.

- Workflow: `bmad-build`'s one-shot route was used because `bmad-quick-dev` is not installed: accepted.
- The README's Cloudflare re-create step was not tried: accepted. The README says so, and no installation of the product exists on Cloudflare.
- Findings 7 and 8's tests were not seen failing on broken code: accepted. Both are tests made stricter, and both pass.
- New limit, the Email state shown stays older when the read after a second test fails: accepted; the status line is right and the next read corrects it.
- Two older Settings page faults, found by reading: stay deferred as written in `deferred-work.md`.
- The same one-after-the-other helper in `admin-recovery-routes.test.ts` (story 1.13): left; outside this pull request.
- Patches after the session's own review were tested and not reviewed again: accepted; the pull request's reviewers read the pushed commit.
- The 14 Codacy issues read as false: to be marked ignored in Codacy by the product owner.
