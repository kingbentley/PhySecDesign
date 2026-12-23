# Story 1.16: evidence (build spec 5)

This file records the runs that show each criterion of `acceptance-trace.md` met, for the code at commit `9560fa4` (builds 1 to 4 merged on the local branch `story/1.16`), on 2026-12-16. It was written from the logs of the build session's runs and from the test files themselves. No test was run to write it. Models: implementer Sonnet 5.5, build session Opus 5.5.

Every row in "Criteria" is for commit `9560fa4`. The logs, the Playwright trace and the manual script were kept in a temporary folder outside the repository and are not kept in it. The last section, "Whole-story review fixes (2026-12-16)", is about the fixes made after the whole-story review of `3bac743`. Every run and result above it stays as it was for `9560fa4`; none is repeated or changed by that section.

Paths are relative to `site-studio/`. "S" is `server-tests/`, "U" is `tests/`, "B" is `browser-tests/`. Test titles are copied from the files and cut only at the end with "…". No password, code, recovery code, key, cookie value, secret, token or invitation link is written here.

The session's `results.md` and the logs agree. The unit log and both browser logs list every test by name. The first server log (C3) holds totals only; a later run of three server files with the verbose reporter (C8) names 41 tests, and every server test cited in "Criteria" is among them. The other 87 server files rest on the totals of C3 (0 failed of 1,501 in 90 files).

## Commands run

All from `site-studio/`, on the Windows workstation, after `npm ci`, with no other test run going. The tree was at `9560fa4`. Times are as the logs print them.

| # | Command | Result |
|---|---|---|
| C1 | `npm run typecheck` | clean, exit 0 |
| C2 | `npm test` | 1,243 passed, 0 failed, 0 skipped (175 suites, 14.0 s) |
| C3 | `npm run test:server` | 90 files passed; 1,501 tests passed, 0 failed; one run, 145.85 s |
| C4 | `npm run build` | passed (built in 13.37 s; the Sites build was prepared) |
| C5 | `npx playwright test --config browser-tests/playwright.config.mjs --project=chromium <ten files> --output <temp folder>` | 261 cases: 260 passed, 1 failed, 0 skipped (29.3 min; 16:16 to 16:45) |
| C6 | the same with `--project=webkit-iphone` | 261 cases: 259 passed, 2 skipped, 0 failed (31.0 min) |
| C7 | the same with `--project=chromium`, `session-use.spec.mjs` alone | 27 passed, 0 failed (3.5 min), the failed case of C5 included |
| C8 | `npx vitest run --config server-tests/vitest.config.mjs --reporter=verbose` on `server-tests/two-step-everyone.test.ts`, `server-tests/settings-require-two-step.test.ts` and `server-tests/activity-secrets.test.ts`, run after the first draft of this file | 3 files, 41 tests passed, 0 failed (38.99 s); every test is named in the log |

The full command of C5 and C6, with the ten files written out (the session passed them by full path, with forward slashes; `<project>` is `chromium` or `webkit-iphone`):

```
npx playwright test --config browser-tests/playwright.config.mjs --project=<project> \
  browser-tests/settings.spec.mjs browser-tests/administration.spec.mjs \
  browser-tests/user-detail-security.spec.mjs browser-tests/account.spec.mjs \
  browser-tests/two-step-everyone.spec.mjs browser-tests/two-step-required.spec.mjs \
  browser-tests/two-step.spec.mjs browser-tests/invitation.spec.mjs \
  browser-tests/activity.spec.mjs browser-tests/session-use.spec.mjs \
  --output <folder under the system temp directory>
```

The spec names eight of these files. `session-use` was added because build 4 changed tests there. `two-step` was run too, although no commit of this story touches `browser-tests/two-step.spec.mjs`; the records do not say why it was added. Cases per file, the same in both projects: account 27, activity 39, administration 13, invitation 29, session-use 27, settings 22, two-step 20, two-step-everyone 25, two-step-required 38, user-detail-security 21 (261 in all).

Skipped in `webkit-iphone`: two cases of `activity.spec.mjs` ("Part of a date…" and "Clear after part of a date…"), both written for Chromium only. Neither is this story's.

The server log starts with `uncaught exception … append refused for the test` lines from tests of earlier stories (`activity-signin`, `activity-administration`, `activity-own-account`). They print on purpose in those tests and end in 0 failed.

The whole browser suite and the other `npm` scripts (`test:sites`, `smoke:selfhost`) were not run; CI runs the suite on the pull request.

## The one failure

C5 failed one case: `session-use.spec.mjs`, "Set-up elsewhere (story 1.16, ruling 1): a tab whose session read was in flight on the old cookie while the other tab completes owed set-up reads again and stays on the app, with no session-ended dialog". It passed in `webkit-iphone` (C6).

