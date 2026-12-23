---
ticket: 3
title: "Story 1.15, spec 3: The Sign-in group"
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

> Builds to D-2 (Kevin's), D-5 (Kevin's), D-6 (Kevin's), D-7 (the value only), D-11, D-12, D-13, D-19. Needs spec 2. Owns criteria 5, 6, 7, 14, 15; supports 2, 8, 11, 12. The creation setting is saved here; spec 4 makes it take effect. **Frozen 2026-12-10 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The idle period and the invitation life are constants, and the creation setting has no place.

**Approach:** One administrator-only save for the Sign-in group, and the period and the life read from the store in the steps that already use the constants.

## Boundaries & Constraints

**Always:**
- Route `settingsSignIn` (POST `/api/v1/settings/sign-in`, `administratorOnly`, `bindsAccount`, `countsAsUse: true`); input `{ accountId, version, sessionIdleMinutes, invitationDays, standardUsersCreate }`; reply as spec 2's.
- `SettingsStore.saveSignIn` as spec 2's save (D-2's order: version, rules, no-op; one `setting_changed` per changed value, `viaAdministration`). When the period grows, the operation in `Installation.ts` calls, in the same step, a new public synchronous `SignInStore.endIdleSessions(decideAt − old period)`, deleting every session with `last_used_at` at or before that cutoff with its details, as the prune's own deletion does, so none revives (D-5); unbatched (limit 17).
- `SettingsStore` is given to the sign-in store and the gate at construction (`Installation.ts`). `liveSessionBindings(now, idleMs)` takes the period as a required argument, read from `SettingsStore.idleMinutes()` in the caller's step; every caller in `brownfield.md` (the gate's session read, `liveSessionAccount`, `sessionInfo`, the session list, sign-out-others, `endSessionsForDeactivation`'s `until`, the prune, `accountAdminStore.ts`' `liveSessions` 510) passes it. `IDLE_LIMIT_MS` stays the default value the store answers with no saved row.
- `createInvitation` stores `expires_at = decideAt + invitationDays() × 86,400,000`.
- Tests first: `server-tests/settings-sign-in.test.ts`; the route-class, declaration and operations-list tests gain `settingsSignIn`; the older tests named in `brownfield.md` ("Older tests at risk", first bullet) run unchanged.

**Ask First:** a per-session stored idle end.

**Never:** a period read before the step's last await; rewriting an issued invitation's expiry; changing the 30-day limit.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Group values (criterion 5) | 480 minutes, 14 days, creation on | stored; version 2; three entries; read answers them | N/A |
| Shorter period (criterion 6) | a session last used 2 hours ago; the period set to 60 minutes | its next request (`sessionInfo`, a gated read, `recordUse`) answers signed out; a session used 10 minutes ago stays live | N/A |
| Longer period | a session last used 30 hours ago (ended under 1 day, not yet pruned); the period set to 3 days | it stays ended: deleted by the save; a session used 20 hours ago stays live and lives until 3 days after its last use | N/A |
| Gate and list agree | the period changed | the gate, the session read and the session list count the same sessions live | N/A |
| Deactivation | the period 2 hours; an account deactivated | its kept `until` is at most 2 hours after the last use; the `account_deactivated` entry's "Every session ended." counts exactly the sessions the gate counted live | N/A |
| Prune | the period 2 hours; sessions idle 3 hours | pruned at the next prune | N/A |
| 30-day limit | the period 30 days; a session signed in 30 days ago, used a minute ago | ended (CA-47 unchanged) | N/A |
| Invitation life (criterion 7) | an invitation issued at 7 days; the life set to 2; a second issued | the first keeps its 7-day expiry; the second expires 2 days after issue | N/A |
| Period bounds (criterion 14) | 14; 15; 43,200; 43,201 minutes | 15 and 43,200 accepted; others refused, field `sessionIdleMinutes` | invalid_input |
| Invitation bounds (criterion 15) | 0; 1; 30; 31; 1.5 | 1 and 30 accepted; others refused, field `invitationDays` | invalid_input |
| Not whole | a period of 90.5 minutes; `null` | refused, field `sessionIdleMinutes` | invalid_input |
| Stale and no change | the stored values on an old version | refused | settings_changed |
| No change | the stored values | no entry, no version raise, no session deleted | N/A |
| Stale | an old version | nothing written | settings_changed |
| Other group untouched | a Sign-in save | `installation_version` and `maps_version` unchanged | N/A |
| Defaults unchanged | no saved row | every older session and invitation test passes unchanged | N/A |

