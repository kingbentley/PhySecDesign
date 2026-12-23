# Story 1.16: wording (D-11 and D-12 ruled (a) by Kevin, 2026-12-14)

Every line this story shows or logs. "Reused" lines are unchanged and already tested; "New" lines are new wording, approved by Kevin with D-11 and D-12 (2026-12-14, "A"). Placeholders: ‹name›.

## Settings, Sign-in group (S-33; spec 3)

| Where | Text | Source |
|---|---|---|
| Checkbox label | Require two-step verification | UX S-33 ("require two-step verification"); New as a label |
| Hint under it | Everyone without two-step verification must set it up at their next request before doing anything else. Turn on your own in My account first. | New |
| Status after turning it on | Saved. Two-step verification is now required for everyone. | New (`changeSentence`'s own case, as `standard_users_create` has; review R3-5) |
| Status after turning it off | Saved. Two-step verification is no longer required for everyone. | New |
| Refused: own two-step off | Not saved: Turn on two-step verification for your own account in My account first. Nothing was changed. | Reused: `two_step_self_required` (story 1.11), with story 1.15's "Not saved: " |
| Refused: no deployment key | Not saved: Two-step verification is not available on this installation yet: it has no deployment key. Ask an administrator. | Reused: `deployment_key_missing` |
| Refused: key mismatch | Not saved: Two-step verification cannot be checked on this installation: its deployment key does not match the one its secrets were saved with. Ask an administrator to deploy it again with the original key. | Reused: `deployment_key_mismatch` |
| Stale | Not saved: these settings were changed by someone else since you opened them. (with Reload) | Reused: `SETTINGS_MESSAGES.stale` (`settingsClient.js` 47), pinned by `settings.spec.mjs` |

## Activity (spec 2)

| Where | Text | Source |
|---|---|---|
| Setting's label in Detail | Two-step verification for everyone | New (D-11) |
| Values | Required / Not required | New (D-11) |
| Entry kind | Setting changed (story 1.15's `setting_changed`) | Reused |
| Entry when a confirm that completed owed set-up ended a live session (D-19) | Signed out everywhere else; Detail: Every other session of this account ended. | Reused: story 1.6's `signed_out_elsewhere` (`shared/activity.ts`) |

## Users and the user detail (S-30; spec 3)

| Where | Text | Source |
|---|---|---|
| Chip | Required but not set up | Reused: UX 17.5, story 1.11 |
| Detail note while the setting is on | Required for everyone in Settings. | New (D-10) |
| Detail note for the account's own flag | Required by an administrator. | Reused |
| Reset confirmation, required variant | story 1.11's text ("… Two-step verification is required for them, so they must set it up again before doing anything else, from their next request.") | Reused (now also for the setting) |

## The person (S-27, S-29, the set-up-only dialog; specs 1 and 4)

| Where | Text | Source |
|---|---|---|
| Refusal of any other request while owing | Set up two-step verification to continue. An administrator requires it for your account. | Reused: `two_step_setup_required` |
| Turn off refused | An administrator requires two-step verification for your account, so it cannot be turned off. Nothing was changed. | Reused: `two_step_required` |
| My account | Required by an administrator. and the chip "Required but not set up" | Reused |
| Set-up-only dialog | story 1.11's heading, reason and Sign out | Reused |
| Invitation page | no new line: a required account goes on to the app (D-8) | — |

## Route summary (spec 2)

`settingsSignIn`: "Saves the session period, the invitation life, whether standard users may create projects and whether two-step verification is required for everyone, given the group's version; answers the group as stored and what changed." (New, declaration text only.)

Three more summaries in `shared/routes.ts` changed in the whole-story review fixes. Ruled by the product owner on 2026-12-16 (review finding 9): they are text outside this file, so they are listed here, copied exactly as the code joins them (declaration text only).

- `twoStepConfirm`: "Turns two-step verification on with the set-up's identifier and a current code; answers 10 recovery codes once. When two-step verification was required of the account, also ends its other sessions and gives this one a new cookie."
- `accounts`: "The installation's accounts, live invitations and unused password reset links, for a signed-in administrator: each account's identifier, name, email, installation role, whether it is active, version, whether two-step verification is on, its two-step requirement, its own and in effect, last sign-in and number of projects; each invitation's link identifier, email, name, role, expiry, inviter, number of projects and whether two-step verification will be required; each reset link's link identifier, account, issuer and expiry; how many active administrators there are; whether it is required for everyone; at most 2,000 of each list, saying when more exist."
- `accountDetail`: "One account, for a signed-in administrator: as in the accounts read, with each project it is a member of and its role there, the two-step requirement, whether it is required for everyone, and the account's unused password reset link."
