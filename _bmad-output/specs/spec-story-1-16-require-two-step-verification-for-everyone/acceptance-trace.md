# Story 1.16: acceptance trace (frozen 2026-12-14)

Criteria 1–8 are the story's lines in order; 9–16 follow from FR-67, FR-70, AD-12, the standing rules and this spec's decisions. Each criterion has one owning build spec; others may support it. Tests named are added by the owning spec or a supporting spec; "both" means `chromium` and `webkit-iphone`. Every browser case with the setting on is in `browser-tests/two-step-everyone.spec.mjs` (D-14).

| # | Criterion | Source | Owner | Supports | Test that shows it |
|---|---|---|---|---|---|
| 1 | Settings' Sign-in group gains "Require two-step verification" | story line 1; FR-70; S-33 | 3 | 2 | `two-step-everyone.spec.mjs` "Settings: turned on and off, with its status line" and `settings.spec.mjs` "The checkbox, saved off" (both); axe on Settings; `expectSharedClasses` |
| 2 | While on, an account without two-step must set it up at its next sign-in before anything else | story line 2; FR-67; AD-12 | 1 | 4 | `server-tests/two-step-everyone.test.ts` "Sign-in under the setting"; `browser-tests/two-step-everyone.spec.mjs` "A sign-in leads only to set-up" (both) |
| 3 | A session already signed in without it can do nothing but set it up from its next request | story line 3; AD-12 | 1 | 4 | `two-step-everyone.test.ts` "Exact set under the setting" (every gated route) and "A session open before the save"; `two-step-everyone.spec.mjs` "An open page in another tab is confined at its next request" (both) |
| 4 | A person accepting an invitation must set it up before anything else | story line 4; S-27 | 4 | 1 | `two-step-everyone.test.ts` "Acceptance under the setting" (server, spec 1); `two-step-everyone.spec.mjs` "Accepting an invitation leads to set-up, never the offer" (both) |
| 5 | Users shows "Required but not set up" for every account without it | story line 5; S-30; UX 17.5 | 3 | 1 | `two-step-everyone.test.ts` "Users read fields"; `tests/users-client.test.mjs`; `two-step-everyone.spec.mjs` "Required for everyone in the table" (both) |
| 6 | Turning the setting on or off is recorded in the activity log | story line 6; FR-71 | 2 | — | `server-tests/settings-require-two-step.test.ts` "One entry per change"; `tests/activity-describe.test.mjs` |
| 7 | While required, a user's attempt to turn two-step off is refused with the reason | story refusal 1; story 1.11's D-18 | 1 | 3 | `two-step-everyone.test.ts` "Turn off refused by the setting" (check and turn-off, before the count); `two-step-everyone.spec.mjs` "My account: Turn off refused while required for everyone" (both) |
| 8 | An administrator can still reset a user's two-step, and that user must set it up at the next sign-in | story refusal 2; CA-26 | 1 | 3 | `two-step-everyone.test.ts` "Reset under the setting"; `two-step-everyone.spec.mjs` "Reset under the setting shows the required variant" (both) |
| 9 | Turning it on is refused without a usable deployment key, and while the saving administrator's own two-step is off; nothing is written | D-5 | 2 | 3 | `settings-require-two-step.test.ts` "Turn-on refusals"; `two-step-everyone.spec.mjs` "Turning it on without your own two-step" (both) |
| 10 | The save is versioned: stale is `settings_changed`, no change writes nothing | standing rules 1, 11; story 1.15's D-12 | 2 | 3 | `settings-require-two-step.test.ts` "Stale and no change" |
| 11 | The user detail and My account show the requirement's source | UX 17.4, 17.5; D-10 | 3 | 1 | `two-step-everyone.spec.mjs` "Settings note" and criterion 7's test (both) |
| 12 | Turning it off frees accounts without their own flag from their next request; accounts with it stay confined; set-ups under way stay usable | D-9 | 1 | 4 | `two-step-everyone.test.ts` "Turning off"; `two-step-everyone.spec.mjs` "Turning it off releases an open page" (both) |
| 13 | A confined administrator cannot reach Settings; recovery leaves the setting and the recovered administrator owes set-up | D-6; story 1.13 | 1 | — | `two-step-everyone.test.ts` "Confined administrator", "Recovery under the setting" |
| 14 | One rule in six places: each place answers the same for flag × setting × two-step | D-1 | 1 | — | `two-step-everyone.test.ts` "Six places agree" |
| 14a | Completing owed set-up ends the account's other sessions | D-19 | 1 | 4 | `two-step-everyone.test.ts` "Other sessions end" |
| 15 | No secret, code or key in any entry, refusal or reply | AD-22; standing rule 14 | 2 | 1 | `server-tests/activity-secrets.test.ts` (unchanged, must pass); `settings-require-two-step.test.ts` "Refusals carry no value" |
| 16 | Deferred items taken are met; dated lines proposed | CAP-7 | 5 | 1–4 | `evidence.md` (spec 5) |

Standing rules 16 and 17 apply to every screen of specs 3 and 4: `tests/style-tokens.test.mjs`, `tests/ui-boundary.test.mjs`, `tests/shared-class-pairs.test.mjs` green; `expectSharedClasses` in each changed screen's browser file.
