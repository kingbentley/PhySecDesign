---
ticket: 4
title: "Story 1.11, spec 4: The reset page and the sign-in notice"
type: 'feature'
created: '2026-12-04'
status: 'done'
route: 'dispatch'
baseline_revision: 'ab71555'
story_key: '1-11-administration-reset-links-and-two-step-control'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md'
---

> Builds to D-6 (page), D-7 and D-8 (page) as ruled. Needs spec 3. Owns criteria 2 and 6; supports 5, 14 and 16. **Frozen 2026-12-04 on the rulings (all option (a)); ready for `bmad-build`.** Kevin's decisions built here: D-6.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A reset link has no page, and the notice the server answers is shown nowhere.

**Approach:** `/reset` beside `/invite`, sharing its address clearing (D-7); the sign-in page passes the reply's `passwordReset` to the page reached after sign-in, which shows it once (D-6). Covers CAP-2's page part and CAP-3.

## Boundaries & Constraints

**Always:**
- `src/admin/invitationAddress.js` handles `/reset` and `/reset/` as it does `/invite`, dropping any query string too: secret kept in memory, `history.replaceState` before rendering, reload on `hashchange`; a `resetSecret()` beside `invitationSecret()`; still imported first in `main.jsx`. Its unit test covers both addresses.
- New `src/admin/ResetPasswordPage.jsx` and `resetLinkClient.js` (`postJson` with the app header; read 10 s, use 30 s timeouts): views reading, form, success, refused (`reset_link_unusable`, `reset_link_cancelled`: the message's first sentence as heading, the rest below), reopen (no secret), cannot-check / updating / busy (the reset texts in `wording.md`). The form: lead with issuer, email and installation; "New password" with story 1.4's live rule list (`invitationRules.js`), "New password again", hidden username (the email) for password managers; field checks before sending; Set password. Success shows the line and a Sign in link to `/`. No answer to the use shows `wording.md`'s line. Tab title per `wording.md`. Focus moves are layout effects.
- `main.jsx` renders the page at `/reset` before the session read, as `/invite`; every reload guard that skips `/invite` skips `/reset`.
- `signInClient.js` returns `passwordReset` from the sign-in or second-step reply; `SignInPage.jsx` passes it to `onSignedIn`, on the sign-in page and inside the session-ended dialog (`signedInAgain`, review E2); `main.jsx` keeps it in memory and the page reached shows the notice once as a status with Dismiss, focus unchanged; it is gone after Dismiss, a reload or the next page. Spec 7 adds the order with the offer and the dialog (D-6).
- axe on the reset page's form, success and refused views, and on the notice.

**Ask First:** storing the notice in `sessionStorage` or anywhere beyond memory.

**Never:** server files; the invitation page's views other than shared imports.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Open | a link issued through the routes | address bar `/reset` with no hash; the lead names issuer, email, installation; response header `Referrer-Policy: no-referrer` | N/A |
| Set | a valid password twice | success line; Sign in link; the old password then fails, the new one signs in | N/A |
| Notice | sign in after the use | the notice with the issuer's name and date; Dismiss removes it; signing out and in again shows none | N/A |
| Notice, second step | account with two-step | the notice after the code is accepted | N/A |
| Field checks | short; equal to the email; not matching | the field's line, nothing sent | N/A |
| Used | the link opened again | `reset_link_unusable`'s heading and text | N/A |
| Cancelled | a link cancelled through the route | `reset_link_cancelled`'s heading and text | N/A |
| No secret | `/reset` without hash | the reopen line | N/A |
| No answer | use request aborted | the no-answer line; the form stays | N/A |
| Busy | `signin_busy` (intercepted) | the invitation page's busy text | N/A |
| Notice in place | link used while a second tab is open; sign in from that tab's session-ended dialog | the notice on the page the dialog returns to | N/A |
| Notice, recovery code | sign in with a recovery code after the use | the notice | N/A |
| Query | `/reset?x=1#‹secret›` and a hash change after load | address cleared before rendering; reload on change (unit test, also for `/invite`) | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/invitationAddress.js` 11–29; `src/main.jsx` 4, 94, 663, 736, 858, 1106, 1270, 1287, 1338–1354; `src/admin/InvitationPage.jsx` 60–159 (views to mirror); `invitationRules.js` 17–89; `invitationClient.js` 128–197; `SignInPage.jsx` 272, 280, 522.
- Tests: `tests/invitation-address.test.mjs`; new `tests/reset-link-client.test.mjs`; new `browser-tests/reset-page.spec.mjs` (real accounts on `signInServers(project)[1]`; links issued through `accountResetLink`); `test-addresses.mjs` if it makes refused sign-ins.
- `src/admin/signInClient.js`, `tests/signin-client.test.mjs`; `src/main.jsx` `signedInAgain` (276, 1368).

## Tasks & Acceptance

**Execution:**
- [ ] Unit and browser tests first.
- [ ] Address module, page and client, `main.jsx` branch and guards, the notice.

**Acceptance Criteria:**
- Criterion 2: → "Open" (address bar, header). Criterion 6: → "Notice", "Notice, second step".
- Supporting 5: → "Set". Supporting 14: → "Used". Supporting 16: → "Cancelled".

**Deliberate breakages:** the address not cleared at `/reset`; the notice shown again after Dismiss and sign-in.

## Verification

`npm run typecheck`, `npm test`, `npm run build`, and `browser-tests/reset-page.spec.mjs` plus `invitation.spec.mjs` in Chromium and WebKit iPhone, alone on the machine.

## Done looks like

The matrix passes in both projects with axe clean; the invitation page's tests pass unchanged.
