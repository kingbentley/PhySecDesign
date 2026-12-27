---
ticket: 1
title: "Story 1.10, spec 1: The Users read and last sign-in"
type: 'feature'
created: '2026-12-03'
status: 'done'
route: 'dispatch'
baseline_revision: 'ad15532'
story_key: '1-10-administration-users'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-10-administration-users/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/deferred-intake.md'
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
- [x] Tests first: `account-users-read.test.ts`, the matrix, run failing.
- [x] Shapes, route, column, `writeSession`, reads.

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

## Build Record

Built 2026-12-03 on the worktree branch `claude/story-1-10-spec-1`, cut from `story/1.10` at `2749bfd3365f857d6c69698da29a6598596145b3` (the frozen spec). The `baseline_commit` in the frontmatter is left as written (`ad15532`, the story's code baseline); the review diff was taken from `2749bfd`, so the reviewers read only this spec's changes. The orchestrator froze the spec with the rulings, so it was taken as approved and step 2's checkpoint was not held. As in the earlier build specs, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced: spec builds do not change it, on the orchestrator's instruction. BMAD is not installed in the worktree, so `bmad-build` was rendered with the main checkout as its project root and every output was written in the worktree.

- **What was built.**
  - `shared/accounts.ts`: `USERS_READ_LIMIT = 2000`; `usersReadEntry` (the bare entry plus `twoStep`, `lastSignedInAt` (ISO or null), `projectCount`); `usersReadInvitation` `{ email, name, role, expiresAt, invitedBy, projectCount }`; `accountsReply` `{ accounts, invitations, activeAdministrators, accountsTruncated, invitationsTruncated }`; `accountDetailInput` `{ userId }`; `accountDetailReply` (the entry plus `projects: [{ id, name, role }]`). `accountEntry`, the change replies' schema, is unchanged.
  - `shared/routes.ts`: `accounts`' summary as `wording.md`; new `accountDetail` (GET `/api/v1/accounts/detail`, administratorOnly, no flags), its summary as `wording.md`.
  - `server/installation/setupStore.ts`: `users.last_signed_in_at INTEGER` (nullable), with a header note.
  - `server/installation/signInStore.ts`: `writeSession` sets `last_signed_in_at = now` for the account, in its step; it does not touch `version`.
  - `server/installation/invitationStore.ts`: `liveInvitations(now, limit)`: `expires_at > now AND cancelled_at IS NULL ORDER BY email LIMIT ?`, `invitedBy` = `inviter_name`, `projectCount` 0; never the hash.
  - `server/installation/accountAdminStore.ts`: `accounts(now)` selects accounts in a subquery `ORDER BY name COLLATE NOCASE, email LIMIT 2001`, counts `projectCount` (memberships with a role) and `twoStep` (`EXISTS` on `two_step`) per kept row, counts `activeAdministrators` separately over all accounts, keeps 2,000, sorts them with `NAME_ORDER` then email; invitations from `liveInvitations(now, 2001)`. New `detail(userId)`: the same entry, `account_not_found` when unknown, `projects` from memberships with a role joined to `projects`, sorted with `sortProjects` (story 1.7's order). No role compared in TypeScript; no new index.
  - `server/installation/Installation.ts`: `ACCOUNT_ADMIN_ROUTES.accountDetail`, `accountDetailOperationInput`, the `accountDetail` operation; `listAccounts` passes the deciding time.
  - `server/api/handlers.ts`: `accounts` copies the extended reply field by field; new `accountDetail` handler (`idempotent: true`).
- **Where the spec was read, not decided.**
  1. "Then the kept page sorted with the collator" is built literally: the kept 2,000 are chosen in SQLite's `NOCASE` order (ASCII-only folding) and only then sorted with the collator, so beyond the cap an accented name can be cut before an ASCII one that is kept. The doc comment of `accountsReply` now says so (review finding B1).
  2. The detail's `lastSignedInAt`/`twoStep`/`projectCount` use the same SQL columns as the Users read.
- **Beyond the spec's file list.** Only test files: the operation and route sweeps that list every operation or route had to name the new one, and the invitation-store sweep of which operations write `users`. No source file outside the list was changed.
- **Existing tests changed, with reasons.**
  - `account-admin-routes.test.ts` "answers every account, …": the Dana entry and the exact-keys check gain `twoStep`, `lastSignedInAt`, `projectCount` (the pinned reply, D-2).
  - `account-admin-store.test.ts` "each accepts only its own route, …": `ACCOUNT_ADMIN_ROUTES` gains `accountDetail`, with its input and a success through its own route.
  - `route-classes.test.ts`: `accountDetail: "administratorOnly"`.
  - `signin-declarations.test.ts`: `accountDetail` among the cookie-getting GETs (title extended).
  - `invitation-routes.test.ts` (route sweep): an input and preparation for `accountDetail`; it reaches only its own operation.
  - `two-step-routes.test.ts` (reply sweep): a call for `accountDetail` (an unknown account).
  - `account-store.test.ts`, `setup-store.test.ts`, `signin-store.test.ts`: the operation lists gain `accountDetail`; `signin-store` and `two-step-store` gain its fixture (it must succeed and change no sessions or two-step table).
  - `invitation-store.test.ts`: the accept test's stored account row gains `last_signed_in_at: now`; the operation sweep gains the `accountDetail` fixture, and its list of operations that write `users` gains `completeSignIn` and `secondStep` (they now record the last sign-in, D-3).
  - No `ALLOWED` entry was added to `tests/access-checks.test.mjs` (D-22); the source sweep passes unchanged.
- **Tests first.** `account-users-read.test.ts` (16 tests) was run before any code change: 16 failed (no column, no route, reply without the new fields). One test was then corrected for the test's own order (an accept prunes expired invitations, so the expiry is moved after the accept).
- **Deliberate breakages.** A script made each breakage alone, ran `account-users-read.test.ts` against it, restored the file and checked it byte for byte.

| Breakage | Seen failing |
|---|---|
| `writeSession` not writing the column | 5 tests: the four last-sign-in behaviour tests (set-up then sign-in, sign-in with and without two-step, accept, rotation) and the writer sweep |
| The limit applied after a membership join | "keeps the first 2,000 accounts …" |
| The cap off by one (`LIMIT 2000`) | "keeps the first 2,000 accounts …" |
| Cancelled invitations listed | "lists only live invitations …" and "keeps the first 2,000 live invitations …" |

- **Checks after the review fixes, each run alone (targeted local checks; the browser suite runs in CI on the story's pull request):**
  - `npm run typecheck`: clean.
  - `npm test`: 495 passed, 0 failed (baseline 495).
  - `npm run test:server`: 61 files, 1,010 tests passed (baseline 994 in 60; the 16 new tests are this spec's).
  - `npm run build`: passed.
- **Not run:** the browser suite (nothing under `src/` or `browser-tests/` changed), `npm run smoke:selfhost`, `npm run test:sites`. No Wrangler, Cloudflare, GitHub or Jira call was made. The worktree had no `node_modules`; `npm ci --ignore-scripts` installed them from the lockfile; no dependency changed.
- **Local installations.** `users` changes shape with no conversion (standing rule 8; D-3): an installation made before this build has no `last_signed_in_at`, so every sign-in, second step and accept fails until it is set up again. `site-studio/.wrangler/` of each checkout must be deleted and the installation set up again; nothing outside the worktree was deleted by this build. CI servers are fresh each run.
- **Leftover notes for the orchestrator:**
  1. For spec 3: `liveInvitations` answers `projectCount: 0`; spec 3 replaces it with a count from `invitation_projects`.
  2. For specs 2, 4 and 6: the change routes still answer the bare entry; a page that applies a change reply to a Users row keeps the row's `twoStep`, `lastSignedInAt` and `projectCount`, or reads again.
  3. The cap's choice uses SQLite's ASCII-only `NOCASE` (read 1 above). If Kevin wants the cut to follow the collator exactly, that is a change to the frozen Boundaries (choose in JavaScript over every row); not done here.

## Review Triage Log

Three review layers ran, each a fresh subagent on `opus` at its default (**medium**) effort, Kevin's instruction: Blind Hunter (13 findings), Edge Case Hunter (1 finding), Verification Gap (no gaps; 1 other finding, the same as E1). One round; the accepted patches were applied in this session. No breakage was in place while the reviewers read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 / E1 / V1 | blind, edge, gap | The kept 2,000 are chosen in `NOCASE` order (ASCII folding) but shown in collator order, so an accented name can be cut before a later ASCII one | low | Patch (doc comments only): the behaviour is the frozen Boundaries' ("subquery `ORDER BY name COLLATE NOCASE, email LIMIT 2001` … then the kept page sorted with the collator"); changing it edits the spec, so the code stays. `accountsReply`'s comment and the store's comment now state it; leftover note 3 |
| B2 | blind | No test of that mismatch | low | Rejected: it would pin a boundary quirk the spec accepts; the cap test pins the ruled order |
| B3 | blind | Older installations fail every sign-in with `internal_error` | false | A recorded, ruled limit (D-3's cons, standing rule 8); the build record says to re-create installations |
| B4 | blind | No test that refused sign-ins leave the last sign-in | low | Patch: the sign-in test adds a wrong-password attempt and checks nothing changed; the second-step-pending case was already there |
| B5 | blind | `projectCount` counts memberships without the `projects` join the detail's list uses | false | No route deletes a project and every membership is written against an existing project, so the two cannot differ today; the spec counts "memberships with a role" |
| B6 | blind | The summary hard-codes "2,000" | false | `wording.md` gives the summary's exact text; the test pins it |
| B7 | blind | `usersReadInvitation.role` uses `installationRole`, the store casts to `InvitationRole` | low | Rejected: the two role lists are identical; no caller diverges |
| B8 | blind | The writer sweep is narrower than its title | low | Rejected: the behaviour tests cover every `writeSession` caller, and the `invitation-store` operation sweep catches any other operation writing `users` |
| B9 | blind | `expect(ada).toBeDefined()` is a placeholder | low | Patch: the shape test asserts Ada's entry |
| B10 | blind | The detail is not tested for a deactivated or two-step account | low | Rejected: the detail reads the same SQL columns as the Users read, where both are tested |
| B11 | blind | The handler maps `projects` inline | low | Rejected: it copies field by field as the helpers do |
| B12 | blind | The outer `ORDER BY` is redundant | false | SQLite does not promise to keep a subquery's order; the outer order makes the 2,001st row last before `slice`. A comment now says so |
| B13 | blind | The full operation list is repeated in several test files | low | Rejected: pre-existing design of story 1.2–1.9's sweeps, not caused by this spec |
