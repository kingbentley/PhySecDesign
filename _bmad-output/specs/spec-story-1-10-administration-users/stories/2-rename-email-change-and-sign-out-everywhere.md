---
title: "Story 1.10, spec 2: Rename, email change and sign out everywhere"
type: 'feature'
created: '2026-12-03'
status: 'draft'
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

> Builds to D-9, D-10, D-12 and D-14 as ruled; D-11 decides whether anything of criterion 6's log clause is built (recommended: nothing). Needs spec 1. Owns criteria 6 (in part) and 10; supports 5 and 8. Takes deferred rows A1, A4, B7. **Draft.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An administrator cannot rename a person, correct their email or sign them out everywhere.

**Approach:** Three administratorOnly routes beside story 1.9's, run in `AccountAdminStore` inside `gatedWithoutProject`; a public `SignInStore.endAllSessions`. Covers CAP-4's server part and CAP-5.

## Boundaries & Constraints

**Always:**
- Routes (`shared/routes.ts`, inputs in `shared/accounts.ts`), each administratorOnly, `bindsAccount`, `countsAsUse`, origin-checked, without `idempotent` in `callObject`:
  - `accountRename` POST `/api/v1/accounts/name` `{ accountId, userId, name, version }` (name: `personNameField`).
  - `accountEmail` POST `/api/v1/accounts/email` `{ accountId, userId, email, version }` (email: the set-up email field, normalised).
  - `accountSignOut` POST `/api/v1/accounts/sign-out` `{ accountId, userId }` (no version; D-14).
  Each answers the bare entry.
- Order after the gate: `account_not_found`; (rename, email) `user_changed` for another version; then the rule; then the write raising `users.version` (rename, email). Unchanged name or email: success, nothing written, version kept. Email: `account_email_taken` (another account, active or not) then `account_email_invited` (a live invitation: not expired, not cancelled), field `email`, nothing written.
- `SignInStore.endAllSessions(accountId, now)`, public and synchronous: the deletions of `endSessionsForDeactivation` (sessions with details rows, tombstones whose successor is one of them, pending sign-ins, tickets, account checks and password tickets, unconfirmed set-ups) without keeping any hash. `endSessionsForDeactivation` is refactored to call it after keeping its hashes, behaviour unchanged (story 1.9's tests pass untouched).
- The email change calls `endAllSessions` in its step; `accountSignOut` calls it alone; a deactivated account: success, nothing to end. Acting on oneself allowed for all three.
- Nothing else changes: two-step, recovery codes, password, memberships, sent invitations (D-12), sign-in counts and markers. No activity-log entry (D-11 (a)).
- New refusals with `wording.md`'s text; route summaries as `wording.md`.
- Each route added to `route-classes.test.ts` and `signin-declarations.test.ts`.

**Ask First:** keeping any hash after an email change; any change to `endSessionsForDeactivation`'s behaviour.

**Never:** `src/`, browser files; the person's own `accountName` route (story 1.6's D-3 reading stays).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Rename | current version, new name | entry with the name, version + 1 | N/A |
| Rename unchanged | same name | entry, version unchanged | N/A |
| Rename stale | the person renamed themselves first | refused, nothing written | `user_changed` |
| Email | current version, new email `" New@Example.org "` | stored `new@example.org`, version + 1; three sessions, a pending second step, a ticket, an account check and a set-up gone; each old cookie `not_signed_in` | N/A |
| Email, sign in after | new email, same password | 200; old email `signin_failed` | N/A |
| Email, check in flight | account check begun before; completed after | refused, nothing changed | `not_signed_in` |
| Email taken | an active, then a deactivated account's address (other case) | nothing written, sessions kept | `account_email_taken` |
| Email invited | a live invitation's address | nothing written | `account_email_invited` |
| Email, expired invitation | an expired invitation's address | succeeds | N/A |
| Email unchanged | same address, other case | success, nothing ended | N/A |
| Sign out | target with two sessions | both `not_signed_in` after; version unchanged | N/A |
| Self | administrator signs out or changes own email | own cookie `not_signed_in` after | N/A |
| Deactivated target | rename, email, sign out | succeed (sign out ends nothing) | N/A |
| Refusals | standard user; signed out; another page's account; no header; other origin; malformed field | nothing written | `administrator_only`; `not_signed_in`; `account_changed`; `origin_refused` ×2; `invalid_input` |
| Bare reset | a change through `callObject` on a reset | not retried | N/A |

</frozen-after-approval>

## Code Map

- `shared/accounts.ts`, `shared/routes.ts` (beside 752–805), `shared/refusal.ts` (two codes).
- `server/installation/signInStore.ts` `endSessionsForDeactivation` (1327), `deleteSessions` (1234, private).
- `server/installation/accountAdminStore.ts`: `rename`, `changeEmail`, `signOut`, using `checked()`.
- `server/installation/Installation.ts` (`ACCOUNT_ADMIN_ROUTES` 142, registrations 495–527), `server/api/handlers.ts` (as `accountRole` 874).
- Tests: new `server-tests/account-admin-changes.test.ts`; `route-classes.test.ts`, `signin-declarations.test.ts`; the call-retry pattern of `call-retry.test.ts` for "not retried".

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `account-admin-changes.test.ts`, the matrix, run failing.
- [ ] Shapes, routes, refusals, `endAllSessions`, store methods, handlers.

**Acceptance Criteria:**
- Criterion 6 (in part): the email change ends every session and check. → "Email", "Email, sign in after", "Email, check in flight".
- Criterion 10: → "Email taken", "Email invited".
- Supporting 5: rename and sign out. → "Rename*", "Sign out", "Deactivated target".
- Supporting 8: → "Refusals".
- Deferred A1, A4, B7: → "Rename stale", "Email" (normalised), "Email, check in flight".

**Deliberate breakages:** the email change not calling `endAllSessions`; the taken check without deactivated accounts; the rename not checking the version.

## Verification

In `site-studio/`: `npm run typecheck`, `npm test` (the source sweep), `npm run test:server`, `npm run build`. No browser file.

## Done looks like

The three changes behave as the matrix says; story 1.9's deactivation tests pass unchanged.
