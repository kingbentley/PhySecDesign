# Brownfield notes: the code story 1.9 changes

What stories 1.1 to 1.8 left in `site-studio/`, read on 2026-12-02 at `3e7614b` (`develop`). Paths are under `site-studio/`; line numbers as read that day. Nothing here is built for story 1.9.

## What exists today

- **Accounts.** `users` (`server/installation/setupStore.ts` 69–82): `id`, `email` (unique), `name`, `role` CHECK (`administrator`, `standard`), `active` INTEGER default 1, password columns, `created_at`. No version. An account row is inserted only by set-up (`setupStore.ts` 377) and by accepting an invitation (`invitationStore.ts` 247–268), so every row is an accepted account (CA-23). Nothing sets `active` to 0 or changes `role`.
- **Invitations.** `invitations` (`invitationStore.ts` 54–60): one per email, with its `role`, `inviter_id`, `inviter_name`, `inviter_via`, expiry; accepting deletes the row and inserts the account with the invitation's role. No cancelled state; no route lists or cancels invitations.
- **The gate.** `Gate.decide` (`server/installation/gate.ts`) reads the session's account without the active filter (`sessionAccount`) and refuses an inactive account `not_signed_in`, with the comment "Story 1.9 answers an inactive account `access_changed`". The role is read in the same step, so a role change already decides the next request (story 1.8's D-1). The Worker half (`server/api/gate.ts`) needs no change.
- **Gated operations.** `Installation.ts` `gated(gate, accepts, work)` (end of file) identifies, reads the clock, and runs `decide` and `work` in one `transactionSync`, but requires a project; `admit` (470) decides without work (the use ping, `sessionUse`, class personOnly). The account changes need a project-less gated helper (D-4).
- **Sessions.** `signInStore.ts`: `deleteSessions` (private, 1212) deletes sessions by a condition with their details rows; `endOthersAndRotate` (1273–1290) also deletes the account's pending second-step rows and sign-in tickets and calls `twoStep.deleteAccountChecks(accountId)`; `liveSessionAccount` (1417) and `sessionInfo` (1440) filter `u.active = 1`; `attempt` treats an inactive account as a stand-in (870); `complete` (961) and `secondStep` (1100) re-check `active` and the hash, and `secondStep` without a live pending row answers `second_step_expired` (1084–1090). Tombstones (`session_rotations`, story 1.6's C1) last 60 seconds. The idle limit is 24 hours (`shared/signin.ts`), the absolute limit 30 days (CA-47). `prune` (666) is bounded.
- **Two-step store.** `twoStepStore.ts` `earlyAdmitted` (337–344) swallows only `not_signed_in` from an early `gate.decide`, so a completion skips its cryptography and still consumes its ticket (callers 652, 769, 799); it is an `ALLOWED` entry (count 1) in the source sweep.
- **Memberships.** `membershipStore.ts` `account()` and `members()` read `users` with no `active` condition; `addMember` refuses `member_exists` and `account_not_found`.
- **Records with names at the time.** `projects.created_by_name`, `project_members.added_by_name`, `invitations.inviter_name` (story 1.8's D-8).
- **Refusals.** `shared/refusal.ts` 40–96.
- **Source sweep.** `tests/access-checks.test.mjs` fails on a gate code outside the two gate files, a role literal compared with `===`/`!==`/`case` (an SQL `role = 'administrator'` does not match), or `liveSessionAccount(`; `ALLOWED` lists eight uses with exact counts, and an unused entry fails.
- **Page.** `src/main.jsx` `readAfterRefusal` (around 739) runs a session read after a `not_signed_in` refusal and shows the session-ended dialog when signed out; on an unchecked read the form shows `not_signed_in`'s message; `applySession` applies a changed `role`. Five clients map only `not_signed_in` to a lost session: `src/sessionUse.js` 43, `src/account/accountClient.js` 159/177, `src/account/twoStepClient.js` 129/151, `src/admin/invitationClient.js` 67, `src/projects/projectsClient.js` 71/93/206 (206 is `recordOutcome`, the project read). `src/AccountMenu.jsx` renders "Invite a person" (261) and the invite panel while `isAdministrator`.

## What each spec changes

| File | Spec | Change |
|---|---|---|
| `shared/accounts.ts` (new) | 1, 2 | the read's reply, the account entry, `accountRole`'s input (1); deactivate and reactivate inputs (2) |
| `shared/routes.ts` | 1, 2 | `accounts`, `accountRole` (1); `accountDeactivate`, `accountReactivate` (2) |
| `shared/refusal.ts` | 1, 2, 3 | `user_changed`, `last_administrator` (1); `access_changed`'s comment (2); `account_deactivated` (3) |
| `server/installation/setupStore.ts` | 1 | `users.version` |
| `server/installation/accountAdminStore.ts` (new) | 1, 2 | the read, the role change, the rule in SQL (1); deactivate, reactivate (2) |
| `server/installation/accountStore.ts` | 1 | `changeName` raises `users.version` (D-3) |
| `server/installation/Installation.ts` | 1, 2 | the project-less gated helper and the operations with their accepted routes |
| `server/api/handlers.ts` | 1, 2 | the handlers; changes without `idempotent` |
| `server/installation/signInStore.ts` | 2 | `sessions_deactivated`, its prune, `endSessionsForDeactivation`, `clearDeactivated`, `SESSIONS_DEACTIVATED_TABLE` exported |
| `server/installation/gate.ts` | 2 | D-2's answer in step 2 |
| `server/installation/twoStepStore.ts` | 2 | `earlyAdmitted` also returns null for `access_changed` |
| `server/installation/invitationStore.ts` | 2 | `cancelled_at`; cancelling the account's unused invitations; read and accept refuse a cancelled one (D-8 (a)) |
| `server/installation/membershipStore.ts`, `shared/projects.ts` | 3 | `account_deactivated` on add; `active` in the members read |
| `src/` five clients, `src/main.jsx` (the unchecked path's message only), `src/AccountMenu.jsx`, `src/projects/` list control | 4 | D-10 |

## Tests

| Test | Spec | Change |
|---|---|---|
| `server-tests/account-admin-store.test.ts`, `account-admin-routes.test.ts` (new) | 1, 2 | the read, the three changes, versions, inputs, origin refusals, the rule, CA-23 |
| `server-tests/account-admin-concurrency.test.ts` (new) | 1, 2 | D-5's pairs (the demotion pair in 1, the rest in 2) |
| `server-tests/account-deactivation.test.ts` (new) | 2 | criteria 3, 4, 10 |
| `server-tests/account-deactivation-records.test.ts` (new) | 3 | criterion 7 |
| `server-tests/route-classes.test.ts`, `signin-declarations.test.ts` | 1, 2 | the new routes' classes and flags pinned |
| Route sweeps `invitation-routes.test.ts`, `two-step-routes.test.ts` (inputs per route) | 1, 2 | entries for the new routes |
| Operation sweeps (`account-store`, `signin-store`, `setup-store`, `invitation-store`, `two-step-store`, `membership-store` lists and changed tables) | 1, 2, 3 | the new operations and tables; `changeName` now changes `users.version` |
| `server-tests/gate-routes.test.ts`, `gate.test.ts` | 2 | the deactivated caller (criterion 9); kept hash, expiry, reactivation |
| `server-tests/two-step-routes.test.ts`, `two-step-store.test.ts` | 2 | a deactivated session's account check consumes its ticket and answers `access_changed` |
| `server-tests/invitation-routes.test.ts`, `invitation-store.test.ts` | 2 | a cancelled invitation's read and accept `invitation_unusable` |
| `server-tests/signin-routes.test.ts`, `second-step-routes.test.ts` | 3 | sign-in while deactivated, in mid-flight, after reactivation |
| `server-tests/membership-store.test.ts`, `membership-routes.test.ts` | 3 | `account_deactivated`; `active` in the read (the pinned reply shape changes) |
| `server-tests/account-store.test.ts` | 1 | the rename raises the version |
| `tests/access-checks.test.mjs` | 2 | `earlyAdmitted`'s count 1 → 2 (D-12) |
| `tests/session-use.test.mjs`, `projects-client.test.mjs`, `invitation-client.test.mjs`, the account clients' tests where they exist | 4 | the `access_changed` mapping |
| `browser-tests/account-state.spec.mjs` (new); `account.spec.mjs`, `invitation.spec.mjs`, `projects.spec.mjs` run as affected | 4 | D-10's flows |

## Build order

`shared/routes.ts`, `shared/refusal.ts`, `server/api/handlers.ts`, `server/installation/Installation.ts` and the sweeps are touched by specs 1–3, so they run strictly 1 → 2 → 3. Spec 4 touches only `src/` and `browser-tests/` and uses specs 1 and 2's routes; it runs after spec 3 by order, not need.
