# Story 1.9: decisions (draft, awaiting rulings)

**Not ruled.** Every item below is Claude's recommendation, written for the orchestrator to rule on. Items that touch one of Kevin's own rulings, a standing rule, a ruled value (a CA choice) or another story's scope are marked **Kevin's** or **Flag** in the table and listed first under "Items to see first". Option (a) is the recommendation in each item. Earlier stories' decisions are named "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `3e7614b` (`develop`), as read on 2026-12-02.

## All decisions at a glance

| D | Question | Recommended (option (a)) | Flag |
|---|---|---|---|
| D-1 | How deactivation ends sessions, and how the gate tells them apart | Delete the account's sessions, pending second steps and sign-in tickets in the deactivating step, and keep each ended session's hash in a `sessions_deactivated` table until that session would have ended anyway | story 1.8's deferred entry (D-7, A10) |
| D-2 | What the gate answers a deactivated account's session | `access_changed` on every gated class while the account is inactive and the hash is kept; `not_signed_in` once it is reactivated or the hash's time is over | story 1.8's D-3 table and D-7 |
| D-3 | Base version for account changes; the rename reading | A `version` on each account, raised by every change of its name, role or active state; role change, deactivate and reactivate carry it; the administrator's rename (story 1.10) carries it too; the person's own rename stays without one but raises it | **Kevin's**: standing rule 1 and story 1.6's reading for him to confirm |
| D-4 | The routes | An administrator-only accounts read and three changes (`accountRole`, `accountDeactivate`, `accountReactivate`), the target in `userId`, the page binding, counted use, never retried after a bare reset | story 1.10 builds on the read |
| D-5 | The last-administrator rule and concurrency | Checked in the same synchronous step as the change, after the gate: at least one active administrator must remain; the installation object's single deciding step serialises two requests | CA-23 (reading) |
| D-6 | Changing one's own role or deactivating oneself | Allowed, subject only to D-5 | |
| D-7 | Memberships of a deactivated account | Rows kept; an add of a deactivated account refused `account_deactivated`; the members read gains `active` | story 1.8's D-10 reply shape; story 1.12 |
| D-8 | What else deactivation and reactivation touch | Password, two-step, recovery codes, memberships, names and sign-in counts unchanged; invitations the person sent stay valid; links for the account (story 1.11) and tokens (story 1.19) are theirs | **Flag**: CA-28 (story 1.11), story 1.19 |
| D-9 | What a deactivated account's sign-in answers | `signin_failed`, the one message (unchanged) | story 1.3's D-5 (kept) |
| D-10 | What the open page does | Page clients treat `access_changed` on a request that names no project as a lost session (the session read decides, as for `not_signed_in`); the invite panel closes cleanly when the role drops | story 1.6's E1 flow; story 1.4's deferred entry |
| D-11 | Restore statement | No kind of project record is added; everything here is in the installation object, which a revision restore does not touch | standing rule 9 |
| D-12 | The source sweep | No new allow-list entry expected: the last-administrator count is SQL, and the deactivation answer is in `gate.ts`; any role literal outside the gate needs an entry with its reason | story 1.8's D-13; deferred entry |

## Items to see first

