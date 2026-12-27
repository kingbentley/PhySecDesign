---
ticket: 3
title: "Story 1.11, spec 3: Two-step reset and requirement in the store"
type: 'feature'
created: '2026-12-04'
status: 'done'
route: 'dispatch'
baseline_revision: 'ab71555'
story_key: '1-11-administration-reset-links-and-two-step-control'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md'
---

> Builds to D-3 (the requirement's version), D-13, D-14 (data), D-15, D-16, D-18, D-19 (data), D-25, D-27 and D-28 (two-step reset on oneself) as ruled. Needs spec 2. Owns criteria 9 and 19; supports 8, 10, 11, 12 and 21. **Frozen 2026-12-04 on the rulings (all option (a)); ready for `bmad-build`.** Kevin's decisions built here: D-3, D-27.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An administrator cannot reset or require one person's two-step verification, and nothing confines a session that must set it up.

**Approach:** Two administratorOnly routes (D-13, D-15), two `users` columns, and one refusal in the gate's `decide` (D-16). Covers CAP-4's and CAP-5's server parts.

## Boundaries & Constraints

**Always:**
- `users` gains `two_step_required INTEGER NOT NULL DEFAULT 0 CHECK (two_step_required IN (0, 1))` (data format 1); `two_step_offer` came with spec 2.
- `accountTwoStepReset` POST `/api/v1/accounts/two-step/reset` `{ accountId, userId }` (no version) and `accountTwoStepRequire` POST `/api/v1/accounts/two-step/require` `{ accountId, userId, required, version }` (version checked and raised), administratorOnly, `bindsAccount`, `countsAsUse`, never retried after a bare reset, answering the detail entry; in the route tests.
- Reset, after the gate: `account_not_found`; `account_is_yours` on oneself (D-28); no `two_step` row `two_step_off`; then delete the account's `two_step`, `two_step_setups`, `recovery_codes`, account checks and `signin_pending` rows, set `two_step_offer = 1`. Sessions, password, markers, the requirement kept. A `TwoStepStore` helper does the deleting; `turnOffTwoStep` keeps its own behaviour.
- Require, after the gate: `account_not_found`; `user_changed` for another version or the value already held; for `required: true` on an account without two-step, the key's refusal (`deployment_key_missing` / `deployment_key_mismatch`) unless set-up is available (key state read before the step), and `two_step_self_required` on oneself while off; write and raise the version. Deactivated accounts allowed; removing is never refused for the key.
- `gate.ts` `decide`, after the live-session check: an account with `two_step_required = 1` and no `two_step` row is refused `two_step_setup_required` unless `gate.route` is `twoStepState`, `twoStepStart` (which carries the turn-on check), `twoStepConfirm` or `sessionUse`; `decide` never reads the body. One SQL read in the deciding step. The new code joins `RULES`' pattern in `tests/access-checks.test.mjs`; no other file decides it.
- `accountCheck` (purpose `turn_off`) and `turnOffTwoStep` refuse `two_step_required` before the password is counted.
- `confirmTwoStep` clears `two_step_offer`. The sign-in completion that writes a session answers `offerTwoStep: true` when the flag is 1 and two-step is off, and clears the flag in its step.
- `sessionReply` gains `twoStepSetupRequired: boolean` (signed in only); `twoStepStateReply` gains `required: boolean` (for My account, D-18); the Users read's entries and `accountDetail` gain `twoStepRequired`.
- New refusals and route summaries as `wording.md`. Header comments state the restore statement (D-25).

**Ask First:** ending sessions on a two-step reset; widening the allowed routes.

**Never:** `src/`, browser files; story 1.5's set-up flow itself.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Reset | two-step on, codes, a set-up, a pending second step | rows gone; offer flag 1; sessions kept; the pending second step `second_step_expired` | N/A |
| Old codes | reset, then each old recovery code (and after turning on again) | refused | `second_step_recovery_code_wrong` |
| Password alone | after reset, sign in | completes; reply `offerTwoStep: true`; next sign-in none | N/A |
| Reset, off | no two-step row | nothing written | `two_step_off` |
| Require | current version, `required: true` | flag 1, version + 1 | N/A |
| Require stale | another version; the value already held | nothing written | `user_changed` |
| Set-up only | required, no two-step; a session | a loop over every gated route in `shared/routes.ts`: each refused, `twoStepTurnOff`, `twoStepRecoveryCodes`, `signOutOthers` and `accountPassword` with their check sent included; `twoStepState`, `twoStepStart`, the turn-on check, `twoStepConfirm`, `sessionUse` admitted; session read `twoStepSetupRequired: true`; sign-out works | `two_step_setup_required` |
| Already signed in | session open, then required | its next gated request refused | `two_step_setup_required` |
| Set up | confirm two-step | next request admitted; session read `false` | N/A |
| Required, already on | required with a two-step row | nothing restricted | N/A |
| Turn off required | turn-off check and `turnOffTwoStep` | nothing written, no count raised | `two_step_required` |
| Remove | `required: false` | flag 0; turn off allowed again | N/A |
| Read fields | required and off | `twoStepRequired: true`, `twoStep: false` | N/A |
| Refusals | standard user; signed out; another page's account; no header; other origin; malformed | nothing written | `administrator_only`; `not_signed_in`; `account_changed`; `origin_refused` ×2; `invalid_input` |
| Bare reset | a change through `callObject` on a reset | not retried | N/A |
| Require impossible | no deployment key; account without two-step | nothing written | `deployment_key_missing` |
| Require self | own account, two-step off; on | refused; written | `two_step_self_required`; N/A |
| Reset self | own account | nothing written | `account_is_yours` |
| Reset, required | required account, two-step on | its kept sessions confined from their next request | `two_step_setup_required` |
| My account state | required | `twoStepState` answers `required: true` | N/A |

</frozen-after-approval>

## Code Map

- `server/installation/gate.ts` `decide` 123, `sessionAccount` 168; `tests/access-checks.test.mjs` `RULES` 42–52, `ALLOWED` 59–126.
- `server/installation/twoStepStore.ts` SCHEMA 92–135, `accountCheck` 555, `confirmTwoStep` 708, `turnOffTwoStep` 765, `ACCOUNT_CHECK_ROUTE_OF_PURPOSE` 170.
- `server/installation/signInStore.ts` `complete` 950, `secondStep` 1068, `sessionInfo` 1543; `shared/routes.ts` `sessionReply` 264.
- `server/installation/accountAdminStore.ts`, `setupStore.ts` 82–98, `Installation.ts`, `handlers.ts`.
- Tests: new `server-tests/two-step-admin.test.ts`; the spec-3 rows of `brownfield.md`'s table.
- Review A11 asked to split this spec; not split (comparable to story 1.10's spec 2; the sweep change is one pattern). If the build session judges it too large, it stops after the two routes and the read fields and reports, and the orchestrator splits the rest.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] Columns, store methods, routes, gate refusal, turn-off refusal, replies and read fields.

**Acceptance Criteria:**
- Criterion 9: → "Old codes". Criterion 19: → "Turn off required".
- Supporting 8: → "Reset", "Password alone". Supporting 10: → "Require", "Remove". Supporting 11: → "Set-up only", "Already signed in", "Set up". Supporting 12: → "Read fields".

**Deliberate breakages:** the gate check removed; `twoStepConfirm` dropped from the allowed list; reset leaving recovery codes; turn-off counting the password before refusing.

## Verification

`npm run typecheck`, `npm test` (the sweep), `npm run test:server`, `npm run build`. No browser file. Re-create every local installation (new `users` columns).

## Done looks like

The matrix passes; story 1.5's and 1.8's tests pass with only `brownfield.md`'s listed changes.
