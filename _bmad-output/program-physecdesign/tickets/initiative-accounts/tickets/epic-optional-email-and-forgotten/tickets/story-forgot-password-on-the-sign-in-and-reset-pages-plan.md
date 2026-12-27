---
ticket: 8
title: 'Story 1.17, spec 8: "Forgot password" on the sign-in and reset pages'
type: 'feature'
created: '2026-12-17'
status: 'done'
route: 'dispatch'
baseline_revision: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/wording.md'
---

> **Touches no secret, access rule or the gate: screens, wording and tests of screens only (a Sonnet implementer may build it, D-25). Owns criterion 13.**
> **Frozen 2026-12-17 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** The sign-in page has no way to start a reset.

**Approach:** A third view of the sign-in page, chosen by the session read's boolean, and one link on the reset page. Builds to D-11, D-16, D-22.

## Boundaries & Constraints

**Always:**
- The control is a link-styled button under the form, on the page and in the session-ended dialog. While a sign-in is in flight it does nothing.
- `readSession` in `src/admin/setupState.js` rebuilds the reply from named fields, so it must carry `passwordResetByEmail`. After a deliberate sign-out `main.jsx` (1299) makes the signed-out state with no read, so the value is then unknown.
- False: pressing the control shows the one line and sends nothing. True or unknown: the view with the email typed so far, its button, and "Back to sign in".
- After any `{}` the page shows the one reply; the email typed is not repeated in it. The form stays so that it can be sent again. `password_reset_email_off` shows the "without email" line.
- Focus moves in layout effects, as the second step's do: to the view's heading, the first wrong field, the reply, and back to the email field.
- The view has its own branch, before the second step's, which is drawn for any view that is not the password form. The request does not count for `onInFlight`: it changes no session.
- A reply that arrives after the person went back, signed in, signed out or closed the dialog changes nothing and moves no focus.
- Nothing about the request is kept in storage or the address.
- The refused reset page gains the link to `/`, styled as a text link, not a button.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Say or hint whether an email has an account, or that this one was over a limit.
- Change a server file. Submit the sign-in form, or drop the dialog's pending input.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Without email (13) | email off | the UX's line; no request | N/A |
| Forgot password to a new password (5) | real actions with the stand-in | the message's link opens the reset page with the new lead; a new password; sign-in asks for the two-step code | N/A |
| An email with no account (16) | the same actions | the same page text as for a known email, compared as text; the stand-in has nothing | N/A |
| A wrong email | empty; malformed | the field's line; nothing sent | N/A |
| No answer, 500, updating | answered by the test | the one failure line; the form usable | N/A |
| Sign out, then "Forgot password" | email on; from the page and from the dialog | the form, and the reply | N/A |
| Late reply | "Back to sign in" pressed first | nothing shown; focus stays | N/A |
| Email turned off meanwhile | the page open | the UX's line | password_reset_email_off |
| In the session-ended dialog | a page with pending input | the request works; after signing in the input is still there | N/A |
| Used link's page | an emailed link used twice | story 1.11's text and "Go to sign in" | reset_link_unusable |

## Code Map

`src/admin/SignInPage.jsx`, `src/admin/signInClient.js`, `src/admin/setupState.js` (`readSession`), `src/main.jsx` (237–275, 482–489, 733, 779, 1299), `src/admin/signin.css`, `src/admin/ResetPasswordPage.jsx` (`Refused`), `browser-tests/signin.spec.mjs` (163), `browser-tests/email.spec.mjs`.

## Tasks & Acceptance

- [x] Tests first, run failing.
- [x] The code above.
- [x] Extend `tests/signin-client.test.mjs`.
- [x] `npm run typecheck`, `npm test`, `npm run build`; `signin`, `session-in-place`, `reset-page` and `email` browser files in both projects, with axe and `expectSharedClasses` on the new view.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 3 (2026-12-17)

- `browser-tests/reset-page.spec.mjs` fakes the read for an emailed link. Show the whole way here with a real one: the message, its link, the page, the new password.

## Notes from build 5 (2026-12-17)

- The signed-out session reply now has `passwordResetByEmail`. `readSession` in `src/admin/setupState.js` does not carry it yet, and `isSessionReply` accepts the reply with or without it.
- The client mocks of the signed-out reply lack the field: `tests/signin-client.test.mjs`, `tests/acceptance-sessions.test.mjs`, `tests/acceptance-two-step.test.mjs`, and the browser specs `invitation.spec.mjs`, `session-in-place.spec.mjs` and `session-use.spec.mjs`. Add it where the page under test reads it.
- The request is `passwordForgot`, POST `/api/v1/password/forgot`, input `{ email }`, reply `{}`; it refuses `password_reset_email_off` (409) when email is not working.

## Notes from build 7 (2026-12-18)