- **D-3 is Kevin's.** Standing rule 1 says no story adds a way to edit a record without a base version. Story 1.6 read the rule as covering shared project records and saved the person's own name last write wins, a reading recorded "for Kevin to confirm" (deferred-work, story 1.6 spec rulings, finding 31), and gave story 1.9 the administrator's rename. Story 1.9's three changes take a base version, as story 1.8's D-10 did for memberships; the open part is whether the person's own rename must also carry one once an administrator can rename them (story 1.10). D-3 recommends: no (the person's own rename stays last write wins, story 1.6's reading), but it raises the account's version, so an administrator's stale page is refused. This keeps story 1.6's routes and page unchanged and leaves Kevin's confirmation of that reading as asked.
- **D-8 touches CA-28 and story 1.19.** CA-28 (story 1.11) cancels the account's unused invitation and reset links at deactivation; no such link exists before story 1.11, so story 1.9 cancels nothing and says so. Invitations a deactivated administrator *sent* are not named by any rule; D-8 recommends they stay valid. Story 1.19 revokes the account's tokens at deactivation (AD-22); no token exists yet.
- **D-5 reads CA-23 against this code base.** "Only active accounts that have accepted their invitation count": an account row exists only after its invitation is accepted (`invitationStore.ts` `acceptInvitation` inserts it), so the rule counts `users` rows with role `administrator` and `active = 1`. An unaccepted invitation with role administrator never counts.
- **D-2 widens `access_changed`.** Story 1.8's D-3 table answers `access_changed` only for a change on an existing project; D-2 adds every gated request of a session ended by deactivation, reads included. The message is already project-neutral (story 1.8's review finding A9); only the comment in `shared/refusal.ts` and `wording.md`'s "When" change.
- **D-7 adds `active` to the members read reply** (story 1.8's D-10). No page reads it yet (story 1.12 will).
- **D-10 changes page clients** in a story whose criteria are server criteria, to take story 1.4's deferred entry (owner story 1.9) and so that a deactivated person's page reacts at once rather than showing a generic refusal.

## Decisions

1. **D-1 How deactivation ends sessions, and how the gate tells them apart** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** In the deactivating step (one `transactionSync`, D-5), delete every session row of the account through `SignInStore.deleteSessions` (which deletes their details rows too), and its pending second-step rows and sign-in tickets (`DELETE … WHERE user_id = ?`, as `endOthersAndRotate` does at `signInStore.ts` 1285–1286). Before deleting, copy each live session's `token_hash` into a new table `sessions_deactivated` (`token_hash` TEXT PRIMARY KEY, `user_id` TEXT, `until` INTEGER UTC ms, indexed on `until` and on `user_id`), where `until` is the earlier of the session's idle end and its 30-day end, the two limits `liveSessionCondition` applies (story 1.6's D-2, CA-47): the moment the cookie would have stopped working anyway. Owned by `SignInStore`, created if absent with the other session tables under data format 1, pruned in bounded steps with the sessions (story 1.3 correction 2). Reactivation deletes the account's rows in the same step as setting it active. Tombstoned hashes (story 1.6's C1) are not copied: a tombstone already grants nothing.
     - Pros: "ends all of its sessions at that moment" holds literally: no session row of an inactive account exists, so no reader can mistake one, whatever filter it applies; deactivation reuses the code path of "sign out everywhere" and password change; the gate can still answer `access_changed`.
     - Cons: one more table and its prune; a hash is kept up to 30 days (a hash only, never a token).
   - (b) Keep the session rows and rely on the account's `active = 0`: every live-session read already filters `u.active = 1` except the gate's own, which tells an inactive account apart; reactivation deletes the rows.
     - Pros: no table; the gate's code already reads it.
     - Cons: sessions are "ended" only by a filter that every present and future reader must apply; the rows (with addresses and places) stay for an inactive account; a reader that forgets the filter revives them.
   - (c) Delete the sessions and keep nothing: the gate answers `not_signed_in`.
     - Cons: fails the criterion "a change refused because the account was deactivated returns the access-changed reason".

2. **D-2 What the gate answers a deactivated account's session** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** In `Gate.decide` step 2 (`server/installation/gate.ts`), when the presented hash names no live session, read `sessions_deactivated` for that hash with `until` after the deciding time, joined to `users`: if found and the account is still inactive, refuse `access_changed`; otherwise `not_signed_in`, as today. A live session whose account is inactive (unreachable under D-1, kept as a guard) is also `access_changed`, replacing today's `not_signed_in` there. This applies to every gated class, reads included, before the page binding, role and project are looked at: the person's access has changed, and nothing else about the request matters. After reactivation the rows are gone, so an old cookie is `not_signed_in` and the person signs in again (criterion 4). The public session read and sign-out are not gated and answer as today (signed out; sign-out succeeds, ending nothing).
     - Pros: one place decides (the gate); the code the page already treats as "your access changed" is the one it gets; after reactivation the ordinary sign-in path applies.
     - Cons: a read refused for deactivation answers 403 rather than 401.
   - (b) `access_changed` only on a change, `not_signed_in` on a read.
     - Cons: two answers for one state; the page must handle both for the same person.

3. **D-3 Base version for account changes, and the rename reading** — **Kevin's** (standing rule 1; story 1.6's reading) (Claude's recommendation, awaiting Kevin).
   - (a) **Recommended.** Add `version INTEGER NOT NULL DEFAULT 1` to `users` (`setupStore.ts`'s schema). Every change of the account's name, installation role or active state adds 1, in the same step as the change: the three changes of D-4, and story 1.6's own rename (`accountStore.ts` `changeName`), which keeps taking no version (its reading stands for Kevin to confirm). Role change, deactivate and reactivate carry the version the page read; another version is refused `user_changed` and writes nothing. Story 1.10's administrator rename will carry the version too (this story records it as the reading for story 1.10; it builds no rename). Password, two-step and session changes do not raise it: they are not fields an administrator edits. Before the first release the changed shape re-creates development and test installations (standing rule 8), so no conversion is written; the build record says to re-create a local installation.
     - Pros: standing rule 1 met for every administrator change; one version for the account row, as story 1.8 gave each membership row; an administrator's page is refused after the person renames themselves, so it never writes over a name it did not see.
     - Cons: an administrator's role change is refused (to read again) after a concurrent self-rename, though the fields differ.
   - (b) A version per field (name, role, active).
     - Cons: three columns for one record; the page must keep three.
   - (c) No version: set-to-state changes ("make standard", "deactivate") are idempotent, so last write wins.
     - Cons: breaks standing rule 1 as written; two administrators acting on stale pages overwrite each other silently.
   - (d) Also require a version on the person's own rename.
     - Cons: changes story 1.6's route, page and tests for a race between a person and an administrator that (a) already refuses on the administrator's side.

4. **D-4 The routes** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** Four routes in `shared/routes.ts`, inputs and replies in a new `shared/accounts.ts`:

     | Route id | Method, path | Input | Reply | Class, flags |
     |---|---|---|---|---|
     | `accounts` | GET `/api/v1/accounts` | none | `{ accounts: [{ id, name, email, role, active, version }] }`, every account, deactivated included, sorted by name with story 1.7's collator, then email | administratorOnly; no page binding (a GET, as story 1.8's members read) |
     | `accountRole` | POST `/api/v1/accounts/role` | `{ accountId, userId, role: "administrator" \| "standard", version }` | the account entry | administratorOnly, `bindsAccount`, `countsAsUse` |
     | `accountDeactivate` | POST `/api/v1/accounts/deactivate` | `{ accountId, userId, version }` | the account entry | administratorOnly, `bindsAccount`, `countsAsUse` |
     | `accountReactivate` | POST `/api/v1/accounts/reactivate` | `{ accountId, userId, version }` | the account entry | administratorOnly, `bindsAccount`, `countsAsUse` |

     `accountId` is the page binding (story 1.8's D-9, `PAGE_BINDING_FIELD`); the person acted on is `userId`, so the two never share a field. Refusals, in order after the gate: `account_not_found` (404, reused) for an unknown `userId`; `user_changed` for another version; `last_administrator` (D-5). A change to the state the account already has (same role; deactivating an inactive account; reactivating an active one) with the current version succeeds and changes nothing, version included. Each runs in a new `AccountAdminStore` (`server/installation/accountAdminStore.ts`) called by its operation inside one `transactionSync` right after `gate.decide`, through a gated helper for routes that name no project (`Installation.ts` `gated` requires a project today). `callObject`: the read idempotent (retried once); the three changes never retried after a bare reset (deferred rows B1, B2).
     - Pros: matches story 1.8's membership routes in shape; story 1.10's Users screen calls these; the read is what makes the version usable.
     - Cons: four routes and a store for a story without a screen.
   - (b) One route `accountUpdate` with optional `role` and `active`.
     - Cons: one request mixing two rules (D-5 applies to both) and two refusal paths; harder to test and to class later.

5. **D-5 The last-administrator rule and concurrency** — reads CA-23 (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** In the same synchronous step as the change, after `gate.decide` admits the caller and the version matches: when the change would demote an active administrator or deactivate one, count `users` rows with `role = 'administrator' AND active = 1` other than the target; if none, refuse `last_administrator` and write nothing. Per CA-23 only active accounts that have accepted their invitation count, and in this code base only accepted invitations have an account row (Items above). Two requests at the same moment: the installation object's only await is the gate's `identify` (the cookie's hash); the decision, the count and the write follow in one `transactionSync`, so the second request reads the first one's result. Tests send two requests with `Promise.all` through the router: (i) administrator A demotes A and demotes B at once → one succeeds, the other `last_administrator`, one administrator left; (ii) the same with deactivation; (iii) A demotes B while B demotes A → the first succeeds, the second is refused by the gate `administrator_only` (its caller is no longer an administrator); in every case exactly one administrator remains and exactly one request is refused.
     - Pros: no lock, queue or retry; the rule and the change cannot be separated; the test shows both orders.
     - Cons: none found.
   - (b) A count kept in a row and compared-and-set.
     - Cons: a second source of truth for what `users` already says.

6. **D-6 Changing one's own role or deactivating oneself** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** Allowed, limited only by D-5. An administrator who demotes themselves is decided as standard from their next request; one who deactivates themselves gets the success reply, and their next request is `access_changed` (their session was ended with the rest).
     - Pros: no rule the story or FR-68 does not state; D-5 already prevents the lockout that a self-rule would guard.
     - Cons: an administrator can end their own access by mistake while another administrator exists.
   - (b) Refuse acting on oneself (a new refusal).
     - Cons: a rule nobody asked for; another code and text.

7. **D-7 Memberships of a deactivated account** (deferred row A4) (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** Deactivation leaves the account's membership rows as they are, so reactivation restores the same projects and roles. `MembershipStore.addMember` refuses an inactive account `account_deactivated` (409) and writes nothing, as CA-10 refuses inviting a deactivated email; role change and removal of an existing member work whatever the account's state (an administrator may tidy up). The members read gains `active` (boolean) on each member, so story 1.12 can mark them; the gate already refuses the account itself, so its rows grant nothing while it is inactive.
     - Pros: reactivation is a clean undo; the add's refusal matches the invitation rule; the read hides nothing an administrator needs.
     - Cons: the members reply shape changes (no page reads it yet).
   - (b) Remove the memberships at deactivation.
     - Cons: reactivation then needs every membership set again; removal is a separate decision FR-68 gives administrators.
   - (c) Allow adding a deactivated account.
     - Cons: inconsistent with CA-10 and with the Users screen's "Deactivated" state.

8. **D-8 What else deactivation and reactivation touch** — **Flag**: CA-28, story 1.19 (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** Deactivation changes only `active` (to 0) and `version`, and ends sessions as D-1. It leaves the password hash, two-step secret, recovery codes, memberships (D-7), names in records (criterion 7) and sign-in failure counts and markers as they are. Reactivation sets `active` to 1, raises the version and deletes the account's `sessions_deactivated` rows; it creates no session (criterion 4) and resets nothing (criterion 5: the same password works). Unused invitations the deactivated person sent stay valid: they were issued by an administrator at the time and record that administrator's name (story 1.8's D-8); story 1.11's Users list shows and cancels them. Cancelling the account's own unused invitation and reset links (CA-28) is story 1.11's, as the story's Notes say, since no such link exists before it; revoking its tokens is story 1.19's (AD-22).
     - Pros: a minimal, reversible state change; nothing done by deactivation needs undoing at reactivation except sessions, which must stay ended.
     - Cons: invitations sent by someone later deactivated still work until they expire or are cancelled.
   - (b) Cancel invitations the deactivated person sent.
     - Cons: punishes the invitees; not asked by any rule; story 1.11 owns cancelling links.

9. **D-9 What a deactivated account's sign-in answers** (story 1.3's D-5 kept) (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** Unchanged: `attempt` treats an inactive account as a stand-in (`signInStore.ts` 870) and answers `signin_failed`, "That email and password do not match.", the one message story 1.3 gives a wrong email, a wrong password and an inactive account; completion and the second step re-check `active` (`signInStore.ts` 961, 1100), so a deactivation between the two calls fails the sign-in (deferred row B3). Story 1.9 adds tests only.
     - Pros: no disclosure of an account's state to anyone; no change to a ruled flow.
     - Cons: a deactivated person with the right password is told it does not match, not that they are deactivated.
   - (b) Check the real hash for an inactive account and answer a new `account_deactivated_signin` ("This account is deactivated. Ask an administrator.") when it matches.
     - Pros: honest to the person.
     - Cons: overturns story 1.3's D-5; tells anyone holding a leaked password that the account exists and is deactivated.

10. **D-10 What the open page does** (deferred row A1) (Claude's recommendation, awaiting the orchestrator).
    - (a) **Recommended.** The page clients that map `not_signed_in` to a lost session (`src/sessionUse.js`, `src/account/accountClient.js`, `src/account/twoStepClient.js`, `src/admin/invitationClient.js`, `src/projects/projectsClient.js`) map `access_changed` on those same requests (none of which names a project) the same way, so the session read after a refusal (`src/main.jsx` `readAfterRefusal`, story 1.6's E1) decides: for a deactivated account it answers signed out, and the session-ended dialog shows, as for any ended session; a sign-in then answers D-9's message. A role change is applied by the session reads the page already makes (`applySession` when `role` differs); the account menu drops or gains "Invite a person" without a reload, and when the role drops while the invite panel is open, the panel closes, focus returns to the account menu button and its loaded state is dropped (story 1.4's deferred entry). Browser tests in Chromium and WebKit iPhone. No new text.
      - Pros: the deactivated person's page reacts on its next request like any ended session; story 1.4's entry is closed where it was sent.
      - Cons: a page spec in a story without a screen.
    - (b) No page change: the forms show `access_changed`'s message, and the next session read shows the dialog.
      - Cons: leaves story 1.4's entry open again; a deactivated person may see "Your access does not allow this" before the dialog, depending on what they do first.

11. **D-11 Restore statement** (standing rule 9) (Claude's recommendation, awaiting the orchestrator).
    - (a) **Recommended.** Story 1.9 adds no kind of project record: the account's role, state and version and the `sessions_deactivated` rows live in the installation object, which no revision restore touches (story 1.8's D-12). SPEC.md states it under Access and restore; no test, as nothing restores a revision yet. Installation recovery (FR-34, "accounts, roles and memberships as they were at the recovery point") is Epic 8's.

12. **D-12 The source sweep** (deferred row A3) (Claude's recommendation, awaiting the orchestrator).
    - (a) **Recommended.** The deactivation answer is written in `gate.ts`, one of the sweep's two gate files. The last-administrator count is SQL (`role = 'administrator'`), which the role-test pattern does not match, and is a rule about the installation, not an access check. Store code tests no role with `===` (a role *change* compares the input to the stored value, never to a literal). If a build needs a role literal outside the gate, it adds an `ALLOWED` entry in `tests/access-checks.test.mjs` with its reason and count, and the build record names it. Story 1.8's deferred entry asked for an allow-list entry; under (a) none may be needed, and the build record says which.
      - Pros: the sweep stays strict; no entry for a rule that is not an access check.
    - (b) Add an entry pre-emptively.
      - Cons: the sweep fails on an unused entry (a listed use that is gone fails).

## Limits recorded (for the ruling)

- A session hash is kept up to 30 days after deactivation, never the token (D-1).
- An administrator's role change is refused after a concurrent self-rename (D-3).
- An administrator can deactivate themselves while another administrator exists (D-6).
- Invitations a deactivated administrator sent stay valid until they expire or story 1.11 cancels them (D-8).
- A deactivated person with the right password is told the email and password do not match (D-9).
