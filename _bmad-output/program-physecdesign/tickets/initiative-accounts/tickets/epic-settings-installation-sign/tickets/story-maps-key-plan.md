---
ticket: 5
title: "Story 1.15, spec 5: The Maps key and the settings entries"
type: 'feature'
created: '2026-12-10'
status: 'done'
route: 'dispatch'
baseline_revision: '15bd21a'
story_key: '1-15-settings-installation-sign-in-and-maps'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-15-settings-installation-sign-in-and-maps/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/brownfield.md'
---

> Builds to D-2 (Kevin's), D-9, D-10 (both Kevin's), D-11, D-12, D-13, D-15, D-19. Needs spec 4. Owns criteria 9, 10, 11, 16; supports 2, 12. **Frozen 2026-12-10 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A map key cannot be kept on the server, and nothing shows that every settings change is logged without any secret.

**Approach:** The Maps save and removal through `KeyGuard`, the last 4 characters beside the ciphertext, one entry per change, one test across every group's entries, and the secrets search extended.

## Boundaries & Constraints

**Always:**
- Route `settingsMaps` (POST `/api/v1/settings/maps`, `administratorOnly`, `bindsAccount`, `countsAsUse: true`); input `{ accountId, version, googleMapsKey: string | null }` (`null` removes); the handler adds `deploymentKeyInput(env)` only when a key is sent. Reply: the group as stored (`null` or `{ last4, savedAt, savedByName }`), version, `changes` (`saved`, `replaced`, `removed`).
- The key is trimmed (page and server) before its rule.
- `Installation.ts` `settingsMaps`: `prepare` runs `keyGuard.encrypt(deploymentKey, utf8(key), "settings:google_maps_key")` inside the `keyAttempt` pattern (`twoStepStore.ts` 310), capturing a refusal and writing nothing; `work`, after the gate admits, checks the version (`settings_changed`), then throws a captured key refusal, then calls `commit()` and `SettingsStore.saveMapKey(...)`, which upserts the `settings_secrets` row (`ciphertext`, `last4`, `saved_at`, `saved_by`, `saved_by_name`), raises `maps_version` and appends `setting_secret_changed` at `decideAt`, `viaAdministration`. `SettingsStore.removeMapKey(...)` deletes the row; removing when none is saved is a no-op (no entry, no version raise). Saving the same key again is `replaced`.
- `server-tests/settings-activity.test.ts`: one flow through every group's save checks every `setting_changed` and `setting_secret_changed` entry's from, to and words through `describeEntry`.
- `server-tests/activity-secrets.test.ts` (D-15): the flow saves a key, replaces it, removes it and saves another; the search set gains every key, every ciphertext and every key's last 4 characters; test keys carry `~` in their last 5 characters; `settings_secrets` classified secret-bearing (`ciphertext`, `last4`), `installation_settings` secret-free; the test still prints no secret on failure.
- The route-class, declaration and operations-list tests (`route-classes.test.ts`, `signin-declarations.test.ts`, `account-store.test.ts`) gain `settingsMaps`.
- Tests first; keys are generated in the test (never a real key), never printed.

**Ask First:** decrypting; a second provider.

