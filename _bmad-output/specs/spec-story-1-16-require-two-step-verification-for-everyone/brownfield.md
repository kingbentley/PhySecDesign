# Story 1.16: brownfield

What exists on `develop` at `2efc27f`, read from the code on 2026-12-14 (not from older specs), and what this story does with each part: **extends** (adds to it), **generalises** (the same mechanism now also serves the installation-wide setting), or **leaves alone**. Paths are under `site-studio/`; line numbers are at `2efc27f` and only a guide.

## 1. The per-account requirement of story 1.11, end to end

The rule "required and not set up" is `users.two_step_required = 1` and no row in `two_step` for the account. It is written out separately in six places; this story replaces each with the one fragment of D-1 (**generalises**).

| # | Where | What it does today | This story |
|---|---|---|---|
| 1 | `server/installation/gate.ts` 221–235 `sessionAccount` | One SQL read of the session and its account answers `setup_required` = flag and no `two_step` row (table name `GATE_TWO_STEP_TABLE`, kept apart from `twoStepStore.ts` to avoid an import cycle, pinned equal by `server-tests/two-step-admin.test.ts`). `decide` 183 refuses `two_step_setup_required` unless the route is in `SETUP_ONLY_ROUTES` (122). | Generalises: the fragment adds `OR` the setting, in the same statement. `SETUP_ONLY_ROUTES` and the order of refusals unchanged. |
| 2 | `server/installation/signInStore.ts` 1798–1801 `twoStepSetupRequired`, used by `sessionInfo` 1785 | The session read's `twoStepSetupRequired`. Reports only; refuses nothing. | Generalises. |
| 3 | `signInStore.ts` 1195–1212 `takeNotices` | Answers the set-up offer only when the account is not required (`two_step_required !== 1`) and has no secret; clears the flags either way. | Generalises: "not required" becomes "not required by either source", so a required account gets the set-up-only dialog, never the offer. |
| 4 | `server/installation/twoStepStore.ts` 428 `isRequired`; used by the state read 567 (`required`), the `turn_off` account check 630 and `turnOffTwoStep` 822, 827 | `required` in `twoStepStateReply` (`shared/routes.ts` 338–344); `two_step_required` (409) refusals before the password is counted. | Generalises: `isRequired` reads the flag or the setting (without the `two_step` part: it asks "required", not "owing"). |
| 5 | `server/installation/accountAdminStore.ts` 138–156, 186 (`USERS_READ_COLUMNS`, `usersReadEntryOf`), `detail` 218 | Users read and detail answer `twoStep` and `twoStepRequired` (the account's own flag). | Extends: adds `twoStepRequiredEffective` per entry and `requireTwoStepForEveryone` per reply; invitation entries gain `twoStepRequiredEffective` (D-3, D-13). `twoStepRequired` keeps its meaning. |
| 6 | `server/installation/resetLinkStore.ts` 365 and `server/installation/adminRecoveryStore.ts` 357 | The offer flag is set by a reset link's use and by recovery `CASE WHEN two_step_required = 1 … ELSE 1`. | Generalises (the offer is suppressed for any required account; harmless either way since `takeNotices` also checks, but one rule). |

A seventh place sets the offer: `AccountAdminStore.resetTwoStep` (~456) writes `two_step_offer = 1` without a requirement check. **Leaves alone**: `takeNotices` (row 3) answers the offer only for an account not required, so one rule decides at the reader.

`TwoStepStore.confirmTwoStep` (~775–797) writes the `two_step` row and ends no other session. **Extends** (D-19): when the account owed set-up, its other sessions end.

Writers of the flag: `AccountAdminStore.setTwoStepRequired` 465–486 (`accountTwoStepRequire`, administratorOnly, versioned on `users.version`; refuses `user_changed` for a value already held, the deployment key's refusal when requiring an account without two-step unless set-up is possible, then `two_step_self_required` on oneself while one's own two-step is off; logs `two_step_required` / `two_step_not_required`). **Leaves alone**: it still writes only the account's flag (D-10).

Administrator's two-step reset: `AccountAdminStore.resetTwoStep` ~440–458 (`accountTwoStepReset`): `account_not_found`, `account_is_yours`, `two_step_off`; `TwoStepStore.resetForAccount` deletes the authenticator, set-ups, recovery codes, account checks and pending second steps; sets the offer flag; keeps sessions. **Leaves alone**; the gate confines the reset account's sessions under the setting as under the flag (criterion 8).

The page side (story 1.11 spec 7):
- `src/twoStepRequired.js`: `noteTwoStepSetupRequired()` raises `TWO_STEP_SETUP_REQUIRED_EVENT`; called by `postJson.js`, `usersClient.js`, `projectsClient.js`, `accountClient.js`, `activityClient.js`, `membersClient.js`, `projectsAdminClient.js`, `settingsClient.js` on a `two_step_setup_required` refusal. **Leaves alone.**
- `src/main.jsx` 1280–1345: `confined` = the session read's `twoStepSetupRequired` and not a link page (`isLinkPath`: `/invite`, `/reset`, `/recover`); one session read per event; `setupHeld` keeps the dialog while its set-up runs; the effect at 1340 drops the offer when confined (deferred row 1050's race). **Extended by spec 4** for row 1050 only.
- `src/account/TwoStepRequiredDialog.jsx` (`TwoStepRequiredDialog`, `AccountModal`, `TwoStepOfferDialog`) and `account/twoStepRequired.css`: the modal set-up over any page, Sign out, closes when the session read answers `twoStepSetupRequired: false`, on `two_step_already_on`, and re-reads on focus and `visibilitychange`. **Leaves alone** (no wording change, D-12).
- `src/account/TwoStepOffer.jsx`: story 1.5's offer, used by the invitation page and after a sign-in. **Leaves alone** except the hold of spec 4 (row 1050).
- `src/account/MyAccount.jsx` 613–617: the chip and "Required by an administrator." from the state read's `required`. **Leaves alone**: the state read's `required` becomes the effective value (row 4), so the page shows the setting's requirement with no change.
- Tests: `server-tests/two-step-admin.test.ts` (exact-set sweep 278–279, turn-off refusals, reset), `browser-tests/two-step-required.spec.mjs` (780 lines: the dialog over an open page, sign-out, removal, set-up in another tab), `browser-tests/user-detail-security.spec.mjs`, `tests/two-step-required.test.mjs`. **Extended** by specs 1 and 4; none weakened.

