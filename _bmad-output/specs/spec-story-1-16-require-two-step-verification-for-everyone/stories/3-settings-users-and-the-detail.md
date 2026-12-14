---
title: "Story 1.16, spec 3: The Settings control, Users and the user detail"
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
  - '{project-root}/_bmad-output/specs/spec-story-1-16-require-two-step-verification-for-everyone/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-16-require-two-step-verification-for-everyone/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/class-map.md'
---

> **Implementer: screens, wording and tests of screens only; touches no secret, access rule or gate — Sonnet-eligible.** Builds to D-3 (page), D-10, D-12, D-13, D-14, D-17, D-20. Needs spec 2. Owns criteria 1, 5, 11; supports 7, 8, 9, 10. Changes no server file. **Frozen 2026-12-14 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** No screen shows or changes the setting.

**Approach:** A second checkbox in the Sign-in group; the Users chip and the detail read the server's effective fields.

## Boundaries & Constraints

**Always:**
- `SettingsPage.jsx` `SignInGroup`: a checkbox after Invitations last and before the creation one (UX S-33's order, D-20), built exactly like the creation one (`ui-field settings-field settings-check`, `ui-choice ui-focus-ring`, hint `ui-field-hint settings-hint` by `aria-describedby`), label and hint from `wording.md`; `PAGE_FIELD.requireTwoStep`, `FIELD_ORDER.signIn`, `fieldsFrom`, `check` and `changeSentence` (its own case with `wording.md`'s two sentences) carry it; words in `settingsClient.js` `SETTINGS_MESSAGES.signIn`; `GROUP_FIELDS.signIn` (~97) gains `requireTwoStep`, so an `invalid_input` naming it shows on the field (review R2-8), tested in `tests/settings-client.test.mjs`. The refusals `two_step_self_required`, `deployment_key_missing`, `deployment_key_mismatch` show in the group's status line as "Not saved: ‹message›", entered values kept, nothing re-sent (standing rule 11), focus as story 1.15's save refusals.
- `usersClient.js` `twoStepState` reads `twoStepRequiredEffective`; Invited rows show the chip from their entry's field (D-13); `UserDetail.jsx` shows "Required for everyone in Settings." when `requireTwoStepForEveryone`, keeps "Required by an administrator." for the own flag, Require / Remove unchanged, Reset's confirmation required variant from `twoStepRequiredEffective`.
- Standing rule 16: no new colour; any new style from tokens. Standing rule 17: shared classes as above; no stylesheet outline rule; `expectSharedClasses` in each changed screen's browser file; `ui-boundary`, `shared-class-pairs` and `style-tokens` tests green.
- Browser tests (both projects). Every case with the setting on goes in the new `browser-tests/two-step-everyone.spec.mjs`, created here per D-14 (second sign-in server, its own invited administrator with two-step in one request context from `beforeAll`, guards in `beforeAll` and `afterAll`, restored in `afterEach`); `settings.spec.mjs` gains only the setting-off cases (the checkbox drawn, a save leaving it off, `expectSharedClasses`). Never hold a script or stylesheet request the page asks for before `load`.

**Ask First:** any text not in `wording.md`; a confirmation step (D-17).

**Never:** compose the rule in the page beyond reading `twoStepRequiredEffective` and `requireTwoStepForEveryone`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Turn on (criterion 1) | administrator with two-step; tick; Save | "Saved. Two-step verification is now required for everyone."; read again shows it ticked | N/A |
| Turn off | untick; Save | "Saved. Two-step verification is no longer required for everyone." | N/A |
| Remove while on (D-10) | setting on; account with its own flag; Remove the requirement | "Requirement removed."; chip still Required but not set up; Settings note still shown after the change's reply | N/A |
| Own two-step off (criterion 9) | administrator without two-step ticks; Save | "Not saved: Turn on two-step verification for your own account in My account first. Nothing was changed."; box stays ticked | two_step_self_required |
| Users (criterion 5) | setting on; one account with two-step, one without, one invitation | chips On, Required but not set up, Required but not set up | N/A |
| Detail note (criterion 11) | setting on; account without own flag | "Required for everyone in Settings."; Require offered | N/A |
| Reset confirmation (supports 8) | setting on; account with two-step | required variant text | N/A |
| My account (supports 7) | setting on; user with two-step clicks Turn off | the refusal by the button; chip On; "Required by an administrator." | two_step_required |
| axe | Settings, Users, detail | no serious or critical violation | N/A |

## Code Map

- `src/admin/SettingsPage.jsx` 61, ~75, 78–134, 574–631; `src/admin/settingsClient.js` 59–72; `src/admin/settings.css`; `src/admin/usersClient.js` 33, 47–54, 508–519; `src/admin/UsersTable.jsx` 90–100; `src/admin/UserDetail.jsx` 926–953; `src/admin/settingsClient.js` 97 (`GROUP_FIELDS`); tests `tests/settings-client.test.mjs`, `tests/users-client.test.mjs`, `browser-tests/settings.spec.mjs` (setting off), new `browser-tests/two-step-everyone.spec.mjs` (setting on), `two-step-helpers.mjs`, `invite-helpers.mjs`, `test-addresses.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] Unit tests first; then the page; then the browser cases.
- [ ] `npm run typecheck`, `npm test`, `npm run build`; `settings`, `two-step-everyone`, `administration` and `user-detail-security` browser files in `chromium` and `webkit-iphone`, alone on the machine.

**Acceptance Criteria:** every matrix row in both projects; the guards green.