- Put this build's browser tests that need email in `browser-tests/email.spec.mjs`: it is the only file that turns email on, its administrator and stand-in are made in `beforeAll`, its `afterEach` puts email off, and its requests count under address 12 of `test-addresses.mjs`.
- Email is on only on `signInServers(project)[1]`, which other files share. Turn it on with the file's `turnOn`, make it working with a test message, read messages with `standIn.messagesTo(recipient)`, and shape replies with `answer(recipient, { status, body, hang, hold })` and `release()`.
- Keep the file under 100 messages an hour for each project (about 6 after build 7) and "Forgot password" requests under 10 an hour for an address.
- Generated keys and secrets are never printed: compare as booleans, as `holdsKeyPart` does.

## Review Triage Log

Four reviewers, each on Opus 5.5 (`opus`) at medium effort: blind hunter (BH), edge case hunter (EC), verification gap (VG), and a reader for account and limit disclosure alone (DS). They reviewed the diff against `3a3a936`, this build's base. Verdicts are this session's, made after reading the code each finding cites.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| 1 | VG, BH, EC: the matrix row "Sign out, then Forgot password", email on, from the page and from the dialog, had no test; only a page sign-out against a server with email off (409) was run | medium | patch | Read the tests: nothing showed the reply after a sign-out, or a dialog sign-out. Tests added for both. |
| 2 | VG, BH: no dialog test with the signed-out read saying `false`; removing the prop in `main.jsx` left every test green | medium | patch | The one dialog test forces `true`, and unknown behaves like `true`. A test with `false` was added. |
| 3 | EC: a signed-out re-read whose `passwordResetByEmail` changed counts as unchanged (`sessionShownDiffers`, `main.jsx` 363 and 1623), so the open page keeps the old value | low | patch | `unchanged` compares only name, role and the set-up flag. One added comparison, with a test. |
| 4 | EC, BH: while the dialog's sign-out runs, "Forgot password" does nothing but does not look unavailable | low | patch | `aria-disabled` followed only `sending`. A direct correction. |
| 5 | BH: a late reply after a sign-out or a closed dialog is untested; only Back is | low | patch | The guard is there (`leaveForgotRequest`, `mounted`). A dialog test now signs out while the request is held. |
| 6 | DS, BH: the known/unknown comparison reads only `main`'s text and rests on the job's order | low | patch | No leak today (DS checked every channel), but the test was weaker than it could be. It now also compares both replies' status and body and the focused element. |
| 7 | BH: the refused page's test pins the link's whole `outerHTML` | low | patch | Any shared class added under standing rule 17 would break it with no behaviour change. Now tag, class and `href`. |
| 8 | BH: `.signin-status` repeats `.signin-alert`'s padding | low | patch | Merged into one selector. |
| 9 | BH: a namespace import beside the named import of the same module in `signin-client.test.mjs` | low | patch | Direct correction. |
| 10 | EC: in `ended` later signed-out reads are dropped, so the dialog keeps the value it opened with | low | reject | True (`main.jsx` 893), but the dialog lives only until a sign-in, a turn-off is still caught by the server's refusal, and the fix adds a branch to the session state machine. |
| 11 | BH: a server "off" reply is not remembered; after Back the control opens the view again | low | reject | The spec ties the control to the read; a second request just gets the same line. Adds state. |
| 12 | EC: "Send reset link" pressed while the dialog's sign-out runs sends the request | low | reject | The request changes no session; the sign-out still completes and drops the reply (`leaveForgotRequest`). Adds a guard for a rare press. |
| 13 | EC: Back then Send again leaves two requests in flight | low | reject | The person sent twice; the server counts both as it would any two. Aborting needs a controller per run. |
| 14 | EC: a Playwright retry repeats the test's emails | false | reject | `playwright.config.mjs` sets `retries: 0`. |
| 15 | BH: the page checks the email with `emailField`, stricter than the route's `signInEmailField` | false | reject | The matrix asks for the field's line on a malformed email with nothing sent; `emailField` is the accounts' rule, and the line is `wording.md`'s reused one. |
| 16 | BH: the spec has no build record and unticked tasks | false | reject | Written at step 5, as the workflow orders. |
| 17 | BH: the expired link's refused page is not tested | low | reject | The same `Refused` component draws all three; used and cancelled are tested. |
| 18 | BH: the failure line says "check the connection" for `updating` | false | reject | `wording.md` (D-16) gives one line for no answer or any other failure, so nothing tells a limit from a fault. |
| 19 | BH: the reply text and locators are repeated across three test files | low | reject | The tests state the wording literally on purpose, as the other spec files do. |
| 20 | DS: a limit refusal is not compared in the browser | false | reject | The server answers `{}` for a limit (`Installation.ts` 1250, 1257); the page never receives a different reply. Server tests cover it. |
| 21 | DS: a failed test's Playwright trace holds the generated password and the reset link | low | defer | Pre-existing pattern (`reset-page.spec.mjs`, build 7's key). Proposed for `deferred-work.md` in the report; not written here (the brief's rule). |

No account or limit disclosure was found on any channel (DS: text, roles, focus, timing the page adds, what is sent, storage, console).

## Build Record (2026-12-18)

- **Base:** `3a3a936` on `story/1.17`, branch `claude/story-1-17-build-8-c76c44`. The frontmatter's `baseline_commit` is the spec's own base; the review diff was taken against `3a3a936`. A step-03 subagent on `sonnet` (Sonnet 5.5, D-25) did the implementation and the review fixes, in one fix round. `sprint-status.yaml` and `deferred-work.md` were not changed (the brief's rule). No server or `shared/` file changed.
- **Tests first:** the new unit tests failed on the missing exports and the missing field in `readSession`; the new `signin.spec.mjs` tests failed (3 failed, 5 not run, the file is serial) at the missing control. The new `email.spec.mjs` tests were not run on the old code, to spare the stand-in's message count.
- **How the view is chosen:** `readSession` carries `passwordResetByEmail` only when it is a boolean. `false`: the control shows "Ask an administrator for a reset link." and sends nothing. `true` or absent (unknown, as after a deliberate sign-out, which reads nothing): the view. A signed-out re-read with a changed value now updates the page (`sessionShownDiffers`).
- **Late replies:** a run counter, moved on by Back, a sign-out and each new request, and the `mounted` guard drop a reply that arrives afterwards: nothing is shown and no focus moves.
- **Earlier tests changed:** `signin.spec.mjs` 163, `getByText(/forgot/i)` count 0 became the "Forgot password" button visible (the spec says the control now exists). `tests/shared-class-pairs.test.mjs`: the pinned count of tag-drawn headings in `SignInPage.jsx` went from 2 to 3, for the view's heading, which carries `ui-focus-target`. Elsewhere, only additions.
- **Matrix rows and tests:** without email: `signin` "Forgot password without email (criterion 13)" and `session-in-place` "…in the dialog with email off"; to a new password: `email` "Forgot password to a new password"; no account: `email` "An email with no account"; wrong email: `signin` "Forgot password view…"; no answer, 500, updating: `signin` "Failures"; sign out then Forgot: `signin` "After a deliberate sign-out with email on" and "…the value is unknown", `session-in-place` "…after the dialog's own sign-out"; late reply: `signin` "Late reply" and `session-in-place` "Late reply after the dialog's sign-out"; email off meanwhile: `signin` "Failures" (409); in the dialog: `session-in-place` "Forgot password in the session-ended dialog"; used link's page: `email` flow and `reset-page` "Refused pages (D-22)".
- **Checks (final tree):** `npm run typecheck` passed; `npm test` 1311 of 1311; `npm run build` passed. The four browser files together: chromium 116 of 116 (12.4 min), webkit-iphone 116 of 116 (10.5 min). `email.spec.mjs` alone twice more in each project: 13 of 13 each time (three runs per project in all). `npm run test:server` was not run: nothing it covers changed.

## Orchestrator's verdicts (2026-12-18; Claude, accepted on Kevin's instruction)

- An unknown value opens the view (after a deliberate sign-out, or a read with no field), so a server with email off costs one refused request before the without-email line shows: agreed, it is the spec's rule.
- Pressing "Forgot password" drops the typed password, and "Back to sign in" returns with the email kept and an empty password field: kept as built, so a password is not held while another view shows, as the second step does. Told to the product owner, who may ask for the password to be kept.
- The page checks the email with `emailField` before sending: agreed, the matrix asks for the field's line with nothing sent.
- Older mocks of the signed-out reply stay without the field and run as the unknown case; `invitation.spec.mjs` and `session-use.spec.mjs` were not run locally: accepted, CI runs the whole suite on the pull request.
- Finding 10, the open session-ended dialog keeps the value it opened with: rejection upheld. A turn-off is caught by the server's refusal and a turn-on by one request; no new branch in the session state machine.
- Findings 11 to 13 (an "off" reply not remembered after Back; Send pressed during the dialog's sign-out; two requests after Back and Send): rejections upheld. The server counts each request and the page drops every late reply.
- Finding 21, a failed test's trace holds the generated password and the reset link: deferred in `deferred-work.md`, with build 7's line on the test keys.
- `baseline_commit` stays the spec's own base, and `sprint-status.yaml` is unchanged until builds 9 and 10 are done: agreed.
- The new `email.spec.mjs` tests were not run on the old code, to spare messages: accepted; tests-first is shown by the unit tests and `signin.spec.mjs`.
- Not shown: email turned off while the page is open by a real change of the setting (the refusal was the test's own, and the real server's after a sign-out).
