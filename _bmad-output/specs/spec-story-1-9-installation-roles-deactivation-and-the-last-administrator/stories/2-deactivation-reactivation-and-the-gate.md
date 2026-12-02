---
title: "Story 1.9, spec 2: Deactivation, reactivation and the gate"
type: 'feature'
created: '2026-12-02'
status: 'draft'
route: 'dispatch'
baseline_commit: '3e7614b'
story_key: '1-9-installation-roles-deactivation-and-the-last-administrator'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/deferred-intake.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/brownfield.md'
---

> Builds to D-1, D-2, D-4 (deactivate, reactivate), D-5, D-6, D-8 and D-12 once ruled. Needs spec 1. Takes deferred rows A3, B1, B2, B4, B5, B6.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An account cannot be deactivated, and the gate answers a deactivated account's session as if it were simply signed out.

**Approach:** Two administrator-only changes; the deactivating step ends every session of the account and keeps their hashes; the gate answers `access_changed` for them; reactivation deletes the kept hashes. Covers CAP-2 (server part), CAP-3 (old cookies) and the rest of CAP-4.

## Boundaries & Constraints

**Always:**
- Routes `accountDeactivate`, `accountReactivate` as D-4's table; administratorOnly, `bindsAccount`, `countsAsUse: true`; target `userId`; refusals after the gate `account_not_found`, `user_changed`, `last_administrator` (deactivating the last active administrator); a change to the state the account has, with the current version: success, nothing changed.
- Deactivate, in one `transactionSync` after the gate: `active = 0`, version +1; copy each live session's hash into `sessions_deactivated` with `until` = the earlier of its idle end and its 30-day end (D-1); delete the sessions through `deleteSessions`, and the account's pending second-step rows and tickets.
- `sessions_deactivated` (`token_hash` PK, `user_id`, `until`; indexes on `until` and `user_id`) owned by `SignInStore`, created if absent beside the session tables, pruned in bounded steps with them.
- Reactivate, in one step: `active = 1`, version +1, delete the account's `sessions_deactivated` rows; no session created.
- `Gate.decide` step 2 (D-2): no live session and a kept hash with `until` after the deciding time whose account is inactive → `access_changed`; a live session of an inactive account → `access_changed`; otherwise `not_signed_in`. Before the page binding, role and project. Every gated class.
- `shared/refusal.ts`: `access_changed`'s comment as `wording.md`; text unchanged.
- `callObject`: both changes never retried after a bare reset.

**Ask First:** keeping session rows instead of deleting them (D-1's option (b)); answering a read `not_signed_in` (D-2's option (b)).

**Never:** sign-in code changes (spec 3 tests them; D-9); `src/`, `browser-tests/`; a deactivation check outside `gate.ts`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Deactivate | A deactivates E (signed in from three browsers, one with a pending second step), current version | E inactive, version +1; E's sessions, details, pending rows and tickets gone; three hashes kept | N/A |
| Next request | each old cookie on `testProjectRead`, `testProjectChange`, `testPersonOnly`, `accountName`, `projects` | refused | `access_changed` 403 |
| Sign-out | old cookie on sign-out | success, nothing ended | N/A |
| Session read | old cookie | signed out | N/A |
| Reactivate | A reactivates E, current version | E active, version +1; kept hashes gone | N/A |
| After reactivation | each old cookie on a gated route | refused | `not_signed_in` 401 |
| Kept hash expired | deciding time after `until` | refused | `not_signed_in` |
| Last administrator | only active administrator A deactivates A | nothing written | `last_administrator` |
| Self | A deactivates A while B is active | success; A's next request | `access_changed` |
| Concurrent deactivations | `Promise.all`: A deactivates A, A deactivates B | one succeeds, one `last_administrator` | N/A |
| Cross demotion | `Promise.all`: A demotes B, B demotes A | first succeeds, second `administrator_only`; one administrator | N/A |
| Already in state | deactivate an inactive E, current version | success, version unchanged | N/A |
| Stale | old version | nothing written | `user_changed` |
| Standard user | both routes | nothing written | `administrator_only` |
| Bare reset | during either change | not retried; one state | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/signInStore.ts` (`deleteSessions`, `endOthersAndRotate`, `liveSessionCondition`, `prune`), `gate.ts` (`decide`, `sessionAccount`), `accountAdminStore.ts` (spec 1), `Installation.ts`, `handlers.ts`, `shared/routes.ts`, `shared/accounts.ts`, `server-tests/gate-routes.test.ts`, `gate.test.ts`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `server-tests/account-deactivation.test.ts`, the rest of `account-admin-concurrency.test.ts`, additions to `account-admin-routes.test.ts`, `gate-routes.test.ts`, `gate.test.ts`.
- [ ] `signInStore.ts`, `gate.ts`, `accountAdminStore.ts`, `Installation.ts`, `handlers.ts`, `shared/routes.ts`, `shared/accounts.ts`, `shared/refusal.ts`.
- [ ] Declaration, route and operation sweeps; the source sweep passes.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 1: deactivate and reactivate with the version (role change from spec 1). → Test:
- Criterion 3: every session ends in the deactivating step; each refused on its next request. → Test:
- Criterion 4: old cookies refused after reactivation; the person signs in again. → Test:
- Criterion 9: the gate's matrix gains a deactivated caller. → Test:
- Criterion 10: a deactivated account's change answers `access_changed`, distinct from `not_signed_in`. → Test:
- Criterion 11: the last active administrator cannot be demoted or deactivated. → Test:
- Criterion 13: two simultaneous requests leave one administrator, in each order. → Test:
- Deferred rows A3, B1/B2, B4, B5/B6. → Test:

**Deliberate breakages:** the kept hash not written; reactivation not deleting kept hashes (old cookie then `access_changed`, not `not_signed_in`); the session deletion removed (old cookie admitted after reactivation); the count leaving out deactivation; a change marked idempotent.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file.

## Done looks like

Criteria 1, 3, 4, 9, 10, 11, 13 proven; the gate's comment for story 1.9 replaced by the rule; sweeps updated.