- **Where it failed.** At the first `openApp` of the test (`session-use.spec.mjs` line 147, called from line 740): `account-name` was not found within 10 s. The failure screenshot's page holds one alert, "The projects page could not be loaded". The test never reached the step it checks.
- **Cause, from the trace.** The trace's console has `Failed to load resource: net::ERR_NO_BUFFER_SPACE` for `/assets/setup-*.js`. Its network record shows that file requested once with no response (status -1). `ProjectsPage-*.js` and its stylesheet were requested, loaded (200) and then requested again with `?retry=1` (200 again), which is the page's one retry. `setup-*.js` was not requested again.
- **What the page's retry does.** `src/main.jsx`, `retryPage` (lines 160 to 177): it loads the page's own stylesheets again with `?retry=1`, and every other stylesheet that had failed (lines 162 to 169), imports the page's chunk again, and if that fails imports the page's own address with `?retry=1`. It does not ask again for any other script chunk. So it did not recover when a script chunk other than the page's own had failed. That code is not changed by this story.
- **Known limit.** This is the machine limit recorded as story 1.5 row 45 of `accepted-limits.md` and `deferred-work.md` row 375 (the workstation's socket layer under load). An update to both was applied on 2026-12-16; it is in "Proposed dated lines".
- **Rerun (C7).** The file alone in Chromium: 27 passed, including this case. No code or test was changed between C5 and C7.
- **"Key refusals" watch.** `two-step-everyone.spec.mjs` "Key refusals (criterion 9)…" passed in both projects in this run. Its failure in build 4 ("Settings" heading not found) has the same symptom a failed chunk gives, but no trace of that failure remains, so its cause is unproven. This build's one failure is a different case and has a traced cause.

## Criteria

Reading the table. "Chromium" and "WebKit iPhone" show the result in the logs for every browser case cited in the row (all of them, unless a case is named). "n/a" means the test is a server or unit test and runs once. "Shared classes" means `expectSharedClasses`, which these files run in Chromium only.

| # | Criterion (short) | Tests: file and titles, and what they assert | Command | Chromium | WebKit iPhone | Met, and qualifications |
|---|---|---|---|---|---|---|
| 1 | Settings' Sign-in group gains "Require two-step verification" | B `two-step-everyone.spec.mjs`: "Turn on (criterion 1): ticking Require two-step verification and Saving says it is now required for everyone; read…" asserts the group's labels in order (period, Invitations last, the box, project creation), unticked at the start, the hint as the box's description, one save sent with `requireTwoStep` true, the status "Saved. Two-step verification is now required for everyone.", the stored value true, ticked after a reload.<br>Same file: "Turn off: unticking Require two-step verification and Saving says it is no longer required for everyone" asserts the off sentence, unticked, stored false.<br>Same file: "axe: Settings, Users and the user detail with the setting on show no serious or critical violation, and every…" asserts axe on Settings; shared classes on Settings.<br>B `settings.spec.mjs`: "The checkbox, saved off (story 1.16, criterion 1): Require two-step verification sits between Invitations last and project creation w…" asserts the order, unticked, `ui-choice` and `ui-focus-ring` on the box, the hint, a save of another field sending `requireTwoStep` false and leaving it off, and tick then untick saying nothing changed; shared classes.<br>U `settings-rules.test.mjs`: "are the six values (story 1.16's D-11 adds require_two_step) and the one secret of the spec" asserts the setting names, `require_two_step` among them.<br>U `settings-client.test.mjs`, suite "story 1.16: the setting 'Require two-step verification' in the Sign-in group (R2-8)": "an invalid_input naming requireTwoStep is the Sign-in group's own field, and no other group's" asserts `GROUP_FIELDS.signIn` holds the field, the save outcome is `invalid` on it, and the other two groups map it to a plain refusal; "the turn-on refusals are 'Not saved: ' and the refusal's own message, nothing re-sent" asserts the mapped message of `two_step_self_required`, `deployment_key_missing` and `deployment_key_mismatch`, and the self-required sentence; "the label and hint are wording.md's" asserts both strings | C5, C6 (browser); C2 (unit) | ok (all four) | ok (all four) | Met. Shared classes are checked in Chromium only; WebKit runs the axe check. The turn-on and turn-off cases save through the real Settings page against the built Worker. Nothing here asserts the activity entry (criterion 6). |
| 2 | An account without two-step must set it up at its next sign-in before anything else | S `two-step-everyone.test.ts`: "Sign-in under the setting: the password alone completes, no offer is answered (the flag is cleared), and the sessio…" asserts a 200 that carries only the name, the offer flag cleared, the session read saying `twoStepSetupRequired` true, and `account` refused `two_step_setup_required`.<br>B `two-step-everyone.spec.mjs`: "Sign-in (supports 2): with the setting on, an account without two-step signs in and meets the set-up-only dialog before any page content can b…" asserts the dialog is visible, `#root` is `inert`, and no "Skip for now" | C3, C8; C5, C6 | n/a; ok | n/a; ok | Met. In the browser case the setting is turned on through the API (the file's administrator context), not through the Settings page. |
| 3 | A session already signed in without it can do nothing but set it up from its next request | S `two-step-everyone.test.ts`: "Exact set: with the setting on and the account's flag off, every gated route but set-up's and the use ping is refused two_step_setup_required, in dec…" asserts the exact admitted set (`sessionUse`, `twoStepConfirm`, `twoStepStart`, `twoStepState`) through `decide`, and the 403 for every other gated route through the Worker with each route's own minimal input.<br>"A session open before the save: its next gated request is refused, its session read says so, and it is still signed in" asserts 200 before, 403 after, the session count unchanged, the use ping answered.<br>S `settings-require-two-step.test.ts`: "Rule applied: a save that turns it on confines an account without two-step from its next request, writes no entry for it, and a save that turns it off fr…" turns the setting on and off through the save route and reads only `account` for one account: 200, then `two_step_setup_required`, then 200; it also counts the log entries (two added).<br>B `two-step-everyone.spec.mjs`: "Open page, other tab (supports 3): an administrator's open page, a gated action after the setting is turned on is not saved, the dialog opens and the typ…" asserts Create project is not saved, the dialog opens, the typed text stays, the project is not in the list | C3, C8; C5, C6 | n/a; ok | n/a; ok | Met, with one qualification. "Open page, other tab" uses one browser page. The setting is turned on by an API save from the file's other request context, not from a second browser page. The manual confirmation used two separate browser contexts (see "Manual confirmation"). |
| 4 | A person accepting an invitation must set it up before anything else | S `two-step-everyone.test.ts`: "Acceptance under the setting: the account and session are created, the session is confined, and the state read answers required (supports criterion 4)" asserts the 200, the session read, the projects read refused, the state read `enabled` false and `required` true, and the live invitation read as required.<br>B `two-step-everyone.spec.mjs`: "Invitation (criterion 4): with the setting on, accepting an invitation opens the app with the set-up-only dialog, with no offer and no Skip for now, and Sign out wo…" asserts the state read after the accept answers 200, the dialog is visible and focused on its heading, the path is not `/invite`, no "Skip for now" and no offer heading, Sign out returns to the sign-in page; shared classes on the invitation page and the dialog's backdrop.<br>Same file, mocked replies: "Key missing…", "Key mismatched…" (state read and start answered by the test), "State read fails…" (state read aborted): the app opens with the dialog, no offer.<br>Same file: "Not required: with the setting off, accepting an invitation shows story 1.5's offer, and Skip for now reaches the app" | C3, C8; C5, C6 | n/a; ok | n/a; ok | Met. Setting turned on through the API. Shared classes in Chromium only. The three mocked cases are not evidence of the server's replies; the server tests cover those. |
| 5 | Users shows "Required but not set up" for every account without it | S `two-step-everyone.test.ts`: "Users read fields: with the setting on every account and live invitation is required in effect, requireTwoStepForEveryone is true, and twoStepRequired keeps the acc…" asserts all effective fields false with the setting off and true with it on, for accounts, a deactivated account and a live invitation, the own flag unchanged, and the detail reads.<br>U `users-client.test.mjs`: "On, Off, or Required but not set up only while required and off"; "story 1.16 (D-3, D-13): the chip reads the effective requirement, the account's own flag no longer decides it".<br>B `two-step-everyone.spec.mjs`: "Users (criterion 5): with the setting on, the chips read On for an account with two-step, Required but not set up for one without, for a deactivated one witho…" asserts label, class and icon of each chip for four rows | C3, C8; C2; C5, C6 | n/a; n/a; ok | n/a; n/a; ok | Met |
| 6 | Turning the setting on or off is recorded in the activity log | S `settings-require-two-step.test.ts`: "Turn on, then off: each is stored, raises the version, is named in changes and writes one setting_changed entry in wording.md's words" asserts exactly the two entries (from, to, `viaAdministration`), the acting account, and the two Detail sentences.<br>Same file: "Rule applied…" asserts two entries and none for the accounts confined or freed; "Mixed…" asserts entry order.<br>U `activity-describe.test.mjs`: "setting_changed, two-step verification required for everyone (story 1.16, D-11)" and "setting_changed, two-step verification no longer required for everyone (story 1.16, D-11)" (words, kind, marks) | C3, C8; C2 | n/a | n/a | Met on the server and unit tests. Not shown by an automated browser case: no browser test reads the entry on the Activity page. The scripted manual run saw "Activity names the change". |
| 7 | While required, a user's attempt to turn two-step off is refused with the reason | S `two-step-everyone.test.ts`: "Turn off refused: with the setting on and the flag off, the turn_off check and twoStepTurnOff are refused two_step_required before the password is counted" asserts 409 for a right and a wrong password, the same refusal from `accountCheck` and `turnOffTwoStep`, failure counts unchanged, the ticket kept, the `two_step` row and ten recovery codes kept.<br>B `two-step-everyone.spec.mjs`: "My account (supports 7): with the setting on, a user with two-step who tries Turn off is refused by the button; the chip stays On and says Required by an a…" asserts the refusal text, the form still open, the chip On and "Required by an administrator." after Cancel | C3, C8; C5, C6 | n/a; ok | n/a; ok | Met |
| 8 | An administrator can still reset a user's two-step, and that user must set it up at the next sign-in | S `two-step-everyone.test.ts`: "Reset under the setting: succeeds; the account's open session is confined from its next request; its next sign-in is confined and offers nothing" asserts the 200 and reply fields, 403 on the open session, and a new sign-in whose session read says set-up is owed.<br>B `two-step-everyone.spec.mjs`: "Reset confirmation (supports 8): with the setting on, Reset two-step verification on an account with two-step asks in its required variant, and after Confirm the…" asserts the required confirmation text, "Two-step verification reset.", the chip "Required but not set up" and the Settings note | C3, C8; C5, C6 | n/a; ok | n/a; ok | Met. The browser case does not sign in as the reset account; the server test shows the sign-in. |
| 9 | Turning it on is refused without a usable key, and while the saver's own two-step is off; nothing is written | S `settings-require-two-step.test.ts`: "No key: refused deployment_key_missing, nothing written for any field, before two_step_self_required"; "Key mismatch: with another key than the stored one, or none once one is stored, refused deployment_key_mismatch, nothing written"; "Own two-step off: refused two_step_self_required, the other three values unwritten too; another administrator lacking it does not matter". Each compares every table's rows before and after with `stable()`, which leaves out the sessions' `last_used_at` and the session details' `address`, `city` and `country` (a counted route moves those).<br>B `two-step-everyone.spec.mjs`: "Own two-step off (criterion 9): an administrator without two-step ticks the box and Saves; it reads Not saved with the reason, the box stays ticked and nothing…" (real page, real server) asserts the sentence, the box ticked, the other entered value kept, focus on Save, one request, nothing stored.<br>Same file: "Key refusals (criterion 9): a Sign-in save answered deployment_key_missing, then deployment_key_mismatch (mocked) reads Not saved with the whole line, the box stays ticked and each press of…" | C3, C8; C5, C6 | n/a; ok | n/a; ok | Met. "Key refusals" answers the save with replies made by the test (mocked); it shows the page's wording, not the server's refusal. The server's refusals are shown by the three server tests. |
| 10 | The save is versioned: stale is `settings_changed`, no change writes nothing | S `settings-require-two-step.test.ts`: "Stale: an old version is refused settings_changed before any turn-on refusal, nothing written"; "No change: the stored four values, off or on, answer changes [] with no entry, no version raise and no key refusal" | C3, C8 | n/a | n/a | Met on the server. No browser case for this setting's stale save (the existing "Stale (D-12)" case in `settings.spec.mjs` is about the period). |
| 11 | The user detail and My account show the requirement's source | B `two-step-everyone.spec.mjs`: "Detail note (criterion 11): with the setting on, an account without its own flag shows Required for everyone in Settings. and Require is offered" asserts the note, no "Required by an administrator.", and the Require button.<br>Same file: "Remove while on (D-10)…" asserts the own-flag note goes after Remove while the Settings note and the chip stay; "My account (supports 7)…" asserts "Required by an administrator." in My account.<br>B `user-detail-security.spec.mjs`: "Reset two-step: on an account with two-step on, Reset asks first…" and "Require: on a person without two-step, Require asks first…" assert the Settings note is absent with the setting off, without and with the account's own flag.<br>U `users-client.test.mjs`: "story 1.16 (D-10): the detail's Settings note" (the two wordings only) | C5, C6; C2 | ok; n/a | ok; n/a | Met. My account shows "Required by an administrator." whether the source is the setting or the account's own flag, because D-12 reuses that line. The detail is the only screen that names the setting. |
| 12 | Turning it off frees accounts without their own flag; accounts with it stay confined; set-ups under way stay usable | S `two-step-everyone.test.ts`: "Turning off: an account without its own flag is admitted from its next request and its set-up under way still confirms; an account with its flag stays confined" asserts both outcomes, the session read for each, and that the set-up under way confirms.<br>B `two-step-everyone.spec.mjs`: "Turning off (supports 12): a confined account's dialog closes at the session read once the setting is turned off and the window regains focus" asserts the dialog goes and focus is on the Projects heading | C3, C8; C5, C6 | n/a; ok | n/a; ok | Met. The browser case shows the release only; the stay-confined and set-up-under-way parts are shown by the server test. The focus event is dispatched by the test. |
| 13 | A confined administrator cannot reach Settings; recovery leaves the setting and the recovered administrator owes set-up | S `two-step-everyone.test.ts`: "Exact set…" (its last lines: a confined administrator refused on `settings`, `settingsSignIn` and `accounts`, the setting still on); "Recovery under the setting: the setting is unchanged, the recovered administrator's sign-in is confined, and no offer is answered" asserts the stored setting, the offer flag, a confined session and 403 on Settings and Users | C3, C8 | n/a | n/a | Met on the server. No test is titled "Confined administrator"; see the differences section. No browser case. |
| 14 | One rule in six places: each place answers the same for flag x setting x two-step | S `two-step-everyone.test.ts`: "flag 0/1 x setting 0/1 x two_step row yes/no: the gate, the session read, the state read, Users and detail, takeNotices and both offer CASEs answer the one rule" asserts, for all eight combinations, the gate (`projects`), the session read, the state read, the Users entry and the detail, the offer after `takeNotices`, after a reset link's use and after recovery.<br>Also "names the tables the fragments read as the stores do, and exports the two fragments over a users alias" | C3, C8 | n/a | n/a | Met. The invitation list's own fragment is checked by "Users read fields" (setting off and on), not across the flag combinations, since an invitation has no flag. |
| 14a | Completing owed set-up ends the other sessions, gives the confirming session a new token (cookie only) and writes one `signed_out_elsewhere` entry when it ended a live session | S `two-step-everyone.test.ts`: "Other sessions end, New token, owed by the setting: the confirm ends the account's other sessions, gives the confirming one a new token in the cookie alone, and logs signed_out_elsewh…" and the same "owed by the account's own flag" assert one `Set-Cookie` with the sign-in's attributes, a body of recovery codes only with no token, the new token admitted, the old one and the other session `not_signed_in`, sign-in and expiry times unchanged, one `signed_out_elsewhere` entry equal to the `two_step_on` entry except for its id, kind and detail, and no token or token hash in the log.<br>"No other session, owed by …" (two cases): new token, no `signed_out_elsewhere` entry.<br>"an account that did not owe set-up keeps its token and its other sessions…"; "Owed midway: …"; "A refused confirm changes nothing: …".<br>B `two-step-required.spec.mjs`: "New token (story 1.16, D-19), a read sent before the confirm: …" and "…, a read sent during the confirm: …" assert the cookie value changes, a held read answered signed out on the old cookie is ignored, the codes stay, and the page goes on signed in.<br>B `two-step-everyone.spec.mjs`: "Set up, then free (D-19, ruling 4): completing set-up in the dialog closes it; another tab of the same browser shares the new cookie, closes its own dialog and keeps working; only the session in anoth…" turns the setting on through the API, completes owed set-up in the dialog, and asserts that the first tab's dialog closes, a second tab of the same browser closes its dialog, shows no session-ended dialog and its next projects request answers 200, and that the session in a separate browser context meets the session-ended dialog.<br>Build 4's rulings of 2026-12-16 (new token and the other tabs):<br>B `session-use.spec.mjs` "Set-up post (story 1.16, ruling 1)…": `session-changed` is posted once when a My account set-up's confirm answers with the codes, and not after a confirm refused (a mocked 403) or one with no answer (aborted).<br>"Set-up elsewhere (story 1.16, ruling 1)…": a second tab's session read, sent on the old cookie and answered signed out, does not show its session-ended dialog when the first tab completes owed set-up (the account's own flag); the tab reads again and its set-up dialog closes. It failed in C5 (the chunk failure above) and passed in C7 and in WebKit.<br>B `two-step-required.spec.mjs` "Read across the confirm (story 1.16, ruling 2)…" (My account, offer): a read sent before the confirm and answered signed out on the old cookie after it leaves the codes shown, keeps the new cookie and the page signed in.<br>"Read during the confirm (story 1.16, ruling 3)…" (dialog, My account, offer): reads sent during the confirm, answered signed out by the test, leave the set-up and then its codes, and the session is read again after the confirm settles.<br>"Refusal during the confirm (story 1.16, ruling 3), My account…": a request refused `not_signed_in` while the confirm is held sends no session read until the confirm settles, and no session-ended dialog follows.<br>"Session really ended (story 1.16, ruling 3), …" (nine cases: three places, confirm refused, no answer, no answer and no read): the session ends while the confirm is in flight, and the session-ended dialog opens once it settles (the sign-in page in the offer) | C3, C8; C5, C6 (C7 for "Set-up elsewhere") | n/a; ok (all), except "Set-up elsewhere": failed in C5, ok in C7 | n/a; ok (all) | Met. The account owes set-up through its own flag, not the setting, in "New token", "Set-up elsewhere", "Read across the confirm" (the requirement is turned on during the set-up), and the dialog cases of "Read during the confirm" and "Session really ended". In the My account and offer cases of "Read during the confirm" and "Session really ended", in "Refusal during the confirm" (My account) and in "Set-up post" the account owes nothing: they show the page's handling of a confirm, and the criterion's owed cases are the others and the server tests. "Set up, then free" and the server tests use the setting, and the server tests run both sources. The `signed_out_elsewhere` entry is shown by server tests only; the browser cases do not read the log. |
| 15 | No secret, code or key in any entry, refusal or reply | S `activity-secrets.test.ts`: "Secrets and Not empty: after every secret-bearing flow, no text column of either log table holds any value of the search set, and the log holds each flow's entries" (unchanged since `2efc27f`; `git diff 2efc27f HEAD` on it is empty).<br>S `settings-require-two-step.test.ts`: "no refusal, reply, entry or stored settings row holds the deployment key, another key, a code or the password" asserts three refusals (`deployment_key_mismatch`, `two_step_self_required`, `settings_changed`), the successful reply, the `setting_changed` entries and the `installation_settings` row against the deployment key, another key, the authenticator secret, the confirm code, ten recovery codes and the password.<br>S `two-step-everyone.test.ts` "Other sessions end, New token…" also searches the whole log for the old and new tokens and their hashes | C3, C8 | n/a | n/a | Met, with limits. `activity-secrets.test.ts` does not itself save `require_two_step` (its only settings route is the Maps save, made four times: saved, replaced, removed, saved), so it shows nothing about this setting's entry; the "Refusals carry no value" test covers that entry and the row, not the whole log. Both server files are named and passed in C8. |
| 16 | Deferred items taken are met; dated lines proposed | This file: "Deferred rows" and "Proposed dated lines" | n/a | n/a | n/a | Met by this file. The dated lines were proposed here and applied to `deferred-work.md` and `accepted-limits.md` on 2026-12-16. |

