---
ticket: 1
title: "Story 1.9, spec 1: The account version, the accounts read and the role change"
type: 'feature'
created: '2026-12-02'
status: 'done'
route: 'dispatch'
baseline_revision: '3e7614b'
story_key: '1-9-installation-roles-deactivation-and-the-last-administrator'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/brownfield.md'
---

> Builds to D-3, D-4 (the read and the role change), D-5 (demotion), D-6 and D-12 as ruled on 2026-12-02. First spec. Owns criteria 6 and 8; supports 1, 11, 12 and 13. Takes deferred rows A2 (in part), B1, B2, B4, B5, B6.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** No one can change an installation role, and an account record has no version for an administrator's change to carry.

**Approach:** `users.version`; an `AccountAdminStore` with the accounts read and the role change on the gate, with the last-administrator rule for demotion. Covers CAP-1 and the demotion half of CAP-4.

## Boundaries & Constraints

**Always:**
- `users.version INTEGER NOT NULL DEFAULT 1` in `setupStore.ts`'s schema (D-3); `accountStore.ts` `changeName` adds 1 in its write (it still takes no version).
- Routes `accounts` (GET) and `accountRole` (POST) as D-4's table, inputs and replies in `shared/accounts.ts`; `userId` with `accountIdField`, `version` an integer from 1 to `Number.MAX_SAFE_INTEGER`, `role` `administrator | standard`; `accountRole` administratorOnly, `bindsAccount`, `countsAsUse: true`.
- A gated helper in `Installation.ts` for operations whose routes name no project: identify, read the clock once, then `decide` and the work in one `transactionSync`.
- Role change order after the gate: `account_not_found`; `user_changed` for another version (also when the role asked for is the current one); D-5 in SQL (the target's `role = 'administrator' AND active = 1`, and the count of others) → `last_administrator`. Same role with the current version: success, nothing changed. A role change of an inactive account is allowed, raises the version, and is not counted.
- `callObject`: the read idempotent; the role change never retried after a bare reset.
- New refusals `user_changed`, `last_administrator` with `wording.md`'s text.
- No role literal compared in TypeScript (D-12); the source sweep passes unchanged.

**Ask First:** a role other than `administrator` or `standard`; any change to story 1.6's rename route or page.

**Never:** deactivation (spec 2); `src/`, `browser-tests/`; an access check outside `gate.ts`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Read | administrator | every account with id, name, email, role, active, version, by name then email | N/A |
| Promote | A promotes standard S, current version | S administrator, version +1; S's next `invite` admitted | N/A |
| Demote | A demotes administrator B, current version | B standard, version +1; B's next `invite` `administrator_only`; B's list only B's memberships, `canCreate` false | N/A |
| Stale | version from before B renamed themselves | nothing written | `user_changed` |
| Stale no-op | B already standard, old version | nothing written | `user_changed` |
| Same role | B already standard, current version | success, version unchanged | N/A |
| Inactive target | D set inactive directly; A demotes D, current version | D standard, version +1, still inactive | N/A |
| Unknown | well-formed random `userId` | nothing written | `account_not_found` |
| Malformed | `version` 0, negative, fractional or huge; `userId` malformed; `role` other | nothing written | `invalid_input` naming the field |
| Last administrator | only active administrator A demotes A | nothing written | `last_administrator` |
| CA-23 (store) | A active, D administrator set inactive directly, an unaccepted invitation with role administrator; A demotes A | nothing written | `last_administrator` |
| Two administrators | A demotes A while B is active | A standard | N/A |
| Demotion pair | A demotes A, A demotes B: sequenced both orders, then `Promise.all` | A-first: second `administrator_only`; B-first: second `last_administrator`; one administrator left | N/A |
| Standard user | read and role change, an Editor of a project included | nothing written | `administrator_only` |
| Signed out | each route | | `not_signed_in` |
| Other page | role change with another `accountId` | nothing written | `account_changed` |
| Origin | role change without the app's header; from another origin | nothing written | `origin_refused` |
| Self-rename | B renames self | B's version +1 | N/A |
| Bare reset | during the role change | not retried; one state | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/membershipStore.ts` (pattern), `Installation.ts` (`gated`, `MEMBERSHIP_ROUTES`), `gate.ts`, `setupStore.ts`, `accountStore.ts`, `server/api/handlers.ts`, `shared/routes.ts`, `shared/projects.ts` (pattern), `shared/refusal.ts`, `tests/access-checks.test.mjs`.

## Tasks & Acceptance

**Execution:**
- [x] Tests first: `server-tests/account-admin-store.test.ts`, `account-admin-routes.test.ts`, the demotion pair in `account-admin-concurrency.test.ts`.
- [x] `shared/accounts.ts` (new), `shared/routes.ts`, `shared/refusal.ts`, `setupStore.ts`, `accountAdminStore.ts` (new), `accountStore.ts`, `Installation.ts`, `handlers.ts`.
- [x] Declaration, route and operation sweeps (`brownfield.md`).

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 6: a role change decides the very next request. → Test: `account-admin-routes.test.ts` "a demotion decides that person's very next request: invite administrator_only, the list only their memberships without Create; promoted back, the next invite is admitted", "a standard user promoted is admitted at once on an administrator-only request"
- Criterion 8: the read and the role change refused to a standard user, nothing written; origin refusals. → Test: `account-admin-routes.test.ts` "refuses a standard user, an Editor of a project included, administrator_only on the read and the role change, writing nothing", "refuses each without a session, and with an ended one, not_signed_in 401", "refuses a role change whose page shows another account account_changed, before the role, writing nothing", "refuses a role change without the app's header, or from another origin, origin_refused, writing nothing"
- Supporting 1, 11, 12, 13: role change with version; the last administrator's demotion; the CA-23 count in the store; the demotion pair in both orders. → Test: 1 `account-admin-routes.test.ts` "refuses user_changed, writing nothing, for a version from before the person renamed themselves, …", "changes the role of an inactive account, raising its version and leaving it inactive", "refuses account_not_found for an unknown, well-formed account, writing nothing", "refuses a malformed version, account or role invalid_input naming the field, writing nothing", "answers every account, deactivated included, …"; 11 `account-admin-routes.test.ts` "refuses the only active administrator's demotion of themself last_administrator, writing nothing; with a second active administrator it succeeds"; 12 `account-admin-store.test.ts` "counts only active accounts with the administrator role: an inactive administrator and an unaccepted administrator invitation do not count", "checks the account, then the version, then the rule: …"; 13 `account-admin-concurrency.test.ts` "A demotes A first: …", "A demotes B first: …", "sent at the same time (a smoke test), …", and `account-admin-store.test.ts` "decides two self-demotions held together at the gate's await one after the other: exactly one succeeds, the other is last_administrator"
- Deferred rows A2 (version raised by the rename), B1/B2 (not retried), B4 (column created in place), B5/B6 (flags pinned). → Test: A2 `account-store.test.ts` "raises the account's version by one with every rename, taking no version; other accounts keep theirs, and a password change does not raise it (story 1.9, D-3; deferred row A2)", `account-admin-routes.test.ts` "is raised by the person's own rename, so an administrator's page from before it is refused; the rename itself takes no version"; B1/B2 `account-admin-routes.test.ts` "on changeAccountRole is not retried: …", "on listAccounts is retried once and the read answers"; B4 `account-admin-store.test.ts` "users.version is created with the users table, NOT NULL with 1 for a new account (deferred row B4)"; B5/B6 `route-classes.test.ts` (class and page-binding lists), `signin-declarations.test.ts` (cookie, origin-checked and counted lists)

**Deliberate breakages:** the last-administrator count removed; the version compare removed; the role change marked idempotent; `changeName` not raising the version.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file. Re-create a local development installation afterwards (`users.version`; standing rule 8); the build record says so.

## Done looks like

Criteria 6 and 8 proven; supporting tests in place; sweeps updated; no existing route's behaviour changed except `changeName` raising the version.

## Build Record

Built 2026-12-02 on the worktree branch `claude/story-1-9-spec-1-ab89f2`, cut from `story/1.9` at `8d9f19b946493b78bcb7ea416311286b4c83ce9e` (the frozen spec). The `baseline_commit` in the frontmatter is left as written (`3e7614b`, the story's code baseline). The review diff was taken from `8d9f19b`, so the reviewers read only this spec's changes. The orchestrator froze the spec with the rulings, so it was taken as approved and step 2's checkpoint was not held. As in story 1.8's specs, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced: spec builds do not change it, on the orchestrator's instruction.

- **What was built.**
  - `shared/accounts.ts` (new):
    - `accountIdField`, moved here from `shared/routes.ts`, which re-exports it. `userId` then uses the same field without a circular import.
    - `INSTALLATION_ROLES` and `installationRole`.
    - `accountVersionField`, an integer from 1 to `Number.MAX_SAFE_INTEGER`.
    - `accountEntry`, `accountsReply` and `accountRoleInput`.
  - `shared/routes.ts`: two routes, with the summaries from `wording.md`.
    - `accounts`: GET `/api/v1/accounts`, administratorOnly, no page binding.
    - `accountRole`: POST `/api/v1/accounts/role`, administratorOnly, `bindsAccount`, `countsAsUse: true`.
  - `shared/refusal.ts`: `user_changed` and `last_administrator` (409), with the text from `wording.md`.
  - `server/installation/setupStore.ts`: `users.version INTEGER NOT NULL DEFAULT 1`, with a note in the file header.
  - `server/installation/accountStore.ts`: `changeName` writes `version = version + 1` along with the name. It still takes no version.
  - `server/installation/accountAdminStore.ts` (new):
    - `accounts()` answers every account, sorted by `NAME_ORDER`, then by email.
    - `changeRole(userId, role, baseVersion)` refuses in this order: `account_not_found`, then `user_changed`, then `last_administrator` (D-5).
    - D-5 is one SQL statement. It reads whether the target is an active administrator the change would demote, and how many other active administrators there are.
    - The write is `UPDATE … SET role = ?, version = version + 1 WHERE id = ? AND role != ?`, so a change to the role the account already has writes nothing.
    - No role is compared in TypeScript.
  - `server/installation/Installation.ts`:
    - `ACCOUNT_ADMIN_ROUTES` (`listAccounts: ["accounts"]`, `changeAccountRole: ["accountRole"]`), their inputs and the store.
    - The two operations, registered before `admit`.
    - The private `gatedWithoutProject` helper: it identifies the caller, reads the clock once, then runs `decide` and the work in one `transactionSync`. It sits above `gated`, so story 1.8's source test of `gated` still reads only `gated`.
  - `server/api/handlers.ts`: `accounts` (`idempotent: true`) and `accountRole` (not idempotent). Both copy the entry field by field.
- **Where the spec was read, not decided.**
  1. D-4 gives `accountRole`'s reply as "the account entry". It answers the entry itself (`{ id, name, email, role, active, version }`), not `{ account: … }`. Story 1.8's D-10 spelled out `{ member }`; this spec does not. Specs 2 and 4 and story 1.10 read the reply this way.
  2. "`changeName` adds 1 in its write" is built literally: every successful rename raises the version, even one to the same text. `account-store.test.ts` pins this.
- **Beyond the spec's file list.** No file outside the task's list. `server-tests/invitation-store.test.ts` pins the whole new account row in its accept test, so that row gains `version: 1`.
- **Existing tests changed, with reasons.** Each one is a sweep that pins every route or operation (the Tests table in `brownfield.md`):
  - `route-classes.test.ts`: the classes and the page-binding list.
  - `signin-declarations.test.ts`: the cookie, origin-checked and counted lists. Its first test's title now names the account administration routes.
  - `invitation-routes.test.ts`: inputs for the new routes, and each new route reaches only its own operation.
  - `two-step-routes.test.ts`: a call for each new route.
  - `setup-store`, `account-store` and `signin-store`: the operation lists.
  - `signin-store`, `invitation-store` and `two-step-store`: fixtures for the new operations.
    - `signin-store` requires both new operations to succeed.
    - `invitation-store` promotes the accepted account for real. It now also records which operations write any `users` row: `acceptInvitation`, `changeAccountRole`, `changeName`, `changePassword` and `createFirstAdministrator`.
  - `account-store.test.ts` gains the test that a rename raises the version.
  - No allow-list entry was added to `tests/access-checks.test.mjs`. The source sweep passes unchanged.
- **Tests first.** The three new test files and the new `account-store` test were run before any code was written, and 4 failed with 32 passing:
  - The routes and store test files failed to load, since `ROUTES.accounts` and `ACCOUNT_ADMIN_ROUTES` did not exist yet.
  - The three concurrency tests and the rename test failed.
- **Deliberate breakages.** A script made each breakage alone and ran the three new files and `account-store.test.ts` against it. It then restored the code from a copy, checked byte for byte with `cmp`.

| Breakage | Seen failing |
|---|---|
| The last-administrator count removed | 5 tests: the routes' last-administrator test; the store's CA-23, order and hold tests; and the concurrency test "A demotes B first". The A-first order still passes, because the gate refuses that request |
| The version compare removed | 3 tests: "refuses user_changed …", "is raised by the person's own rename …" and the store's order test |
| The role change marked idempotent | "on changeAccountRole is not retried …" |
| `changeName` not raising the version | 4 tests: the read's version, "refuses user_changed …", "is raised by the person's own rename …" and the `account-store` rename test |
| D-5's count moved before `identify`'s await | Only the store's hold test fails; every sequenced test still passes, as D-5 predicts. The hold is built in: both operations start in one turn of the object, so each runs to the gate's await before either decides |

- **Checks after the review fixes, each run alone:**
  - `npm run typecheck`: clean.
  - `npm test`: 492 passed, 0 failed.
  - `npm run test:server`: 57 files, 939 tests passed (913 in 54 before).
  - `npm run build`: passed.
  - Baselines: 492 unit tests, and 913 server tests in 54 files.
- **Not run:**
  - The browser suite. Nothing under `src/` or `browser-tests/` changed, and the whole suite runs in CI on the story's pull request.
  - `npm run smoke:selfhost` and `npm run test:sites`.
  - No Wrangler, Cloudflare, Codacy, GitHub or Jira call was made.
  - The worktree had no `node_modules`. `npm ci --ignore-scripts` installed them from the lockfile; no dependency changed.
- **Local installations.** The `users` table changes shape with no conversion (standing rule 8). A local development installation needs `site-studio/.wrangler/` deleted and to be set up again.
- **Leftover notes for the orchestrator:**
  1. For specs 2 and 4 and story 1.10: `accountRole` answers the bare entry (see "Where the spec was read" above). Deactivate and reactivate should answer the same shape.
  2. For spec 2: `gatedWithoutProject` and the store test's hold pattern are ready for the deactivation pairs and for their "count outside the step" breakage.
  3. The accounts read has no row limit, since D-4 rules that it returns every account. Installations are small, so nothing is deferred (review finding B10).

## Review Triage Log

Three review layers ran, each a fresh subagent on `opus` at **medium** effort (Kevin's instruction):

- Blind Hunter: 14 findings.
- Edge Case Hunter: no findings.
- Verification Gap: no gaps.

There was one round, and the accepted patches were applied in this session. No breakage was in place while the reviewers read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | blind | The spec file is not in the diff | false | Intended: the spec goes to the edge-case layer as the claims file, and this record fills it in |
| B2 | blind | No test shows that a refused role change still counts as use | low | Rejected. The router records use for every counted route before the handler runs (story 1.6's D-1), which is tested for story 1.7's create. `signin-declarations.test.ts` pins the flag |
| B3 | blind | The helper's claim that the gate refuses a route that declares a project is untested | low | Patch: the store test's route list gains `project` and `projectMemberRole`, each refused `internal_error` |
| B4 | blind | `gatedWithoutProject` copies `gated`; also a stray blank line | low | The blank line was removed (patch). Sharing the code was rejected: it would change story 1.8's `gated`, which its source test pins, and D-4 asks for a separate helper |
| B5 | blind | The signin-store and two-step-store sweeps run only a role change that writes nothing | low | Rejected. The `invitation-store` sweep runs a real promotion, which writes only `users`; the store's SQL touches no other table |
| B6 | blind | The two-step reply sweep sees the role change only when it is refused | low | Rejected. The reply is the entry copied field by field (id, name, email, role, active, version), so no secret can reach it |
| B7 | blind | The store test's role-comparison guard misses single quotes | false | `tests/access-checks.test.mjs` matches a role compared with any quote style across `server/`. The store test only checks that the rule is in SQL |
| B8 | blind | The route-level `Promise.all` test proves nothing about interleaving | low | Patch: the test is now titled and commented as D-5's smoke test, and points to the store's hold test as the proof |
| B9 | blind | The source-scanning test is fragile (`//` inside strings, the end anchor) | low | Rejected. It uses the same pattern as story 1.8's source tests, and line endings are normalised. If the helper's shape changes, the end anchor fails loudly, not silently |
| B10 | blind | `accounts()` has no limit | low | Rejected: D-4 rules that the read returns every account. See leftover note 3 |
| B11 | blind | The reply schema is looser than the stored data | low | Rejected. The id and version use the shared fields; name and email match story 1.8's members reply; the table's CHECK constraint checks the role on every write |
| B12 | blind | A role change's reply does not say whether anything was written | false | An unchanged version means nothing was written (D-4: "changes nothing, version included") |
| B13 | blind | A citation in deferred-work.md may not match a test title | false | The title "name the project field and the page binding exactly where D-3 does" exists verbatim in `route-classes.test.ts` |
| B14 | blind | The read test assumes `NAME_ORDER` ignores letter case | false | `NAME_ORDER` is `Intl.Collator("en", { sensitivity: "accent" })` (`projectStore.ts` line 64), and `membership-routes.test.ts` asserts the same order |
