---
ticket: 8
title: 'Story 1.11, pull request 23: fix CodeRabbit round 1'
type: 'bugfix'
created: '2026-12-06'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit's first review of pull request 23 (story 1.11) left 11 open threads, all Minor: (1, 2) the set-up-only dialog unmounts with its recovery codes on screen when a focus or visibility read answers that set-up is no longer required; (3) an email change leaves the detail's waiting reset link and result panel up though the server cancelled them; (4) a confirmed Cancel whose follow-up read fails leaves the waiting line; (5) a sign-in's reset notice and offer survive a signed-out read that changes nothing on screen; (6) they are not bound to the account that signed in; (7) a Cancel finishing under the invite panel moves focus behind it; (8) a focused no-answer status line is emptied with focus left on it; (9) the reset page's password fields are not marked required; (10) the server refusal snapshot drops both session tables; (11) story 4's row 53 names the invitation page's busy text.

**Approach:** As ruled in the orchestrator's brief of 2026-12-06 (Claude's verdicts; the owner said to start the fixes): the dialog's own set-up holds the dialog open from the sending of its code until "I have saved my codes" (a read that finds set-up done elsewhere, or the requirement removed, while no codes are held still closes it); an email change that changed the address and a confirmed Cancel clear the waiting link at once; every conclusive signed-out read drops the notice and offer; the notice and offer are bound to the account the next signed-in read finds, unless another tab's session message came first; focus requests are dropped while a modal is open; focus moves to the Users heading before a focused line is emptied; both reset fields get `required` under the form's `noValidate`; the snapshot keeps session identity and lifetime, leaving out only `last_used_at` and the details row's address and place. Thread 11: no change (the app and `wording.md` agree; the spec folder is frozen). No new user-visible text. One local commit, nothing pushed.

</frozen-after-approval>

## Implementation Notes

