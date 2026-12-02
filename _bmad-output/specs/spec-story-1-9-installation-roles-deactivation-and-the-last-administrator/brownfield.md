# Brownfield notes: the code story 1.9 changes

What stories 1.1 to 1.8 left in `site-studio/`, read on 2026-12-02 at `3e7614b` (`develop`). Paths are under `site-studio/`; line numbers as read that day. Nothing here is built for story 1.9.

## What exists today

- **Accounts.** `users` (`server/installation/setupStore.ts` 69–82): `id`, `email` (unique), `name`, `role` CHECK (`administrator`, `standard`), `active` INTEGER default 1, password columns, `created_at`. No version. An account row is inserted only by set-up (`setupStore.ts` 377) and by accepting an invitation (`invitationStore.ts` 247–268), so every row is an accepted account (CA-23). Nothing sets `active` to 0 or changes `role`.
- **The gate.** `Gate.decide` (`server/installation/gate.ts`) reads the session's account without the active filter (`sessionAccount`) and today refuses an inactive account `not_signed_in` with the comment "Story 1.9 answers an inactive account `access_changed`". `isAdministrator` comes from the role read in the same step, so a role change already decides the next request; nothing is held (story 1.8's D-1). The Worker half (`server/api/gate.ts`) needs no change.
- **Gated operations.** `Installation.ts` `gated(gate, accepts, work)` (end of file) identifies, reads the clock, and runs `decide` and `work` in one `transactionSync`, but requires the gate input to name a project; `admit` (470) decides without work. The three account changes need a gated helper for routes that name no project (D-4).
- **Sessions.** `signInStore.ts`: `deleteSessions` (around 1213) deletes session rows by a condition and their details rows; `endOthersAndRotate` (1273) also deletes the account's pending second-step rows and tickets (1285–1286); `liveSessionAccount` (1417) and `sessionInfo` (1440) filter `u.active = 1`; `attempt` treats an inactive account as a stand-in (870); `complete` (961) and `secondStep` (1100) re-check `active` and the hash. Sessions and tombstones are pruned in bounded steps (`prune`, 666).
- **Memberships.** `membershipStore.ts` `account()` and `members()` read `users` with no `active` condition (deferred row A4); `addMember` refuses `member_exists` and `account_not_found`.
- **Records with names at the time.** `projects.created_by_name`, `project_members.added_by_name`, `invitations.inviter_name` (story 1.8's D-8): deactivation changes none.
- **Refusals.** `shared/refusal.ts` 54–96: `not_signed_in`, `administrator_only`, `access_changed`, `account_changed`, `project_not_found`, `member_exists`, `account_not_found`, `membership_changed`.
- **Source sweep.** `tests/access-checks.test.mjs` fails on a gate code outside the two gate files, a role literal compared with `===`/`!==`/`case`, or `liveSessionAccount(`; `ALLOWED` lists eight uses with exact counts, and an unused entry fails.
- **Page.** `src/main.jsx` `readAfterRefusal` (around 739) runs a session read after a `not_signed_in` refusal and shows the session-ended dialog when signed out; `applySession` applies a changed `role`. Five clients map only `not_signed_in` to a lost session: `src/sessionUse.js` 43, `src/account/accountClient.js` 159/177, `src/account/twoStepClient.js` 129/151, `src/admin/invitationClient.js` 67, `src/projects/projectsClient.js` 71/93/206. `src/AccountMenu.jsx` renders "Invite a person" (261) and the invite panel while `isAdministrator` (story 1.4's deferred entry: no focus return or state reset when the role drops).

## What each spec changes

| File | Spec | Change |
|---|---|---|
| `shared/accounts.ts` (new) | 1 | `accountsReply`, `accountEntry`, inputs of `accountRole`; spec 2 adds deactivate and reactivate inputs |
| `shared/routes.ts` | 1, 2 | `accounts`, `accountRole` (1); `accountDeactivate`, `accountReactivate` (2) |
| `shared/refusal.ts` | 1, 2, 3 | `user_changed`, `last_administrator` (1); `access_changed`'s comment (2); `account_deactivated` (3) |
| `server/installation/setupStore.ts` | 1 | `users.version` |
| `server/installation/accountAdminStore.ts` (new) | 1, 2 | accounts read, role change, the last-administrator count (1); deactivate, reactivate (2) |
| `server/installation/accountStore.ts` | 1 | `changeName` raises `users.version` (D-3) |
| `server/installation/Installation.ts` | 1, 2 | the project-less gated helper and the operations with their accepted routes |
| `server/api/handlers.ts` | 1, 2 | the handlers; changes without `idempotent` |
| `server/installation/signInStore.ts` | 2 | `sessions_deactivated`, its prune, ending an account's sessions with their hashes kept, deleting them at reactivation |
| `server/installation/gate.ts` | 2 | D-2's answer in step 2 |
| `server/installation/membershipStore.ts`, `shared/projects.ts` | 3 | `account_deactivated` on add; `active` in the members read |
| `src/` five clients, `src/AccountMenu.jsx` | 4 | D-10 |

## Tests that change

| Test | Spec | Change |
|---|---|---|
| `server-tests/route-classes.test.ts`, `signin-declarations.test.ts` | 1, 2 | the new routes' classes and flags pinned |
| Route sweeps `invitation-routes.test.ts`, `two-step-routes.test.ts` (inputs per route) | 1, 2 | entries for the new routes |
| Operation sweeps (`account-store`, `signin-store`, `setup-store`, `invitation-store`, `two-step-store`, `membership-store` lists and changed tables) | 1, 2, 3 | the new operations and tables; `changeName` now changes `users.version` |
| `server-tests/gate-routes.test.ts` | 2 | the matrix gains a deactivated caller (criterion 9) |
| `server-tests/gate.test.ts` | 2 | an inactive account's live session and a kept hash answer `access_changed`; after reactivation `not_signed_in` |
| `server-tests/signin-routes.test.ts`, `second-step-routes.test.ts` | 3 | sign-in while deactivated, in mid-flight, after reactivation |
| `server-tests/membership-store.test.ts`, `membership-routes.test.ts` | 3 | `account_deactivated`, `active` in the read (the reply shape pinned there changes) |
| `server-tests/account-store.test.ts` | 1 | the rename raises the version |
| `tests/access-checks.test.mjs` | 1, 2 | passes unchanged unless the build record names an entry (D-12) |
| `browser-tests/` (new `account-state.spec.mjs`) | 4 | D-10's flows; existing `account.spec.mjs` and `invitation.spec.mjs` run as affected files |

## Build order

`shared/routes.ts`, `shared/refusal.ts`, `server/api/handlers.ts`, `server/installation/Installation.ts` and the sweeps are touched by specs 1–3, so they run **strictly one after another**: 1 → 2 → 3, then 4. Spec 4 touches only `src/` and `browser-tests/` but needs specs 2 and 3's server behaviour for its tests. A local development installation must be re-created after spec 1, which adds `users.version` to an existing table (standing rule 8); spec 2's `sessions_deactivated` is a new table created if absent and forces nothing. Spec 1's build record says so.
