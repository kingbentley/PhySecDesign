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

> Builds to D-1, D-2, D-4 (deactivate, reactivate), D-5, D-6, D-8 and D-12 as ruled on 2026-12-02. Needs spec 1. Owns criteria 1, 3, 4, 9, 10, 11, 12 and 13. Takes deferred rows A3, B1, B2, B3 (the deletions), B4, B5, B6, C2.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An account cannot be deactivated, and the gate answers a deactivated account's session as if it were simply signed out.

**Approach:** Two administrator-only changes; the deactivating step ends everything the account had in flight and keeps the ended cookies' hashes; the gate answers `access_changed` for them; reactivation deletes the kept hashes. Covers CAP-2 (server part), CAP-3 (old cookies), the rest of CAP-4 and CAP-5's cancelling.

## Boundaries & Constraints

**Always:**
- Routes `accountDeactivate`, `accountReactivate` as D-4's table; administratorOnly, `bindsAccount`, `countsAsUse: true`; input checks as spec 1; refusals after the gate `account_not_found`, `user_changed` (also for a request to the current state with an old version), `last_administrator` (deactivating the last active administrator, in SQL as D-5); a request to the current state with the current version: success, nothing changed. Reactivating a deactivated administrator counts again.
- Deactivate, in one `transactionSync` after the gate: `active = 0`, version +1; `SignInStore.endSessionsForDeactivation(accountId, now)` (new, public, synchronous: copies live sessions' and live tombstones' hashes into `sessions_deactivated` with D-1's `until`, then deletes the sessions with their details, pending rows, sign-in tickets and `twoStep.deleteAccountChecks(accountId)`); the account's unused invitations marked cancelled (D-8) (`invitations.cancelled_at`, new), whose read and accept then answer `invitation_unusable`.
- `sessions_deactivated` (`token_hash` PK, `user_id`, `until`; indexes on `until` and `user_id`) owned by `SignInStore`, `SESSIONS_DEACTIVATED_TABLE` exported, created if absent beside the session tables, pruned in bounded steps with them.
- Reactivate, in one step: `active = 1`, version +1, `SignInStore.clearDeactivated(accountId)` (new, public, synchronous); no session created.
- `Gate.decide` step 2 (D-2): no live session and a kept hash with `until` after the deciding time whose account is inactive → `access_changed`; a live session of an inactive account → `access_changed`; otherwise `not_signed_in`. Before the page binding, role and project; every gated class.
- `twoStepStore.ts` `earlyAdmitted` returns null for `access_changed` as for `not_signed_in`; its `ALLOWED` count in `tests/access-checks.test.mjs` goes to 2 with the reason extended.
- `shared/refusal.ts`: `access_changed`'s comment as `wording.md`; text unchanged.
- `callObject`: both changes never retried after a bare reset.

**Ask First:** keeping session rows instead of deleting them (D-1 (b)); answering a read `not_signed_in` (D-2 (b)); any change to D-8's cancelling.

**Never:** changes to `attempt`, `complete` or `secondStep` (D-9); `src/`, `browser-tests/`; a deactivation check outside `gate.ts`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Deactivate | E has three live sessions (one just rotated, leaving a live tombstone), a fourth browser past the password step of a two-step sign-in, an open account check and an unconfirmed two-step set-up, and has sent an unused invitation; A deactivates E, current version | E inactive, version +1; sessions, details, pending, tickets, account checks, set-ups gone; four hashes kept; the invitation cancelled | N/A |
| Next request | each old cookie, the tombstoned one included, on `testProjectRead`, `testProjectChange`, `testPersonOnly`, `accountName`, `projects`; a deactivated administrator's on `accounts` | refused | `access_changed` 403 |
| Account check | E's old cookie completes the open account check | ticket consumed; refused | `access_changed` |
| Sign-out | old cookie | success, nothing ended | N/A |
| Session read | old cookie | signed out, cookie cleared | N/A |
| Invitation | the cancelled invitation's read and accept | refused | `invitation_unusable` |
| Reactivate | A reactivates E, current version | E active, version +1; kept hashes gone | N/A |
| After reactivation | each old cookie on a gated route; then a fresh sign-in | refused; the fresh sign-in succeeds | `not_signed_in` 401 |
| Begun before | the account check or set-up opened before the deactivation, completed after reactivation | refused | as the check's store answers for a missing ticket or set-up |
| Kept hash expired | deciding time after `until` | refused | `not_signed_in` |
| Last administrator | only active administrator A deactivates A | nothing written | `last_administrator` |
| CA-23 | A active, D deactivated through `accountDeactivate`, unaccepted administrator invitation; A deactivates A; D reactivated, A deactivates A | refused; then succeeds | `last_administrator` |
| Self | A deactivates A while B is active | success; A's next request | `access_changed` |
| Concurrent pairs | D-5's table, rows 2–4, each sequenced in both orders, then `Promise.all` | the second's code as the table pins; one active administrator | N/A |
| Already in state | deactivate an inactive E, current version | success, version unchanged | N/A |
| Stale | old version | nothing written | `user_changed` |
| Standard user | both routes | nothing written | `administrator_only` |
| Signed out, other page, origin | both routes | nothing written | `not_signed_in`, `account_changed`, `origin_refused` |
| Bare reset | during either change | not retried; one state | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/signInStore.ts` (`deleteSessions`, `endOthersAndRotate`, `liveSessionCondition`, `session_rotations`, `prune`), `gate.ts` (`decide`, `sessionAccount`), `twoStepStore.ts` (`earlyAdmitted`, `deleteAccountChecks`), `invitationStore.ts`, `accountAdminStore.ts` (spec 1), `Installation.ts`, `handlers.ts`, `shared/routes.ts`, `shared/accounts.ts`, `server-tests/gate-routes.test.ts`, `gate.test.ts`, `tests/access-checks.test.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `server-tests/account-deactivation.test.ts`, the rest of `account-admin-concurrency.test.ts`, additions to `account-admin-routes.test.ts`, `gate-routes.test.ts`, `gate.test.ts`, `two-step-routes.test.ts`, `invitation-routes.test.ts`.
- [ ] `signInStore.ts`, `gate.ts`, `twoStepStore.ts`, `invitationStore.ts`, `accountAdminStore.ts`, `Installation.ts`, `handlers.ts`, `shared/routes.ts`, `shared/accounts.ts`, `shared/refusal.ts`, `tests/access-checks.test.mjs` (the count).
- [ ] Declaration, route and operation sweeps.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 1: deactivate and reactivate with the version (role change from spec 1). → Test:
- Criterion 3: everything ends in the deactivating step; each old cookie refused on its next request. → Test:
- Criterion 4: old cookies refused after reactivation; a fresh sign-in succeeds; nothing begun before completes. → Test:
- Criterion 9: the gate's matrix gains a deactivated caller. → Test:
- Criterion 10: a deactivated account's change answers `access_changed`, distinct from `not_signed_in`. → Test:
- Criterion 11: the last active administrator cannot be demoted or deactivated. → Test:
- Criterion 12: a deactivated administrator and an unaccepted administrator invitation do not count. → Test:
- Criterion 13: each pair leaves one administrator, the second's code as D-5 pins, in each order. → Test:
- Deferred rows A3, B1/B2, B3 (deletions), B4, B5/B6, C2. → Test:

**Deliberate breakages:** the kept hash not written; tombstones not copied; reactivation not clearing kept hashes (old cookie `access_changed`, not `not_signed_in`); the session deletion removed; `deleteAccountChecks` not called; the count leaving out deactivation; a change marked idempotent; `earlyAdmitted` not recognising `access_changed` (ticket left unconsumed).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file. `invitations.cancelled_at` changes an existing table: re-create a local installation (standing rule 8); the build record says so.

## Done looks like

Criteria 1, 3, 4, 9, 10, 11, 12, 13 proven; the gate's story 1.9 comment replaced by the rule; sweeps updated.
