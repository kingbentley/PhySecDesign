---
ticket: 2
title: "Story 1.10, spec 2: Rename, email change and sign out everywhere"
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
- [x] Tests first: `account-admin-changes.test.ts`, run failing.
- [x] Shapes, routes, refusals, `endAllSessions`, store methods, handlers.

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

## Build Record

Built 2026-12-03 on the worktree branch `claude/story-1-10-spec-2`, cut from `story/1.10` at `21ef51e3e9256c27fa31dc8aa960eb45d3a9f650` (spec 1's build and its verdicts). The `baseline_commit` in the frontmatter is left as written (`ad15532`, the story's code baseline); the review diff was taken from `21ef51e`, so the reviewers read only this spec's changes. The orchestrator froze the spec with the rulings, so it was taken as approved and step 2's checkpoint was not held. As in the earlier build specs, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced: spec builds do not change it, on the orchestrator's instruction. BMAD is not installed in the worktree, so `bmad-build` was rendered with the main checkout as its project root and every output was written in the worktree.

- **What was built.**
  - `shared/accounts.ts`: `accountRenameInput` `{ accountId, userId, name (personNameField), version }`, `accountEmailInput` `{ accountId, userId, email (set-up's emailField: trimmed, lower-cased), version }`, `accountSignOutInput` `{ accountId, userId }`; the version field's comment names email (D-12).
  - `shared/routes.ts`: `accountRename` (POST `/api/v1/accounts/name`), `accountEmail` (POST `/api/v1/accounts/email`), `accountSignOut` (POST `/api/v1/accounts/sign-out`), each administratorOnly, `bindsAccount`, `countsAsUse` (so origin-checked), replying `accountEntry`, with `wording.md`'s summaries.
  - `shared/refusal.ts`: `account_email_taken` and `account_email_invited` (409), `wording.md`'s text.
  - `server/installation/signInStore.ts`: public, synchronous `endAllSessions(accountId)`: every session with its details (`deleteSessions`), pending second steps, sign-in tickets, account checks and password tickets, unconfirmed set-ups; no hash kept, no `session_rotations` row written or deleted. `endSessionsForDeactivation` keeps its hashes as before and then calls it (behaviour unchanged; story 1.9's tests pass unchanged). New `clearEmailCount(emailKey)`.
  - `server/installation/accountAdminStore.ts`: `rename`, `changeEmail`, `signOut`, in the spec's order (`account_not_found`, `user_changed`, unchanged value succeeds writing nothing, then the email rules, then the write raising `users.version`). The taken check is `email = ? AND id != ?` over every account, active or not; the invited check is `expires_at > decideAt AND cancelled_at IS NULL`; both name the field `email`. An active account's email change and sign out call `endAllSessions`; a deactivated account's end nothing.
  - `server/installation/Installation.ts`: `ACCOUNT_ADMIN_ROUTES` gains `renameAccount`, `changeAccountEmail`, `signAccountOut`; their operation inputs and operations, each in `gatedWithoutProject`. The email change's failure key is an HMAC (asynchronous), so `gatedWithoutProject` gained an optional `prepare` that runs in the same `Promise.all` as `identify`: the operation still has one await before its one `transactionSync` (story 1.9's D-5 source test pins this and passes unchanged).
  - `server/api/handlers.ts`: the three handlers, each `callObject` without `idempotent`, answering the bare entry.
  - `server/installation/setupStore.ts`: header comment names email among what raises `users.version` (D-12).
- **Where the spec was read, not decided.**
  1. The new address's failure count is cleared for a deactivated account's email change too (D-11 lists the clearing unconditionally; the Boundaries sentence names it beside the active case). Nothing in the matrix tests the deactivated case either way.
  2. "Email, check in flight" is shown with both a password-change check and a turn-on check: each completion is refused `not_signed_in` by the gate, since the session is gone, and nothing changes.
  3. "Sign out: target with two sessions" is tested with the richer scene (three sessions and a tombstoned cookie, plus everything in flight), which covers two.