- `bmad-quick-dev` is not in this install's catalog; `bmad-build` took its one-shot route (no intent gaps, nothing irreversible, the brief names every fix), as the whole-story review fix did. Worktree `story-1-11-pr-round-1-ed6111`, branch `claude/story-1-11-pr-round-1-ed6111`, cut from `story/1.11` at `cde1dae`. Nothing under `_bmad-output/specs/` changed.
- Each thread was checked against the code first; all ten code threads held. Thread 11: `wording.md` line 63 says the reset page's busy line is `signin_busy`'s message; `ResetPasswordPage.jsx` shows `RESET_MESSAGES.busy` = `REFUSALS.signin_busy.message` ("Site Survey Design is busy. Try again shortly."), which `reset-page.spec.mjs` "Busy" expects. Row 53 of story 4's matrix is the only place that says otherwise.
- 1+2: `TwoStepSetup` takes `onHold`: true as the code is sent (the reply may carry the codes, so a read landing between the server's enable and the reply cannot unmount the dialog either), false when the reply carries none. `TwoStepRequiredDialog` passes it through and releases it first in `done()`. `main.jsx` keeps `setupHeld` (the account id) and draws the dialog while `setupShown = confined || held for the account shown`; `Signed` gets `confined={setupShown}`, so the pages beneath read again only once the dialog has closed (a landing to an only project, which loads a new document, cannot drop the codes), and the reset notice and offer wait on `setupShown`. `setupHeld` clears whenever the session leaves signed in.
- The offer dialog and a session-ended sign-in do not lose codes "the same way": the offer is closed by leaving signed in (`applySession`), by its own buttons, and by a session read that confines the account (an administrator requiring two-step verification, or resetting it on a required account, meanwhile): `main.jsx` then clears the offer for the set-up-only dialog, and a reset has already made any codes it showed void (corrected in review round 2). One ordering loses valid codes, though (review round 3): a visibility or message read that the server answered while the requirement was set and before the offer's own confirmation turned two-step verification on still applies after the codes show, since the confirmation retires no session read; the offer goes with its codes, and the set-up-only dialog that opens finds two-step verification already on and closes. Not fixed; recorded in `deferred-work.md`; a focus or visibility read that changes nothing leaves it, and one with another account reloads. Both dialogs lose shown codes when the session itself ends (the set-up-only dialog because `ended` is not `signedIn`, the offer because it is dropped on leaving signed in). Not changed here; see the report's leftovers.
- 5 and 6: `holdSignInInfo` / `dropSignInInfo` / `keepSignInInfoFor` in `Start`. The full page's sign-in holds the info with no account (the reply names none) and the count of other tabs' session messages; the next `applySession` of a signed-in session binds it when no message came since, and drops it otherwise or when bound to another account. The session-ended dialog's sign-in binds to the dialog's account at once (another account reloads). `applySession` drops on any `signedOut`; `applyChecked` drops on any conclusive `signedOut` even when nothing changes on screen; `signedInAgain` drops on `signedOut`.
- 7: `AdministrationPage`'s focus layout effect drops a request while any `[aria-modal="true"]` element is in the document (the invite panel, My account, the session-ended or a two-step dialog); the dialog sets focus when it closes.
- 9: `required` on both fields; the form keeps `noValidate`, so the page's checks and focus run and no browser bubble appears.
- 10: `stable()` keeps both session tables, leaving out only `sessions.last_used_at` and `session_details`' address, city and country (what `recordUse` writes); the server suite passed with it.
- Seen failing before the fix (the new tests run in Chromium against `src/` as at `cde1dae`, built): "Codes kept" (dialog gone after the focus read), "Email changed, read failed", "Cancelled, read failed", "No answer, landed" (focus left on the emptied line), "Cancel under the invite panel" (focus moved behind the panel), "Open, Query" (no `required`). "Field checks, Set"'s new empty-submit check did not run then (its serial file stopped at the first failure). Thread 10 is a test-only strengthening and cannot fail on correct code. Findings 5 and 6 have no test (see below).
- After review: `case 'gone'` in `sendSecurity` also clears the matching waiting link before its read (the same gap as finding 4); a test comment in "Codes kept" that claimed more than it checks was corrected. Two entries added to `deferred-work.md`: codes lost when the session itself ends under either dialog, and `UserDetail`'s focus effect without the open-modal guard.

## Review Triage Log

One Blind Hunter layer, a subagent started on `opus` at effort `medium` (the owner's instruction); it reported Claude Opus 5.5 and said its effort setting was not shown to it. 8 findings on the uncommitted diff.

| # | Finding | Verdict | Outcome |
|---|---|---|---|
| 1 | `UserDetail.jsx`'s focus effect has no open-modal guard (thread 7's fix is in `AdministrationPage` only) | low, real, older than this round | deferred: `deferred-work.md` |
| 2 | `case 'gone'` leaves the waiting line when the read after it fails, as finding 4 did | low, real | patched; covered by the existing "Gone on Cancel" when the read succeeds, no read-failed test |
| 3 | `done()` releases the hold before its read, so the read may run after the dialog has unmounted and retire a read in flight | low | rejected: the read is an ordinary session read under the generation rule and applies the same state; a retired visibility read's answer is covered by it |
| 4 | Findings 5 and 6 have no tests | low, real | rejected for this round: each needs a multi-tab race in the browser suite; covered by reading, and recorded in the report |
| 5 | "Codes kept"'s `#root` inert check proves less than its comment says | low, real | patched: comment corrected; the test's last step (the list read once the dialog closes) checks the pages wait |
| 6 | Fixed waits before the negative checks in two new tests | low | rejected: each waits for the read's response first; both tests failed on the old code with these waits |
| 7 | Spec unfinished | real | patched: status, triage and verification filled in |
| 8 | `stable()` could differ through a details row inserted by `recordUse` or a token rotation; no positive check | low | rejected: no refusal test rotates a token, and every session in these fixtures is made by a sign-in, which writes its details row; the suite passed |

## Verification

On the final code, in `site-studio/` after `npm ci`: typecheck passed; `npm test` 604 of 604; `npm run test:server` 1,152 of 1,152 (68 files); build passed. Playwright, each run alone with nothing alongside, files `two-step-required user-detail-security users-links reset-page users-invite` in one invocation per project: chromium 77 of 77 (before the review's `gone` patch); after that patch and a rebuild, webkit-iphone 77 of 77, then `user-detail-security` again in chromium, 20 of 20. The whole browser suite was not run.

## Follow-up: CodeRabbit round 2 (2026-12-06)

Two new Minor threads on `665567a`, fixed in one more local commit:

- `TwoStepSetup.jsx`: a confirm reply that came after its set-up unmounted could release a newer set-up's hold (a sign-out and a sign-in again to the same account meanwhile), so a later read could close the new dialog over unsaved codes. A `mounted` ref now keeps such a reply from releasing anything; the live set-up still releases on a confirm without codes, and the page clears the hold when the session leaves signed in. The hold cannot be left on while signed in: Cancel is ignored while the confirm is out, nothing else remounts the set-up then, and the dialog stays drawn while held. No test: the client gives up on a confirm after 15 seconds (`CONFIRM_TIMEOUT_MS`), shorter than a sign-out, a sign-in and a second set-up (several deliberately slow hashes) on the test machine, so a browser test would pass without the fix; the unit runner cannot load `.jsx`.
- This record's note on what closes the offer now includes a session read that confines the account (`main.jsx` clears the offer then); no code change. The `deferred-work.md` entry speaks only of the session ending and stays as it is.

Verification: typecheck passed; `npm test` 604 of 604; build passed; `two-step-required` chromium 18 of 18, then webkit-iphone 18 of 18, each run alone. Server tests not run (no server code changed).

## Follow-up: CodeRabbit round 3 (2026-12-06)

One new Minor thread on this record: record the stale-read case where the offer's codes are still valid. It holds (traced in `main.jsx`): `checkSession`'s generation rule retires a read only for a newer read, `sessionChanging()` or a change of kind, and the offer's set-up confirm does none of these; `applyChecked` then applies a same-account read whose `twoStepSetupRequired` differs, `confined` turns true, and the effect that clears the offer on confinement drops it with its codes. The note above now says so, and `deferred-work.md` has a separate entry. No code change this round, on the orchestrator's ruling.

