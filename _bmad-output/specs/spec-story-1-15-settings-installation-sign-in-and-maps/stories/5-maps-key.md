---
title: "Story 1.15, spec 5: The Maps key and the settings entries"
type: 'feature'
created: '2026-12-10'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '15bd21a'
story_key: '1-15-settings-installation-sign-in-and-maps'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/brownfield.md'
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
- [ ] Tests first, run failing.
- [ ] The route, handler, operation and store; the entries test; the secrets search.

**Acceptance Criteria:**
- Criterion 9: "Save". Criterion 10: "Shown". Criterion 11: "Every entry", "No secret". Criterion 16: "Shown".
- Supporting 2: "Replace", "Remove". Supporting 12: "Key bounds".
- Deferred I9, I16, I18 (in part: the table classified).

**Deliberate breakages:** storing the key in clear; putting the last 4 in the entry; encrypting with empty associated data; writing the row before `commit()`.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; the secrets search covers the new table.
