---
title: "Story 1.10, spec 1: The Users read and last sign-in"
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

> Builds to D-2, D-3, D-4, D-5 (data), D-21 (last sign-in) and D-22 as ruled on 2026-12-03. Owns no criterion; supports 2 and 8. Takes deferred rows A3 and B4 (the invitations list, in part). Rests on no ruling of Kevin's.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The Users table needs two-step state, last sign-in, project counts and live invitations, and a detail needs one account's memberships; the `accounts` read has none of these, is uncapped, and nothing records a last sign-in.

**Approach:** Extend `accounts` (D-2) with per-list caps in SQL order (D-4); add `accountDetail`; add `users.last_signed_in_at` written by `writeSession` (D-3). Covers CAP-2's data.

## Boundaries & Constraints

**Always:**
- `shared/accounts.ts`: the read's entry = the bare entry `{ id, name, email, role, active, version }` plus `twoStep: boolean`, `lastSignedInAt: iso datetime | null`, `projectCount: integer ≥ 0`; the reply `{ accounts, invitations, activeAdministrators, accountsTruncated, invitationsTruncated }`, an invitation `{ email, name, role, expiresAt, invitedBy, projectCount }`; `accountDetail` input `{ userId }` (account-id field), reply the read's entry plus `projects: [{ id, name, role: "editor" | "viewer" }]`; `USERS_READ_LIMIT = 2000`. The change replies keep the bare entry (its schema unchanged).
- Route `accountDetail` (GET `/api/v1/accounts/detail`, administratorOnly, no flags), retried once (`idempotent: true`); added to `route-classes.test.ts` and `signin-declarations.test.ts`. `accounts` keeps its class; both routes' summaries as `wording.md`.
- `users.last_signed_in_at INTEGER` (nullable) in `setupStore.ts`'s table; `SignInStore.writeSession` sets it to `now` in its step; nothing else writes it; it never raises `users.version`.
- The read in SQL: accounts in a subquery `ORDER BY name COLLATE NOCASE, email LIMIT 2001`; `twoStep` from `two_step`; `projectCount` counted outside the limit from memberships with a role; `activeAdministrators` a separate count over all accounts; then the kept page sorted with the collator, then email, as today. Invitations `expires_at > now AND cancelled_at IS NULL ORDER BY email LIMIT 2001`, `invitedBy` = `inviter_name` (the name stored when sent, story 1.8's D-8), `projectCount` 0 until spec 3 adds its table; never the secret hash. A 2,001st row only sets its list's flag.
- `accountDetail`: `account_not_found` for an unknown id; `projects` from memberships with a role joined to `projects`, sorted with story 1.7's collator.
- No role literal in TypeScript (D-22).

**Ask First:** a change to the bare change-reply entry; an index beyond those that exist.

**Never:** `src/`, browser files; any other writer of `last_signed_in_at`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Fresh installation | set-up only | the administrator's `lastSignedInAt` null; after their first sign-in, its time | N/A |
| Sign-in | a standard user signs in, with and without two-step | `lastSignedInAt` = completion time; a password step alone writes nothing | N/A |
| Accept | invitation accepted | the new account's `lastSignedInAt` = acceptance time | N/A |
| Rotation | sign out everywhere else, password change | unchanged | N/A |
| Version | any sign-in | `version` unchanged | N/A |
| Two-step | turned on, then off | `twoStep` true, then false | N/A |
| Memberships | member of two projects, removed from one | `projectCount` 1; detail lists the one with its role | N/A |
| Invitations | live, expired, cancelled, used | only the live one; `invitedBy` the name stored when sent | N/A |
| Cap, accounts | 2,001 accounts, several holding memberships near the cut | the first 2,000 by name and email, each with its full `projectCount`; `accountsTruncated` true; 2,000 → false | N/A |
| Cap, invitations | 2,001 live invitations | 2,000 by email; `invitationsTruncated` true | N/A |
| Administrators | three administrators, one deactivated, and the cap cutting one off | `activeAdministrators` 2 | N/A |
| Detail | unknown id; id beyond the cap | `account_not_found`; the entry | 404; N/A |
| Standard user | either read | nothing read | `administrator_only` |

</frozen-after-approval>

## Code Map

- `shared/accounts.ts` (23–28), `shared/routes.ts` (752).
- `server/installation/setupStore.ts` (75–90); `signInStore.ts` `writeSession` (1209).
- `server/installation/accountAdminStore.ts` `accounts()` (72) and a new `detail(userId)`; `InvitationStore.liveInvitations(now, limit)`.
- `server/installation/Installation.ts` (`ACCOUNT_ADMIN_ROUTES` 142), `server/api/handlers.ts` (865).
- Tests: new `server-tests/account-users-read.test.ts`; `account-admin-routes.test.ts`, `account-admin-store.test.ts` where they pin the reply (each change named).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `account-users-read.test.ts`, the matrix, run failing.
- [ ] Shapes, route, column, `writeSession`, reads.

**Acceptance Criteria:**
- Supporting 2: → rows Fresh installation to Invitations, Detail.
- Supporting 8: → "Standard user".
- Deferred row A3: → "Cap, accounts", "Cap, invitations".
- D-19's count: → "Administrators".

**Deliberate breakages:** `writeSession` not writing the column; the limit applied after a membership join; the cap off by one; cancelled invitations listed.

## Verification

In `site-studio/`: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`. No browser file. Re-create the local installation afterwards and say so.

## Done looks like

The reads carry everything the table and a detail show, capped in a stable order and tested; last sign-in recorded by every new session only.
