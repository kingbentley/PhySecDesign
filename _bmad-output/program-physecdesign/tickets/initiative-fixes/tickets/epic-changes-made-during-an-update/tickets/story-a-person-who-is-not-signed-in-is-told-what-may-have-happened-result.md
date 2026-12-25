---
title: "A person who is not signed in is told what may have happened"
ticket: 2
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "530eca002e74b369779fd591cbfdf96dc651a665"
---

# A person who is not signed in is told what may have happened: result

Paths are under `site-studio/`. No server code changed. Do not merge without story 3 (epic, Notes).

## What each page now does

| Page | On `may_have_been_saved` | Sent again |
| --- | --- | --- |
| Sign-in, on the page and in the session-ended dialog | "The server was updating. Sign in again." The email is kept and the password cleared, as after any refusal | A normal sign-in |
| Second step, in both places | Back to the email and password with the same line, because the pending sign-in may be used up | A normal sign-in |
| Invitation | "Your account may already exist. Try signing in with the password you chose." and a Sign in link; the form stays | A used link gives the same line and link. A cancelled one is still told as cancelled |
| Invitation, answered `updating` | "Site Survey Design is updating. Try again in a moment."; the form and what was typed stay | The account is made |
| Set-up | "Your password may have been set. Try signing in with it." and a Sign in link; the form stays | "Set-up is already complete", with its link |
| Reset link | Its words for no answer: "The password may have been changed. Try signing in with the new one; if it does not work, ask an administrator for a new link." | A used link gives the same words and "Go to sign in". A cancelled one is still told as cancelled |
| Administrator recovery (page code unchanged) | Its words for no answer | "Your password may already have been changed with this code. ...", with Sign in |
| Password change in My account | Its words for no answer: "The change may have been made. If your current password no longer works, sign in with the new one." The account is read again | As before |
| Forgotten password | "Your request may have been received. If no message arrives in a few minutes, try again.", also after no answer or a fault | A normal request |
| Sign-out, in all three places, whatever the unconfirmed answer | "You may still be signed in. Sign out again."; Sign out stays | A confirmed answer signs out |

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-10 | `src/admin/signInClient.js:121`, `:157` | `browser-tests/signin.spec.mjs:307`; `second-step.spec.mjs:160`; `session-in-place.spec.mjs:598` (both steps in the dialog); `tests/signin-client.test.mjs:63`, `:153` | Pass: the line, nothing about the email, password or code, no session cookie, not treated as signed in |
| E01-REQ-10, same reply for a right and a wrong password | Server, story 1 | `server-tests/interrupted-routes.test.ts:165` | Not run again: no server change since story 1 |
| E01-REQ-11 | `src/admin/invitationClient.js:211`; `src/admin/InvitationPage.jsx:161` | `invitation.spec.mjs:604` (the account is really made, the second sending is really refused by the server, and the chosen password signs in), `:675`, `:693`; `tests/invitation-client.test.mjs:191`, `:196`; `server-tests/invitation-page-text.test.ts:132` | Pass |
| E01-REQ-12, set-up | `src/admin/setupClient.js:170`; `src/admin/SetupPage.jsx:136` | `setup.spec.mjs:242`; `server-tests/setup-client.test.ts:61` | Pass |
| E01-REQ-12, password change | `src/account/accountClient.js:308` | `account.spec.mjs:759`; `server-tests/account-page-text.test.ts:218` | Pass |
| E01-REQ-12, reset link | `src/admin/resetLinkClient.js:85`; `src/admin/ResetPasswordPage.jsx:98` | `reset-page.spec.mjs:501` (really used, then really refused, and the new password signs in), `:535`, `:553`; `tests/reset-link-client.test.mjs:122` | Pass |
| E01-REQ-12, administrator recovery | `src/admin/adminRecoveryClient.js:132` (unchanged) | `recover.spec.mjs:544`; `tests/admin-recovery-client.test.mjs` ("busy and updating are general lines") | Pass |
| E01-REQ-21 | `src/AccountMenu.jsx:18`, used at `:242`, `src/admin/SignInPage.jsx:466` and `src/account/TwoStepRequiredDialog.jsx:185` | `signin.spec.mjs:281`; `session-in-place.spec.mjs:639`; `two-step-required.spec.mjs:320`: each answered `may_have_been_saved`, `updating` and not at all; `pending-input.spec.mjs` for the text | Pass |
| E01-REQ-22 | `src/admin/signInClient.js:287`, `:306`; `src/admin/SignInPage.jsx:534` | `signin.spec.mjs:771` (an address with an account and one without); `tests/signin-client.test.mjs`, "Forgot password" | Pass |
| E01-REQ-23 | `src/admin/invitationClient.js:226`; `src/admin/InvitationPage.jsx:160` | `invitation.spec.mjs:647`; `tests/invitation-client.test.mjs:204` | Pass |
| E01-REQ-09, on these pages | No page sends again by itself | Every test above but the mapping ones, through `browser-tests/answer-in-turn.mjs`: requests counted after each answer, and again half a second after the tab is shown again | Pass |
| INV-2, on these pages | As above | `invitation.spec.mjs:693`, `reset-page.spec.mjs:553`: after answers that settled the send, a used link is told as before | Pass |

