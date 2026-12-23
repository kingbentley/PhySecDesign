---
ticket: 2
title: "Story 1.16, spec 2: The setting's save and its entry"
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
- [x] Tests first, run failing.
- [x] Shared words and schemas; route, handler, operation; the save's order.
- [x] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance Criteria:** every matrix row passes; story 1.15's Sign-in tests pass, adjusted only for the new field (each change listed).

## Review Triage Log

Review of 2026-12-16 over both parts (the D-19 commit before this spec, and this spec): four layers, each a subagent on `opus` (Opus 5.5) started at medium effort: Blind Hunter (B, 12 findings), Edge Case Hunter (E, 5), Verification Gap (V, 4), and an attacker of the access rule (A, 3, with 25 failed attempts). No finding breaks the access rule.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| V3 | No test that the dialog retires a session read started while the confirm is in flight | medium | With the settling call removed, the earlier test still passed; the new "during" case then fails | patch (D-19 commit): "New token" runs in both orders |
| B3 | No test of set-up that comes to be owed midway | low | Every owed-confirm test owed it before the start | patch (D-19 commit): "Owed midway" |
| B10b | `signInStore.ts`'s header names only `endOtherSessions` for rotation and for the entry | low | True since the D-19 commit | patch (D-19 commit): comments |
| B4 | A save that keeps the setting on reads the key's state and may write the guard's once-only fault line; the handler's comment said only turning it on depends on the key | low | True; the spec asks for the read whenever `requireTwoStep` is true, since only the step knows the stored value. The line holds no key material, and the public `deploymentKeyState` read can cause it too | patch: both comments say so; behaviour kept |
| V1, E1, A3a | The dialog does not post `session-changed`, so another tab of the browser with a read in flight on the old cookie can show the session-ended dialog | medium | True, a narrow race that heals at that tab's next read | defer: spec 4 (open pages), proposed in the report |
| V2, E3, E4, B1, B2, A3b | My account's and the offer's set-up do not retire reads when set-up comes to be owed midway, so the codes can leave the screen | medium | True: it needs the requirement turned on during the set-up and a read in flight across the confirm | defer: spec 4, with D-15's hold, proposed in the report |
| E2, A2 | A read sent during the confirm and answered signed out before the confirm's reply settles still ends the dialog | medium | True by reading; the password change has the same window. Needs the read handled after the commit and answered before the confirm | defer: spec 4, proposed in the report |
| V4 | Spec 4's row "Set up, then free" expects B's other tab to meet the session-ended dialog | medium | Another tab of the same browser shares the new cookie; only another browser's session ends | defer: spec 4's text, which this build may not change |
| A1 | An administrator who sets up two-step before turning the setting on (D-5 demands it) keeps sessions opened with the password alone, and the gate never confines them | medium | True; ruled: a confirm that did not owe set-up is unchanged (D-19). "Sign out everywhere else" ends them. No recorded limit names it | no code change; a limit proposed in the report |
| E5 | Another key's fingerprint could be stored between the key's read and the step | false | The saver's own `two_step` row is needed in the step, and the first such row stores the fingerprint; a stale `ready` needs the saver's own first confirm under another deployment's key inside that one await | rejected |
| B5 | The key's state is read before the gate decides, so a refused caller can cause the fault line | low | Story 1.11's `requireAccountTwoStep` pattern, which this spec names; no refusal shows the state to that caller | rejected |
| B6 | `changeSentence` has no sentence for `require_two_step` | false | Spec 3 owns it (`wording.md`, spec 3); the page does not send the field yet | rejected |
| B7 | A holder of the old cookie can sign the new session out for 60 seconds | low | Accepted limit of story 1.6 (`accepted-limits.md`); it gives no access | rejected |
| B8 | The accepted cost leaves out that the codes go unseen when the confirm's reply is lost | low | Already an accepted limit of story 1.5 (`accepted-limits.md`); the ruling's text is the product owner's | rejected; noted in the report |
| B9 | The entry looks like a deliberate "Sign out everywhere else" | low | Ruled 2026-12-16: the existing kind and detail, beside `two_step_on` | rejected |
| B10a | Spec 1 still describes `endOthersKeeping` | low | Another build's finished record; `decisions.md` D-19 has the new mechanism | rejected |
| B11 | Unticked tasks and no list of changed tests | false | Filled when the build ended, below. `baseline_commit` is kept as the workflow says | rejected |
| B12 | The "New token" browser test waits a fixed 500 ms | low | It failed in both orders without the guard, so the wait is long enough; an ignored read leaves nothing to wait for | rejected |

## Build Record

Built 2026-12-16 by `bmad-build` (BMAD 6.12.4) on branch `claude/story-1-16-build-2-968496`, from `story/1.16` at `0b2a364`, after a separate commit for D-19 as extended that day. The code of this spec was written by one step-03 subagent on `opus` (Opus 5.5); the review's patches by the session, also Opus 5.5. `sprint-status.yaml` and `deferred-work.md` were not changed (the brief's rule).

- **Checks** in `site-studio/`, on the final code: `npm run typecheck` clean; `npm test` 1,230 passed; `npm run test:server` 90 files, 1,501 passed, in one run; `npm run build` passed; browser files `settings`, `projects-standard-create` and `two-step-required` in `chromium`, 47 passed. `webkit-iphone` and the other browser files were not run.
- **Tests first:** all 19 tests of `settings-require-two-step.test.ts` failed before the implementation.
- **Field order** of the changes and entries is D-20's: period, invitation life, two-step, project creation.
- **`shared/activity.ts`** needed one line: the `setting_changed` detail schema lists each setting. `describeEntry` needed none.
- **"Off with no key, no own two-step"** is tested on the store's step: the gate confines that administrator, so no route reaches it.
- **Earlier tests changed:** `settings-sign-in.test.ts` (the route summary's new text), `tests/settings-rules.test.mjs` (the list of names and labels) and `tests/activity-describe.test.mjs` (cases added). The route-class, declaration and operations-list sweeps needed no change, since the field is optional.