Standing rules 16 and 17 apply to specs 3 and 4. Their unit tests are in `unit.log` by name and passed in C2: `tests/shared-class-pairs.test.mjs` ("every element with a screen class of the table carries the shared classes it is paired with", log line 1292), `tests/style-tokens.test.mjs` (the rule 16 case for each stylesheet, the token map, the entry import order and the focus-outline case, log lines 1457 to 1469) and `tests/ui-boundary.test.mjs` ("src/ui/ imports only what a shared part may, makes no network or storage call, holds no state", log line 1492).

`expectSharedClasses` runs in Chromium only. The cases that call it on the screens this story changes are: `two-step-everyone.spec.mjs` ("axe…" on Settings, Users and the user detail; "Invitation (criterion 4)…" on the invitation page and the dialog's backdrop); `settings.spec.mjs` ("The checkbox, saved off…", line 333); `two-step-required.spec.mjs` ("Required at sign-in, Set up (criterion 11)…" and "Offer (criterion 8)…", each on the dialog's backdrop, lines 238 and 370); `user-detail-security.spec.mjs` ("Issue: Issue a reset link…", line 295, on the user detail page); `invitation.spec.mjs` ("typing a password turns each rule met only once it is met…", line 443, on the invitation page). `settings.spec.mjs` also calls it in "List (criterion 1)…" (line 312) and "Key (supporting 9, 10, 16), Remove…" (line 724), which are not this story's.