- **Beyond the spec's file list.** Only test files: the operation and route sweeps that list every operation or route had to name the new ones. No source file outside the list was changed.
- **Existing tests changed, with reasons.**
  - `route-classes.test.ts`: the three routes `administratorOnly`; the `bindsAccount` list gains them.
  - `signin-declarations.test.ts`: the cookie-getting routes, the origin-checked routes and the `countsAsUse` routes each gain the three POSTs.
  - `account-admin-store.test.ts` "each accepts only its own route, …": `ACCOUNT_ADMIN_ROUTES` gains the three, with inputs, and a success of each through its own route.
  - `invitation-routes.test.ts` (route sweep): inputs and preparations for the three (each acting on a standard copy of the administrator); each reaches only its own operation.
  - `two-step-routes.test.ts` (reply sweep): a call for each, refused `account_changed`.
  - `account-store.test.ts`, `setup-store.test.ts`: the operation lists gain the three.
  - `signin-store.test.ts` "is changed only by …": the operation list and fixtures gain the three; `changeAccountEmail` and `signAccountOut` now change the sessions table (each ends a session signed in before the snapshot), `renameAccount` does not; the title names them.
  - `two-step-store.test.ts` (operation sweep): fixtures for the three; `changeAccountEmail` and `signAccountOut` delete an unconfirmed set-up, so they join the list of operations that change a two-step table.
  - `invitation-store.test.ts` (operation sweep): fixtures for the three (on the accepted account); `renameAccount` and `changeAccountEmail` join the operations that write `users`; no invitation row changes (D-14).
  - No `ALLOWED` entry was added to `tests/access-checks.test.mjs` (D-22); the source sweep passes unchanged.
- **Tests first.** `account-admin-changes.test.ts` (26 tests then) was run before any code change: 26 failed. After the code, 7 failed only because the snapshot included the acting administrator's `last_used_at`, which the router moves for every counted request (story 1.6's D-1); the snapshot leaves that column out. The full suite then showed story 1.9's source test failing on an `await` in the email operation's body; fixed in the code with `prepare` (above), not in the test. The review added one test (27).
- **Deliberate breakages.** A script made each breakage alone, ran `account-admin-changes.test.ts` against it, restored the file and checked it byte for byte (all four restored).

| Breakage | Seen failing |
|---|---|
| The email change not calling `endAllSessions` | 4 tests: the email scene (sessions, checks, set-up, cookies), the check in flight, the sign-in in flight, and changing one's own email |
| The taken check without deactivated accounts (`AND active = 1`) | "refuses an email an active account holds, then a deactivated one's …" |
| The rename not checking the version | "refuses user_changed after the person renamed themselves" |
| `endAllSessions` deleting tombstones | the email scene and the sign-out scene (`session_rotations` untouched) |

- **Checks after the review fixes, each run alone (targeted local checks; the browser suite runs in CI on the story's pull request):**
  - `npm run typecheck`: clean.
  - `npm test`: 495 passed, 0 failed (baseline 495).
  - `npm run test:server`: 62 files, 1,037 tests passed (baseline 1,010 in 61; the 27 new tests are this spec's).
  - `npm run build`: passed.
- **Not run:** the browser suite (nothing under `src/` or `browser-tests/` changed), `npm run smoke:selfhost`, `npm run test:sites`. No Wrangler, Cloudflare, GitHub or Jira call was made. The worktree had no `node_modules`; `npm ci --ignore-scripts` installed them from the lockfile; no dependency changed. No table changed shape, so local installations need nothing beyond what spec 1 required.
- **Leftover notes for the orchestrator:**
  1. Changing one's own email or signing oneself out everywhere answers 200 with the entry and no `Set-Cookie` clearing line: the browser keeps a dead cookie until the next request or session read (which clears it, as story 1.9's self-deactivation does). Spec 7's page must treat the reply as signed out (the session-ended dialog).
  2. The old address's failure count is left to lapse (D-11's limit); if that address is later invited or given to someone, its holder may meet a wait until it lapses.
  3. `gatedWithoutProject`'s new `prepare` runs for every caller, refused ones too (key load and one HMAC). Its comment says so; a later `prepare` must stay cheap and write nothing.
  4. Specs 6 and 7: the change routes answer the bare entry; a page applying it to a Users row keeps that row's `twoStep`, `lastSignedInAt` and `projectCount`, or reads again.

