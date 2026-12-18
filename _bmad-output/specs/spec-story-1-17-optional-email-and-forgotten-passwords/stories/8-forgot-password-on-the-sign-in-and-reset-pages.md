---
title: 'Story 1.17, spec 8: "Forgot password" on the sign-in and reset pages'
type: 'feature'
created: '2026-12-17'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/wording.md'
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

- [ ] Tests first, run failing.
- [ ] The code above.
- [ ] Extend `tests/signin-client.test.mjs`.
- [ ] `npm run typecheck`, `npm test`, `npm run build`; `signin`, `session-in-place`, `reset-page` and `email` browser files in both projects, with axe and `expectSharedClasses` on the new view.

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