## 2. Invitation acceptance

- `server/installation/invitationStore.ts` 494–539 `acceptInvitation`: creates the account and memberships, writes a session (`writeSession`), logs `invitation_accepted`, in one step. The new account has no `two_step` row, so under the setting the gate confines the new session at once. **Leaves alone.**
- `src/admin/InvitationPage.jsx` 251–262 `accepted()`: reads the two-step state (`twoStepState` is a set-up-only route, so it is admitted for a confined session); when available and not on, shows `TwoStepOffer` with "Skip for now", which, like finishing, calls `location.replace('/')`. **Extended by spec 4** (D-8): when the state read answers `required: true`, the page goes straight to `/`, where the set-up-only dialog opens; the offer is never shown to a required account.
- At `/invite` no set-up-only dialog is drawn (`isLinkPath`). **Leaves alone.**

## 3. Settings' Sign-in group (story 1.15)

- Storage: `server/installation/settingsStore.ts`: table `installation_settings` (one row `id = 1`: three versions, `session_idle_minutes`, `invitation_days`, `standard_users_create`), defaults in `DEFAULT_ROW` 98–105 when no row is saved, `raiseVersion` 310–323 inserting the defaults on the first save, `recordChanges` 330–335 (one `setting_changed` per change, `viaAdministration`), synchronous value readers 354–367 read in the caller's step, never cached. **Extended** (D-2): column `require_two_step`, `DEFAULT_ROW` field, `requireTwoStep()` reader, the save's new value and its turn-on refusals.
- Save: `saveSignIn` 219–246 (version → no-op → write → raise → entries); operation `settingsSignIn` in `Installation.ts` 871–890 (`gatedWithoutProject`; ends sessions a lengthened period must not revive); handler `server/api/handlers.ts` 1330–1341; route `shared/routes.ts` 1107–1119 (administratorOnly, `bindsAccount`, `countsAsUse`); input and reply `shared/settings.ts` 300–311 (reply `changes` max 3). **Extended**: input `requireTwoStep`, `changes` max 4, the key's state read in the gate's await when `requireTwoStep` is true (the `requireAccountTwoStep` pattern, `Installation.ts` 811–821, handlers 1260–1267 `deploymentKeyInput`).
- Stale writes: `settings_changed` (409, `shared/refusal.ts` 198). **Leaves alone.**
- Shared words: `shared/settings.ts` `SETTING_NAMES` 26, `SETTING_LABELS` 34–40, `settingValueWords` 251–263, `settingChangeReply` 270–276. **Extended** with `require_two_step`.
- Page: `src/admin/SettingsPage.jsx` `SignInGroup` 574–631 (period, invitation life, the creation checkbox `ui-choice ui-focus-ring` with its hint `ui-field-hint settings-hint`), `PAGE_FIELD` 61, `FIELD_ORDER` ~75, `fieldsFrom`/`check` 78–132, `changeSentence` 134; words in `src/admin/settingsClient.js` `SETTINGS_MESSAGES.signIn` 59–72; `settings.css` (47 lines). Browser tests `browser-tests/settings.spec.mjs` (925 lines). **Extended by spec 3**: a second checkbox before the creation one (D-20), same classes.

