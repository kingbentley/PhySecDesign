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

> **Implementer: screens and tests of screens only (the page's flow after the server has decided); touches no secret, access rule or gate — Sonnet-eligible.** Builds to D-4 (page), D-8, D-9 (page), D-14, D-15. Needs spec 3. Owns criterion 4; supports 2, 3, 12. Changes no server file. **Frozen 2026-12-14 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** After accepting an invitation under the setting the page offers "Skip for now"; the offer's own set-up can lose its codes when confinement arrives (deferred row 1050); nothing shows the whole flow in a browser.

**Approach:** A required account goes from acceptance straight to the app's set-up-only dialog; the offer's set-up holds confinement; one browser file shows every way in.

## Boundaries & Constraints

**Always:**
- `InvitationPage.jsx` `accepted()`: the `required` test comes before the existing `available && !enabled` test; when the state read answers `required: true`, or fails, `location.replace('/')` (no offer; the app's session read decides); otherwise as today (reviews R1-10, R3-8). At `/` the landing's projects read is refused under the dialog and `landingOwed` redoes it once the person is released.
- `main.jsx` and `TwoStepOffer.jsx` (row 1050, D-15): the offer's set-up takes its own hold, separate from `setupHeld`, from "Set up two-step verification" to the recovery codes' closing button; while held, `setupShown` does not draw the set-up-only dialog and the effect at ~1340 does nothing; the closing button reads the session (`setupCheck`, as `TwoStepRequiredDialog`'s `done()`) and the hold is released when that read answers. No other change to `main.jsx`'s session handling.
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
| Set up, then free | B completes set-up in the dialog | dialog closes; the page works; B's other tab meets the session-ended dialog (D-19) | N/A |
| Turning off (supports 12) | B confined; setting turned off; B's tab regains focus | the dialog closes at that session read | N/A |
| Row 1050 | the offer's set-up under way after a sign-in; the setting turned on before the code is confirmed | the recovery codes stay shown until their closing button; then the read decides (no dialog: two-step is on) | N/A |
| Not required | setting off; accept | story 1.5's offer, as today | N/A |
| Key missing or mismatched | setting on; accept | the app with the dialog, whose start shows the key's refusal; Sign out works (limit 1) | deployment_key_missing / deployment_key_mismatch |
| State read fails | setting on; the read refused or lost (`page.route` on the state read, not a held script) | the page goes to `/`; the dialog opens | N/A |
| Offer hold from the QR step | setting turned on while the offer's set-up shows its QR step | the offer stays; the confirm succeeds with the scanned code; no new set-up replaces it | N/A |

## Code Map

- `src/admin/InvitationPage.jsx` 251–262; `src/main.jsx` 546–560, 1280–1345; `src/account/TwoStepOffer.jsx`; `src/account/TwoStepRequiredDialog.jsx` 99–140 (the hold pattern); `browser-tests/two-step-required.spec.mjs`, `two-step-helpers.mjs`, `invite-helpers.mjs`, `test-addresses.mjs`, `invitation.spec.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] Browser cases first, run failing; then the two page changes.
- [ ] `npm run typecheck`, `npm test`, `npm run build`; `two-step-everyone`, `two-step-required` and `invitation` browser files in both projects, alone on the machine.

**Acceptance Criteria:** every matrix row in both projects; story 1.11's `two-step-required.spec.mjs` passes unchanged.
