---
ticket: 3
title: "Story 1.8, spec 3: The membership functions"
type: 'feature'
created: '2026-12-01'
status: 'done'
route: 'dispatch'
baseline_revision: 'f2817ccb55f1130192d8ee547862b6d18c14c4b0'
story_key: '1-8-project-membership-and-the-access-gate'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-8-project-membership-and-the-access-gate/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/brownfield.md'
---

> Builds to D-1 (the rows), D-2 (operations on the gate), D-9 (the binding on changes), D-10 and D-12 once ruled. Needs spec 2. Takes deferred-intake rows 1, 11 and 55 (`deferred-intake.md` routing table).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nobody can add a standard user to a project, so the gate's membership has no source.

**Approach:** Spec 2's `MembershipStore` gains four operations on the gate, with four administrator-only routes, versioned changes (standing rule 1) and their refusals. Covers CAP-3.

## Boundaries & Constraints

**Always:**
- Routes as D-10: `projectMembers` (GET), `projectMemberAdd`, `projectMemberRole`, `projectMemberRemove` (POST), class administratorOnly, `projectField: "projectId"`; the three POSTs `bindsAccount: true` and `countsAsUse: true`. Inputs and replies as D-10 (members carry `email`) in `shared/projects.ts`, with a `memberRole` enum `editor | viewer` that spec 7 reuses.
- Each operation registers the routes it accepts and calls `gate.decide` in its deciding step, in the same `transactionSync` as its read or write; it works for `admitted.actor` and records `added_by`, `added_by_name`, `added_via`, `added_at` from the actor and the deciding time. Add: `member_exists` when a row with a role exists, `account_not_found` when `memberId` names no account; a new pair gets version 1, a removed row is reused with the next version. Role: `membership_changed` when no row, a removed row or another version; the same role keeps the version, a new role adds 1. Remove: `membership_changed` likewise; sets the role to null and adds 1. Members read: rows with a role, sorted with story 1.7's collator by current name, then email.
- `callObject`: the read idempotent; the three changes never retried after a bare reset.
- Refusals `member_exists`, `account_not_found`, `membership_changed` with `wording.md`'s text.
- Operation sweeps and route sweeps (`invitation-routes`, `two-step-routes`) updated (`brownfield.md`); the restore statement as D-12.

**Ask First:** allowing a role other than Editor or Viewer; any effect on installation roles (story 1.9).