## Where the built tests differ from the trace

Names in `acceptance-trace.md` that are not the names built. The test shown is the one that covers the same ground.

| Planned in the trace | Built |
|---|---|
| B `two-step-everyone.spec.mjs` "Settings: turned on and off, with its status line" | two cases: "Turn on (criterion 1)…" and "Turn off…" |
| B "A sign-in leads only to set-up" | "Sign-in (supports 2)…" |
| B "An open page in another tab is confined at its next request" | "Open page, other tab (supports 3)…" |
| B "Accepting an invitation leads to set-up, never the offer" | "Invitation (criterion 4)…" |
| B "Required for everyone in the table" | "Users (criterion 5)…" |
| B "My account: Turn off refused while required for everyone" | "My account (supports 7)…" |
| B "Reset under the setting shows the required variant" | "Reset confirmation (supports 8)…" |
| B "Turning it on without your own two-step" | "Own two-step off (criterion 9)…"; "Key refusals (criterion 9)…" was added |
| B "Settings note" | "Detail note (criterion 11)…" (and "Remove while on (D-10)…") |
| B "Turning it off releases an open page" | "Turning off (supports 12)…" |
| B `two-step-required.spec.mjs` "New token" | two cases: "New token (story 1.16, D-19), a read sent before the confirm…" and "…during the confirm…" |
| S `two-step-everyone.test.ts` "Turn off refused by the setting" | "Turn off refused…" |
| S "Exact set under the setting" | "Exact set…" |
| S "Confined administrator" | no test of that name; the checks are in "Exact set…" (last lines) and "Recovery under the setting…" |
| S "Six places agree" | the describe's name; the test is "flag 0/1 x setting 0/1 x two_step row yes/no: …" |
| S "Other sessions end", "New token" | one test per source: "Other sessions end, New token, owed by the setting…" and "…owed by the account's own flag…" |
| S "No other session" | "No other session, owed by …" (two cases) |
| S "A refused confirm" | "A refused confirm changes nothing…" |
| S `settings-require-two-step.test.ts` "One entry per change", "Turn-on refusals", "Stale and no change", "Refusals carry no value" | these are the describe names; the tests are "Turn on, then off…", "Rule applied…", "Mixed…"; "No key…", "Key mismatch…", "Own two-step off…" and others; "Stale…", "No change…"; "no refusal, reply, entry or stored settings row holds…" |
| U `activity-describe.test.mjs` (no title given) | "setting_changed, two-step verification required for everyone (story 1.16, D-11)" and "…no longer required…" |

Built beyond the trace (build 4, `5e60a98`): `two-step-everyone.spec.mjs` "Offer hold…", "Offer, closing button…", "Offer, closing reads fail…", "Offer, cancel…", "Offer state read…", "Invitation offer post…", "Set up, then free…", "Not required…", "Key missing…", "Key mismatched…", "State read fails…"; `two-step-required.spec.mjs` "Read across the confirm…" (2), "Read during the confirm…" (3), "Refusal during the confirm…", "Session really ended…" (9); `session-use.spec.mjs` "Set-up post…" and "Set-up elsewhere…". All passed in both projects except the one failure above.

## Manual confirmation

Source: the session's `manual/steps.txt`. It was a script, not done by hand: Chromium 153.0.8010.12 in new headless mode, driven by a script kept outside the repository, against `wrangler dev` on the built Worker over `https://127.0.0.1`, with three separate browser contexts (A, the administrator; B, another account; C, an invitee). The set-up code and deployment key were made at run time and passed in the environment, never in a file, and the local state folder was deleted afterwards. Invitations were made through the API with the administrator's own session, and the installation was set up through the API. Screenshots (no secret; the recovery-codes step not captured) are in the orchestrator's notes folder `story-1-16-build-5-screens`. The build session looked at five of the seven (2 to 5 and 7); this file's author looked at none. The spec asks to "Confirm in Chrome"; this was headless Chromium, scripted.

The script printed "ALL SEEN". The steps it saw, in order:

1. A signs in; the Projects page shows. B: with the setting off, the invitation page offers "Skip for now"; B's own Projects page shows with no two-step.
2. A ticks the box before having two-step: refused. A sets up two-step in My account; the chip reads On.
3. B opens Create project and types a name, with the setting still off.
4. A saves the box ticked: saved, "required for everyone", still ticked after a reload.
5. B's open page is not yet confined before its next request; that request is refused 403 `two_step_setup_required`; the set-up-only dialog shows over the open page; B's typed text is kept beneath; B's Settings read is refused 403 too.
6. A: Users shows B as "Required but not set up".
7. C accepts an invitation: the app opens with the set-up-only dialog, C has left the invitation page, there is no "Skip for now", C's projects read is refused 403 before set-up; after set-up C reaches the Projects page and the projects read answers 200.
8. A: Activity names the change.
9. A unticks and saves: "no longer required"; B's dialog closes at its next session read.

This covers the three things the spec asks for: turning the setting on, a second browser's open page confined at its next request, and an invitation accepted into set-up. It is the only place where the open-page case uses two separate browsers; the automated "Open page, other tab" uses one page and an API save.

## Deferred rows

Every row of `deferred-intake.md`. Rows marked Taken are shown met; the others are as that file left them.

