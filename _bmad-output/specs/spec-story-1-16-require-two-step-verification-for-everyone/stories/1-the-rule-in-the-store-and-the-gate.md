---
title: "Story 1.16, spec 1: The rule in the store and the gate"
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
  - '{project-root}/_bmad-output/specs/spec-story-1-16-require-two-step-verification-for-everyone/brownfield.md'
---

> **Implementer: touches the access rule and the gate — build with an Opus implementer.** Builds to D-1, D-2, D-3 (data), D-4, D-6, D-7 (export), D-9, D-10 (data), D-19. Owns criteria 2, 3, 7, 8, 12, 13, 14; supports 4, 5, 15. **Frozen 2026-12-14 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** "Required and not set up" is written out six times for the account's flag alone; nothing reads an installation-wide setting.

**Approach:** Store the setting, write the rule once as SQL fragments, use them in all six places, and prove the gate's confinement with the setting on. No save yet: tests set the column directly.

## Boundaries & Constraints

**Always:**
- `installation_settings` gains `require_two_step INTEGER NOT NULL DEFAULT 0 CHECK (require_two_step IN (0, 1))`; `DEFAULT_ROW` and `raiseVersion`'s insert carry it; `SettingsStore.requireTwoStep(): boolean` reads it, false with no row. The read's `signIn` group answers `requireTwoStep` (`shared/settings.ts` `signInGroupReply`). Re-create every local installation afterwards.
- A new server module (for example `server/installation/twoStepRule.ts`) exports two SQL fragments over a users alias: `twoStepRequiredSql(u)` = the account's flag or the setting (an `EXISTS` over `installation_settings` with `id = 1 AND require_two_step = 1`), and `twoStepOwedSql(u)` = required and no `two_step` row. It imports no store (table names as strings, as `GATE_TWO_STEP_TABLE`), so `gate.ts` and `twoStepStore.ts` can both import it.
- Use them in: `gate.ts` `sessionAccount` (owed, same statement as the session); `signInStore.ts` `twoStepSetupRequired` and `takeNotices` (required); `twoStepStore.ts` `isRequired` (required: the state read's `required`, the `turn_off` check, `turnOffTwoStep`); `accountAdminStore.ts` Users read and detail (`twoStepRequiredEffective` from required; `requireTwoStepForEveryone` from the store; live invitations' `twoStepRequiredEffective` = the setting); `resetLinkStore.ts` and `adminRecoveryStore.ts` offer `CASE` (required). `shared/accounts.ts` gains the fields (D-3); `twoStepRequired` keeps its meaning.
- D-19: in `confirmTwoStep`'s step (`twoStepStore.ts` ~775–797), when the account owed set-up before the confirm (the owed fragment, read in the step before the `two_step` row is written), end every other session of the account through `SignInStore.endOtherSessions`, keeping the confirming session. A confirm by an account that did not owe set-up is unchanged.
- `AccountAdminStore.resetTwoStep` sets `two_step_offer = 1` unconditionally (~456): left as it is, since `takeNotices` answers the offer only for an account not required (one rule at the reader); the build record says so (review R1-8).
- A test pins the fragment module's table names equal to `INSTALLATION_SETTINGS_TABLE`, `TWO_STEP_TABLE` and `USERS_TABLE`, as `GATE_TWO_STEP_TABLE` is pinned; a test checks a fresh installation's `installation_settings` has `require_two_step` (`PRAGMA table_info`, as `two-step-admin.test.ts` ~283 does for `users`). An installation not re-created fails every gated request and the session read (closed, but an outage): the build checklist re-creates every local one (review R1-9).
- `SETUP_ONLY_ROUTES` and the order of `decide`'s refusals unchanged. No TypeScript compares the flags; `tests/access-checks.test.mjs`' sweep still passes.
- Tests first: new `server-tests/two-step-everyone.test.ts`, setting the column through the object's storage in the test (as `settings-store.test.ts` reaches storage), never through a route that does not exist yet.

**Ask First:** widening `SETUP_ONLY_ROUTES`; any new route.

