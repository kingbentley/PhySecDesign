---
ticket: 8
title: 'Story 1.13 whole-story review: fix the ruled findings'
type: 'bugfix'
created: '2026-12-09'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/wording.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/.memlog.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.13's whole-story review (2026-12-09; 3 medium, 13 low, 2 nits; report `story-1-13-whole-review-report.md` in the orchestrator's notes folder) found: #1 after a use, an older never-presented code that an old Worker copy still holds becomes current and usable; #2 a code first used after its hour is refused as a clock fault; #3 a rerun from a slow clock is refused for good while the earlier code stays usable, which nothing says; #4 the command's wait line names the wrong refusal; #6 the may-have-changed line holds only for the use directly after a lost reply; #9 a failed secrets listing is reported as "not an installation"; #10 a comment claims `main` handles unexpected errors; #11 the secret's rules are copied with nothing comparing them; #12 a browser test waits a fixed 200 ms; #16 the frozen companions no longer say what was built.

**Approach:** As ruled on 2026-12-09. Kevin's own: #1 drop the "current one is used" part of D-4's replacement rule; #2 keep D-3's check and word the refusal for both causes; #3 accept the slow-clock rerun as a stated limit, with README wording. Claude, accepted on Kevin's instruction: fix #4, #6, #9, #10, #11, #12 and #16's bookkeeping, each with tests; defer #8 to story 2.23; keep #5 and #13 as limits after the proof of concept (#5's README note added); reject #7, #14 (as code), #15 (note for story 10.6) and #17. Records: one dated `.memlog.md` entry; story 2.23's and a new story 10.6 line in `deferred-work.md`. The frozen `SPEC.md`, `decisions.md` and `wording.md` are not edited. No deploy, Wrangler or Cloudflare call; one local fix round, nothing pushed.

</frozen-after-approval>

## Implementation Notes

- `bmad-quick-dev` is not in this install's catalog (`_bmad/_config/bmad-help.csv`); `bmad-build` took its one-shot route (no intent gaps, nothing irreversible, the brief names every fix), as stories 1.10's to 1.12's review fixes did. Worktree `story-1-13-review-fix-1-eb04e3`, cut from `story/1.13` at `b9a1dbb`. No sprint-status change: a review fix inside story 1.13.
- #1: `adminRecoveryStore.ts` `attempt`: `spent` is now `current.expiresAt <= now` only. A never-seen code expiring no later than an unexpired current code, used or not, is recorded replaced and refused. Header comment updated. Store tests: "Replaces a spent one" now has a later-expiring code replacing a used current one (and the expired case as before); new "After a use, an older code" (refused matched or not, recorded replaced, the used code's rows, counts and tickets unchanged, still `not_issued`). The runner's `SECOND_USE_OLDER_COPY` comment now covers an older code never presented; its reply sets and record text still describe what the server answers (an older copy answers `replaced` either way; a copy with the used current code `not_issued`), so no runner logic changed.
- #2: `admin_recovery_clock` reworded in `shared/refusal.ts`; one sentence serves both causes ("clock is wrong" covers slow and fast), so no split. Pins updated in `server-tests/admin-recovery-routes.test.ts` and `browser-tests/recover.spec.mjs`; the store test title.
- #3: README bullet; store test "Rerun from a slow clock" (refused; the earlier code's attempt, info and use work; refused after that use, at and after the earlier code's expiry; and, unused, after it expires).
- #4 and #5: `RECOVER_LINES.wait` and the README wait bullet; README note "not correct right after a rerun: wait".
- #6: `RecoverPage.jsx` keeps `afterNoAnswer` until done, a code refusal or leaving step two; `adminRecoveryClient.js` adds `admin_recovery_replaced` to the may-have-changed set. Unit test extended; browser tests: the old "'Not issued' on a use that does not directly follow…" became "No answer, then busy, updating and a refused password in between, then 'not issued' or 'replaced'", plus "'Not issued' after a no answer was settled by a refusal of the code…".
- #9 and #10: `recover-administrator.mjs`: `listingFailed` line on a throwing listing; `main` wrapped, printing `unexpected` and exiting 1. Unit tests: Wrangler exiting 1, printing no list, and a throwing `listSecrets`.
- #11: `serve.mjs` exports `SECRET_KEYS` and `ADMIN_RECOVERY_TEST_LIFE_MS` (moved from `playwright.config.mjs`); the pin is in `tests/admin-recovery-secret.test.mjs`, which already resolves `shared/adminRecovery.ts`'s extensionless import (the command's test file cannot load it).
- #12: an init script counts handled use replies (raised in the task after the body is read); the test waits for it.
- Records: `.memlog.md` entry dated 2026-12-09; `deferred-work.md` story 2.23 update and a new story 10.6 line.

## Review Triage Log

One Blind Hunter layer (the one-shot route's review), a subagent started on model `opus` at effort `medium`, Kevin's instruction; the effort was set at launch. 14 findings on the uncommitted diff (59.8 kB, floor 8).

1. The new wait line leaves out `admin_recovery_replaced`, which a copy holding the previous, already replaced code answers during a rerun's rollout — **low, patched**: the line, the README and the record name all three messages.
2. The README still says a rerun makes the earlier code stop working, unconditionally — **low, patched**: "…unless the new code was made on a computer whose clock is behind (next point)."
3. The README's rerun bullet says "earlier unused code"; since #1 a used one still in its hour blocks too — **low, patched** ("still within its hour, used or not").
4. `notInstallation` still opens "could not be checked, or…", and the README does not mention a failed listing — **low, README patched**; the command line is frozen wording.md text and its "could not be checked" now covers only a listing that answers no list through another `listSecrets`, so it is kept (leftover note).
5. `ADMIN_RECOVERY_TEST_LIFE_MS`'s comment names the wrong test file — **low, patched**.
6. #10's wrapper has no test — **low, rejected**: `main` builds the real Wrangler actions and is not injectable; the brief allowed "correct the comment or wrap `main`, as the runner does", whose wrapper is untested too. No path inside `runRecover` throws past its own catches in the tests.
7. The unexpected-error line discards the error, leaving nothing to diagnose — **false as a defect**: deliberate, as the runner, so nothing an error carries is printed; Wrangler's own output already shows on the console.
8. #12's counter can fire before React renders a scheduled update — **low, patched**: the test waits one more animation frame and task after the counter; checked by mutation (below).
9. Leaving step two is not tested as clearing the flag; the code-refusal clear is redundant with `backToCode` — **low, rejected / comment patched**: leaving the step cleared the flag before this round (unchanged behaviour, review #7's ruled reading); the comment now says `done` and `backToCode` also clear it.
10. After a lost use, "Use a different code" then the same code reads `not_issued` without the may-have-changed line — **rejected**: review #7, rejected by ruling (the no-answer line already says to try signing in).
11. `admin_recovery_replaced` says "Try again in a minute" even when the refusal is permanent (limits 2, 3) — **low, rejected for this round**: a refusal wording change not ruled; the README explains it (#3's ruling). Leftover note for Kevin.
12. The edited runner comment was not rewrapped and lacked a subject — **low, patched**.
13. The spec file is untracked and still `in-progress` — **false at commit**: added explicitly and set `done`.
14. The test-life pin's lower bound is meaningless — **low, patched**: at least `ADMIN_RECOVERY_TTL_MS`.