### Faults put in and taken out again

| Fault | Tests that failed |
| --- | --- |
| A: each new outcome removed, the old sign-out text put back | 14 of the 15 browser tests then written (all but `reset-page.spec.mjs:535`); 7 client tests, and those of set-up and the password change |
| B: the pages forget an unsettled send; the second step stays on the code | The seven browser tests of a second sending or the second step; 5 client tests, and the invitation request's |
| C: an unsettled request sent again by itself | All 15 browser tests then written |
| D: every earlier send taken as unsettled | `invitation.spec.mjs:693` and `reset-page.spec.mjs:553` |

### Commands

| Command | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm test` | 1,713 passed |
| `npm run build` | Pass |
| `vitest` on `invitation-page-text`, `setup-client` and `account-page-text` | 51 passed |
| `npm run test:browser:built -- signin invitation setup reset-page recover second-step session-in-place two-step-required account pending-input --project=chromium` | 315 passed, 0 failed, 43.9 min. After it only two comments in `src` were rewrapped |

The built app was also opened at 1280 px and 375 px with every reply above, and the pictures looked at: each line reads as written, no page scrolls sideways, there is no page error, and focus is on the message (in the account menu and the two-step-required dialog it stays on Sign out, as before, with `role="alert"`).

Existing tests changed because the contract did: the sign-out text (four files), and the forgotten password's failures, where no answer and a fault moved from "could not send" to "may have been received".

## Rulings

- Ruling: a page that already has words for no answer with this meaning keeps them for this reply: the reset link, administrator recovery and the password change. The last is not named in the ticket, but it says that the change may have been made and to sign in with the new password - the epic's rule on wording - low cost if wrong: one line.
- Ruling: forgotten password says "may have been received" after no answer, a 5xx that is not a known refusal, and a success of the wrong shape. "We could not send that request" stays only for a refusal that says nothing was received - the request may have arrived - a person who is offline is no longer told to check the connection.
- Ruling: the way to sign in on the reset page shows only when the link is sent again, as on the recovery page - what a page shows after no answer must not change.
- Ruling: busy, updating and a refused field do not settle an earlier unsettled send, as on the recovery page - they change nothing.
- Ruling: set-up sent again keeps "Set-up is already complete" - it is true, and it offers the app.
- Ruling: `updating` on an invitation is shown as busy is, without a Try again button inside the message - the form's own button sends it.
- Ruling: `accepted-limits.md`, story 1.4 row 3 ("no hint to sign in"), is closed, because this story removes it, and its counts are corrected.

New wording beyond the epic's: none. The links reuse "Sign in" and "Go to sign in".

## Review

Medium, two independent reviewers (source with its callers and the server's replies; tests), both asked for on `opus` at medium effort. Both reported Opus 5.6; neither could tell its effort. Coverage matched the assignments.

| Finding | Outcome |
| --- | --- |
| Medium: no test showed that a link refused after settled answers is still told as "no longer works" (the source was right) | Fixed: `invitation.spec.mjs:693`, `reset-page.spec.mjs:553`; both fail under fault D |
| Low: `accepted-limits.md` counts not lowered with the closed row | Fixed |

No finding was rejected. The fixes were not reviewed again.

## Not verified

- WebKit, Firefox and the other browser files: left to CI.
- A real update stopping a request while a page waits. The pages were given the server's reply by the tests; story 1 proves when the server sends it.

## Leftover notes

- An invitation or reset link opened again in a new page after its first send used it up still says "no longer works". The new page cannot know of the earlier send, and the words say that the link may have been used.
- If the browser is signed in as someone else and the accept was not saved, the invitation's Sign in link opens that person's app. The page says who is signed in. When the accept was saved, the server has ended that session and the link shows sign-in.
- Sign-in and set-up still say "The server could not be reached" after no answer, and set-up says "could not be completed" after a fault, though the change may have been made. Trying again is safe on both. Left as the ticket's "Must not change" asks.
- After no answer, the reset and recovery pages say to try signing in but give the link only after a second sending.
- "Sign out everywhere else" and the name change in My account still show the general text for the new reply: story 3.

## Verdicts on the leftover notes (orchestrator, 2026-12-24)

The orchestrator read the whole source diff and found no fault. Rulings below are Claude's.

| Note | Verdict |
| --- | --- |
| A used link opened in a new page says "no longer works" | Accepted: it is true, and its words say that the link may have been used. Recorded in `accepted-limits.md`, story 1.4 row 3 |
| The invitation's Sign in link when someone else is signed in and nothing was saved | Accepted: the page names who is signed in, and nothing is changed |
| Sign-in and set-up after no answer, and set-up after a fault | Accepted: sending again is safe, and set-up then says that it is already complete |
| The reset and recovery pages give the link only on the second sending | Accepted: the words already say to sign in |
| "Sign out everywhere else" and the name change | Story 3 of this epic |
