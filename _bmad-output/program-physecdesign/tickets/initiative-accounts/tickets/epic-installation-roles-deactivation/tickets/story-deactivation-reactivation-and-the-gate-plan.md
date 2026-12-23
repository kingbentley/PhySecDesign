---
ticket: 2
title: "Story 1.9, spec 2: Deactivation, reactivation and the gate"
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
- [x] Tests first: `server-tests/account-deactivation.test.ts`, the rest of `account-admin-concurrency.test.ts`, additions to `account-admin-routes.test.ts`, `gate-routes.test.ts`, `gate.test.ts`, `two-step-routes.test.ts`, `invitation-routes.test.ts`.
- [x] `signInStore.ts`, `gate.ts`, `twoStepStore.ts`, `invitationStore.ts`, `accountAdminStore.ts`, `Installation.ts`, `handlers.ts`, `shared/routes.ts`, `shared/accounts.ts`, `shared/refusal.ts`, `tests/access-checks.test.mjs` (the count).
- [x] Declaration, route and operation sweeps.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 1: deactivate and reactivate with the version (role change from spec 1). → Test: `account-admin-routes.test.ts` "each with the current version succeeds, raises the version and answers the account entry; the accounts read shows the result", "refuses user_changed, writing nothing, for an old version, a request for the state the account already has included", "refuses account_not_found for an unknown, well-formed account, and a malformed account or version invalid_input naming the field, writing nothing"; `account-deactivation.test.ts` "an account already active, or already inactive, at the current version: success, nothing written, the version kept"
- Criterion 3: everything ends in the deactivating step; each old cookie refused on its next request. → Test: `account-deactivation.test.ts` "ends every session, pending second step, sign-in ticket, account check and set-up in the deactivating step, keeps the four live hashes until each would have stopped working, and cancels the unused invitation", "refuses each old cookie, the tombstoned one included, access_changed 403 on its next request on every gated class, distinct from not_signed_in 401; the account check it completes is refused access_changed", "signs an old cookie out with success, ending nothing; the session read answers signed out and clears the cookie"
- Criterion 4: old cookies refused after reactivation; a fresh sign-in succeeds; nothing begun before completes. → Test: `account-deactivation.test.ts` "deletes the kept hashes, so each old cookie is not_signed_in 401 and the session read answers signed out; a fresh sign-in succeeds; nothing begun before completes", "keeps a confirmed secret and its recovery codes through deactivation and reactivation, and the sign-in then still asks for the second step"
- Criterion 9: the gate's matrix gains a deactivated caller. → Test: `gate-routes.test.ts` "a deactivated caller (story 1.9, criterion 9; D-2): an Editor of P and an administrator, refused access_changed 403 on the read, the change and person only, and on the accounts read"; `gate.test.ts` "tells an inactive account apart from no session: a live session of an inactive account is refused access_changed …"; `account-deactivation.test.ts` "answers access_changed only before the kept time: …", "answers a kept hash of an account active again, …"
- Criterion 10: a deactivated account's change answers `access_changed`, distinct from `not_signed_in`. → Test: `account-deactivation.test.ts` "refuses each old cookie, the tombstoned one included, access_changed 403 … distinct from not_signed_in 401 …" (`testProjectChange` and `accountName` with the message, against the signed-out change's 401); `two-step-routes.test.ts` "is refused access_changed 403 on the state read, start, confirm, turn off and fresh codes, before any password is counted or checked"
- Criterion 11: the last active administrator cannot be demoted or deactivated. → Test: `account-admin-routes.test.ts` "refuses the only active administrator's deactivation of themself last_administrator, writing nothing; with a second active administrator it succeeds, and their next request is access_changed" (and spec 1's demotion test); `account-admin-store.test.ts` "checks a deactivation's account, then its version, then the rule: …"
- Criterion 12: a deactivated administrator and an unaccepted administrator invitation do not count. → Test: `account-admin-routes.test.ts` "counts neither an administrator deactivated through the route nor an unaccepted administrator invitation; once that administrator is reactivated, A deactivates A (CA-23)" and "… A demotes A (CA-23)"
- Criterion 13: each pair leaves one administrator, the second's code as D-5 pins, in each order. → Test: `account-admin-concurrency.test.ts` the pairs "A deactivates A; A deactivates B", "A demotes B; B demotes A", "A deactivates B; B deactivates A", each "… first: it succeeds, and … is then …; one administrator is left" in both orders and "sent at the same time (a smoke test), …" (with spec 1's demotion pair); `account-admin-store.test.ts` "decides two self-deactivations held together at the gate's await one after the other: …" and "decides D-5's first deactivation pair held together the same way: …"
- Deferred rows A3, B1/B2, B3 (deletions), B4, B5/B6, C2. → Test: A3 and C2 as criteria 3, 9 and 10, and `tests/access-checks.test.mjs` (`earlyAdmitted` count 2); B1/B2 `account-admin-routes.test.ts` "on deactivateAccount is not retried: …", "on reactivateAccount is not retried: …"; B3 "ends every session, pending second step, sign-in ticket, …"; B4 `account-deactivation.test.ts` "is created with the session tables, listed among them, with its indexes on until and user_id" and "is pruned with the sessions in bounded steps: …"; B5/B6 `signin-declarations.test.ts` (cookie, origin-checked and counted lists), `route-classes.test.ts` (classes and page-binding list), `account-admin-routes.test.ts` "refuses each without the app's header, or from another origin, origin_refused, writing nothing"