**Never:** Administration screens (story 1.12); deactivation rules (story 1.9); `src/`, `browser-tests/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Add | administrator adds a standard account as Viewer | row, version 1, adder's id and name, `via` null | N/A |
| Add twice | same member | nothing changed | `member_exists` |
| Unknown member | random `memberId` | nothing written | `account_not_found` |
| Change | Viewer → Editor with version 1 | version 2 | N/A |
| Stale change | version 1 after it became 2 | nothing changed | `membership_changed` |
| Same role | Editor → Editor, version 2 | success, version 2 | N/A |
| Remove | with the current version | role null, version raised; the member's next read of P `project_not_found` | N/A |
| Remove twice | | | `membership_changed` |
| Remove, re-add, stale page | a change with the version held from before the removal | nothing changed | `membership_changed` |
| Standard user, Editor of P | each of the four routes, known and unknown project ids | nothing written | `administrator_only` (both ids) |
| Signed out | each route | | `not_signed_in` |
| Other page's account | add with another `accountId` | nothing written | `account_changed` |
| Unknown project | administrator | | `project_not_found` |
| Next request | an Editor's `testProjectChange` (200); role set to Viewer; the very next `testProjectChange` | `access_changed`; set back to Editor: 200 | N/A |
| Bare reset | during add, role, remove | not retried; one row state | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/membershipStore.ts`, `gate.ts`, `projectStore.ts` (collator), `Installation.ts`, `server/api/handlers.ts`, `shared/routes.ts`, `shared/projects.ts`, `shared/refusal.ts`, `server-tests/gate-routes.test.ts`, `signin-helpers.ts`, the sweeps.
- As read at `3f5375b` (spec 2 merged): `MembershipStore` (`membershipStore.ts`) has the table and `membershipRow`; `Gate.decide(caller, decideAt, accepts)` already refuses `administrator_only` before looking at the project (`gate.ts` 134), so the order spec 2 could not show needs only a route of that shape. `Gate` is built after `MembershipStore` and reads it, so the store's writes take the gate's `Admitted` and the project id from the operation; `Installation.ts` identifies, reads the clock once, and calls `decide` and the store inside one `ctx.storage.transactionSync`. New operations go before `admit` in the constructor (`gate.test.ts` slices `admit`'s source up to `createInvitation`).
- `projectStore.ts` `NAME_ORDER` (the `Intl.Collator("en", { sensitivity: "accent" })` of story 1.7's D-2) is exported for the members read.
- Handlers follow `projectCreate`/`project` (`handlers.ts` 772, 784): the read `{ idempotent: true }`, the three changes without it; each passes `{ gate: context.gate, … }`.
- Pinned lists that gain the four routes or operations: `route-classes.test.ts` (`EXPECTED_CLASSES`, project-field and binding lists), `signin-declarations.test.ts` (cookie, origin-checked and counted lists), `invitation-routes.test.ts` (every route 200, operation reach), `two-step-routes.test.ts` (every route's reply holds no secret), and the operation lists and fixture sweeps in `setup-store`, `account-store`, `signin-store`, `invitation-store`, `two-step-store` (the `changedMembers` expectations become the three changes).
- Operation names: `projectMembers` (read), `addProjectMember`, `changeProjectMemberRole`, `removeProjectMember`, each accepting only its own route.

## Tasks & Acceptance

**Execution:**
- [x] Tests first: `server-tests/membership-store.test.ts`, `membership-routes.test.ts`.
- [x] `membershipStore.ts`, `Installation.ts`, `handlers.ts`, `shared/routes.ts`, `shared/projects.ts`, `shared/refusal.ts`.
- [x] Route sweeps and operation sweeps.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 3: add as Editor or Viewer, change, remove. → Test: `membership-routes.test.ts` "an administrator adds a user as Viewer and another as Editor, changes a role and removes a user; each answers the member and its version", "reads the members with a role, each with the current name and email, sorted by name with story 1.7's collator, then by email", "refuses member_exists for a member with a role and account_not_found for an unknown account, writing nothing", "reuses a removed row with the next version on an add, and refuses a change from a page holding a version from before the removal"
- Criterion 6: the very next request decided by the new role and after removal. → Test: `membership-routes.test.ts` "a role change decides that person's very next request through the gate, and a removal the one after it"
- Criterion 14: each function refused to a standard user, an Editor of the project included. → Test: `membership-routes.test.ts` "refuses a standard user, a Viewer and an Editor of the project included, administrator_only on each, for the project and for an unknown id alike, writing nothing (the role before the project)"; also "refuses each without a session, and with an ended one, not_signed_in 401", "refuses a change whose page shows another account account_changed, before the role, writing nothing", "refuses an administrator project_not_found for an unknown project on each, writing nothing"
- Criterion 18: members only in the installation object; no operation on the restore path. → Test: `membership-store.test.ts` "members live only in the installation object, whose operations include none on the restore path, and only the three changes write them"; the operation sweeps (`signin-store`, `invitation-store`, `two-step-store`: only the three changes write `project_members`; `setup-store`, `account-store`: the operation lists)
- Supporting 7: the adder recorded from the gate's actor with the name at the time. → Test: `membership-routes.test.ts` "records the adder from the gate's actor, with the name at the time; a later rename leaves it, and the next add records the new name", "takes no adder from the body: an input naming one is not valid, and nothing is written"; `membership-store.test.ts` "works for the gate's actor: the adder is the session's account and its name, whatever account the input names as the member"
- Deferred rows: 1 and 11 (changes not retried after a bare reset), 55 (a base version on every change). → Test: 1 and 11 `membership-routes.test.ts` "on addProjectMember is not retried…", "on changeProjectMemberRole is not retried…", "on removeProjectMember is not retried…", "on projectMembers is retried once and the read answers"; 55 "refuses membership_changed, writing nothing, for a change with an out-of-date version, on a removed row and on no row (row 55)"

**Deliberate breakages:** the version compare removed; versions reset on re-add; a change marked idempotent; the adder taken from `accountId` in the body.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file. The whole browser suite is not run locally: it runs in CI on the story's pull request, and the build record says so.

## Done looks like

Criteria 3, 6, 14, 18 proven; sweeps updated; no existing route behaviour changed.

## Build Record

Built 2026-12-01 on the worktree branch `claude/story-1-8-spec-3-236552`, cut from `story/1.8` at `3f5375b` (specs 1 and 2 merged). The frontmatter's `baseline_commit` is kept as written (`f2817cc`, the story's code baseline); the review diff was taken from `3f5375b`, so the reviewers read this spec's changes only. The frozen spec was taken as approved (the orchestrator froze it with the rulings), so step 2's checkpoint was not held; as in spec 2, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent.

- **What was built.**
  - `shared/projects.ts`: `memberRole` (`editor | viewer`, for spec 7 too), `membershipVersionField`, the four inputs (`projectMembersInput`, `projectMemberAddInput`, `projectMemberRoleInput`, `projectMemberRemoveInput`) and replies (`projectMembersReply` with `addedAt`, `projectMemberReply`, `projectMemberRemoveReply`) of D-10.
  - `shared/refusal.ts`: `member_exists` (409), `account_not_found` (404), `membership_changed` (409), with `wording.md`'s text.
  - `shared/routes.ts`: `projectMembers` (GET `/api/v1/project/members`), `projectMemberAdd` (POST, same path), `projectMemberRole` (POST `/members/role`), `projectMemberRemove` (POST `/members/remove`); all administratorOnly with `projectField: "projectId"`; the three POSTs `bindsAccount: true`, `countsAsUse: true`.
  - `server/installation/membershipStore.ts`: `members` (rows with a role, joined to `users` for the current name and email, sorted by `NAME_ORDER` then email), `addMember` (`account_not_found`, `member_exists`; version 1 for a new pair, the next version on a removed row; the adder's id, name and via from the actor; `added_at` the deciding time), `changeRole` (`membership_changed` for no row, a removed row or another version; the same role keeps the version and writes nothing), `removeMember` (role null, version + 1). The restore statement (D-12) is in its header.
  - `server/installation/Installation.ts`: four operations, `projectMembers`, `addProjectMember`, `changeProjectMemberRole`, `removeProjectMember`, each accepting only its own route (`MEMBERSHIP_ROUTES`), through one private `gated` helper: `identify` (the only await), one reading of the clock, then `decide` and the store's work inside one `transactionSync`. Registered before `admit`.
  - `server/installation/projectStore.ts`: `NAME_ORDER` exported (unchanged).
  - `server/api/handlers.ts`: the four handlers, passing `context.gate` unchanged; the read `idempotent`, the changes not.
- **Spec 2's two leftovers.** (1) The administrator-only order (role before project) is shown by "refuses a standard user, a Viewer and an Editor of the project included, administrator_only on each, for the project and for an unknown id alike…", beside "refuses an administrator project_not_found for an unknown project on each"; the deferred-work entry is closed. (2) Review finding B11 was the same untested order; the same tests cover it.
- **Beyond the spec's file list.** Nothing beyond the task's list. `projectStore.ts` changed only to export the collator, as the Code Map says.
- **Where the frozen spec did not fit the code.**
  - The deliberate breakage "the adder taken from `accountId` in the body" cannot fail any behaviour test. The gate's page binding (D-9) refuses unless the body's `accountId` is the session's account, so on every admitted request the two are the same id, and the body carries no name. Run instead: the adder taken from the body's `memberId`, and the adder's name taken from the member; both seen failing.
  - Deferred-intake row 55 says "a base version on every change"; D-10 gives the add none (its conflict is `member_exists`, and a re-add takes the next version, so an older page is refused). Built as D-10.
  - `shared/projects.ts` cannot import `accountIdField` from `shared/routes.ts` (routes imports projects), so it has its own field with the same rule (`min(1).max(100)`), as `signInStore.ts` already does.
- **Existing tests changed, with reasons.** All are sweeps that pin every route or operation, which the spec says to update:
  - `route-classes.test.ts`: `EXPECTED_CLASSES` gains the four routes; the project-field and binding lists gain them.
  - `signin-declarations.test.ts`: the cookie, origin-checked and counted lists gain them (and the first test's title names the membership routes).
  - `invitation-routes.test.ts`: preparations and inputs for the four (a project of its own, the administrator adding themself), and each reaches only its own operation.
  - `two-step-routes.test.ts`: a call for each of the four (none holds a secret).
  - `setup-store.test.ts`, `account-store.test.ts`, `signin-store.test.ts`: the four operations in the operation lists.
  - `signin-store.test.ts`, `invitation-store.test.ts`, `two-step-store.test.ts`: a fixture for each operation, and `project_members` changed only by the three changes (it was changed by none). `signin-store` also requires each membership operation to succeed; the other two already require every operation to.
- **Deliberate breakages.** Each was made alone, run against `membership-routes.test.ts` and `membership-store.test.ts`, and restored from a copy (checked byte for byte):

| Breakage | Seen failing |
|---|---|
| Version compare removed | "refuses membership_changed … (row 55)", "reuses a removed row with the next version…" |
| Versions reset on re-add (`version = 1`) | "reuses a removed row with the next version…" |
| The add marked idempotent | "on addProjectMember is not retried…" |
| The adder taken from the body (`memberId`) | 4 tests, among them "records the adder from the gate's actor, with the name at the time…" and "works for the gate's actor…" |
| The adder's name taken from the member | the same 4 tests |

- **Checks (after the review fixes), each run alone:** `npm run typecheck` clean; `npm test` 481 passed, 0 failed; `npm run test:server` 53 files, 884 tests passed (864 after spec 2); `npm run build` passed.
- **Not run:** the browser suite (nothing under `src/` or `browser-tests/` changed; the whole suite runs in CI on the pull request), `npm run smoke:selfhost`, `npm run test:sites`. No Wrangler or Cloudflare call was made. `sprint-status.yaml` was not synced (spec builds do not change it). The worktree had no `node_modules`; `npm ci --ignore-scripts` installed them from the lockfile (no dependency changed).
- **Leftover notes for the orchestrator:**
  1. Story 1.9: a deactivated account can be added and is listed (deferred-work entry; review findings B4, E1, E2).
  2. Story 1.12: the members read shows an administrator's stored row role (D-10), while the gate treats every administrator as an Editor (D-2's `membership`); the screen should explain this or show it.
  3. Story 1.12: the removal answers `{ removed: true }` without the new version (D-10); a re-add needs none.

## Review Triage Log

Three layers ran, each a fresh subagent on `opus` with no effort override (the session's own effort): Blind Hunter (14 findings), Edge Case Hunter (2) and Verification Gap (no gaps). There was one round, and the accepted patches were applied in this session. No breakage was in place while they read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | blind | The spec file is not in the diff and its trace is empty | false | Intended: the spec went to the edge-case layer as the claims file; the trace is filled in with this record |
| B2 | blind | The breakage "adder from `accountId`" cannot be caught | low | Rejected (its fix edits the spec); recorded above under "did not fit", with the two breakages run instead |
| B3 | blind | The members read shows an administrator's row role, not Editor | false | D-10 rules that the read answers the row's role; D-2 keeps the stored row apart from the effective role. Leftover note 2 |
| B4 | blind | A deactivated account can be added and is listed | low | Deferred to story 1.9 (the spec's Never: deactivation rules); deferred-work entry |
| B5 | blind | The add carries no base version | false | D-10 rules the add without one; `member_exists` and the next version on re-add are its conflict signals |
| B6 | blind | The criterion 18 room check looks at a made-up room | low | Patch: a comment says no room naming exists before story 2.1, as in `setup-store.test.ts` |
| B7 | blind | The comment-stripping regex eats `//` inside strings | low | Rejected: `Installation.ts` has no such string; the same pattern is in spec 2's `gate.test.ts` |
| B8 | blind | Only one sweep asserts the membership operations succeed | false | `invitation-store` and `two-step-store` assert `result.ok` for every operation |
| B9 | blind | `shared/projects.ts` repeats the account-id field | low | Rejected: an import would be circular; the same rule is already repeated in `signInStore.ts` |
| B10 | blind | The reply schemas are looser than the inputs | low | Patch: `projectMember` uses the account-id and version fields |
| B11 | blind | The handlers copy a member two ways | low | Patch: the read uses `memberReply` plus `addedAt` |
| B12 | blind | The removal reply carries no version | false | D-10 rules `{ removed: true }`. Leftover note 3 |
| B13 | blind | The email tie-break may not be deterministic | false | `users.email` is `UNIQUE` |
| B14 | blind | "Remove twice" is not tested literally; the binding order is not shown for a member | low | Rejected: removing a removed row at its current and earlier versions is tested; the gate's order is the same for every standard user (`gate.test.ts`) |
| E1 | edge | The add accepts an inactive account | low | Deferred with B4 |
| E2 | edge | The members read lists an inactive account | low | Deferred with B4 |