| Row | Verdict in `deferred-intake.md` | Shown by |
|---|---|---|
| 1254 | Taken: spec 1 (column, reader), spec 2 (save, entry), spec 3 (control); D-2, D-11 | **Taken, met.** Column and reader: S `two-step-everyone.test.ts` "creates installation_settings.require_two_step as INTEGER NOT NULL DEFAULT 0, checked to 0 or 1, on a fresh installation (review R1-9)" and "Default: with no saved row requireTwoStep() is false and the read's Sign-in group answers requireTwoStep false; a saved row answers its…". Save and entry under the Sign-in version: S `settings-require-two-step.test.ts` "Turn on, then off: each is stored, raises the version, is named in changes and writes one setting_changed entry in wording.md's words". Control on the Sign-in form: B `two-step-everyone.spec.mjs` "Turn on (criterion 1)…" and B `settings.spec.mjs` "The checkbox, saved off (story 1.16, criterion 1)…" (ok in both projects). Commits `eab96f5`, `060d1e3`, `fee0aeb`. |
| 1050 | Taken by spec 4 (D-15) | **Taken, met.** B `two-step-everyone.spec.mjs`: "Offer hold (D-15, row 1050): the setting turned on while the offer's set-up shows its QR step leaves the offer in place, no new set-up starts, the confirm succeeds with the scanned code, and the recovery codes stay unt…" asserts the offer stays, the dialog is not drawn, the key is unchanged, exactly one start was sent, the codes stay after a session read, the closing button leaves no dialog, the list beneath reads again, and two-step is on afterwards. In that case the first projects read is held and then answered by the test with a mocked `two_step_setup_required`. "Offer, closing button (D-15)…", "Offer, cancel (D-15)…" and "Offer state read (D-15)…" are the other cases; "Offer, closing reads fail (D-15)…" aborts the session reads (a mocked failure) to show the codes stay. Also B `two-step-required.spec.mjs` "Read across the confirm (story 1.16, ruling 2), offer: …". All ok in Chromium and WebKit iPhone. Commit `5e60a98`. The requirement in the "Offer hold" case is the setting turned on through the API; in "Read across the confirm" it is the account's own flag. |
| 1000 | Handed on to story 1.19 (D-7) | Not taken; nothing built for tokens. The fragment story 1.19 uses is exported by `server/installation/twoStepRule.ts` (`twoStepRequiredSql`, `twoStepOwedSql`) and used by the gate. |
| 1229 | Not taken | no new route |
| 1200 | Not taken | the new column holds a boolean; story 1.19 owns the column classification |
| 1368 | Not taken | the checkbox uses the shared classes; nothing repeats newly |
| 1385 | Not taken | no button-styled link added |
| 1410 | Not taken | `AGENTS.md` not edited |
| 1420 | Not taken | `shared-classes.mjs` not changed |
| 1375 | Not taken | neither link panel changed |
| 675, 695, 1209, 1215, 1221, 1142 and the "none named" rows | Not taken | as `deferred-intake.md` says |

## Proposed dated lines

Applied on 2026-12-16 to `deferred-work.md` and `accepted-limits.md`, with the corrections of the whole-story review (finding 11); when this file was first made, nothing had been written to either. The text below is what was applied. "Row n" is a line of `_bmad-output/program-physecdesign/deferred-work.md` (1,451 lines as of 2026-12-16). The 2026-12-14 section of story 1.16 starts at line 1431; its four entries have their summaries at lines 1434, 1439, 1444 and 1449 and their Status lines at 1436, 1441, 1446 and 1451. Test titles are cut at the end with "…".

To keep every existing line number where it is, all updates are new entries at the end of the file, as the 2026-12-14 section did ("update to the entry at row n of this file"). The only edits made in place are three Status lines, one line each, listed first.

The DW numbers in the new `accepted-limits.md` section are lines of `deferred-work.md` as of 2026-12-16 (1,451 lines). That file's legend says its DW numbers refer to the 1,261-line version, so the section says so itself.

### Status lines changed in place

- Line 1436 (entry for row 1254): `Status: closed (2026-12-16; built by story 1.16 builds 1 to 3, see the update at the end of this file; Claude, accepted on Kevin's instruction, 2026-12-16).`
- Line 1441 (entry for row 1050): `Status: closed (2026-12-16; built by story 1.16 build 4, see the update at the end of this file; Claude, accepted on Kevin's instruction, 2026-12-16).`
- Line 1446 (entry for row 1000): unchanged; it stays open for story 1.19.
- Line 1451 (limits entry, summary at line 1449): `Status: closed (2026-12-16; moved to accepted-limits.md, section "Story 1.16", rows 1 to 5; row 6 (limit 7) was never in this entry; Claude, accepted on Kevin's instruction, 2026-12-16).` Its summary item (3) is narrower than the row proposed below, which supersedes it.

### New entries at the end of `deferred-work.md`

Under a new heading `## Deferred from: story 1.16 build 5 evidence (2026-12-16)`:

