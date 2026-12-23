---
ticket: 7
title: "Story 1.11, spec 7: Set-up-only sessions and the offer"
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
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/deferred-intake.md'
---

> Builds to D-14 (page), D-16 (page), D-17 and D-18 (page) as ruled. Needs spec 6. Owns criteria 8 and 11; supports 19. Takes deferred row R19 in part. **Frozen 2026-12-04 on the rulings (all option (a)); ready for `bmad-build`.** Kevin's decision built here: D-6 (the order with the notice).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The page neither confines a session that must set up two-step nor offers set-up after a reset, and My account does not say why Turn off is refused.

**Approach:** A modal dialog over any signed-in page (D-17) driven by the session read's `twoStepSetupRequired` and the `two_step_setup_required` refusal; the reply's `offerTwoStep` shows story 1.5's offer once (D-14). Covers CAP-4's offer and CAP-5's page part.

## Boundaries & Constraints

**Always:**
- New `src/account/TwoStepRequiredDialog.jsx`: modal (`aria-modal`), heading and lead per `wording.md`, story 1.5's `TwoStepSetup` steps, Sign out (story 1.6's sign-out flow, its pending-input warning included). No other close. Focus to the heading on open (layout effect), trapped inside. The page reads the session after the recovery codes are saved, on `two_step_already_on`, and on window focus or `visibilitychange`; on `twoStepSetupRequired: false` the dialog closes and focus goes to the page's main heading. A set-up refused `two_step_setup_expired` restarts at step 1. My account or another open dialog closes when it opens.
- `main.jsx`: the dialog opens over `Signed`'s page when the session read says so; a new `src/twoStepRequired.js` exports one function that raises a window event for a `two_step_setup_required` refusal, which `main.jsx` turns into one session read (no re-send of the refused request; the request's own line shows "Not saved: ‹message›" where it has one). Reads have **no shared helper** (found 2026-12-04): each read client calls its `fetcher` itself. So the function is called from `src/admin/postJson.js` (`postJson`, every write but one) and from each signed-in client that fetches outside it: `src/admin/usersClient.js` `getJson` (152; `readUsers`, `readDetail`), `src/projects/projectsClient.js` `readProjects` (128), `readProject` (227) and `createProject` (161, which posts without `postJson`), and `src/account/accountClient.js` `readAccount` (249). Not needed in `src/account/twoStepClient.js` (its routes are allowed), `src/admin/setupState.js` `readSession` (public), `src/sessionUse.js` (allowed), or the sign-in, invitation and reset clients (public). Each call adds one line after the refusal is parsed; no client's outcomes change. Not at `/invite` or `/reset`. The session-ended dialog takes precedence.
- The offer: `signInClient.js` returns `offerTwoStep`; `SignInPage.jsx` passes it to `onSignedIn` on both paths (sign-in page and the session-ended dialog's `signedInAgain`); `main.jsx` shows the offer before the page. The offer moves out of `InvitationPage.jsx` into new `src/account/TwoStepOffer.jsx`, exported, with an `onContinue` callback and no `location.replace`; the invitation page uses it with `onContinue` doing what it did. Skip continues to the page; when the session read says set-up is required, the dialog shows instead. Order (D-6): offer or dialog first, then spec 4's notice on the page reached.
- `MyAccount.jsx` two-step section: "Required by an administrator." while `twoStepState` answers `required: true` (spec 3), and the "Required but not set up" chip when also off; `two_step_required` shown by the Turn off form.
- Deferred R19 (part): one browser test of two-step set-up showing `access_changed`'s own message when its session read cannot be checked.
- axe on the dialog (each step) and on My account's required section.

**Ask First:** letting the dialog be closed.

**Never:** server files; story 1.5's set-up steps' text or order.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Required at sign-in | account required and not set up (through the routes) | sign-in lands with the dialog open over the projects page; nothing else reachable | N/A |
| Required while open | a session on the projects page with text typed in Create project; then required | the next request shows the dialog; after set-up the dialog closes and the typed text is still there | N/A |
| Set up | the steps completed in the dialog | dialog closes; the next request works; the account's chip On in Users | N/A |
| Sign out | Sign out in the dialog | signed out | N/A |
| Offer | two-step reset from the detail; the person signs in | "Protect your account"; Skip reaches the projects page; next sign-in no offer | N/A |
| Offer, required | reset and required | the dialog, no offer | N/A |
| Turn off required | My account, Turn off | "Required by an administrator." and the refusal by the form | `two_step_required` |
| Unchecked read (R19) | set-up refused `access_changed`, session read failing (intercepted) | `access_changed`'s message | N/A |
| Elsewhere | set-up completed in a second tab | the first tab's dialog closes on focus | N/A |
| Removed | the requirement removed by an administrator | the dialog closes on focus | N/A |
| Reset mid-set-up | two-step reset while the dialog is at step 2 | restarts at step 1 | N/A |
| Over My account | a refusal while My account is open | My account closes; the dialog opens; axe | N/A |
| In place | a confined tab signs in from the session-ended dialog | the dialog opens after it | N/A |
| Notice and offer | password reset then two-step reset; sign in | offer first, then the notice on the page | N/A |
| Invitation offer | accept an invitation | the extracted offer behaves as before | N/A |

</frozen-after-approval>

## Code Map

- `src/main.jsx` `Signed` 390–455, `signedInFromPage` 1106, 1354, the session-ended dialog; `src/admin/SignInPage.jsx` 272, 280, 522; `src/admin/InvitationPage.jsx` `Offer` 116; `src/account/TwoStepSetup.jsx` 211; `src/account/MyAccount.jsx` 540, 606, 965; `src/account/twoStepClient.js`.
- Tests: new `browser-tests/two-step-required.spec.mjs` (accounts on `signInServers(project)[1]`, codes through `two-step-helpers.mjs`); `test-addresses.mjs` if it makes refused sign-ins.
- new `src/twoStepRequired.js`; `src/admin/postJson.js` 44; `src/admin/usersClient.js` `getJson` 152; `src/projects/projectsClient.js` 128, 161, 227; `src/account/accountClient.js` 249; their unit tests (`tests/users-client.test.mjs`, the projects, account and post-json client tests) for the event; `src/admin/signInClient.js`; new `src/account/TwoStepOffer.jsx`; `src/admin/InvitationPage.jsx` (`Offer` 116 replaced by the import); `browser-tests/invitation.spec.mjs` (run, unchanged).

## Tasks & Acceptance

**Execution:**
- [ ] Browser tests first.
- [ ] Dialog, session-read wiring, the shared refusal helper, the offer, My account line.

**Acceptance Criteria:**
- Criterion 8: → "Offer". Criterion 11: → "Required at sign-in", "Required while open", "Set up".
- Supporting 19: → "Turn off required". Deferred R19: → "Unchecked read".

**Deliberate breakages:** the dialog closable by Escape; the offer shown at every sign-in.

## Verification

`npm run typecheck`, `npm test`, `npm run build`, and `two-step-required.spec.mjs`, `two-step.spec.mjs`, `second-step.spec.mjs`, `signin.spec.mjs` in Chromium and WebKit iPhone, alone on the machine.

## Done looks like

The matrix passes in both projects with axe clean; story 1.5's and 1.6's browser tests pass unchanged.
