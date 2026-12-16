---
title: "Story 1.16, spec 4: The invitation path and open pages under the setting"
type: 'feature'
created: '2026-12-14'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2efc27f'
story_key: '1-16-require-two-step-verification-for-everyone'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-16-require-two-step-verification-for-everyone/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-16-require-two-step-verification-for-everyone/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-16-require-two-step-verification-for-everyone/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-16-require-two-step-verification-for-everyone/brownfield.md'
---

> **Implementer: screens and tests of screens only (the page's flow after the server has decided); touches no secret, access rule or gate — Sonnet-eligible.** Builds to D-4 (page), D-8, D-9 (page), D-14, D-15. Needs spec 3. Owns criterion 4; supports 2, 3, 12. Changes no server file. **Frozen 2026-12-14 on the rulings (all option (a)); boundaries and matrix corrected 2026-12-16 on rulings 1 to 4 below; ready for `bmad-build`.**

## Intent

**Problem:** After accepting an invitation under the setting the page offers "Skip for now"; the offer's own set-up can lose its codes when confinement arrives (deferred row 1050); nothing shows the whole flow in a browser.

**Approach:** A required account goes from acceptance straight to the app's set-up-only dialog; the offer's set-up holds confinement; one browser file shows every way in.

## Boundaries & Constraints

**Always:**
- `InvitationPage.jsx` `accepted()`: the `required` test comes before the existing `available && !enabled` test; when the state read answers `required: true`, or fails, `location.replace('/')` (no offer; the app's session read decides); otherwise as today (reviews R1-10, R3-8). At `/` the landing's projects read is refused under the dialog and `landingOwed` redoes it once the person is released.
- `main.jsx` and `TwoStepOffer.jsx` (row 1050, D-15): the offer's set-up takes its own hold, separate from `setupHeld`, from "Set up two-step verification" to the recovery codes' closing button; while held, `setupShown` does not draw the set-up-only dialog and the effect at ~1340 does nothing; the closing button reads the session (`setupCheck`, as `TwoStepRequiredDialog`'s `done()`) and the hold is released when that read answers. No change to `main.jsx`'s session handling beyond this hold and rulings 1 to 3.
- Rulings of 2026-12-16 (Claude, accepted on Kevin's instruction; `.memlog.md`). Since build 2 a confirm that completes owed set-up gives the session a new cookie (D-19):
  1. **Tell the other tabs.** When such a confirm has answered with the codes, the page posts the existing `session-changed` message, as the other actions that rotate the session do, so another tab of the same browser reads its session again instead of showing the session-ended dialog for a read sent on the old cookie.
  2. **Protect every set-up.** My account's set-up and the offer's set-up retire session reads in flight the way `TwoStepRequiredDialog.jsx` does since build 2, because the requirement can be turned on while one of them is under way and the confirm then changes the cookie.
  3. **Reads during the confirm.** A session read sent while a confirm is in flight, and answered before the confirm's reply settles, must not replace the set-up or its one-time recovery codes, in any of the three places set-up runs. Hold or discard such reads while the confirm is in flight, and read the session again afterwards. A session that really ended must still reach the session-ended dialog once the confirm has settled without success.
  4. **Wrong row.** The row "Set up, then free" is corrected below: only a session in another browser ends.
- One mechanism serves the three set-up places (the dialog, My account, the offer); state and rules reach shared components through props.
- Browser triggers for a session read: dispatch `visibilitychange` and `focus` events as `two-step-required.spec.mjs` (~204, 210) does; never rely on window focus (unreliable in WebKit).
- Extends `browser-tests/two-step-everyone.spec.mjs` (created by spec 3; D-14's guards and restore). `expectSharedClasses` on the dialog and the invitation page. Never hold a script or stylesheet request the page asks for before `load`.

**Ask First:** a set-up step on the invitation page (D-8 (b)); any change to `TwoStepRequiredDialog.jsx`'s wording.

**Never:** show "Skip for now" to a required account; change `playwright.config.mjs` or `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Invitation (criterion 4) | setting on; accept | the app opens with the set-up-only dialog; no "Skip for now"; Sign out works | N/A |
| Sign-in (supports 2) | setting on; account without two-step signs in | the dialog before any page content can be used | N/A |
| Open page, other tab (supports 3) | B's page open; administrator turns it on in another context; B clicks a gated action | the action is not saved; the dialog opens; pending input stays | two_step_setup_required |
| Set up, then free | B completes set-up in the dialog | dialog closes; the page works; B's other tab of the same browser shares the new cookie and keeps working; only B's session in another browser (or another request context) ends and meets the session-ended dialog (D-19, ruling 4) | N/A |
| Turning off (supports 12) | B confined; setting turned off; B's tab regains focus | the dialog closes at that session read | N/A |
| Row 1050 | the offer's set-up under way after a sign-in; the setting turned on before the code is confirmed | the recovery codes stay shown until their closing button; then the read decides (no dialog: two-step is on) | N/A |
| Not required | setting off; accept | story 1.5's offer, as today | N/A |
| Key missing or mismatched | setting on; accept | the app with the dialog, whose start shows the key's refusal; Sign out works (limit 1) | deployment_key_missing / deployment_key_mismatch |
| State read fails | setting on; the read refused or lost (`page.route` on the state read, not a held script) | the page goes to `/`; the dialog opens | N/A |
| Offer hold from the QR step | setting turned on while the offer's set-up shows its QR step | the offer stays; the confirm succeeds with the scanned code; no new set-up replaces it | N/A |
| Other tab told (ruling 1) | B completes owed set-up in one tab; another tab of that browser has a session read in flight on the old cookie | the first tab posts `session-changed` once, when the codes arrive; the other tab reads again and shows no session-ended dialog | a refused confirm, or one with no answer, posts nothing |
| Read across the confirm (ruling 2) | the requirement turned on during My account's or the offer's set-up; a session read sent before the confirm is answered signed out, on the old cookie, after it | the recovery codes stay shown; the page goes on signed in | N/A |
| Read during the confirm (ruling 3) | dialog, My account and offer: a session read sent while the confirm is in flight is answered signed out before the confirm's reply | the set-up stays, then its codes; the session is read again after the confirm settles | N/A |
| Session really ended (ruling 3) | the session ends while the confirm is in flight, and the confirm settles without success | the session-ended dialog opens | not_signed_in, or no answer |

## Code Map

- `src/admin/InvitationPage.jsx` 251–262; `src/main.jsx` 546–560, 1280–1345; `src/account/TwoStepOffer.jsx`; `src/account/TwoStepRequiredDialog.jsx` 99–140 (the hold pattern); `browser-tests/two-step-required.spec.mjs`, `two-step-helpers.mjs`, `invite-helpers.mjs`, `test-addresses.mjs`, `invitation.spec.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] Browser cases first, run failing; then the two page changes.
- [ ] `npm run typecheck`, `npm test`, `npm run build`; `two-step-everyone`, `two-step-required`, `two-step`, `invitation` and `session-use` browser files in both projects, alone on the machine.

**Acceptance Criteria:** every matrix row in both projects; the existing cases of `two-step-required.spec.mjs` pass, and new cases may be added to it or to `session-use.spec.mjs`.
