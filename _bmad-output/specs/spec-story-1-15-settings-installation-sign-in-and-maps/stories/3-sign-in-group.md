---
title: "Story 1.15, spec 3: The Sign-in group"
type: 'feature'
created: '2026-12-10'
status: 'draft'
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

> Builds to D-2, D-5 (Kevin's), D-6, D-11, D-12, D-13. Needs spec 2. Owns criteria 5, 6, 7, 14, 15; supports 2, 8, 11, 12. The creation setting is saved here; spec 4 makes it take effect. **Draft: not ruled; build only after the freeze.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The idle period and the invitation life are constants, and the creation setting has no place.

**Approach:** One administrator-only save for the Sign-in group, and the period and the life read from the store in the steps that already use the constants.

## Boundaries & Constraints

**Always:**
- Route `settingsSignIn` (POST `/api/v1/settings/sign-in`, `administratorOnly`, `bindsAccount`, `countsAsUse: true`); input `{ accountId, version, sessionIdleMinutes, invitationDays, standardUsersCreate }`; reply as spec 2's.
- `SettingsStore.saveSignIn` as spec 2's save (version, no-op, one `setting_changed` per changed value, `viaAdministration`), and, when the period grows, in the same step: delete every session whose `last_used_at` is at or before `decideAt − old period` (with its details, as the prune's own deletion does), so none revives (D-5).
- `liveSessionBindings(now)` takes the period from `SettingsStore.idleMinutes()` read in the caller's step; every caller in `brownfield.md` (the gate's session read, `liveSessionAccount`, `sessionInfo`, the session list, sign-out-others, `endSessionsForDeactivation`'s `until`, the prune) uses it. `IDLE_LIMIT_MS` stays the default.
- `createInvitation` stores `expires_at = decideAt + invitationDays() × 86,400,000`.
- Tests first: `server-tests/settings-sign-in.test.ts`; the older tests named in `brownfield.md` ("Older tests at risk", first bullet) run unchanged.

**Ask First:** a per-session stored idle end.

**Never:** a period read before the step's last await; rewriting an issued invitation's expiry; changing the 30-day limit.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Group values (criterion 5) | 480 minutes, 14 days, creation on | stored; version 2; three entries; read answers them | N/A |
| Shorter period (criterion 6) | a session last used 2 hours ago; the period set to 60 minutes | its next request (`sessionInfo`, a gated read, `recordUse`) answers signed out; a session used 10 minutes ago stays live | N/A |
| Longer period | a session last used 30 hours ago (ended under 1 day, not yet pruned); the period set to 3 days | it stays ended: deleted by the save; a session used 20 hours ago stays live and lives until 3 days after its last use | N/A |
| Gate and list agree | the period changed | the gate, the session read and the session list count the same sessions live | N/A |
| Deactivation | the period 2 hours; an account deactivated | its kept `until` is at most 2 hours after the last use | N/A |
| Prune | the period 2 hours; sessions idle 3 hours | pruned at the next prune | N/A |
| 30-day limit | the period 30 days; a session signed in 30 days ago, used a minute ago | ended (CA-47 unchanged) | N/A |
| Invitation life (criterion 7) | an invitation issued at 7 days; the life set to 2; a second issued | the first keeps its 7-day expiry; the second expires 2 days after issue | N/A |
| Period bounds (criterion 14) | 14; 15; 43,200; 43,201 minutes | 15 and 43,200 accepted; others refused, field `sessionIdleMinutes` | invalid_input |
| Invitation bounds (criterion 15) | 0; 1; 30; 31; 1.5 | 1 and 30 accepted; others refused, field `invitationDays` | invalid_input |
| No change | the stored values | no entry, no version raise, no session deleted | N/A |
| Stale | an old version | nothing written | settings_changed |
| Other group untouched | a Sign-in save | `installation_version` and `maps_version` unchanged | N/A |
| Defaults unchanged | no saved row | every older session and invitation test passes unchanged | N/A |

</frozen-after-approval>

## Code Map

- `signInStore.ts` 631–637 (`liveSessionCondition`, `liveSessionBindings`), 761 (prune), 1476, 1504–1525, 1602, 1713, 1781–1800 (`recordUse`); `gate.ts` 203; `invitationStore.ts` 323; `shared/signin.ts` 48; `shared/invitation.ts` 34.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] The save; the period through `liveSessionBindings`; the deletion on lengthening; the invitation's expiry.

**Acceptance Criteria:**
- Criterion 5: "Group values". Criterion 6: "Shorter period", "Longer period", "Gate and list agree". Criterion 7: "Invitation life". Criterion 14: "Period bounds". Criterion 15: "Invitation bounds".
- Supporting 2: "Other group untouched", "No change". Supporting 8: the creation value stored. Supporting 11: the entries. Supporting 12: the bounds rows.
- Deferred I2 (in part), I8, I10, I11, I12 (the value), I21 (in part).

**Deliberate breakages:** one caller left on `IDLE_LIMIT_MS`; no deletion on lengthening; the invitation expiry read from the constant.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes and every older session, gate and invitation test passes unchanged.