**Deliberate breakages:** the kept hash not written; tombstones not copied; reactivation not clearing kept hashes (old cookie `access_changed`, not `not_signed_in`); the session deletion removed; `deleteAccountChecks` not called; the count leaving out deactivation; a change marked idempotent; `earlyAdmitted` not recognising `access_changed` (ticket left unconsumed).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file. `invitations.cancelled_at` changes an existing table: re-create a local installation (standing rule 8); the build record says so.

## Done looks like

Criteria 1, 3, 4, 9, 10, 11, 12, 13 proven; the gate's story 1.9 comment replaced by the rule; sweeps updated.

## Build Record

Built 2026-12-02 on the worktree branch `claude/story-1-9-spec-2-ef3fba`, cut from `story/1.9` at `33926ba2f282970696d8ea09d8448950b664b113` (spec 1 merged). The `baseline_commit` in the frontmatter is left as written (`3e7614b`, the story's code baseline); the review diff was taken from `33926ba`, so the reviewers read only this spec's changes. The orchestrator froze the spec with the rulings, so it was taken as approved and step 2's checkpoint was not held. As in spec 1, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced (spec builds do not change it, on the orchestrator's instruction).

- **What was built.**
  - `shared/accounts.ts`: `accountStateInput` (`{ accountId, userId, version }`), the one input of both new routes.
  - `shared/routes.ts`: `accountDeactivate` (POST `/api/v1/accounts/deactivate`) and `accountReactivate` (POST `/api/v1/accounts/reactivate`), each administratorOnly, `bindsAccount`, `countsAsUse: true`, replying the bare account entry (spec 1's reading), with `wording.md`'s summaries.
  - `shared/refusal.ts`: `access_changed`'s comment names a session ended by deactivation; its text is unchanged.
  - `server/installation/signInStore.ts`:
    - `SESSIONS_DEACTIVATED_TABLE` (`sessions_deactivated`: `token_hash` primary key, `user_id`, `until`; indexes on `until` and `user_id`), exported, created in the schema beside the session tables, listed in `SIGNIN_TABLES`, and pruned in the bounded prune with the tombstones.
    - `endSessionsForDeactivation(accountId, now)`, public and synchronous: copies each live session's hash with `until` = the earlier of `expires_at` and `last_used_at` + 24 hours, then each tombstone whose successor is one of those live sessions and whose `until` is after `now`, with the earlier of the tombstone's `until` and its successor's; a hash met twice keeps the later time. Then deletes every session of the account through `deleteSessions` (details included), its pending rows and sign-in tickets, `deleteAccountChecks` and the new `deleteSetups`.
    - `clearDeactivated(accountId)`, public and synchronous.
    - `TwoStepAccess` gains `deleteSetups(accountId)`, which deletes only the account's unconfirmed set-up (`two_step_setups`), never a confirmed secret or recovery codes.
  - `server/installation/twoStepStore.ts`: `earlyAdmitted` returns null for `access_changed` as for `not_signed_in`, with its comment extended. The file was in scope for `earlyAdmitted` only; it also gained `deleteSetups` (the orchestrator's ruling, below). `deleteAccountChecks` and its callers are unchanged.
  - `server/installation/gate.ts`: step 2 as D-2. Without a live session, `access_changed` when the presented hash is kept in `sessions_deactivated` with `until` after the deciding time and its account is inactive (`endedByDeactivation`, one SQL read joined to `users`), else `not_signed_in`; a live session of an inactive account is `access_changed`. The story-1.9 comment is replaced by the rule in the file's header.
  - `server/installation/invitationStore.ts`: `invitations.cancelled_at INTEGER` (nullable) in the schema; `cancelSentBy(inviterId, now)` marks every not-yet-cancelled row of that sender cancelled, keeping the row; `liveInvitation` (the read and the accept) requires `cancelled_at IS NULL`, so a cancelled link is `invitation_unusable`. A new invitation for the email still deletes and replaces it (CA-10).
  - `server/installation/accountAdminStore.ts`: the store now takes the sign-in and invitation stores. `deactivate(userId, baseVersion, now)` and `reactivate(userId, baseVersion)`: `account_not_found`, then `user_changed`, then (deactivation only) D-5 in one SQL statement (`role = 'administrator' AND active = 1` for the target, and the count of other active administrators) → `last_administrator`. The state the account already has at the current version answers the entry and writes nothing. Deactivation writes `active = 0, version = version + 1`, then `endSessionsForDeactivation` and `cancelSentBy`; reactivation writes `active = 1, version = version + 1` and `clearDeactivated`. No role compared in TypeScript.
  - `server/installation/Installation.ts`: `ACCOUNT_ADMIN_ROUTES` gains `deactivateAccount: ["accountDeactivate"]` and `reactivateAccount: ["accountReactivate"]`, `accountStateOperationInput`, and the two operations through `gatedWithoutProject` (the deactivation passes the helper's deciding time as `now`). The store is built after the invitation store.
  - `server/api/handlers.ts`: `accountDeactivate` and `accountReactivate`, called without `idempotent`, replying through `accountEntryReply`.
  - `tests/access-checks.test.mjs`: `earlyAdmitted`'s count 1 → 2, its reason extended to `access_changed` (D-12). No other allow-list entry.
- **Where the spec was read, not decided.**
  0. **The spec named the wrong function for set-ups, and the orchestrator ruled.** D-1 says the deactivating step deletes the account's "two-step account checks and unconfirmed set-ups (`twoStep.deleteAccountChecks(accountId)`)", and the spec's Always list says the same. In the code, `deleteAccountChecks` deletes only `account_check_tickets` and `account_password_tickets`; a set-up is kept per account, not per session, so it would survive a quick deactivation and reactivation and could be confirmed after a fresh sign-in. The build stopped and asked; the orchestrator ruled option (a) (Claude, accepted on Kevin's instruction, 2026-12-02): a new `TwoStepAccess.deleteSetups(accountId)`, called only by `endSessionsForDeactivation`, leaving `deleteAccountChecks`, story 1.6's sign-out-everywhere and its password change as they are. `account-deactivation.test.ts` pins both sides: "deletes the kept hashes, … nothing begun before completes" (a set-up begun before cannot be confirmed after reactivation and a fresh sign-in, `two_step_setup_expired`) and "keeps a confirmed secret and its recovery codes through deactivation and reactivation, and the sign-in then still asks for the second step". No source sweep or declaration sweep needed a change for the new method; the two-step store's operation sweep lists `deactivateAccount` among the operations that change the two-step tables, which is the set-up's deletion. `decisions.md` and `SPEC.md` were not edited; the orchestrator adds the dated note.
  1. "The account's unused invitations": every row with `inviter_id` = the account and `cancelled_at IS NULL`, expired ones included (accepted invitations are deleted, so every row is unused). Expired rows are still deleted by the existing bounded prune.
  2. A dead session (past either limit) at the deactivation is deleted but not kept, and a tombstone is kept only when its successor is live: D-1 copies "each of the account's sessions live at `now`" and the tombstones "whose successor is one of those sessions".
  3. The deactivation's `now` is the gated helper's deciding time, so `until` comparisons and the gate's later decisions use the same clock reading.
- **Beyond the spec's file list.** None outside the task's list for code. Tests outside the spec's named list, each a sweep or a test pinning the old answer:
  - `account-store.test.ts` "an account made inactive between the check and the completion …", `invitation-store.test.ts` "for an inactive administrator's session …" and `session-list-store.test.ts` "is not_signed_in for … or an inactive account …" set an account inactive straight in the table while its session row stays, and pinned `not_signed_in`. Under D-2 a live session of an inactive account is `access_changed` (the guard), so each now expects `access_changed`, with its title saying so. The account-store one makes the change between two requests, not across an await inside one, so it is not D-2's named exception.
  - `invitation-store.test.ts`'s stored-row test gains `cancelled_at: null`.
  - The operation and route sweeps: `account-store`, `setup-store`, `signin-store` operation lists; `signin-store` (a second account signed in, deactivated: listed among the operations that change `sessions`; reactivation changes none), `two-step-store` (a second account with a set-up written before the snapshot: deactivation listed among the operations that change the two-step tables), `invitation-store` (the accepted account given an invitation it sent: deactivation listed among those that change `invitations`; both changes among those that change `users`); `route-classes`, `signin-declarations`, `invitation-routes` (each route reaches only its own operation; deactivation of a copied standard account, reactivation of the active administrator), `two-step-routes` reply sweep (each refused `account_changed`); `account-admin-store` routes test.
  - `gate.test.ts` "tells an inactive account apart from no session …" now expects `access_changed` on four classes.
- **Tests first.** Not run before the code: the code and the tests were written in the same pass (the route and operation tests cannot load without `ROUTES.accountDeactivate` and the operations). The deliberate breakages below stand in for the failing-first runs: each listed defect is caught.
- **Deliberate breakages.** A script made each breakage alone, ran the eight affected server test files (`account-deactivation`, `account-admin-routes`, `account-admin-concurrency`, `account-admin-store`, `gate-routes`, `gate`, `invitation-routes`, `two-step-routes`; 167 tests) against it, then restored the code from a copy, checked byte for byte. The spec's eight, then five more:

| Breakage | Seen failing |
|---|---|
| The kept hash not written (sessions' copy removed) | 15 tests: the in-flight test (kept rows), the next-request test, the early-admitted test, the reactivation test, both kept-time tests, the deactivation pairs (the `access_changed` seconds, sequenced and smoke), the self-deactivation test, the held pair, `gate-routes`' deactivated caller and `two-step-routes`' deactivated session |
| Tombstones not copied | 3: the in-flight test (kept rows), the next-request test (the tombstoned cookie answers `not_signed_in`), the reactivation test |
| Reactivation not clearing the kept hashes | 1: the reactivation test (old cookies `access_changed`, not `not_signed_in`) |
| The session deletion removed | 3: the in-flight test, the reactivation test (a session is left), the active-again kept-hash test. The next-request test still passes: a live session of an inactive account is `access_changed` by D-2's guard |
| `deleteAccountChecks` not called | 3: the in-flight test, the next-request test (ticket left), the early-admitted test |
| `deleteSetups` not called (added) | 3: the in-flight test, the early-admitted test, the reactivation test (the set-up is confirmable) |
| Invitations not cancelled (added) | 3: the in-flight test, the cancelled-invitation test, `invitation-routes`' sender-deactivated test |
| The count leaving out deactivation | 5: "A deactivates B first …" (then `last_administrator`), the self-deactivation test, both CA-23 tests, the held self-deactivations |
| `accountDeactivate` marked idempotent | 1: "on deactivateAccount is not retried: …" |
| `accountReactivate` marked idempotent (added) | 1: "on reactivateAccount is not retried: …" |
| `earlyAdmitted` not recognising `access_changed` | 1: the early-admitted test (the ticket is left unconsumed) |
| The gate answering a kept hash `not_signed_in` (added) | 12: the next-request, early-admitted and kept-time tests, the deactivation pairs, the self-deactivation test, the held pair, `gate-routes`' and `two-step-routes`' deactivated callers |
| D-5's count moved before `identify`'s await (added; D-5's named breakage) | 1: only the held self-deactivation test fails; every sequenced test still passes, as D-5 predicts |

The order test added in review ("checks a deactivation's account, then its version, then the rule") was not run against a breakage.
- **D-5's race.** Shown by a held test, not only by construction: `account-admin-store.test.ts` "decides two self-deactivations held together at the gate's await one after the other: …" starts both operations in one turn of the object, so each runs to the gate's await before either decides; with the count read before the await (the breakage) both succeed and the test fails, while every sequenced test still passes.
- **Checks after the review fixes, each run alone:**
  - `npm run typecheck`: clean.
  - `npm test`: 492 passed, 0 failed (baseline 492; the source sweep passes with `earlyAdmitted`'s count 2).
  - `npm run test:server`: 58 files, 976 tests passed (baseline 939 in 57).
  - `npm run build`: passed.
- **Not run:**
  - The browser suite: nothing under `src/` or `browser-tests/` changed; the whole suite runs in CI on the story's pull request.
  - `npm run smoke:selfhost` and `npm run test:sites`.
  - No Wrangler, Cloudflare, Codacy, GitHub or Jira call was made.
  - The worktree had no `node_modules`; `npm ci --ignore-scripts` installed them from the lockfile; no dependency changed.
- **Local installations.** `invitations` changes shape and `sessions_deactivated` is new, with no conversion (standing rule 8). A local development installation needs `site-studio/.wrangler/` deleted and setting up again.
- **Leftover notes for the orchestrator:**
  1. Tombstone chains (review findings B1, E1, E3): a tombstone is kept only when its successor is a live session, as D-1 words it. A cookie rotated away twice within the 60 seconds (A → B → C, B itself a tombstone) is not kept, so cookie A answers `not_signed_in`, not `access_changed`, while the account is inactive. Either way the request is refused. Suggested verdict: accept as a limit (it needs two rotations of one browser's cookie inside a minute, and the answer only changes which refusal the page sees); or rule a recursive walk for a later spec.
  2. A tombstone left when a sign-in or an invitation accept replaced another account's presented session names the deactivated account's session as its successor, so that other cookie is kept under the deactivated account for at most 60 seconds and answers `access_changed` (review finding E2). That cookie was already dead. Suggested verdict: accept; it is D-1's wording, and nothing is granted.
  3. Self-deactivation (D-6) ends the administrator's own session in the same step; the reply is the entry, and the router sets no cookie on a counted use, so the page learns of it on its next request (spec 4's dialog).
  4. Four log files were written outside the worktree, in `E:\dev\PhySecDesign\.claude\worktrees\`, by a relative path: `npmci-s2.log` and `server-run1.log` are this session's (an `npm ci` log and a server-test log, no secrets). `npmci.log` there is not this session's. They were left in place, since the global rule asks before deleting outside a repository.

## Review Triage Log

Three review layers ran, each a fresh subagent on `opus` at **medium** effort (Kevin's instruction):

- Blind Hunter: 12 findings.
- Edge Case Hunter: 3 findings (two the same as B1).
- Verification Gap: 1 gap.

There was one round. The accepted patches were applied in this session, and the checks above were run after them. No breakage was in place while the reviewers read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| V1 | verification-gap | Deactivation's refusal order (`user_changed` before `last_administrator`) is not pinned | low | Patch: `account-admin-store.test.ts` "checks a deactivation's account, then its version, then the rule: account_not_found, then user_changed for the last administrator at a stale version, then last_administrator" |
| B1 | blind | A tombstone chain (A → B → C within 60 seconds) is not kept, so cookie A answers `not_signed_in` | low | Rejected: D-1 keeps the tombstones "whose successor is one of those sessions", and the request is refused either way; the fix adds a recursive walk. Leftover note 1 |
| E1, E3 | edge | The same as B1 | low | As B1 |
| E2 | edge | A tombstone of another account's session, replaced by the deactivated account's sign-in, is kept under that account | low | Rejected: D-1's wording, at most 60 seconds, for a cookie that was already dead and grants nothing. Leftover note 2 |
| B2 | blind | No held-await test for D-2's named exception (deactivation across an await inside one request) | false | D-2 names the exception as a limit and asks for no test; the held test D-5 asks for is in place ("decides two self-deactivations held together …") |
| B3 | blind | Deactivation's atomicity is untested | low | Rejected: `account-admin-store.test.ts`' source test pins that each operation runs through `gatedWithoutProject`, which decides and works inside one `transactionSync`, as spec 1's review accepted |
| B4 | blind | The bare-reset tests check only role, active and version | low | Rejected: version 2 shows that the change ran exactly once; the other effects run in the same step |
| B5 | blind | Self-deactivation is half tested (a refreshed cookie, own sessions kept, own invitations cancelled) | false | The router records a counted use without setting a cookie, and the handler sets none. The other two are the same code path as any account's, tested in `account-deactivation.test.ts` |
| B6 | blind | Criterion 4 tries only the set-up and one account check after reactivation | low | Rejected: the pending row, the sign-in ticket and the password ticket are shown deleted in the deactivating step; completing them is spec 3's (D-9, row B3's tests) |
| B7 | blind | Sign-out is tried only with a plain session's cookie, not the tombstoned one | low | Patch: the sign-out test also signs out the tombstoned cookie, checking success and unchanged kept rows |
| B8 | blind | Only the self-deactivation pairs are held at the await | low | Rejected: D-5 asks for sequenced runs in both orders and a smoke run, with a hold only for its breakage; mixed pairs are not in D-5's table |
| B9 | blind | The spec file's tests, tasks and build record are blank | false | The build record is written after the review, as in spec 1 |
| B10 | blind | The kept-time test claims a cookie no session ever had but tries only no cookie | low | Patch: a well-formed made-up session cookie is now tried too |
| B11 | blind | The `accountDeactivate` summary says "it cannot sign in" without a test here | false | The summary is `wording.md`'s frozen text; D-9's sign-in tests are spec 3's |
| B12 | blind | Two comments badly re-wrapped (`shared/accounts.ts` header, `earlyAdmitted`'s docblock) | low | Patch: both re-wrapped |
