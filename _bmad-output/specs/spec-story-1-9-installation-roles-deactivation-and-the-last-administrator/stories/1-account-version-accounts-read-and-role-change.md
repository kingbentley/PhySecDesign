---
title: "Story 1.9, spec 1: The account version, the accounts read and the role change"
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

> Builds to D-3, D-4 (the read and the role change), D-5 (demotion), D-6 and D-12 once ruled. First spec. Takes deferred rows A2 (in part), B1, B2, B4, B5, B6.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** No one can change an installation role, and an account record has no version for an administrator's change to carry.

**Approach:** `users.version`; an `AccountAdminStore` with the accounts read and the role change on the gate, with the last-administrator rule for demotion. Covers CAP-1 and the demotion half of CAP-4.

## Boundaries & Constraints

**Always:**
- `users.version INTEGER NOT NULL DEFAULT 1` in `setupStore.ts`'s schema (D-3); `accountStore.ts` `changeName` adds 1 in its write (it still takes no version).
- Routes `accounts` (GET) and `accountRole` (POST) as D-4's table, inputs and replies in `shared/accounts.ts`; `accountRole` administratorOnly, `bindsAccount`, `countsAsUse: true`; target `userId`.
- A gated helper in `Installation.ts` for operations whose routes name no project: identify, read the clock once, then `decide` and the work in one `transactionSync` (as `gated`, without the project).
- Role change order after the gate: `account_not_found`, `user_changed`, then D-5: demoting an active administrator when no other `users` row has `role = 'administrator' AND active = 1` is `last_administrator`. Same role with the current version: success, nothing changed, version unchanged.
- `callObject`: the read idempotent; the role change never retried after a bare reset.
- New refusals `user_changed`, `last_administrator` with `wording.md`'s text.
- No role literal compared in store code (D-12); the source sweep passes unchanged, or the build record names the entry and its reason.

**Ask First:** a role other than `administrator` or `standard`; any change to story 1.6's rename route or page.

**Never:** deactivation (spec 2); `src/`, `browser-tests/`; an access check outside `gate.ts`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Read | administrator | every account with id, name, email, role, active, version, by name then email | N/A |
| Promote | A promotes standard S, current version | S administrator, version +1; S's next `invite` admitted | N/A |
| Demote | A demotes administrator B, current version | B standard, version +1; B's next `invite` `administrator_only`, B's list only B's memberships, `canCreate` false | N/A |
| Stale | version before a rename by B | nothing written | `user_changed` |
| Same role | B already standard, current version | success, version unchanged | N/A |
| Unknown | random `userId` | nothing written | `account_not_found` |
| Last administrator | only active administrator A demotes A | nothing written | `last_administrator` |
| CA-23 | A active, D deactivated by direct write in the test, invitation with role administrator unaccepted; A demotes A | nothing written | `last_administrator` |
| Two administrators | A demotes A while B is active | A standard | N/A |
| Concurrent demotions | `Promise.all`: A demotes A, A demotes B | one succeeds, one `last_administrator`, one administrator left | N/A |
| Standard user | read and role change, an Editor of a project included | nothing written | `administrator_only` |
| Signed out | each route | | `not_signed_in` |
| Other page | role change with another `accountId` | nothing written | `account_changed` |
| Self-rename | B renames self | B's version +1 | N/A |
| Bare reset | during the role change | not retried; one state | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/membershipStore.ts` (pattern: store, refusals, collator use), `Installation.ts` (`gated`, `MEMBERSHIP_ROUTES`), `gate.ts`, `setupStore.ts`, `accountStore.ts`, `server/api/handlers.ts`, `shared/routes.ts`, `shared/projects.ts` (pattern for inputs and replies), `shared/refusal.ts`, `tests/access-checks.test.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `server-tests/account-admin-store.test.ts`, `account-admin-routes.test.ts`, the demotion pair in `account-admin-concurrency.test.ts`.
- [ ] `shared/accounts.ts` (new), `shared/routes.ts`, `shared/refusal.ts`, `setupStore.ts`, `accountAdminStore.ts` (new), `accountStore.ts`, `Installation.ts`, `handlers.ts`.
- [ ] Declaration, route and operation sweeps (`brownfield.md`).

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 6: a role change decides the very next request. → Test:
- Criterion 8: the read and the role change refused to a standard user, nothing written. → Test:
- Criterion 12: a deactivated administrator and an unaccepted administrator invitation do not count. → Test:
- Supporting 1, 11, 13: role change with version; last administrator's demotion; the concurrent demotion pair. → Test:
- Deferred rows A2 (version raised by the rename), B1/B2 (not retried), B4 (column created in place), B5/B6 (flags pinned). → Test:

**Deliberate breakages:** the last-administrator count removed; the version compare removed; the role change marked idempotent; `changeName` not raising the version.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file. Re-create a local development installation afterwards (`users.version`); the build record says so.

## Done looks like

Criteria 6, 8, 12 proven; supporting tests in place; sweeps updated; no existing route's behaviour changed except `changeName` raising the version.
