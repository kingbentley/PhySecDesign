---
title: "Story 1.10, spec 1: The Users read and last sign-in"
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

> Builds to D-2, D-3, D-4, D-5 (data), D-18 and D-19 as ruled. Owns no criterion; supports 2 and 8. Takes deferred row A3. **Draft: not to be built until the rulings freeze the spec.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The Users table needs, per account, two-step state, last sign-in and memberships, and the live invitations; the `accounts` read answers none of these, is uncapped, and nothing records a last sign-in.

**Approach:** Extend `accounts` (D-2) with a 2,000-row cap per list (D-4), and add `users.last_signed_in_at` written by `writeSession` (D-3). Covers CAP-2's data.

## Boundaries & Constraints

**Always:**
- `shared/accounts.ts`: the entry gains `twoStep: boolean`, `lastSignedInAt: iso datetime | null`, `projects: [{ id, name, role: "editor" | "viewer" }]`; the reply gains `invitations: [{ email, name, role, expiresAt, invitedBy, projects: [{ id, name, role }] }]` and `truncated: boolean`; `USERS_READ_LIMIT = 2000`. The three change replies keep the bare entry `{ id, name, email, role, active, version }` (a separate schema, unchanged).
- `users.last_signed_in_at INTEGER` (nullable) in `setupStore.ts`'s table; `SignInStore.writeSession` sets it to `now` for `userId` in its step; nothing else writes it; it never raises `users.version`.
- The read in SQL: accounts with `LIMIT 2001`, a `LEFT JOIN two_step` for `twoStep`, memberships joined to `projects` (rows with a role only); invitations from `InvitationStore`: `expires_at > now AND cancelled_at IS NULL`, `LIMIT 2001`, `invitedBy` the inviter's current name from `users` (story 1.4's D-10), falling back to `inviter_name`. Never the secret hash. Sorting as today for accounts (collator, then email); invitations by email. Projects in each list sorted with story 1.7's collator. `projects` on an invitation is empty until spec 3 adds the table (the field and its schema exist now).
- The read stays one `gatedWithoutProject` operation, retried once (`idempotent: true`); its class and flags unchanged.
- No role literal in TypeScript (D-19); the read is administrator only through the gate.

**Ask First:** a change to the bare change-reply entry; an index beyond `invitations_expires_at`.

**Never:** `src/`, browser files; any other writer of `last_signed_in_at`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Fresh account | set-up only | administrator's `lastSignedInAt` = set-up time, `twoStep` false, `projects` [] | N/A |
| Sign-in | standard user signs in (with and without two-step) | `lastSignedInAt` = completion time; a password step alone writes nothing | N/A |
| Accept | invitation accepted | the new account's `lastSignedInAt` = acceptance time | N/A |
| Rotation | sign out everywhere else, password change, rotation | unchanged | N/A |
| Version | sign-in | `version` unchanged | N/A |
| Two-step | turned on, then off | `twoStep` true, then false | N/A |
| Memberships | member of two projects, one removed (role null) | only the live one listed | N/A |
| Invitations | live, expired, cancelled, used | only the live one | N/A |
| Cap | 2,001 accounts | 2,000 listed, `truncated` true; 2,000 → false | N/A |
| Standard user | the read | `administrator_only`, as before | 403 |

</frozen-after-approval>

## Code Map

- `shared/accounts.ts` (23–28): split the change entry from the read entry.
- `server/installation/setupStore.ts` (75–90): the column.
- `server/installation/signInStore.ts` `writeSession` (1208): the `UPDATE users SET last_signed_in_at = ? WHERE id = ?`.
- `server/installation/accountAdminStore.ts` `accounts()` (72): the joins, limits and flag; a new `InvitationStore.liveInvitations(now, limit)`.
- `server/installation/Installation.ts`, `server/api/handlers.ts` (865): pass the deciding time to the read.
- Tests: new `server-tests/account-users-read.test.ts`; story 1.9's `account-admin-routes.test.ts` and `account-admin-store.test.ts` where they pin the reply exactly (each change named in the record); `server-tests/signin-routes.test.ts` / `invitation-routes.test.ts` only if a last-sign-in assertion fits better there.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `account-users-read.test.ts` with the matrix's rows, run failing.
- [ ] Shapes, column, `writeSession`, read, invitations list.

**Acceptance Criteria** (proving test titles after the arrow):
- Supporting 2: each column's data. → `account-users-read.test.ts` rows Fresh account to Invitations.
- Supporting 8: the read refused for a standard user. → existing `account-admin-routes.test.ts`.
- Deferred row A3: the cap. → `account-users-read.test.ts` "Cap".

**Deliberate breakages:** `writeSession` not writing the column; the cap off by one; cancelled invitations listed.

## Verification

In `site-studio/`: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`. No browser file. Re-create the local installation afterwards and say so.

## Done looks like

The read carries everything the table shows, capped and tested; last sign-in recorded by every new session only.
