---
title: "Story 1.16, spec 2: The setting's save and its entry"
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
---

> **Implementer: touches the access rule and the deployment key's state — build with an Opus implementer.** Builds to D-2, D-5, D-11, D-12 (summary, log words). Needs spec 1. Owns criteria 6, 9, 10, 15; supports 1. **Frozen 2026-12-14 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** The setting can be stored but not changed.

**Approach:** `settingsSignIn` carries `requireTwoStep`; turning it on is refused when set-up is impossible or the saver has no two-step; every change is one `setting_changed` entry.

## Boundaries & Constraints

**Always:**
- `shared/settings.ts`: `require_two_step` joins `SETTING_NAMES`, `SETTING_LABELS` ("Two-step verification for everyone"), `SettingValues` (boolean), `settingValueWords` ("Required" / "Not required"), `settingChangeReply`; `settingsSignInInput` gains `requireTwoStep: z.boolean()`; `settingsSignInReply.changes` max 4. `shared/activity.ts` `describeEntry` needs no new case beyond the shared words.
- Route `settingsSignIn` keeps its class, binding and use; its summary takes `wording.md`'s text. Handler: sends `requireTwoStep` and, only when it is true, `deploymentKeyInput(env)`. Operation: when `requireTwoStep` is true, the key's state is read in the gate's one await (`gatedWithoutProject`'s fourth argument, as `requireAccountTwoStep` does); otherwise `"ready"` without reading.
- `SettingsStore.saveSignIn(input, actor, keyStatus, decideAt)`, in order: version (`settings_changed`); then, only when the stored value is off and the input on, `keyRefusal(keyStatus)` (`deployment_key_missing` / `deployment_key_mismatch`), then `two_step_self_required` when the actor has no `two_step` row (read through the D-1 module's table name); then no-op; then the write of all four values, `raiseVersion("sign_in_version")`, one entry per changed value in field order. A refusal writes nothing for any field.
- `requireTwoStep` is optional in `settingsSignInInput`: absent means unchanged (no key read, no refusal, no entry), so the page before spec 3 and the restore helpers of `settings.spec.mjs` (`SIGN_IN_DEFAULTS`) and `projects-standard-create.spec.mjs` (~73) keep working unchanged; the reply always answers it (review R2-2, R3-4).
- Tests first: new `server-tests/settings-require-two-step.test.ts`; the route-class, declaration and operations-list sweeps (`route-classes.test.ts`, `signin-declarations.test.ts`, and the lists `brownfield.md` and story 1.15 spec 3 name) adjusted only for the input field; `tests/settings-rules.test.mjs`, `tests/activity-describe.test.mjs` gain the setting.

**Ask First:** a new route, refusal code or activity kind.

**Never:** log the deployment key, its state or fingerprint; refuse turning off for the key or the actor's own state.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Turn on (criterion 6) | stored off; actor with two-step; key ready | stored on; version raised; one `setting_changed` `{ setting: "require_two_step", from: false, to: true, viaAdministration: true }`; reply's `changes` names it | N/A |
| Turn off (criterion 6) | stored on | stored off; one entry from true to false; no key read | N/A |
| No key (criterion 9) | stored off; key missing | nothing written, no entry, version unchanged | deployment_key_missing |
| Key mismatch (criterion 9) | stored off; another key | nothing written | deployment_key_mismatch |
| Own two-step off (criterion 9) | stored off; actor without `two_step` row; key ready | nothing written (the other three values too, even if changed) | two_step_self_required |
| Off with no key, no own two-step | stored on; key missing; actor without two-step | turned off | N/A |
| Routine save while on (review R1-3) | stored on; input on; key missing or mismatched; the period changed | saved; no key refusal; one entry for the period | N/A |
| Turning off after key loss (review R1-2) | stored on; key mismatched; an administrator with two-step signs in with a recovery code | the save turning it off succeeds | N/A |
| Already on | stored on; input on; actor without two-step (confined: refused by the gate before the save) | gate refusal | two_step_setup_required |
| Stale (criterion 10) | old version | nothing written | settings_changed |
| No change (criterion 10) | the stored four values | `changes: []`, no entry, no version raise, no key refusal | N/A |
| Mixed | period and the setting changed | two entries, field order | N/A |
| Standard account | | | administrator_only |
| Values (criterion 15) | every refusal | the refusal names no value; no entry text holds a key or code | N/A |

## Code Map

- `shared/settings.ts` 26–40, 215–223, 245–276, 300–311; `server/installation/settingsStore.ts` 207–246; `server/installation/Installation.ts` 335 (`settingsSignInOperationInput`), 811–821 (pattern), 871–890; `server/api/handlers.ts` 208 (`deploymentKeyInput`), 1260–1267 (pattern), 1330–1341; `shared/routes.ts` 1107–1119; `server/installation/twoStepStore.ts` 281 (`keyRefusal`, exported; import it); `browser-tests/settings.spec.mjs` and `projects-standard-create.spec.mjs` (callers without the field; must pass unchanged).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] Shared words and schemas; route, handler, operation; the save's order.
- [ ] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance Criteria:** every matrix row passes; story 1.15's Sign-in tests pass, adjusted only for the new field (each change listed).
