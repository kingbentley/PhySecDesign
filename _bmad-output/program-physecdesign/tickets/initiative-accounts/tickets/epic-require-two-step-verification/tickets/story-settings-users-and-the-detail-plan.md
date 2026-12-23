---
ticket: 3
title: "Story 1.16, spec 3: The Settings control, Users and the user detail"
type: 'feature'
created: '2026-12-14'
status: 'done'
route: 'dispatch'
baseline_revision: '2efc27f'
story_key: '1-16-require-two-step-verification-for-everyone'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-16-require-two-step-verification-for-everyone/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/class-map.md'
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
- [x] Unit tests first; then the page; then the browser cases.
- [x] `npm run typecheck`, `npm test`, `npm run build`; `settings`, `two-step-everyone`, `administration` and `user-detail-security` browser files in `chromium` and `webkit-iphone`, alone on the machine.

**Acceptance Criteria:** every matrix row in both projects; the guards green.

## Review Triage Log

Review of 2026-12-16: three layers, each a subagent on `opus` (Opus 5.5) started at medium effort: Blind Hunter (B, 13 findings), Edge Case Hunter (E, 3), Verification Gap (V, 1 gap and 1 other).

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| V1 | Nothing checks that the Settings note is absent while the setting is off | medium | A condition on the effective field, or none, would have passed every test | patch: `user-detail-security.spec.mjs`, with and without the account's own flag |
| B3, E1 | The start guard ran last; with the setting on, SECOND is confined and the failure does not name the setting | low | True: the invitation was refused first | patch: read as SECOND right after its sign-in |
| B4 | A failed restore did not always name the setting (D-14) | medium | A failed read or a network error gave its own message only | patch: every failure names it |
| B5 | `beforeAll` leaks the administrator's request context on failure | low | True | patch: disposed |
| B6 | No deactivated account in the Users case (D-13) | low | True | patch |
| B8 | The two key refusals are tested only in the client's mapper | medium | This spec asks for them in the group's status line | patch: "Key refusals" |
| B9 | Keeping the other entered values, and focus, after a refusal are untested | low | Only the checkbox was changed | patch: Invitations last and focus in "Own two-step off" |
| B2 | The comment above `BOUNDS` names only `creation` | low | True | patch: comment |
| B1, E2, V2 | An `invalid_input` naming `requireTwoStep` shows in the group's status line, not on the checkbox | low | True, and the same as the creation checkbox, which this spec says to copy. The page only sends a boolean, so the server never answers it here; a line on the field would need a sentence `wording.md` does not have | rejected; raised in the report, since this spec's words say "on the field" |
| E3 | Reset's confirmation shows the wrong variant when the setting changed after the detail was read | low | True of any value on an open page, story 1.11's flag included; the reset and the gate act on the stored value | rejected |
| B12 | Moving from Settings to Users inside the app shows the old chips until the new read answers | low | Administration has kept its list while it reads again since story 1.10; it corrects itself | rejected |
| B7 | No case shows the chips and the note going away once the setting is off | low | Both are drawn from the read each time; the setting-off chips and, now, the missing note are tested | rejected |
| B10 | No combined save on the page, and no unit test of the two status sentences | low | Both sentences are tested on the page; joining is story 1.15's, the order is the server's (spec 2, "Mixed") | rejected |
| B11 | "Nothing is sent again" waits a fixed 500 ms | low | The page has no re-send to trigger; the wait is a guard | rejected |
| B13 | "Refused by the button" in a test name can be misread | low | This spec's matrix uses the words | rejected |

## Build Record

Built 2026-12-16 by `bmad-build` (BMAD 6.12.4) on branch `claude/story-1-16-build-3-00d7b3`, from `story/1.16` at `9d24a67`, after a separate commit recording limit 7. Code, tests and the review's patches by one step-03 subagent on `sonnet` (Sonnet 5.5). No server or shared file changed. `sprint-status.yaml` and `deferred-work.md` were not changed (the brief's rule).

- **Checks** in `site-studio/`, on the final code: `npm run typecheck` clean; `npm test` 1,235 passed; `npm run build` passed; browser files `settings`, `two-step-everyone`, `administration` and `user-detail-security`: 66 passed in `chromium` and 66 in `webkit-iphone`. `npm run test:server` was not run: no server or shared file changed. The other browser files were not run.
- **Restore proved:** a temporary case that failed on purpose while the setting was on, under the new file's hooks, followed by a second file on the same server, ran in both projects: the second file found the setting off and passed. Both files were deleted.
- **Tests first:** the new unit tests failed before the page changed.
- **My account:** while the refusal shows, the Turn off form hides the chip. The test reads the refusal, presses Cancel, then reads the chip.
- **Key refusals** are mocked replies: the test installation has its key.
- **Earlier tests changed:** `tests/users-client.test.mjs` (the chip's entries gain `twoStepRequiredEffective`, which the chip now reads; assertions unchanged) and `user-detail-security.spec.mjs` ("Reset two-step" and "Require" also check that the Settings note is absent).