```
- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` (deferred-intake.md, row 1254)
  summary: update to the entry at row 1254 of this file (story 1.15's hand-off of "require two-step verification for everyone" to Settings' Sign-in group): built by story 1.16. The column `require_two_step` of `installation_settings` and its reader (commit eab96f5; server-tests/two-step-everyone.test.ts "creates installation_settings.require_two_step as INTEGER NOT NULL DEFAULT 0, checked to 0 or 1, on a fresh installation (review R1-9)" and "Default: with no saved row requireTwoStep() is false and the read's Sign-in group answers requireTwoStep false; a saved row answers its…"); the save under the Sign-in version and its `setting_changed` entry (commit 060d1e3; server-tests/settings-require-two-step.test.ts "Turn on, then off: each is stored, raises the version, is named in changes and writes one setting_changed entry in wording.md's words"); the checkbox in the Sign-in group (commit fee0aeb; browser-tests/two-step-everyone.spec.mjs "Turn on (criterion 1)…" and settings.spec.mjs "The checkbox, saved off (story 1.16, criterion 1)…", in chromium and webkit-iphone). Evidence: the story 1.16 spec folder's evidence.md.
  owner: story 1.16.
  Status: closed (2026-12-16; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` (deferred-intake.md, row 1050)
  summary: update to the entry at row 1050 of this file (the offer's own set-up can lose valid recovery codes when a requirement arrives during it): built by story 1.16 build 4 (commit 5e60a98, D-15). The offer's set-up takes its own hold from "Set up two-step verification" to the recovery codes' closing button, which reads the session before releasing it. browser-tests/two-step-everyone.spec.mjs "Offer hold (D-15, row 1050): the setting turned on while the offer's set-up shows its QR step leaves the offer in place, no new set-up starts, the confirm succeeds with the scanned code, and the recovery codes stay unt…", "Offer, closing button (D-15)…", "Offer, closing reads fail (D-15)…", "Offer, cancel (D-15)…" and "Offer state read (D-15)…", and two-step-required.spec.mjs "Read across the confirm (story 1.16, ruling 2), offer: …", in chromium and webkit-iphone.
  owner: story 1.16.
  Status: closed (2026-12-16; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` (deferred-intake.md, row 1000)
  summary: update to the entry at row 1000 of this file (story 1.11's routes untested with tokens): nothing about tokens was built by story 1.16. The fragment is exported by site-studio/server/installation/twoStepRule.ts (`twoStepRequiredSql`, `twoStepOwedSql`) and the gate decides every session request with it; story 1.19 uses it to refuse a token of an account owing set-up by either source, on every route and on the MCP endpoint (Epic 11).
  owner: story 1.19.
  Status: open, deferred (2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` ("Commands run"; story 1.16 build 4's triage)
  summary: Timing-sensitive server tests fail now and then, also at d1c6f21: the default 5-second timeouts of the table sweeps in `server-tests/two-step-store.test.ts`, `signin-store.test.ts` and `invitation-store.test.ts`, and the 100 ms limit of `signin-timing.test.ts` (see also the entry at row 265). None failed in this build's one run (`npm run test:server`: 90 files, 1,501 passed, 145.85 s). Give the three table sweeps an explicit timeout and review the timing limit.
  owner: none named (proposed: story 10.1, or the next story that changes those files).
  Status: open, deferred (2026-12-16; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/tickets/story-the-invitation-path-and-open-pages-plan.md` (Review Triage Log, B4 and T4)
  summary: A set-up already scanned in My account is replaced when the requirement arrives before its code is sent. No codes are lost; a dead entry stays in the person's authenticator app. D-15's hold covers the offer's set-up from its start, not My account's.
  owner: none named (proposed: the next story that changes two-step set-up).
  Status: open, deferred (2026-12-16; low; Claude, accepted on Kevin's instruction, 2026-12-16).

- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/tickets/story-the-invitation-path-and-open-pages-plan.md` (Review Triage Log, T3)
  summary: Sign out in the set-up-only dialog works while the confirm is in flight, so the recovery codes can arrive with nowhere to show. The person can sign in and make new ones in My account.
  owner: none named (proposed: the next story that changes two-step set-up).
  Status: open, deferred (2026-12-16; low; Claude, accepted on Kevin's instruction, 2026-12-16).
```

### No change

When the confirm's reply is lost, the page posts nothing to the other tabs. Build spec 4's matrix stands ("a refused confirm, or one with no answer, posts nothing"; triage T6, lasting). It is ruled (Claude, accepted on Kevin's instruction, 2026-12-16) and recorded in `.memlog.md`. No `deferred-work.md` entry is proposed.

### Two more entries (accepted: Claude, accepted on Kevin's instruction, 2026-12-16)

**1. Update to row 375 and story 1.5 row 45 of `accepted-limits.md`.** A new entry at the end of `deferred-work.md`:

```
- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` ("The one failure")
  summary: update to the entry at row 375 of this file (Chromium fails a request with `net::ERR_NO_BUFFER_SPACE` under machine load; story 1.5 row 45 of accepted-limits.md): in the full chromium run of ten browser files on 9560fa4, browser-tests/session-use.spec.mjs "Set-up elsewhere (story 1.16, ruling 1)…" failed at opening the app: Chromium's request for the script chunk `setup-*.js` failed with `net::ERR_NO_BUFFER_SPACE` and the page showed "The projects page could not be loaded". The file alone passed in a rerun (27 of 27) and the case passed in webkit-iphone. The trace's network record shows the page's one retry (`retryPage`, site-studio/src/main.jsx 160 to 177) asking again for the projects page's own chunk and stylesheet with `?retry=1`, both answered 200; it reloads every other stylesheet that had failed, but it did not ask again for `setup-*.js`, another script chunk, so it did not recover. The code is not changed by story 1.16.
  owner: story 10.1 (as the entry at row 375).
  Status: open, deferred (2026-12-16; Claude, accepted on Kevin's instruction, 2026-12-16).
```

**2. The retry and a shared script chunk.** A new entry at the end of `deferred-work.md`:

```
- source_spec: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/evidence.md` ("The one failure")
  summary: The page's one retry (`retryPage`, site-studio/src/main.jsx 160 to 177) asks again for the page's own script chunk and reloads failed stylesheets, but not another script chunk that failed (a chunk the page shares with others). So a person whose browser drops one such request sees "The projects page could not be loaded" until they press Reload. True before story 1.16; seen in story 1.16 build 5 on `setup-*.js`.
  owner: none named.
  Status: open, deferred (2026-12-16; low; Claude, accepted on Kevin's instruction, 2026-12-16).
```

### Rows for `accepted-limits.md`

`accepted-limits.md` had no section for story 1.16, and its title said "stories 1.1 to 1.10". Applied, all as new text:

- **Title (line 1):** `# Known, accepted limits of the proof of concept (stories 1.1 to 1.10, and story 1.16)`.
- **Intro (line 3):** one sentence added at its end: "Story 1.16's section was added on 2026-12-16 from the evidence record of its spec."
- **Table of paths:** one row, with both cells in backticks, `` `S116` | `_bmad-output\specs\spec-story-1-16-require-two-step-verification-for-everyone\` ``.
- **Counts table:** one row, `| Story 1.16 | 6 |`, after "Story 1.10". The line below it, "About 290 open rows remain after merging…", becomes "About 296 open rows remain after merging (three fewer after story 1.12's closures of 2026-12-07; six more with story 1.16's limits)." The next sentence, "About 40 of them are already tracked in DW", becomes "About 45 of them are already tracked in DW" (five of the new rows carry a DW number).
- **A new section** after "Story 1.10: Administration, Users" and before "CI, Codacy and housekeeping", in the file's table form. Limit 4 of `decisions.md` (tokens) stays with story 1.19 (the row 1000 update above) and is not a row. The "Ref" column keeps each limit's number in `decisions.md`.

```
## Story 1.16: Require two-step verification for everyone

The limits are at `S116\decisions.md` ("Limits recorded"). Limits 1 to 6 were accepted with the rulings of 2026-12-14; limit 7 was accepted by the product owner on 2026-12-16. Row numbers below are this file's; "Ref" gives the number in `decisions.md`. DW numbers in this section are lines of `deferred-work.md` as of 2026-12-16 (1,451 lines), not of the 1,261-line version the legend above names.

| # | Limit | What and why | Ref | Source | Ruled | Owner | DW | Conf. |
|---|---|---|---|---|---|---|---|---|
| 1 | A deployment key lost or replaced after the setting was turned on confines every account without two-step until the operator restores it | Administrators with two-step can turn the setting off only from a session still open or after signing in with a recovery code; an administrator's two-step reset meanwhile confines its account. Widens story 1.11's limit 10 from chosen accounts to everyone without two-step. | Limit 1; D-5, D-6 | S116 `decisions.md` D-5, D-6 and limit 1 | Product owner, 2026-12-14 | None | DW 1449 | high |
| 2 | An open page that only pings `sessionUse` keeps showing its page until its next gated request or session read | Nothing is pushed to open pages when the setting is turned on. | Limit 2; D-4 | S116 `decisions.md` D-4 and limit 2 | Claude/K | None | DW 1449 | high |
| 3 | Someone holding an account's password while it owes set-up can set up two-step first and so lock the owner out; the same set-up also ends the owner's other sessions | For an administrator without two-step this is a takeover with two-step-backed rights, including turning the setting off. The confirm that completes owed set-up ends every other session of the account, the owner's included (D-19 as ruled 2026-12-14); since the extension of 2026-12-16 it also gives the confirming session a new token and, when it ended a live session, writes one `signed_out_elsewhere` entry. The `two_step_on` entry records the set-up; the owner needs another administrator's two-step reset. | Limit 3; D-1, D-19 | S116 `decisions.md` D-1, D-19 and limit 3 | Product owner, 2026-12-14 (D-19's extension, 2026-12-16) | None | DW 1449 | high |
| 4 | An open set-up-only dialog stays up after the setting is turned off until its next session read; a set-up started in it and not yet confirmed is then dropped silently | | Limit 5; D-9 | S116 `decisions.md` D-9 and limit 5 | Claude/K | None | DW 1449 | high |
| 5 | An account that signed in while required has lost its pending set-up offer when the setting is turned off; My account still offers set-up | `takeNotices` clears the offer either way. | Limit 6; D-9 | S116 `decisions.md` D-9 and limit 6 | Claude/K | None | DW 1449 | high |
| 6 | Two-step set-up that is not owed ends no other session, so an administrator who sets up their own two-step in order to turn the setting on keeps sessions opened earlier with the password alone | Someone already signed in with that password keeps full access until that session ends. "Sign out everywhere else" in My account ends such sessions. | Limit 7; D-5, D-19 | S116 `decisions.md` limit 7; `.memlog.md` 2026-12-16 | Product owner, 2026-12-16 | None | Not tracked | high |
```

Two notes for the orchestrator, outside the pasted text:

- `decisions.md`'s limit 3 now carries the wider words of row 3 (2026-12-16). They state a consequence of D-19; the product owner has been told of them. The product owner had accepted the original text of limit 3.
- In the "Ruled" column, "Product owner" stands where `accepted-limits.md`'s legend uses its own word for this value. The applied text uses the legend's word there; the other rows are as written.

## Not run or not verified

- **Not run:** the whole browser suite (CI, on the pull request); `npm run test:sites`; `npm run smoke:selfhost`; anything on Cloudflare (none planned; Ask First). The ten browser files were run once per project; only `session-use.spec.mjs` was run again, in Chromium.
- **Server and unit tests by name.** Every server test cited here is in C8, named, and passed. The other 87 server files rest on the totals of C3 (0 failed of 1,501 in 90 files). Every cited unit test is in the unit log by name and passed.
- **Not shown by an automated test:** the Activity page showing the new entry (criterion 6, only the scripted manual run); a second browser page for the open-page case (criterion 3, only the manual run); the own-flag-stays-confined part of criterion 12 and criteria 13 and 14 in a browser (server only); `signed_out_elsewhere` in a browser (server only); a stale save of this setting in a browser.
- **How the setting was turned on.** Only "Turn on (criterion 1)…" turns it on through the Settings page. Every other case that runs with it on uses the API save. "Own two-step off…", "Key refusals…", "Not required…" and "Invitation offer post…" never turn it on. `server-tests/two-step-everyone.test.ts` writes the column directly (the save route came in spec 2); `settings-require-two-step.test.ts` "Rule applied…" shows the save route and the gate together.
- **Manual confirmation** was a headless Chromium script, not Chrome by hand. Its screenshots were seen by the build session (five of seven), not by this file's author.
- **Timing flake.** No timing-sensitive server test failed in C3's one run; the proposed deferred line is from earlier sessions' reports and was not reproduced here.
- **Checks needing a person:** whether scripted headless Chromium is accepted in place of "Confirm in Chrome", or a short look by hand is wanted. (The two entries once listed as proposed, not ruled, were accepted on 2026-12-16, and the dated lines have been applied.)

## Whole-story review fixes (2026-12-16)

The whole-story review of `git diff 2efc27f..3bac743` kept 16 findings: 2 medium and 14 low, none high. It found no way past the access rule and no criterion violated. The product owner ruled finding 1 (new D-21, option (a)) and finding 9 (the three route summaries may be changed) on 2026-12-16. The fixes are in `stories/6-whole-story-review-fixes.md`, in the working tree when this section was written. Every run and result above this section stays as it was for commit `9560fa4` (some of the text above was corrected: findings 11 and 12); the runs of this section are a different set (see "Final runs").

### What changed, by finding

| # | What changed |
|---|---|
| 1 | D-21. `confirmTwoStep` sets the account's marker floor in its deciding step for every confirm that turns two-step on, owed or not, and answers a fresh marker for the confirming browser's cookie; a refused confirm changes no floor and sets no cookie. `decisions.md`, `SPEC.md` and `acceptance-trace.md` record it. `activity-secrets.test.ts` now also searches for the fresh marker. |
| 2 | The page's confirm (`src/account/twoStepClient.js`) carries `noAnswer` also for `internal_error` and for a 5xx reply with no known refusal code, so the session is read again. |
| 3 | Test assertions that could print a token, a password, a key or table rows on failure compare booleans and counts instead (browser-tests `two-step-required`, `session-use`, `two-step-everyone`; server-tests `settings-require-two-step`, `two-step-everyone`). |
| 4 | `server-tests/two-step-page-text.test.ts` gains cases for `confirmTwoStep`: the codes, a 200 without codes, an unreadable 200, a 5xx, a lost reply and a plain refusal. |
| 5 | The offer's closing button: the browser test counts the two session reads and has a case where only the first fails. |
| 6 | "Offer, closing button" waits for the session read that says set-up is owed, as "Offer hold" does, instead of waiting 500 ms. |
| 7 | `tests/access-checks.test.mjs` gains a second sweep over `server/` and `shared/` outside `twoStepRule.ts` for the two column names and the camel-case names beside a comparison, with an allow-list; the comment in `twoStepRule.ts` and `SPEC.md` now say what is true of the code. The pattern was then widened to read the setting's reader called as a method, brackets and an index in a path, and a flag alone in `if (...)` or `while (...)`; the planted TypeScript cases grew from 4 to 14 lines. |
| 8 | Two out-of-date test descriptions corrected (`two-step-required.spec.mjs`, `two-step-everyone.spec.mjs`). |
| 9 | The summaries of `twoStepConfirm`, `accounts` and `accountDetail` in `shared/routes.ts` changed; the text is in `wording.md`; `account-users-read.test.ts` pins all three. |
| 10 | Stale comments corrected (page files, `settingsStore.ts`, `twoStepRule.ts`). |
| 11 | The dated lines of this file corrected, then applied to `deferred-work.md` and `accepted-limits.md`. |
| 12 | Two false statements of this file corrected (why `two-step` was run; which criterion 14a cases owe set-up by the account's own flag). |
| 13 | Records: `SPEC.md`'s test list, a "Reused" row in `wording.md`, `brownfield.md`'s checkbox order, limit 3's wider wording in `decisions.md`. |
| 14 | No action (a hidden tab can briefly show the wrong state; it corrects itself). |
| 15 | One sentence in `site-studio/README.md`: an installation made before story 1.16 must be deleted and set up again. |
| 16 | No action (the old cookie can sign the new session out for 60 seconds; the product owner's ruling of 2026-11-28, story 1.6). |

### D-21's tests

`server-tests/two-step-everyone.test.ts`, describe "browser markers when two-step is turned on (D-21)". Each of the five tests runs twice, once for a confirm that was owed and once for one that was not:

- "Markers collected with the password alone, owed" and "…, not owed: each skips the email's wait before the confirm; after it none does, so none buys a guess at the code, and the confirming browser's fresh marker still skips the wait".
- "A refused confirm, owed" and "…, not owed: a wrong code, an expired set-up and a replaced one each set no cookie, leave the marker floor and the sign-ins under way as they were, and leave the earlier markers skipping the wait".
- "A floor already higher than the confirm's time, owed" and "…, not owed: it is kept, and the marker answered is issued at it, so it still skips the wait".
- "A confirm whose step fails after the floor is set, owed" and "…, not owed: the floor, the sessions, two-step, the sign-ins under way and the earlier markers are as they were".
- "Confirms at once, owed" and "…, not owed: of three sent together exactly one turns two-step on, and only it sets cookies".

Also in the same describe, run once (a confirm that was not owed):

- "Sign-ins under way across a confirm that was not owed: a ticket and a pending second step, each holding a different earlier marker, both go on without it, and their wrong codes count against the email together: 5 are checked in all, not 4 for each marker" (5 because the confirm's right password clears the email's count).
- "Honest sign-ins under way across a confirm that was not owed: the pending second step completes with a code from the app and the ticket with a recovery code, each browser getting a new marker".

These two cover the part D-21 gained in this round: `dropMarkersUnderWay` (`signInStore.ts`) sets `marker_id` to NULL in the account's `signin_tickets` and `signin_pending` rows, deleting none. The attacker review had shown, by a throwaway test, 21 tickets in flight with 21 earlier markers allowing 84 code guesses after a not-owed confirm, against 4 without a marker. It is Claude's reading of the product owner's ruling (a), not a separate ruling. `two-step-everyone.test.ts` now has 33 tests.

The cookie assertions of "Other sessions end, New token…" and of the not-owed case were changed to match (one cookie, the marker, on a confirm that was not owed).

### Plants

The first three plants ran when `two-step-everyone.test.ts` had 29 tests; the one on `dropMarkersUnderWay` ran at 33. The two page-client plants ran at 21 tests. All the plants on `tests/access-checks.test.mjs` ran at 19 tests, the count it has now.

Each plant was a deliberate break made to see whether the new tests notice it. All were reverted.

| Plant | Result |
|---|---|
| `setMarkerFloor` removed from the confirm | 6 of 29 tests failed; an old marker got 3 codes checked instead of 0 |
| The fresh marker signed at the decision's time instead of the stored floor | 2 failed |
| The floor set only when the confirm was owed | 3 failed |
| Both UPDATEs of `dropMarkersUnderWay` removed | 2 of 33 tests failed |
| The "success without the codes" line removed from `confirmTwoStep` (page client) | 2 of 21 failed |
| The 5xx condition removed from `confirmTwoStep` (page client) | 1 of 21 failed |
| A SQL copy of the rule in `invitationStore.ts`, and a TypeScript comparison of the flags in `projectStore.ts` | the sweep failed on each (3 of 19 tests in `tests/access-checks.test.mjs`) |
| `const planted = this.settings.requireTwoStep() && !x;` added to `projectStore.ts` (the setting's reader called as a method, a form the first pattern did not read), then removed by hand | the sweep failed: 3 of 19 tests; `git diff` on `projectStore.ts` empty afterwards |

### Reviews of this round

Four review passes, each on `opus` at medium effort: the workflow's Blind Hunter (14 findings); an attacker of D-21 (first pass: one gap, fixed as `dropMarkersUnderWay`; second pass on the fix: 21 tickets in flight now give 5 guesses, or 7 when each wait is waited out, against 84 before; an owed confirm gives 0; turning two-step off and on again gives 5, against 85); and a reader of the records, the test guards and the secrets (10 low findings). None was high or medium. The triage is in `stories/6-whole-story-review-fixes.md`.

### Final runs

Run on 2026-12-17 on the final code of the review fixes, with no code changed afterwards. They did not all pass the first time; each run is given as it was.

| Check | Result |
|---|---|
| `npm run typecheck` | passed |
| `npm test` | 1250 of 1250 |
| `npm run test:server`, run 1 | 1519 of 1522; 3 tests over the 5-second limit |
| `npm run test:server`, run 2 | 1518 of 1522; 4 tests over the 5-second limit |
| The four server files concerned, run alone | 129 of 129 |
| `npm run test:server`, run 3, with the workstation idle | 1522 of 1522 |
| `npm run build` | passed |
| Ten browser files, `webkit-iphone` | 269 of 269 |
| Ten browser files, `chromium` | 231 passed, 2 failed, 36 not run because of the two failures |
| `two-step` and `second-step`, the two files that failed, whole, `chromium` | 54 of 54 |

The ten browser files are `two-step-everyone`, `two-step-required`, `two-step`, `session-use`, `account`, `signin`, `second-step`, `account-state`, `session-in-place` and `administration`. No single `chromium` run passed all ten.

**The server failures.** Every one was "Test timed out in 5000ms"; no assertion failed. No limit was raised.

| Test | Run 1 | Run 2 | Alone | Run 3 |
|---|---|---|---|---|
| `invitation-store`, "change the invitations table only in…" | 5.0 s, failed | 8.1 s, failed | 1.7 s | 2.7 s |
| `two-step-store`, "change the two-step tables only in…" | 6.1 s, failed | 10.7 s, failed | 1.9 s | 3.1 s |
| `setup-store`, "refuse every address after 100…" | 5.1 s, failed | passed | 0.8 s | 2.0 s |
| `signin-store`, "counts as no marker when expired…" | passed | 6.0 s, failed | 0.5 s | 1.8 s |
| `signin-store`, "is changed only by completeSignIn…" | passed | 13.4 s, failed | 1.6 s | 3.6 s |

The tests run several files at once, and the times show a slow workstation; what slowed it was not found. The fixes change code that some of these tests run, and add tests to the suite, so a small part of the time may be theirs. They were not timed on `3bac743`, as none failed when run alone.

**The `chromium` failures.** Both pages showed that they could not be loaded, because Chromium itself failed one request for a static file from the local server. The other requests of the page load to that server answered 200. This is the workstation fault at row 375 of `deferred-work.md`, not an effect of the fixes.

| Test | Request | Error |
|---|---|---|
| `second-step`, "In flight, the gap…" | `/assets/Message-*.js` | `net::ERR_NO_BUFFER_SPACE` |
| `two-step`, "Offer, Skip…" | `/assets/invitation-*.css` | `net::ERR_TOO_MANY_RETRIES` |

Earlier in the round two other `chromium` tests failed once each and passed when run again: "Story 1.21 spec 4: the offer, Tab from the last item…", whose page also showed that the sign-in page could not be loaded, and "Invitation (criterion 4)" of `two-step-everyone`. No trace of either was read, so their causes are not known.

## Pull request 33, review round 1 (2026-12-17)

CodeRabbit left nine minor comments on pull request 33, all about tests. Each was checked against the code; the product owner approved fixing eight and declining one on 2026-12-17. Only tests and these records changed. No tightened test showed a fault in application code.

| # | Where | Change |
|---|---|---|
| 1 | `session-use.spec.mjs`, "Set-up elsewhere" | The test waits until the held reply has reached the page before it checks what follows. The read is now held across the confirm alone, and the test says so if the page gave the read up (it does after 5 seconds). The session-ended dialog is looked for after the set-up dialog has closed, since an ended session closes that too. |
| 2 | `two-step-everyone.spec.mjs`, "Own two-step off" | The stored Sign-in group is read before the save and compared whole afterwards; the typed invitation life always differs from the stored one. |
| 3 | `two-step-everyone.spec.mjs`, "Open page, other tab" | The project list must answer 200 with an array before the typed name is looked for; a failure prints a status or a boolean. |
| 4 | `two-step-required.spec.mjs`, "Session really ended" (nine cases) | "refused" and "no answer" wait for a session read answered signed out before the release; "no answer, no read" counts the session reads sent after the confirm and expects none. All nine check that the page had not given the confirm up itself (it does after 15 seconds). |
| 5 | `settings-require-two-step.test.ts`, `save`, `saveOk`, "Refusals carry no value" | The raw body and headers of every reply are searched for the given secrets before parsing, and the successful save is given them. Failure messages name a secret by its place, or give a status and a refusal code. |
| 6 | `two-step-everyone.test.ts`, "Exact set" | The confined account's state read, use ping, start and confirm each answer 200 with the declared reply. The check that Settings and Users stay closed to it now runs before the confirm. |
| 7 | `two-step-everyone.test.ts`, `codesChecked` | Only `signin_wait` (429) ends the count or refuses the password. The count is as it was: the code whose failure starts the wait is checked first, so it counts. The comment says so. |
| 8 | `access-checks.test.mjs`, the two-step sweep | A column name quoted straight after a dot (`u."two_step_required"`) is counted, with a test in three kinds of quote. The 20 allowed uses and their counts are unchanged. |

**Declined:** stripping `//` comments after code in the same sweep. `codeLines` reads them on purpose: they can only cause a false alarm, and stripping them risks hiding code.

### Plants

Each was a deliberate break, reverted after its run. "Old test" is the test as it was at `61718c1`, run against the same break.

| # | Break | Result | Old test |
|---|---|---|---|
| 1 | The held read answered signed in | failed at "the old cookie is signed out" | not run |
| 1 | The follow-up read answered signed out | failed: the session-ended dialog was there | not run |
| 1 | The read held 6 seconds before its release | failed, naming the cause | not run |
| 1 | The reply delayed 6 seconds after the release | not run | failed on a null answer: the fault the comment describes |
| 1 | The reply delayed 2.5 seconds after the release | passed, as it should | passed |
| 2 | A wrong baseline | failed | not run |
| 3 | The list read from a path that answers 404 | failed at the status | passed |
| 3 | A project with the typed name created | failed, printing a boolean | not run |
| 4 | No session read caused ("no answer") | failed: no signed-out read | passed |
| 4 | A session read caused in "no answer, no read" | failed at the count | not run |
| 4 | The confirm held 16 seconds | failed, naming the cause | not run |
| 5 | The deployment key in a header of the successful reply | failed, naming "secret 0" | passed |
| 5 | The deployment key in an undeclared field of the reply | failed, naming "secret 0" | not run |
| 6 | Every confirm refused `two_step_setup_expired` | failed | passed |
| 7 | The wait answered as `second_step_expired` | failed at code 4 | passed |
| 8 | The old `ignore` pattern | 1 of 20 failed | - |

Not planted: for 2, a refused save that stores the value (the refusal comes before any write, so it would need new application code); for 7, the password step refused with another code; for 5, a reply that is not JSON.

The first form of fix 4 caught the missing read only at a later check, because the page's own read after giving the confirm up satisfied the wait. The 10-second limit on the wait and the check that the confirm is still held were added for that, and the plant was run again.

### Review

Two passes, each on `opus` at medium effort: the workflow's Blind Hunter (13 findings) and a reader of the tests' soundness and secrets (6). None was high or medium. The triage is in `stories/7-pull-request-33-round-1.md`.

### Checks

Run on 2026-12-17 on the final tests, with none changed afterwards.

| Check | Result |
|---|---|
| `npm run typecheck` | passed |
| `npm test` | 1251 of 1251 |
| The two changed server files | 52 of 52 |
| `npm run test:server`, once | 1522 of 1522 |
| The three changed browser files, `webkit-iphone` | 91 of 91 |
| The three changed browser files, `chromium`, run 1 | 88 passed, 1 failed, 2 not run because of the failure |
| `two-step-everyone.spec.mjs`, the file that failed, whole, `chromium`, run 2 | 26 of 26 |

The failure was "Offer, cancel (D-15)", which this round did not change. The page showed "The sign-in page could not be loaded", and the trace shows one request, `/assets/Message-*.js`, failed with `net::ERR_NO_BUFFER_SPACE`: the workstation fault at row 375 of `deferred-work.md`. No single `chromium` run passed all three files. The whole browser suite was not run here; CI runs it.
