---
title: "Story 1.10, spec 2: Rename, email change and sign out everywhere"
type: 'feature'
created: '2026-12-03'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: 'ad15532'
story_key: '1-10-administration-users'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/deferred-intake.md'
---

> Builds to D-10, D-11, D-12, D-14 and D-16 as ruled on 2026-12-03. Needs spec 1. Owns criterion 10; supports 5, 6 and 8. Takes deferred rows A1, A4, B7. **Built on Kevin's rulings of 2026-12-03 (option (a)):** the version clause of `accountEmail` (D-12), `accountSignOut` without a version (D-16), nothing cancelled (D-14), no log entry (D-13); rows marked ‡ carry them.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An administrator cannot rename a person, correct their email or sign them out everywhere.

**Approach:** Three administratorOnly routes beside story 1.9's, run in `AccountAdminStore` inside `gatedWithoutProject`; a public `SignInStore.endAllSessions`. Covers CAP-4's server part and CAP-5.

## Boundaries & Constraints

**Always:**
- Routes (`shared/routes.ts`, inputs in `shared/accounts.ts`), each administratorOnly, `bindsAccount`, `countsAsUse`, origin-checked, without `idempotent` in `callObject`, added to `route-classes.test.ts` and `signin-declarations.test.ts`:
  - `accountRename` POST `/api/v1/accounts/name` `{ accountId, userId, name, version }` (`personNameField`).
  - `accountEmail` POST `/api/v1/accounts/email` `{ accountId, userId, email, version }` (the set-up email field, normalised). ‡ D-12
  - `accountSignOut` POST `/api/v1/accounts/sign-out` `{ accountId, userId }`, no version. ‡ D-16
  Each answers the bare entry.
- Order after the gate: `account_not_found`; (rename, email) `user_changed` for another version; the rule; the write raising `users.version` (rename; email ‡ D-12). Unchanged name or email (after normalising): success, nothing written, version kept, nothing ended. Email: `account_email_taken` (another account, active or not), then `account_email_invited` (a live invitation), field `email`, nothing written.
- `SignInStore.endAllSessions(accountId)`, public and synchronous, deletes exactly what `endSessionsForDeactivation` deletes today: sessions with details rows, pending sign-ins, tickets, account checks and password tickets, unconfirmed set-ups. It keeps no hash and touches no `session_rotations` row. `endSessionsForDeactivation` keeps its hashes, then calls it; story 1.9's tests pass untouched.
- The email change, for an active account, calls `endAllSessions` in its step and clears `signin_email_failures` for the new address's email key; for a deactivated account it ends nothing and its `sessions_deactivated` rows stay. `accountSignOut` calls `endAllSessions` alone (a deactivated account: nothing). Acting on oneself allowed for all three.
- `setupStore.ts`'s header comment (21–25) names email among what raises `users.version`. ‡ D-12
- Nothing else changes: two-step, recovery codes, password, memberships, sent invitations (‡ D-14), markers. No activity-log entry (‡ D-13).
- New refusals and route summaries as `wording.md`.

**Ask First:** keeping any hash after an email change; any change to deactivation's behaviour.

**Never:** `src/`, browser files; the person's own `accountName` route.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Rename | current version, new name | entry with the name, version + 1 | N/A |
| Rename unchanged | same name | entry, version unchanged | N/A |
| Rename stale | the person renamed themselves first | nothing written | `user_changed` |
| Email | current version, `" New@Example.org "` | stored `new@example.org`, version + 1; three sessions, a pending second step, a ticket, an account check and a set-up gone; each old cookie, a 60-second tombstone included, `not_signed_in`; `session_rotations` untouched | N/A |
| Email, sign in after | new email, same password | 200; the old email `signin_failed` | N/A |
| Email, pre-locked | failures recorded against the new address before | first sign-in with it is not held by a wait | N/A |
| Email, check in flight | account check begun before, completed after | refused, nothing changed | `not_signed_in` |
| Email, sign-in in flight | password step done before, completion after | refused | `signin_failed` |
| Email taken | an active, then a deactivated account's address (other case) | nothing written, sessions kept | `account_email_taken` |
| Email invited | a live invitation's address; an expired one's | refused; succeeds | `account_email_invited`; N/A |
| Email unchanged | same address, other case | success, nothing ended | N/A |
| Email, deactivated target | deactivated account | email written; its old cookies still `access_changed` | N/A |
| Sign out | target with two sessions | both `not_signed_in`; version unchanged | N/A |
| Self | administrator signs out or changes own email | own cookie `not_signed_in` | N/A |
| Deactivated target | rename, sign out | succeed (sign out ends nothing) | N/A |
| Refusals | standard user; signed out; another page's account; no header; other origin; malformed field | nothing written | `administrator_only`; `not_signed_in`; `account_changed`; `origin_refused` ×2; `invalid_input` |
| Bare reset | a change through `callObject` on a reset | not retried | N/A |

</frozen-after-approval>

## Code Map

- `shared/accounts.ts`, `shared/routes.ts` (beside 752–805), `shared/refusal.ts`.
- `server/installation/signInStore.ts` `endSessionsForDeactivation` (1327), `deleteSessions` (1234), the email-failure table (`clearCounts`, 851).
- `server/installation/accountAdminStore.ts` (`checked()`); `setupStore.ts` header.
- `server/installation/Installation.ts` (`ACCOUNT_ADMIN_ROUTES` 142, 495–527), `server/api/handlers.ts` (as `accountRole`, 874).
- Tests: new `server-tests/account-admin-changes.test.ts`; `route-classes.test.ts`, `signin-declarations.test.ts`; `call-retry.test.ts`'s pattern for "not retried".

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `account-admin-changes.test.ts`, run failing.
- [ ] Shapes, routes, refusals, `endAllSessions`, store methods, handlers.

**Acceptance Criteria:**
- Criterion 10: → "Email taken", "Email invited".
- Supporting 6: → "Email", "Email, sign in after", "Email, check in flight".
- Supporting 5: → "Rename*", "Sign out", "Deactivated target".
- Supporting 8: → "Refusals".
- Deferred A1, A4, B7: → "Rename stale", "Email", "Email, check in flight".

**Deliberate breakages:** the email change not calling `endAllSessions`; the taken check without deactivated accounts; the rename not checking the version; `endAllSessions` deleting tombstones.

## Verification

`npm run typecheck`, `npm test` (the source sweep), `npm run test:server`, `npm run build`. No browser file.

## Done looks like

The three changes behave as the matrix says; story 1.9's deactivation tests pass unchanged.
