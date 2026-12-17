---
title: 'Story 1.17, spec 1: Email settings in the store'
type: 'feature'
created: '2026-12-17'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/wording.md'
---

> **Touches secrets and access rules: build with an Opus implementer. Owns criteria 2 and 22.**
> **Frozen 2026-12-17 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** Settings has no place for an email service, and `settings_secrets` code knows one secret.

**Approach:** Add the group's storage, rules, save and read, with its key encrypted as the map key is. Nothing is sent. Builds to D-1, D-11 (the mark's column), D-12, D-13 (the save's own part), D-14, D-15 (settings kinds), D-19.

## Boundaries & Constraints

**Always:**
- `shared/email.ts`: the services (`resend`, `postmark`) with their names, the sender's rule (set-up's `emailField`), the key's rule (trimmed, 20 to 200 visible ASCII characters), the group's input and reply schemas. The page and the server both use it.
- New `server/installation/emailStore.ts` owns `email_settings` (`id = 1`: `version` from 1, `service`, `sender`, `verified_at` (a test accepted since the last change), `accepted_at` (any message accepted), `last_failure_at`, `last_failure`). No row means off and version 1.
- Route `settingsEmail`: POST `/api/v1/settings/email`, `administratorOnly`, `bindsAccount`, `countsAsUse`. Input: `accountId`, `version`, and either `service: "off"` or a service with `sender` and an optional `key` (absent: keep the saved one). One `gatedWithoutProject` operation; the key is encrypted in `prepare` as `settingsMaps` does, with associated data `settings:email_service_key`.
- Order in the step: version; D-14's address rule when the save turns email on; a key needed (`invalid_input`, field `key`) when none is saved or the service differs from the stored one; the key guard's refusal; no change; the write.
- Any change clears `verified_at`, `accepted_at` and the last failure. `working` is `verified_at` present. Off deletes the key's row and the sender.
- `SettingsStore`'s secret insert, delete and entry take the secret's name; the maps functions behave as before.
- `settings` answers `email`: version, service, sender, key state, `working`, `lastAcceptedAt`, `lastFailure`.
- `setting_changed` gains `email_service` and `email_sender`; `setting_secret_changed` gains `email_service_key`. One entry per change, `viaAdministration`.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Answer, log or compare the key in clear; keep a key for a service other than the stored one.
- Send anything.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| First save | service, sender, key; a usable deployment key | stored `v1.…` ciphertext; the reply has the last 4 only; version 2; three entries | N/A |
| Stale, with any fault besides | an old version | nothing written | settings_changed |
| Sender changed, no key sent | a key saved | sender stored, key kept, `working` false | N/A |
| No key sent to another service (22) | service changed, no key | nothing written | invalid_input, key |
| Off | on and working | off, key row gone, sender none, three entries; needs no deployment key | N/A |
| Off when off; same values | no difference | no version, no entry | N/A |
| Deployment key missing or different | a key sent | nothing written; a standard user still gets `administrator_only` | deployment_key_missing / _mismatch |
| Public address `http:`, not loopback | turning on | nothing written; turning off allowed | email_needs_https |
| A loopback or `https:` address | turning on | saved | N/A |
| Not signed in, standard, another account's page, owing set-up, wrong origin | each | refused as every settings save | the gate's refusals; origin_refused |
| A key with a line break, a space, 19 or 201 characters | save | nothing written; the value not repeated | invalid_input, key |

## Code Map

`shared/settings.ts` (28–41, 190–270, 345), `shared/activity.ts` (details 200–224, `describeEntry` 672), `shared/routes.ts` (1081–1140), `shared/refusal.ts`; `server/installation/settingsStore.ts` (150, 165, 307–351), `Installation.ts` (315, 356, 915–937, constructor), `server/api/handlers.ts` (1354–1377).

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The code above.
- [ ] New `server-tests/email-settings.test.ts`, `tests/email-rules.test.mjs`; extend `activity-secrets.test.ts` (classify `email_settings`; a service key saved, replaced, removed), `activity-describe.test.mjs`, `settings-rules.test.mjs`, and the exact lists of `brownfield.md` section 13 for the new route.
- [ ] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.
