---
ticket: 1
title: 'Story 1.17, spec 1: Email settings in the store'
type: 'feature'
created: '2026-12-17'
status: 'done'
route: 'dispatch'
baseline_revision: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/wording.md'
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
- Route `settingsEmail`: POST `/api/v1/settings/email`, `administratorOnly`, `bindsAccount`, `countsAsUse`. Input: `accountId`, `version`, and either `service: "off"` or a service with `sender` and an optional `key` (absent: keep the saved one). One `gatedWithoutProject` operation; the key is encrypted in `prepare` as `settingsMaps` does, with associated data `settings:email_service_key:resend` or `settings:email_service_key:postmark`, the service being the one saved with the key (amended 2026-12-17 by the ruling on review finding A1: Claude, accepted on Kevin's instruction; it was `settings:email_service_key` for both).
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

- [x] Tests first, run failing.
- [x] The code above.
- [x] New `server-tests/email-settings.test.ts`, `tests/email-rules.test.mjs`; extend `activity-secrets.test.ts` (classify `email_settings`; a service key saved, replaced, removed), `activity-describe.test.mjs`, `settings-rules.test.mjs`, and the exact lists of `brownfield.md` section 13 for the new route.
- [x] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Review Triage Log

Review of 2026-12-17: four layers, each a subagent on `opus` (Opus 5.5) at medium effort: Blind Hunter (B, 13 findings), Edge Case Hunter (E, 1), Verification Gap (V, 2) and an attacker of the key and the save (A, 3). None is `high`.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| V1, B2 | The fallback for a stored failure this version does not know is untested | medium | The only test that stored one stored a valid one; without the fallback the whole read fails | patch: "An unknown last failure ..." |
| V2 | Nothing shows the save is not repeated after a bare reset | medium | A repeat would answer `settings_changed`, "Nothing was changed", after a save that was stored | patch: "Not repeated ..."; it failed with `idempotent` planted in the handler |
| B9 | Two saves at once, and the guard's `commit()`, are untested | low | True of the two saves. `commit()` storing the fingerprint is shown by "Deployment key different ..." (its second part fails without it); a fingerprint stored during the await is not tested here | patch: "Two first saves at once ..." |
| B3 | The test's console check turned an `Error` into `{}` | low | A key in an error's message would have been missed. It still searches only the ciphertexts a test has read | patch: errors written out |
| B10 | `settings-client.test.mjs`'s fixtures lack the new group | low | `brownfield.md` section 13 names this file | patch |
| B12 | Comments out of date | low | `settingsStore.ts`'s head and `recordChanges` corrected. `keyAttempt`'s comment named only its earlier callers; corrected in the second commit, as the orchestrator asked | patch |
| B1, E1 | A stored service this version does not know fails the whole read, and turning off | maybe-false | Only a rollback from a build with a third service could store one; none exists. `medium` if story 1.18 makes it reachable | proposed deferred line, for story 1.18 |
| A1 | The ciphertext's associated data names the setting, not the service | low | No route can pair a key with another service; it needs a direct write to storage. The spec fixed the string | ruled yes, 2026-12-17 (Claude, accepted on Kevin's instruction): fixed in a second commit |
| B4 | No CHECK ties off to no sender; the repair branches are untested | low | Only `EmailStore` writes the table, in one step; the state is not reached | rejected |
| B5 | The operation's input would accept a deployment key without a service key | low | The handler never sends one, and an unused one has no effect | rejected |
| B6 | The encrypt and commit closure resembles the Maps save's | low | Both call the same guard functions; merging them changes the Maps operation for no behaviour | rejected |
| B7 | The sender's rule allows a comma, quotes and angle brackets | low | The rule is this spec's. A line break is refused | note for build 2 |
| B8 | No test changes a group that is on over a plain `http:` address | false | A changed address must be `https:` or loopback, so email cannot be on over one (A, question 5) | rejected |
| B11 | `changeSentence` in `SettingsPage.jsx` has no words for the new changes | false | No page sends this save before build 7 | note for build 7 |
| B13 | The shared secret functions are public, and `removeSecret` would log a removal of nothing | low | Both callers check for the row first | rejected |
| A2 | A refused save still counts as the session's use, and may write the guard's once-only log line | false | Declared behaviour, the same for the map key; the line holds no key material | rejected |
| A3 | A key refusal made before the step can name the other deployment key fault | low | Nothing is written; the same for the map key | rejected |

## Build Record

Built 2026-12-17 by `bmad-build` (BMAD 6.12.4) on branch `claude/story-1-17-build-1-19d79c`, from `story/1.17` at `c417a95`. Implementation and review fixes by one step-03 subagent on `opus` (Opus 5.5). `sprint-status.yaml` and `deferred-work.md` were not changed (the brief's rule).

- **Checks** in `site-studio/`, on the final code: `npm run typecheck` clean; `npm test` 1,269 passed; `npm run test:server` 91 files, 1,544 passed; `npm run build` passed. No browser test was run: none changes in this build.
- **Tests first** (the implementer's count): 13 of 115 unit tests and 13 server tests failed, and two server suites could not load, before the implementation.
- **The group's input and reply schemas are in `shared/settings.ts`,** not `shared/email.ts` as this spec says: the settings read needs the group's schema, which needs the version and saved-secret schemas there, so the two files would import each other while loading. `shared/email.ts` holds the services, names, the sender's and key's rules and the failure's shape. There is still one copy for the page and the server.
- **`SettingsStore.read()` answers its own three groups;** the `settingsRead` operation adds `EmailStore`'s, since that store depends on `SettingsStore`.
- **`last_failure`** holds JSON: an outcome (`refused` with its status, `unconfirmed`, `not_prepared`). The read answers `lastFailure: { at, failure }`.
- **A key sent is always a change** (`replaced`), the same key included, since keys are never compared. A sender or key sent with `off` is refused `invalid_input` on that field.
- **Associated data (A1), changed after the review** by the ruling of 2026-12-17, in a second commit: the email key's names its service, and `secretAssociatedData` does not compile for that key without one. The service comes from the checked input when saving; a later build takes it from the stored row when decrypting. The map key's string and tests are unchanged. A service key saved by the first commit alone no longer decrypts; none exists outside tests. Build 1's placements of the schemas and of the Email group in the `settingsRead` operation were accepted the same day.
- **Checks after that change:** `npm run typecheck` clean; `npm test` 1,269 passed; `npm run test:server` 91 files, 1,545 passed; `npm run build` passed. Tests first: two server tests and one unit test failed, and the typecheck gave five errors, before the change. One read-only reviewer on `opus` (Opus 5.5) at medium effort found no defect in the code; it noted that `SPEC.md` line 57 still gives the old string, which is the orchestrator's to amend.
- **Only `email_needs_https`** of the four new refusals is added; the others belong to later builds.
- **Earlier tests changed,** none weakened:
  - The new route or operation joins an exact list or sweep: `route-classes`, `signin-declarations`, `invitation-routes`, `invitation-store`, `account-store`, `setup-store`, `signin-store`, `two-step-everyone`, `two-step-routes`, `two-step-store`.
  - `settings-store` (server) and `settings-client` (unit): the read's fourth group; the first also pins the amended route summary.
  - `activity-secrets`: `email_settings` classified; a service key saved, replaced, removed and saved again, and searched for; its last 4 characters may be shorter than the search's 6, as the map key's.
  - `activity-describe`: seven cases and more schema checks; still 33 kinds.
  - `settings-rules`: names, labels, words and the read's fourth group; one title reworded.