**Never:** cache the setting; end a session because of it; log or answer a secret or code.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Six places agree (criterion 14) | flag 0/1 × setting 0/1 × `two_step` row yes/no | gate owed, session read `twoStepSetupRequired`, state read `required`, Users/detail `twoStepRequiredEffective`, `takeNotices` offer suppression and the offer `CASE`s agree with required/owed for all eight | N/A |
| Exact set under the setting (criterion 3) | setting 1, flag 0, no `two_step`; every gated route of `shared/routes.ts` | admitted only for `twoStepState`, `twoStepStart`, `twoStepConfirm`, `sessionUse`; every other refused: the `decide` loop as `two-step-admin.test.ts` ~592–600 does, and the same set sent through the Worker (each gated route's path, method and minimal valid input with the app's header) so an operation that skipped its gate call would fail (review R1-6) | two_step_setup_required |
| A session open before the save (criterion 3) | a live session; then the column set to 1 | its next gated request refused; its session read `twoStepSetupRequired: true`; the session still live (not signed out) | two_step_setup_required |
| Sign-in under the setting (criterion 2) | setting 1, account without two-step | sign-in completes with the password; no offer answered; the session is confined | N/A |
| Acceptance under the setting (supports 4) | setting 1; an invitation accepted | account and session created; the session confined; `twoStepState` admitted and answers `required: true` | N/A |
| Set up, then free | confined account confirms set-up | every route admitted from its next request for the confirming session | N/A |
| Other sessions end (D-19) | account owing; session X (owner) and session Y (a second sign-in with the password); X confirms | Y's next request and its session read answer signed out; X admitted; a confirm by an account not owing leaves its other sessions | not_signed_in (Y) |
| Turn off refused (criterion 7) | setting 1, flag 0, two-step on | `turn_off` check and `twoStepTurnOff` refused before the password is counted (counts unchanged) | two_step_required |
| Reset under the setting (criterion 8) | setting 1; an administrator resets B's two-step | reset succeeds; B's open session confined from its next request; B's next sign-in confined | N/A |
| Confined administrator (criterion 13) | setting 1; an administrator without two-step | `settings`, `settingsSignIn`, `accounts` refused | two_step_setup_required |
| Recovery under the setting (criterion 13) | setting 1; story 1.13's recovery used | setting unchanged; the recovered administrator's sign-in confined; no offer | N/A |
| Turning off (criterion 12) | setting back to 0; A (flag 0) and B (flag 1), both confined; A mid set-up | A admitted from its next request and its set-up still confirms; B still refused | two_step_setup_required (B) |
| Users read fields (supports 5) | setting 1; accounts with and without two-step; a live invitation; a deactivated account | `twoStepRequiredEffective` true for all; `requireTwoStepForEveryone` true; `twoStepRequired` unchanged | N/A |
| Default | no saved row | `requireTwoStep()` false; every story 1.11 test passes unchanged | N/A |

## Code Map

- `server/installation/settingsStore.ts` 68–105, 146–164, 310–323, 354–367; `server/installation/gate.ts` 109–122, 177–183, 221–235; `server/installation/signInStore.ts` 1195–1212, 1785, 1798–1801; `server/installation/twoStepStore.ts` 428–430, 567, 630, 822, 827; `server/installation/accountAdminStore.ts` 138–156, 186, 218; `server/installation/invitationStore.ts` 445 (`liveInvitations`); `server/installation/resetLinkStore.ts` 365; `server/installation/adminRecoveryStore.ts` 357; `shared/accounts.ts` 27, 61; `shared/settings.ts` 215–223; `server/api/handlers.ts` 242–247 (Users entry copy), 502 (session read copy).
- `twoStepStore.ts` ~775–797 (`confirmTwoStep`'s step); `signInStore.ts` `endOtherSessions` (story 1.6).
- Sweeps that enumerate tables or shapes and may need one line each: `server-tests/two-step-admin.test.ts` (`GATE_TWO_STEP_TABLE` pin ~278–283, the set-up-only loop ~592), `account-users-read.test.ts`, `settings-store.test.ts` (read shape), `activity-secrets.test.ts` (unchanged; must pass).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] The column and reader; the fragments module; the six places; the reply fields.
- [ ] Re-create local installations; `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance Criteria:** every row of the matrix passes; story 1.11's server tests pass unchanged, or each change is listed with its reason in the build record.
