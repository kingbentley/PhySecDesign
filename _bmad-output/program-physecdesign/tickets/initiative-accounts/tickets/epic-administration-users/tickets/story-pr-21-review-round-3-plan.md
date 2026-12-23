---
ticket: 11
title: 'Story 1.10, pull request 21, review round 3: one finding fixed'
type: 'bugfix'
created: '2026-12-04'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-pr-21-review-round-2-plan.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit's third round on pull request 21 (story 1.10, SCRUM-90) raised one finding that follows from the round 2 fix, which the orchestrator checked and ruled to fix (Claude, accepted on Kevin's instruction, 2026-12-04). In `UserDetail.jsx`, `read` drops an out-of-date read (`mine !== generation.current`) straight after `readDetail` answers, before it passes on the outcomes `signedOut` (`sessionLostNow`), `adminOnly` and `accountChanged` (`accountChangedNow`). Since round 2 a saved change advances `generation`, so the read after the session-ended dialog, overtaken by a Save, loses those signals, and the page can keep showing the signed-in administrator view until a later request.

**Approach:** Verify against the code first. A read that is still live (mounted) but out of date still passes on `signedOut`, `adminOnly` and `accountChanged`, and still installs no person, sets no view and shows no line. Settle what happens for each of the three, including that the session-ended dialog is not raised twice when a newer read or change reports the same sign-out, and a read superseded by a newer read. A browser test in `user-detail.spec.mjs` that holds the read until after a save's reply and answers it as signed out or administrator-only, failing before the fix. Correct the round 2 record where it says a dropped read has passed a refusal on; a round 3 section in `decisions.md`. No on-screen text changes. No change to `server/` or `shared/`; one commit, not pushed; `sprint-status.yaml` untouched.

</frozen-after-approval>

## Implementation Notes

- Worktree `epic-wiles-f759e4`, branch `claude/epic-wiles-f759e4`, cut from `story/1.10` at `6950afbb7afc00a0b10c8af4588edfa5a5ae6b09`. One-shot route (no intent gaps, nothing irreversible, small); `story_key` left unset and `sprint-status.yaml` untouched (a review round inside story 1.10). `bmad-quick-dev` is not in this install; `bmad-build`'s one-shot route instead.
- The finding held when checked against the code: `read` returned at `mine !== generation.current` straight after `readDetail`, before `accountChangedNow` (for `adminOnly` and `accountChanged`) and `sessionLostNow` (for `signedOut`). Since round 2 `send`'s `changed` case advances `generation`, so the read after the session-ended dialog, overtaken by a Save, was dropped there. Round 2's record was right only for a read dropped at the second check, after the session read a sign-out brings.
- Fix (`site-studio/src/admin/UserDetail.jsx`, `read`): right after `readDetail` only an unmounted page drops the reply. A `detail` reply that is out of date returns null before `install`; for every other outcome the signals are passed on first, and the out-of-date check (`current()`) comes after them, before any line or view. The docblock and the comment in `send`'s `changed` case say so.
- Each outcome when the read is out of date: `signedOut` calls `onSessionLost` and waits for it as before, then returns null without a line. A second report of the same sign-out (a newer read, or a change) shares the running session read, or is ignored once the dialog is up (`sessionLost` / `readAfterRefusal` in `main.jsx` return at once when the session is no longer `signedIn`), so the dialog is raised once. `adminOnly` and `accountChanged` call `onAccountChanged`: at worst one more session read with the same result. A read superseded by a newer read (not a change) signals too: one rule for every out-of-date read, nothing to tell the two cases apart, and the duplicate is harmless. Not shown for an out-of-date read: the renewed-meanwhile line, and the refusal's own message when the session read could not be checked; accepted (`decisions.md`).
- Test: `browser-tests/user-detail.spec.mjs` "A read overtaken by a change still passes on a sign-out: …" signs the administrator out everywhere on their own detail, holds the detail read made after the session-ended dialog before it reaches the server, saves a new name, waits until every session read started since the Save has answered (the rename of one's own account brings one), signs the account out everywhere through SECOND's API (a new `signOut` helper; the route takes no version), releases the read, checks it is refused with 401, and checks the dialog shows. Against `HEAD`'s `UserDetail.jsx` it failed in Chromium at the dialog check after the release (the page kept the signed-in detail, "Name saved." shown); with the fix it passes. `adminOnly` and `accountChanged` share the same path and have no test of their own.
- No on-screen text was added or changed, so `wording.md` is unchanged. No file under `server/` or `shared/` changed, so no server tests were run. `accepted-limits.md` was checked: no row is about dropped reads in the user detail, so it is unchanged. `node_modules` was installed in this worktree with `npm ci`.
- Corrections to round 2: `decisions.md` round 2 row 1 and `spec-pr-21-review-round-2.md` triage row 3 said a refusal met by a dropped read had still been passed on; both now say that held only for a read dropped after its outcome was handled.
- Verification: `npm run typecheck` passed; `npm test` 554 of 554; `npm run build` passed. Playwright with `--output` in a scratch folder outside the repository, `user-detail.spec.mjs` and `account-state.spec.mjs` together: Chromium 50 of 50; `webkit-iphone` 50 of 50. No flake was seen.
- Files: `site-studio/src/admin/UserDetail.jsx`; `site-studio/browser-tests/user-detail.spec.mjs`; `_bmad-output/specs/spec-story-1-10-administration-users/decisions.md`; `_bmad-output/implementation-artifacts/spec-pr-21-review-round-2.md`; and this file.


## Review Triage Log

One blind-hunter layer (subagent on `opus`, medium effort, Kevin's instruction) on the uncommitted change; 10 findings.

| # | Finding | Verdict | Outcome |
|---|---|---|---|
| 1 | This record is a stub while `decisions.md` cites it | false | it was being written; finalized here |
| 2 | "Failed before the fix" has no recorded run | low, real | patched: the run is recorded in the notes above (Chromium, at the dialog check), and was repeated for the revised test |
| 3 | `adminOnly` and `accountChanged` have no test | low | rejected: they take the same path as `signedOut` up to `current()`; the brief asked for at least one; another slow browser test for no new path |
| 4 | `toHaveCount(1)` straight after `toBeVisible()` does not prove "once" | low, real | patched: the check and "once" are removed from the test title and `decisions.md`; why the dialog is raised once is argued from `main.jsx` in the notes |
| 5 | The wait for the rename's session read could match another session read, letting the test pass without the fix | low, real | patched: the test records every session read started since the Save and waits, after "Name saved." shows (the rename's read is sent before the status), until all have answered |
| 6 | The test never checks that the held read was the one refused | low, real | patched: it checks the held read's reply is 401 before the dialog check |
| 7 | The comment in `send`'s `changed` case still says the earlier read is simply dropped | low, real | patched |
| 8 | `read`'s docblock does not state the new rule | low, real | patched: one sentence |
| 9 | An out-of-date sign-out whose session read could not be checked shows no line anywhere | low, real | accepted and recorded in `decisions.md`: the change that overtook the read was saved, the page stays as for any unchecked read, and the next request meets the refusal again |
| 10 | `accepted-limits.md` not checked against this round | low | checked: no row concerns dropped reads in the user detail; unchanged (said in the notes) |