</frozen-after-approval>

## Code Map

- `accountAdminStore.ts` 10, 510–513; `signInStore.ts` 631–637, 1409 (`deleteSessions`, private) (`liveSessionCondition`, `liveSessionBindings`), 761 (prune), 1476, 1504–1525, 1602, 1713, 1781–1800 (`recordUse`); `gate.ts` 203; `invitationStore.ts` 323; `shared/signin.ts` 48; `shared/invitation.ts` 34.

**Files in scope, added 2026-12-10 (orchestrator, from builds 1 and 2's notes):**
- Spec 2's patterns to reuse: `SettingsStore` takes `(storage, activityLog)`; its private `raiseVersion(column)` (inserts the row with defaults, raising only that group's version) and `recordChanges(changes, actor, at)` (one `setting_changed` per change, `viaAdministration`, the actor's email from `users`) serve the Sign-in save; `saveInstallation` shows the order. `shared/settings.ts`' `settingChangeReply` already types `session_idle_minutes`, `invitation_days` and `standard_users_create`; the reply is `{ signIn: <the group as the read answers it>, changes }`, as `settingsInstallationReply` is `{ installation, changes }`. `server-tests/settings-installation.test.ts` has helpers to copy (`snapshot`, `entriesOf`, the whole log's length for no-ops, `stored`).
- The sweeps that enumerate every route or operation and fail on a new one, for one entry each per new route or operation (`settingsSignIn`) and nothing else in them: `route-classes.test.ts` (class list and `bindsAccount` list), `signin-declarations.test.ts` (three lists), `account-store.test.ts`, `setup-store.test.ts`, `signin-store.test.ts`, `invitation-store.test.ts`, `two-step-store.test.ts`, `invitation-routes.test.ts` (input and `prepare`), `two-step-routes.test.ts`.
- An existing test that must change only because a signature this spec changes (a store constructor, `liveSessionBindings`) may be adjusted minimally without weakening it; each such change is listed in the Build Record.

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] The save; the period through `liveSessionBindings`; the deletion on lengthening; the invitation's expiry.

**Acceptance Criteria:**
- Criterion 5: "Group values". Criterion 6: "Shorter period", "Longer period", "Gate and list agree". Criterion 7: "Invitation life". Criterion 14: "Period bounds". Criterion 15: "Invitation bounds".
- Supporting 2: "Other group untouched", "No change". Supporting 8: the creation value stored. Supporting 11: the entries. Supporting 12: the bounds rows.
- Deferred I2 (in part), I8, I10, I11, I12 (the value), I16 (its entries), I21 (in part), I22.

**Deliberate breakages:** one caller left on `IDLE_LIMIT_MS`; no deletion on lengthening; the invitation expiry read from the constant.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes and every older session, gate and invitation test passes unchanged.

## Review Triage Log

Review of 2026-12-10 against `bfcd11a` (the story branch where this build started; the frontmatter's `15bd21a` would include specs 1 and 2's reviewed code), three layers, each a subagent on `opus` at medium effort (Kevin's instruction): Blind Hunter (B, 12 findings), Edge Case Hunter (E, 1), Verification Gap (V, 1 gap and 1 other note).

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| V1 / B4 | No test sits on `endIdleSessions`' cutoff; `<=` changed to `<` would revive a session ended exactly at the old period's end | low | real: the "Longer period" sessions sit at 20 and 30 hours, far from the 24-hour edge | **patched**: test "endIdleSessions' cutoff" (cutoff deleted with its details, cutoff + 1 kept, answers 1) |
| B3 | No test shortens then lengthens, so reading the default instead of the old stored period is unchecked | low | real gap; the code reads `idleMinutes()` before the save, which is correct | **patched**: test "Shorter then longer" (60 minutes, then 1 day: a session idle 2 hours stays ended) |
| B1 | Comments in `shared/signin.ts`, `shared/invitation.ts` and the `sessions_deactivated` schema still state 24 hours and 7 days as the rule | low | real; a direct correction | **patched**: comments now call the constants the defaults of the stored settings |
| B2 | `liveSessionBindings`' comment says every caller goes through `idleLimitMs()`; the gate reads `SettingsStore.idleMinutes()` directly; the conversion is written in several places | low | the comment was wrong; the value is the same in every caller (one `idleMinutes()` read in the step) | **patched** (the comment); a shared conversion helper rejected: no caller diverges |
| B5 / V-other | `endSessionsForDeactivation`'s second insert (rotation tombstones) is untested under a stored period | low | its `MIN(r.until, …)` is bounded by the tombstone's own short `until`, so the period rarely decides it; the first insert, tested, takes the same `idleMs` variable | rejected |
| E1 / B6 | A deactivated session's kept `until` stays computed with the period at deactivation after a later change | low | this is decisions.md limit 6, accepted with the rulings | rejected (accepted limit 6) |
| B7 | `settingsSignInReply.changes` accepts other groups' settings | low | the store builds the reply; unreached state (as spec 2's B8) | rejected |
| B8 | The stale tests compare too few tables to prove nothing was written | low | the version check throws before any write in the same step; the tests compare the settings row, the whole log and the sessions | rejected |
| B9 | Invitation life untested on re-invite, acceptance after 2 days, and the entry's expiry text | low | re-invite uses the same `expiresAt`; acceptance reads the stored `expires_at`, covered by the older invitation tests | rejected |
| B10 | No route-level cases for a missing or extra field or a malformed version | low | shared schemas (`.strict()`, `settingsVersionField`) tested by spec 2 and the router tests | rejected |
| B11 | `endIdleSessions` deletes details row by row, unbounded; its count is discarded | low | decisions.md limit 17 (unbatched, accepted); the count is used by its test | rejected (accepted limit 17) |
| B12 | The spec file is left out of the review diff and reads as not started | false | the spec was excluded from the diff on purpose; its status was `in-review` and both tasks ticked when reviewed | rejected |

No intent or spec gap was found; no loopback. Nothing deferred.

## Build Record

Built 2026-12-10 by `bmad-build` on branch `claude/story-1-15-build-3-9022cd`, from `story/1.15` = `bfcd11a`. Code by the step-03 implementation subagent (Opus 5.5), which also applied the review patches; the diff was read in full against this spec and its matrix by the build session, which ran the final checks.
- Tests first: `server-tests/settings-sign-in.test.ts` (26 tests after review), 21 of 24 failing `not_found` before the operation existed.
- Deliberate breakages (run by the subagent, each restored): the gate on the constant (2 tests fail), no deletion on lengthening (1), the invitation expiry from the constant (1), `accountAdminStore.liveSessions` on the constant (1), `<` for `<=` in `endIdleSessions` (1), the default period instead of the stored one in the save (1).
- Sweeps: one `settingsSignIn` entry each in the nine files listed above, nothing else. The `signin-store.test.ts` sweep sends the period unchanged (1,440), so later operations in that sweep see the same live sessions.
- No existing test changed for a signature: no test constructs `SignInStore`, `Gate` or `InvitationStore`, or calls `liveSessionBindings`.
- `accountAdminStore.ts` reads the period through `SignInStore.idleLimitMs()` (which reads `SettingsStore.idleMinutes()` in the same step); its constructor is unchanged.
- Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and browser files `signin`, `session-use`, `session-in-place`, `invitation`, `users-invite` in Chromium and WebKit iPhone (130 passed each).
