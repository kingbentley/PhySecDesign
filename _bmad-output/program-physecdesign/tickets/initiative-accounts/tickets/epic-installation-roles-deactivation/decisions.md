# Story 1.9: decisions (ruled 2026-12-02)

**Decided.** Every item was ruled on 2026-12-02 as its option (a), as recommended, with the review's accepted findings applied (`review-spec.md`). D-3 and D-8 are Kevin's own rulings ("(a) for both", 2026-12-02). D-1, D-2, D-4 to D-7 and D-9 to D-13 are "Claude, accepted on Kevin's instruction, 2026-12-02": the orchestrator session's rulings, not Kevin's item-by-item decisions, and Kevin may overrule any. Rejected options are kept for the record. Two marks in the table say who saw an item first: **Kevin's** (it touches one of Kevin's rulings, a standing rule he was asked to confirm, or a security exposure he should weigh) and **Flag** (it touches another story's ruling or scope, or a CA choice). Exactly those items are listed under "Items seen first". The "Touches" column names every cross-reference. Earlier stories' decisions are named "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `3e7614b` (`develop`), as read on 2026-12-02.

## All decisions at a glance

| D | Question | Ruled (option (a)) | Mark | Touches |
|---|---|---|---|---|
| D-1 | How deactivation ends sessions, and how the gate tells them apart | In the deactivating step, delete everything "sign out everywhere" deletes for the account and keep each live session's hash, and each live tombstone's, in `sessions_deactivated` until that cookie would have stopped working anyway (at most 24 hours after its last use) | | story 1.8's deferred entry (D-7, A10); story 1.6's C1 |
| D-2 | What the gate answers a deactivated account's session | `access_changed` on every gated class while the account is inactive and the hash is kept; `not_signed_in` otherwise; `earlyAdmitted` treats both alike | **Flag** | story 1.8's D-3 table, D-7; story 1.5/1.6 ticket rule |
| D-3 | Base version for account changes; the rename reading | `users.version`, raised by every change of name, role or active state; the three changes carry it; the person's own rename stays without one but raises it; story 1.10's administrator rename carries it | **Kevin's** | standing rule 1; story 1.6's reading |
| D-4 | The routes | An administrator-only accounts read and three changes (`accountRole`, `accountDeactivate`, `accountReactivate`), target `userId`, page binding, counted use, origin rule, never retried after a bare reset | | story 1.10; standing rule 13 |
| D-5 | The last-administrator rule and concurrency | In SQL, in the same synchronous step as the change, after the gate; the object's single deciding step serialises two requests; tests in both orders | **Flag** | CA-23 (reading) |
| D-6 | Changing one's own role or deactivating oneself | Allowed, subject only to D-5 | | |
| D-7 | Memberships of a deactivated account | Rows kept; an add of a deactivated account refused `account_deactivated`; the members read gains `active` | **Flag** | story 1.8's D-10 reply shape; story 1.12 |
| D-8 | What else deactivation and reactivation touch | Unused invitations the deactivated account sent are marked cancelled in the deactivating step (rows and sender's name kept, links refused); nothing else changes; the account's own links (story 1.11) and tokens (story 1.19) are theirs | **Kevin's** | CA-28 (story 1.11); story 1.19; security |
| D-9 | What a deactivated account's sign-in answers | `signin_failed`, the one message (unchanged) | **Flag** | story 1.3's D-5 (kept) |
| D-10 | What the open page does | Five clients treat `access_changed` as a lost session; `administrator_only` on the invite or project create brings a session read; the invite panel follows the role | **Flag** | story 1.6's E1 flow; story 1.4's and 1.7's deferred rows |
| D-11 | Restore statement | No kind of project record added | | standing rule 9 |
| D-12 | The source sweep | Last-administrator rule in SQL; one count change for `earlyAdmitted`; no other entry | | story 1.8's D-13 |
| D-13 | Story 1.10's "not saved: access changed" for a demoted administrator | The server keeps answering `administrator_only`; story 1.10's page shows it on an Administration save as "not saved: access changed" | **Flag** | story 1.10's criterion |

## Items seen first

- **D-3 (Kevin's).** Must the person's own rename carry a base version now that an administrator can change the same account? Ruled by Kevin, 2026-12-02 ("(a) for both"): no, but it raises the account's version so an administrator's stale page is refused; story 1.10's administrator rename carries the version. This also confirms story 1.6's reading of standing rule 1 for a person's own rename (story 1.6's finding 31).
- **D-8 (Kevin's).** An invitation carries a role, and accepting it creates an account with that role (`invitationStore.ts` 54, 263); no route lists or cancels invitations before story 1.11. Left valid, invitations a deactivated administrator sent, including administrator invitations to addresses they control, would still mint accounts after the deactivation (review finding A5). Ruled by Kevin, 2026-12-02 ("(a) for both"): mark that account's unused invitations cancelled in the deactivating step, keeping each row and its sender's name, so the links stop working while the record still shows who sent it (criterion 7 names "invitations sent" among the records that keep the name, so deleting them was not recommended). CA-28 (story 1.11) cancels the deactivated account's *own* links, which do not exist yet; story 1.19 revokes its tokens (AD-22), which do not exist yet.
- **D-2 (Flag).** Widens `access_changed` beyond story 1.8's D-3 table (a change on an existing project) to every gated request of a session ended by deactivation, reads included; the text is already project-neutral. It also makes `twoStepStore.ts` `earlyAdmitted` recognise `access_changed` beside `not_signed_in`, so a completion by a deactivated session still consumes its ticket (story 1.5/1.6's rule; review finding A3).
- **D-5 (Flag).** Reads CA-23 against this code base: an account row exists only after its invitation is accepted (`invitationStore.ts` `acceptInvitation`), so the rule counts `users` rows with role `administrator` and `active = 1`.
- **D-7 (Flag).** Adds `active` to story 1.8's members read reply; no page reads it yet (story 1.12 will).
- **D-9 (Flag).** Keeps story 1.3's one sign-in message for an inactive account; a deactivated person with the right password is told it does not match.
- **D-10 (Flag).** Page clients change in a story whose criteria are server criteria, taking story 1.4's deferred entry and story 1.7's addition to it.
- **D-13 (Flag).** Story 1.10's criterion says a demoted administrator's Administration save shows "not saved: access changed"; the gate answers that save `administrator_only` (review finding A10).

## Decisions

1. **D-1 How deactivation ends sessions, and how the gate tells them apart** (Claude, accepted on Kevin's instruction, 2026-12-02; option (a)).
   - (a) **Ruled.** A new public, synchronous `SignInStore.endSessionsForDeactivation(accountId, now)`, called inside the deactivating step's `transactionSync` (D-5), does in this order:
     1. Copies into a new table `sessions_deactivated` (`token_hash` TEXT PRIMARY KEY, `user_id` TEXT, `until` INTEGER UTC ms; indexed on `until` and on `user_id`) the hash of each of the account's sessions live at `now`, with `until` = the earlier of its idle end (`last_used_at` + the idle limit, 24 hours, `shared/signin.ts`) and its 30-day end, the two limits `liveSessionCondition` applies; and each tombstone (story 1.6's C1, `session_rotations`) whose successor is one of those sessions and whose `until` is after `now`, with `until` = the earlier of the tombstone's and its successor's (review findings A12, E4: a browser whose rotation reply was lost holds such a cookie).
     2. Deletes what `endOthersAndRotate` deletes for an account (`signInStore.ts` 1273–1290), for all of its sessions with none kept: the session rows and their details rows (through the private `deleteSessions`), its pending second-step rows, its sign-in tickets, and its two-step account checks and unconfirmed set-ups (`twoStep.deleteAccountChecks(accountId)`) (review findings A4, E6, A13).
     A second public synchronous method `clearDeactivated(accountId)` deletes the account's kept rows, called by reactivation in its step. `SESSIONS_DEACTIVATED_TABLE` is exported for the gate, which reads it as it reads `SESSIONS_TABLE`. The table is created if absent with the other session tables under data format 1 and pruned in bounded steps with them (story 1.3 correction 2). A kept hash is gone at most 24 hours after the session's last use; a deactivated person who comes back after that gets `not_signed_in` and then D-9's sign-in answer (review finding A1).
     - Pros: "ends all of its sessions at that moment" holds literally, and nothing begun before the deactivation can be completed after a quick reactivation (criterion 4's intent); reuses "sign out everywhere"'s deletions; the gate can still answer `access_changed`.
     - Cons: one more table and its prune; hashes kept up to a day.
   - (b) Keep the session rows and rely on the account's `active = 0`: every live-session read already filters `u.active = 1` except the gate's own; reactivation deletes the rows.
     - Cons: sessions are "ended" only by a filter every present and future reader must apply; rows with addresses and places stay for an inactive account; in-flight checks and set-ups survive.
   - (c) Delete and keep nothing: the gate answers `not_signed_in`.
     - Cons: fails criterion 10.

2. **D-2 What the gate answers a deactivated account's session** — **Flag** (Claude, accepted on Kevin's instruction, 2026-12-02; option (a)).
   - (a) **Ruled.** In `Gate.decide` step 2 (`server/installation/gate.ts`): when the presented hash names no live session, read `sessions_deactivated` for that hash with `until` after the deciding time, joined to `users`; if found and the account is inactive, refuse `access_changed`; otherwise `not_signed_in`, as today. A live session whose account is inactive (unreachable under D-1, kept as a guard) is also `access_changed`. Before the page binding, role and project; every gated class, reads included. After reactivation the kept rows are gone, so an old cookie is `not_signed_in` (criterion 4). `twoStepStore.ts` `earlyAdmitted` returns null for `access_changed` as for `not_signed_in`, so a completion skips its cryptography and still consumes its ticket; the binding decision in its step then refuses `access_changed` (review finding A3).
     Not gated, and unchanged: the public session read answers signed out and clears the cookie, as for any dead cookie (intended: the cookie can never work again, and the page treats either refusal code alike under D-10; review finding E5); sign-out succeeds, ending nothing.
     Named exceptions, which answer `not_signed_in`: a kept hash past its `until`; a cookie that was already dead or tombstoned past its `until` at deactivation; and a deactivation landing across an await inside one request, where an integrity check after the gate's decision answers `not_signed_in` (`sessionUse`'s admit-then-record, `accountStore.changePassword`, the two-step account checks; review finding A2). The change is refused either way.
     - Pros: one place decides; the page gets a code it treats as a lost session; after reactivation the ordinary sign-in path applies.
     - Cons: a read refused for deactivation answers 403 rather than 401.
   - (b) `access_changed` only on a change, `not_signed_in` on a read.
     - Cons: two answers for one state.

3. **D-3 Base version for account changes, and the rename reading** — **Kevin's** (standing rule 1; story 1.6's reading) (Kevin, 2026-12-02, "(a) for both"; option (a)).
   - (a) **Ruled.** `version INTEGER NOT NULL DEFAULT 1` on `users` (`setupStore.ts`'s schema). Every change of the account's name, installation role or active state adds 1 in the same step: the three changes of D-4, and story 1.6's own rename (`accountStore.ts` `changeName`), which keeps taking no version (story 1.6's reading of standing rule 1 for a person's own rename, confirmed by Kevin with this ruling). Role change, deactivate and reactivate carry the version the page read; another version is `user_changed`, nothing written. Story 1.10's administrator rename carries it too (recorded here for story 1.10; no rename is built here). Password, two-step and session changes do not raise it. Before the first release the changed shape re-creates development and test installations (standing rule 8); no conversion is written.
     - Pros: standing rule 1 met for every administrator change; an administrator's page never writes over a name it did not see.
     - Cons: an administrator's role change is refused (to read again) after a concurrent self-rename, though the fields differ.
   - (b) A version per field. Cons: three columns for one record.
   - (c) No version, last write wins. Cons: breaks standing rule 1 as written.
   - (d) Also require a version on the person's own rename. Cons: changes story 1.6's route, page and tests for a race (a) already refuses on the administrator's side.

4. **D-4 The routes** (Claude, accepted on Kevin's instruction, 2026-12-02; option (a)).
   - (a) **Ruled.** Four routes in `shared/routes.ts`, inputs and replies in a new `shared/accounts.ts`:

     | Route id | Method, path | Input | Reply | Class, flags |
     |---|---|---|---|---|
     | `accounts` | GET `/api/v1/accounts` | none | `{ accounts: [{ id, name, email, role, active, version }] }`, every account, deactivated included, sorted by name with story 1.7's collator, then email | administratorOnly; no page binding |
     | `accountRole` | POST `/api/v1/accounts/role` | `{ accountId, userId, role: "administrator" \| "standard", version }` | the account entry | administratorOnly, `bindsAccount`, `countsAsUse` |
     | `accountDeactivate` | POST `/api/v1/accounts/deactivate` | `{ accountId, userId, version }` | the account entry | administratorOnly, `bindsAccount`, `countsAsUse` |
     | `accountReactivate` | POST `/api/v1/accounts/reactivate` | `{ accountId, userId, version }` | the account entry | administratorOnly, `bindsAccount`, `countsAsUse` |

     `accountId` is the page binding (story 1.8's D-9); the person acted on is `userId`, with the account-id field schema (`accountIdField`), and `version` an integer from 1 to `Number.MAX_SAFE_INTEGER`; a malformed field is `invalid_input` naming it (review finding E8). As POSTs on a gated class they are origin-checked by the router (story 1.8's D-4); each is tested refused without the app's header and from another origin, nothing written (standing rule 13; review finding A8). Refusals, in order after the gate: `account_not_found` (404, reused) for an unknown `userId`; `user_changed` for another version, a request to the state the account already has included; `last_administrator` (D-5). A change to the state the account already has, with the current version, succeeds and changes nothing, version included. A role change of an inactive account is allowed and raises the version; it does not count for D-5 while inactive. Reactivating a deactivated administrator succeeds and counts again (review findings A14, E7). Each runs in a new `AccountAdminStore` (`server/installation/accountAdminStore.ts`) inside one `transactionSync` right after `gate.decide`, through a gated helper for routes that name no project (`Installation.ts` `gated` requires one today). `callObject`: the read idempotent (retried once); the three changes never retried after a bare reset.
     - Pros: matches story 1.8's membership routes; story 1.10's Users screen calls these.
     - Cons: four routes and a store for a story without a screen.
   - (b) One route `accountUpdate` with optional `role` and `active`. Cons: two rules and refusal paths in one request.

5. **D-5 The last-administrator rule and concurrency** — **Flag** (reads CA-23) (Claude, accepted on Kevin's instruction, 2026-12-02; option (a)).
   - (a) **Ruled.** In the same synchronous step as the change, after `gate.decide` admits the caller and the version matches. Written in SQL, so no role literal is compared in TypeScript (D-12; review finding A7): whether the target is an active administrator (`SELECT role = 'administrator' AND active = 1 FROM users WHERE id = ?`) and how many others are (`SELECT COUNT(*) FROM users WHERE role = 'administrator' AND active = 1 AND id != ?`). When the change would demote or deactivate an active administrator and no other exists, refuse `last_administrator` and write nothing. Concurrency: the installation object's only await in a gated operation is the gate's `identify`; the decision, the rule and the write follow in one `transactionSync`, so the second request reads the first one's result.
     Expected outcomes, pinned for each order (review findings E1, E3):

     | Pair (administrators A and B, B active) | A's request first | The other first |
     |---|---|---|
     | A demotes A; A demotes B | first succeeds; second `administrator_only` (A is no longer an administrator) | first succeeds; second `last_administrator` |
     | A deactivates A; A deactivates B | first succeeds; second `access_changed` (A's session was ended) | first succeeds; second `last_administrator` |
     | A demotes B; B demotes A | first succeeds; second `administrator_only` | same, by symmetry |
     | A deactivates B; B deactivates A | first succeeds; second `access_changed` | same, by symmetry |

     In every case exactly one active administrator remains and exactly one request is refused. Tests run each pair sequenced in both orders (await the first, then send the second), which proves each outcome; and once with `Promise.all`, accepting either order's outcome, as a smoke test of the real interleaving (review findings E2, A6). A deliberate breakage moves the count outside the deciding step (before `identify`'s await) and shows the sequenced test still passes but a store test holding the operation at the await fails, if the build can hold it; otherwise the build record says the interleaving is shown by construction only.
     - Pros: no lock, queue or retry; each order's answer is pinned.
     - Cons: the race itself is shown deterministically only if a hold point can be built (a limit if not).
   - (b) A count kept in a row and compared-and-set. Cons: a second source of truth.

6. **D-6 Changing one's own role or deactivating oneself** (Claude, accepted on Kevin's instruction, 2026-12-02; option (a)).
   - (a) **Ruled.** Allowed, limited only by D-5. A self-demoted administrator is standard from their next request; a self-deactivated one gets the success reply, and their next request is `access_changed`; their page shows the session-ended dialog and a sign-in then answers D-9's message (spec 4 tests it; review finding A16). Story 1.10's confirmation step is where to warn them.
     - Cons: an administrator can end their own access by mistake while another administrator exists, and is then told only that the email and password do not match.
   - (b) Refuse acting on oneself. Cons: a rule nobody asked for.

7. **D-7 Memberships of a deactivated account** — **Flag** (Claude, accepted on Kevin's instruction, 2026-12-02; option (a)).
   - (a) **Ruled.** Deactivation leaves the account's membership rows as they are, so reactivation restores the same projects and roles. `MembershipStore.addMember` refuses an inactive account `account_deactivated` (409), after `account_not_found` and before `member_exists`, and writes nothing, as CA-10 refuses inviting a deactivated email; role change and removal of an existing member work whatever the account's state. The members read gains `active` (boolean) on each member.
   - (b) Remove the memberships at deactivation. Cons: reactivation then needs every membership set again.
   - (c) Allow adding a deactivated account. Cons: inconsistent with CA-10.

8. **D-8 What else deactivation and reactivation touch** — **Kevin's** (CA-28, story 1.19, security) (Kevin, 2026-12-02, "(a) for both"; option (a)).
   - (a) **Ruled.** In the deactivating step, besides `active`, `version` and D-1: mark every unused invitation whose `inviter_id` is the account cancelled (a new nullable `cancelled_at` INTEGER on `invitations`, created with the table under data format 1), keeping the row, its `inviter_name` and its role (review finding A5). A cancelled invitation's read and accept answer `invitation_unusable`, story 1.4's message for a link that no longer works, until story 1.11 gives cancelled links their own wording ("A cancelled link says it is no longer valid"); a new invitation for the same email replaces it as today (CA-10). Nothing else changes: password hash, two-step secret, recovery codes, memberships (D-7), names in records (criterion 7), sign-in counts and markers. Reactivation sets `active` to 1, raises the version and calls `clearDeactivated`; it creates no session and resets nothing, so the same password works (criterion 5) and the cancelled invitations stay cancelled. Cancelling the account's own unused invitation and reset links (CA-28) is story 1.11's; revoking its tokens is story 1.19's.
     - **Extended (Kevin, 2026-12-03).** A demotion (an administrator given the standard role, active or not) cancels the account's unused sent invitations the same way, in the demoting step; a later promotion revives none; a promotion, the role already held and a refused change cancel none (whole-story review finding 1; `account-demotion-invitations.test.ts`). The cost first recorded here (D-10's invite panel staying open after a demotion and showing a cancelled link) was removed in pull request 20's review round 1: the panel now closes on a role drop, and `wording.md` names demotion in dated amendments (see that round's section below).
     - Pros: deactivation removes a compromised or departing administrator's way to mint accounts, before story 1.11 adds a way to cancel invitations.
     - Cons: invitees of a legitimately departing administrator must be invited again by another; their links stop working with the general "no longer works" message; one column added to `invitations`.
   - (b) Invitations the person sent stay valid until they expire or story 1.11 cancels them (the draft's first recommendation).
     - Cons: a deactivated administrator keeps a way back in until then.
   - (c) Delete the unused invitations. Cons: criterion 7 lists invitations sent among the records that keep the person's name.
   - (d) Cancel only invitations with the administrator role. Cons: a standard account minted this way still reaches every project it is later added to; two rules where one does.

9. **D-9 What a deactivated account's sign-in answers** — **Flag** (story 1.3's D-5 kept) (Claude, accepted on Kevin's instruction, 2026-12-02; option (a)).
   - (a) **Ruled.** Unchanged: `attempt` treats an inactive account as a stand-in (`signInStore.ts` 870) and answers `signin_failed`; `complete` re-checks `active` (961), so a deactivation between the password step and completion fails; a deactivation after the password step of a two-step sign-in deletes its pending row (D-1), so the second step answers `second_step_expired` (`signInStore.ts` 1084–1090; review finding A11). Tests only.
   - (b) A real hash check and a "deactivated" message. Cons: overturns story 1.3's D-5; tells anyone holding a leaked password that the account exists.

10. **D-10 What the open page does** — **Flag** (Claude, accepted on Kevin's instruction, 2026-12-02; option (a)).
    - (a) **Ruled.**
      - The outcome functions that map `not_signed_in` to the signed-out kind map `access_changed` the same way: `src/sessionUse.js` (the use ping, decided by the gate as person only), `src/account/accountClient.js`, `src/account/twoStepClient.js`, `src/admin/invitationClient.js`, and `src/projects/projectsClient.js`'s list read, create and `recordOutcome` (the project read). The project read names a project, but a read answers a live account `project_not_found`, never `access_changed`, so there `access_changed` can only mean deactivation; a comment there says a project-*change* client must not copy the mapping, since there `access_changed` means a Viewer refused (standing rule 11; review findings A9, E10). The session read after the refusal (`src/main.jsx` `readAfterRefusal`) decides: for a deactivated account it answers signed out and the session-ended dialog shows. When that read cannot be checked, the form shows the original refusal's own message, not `not_signed_in`'s (review finding E14).
      - `administrator_only` from the invite or the project create brings the same session read, so a demoted administrator's page learns the new role at once (review finding E11).
      - A role change applied by a session read: the account menu drops or gains "Invite a person" without a reload, and the projects list's "Create project" control follows (story 1.7's addition to the deferred entry). When the role drops with the invite panel open, the panel closes, focus returns to the account menu button and its state is dropped, except that a panel showing a just-made link stays until the person closes it (the link is shown once and the invitation is live; review finding E12) (withdrawn 2026-12-03: see "Pull request 20 review round 1" below). A reply arriving after the panel closed is ignored (review finding E13).
      - Browser tests in Chromium and WebKit iPhone. No new text.
    - (b) No page change. Cons: leaves story 1.4's entry open again.

11. **D-11 Restore statement** (standing rule 9) (Claude, accepted on Kevin's instruction, 2026-12-02; option (a)).
    - (a) **Ruled.** Story 1.9 adds no kind of project record: account role, state, version and kept hashes live in the installation object, which no revision restore touches (story 1.8's D-12). Installation recovery (FR-34) is Epic 8's.

12. **D-12 The source sweep** (Claude, accepted on Kevin's instruction, 2026-12-02; option (a)).
    - (a) **Ruled.** The deactivation answer is in `gate.ts`. The last-administrator rule is SQL (D-5), which the role-test pattern does not match. `earlyAdmitted`'s `ALLOWED` entry in `tests/access-checks.test.mjs` goes from count 1 to 2 with its reason extended to `access_changed` (D-2). Any other entry a build needs is added with its reason and count and named in the build record.
    - (b) Pre-emptive entries. Cons: an unused entry fails the sweep.

13. **D-13 Story 1.10's "not saved: access changed" for a demoted administrator** — **Flag** (Claude, accepted on Kevin's instruction, 2026-12-02; option (a)).
    - (a) **Ruled.** The gate keeps answering a standard account's administrator-only request `administrator_only` (it cannot tell "was demoted" from "never was" without holding state, story 1.8's D-1). Story 1.10's page shows an Administration save refused `administrator_only` as "not saved: access changed", as its criterion says. Recorded as a deferred line for story 1.10 after the rulings.
    - (b) Answer `access_changed` for every administrator-only request by a standard account. Cons: changes story 1.8's ruled table and every administrator-only route's refusal.

## Limits recorded (accepted with the rulings)

- A session hash is kept at most 24 hours after the session's last use, never the token (D-1); after that a deactivated person gets `not_signed_in`.
- A deactivation across an await inside one request is refused `not_signed_in`, not `access_changed` (D-2).
- An administrator's role change is refused after a concurrent self-rename (D-3).
- The race of D-5 is shown deterministically only if the build can hold an operation at its await; otherwise by sequenced runs and construction.
- A self-deactivated administrator is told at sign-in that the email and password do not match (D-6, D-9).
- Invitees of a deactivated or (Kevin, 2026-12-03) demoted administrator must be invited again; their cancelled links show story 1.4's general message until story 1.11 (D-8).

## Notes added while building (2026-12-02)

- **D-1, set-ups (spec 2).** D-1 and spec 2's Always list name `twoStep.deleteAccountChecks(accountId)` for deleting the account's unconfirmed two-step set-ups. That function deletes only the account-check and password-change tickets. Ruled option (a) by Kevin, 2026-12-02 ("a"), on the orchestrator's recommendation: a new `TwoStepAccess.deleteSetups(accountId)`, called only by `endSessionsForDeactivation`, deletes the unconfirmed set-up; `deleteAccountChecks`, story 1.6's sign-out-everywhere and its password change are unchanged; a confirmed secret and its recovery codes are kept (D-8). D-1's intent is unchanged; only the function it names was wrong.
- **D-4, the reply shape (spec 1).** "The account entry" is the bare entry (`{ id, name, email, role, active, version }`), not a wrapped one, for `accountRole`, `accountDeactivate` and `accountReactivate` (Claude, accepted on Kevin's instruction, 2026-12-02).
- **Limits added (spec 2; Claude, accepted on Kevin's instruction, 2026-12-02).**
  - A tombstone is kept only when its successor is a live session, as D-1 words it. A cookie rotated away twice within 60 seconds (its successor itself a tombstone) is not kept, so it answers `not_signed_in`, not `access_changed`, while the account is inactive. The request is refused either way.
  - A tombstone left when the deactivated account's sign-in or invitation accept replaced another account's presented session is kept under the deactivated account, for at most 60 seconds, and answers `access_changed`. That cookie was already dead and nothing is granted.
- **Spec 2's "tests first".** The tests and the code were written in the same pass, so no failing-first run was made; the thirteen deliberate breakages in its Build Record stand in for it (accepted by the orchestrator, 2026-12-02).
- **Spec 3's leftover notes (Claude, accepted on Kevin's instruction, 2026-12-02).**
  - The `projectMembers` and `projectMemberAdd` route summaries were extended to name `active` and the new refusal. They are not in `wording.md`; accepted as a direct correction.
  - The add and role-change replies carry no `active` (D-7 adds it to the members read only). Left for story 1.12, which builds the members page.
  - `server/api/handlers.ts` was changed beyond spec 3's file list: one mapping line that copies `active` into the members read's reply. Accepted.
  - The deactivate and reactivate request helpers are repeated in the test files that use them. Accepted; not moved to a shared helper.
- **Spec 4's leftover notes (Claude, accepted on Kevin's instruction, 2026-12-02).**
  - Builder's choices, no wording changed: with the Create project form open when the role drops, the form closes and focus goes to the page heading; "Invite another person" in a panel kept for its link closes the panel. Accepted. (No panel is kept since 2026-12-03: see "Pull request 20 review round 1" below.)
  - The `administrator_only` message is set and then goes with the panel or form when the session read closes it, as the frozen matrix rules ("refused; session read; panel closes"). Accepted as ruled; whether the person should be told why is a product question left for Kevin.
  - An invite or create the server accepted whose reply arrives after a re-read closed the panel or form is ignored (D-10, review finding E13, as ruled). The list re-read shows a created project; an invitation is live without its link shown (since 2026-12-03, when that re-read applied a demotion, the demotion has cancelled it, D-8).
  - `browser-tests/projects.spec.mjs` "Create, refused" changed beyond spec 4's file list: it pinned story 1.7's "no session read after `administrator_only`", which D-10 overturns. Accepted.
  - Tests that sign the second server's administrator in at `/` depend on that server not having exactly one project (story 1.7's D-5 opens a single project on landing). Recorded as a constraint on browser tests.

## Whole-story review (2026-12-03)

An independent `bmad-review` of the whole story's diff (`3e7614b..d3fa99c`, `site-studio/`), three code lenses each on `opus` at medium effort, run by the orchestrator before the pull request. Nine findings; the fixes are commits `1a30053` and `51e71cd` (a test made to mean the same in WebKit) (record: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/tickets/story-whole-story-review-1-plan.md`). Verdicts are "Claude, accepted on Kevin's instruction, 2026-12-03" unless marked.

| # | Finding | Verdict |
|---|---|---|
| 1 | Demoting an administrator leaves the invitations they sent live, administrator ones included; accept never checks the sender's role. D-8 cancels them only on deactivation | **Fixed, Kevin's ruling** (Kevin, 2026-12-03, "Merge the demotion fix"; extends D-8): a demotion cancels the account's unused sent invitations in the demoting step, as deactivation does. Commit `5bbe19f`, record `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/tickets/story-demotion-cancels-invitations-plan.md` |
| 2 | A save of the name the account already has raised `users.version`, so an administrator's page that was not stale was refused `user_changed` | Fixed: an unchanged name writes nothing and keeps the version. This reads D-3's "every change of name" as a change of text, and reverses spec 1's build note 2 (which built "adds 1 in its write" literally). Kevin may overrule |
| 3 | No test pinned that deactivation and reactivation leave marker floors and sign-in failure counts alone (D-8) | Fixed: test added; the store needed no change |
| 4 | Deactivating an already inactive account does not sweep leftovers | Rejected: no route can leave an inactive account with live tickets or invitations today. Deferred as hardening (`deferred-work.md`) |
| 5 | The account menu lost focus when the role dropped with focus on "Invite a person"; a panel still loading when the role dropped was opened and closed | Fixed, each with a browser test |
| 6 | Comments still said the gate answers `not_signed_in` to every ended session; `user_changed` described as role-change only | Fixed (comments only) |
| 7 | The projects client shows the reply's own message before the fixed text for `access_changed` and `not_signed_in` | Rejected: that client's convention for every refusal; the server sends the same text |
| 8 | No index on `invitations.inviter_id`; the accounts read is uncapped; expired `sessions_deactivated` rows are pruned only on sign-in and accept | Deferred to story 1.10 (`deferred-work.md`); no wrong result |
| 9 | On promotion "Create project" shows before the list read answers | Rejected: D-10 has the control follow the role at once; a wrong create is refused `administrator_only` and recovers |

The review found the last-administrator rule, "a deactivated account can do nothing", reactivation, the server-to-page seams and the absence of leaks clean, and every acceptance criterion with a proving test.

## Pull request 20 review round 1 (2026-12-03)

Four findings from Codacy and CodeRabbit on pull request 20, each checked against the code; fixed together in one commit (record: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/tickets/story-pr-20-review-round-1-plan.md`). Verdicts are "Claude, accepted on Kevin's instruction, 2026-12-03" unless marked.

| # | Finding | Verdict |
|---|---|---|
| 1 | An `administrator_only` reply arriving after the invite panel closed brought no session read, so the menu kept "Invite a person" until a later read; the projects create form had the same ordering (Codacy) | Fixed: the session read runs for that reply whether or not the panel or form is still open, as `signedOut`'s does; nothing is shown in a closed one. The create form's `account_changed` read, ordered the same way, moved with it. Browser test added for the invite panel; the create form cannot be closed by the person while a create is sending (Cancel is disabled, a project link loads a new page), so it has no browser test of its own; a role drop applied by a session re-read does close it, but that read has already told the page the new role. An `adminOnly` reply after such a re-read brings a second, harmless session read |
| 2 | After a demotion the invite panel stayed open to show a just-made link that the demotion had cancelled (Codacy) | Fixed: D-10's exception for a shown link (review finding E12) is withdrawn (Claude, accepted on Kevin's instruction, 2026-12-03), because Kevin's demotion ruling (D-8, extended 2026-12-03) means the link is cancelled. A role drop closes the panel even when it shows a link, focus to the account menu button; no new wording. The test of "Invite another person" in a panel kept for its link (spec 4's builder's choice) is removed, as no panel is kept |
| 3 | `wording.md`'s `access_changed` row did not say that past the session's kept time the answer is `not_signed_in` (CodeRabbit) | Fixed: a dated clarification in that row; the `not_signed_in` row unchanged |
| 4 | That a demotion cancels the account's unused sent invitations was not in `wording.md` or the `accountRole` route summary (CodeRabbit) | Fixed: dated amendments to `wording.md`'s `invitation_unusable` row and `accountRole` summary, and the summary in `shared/routes.ts`, worded as `accountDeactivate`'s |