## Review Triage Log

Three review layers ran, each a fresh subagent on `opus` at its default (**medium**) effort, Kevin's instruction: Blind Hunter (15 findings), Edge Case Hunter (3 findings), Verification Gap (2 gap findings). One round; the accepted patches were applied in this session. No breakage was in place while the reviewers read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | blind | Signing oneself out or changing one's own email does not clear the cookie | low | Rejected: the matrix asks that the own cookie answer `not_signed_in`, which it does; story 1.9's self-deactivation answers the same way and the session read clears a dead cookie. Leftover note 1 for spec 7 |
| B2 | blind | The old address's failure count is left behind | false | D-11's recorded limit: "Per-email failure counts of an account's old address lapse on their own". Leftover note 2 |
| B3 / V1 | blind, gap | No test of a cancelled, unexpired invitation's email | medium | Patch: new test "allows a cancelled invitation's email: its sender's deactivation cancelled it, unexpired" (200). The `expires_at == now` boundary part: low, rejected (the condition is the same as `liveInvitations`') |
| B4 | blind | The "writes nothing" snapshot misses two-step, check, invitation and membership tables | low | Patch: the snapshot now covers account checks, password tickets, set-ups, two-step, recovery codes, invitations and memberships |
| B5 | blind | The D-14 test cannot fail: Otto has no two-step, codes or membership | medium | Patch: Otto turns two-step on through the routes and is given a membership; two-step, recovery codes, memberships, invitations and the user's other columns are compared before and after |
| B6 | blind | `prepare` is not type-safe when omitted | low | Rejected: one caller, which passes it; overloads add surface for no current caller |
| B7 / E2 | blind, edge | `prepare` runs before the gate decides; a key-load failure would mask the gate's refusal as `internal_error` | low | Patch (comment): `gatedWithoutProject` says it runs for refused callers too and must write nothing and cost little. A key-load failure fails every sign-in too, so it is not reached in practice. Leftover note 3 |
| B8 | blind | No test of two email changes racing for one address | low | Rejected: both decide in one synchronous step of a single object, and `users.email` is `UNIQUE`; the sequential taken test covers the check |
| B9 | blind | Invalid-input cases are thin (lengths, string versions, unknown keys) | low | Rejected: the fields are story 1.2's and 1.9's, tested there; each route's schema is `.strict()` and the sweep shows a malformed field refused |
| B10 | blind | The two-step sweep's fixtures seed set-ups but no checks | low | Rejected: `account-admin-changes.test.ts` counts checks and password tickets before and after, and breakage 1 shows it |
| B11 | blind | `rename`'s update keeps a redundant `name != ?` guard | false | The early return makes the guard unreachable as a cause; the version cannot be left unraised for a changed name. Same shape as `changeRole`'s update |
| B12 | blind | The sign-out handler comment gives no reason for "never retried" | low | Patch: the reason (a retry of one's own sign-out would be refused `not_signed_in`) |
| B13 | blind | The sign-out test title says "both" sessions | low | Patch: the title says every session (three and a tombstoned cookie) |
| B14 | blind | A rewrapped line in `setupStore.ts`'s header runs past the wrap width | low | Patch: rewrapped |
| B15 | blind | `/accounts/name` and `/account/name` are easy to confuse; no cross-route body test | low | Rejected: both schemas are `.strict()` with different required keys; the route sweep sends each its own input |
| E1 | edge | A sign-in attempt on the new address made before the change re-raises its count on completion | false | Counts are raised at the attempt; a refused completion (`signInStore.ts` `complete`, "!row \|\| outcome !== success \|\| user_id === null") raises nothing |
| E3 | edge | The only administrator can lock themself out by mistyping their own email | false | Acting on oneself is ruled allowed (D-11, D-15); the page confirms (spec 7); the mistyped address with the same password still signs in |
| V2 | gap | The order `user_changed` before "already has that value" is not pinned | medium | Patch: the rename and email `user_changed` tests also send the current value at the old version and expect `user_changed` |