**Never:** the key or ciphertext in any reply, entry, refusal or log line; the last 4 in an entry.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Save (criterion 9) | a 39-character test key, a deployment key | row holds `v1.…` that `KeyGuard.decrypt` with the same associated data turns back into the key; `last4` its last 4; fingerprint stored if none | N/A |
| Shown (criteria 10, 16) | the read after a save | `{ last4, savedAt, savedByName }` only; no reply in the test holds the key or ciphertext | N/A |
| Replace | a second key | `replaced`; new ciphertext and last 4; one entry | N/A |
| Remove | `null` with a key saved | row deleted; `removed`; one entry; no deployment key needed | N/A |
| Remove none | `null` with none saved | no entry, version unchanged | N/A |
| No deployment key | none given, nothing stored | refused, nothing written, no entry | deployment_key_missing |
| Other deployment key | a fingerprint stored under another key | refused, nothing written | deployment_key_mismatch |
| Fingerprint stored, no key given | a key saved earlier; the Worker now has none | refused | deployment_key_mismatch |
| Remove under another key | a key saved; the Worker's key changed | removal succeeds | N/A |
| Gate first | signed out, no deployment key; a standard user, no deployment key | `not_signed_in`; `administrator_only` | as named |
| Version first | a stale version, no deployment key | refused | settings_changed |
| Pasted with spaces | the test key with a trailing space and line break | saved as the trimmed key | N/A |
| Key bounds | 19 characters; 201; one with a space | refused, field `googleMapsKey`, value not in the reply | invalid_input |
| Stale | an old version | nothing written | settings_changed |
| Every entry (criterion 11) | each group's save in turn | one entry per changed setting with from and to; a secret's entry says only saved, replaced or removed; no-op and refused saves write none | N/A |
| No secret (criterion 11) | the secrets flow | no key, ciphertext or key's last 4 characters in any stored column of either log table | N/A |
| Standard user | a standard account saves | refused | administrator_only |

</frozen-after-approval>

## Code Map

- `keyGuard.ts` (`encrypt`, `commit`, `decrypt`), `server/auth/deploymentKey.ts`, `handlers.ts` 207, `Installation.ts` 697–701 and 736–745 (`prepare` pattern), 978; `server-tests/deployment-key.test.ts` (key fixtures), `activity-secrets.test.ts` 140–175.

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing. (Written alongside the code, not run failing against unbuilt code; deliberate breakages stand in: see the Build Record.)
- [x] The route, handler, operation and store; the entries test; the secrets search.

**Acceptance Criteria:**
- Criterion 9: "Save". Criterion 10: "Shown". Criterion 11: "Every entry", "No secret". Criterion 16: "Shown".
- Supporting 2: "Replace", "Remove". Supporting 12: "Key bounds".
- Deferred I9, I16, I18 (in part: the table classified).

**Deliberate breakages:** storing the key in clear; putting the last 4 in the entry; encrypting with empty associated data; writing the row before `commit()`.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; the secrets search covers the new table.

## Review Triage Log