## 4. The Users table and the user detail (stories 1.10, 1.11)

- `src/admin/usersClient.js` 47–54 `twoStepState(entry)`: `on` / `required` (flag and off) / `off`; words `USERS_MESSAGES.twoStep` 33 ("Required but not set up"), the detail's `SEC.required` 508 ("Required by an administrator."), `confirmTwoStepReset(name, required)` 513–519. **Extended**: the state reads `twoStepRequiredEffective`.
- `src/admin/UsersTable.jsx` 90 (account rows' `TwoStepChip`), 96–100 (Invited rows, which today show no two-step value beyond Off). **Extended** (D-13).
- `src/admin/UserDetail.jsx` 926–953: chip, the required note, Reset, Require / Remove the requirement, the reset confirmation's required variant. **Extended** (D-10): the Settings note; the reset confirmation's required variant on the effective value; Require and Remove unchanged.
- Tests: `tests/users-client.test.mjs`, `browser-tests/administration.spec.mjs`, `user-detail.spec.mjs`, `user-detail-security.spec.mjs`. **Extended.**

## 5. The activity log's entry kinds

- `shared/activity.ts`: `setting_changed` (story 1.15) with `detail.setting` from `SETTING_NAMES`, described by `describeEntry` through `SETTING_LABELS` and `settingValueWords`; per-account `two_step_required` / `two_step_not_required` (story 1.14) **left alone**. **Extended**: `require_two_step` joins `SETTING_NAMES`, so its entry is a `setting_changed` with from and to (D-11). No new kind; `browser-tests/activity.spec.mjs`' Kind list unchanged.
- `server-tests/activity-secrets.test.ts` classifies tables; `installation_settings` is already classified as holding no secret. **Leaves alone**; it must still pass.

## 6. Recovery and the last administrator (stories 1.9, 1.13)

- `adminRecoveryStore.ts` `use` 338–370: sets the new password, resets two-step (`resetForAccount`), sets the offer unless required, logs. **Generalises** only the offer `CASE` (row 6). The setting is left as it is (D-6).
- The last-administrator rule (`accountAdminStore.ts`, roles and deactivation) does not read two-step. **Leaves alone.**

## 7. Shared parts and guards (stories 1.20, 1.21)

- `src/theme/components.css` (`ui-choice`, `ui-focus-ring`, `ui-field-hint`, `ui-chip`), `src/ui/` (`Field`, `Message`, `ModalDialog`, `PanelDialog`, …), `browser-tests/shared-classes.mjs` `expectSharedClasses`, `tests/ui-boundary.test.mjs`, `tests/shared-class-pairs.test.mjs`, `tests/style-tokens.test.mjs`. **Leaves alone**; every changed screen uses them.

## Older tests at risk

- `server-tests/settings-sign-in.test.ts`, `settings-store.test.ts`, `settings-activity.test.ts`: the reply's `changes` max and the read's `signIn` group gain a field; adjust only the exact-shape expectations, listing each in the build record.
- `server-tests/account-users-read.test.ts`, `account-admin-store.test.ts`: the new reply fields.
- `server-tests/route-classes.test.ts`, `signin-declarations.test.ts`: no new route; the `settingsSignIn` summary changes wording only if D-12's summary is taken.
- `browser-tests/settings.spec.mjs`: the Sign-in group's status sentences gain the fourth value only when it changes. `requireTwoStep` is optional in the save's input (absent = unchanged), so this file's `SIGN_IN_DEFAULTS` restore and `projects-standard-create.spec.mjs` (~73) keep working; neither can turn the setting off, which only `two-step-everyone.spec.mjs` turns on (D-14).
- Story 1.5's and 1.11's confirm tests: under D-19 a confirm by an owing account ends its other sessions; a test that kept a second session through such a confirm changes, listed with its reason.
