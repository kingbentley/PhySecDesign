---
title: 'Story 1.19: pull request 39, review round 1'
type: 'bugfix'
created: '2026-12-22'
status: 'done'
route: 'oneshot'
baseline_commit: '8633447'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Pull request 39's first round left one failed browser test in CI (run 51253783206), 11 minor CodeRabbit findings and 36 Codacy issues.

**Approach:** Find the CI failure's cause and fix it. Judge every finding against the code under the product owner's rulings of 2026-12-22, fix the real ones in one commit, and give a reason for the rest.

- **CI:** the cause, not a rerun; the test shown stable in `webkit-iphone`.
- **Token in step errors:** browser tests send a token without Playwright's own request, cookie-free, with the same assertions; no failure text can hold it.
- **`settingTokenJob`:** when setting the alarm fails after the change was made, the caller still gets the result; an event without any secret is logged, and the next token operation sets the alarm again. A server test.
- **Required fields:** `required` on Name, "Expires after this many days", "Your current password" and Settings' longest lifetime, behaviour unchanged, with tests.
- **Stylesheets:** a theme token where one's role fits, else the literal stays, with the reason. The look does not change.
- **Style capture:** one fresh run in `chromium`; the counts of states 21 and 41 change only if that makes them pass.
- **Codacy:** the real ones without a change of behaviour; the false ones are listed with a reason. No suppression, no configuration.
- **Out, by ruling:** the backward clock step in `tokenOperations.ts` (story 2.1); the origin of a 429 in the run on Cloudflare (build 13's accepted limit); any new readable sentence; pushing, and anything on GitHub.

</frozen-after-approval>

## Implementation Notes

- **Workflow:** `bmad-build`, one-shot route; `bmad-quick-dev` is not installed.
- **CI, the test and not the page:** the test loses one save with `page.route(…, { times: 1 })`, then at once registers a held settings read. When the page's last route is removed after its use, Playwright 1.63 turns interception off in the background, and a route registered meanwhile is silently lost. The Reload then reaches the real server, which answers the settings, so the refusal never shows. In a tight loop the second route was lost 149 of 150 times in both browsers, and never while another route stayed. The old test with the same tight timing failed 10 of 10 times in `webkit-iphone` with CI's own error; with the fix it passed 10 of 10, and the test as it stands 20 of 20. CI's screenshot was not looked at.
- **`routeOnce`** (`browser-tests/route-once.mjs`) answers once and stays registered. It replaces every `{ times: 1 }` in the browser tests. The test of the failure also checks that its own answer, not the server's, met the Reload.
- **`askWithToken`** (`browser-tests/token-request.mjs`) sends a token with Node's `https`, without cookies. It replaces three local helpers, the one in `user-tokens.spec.mjs` included, which the review had not named. With a made-up value and a reset connection, Playwright's own request left the value in the HTML report although the test caught the error; the helper left it nowhere.
- **`settingTokenJob`:** the claim holds in the real runtime. The change is stored, then a fault in setting the due time reached the caller as `internal_error`: a new token's value was lost, and a used reset link read as failed. `TokenJob.setDueOrLog` logs `access_token_due_failed` and the result is answered. Of the 11 new tests, 10 failed before the fix.
- **Required fields:** as `NewPasswordForm.jsx` does it, `required` under the form's `noValidate`. Chromium still exposes an empty required field as not invalid (measured on a bare page).
- **Stylesheets:** `settings.css` lost two `color` declarations that repeated what the page passes down. Everything else named stays, under story 1.20's rulings D-4 and D-5 and `token-map.md` section 5: 15 px has no token, 16 px stays literal outside phone fields, 44 px takes `--target-field` only inside a `max-width` query, checkboxes keep 20 and 24 px, and `z-index:1` is local stacking. The legend's weight and the copy status's colours and weight have no shared class (`class-map.md` section 7).
- **Style capture, not changed:** states 21, 22 and 41 have 2 / 2 `app-address` fields where 1 / 1 is expected; state 42 and every other count matched. State 21 also stops earlier, at line 1519, where `.settings-key-state` now matches two elements. New counts alone would not make it pass, so by the ruling the file stays as it is.
- **Codacy:** 13 issues fixed, 23 false. The reasons are in the round's report to the orchestrator.
- **Checks on the final tree (Windows):** `typecheck`, `build` and `smoke:selfhost` passed; `npm test` 1696 of 1696; `test:server` 113 files, 2450 passed, 6 skipped; the eleven affected browser files, `webkit-iphone` 232 passed and 18 skipped, `chromium` 250 passed. In `chromium` the local test server ended once, refused a write to Wrangler's own registry file outside the repository; the two files it cut short passed whole in a second run.

## Review Triage Log

One pass, the route's only layer (blind hunter), on Opus 5.6 at high effort. The patches made after it were tested, not reviewed again.

- 1 One `{ times: 1 }` left in `user-tokens.spec.mjs`: no fault, since another route stays there; patched all the same, so that none is left.
- 2 `wakingAfter` and the forgotten-password request can lose a result to the email job's wake-up in the same way: real by reading, older than this story, outside the round. Left as a follow-up.
- 3 Nothing but the next token operation sets a due time that was never stored: that is the ruling. Low, patched: `tokenJob.ts` now names what waits for it, the activity entry and the deletion.
- 4 Only two operations are tested with a fault: low, rejected. All seven go through the one wrapper, and each is tested to set the due time.
- 5 No fault with an older due time already set: low, rejected. The wrapper catches whatever `setDue` throws, and an older due time runs the job, which sets the next.
- 6 `required` may make an empty field read as invalid: false in Chromium, measured. Not measured in WebKit or with a screen reader.
- 7 Other fields that may not be empty are not marked required: true, older; the ruling names four fields. A question for the product owner.
- 8 No comment beside `required` in Settings: low, patched.
- 9 A session cookie sent by Playwright's request can reach the report in the same way: true, older, throwaway accounts on a test server. Left as a follow-up.
- 10 `askWithToken` hid the reply's status: low, patched. The error now names the status, or that there was no reply.
- 11 `user-tokens.spec.mjs` did not check the refusal's code: low, patched.
- 12 `used()` is not checked everywhere: low, rejected. The route can no longer be lost, and those tests look for what the answer causes.
- 13 Nothing stops `{ times: 1 }` coming back: low, rejected. It would need a check of its own; the reason stands in `route-once.mjs`.
- 14 The server test's helper is like `linesOf`, and its storage stand-in has no `deleteAlarm`: low, rejected. `linesOf` gives no result back, and a due time always exists in those tests, so nothing is deleted.

## The orchestrator's verdicts (2026-12-23)

Checked by reading the session's report and the whole diff of the product, the two new test helpers and the server; a scan for token-shaped text found none. No check was run again: the merged tree is the tree the session tested.

- The lost test route, the token out of test reports, `settingTokenJob`, the four required fields, the two colours in `settings.css` and the 13 Codacy issues: accepted as fixed.
- The three findings on literal sizes and layers, and the rest of `settings.css`: accepted as not changed, for the reasons given (story 1.20's ruling D-5 and story 1.21's class map).
- The 23 Codacy issues left: accepted as false, for the reasons listed. No suppression and no setting was added.
- Question 1, the other fields that may not be empty: not in this pull request. Deferred as one accessibility item over all forms, to be entered in `deferred-work.md` when the story is closed. (Claude, accepted on the product owner's instruction, 2026-12-23.)
- Question 2, the email job's wake-up after a stored change: older than this story and found by reading only. Deferred, to be entered in `deferred-work.md` when the story is closed, with the same fix as `settingTokenJob`. (Claude, accepted on the product owner's instruction, 2026-12-23.)
- The session cookie sent through Playwright's request in `access-tokens.spec.mjs`: throwaway accounts on a local test server. Deferred to the next story that changes that file.
- `server/auth/session.ts:109`: left; Codacy does not list it and the pattern is built from constants.
- The style capture, states 21, 22 and 41: stays deferred, as ruled; the session's recipe is kept with that item.
- Not verified by anyone: CI and the bots on this commit, a real storage failure on Cloudflare, and `required` with a screen reader.