Review of 2026-12-11 against `f4edf98` (the story branch where this build started; the frontmatter's `15bd21a` would include specs 1 to 4), the spec file left out of the diff. Three layers, each a subagent on `opus` at medium effort (Kevin's instruction): Blind Hunter (B, 12 findings), Edge Case Hunter (E, 5), Verification Gap (V, no gap, no other finding).

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| E1 / B2 (part) | The Maps `prepare` runs before the gate, so a signed-out or standard caller with a missing or other deployment key can write KeyGuard's once-only fault line | low | real, and named in D-9 ("KeyGuard's once-only fault line can still be written by an unadmitted caller's `prepare` … accepted (limit 9)"); the line carries no key material | rejected: accepted limit 9 |
| E2 | Unauthenticated callers drive key derivation and AES work before the gate, against `prepare`'s "cost little" | low | real: D-9 places the encryption in `prepare` beside `identify` by ruling; the derived key is cached by fingerprint in `KeyGuard`, so repeated work is one AES-GCM encryption; no rate limit exists (limit 13) | rejected: as ruled; the doc comment is patched (B2) |
| E3 | A non-key error from `encrypt` in `prepare` rejects before the gate, so a refused caller gets `internal_error` | low | real only on a crypto failure inside the runtime, never shown reachable; `internal_error` discloses nothing | rejected: unlikely, and the fix adds a branch |
| E4 / B8 | "Remove under another key" checks only `changes` and the row; a removal cannot consult the key through the route since the handler sends none | low | real: the test proved the row went but not the entry or limit 9 | **patched**: asserts the `saved`, `removed` entries, the fingerprint still stored, and a following save under the changed key refused `deployment_key_mismatch` with no row |
| E5 / B6 | `SearchSet.add` accepted any 4-character value with `~` for every kind | low | real: loosened the short-value guard for unrelated kinds | **patched**: only the two map-key last-4 kinds (`last 4 characters of map key`, `stored settings_secrets.last4`) may be 4 characters, and only with `~` |
| B1 | `keyAttempt` exported from the two-step store for the settings feature; import out of order | low | real: Settings depended on the two-step module for a key-guard helper | **patched**: moved to `keyGuard.ts`, imported from there by both |
| B2 | `gatedWithoutProject`'s doc says `prepare` is input-only cryptography and names only story 1.10 | low | real: the Maps `prepare` reads the stored fingerprint | **patched**: the comment names the Maps save, the stale read caught by `commit()`, and the fault line (limit 9) |
| B3 | `commit()`'s own refusal (two first saves under different keys racing) is untested | false | the version check runs before `commit()` in the step: of two first saves at version 1, the second is refused `settings_changed` before its `commit()`, so the race cannot reach `commit()`'s refusal through this route | rejected |
| B4 | No test shows a stale first save with a valid key leaves the fingerprint unstored | low | real: `commit()` before the version check would have passed every test | **patched**: "Stale first save" |
| B5 | "Key bounds" lacks empty, whitespace-only, control, non-ASCII, padded-bound and missing-field cases | low | `mapsKeyField` is spec 1's, unit-tested in `tests/settings-rules.test.mjs` 166–176 (bounds, a space, non-ASCII, trimming); a missing field fails the strict input schema like every route's | rejected: covered by spec 1's tests |
| B7 | The test key generator and the `~` sweep literal are copied across files | low | real duplication; the `~` guarantee the search relies on is only in `activity-secrets.test.ts`, which defines its own | rejected: no caller diverges; a shared fixture module adds surface |
| B9 | Only the read's reply was searched for more of the key than its last 4; Replace's and Pasted's save replies not at all | low | real gap in the test | **patched**: every save reply in Shown, Replace and Pasted is searched (keys, keys less last 4, ciphertexts), as booleans |
| B10 | `settings-activity.test.ts` refuses only a stale Maps save | low | real: the criterion says refused saves write none | **patched**: an `invalid_input` save and a `deployment_key_missing` save added, no entries |
| B11 | `activity-secrets.test.ts` header line past the wrap width | low | real, cosmetic | **patched**: reflowed |
| B12 | Spec boxes unticked; "`~` in their last 5" vs last 4 | false | ticking is step 5's; a `~` among the last 4 is among the last 5, so the code meets the frozen text | rejected: the fix edits this spec |

No intent gap, no bad spec, no loopback, nothing deferred.

## Build Record

Built 2026-12-11 by `bmad-build` on branch `claude/story-1-15-build-5-15df50`, from `story/1.15` = `f4edf98`. Code by the step-03 implementation subagent (Opus 5.5), which also applied the review patches; the build session read the diff against this spec and its matrix, made one change itself (`shared/activity.ts` takes `SECRET_CHANGES` from `shared/settings.ts` instead of its own copy) and ran the final checks.
- Tests: `server-tests/settings-maps.test.ts` (19 tests, every matrix row), `server-tests/settings-activity.test.ts` (one flow through every group), `server-tests/activity-secrets.test.ts` (the map-key flow and search). Not run failing against unbuilt code first; deliberate breakages, run by the subagent and restored: the key stored in clear (4 tests fail), empty associated data (4 fail). "The last 4 in the entry" is refused by the strict detail schema and the entries test; "the row before `commit()`" has no observable outcome through the route (see B3).
- Outside the Code Map: `shared/settings.ts` (the Maps input, reply, change list and associated data), `shared/routes.ts`, `keyGuard.ts` (`keyAttempt`, moved from `twoStepStore.ts`), `shared/activity.ts` (one import), and one `settingsMaps` entry in each sweep: `setup-store`, `signin-store`, `invitation-store`, `two-step-store`, `invitation-routes`, `two-step-routes` (the two store sweeps hold their deployment key in one `sweepKey`).
- The sprint-status sync was skipped: SPEC.md's "Never" says a spec build does not change `sprint-status.yaml`.
