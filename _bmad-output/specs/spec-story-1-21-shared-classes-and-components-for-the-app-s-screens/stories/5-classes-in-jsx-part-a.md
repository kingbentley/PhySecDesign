---
title: "Story 1.21, spec 5: Shared classes in the JSX, part A (sign-in, set-up, invitation, account, dialogs)"
type: 'refactor'
created: '2026-12-12'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/class-map.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/brownfield.md'
---

> Builds to D-2, D-4, D-6, D-8, D-9. Supports criteria 2, 7, 13, 16. Needs spec 4. **Frozen 2026-12-12 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The comparisons' base is `8edcf38` unless the orchestrator's brief names another.
>
> JSX `className` values only. No stylesheet, no logic. No secret, access rule, route, server file or gate. Code-writing subagent: Sonnet 5.5; reviewers Opus.

## Intent

**Problem:** The part-A screens' elements do not yet carry their shared classes, so their stylesheets cannot lose what the shared classes now give.

**Approach:** Add, in front of the existing classes, the shared classes `class-map.md` section 3 gives each element, and the focus classes of section 6, in the part-A files. Each shared body is a subset of what the element already declares, so nothing changes; the comparison proves it.

## Boundaries & Constraints

**Always:**
- Files: `src/admin/SignInPage.jsx`, `SetupPage.jsx`, `InvitationPage.jsx`, `RecoverPage.jsx`, `ResetPasswordPage.jsx`, `NewPasswordForm.jsx`, `InvitePanel.jsx`; `src/account/MyAccount.jsx`, `TwoStepSetup.jsx`, `TwoStepOffer.jsx`, `TwoStepRequiredDialog.jsx`; `src/AccountMenu.jsx`; `src/main.jsx` (the session-ended dialog's and the reset notice's elements only).
- For each element: the rows of `class-map.md` section 3 for its screen class (buttons with their variant, `ui-button-compact` and `ui-button-busy-fill` where listed; fields, hints, errors and choices not rendered by `Field`; chips `account-chip`, `two-step-chip`; the `account-error` alert; the alerts' `ui-focus-ring` comes from `Message` already) and section 6's lists A and B for the part-A elements (headings, status lines, the invite projects fieldset, links, the radio buttons; the sign-out warning heading takes `ui-focus-target`).
- Shared classes first, in the order of section 3, then the existing classes unchanged. A class built in code gains the shared classes in every branch.
- `ui-button-busy-fill` on exactly `signin-button`, `setup-button`, `two-step-button`, `invite-button`, `invitation-button` (every use, busy or not: the modifier only acts while `aria-disabled="true"`).
- D-8: `ResetPasswordPage.jsx` 94's "Done" paragraph gets no focus class (D-8 (a)).
- `compare-dom --expect` against the base for all 47 states (the account menu renders on most of them; review E8): the only differences are the expected `ui-` tokens; `compare-computed` (plain and forced): 0 differences.
- `evidence.md`: the count of elements changed per file, and the comparison summaries.

**Ask First:** an element of a part-A screen whose screen class has no row in `class-map.md`; a focusable element in neither of section 6's lists; any computed difference.

**Never:** remove, rename or reorder a screen class; add a class not in `class-map.md`; touch a stylesheet or a file of part B; change anything but `className` values.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Sign-in button | `ui-button ui-button-primary ui-button-busy-fill signin-button` |
| The invite alert while empty | `ui-alert ui-focus-ring invite-alert invite-alert-empty` (through `Message`) |
| Sign-out warning Cancel | `ui-button ui-button-quiet ui-button-compact signout-warning-cancel` |
| Account menu item link | `ui-button account-item` |
| My account section heading | `ui-focus-target two-step-section-heading` |
| Forced `:focus-visible` on every element, every part-A state | the same outline and offset as the base |

## Code Map

- The 13 files above; `evidence.md`.

## Tasks & Acceptance

1. [ ] Classes added file by file, each file's diff read against `class-map.md`.
2. [ ] Comparisons. Acceptance: DOM differences only the listed `ui-` tokens; 0 computed differences.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture of this tree; both comparers against the base.
- Browser files, each project alone on the machine: `signin.spec.mjs`, `second-step.spec.mjs`, `setup.spec.mjs`, `invitation.spec.mjs`, `recover.spec.mjs`, `reset-page.spec.mjs`, `users-invite.spec.mjs`, `two-step.spec.mjs`, `two-step-required.spec.mjs`, `account.spec.mjs`, `account-state.spec.mjs`, `pending-input.spec.mjs`, `session-in-place.spec.mjs`.

## Done looks like

Every part-A element carries its shared classes, and nothing a user or a test can see has changed.
