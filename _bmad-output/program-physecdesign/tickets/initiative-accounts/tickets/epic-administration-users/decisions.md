# Story 1.10: decisions (ruled 2026-12-03)

**Decided.** Every item was ruled on 2026-12-03 as its option (a), as recommended, with the spec review's accepted findings applied (`review-spec.md`). D-7, D-12, D-13, D-14, D-16 and D-17 are Kevin's own rulings ("(a) for all six", 2026-12-03). The other sixteen are "Claude, accepted on Kevin's instruction, 2026-12-03": the orchestrator session's rulings, not Kevin's item-by-item decisions, and Kevin may overrule any; the orchestrator read the four Flags (D-2, D-6, D-8, D-10) before ruling. Rejected options are kept for the record. Each item says whose ruling it is: **Kevin's** (it touches one of Kevin's own rulings, a standing rule, a ruled choice or value, or a product question earlier stories left for him) or **Claude** (the orchestrator rules it as "Claude, accepted on Kevin's instruction"). **Flag** marks a Claude item that changes another story's ruling, reply shape or scope, so the orchestrator reads it before ruling. Earlier stories' decisions are named "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `ad15532` (`develop`), as read on 2026-12-03.

## All decisions at a glance

| D | Question | Ruled (option (a)) | Whose | Touches |
|---|---|---|---|---|
| D-1 | Where Administration lives; what others see at its addresses | "Administration" in an administrator's account menu; `/administration/users` and `/administration/users/‹id›`; every other `/administration…` address replaced by `/administration/users`; a standard user sees "Only an administrator can open Administration." | Claude | story 1.7's D-5, D-6 |
| D-2 | What the Users table and a detail read | The `accounts` read gains `twoStep`, `lastSignedInAt`, `projectCount`, `activeAdministrators`, live `invitations` and two truncation flags; a new `accountDetail` read gives one account with its memberships | Claude, **Flag** | story 1.9's D-4 reply |
| D-3 | Where "last sign-in" comes from | `users.last_signed_in_at`, written by `writeSession` (sign-in completion, invitation accept); "Never" when null, set-up included | Claude | standing rule 8 |
| D-4 | How large the read may grow (deferred row A3); a new value | Each list capped at 2,000 in SQL order; the page says which list was cut | Claude (new value) | deferred entry 857(b) |
| D-5 | What the Projects column shows | "All projects" for an administrator (an Invited administrator too); otherwise a count | Claude | |
| D-6 | Inviting with projects; the invite's page binding | `invite` gains `accountId` (`bindsAccount`) and optional `projects` (at most 200); stored in `invitation_projects`; memberships added in the accepting step | Claude, **Flag** | story 1.8's D-9, D-10; story 1.4's route |
| D-7 | Who is recorded as adding an invitee's memberships | The inviter, by the name stored when the invitation was sent | **Kevin's** | standing rule 2; FR-69; story 1.8's D-8 |
| D-8 | Where the invite panel goes | The same dialog, opened by "Invite a person" in Users; removed from the account menu | Claude, **Flag** | story 1.4's CAP-1; story 1.9's D-10 |
| D-9 | Inviting a deactivated account's email (CA-10) | A new refusal `invitation_account_deactivated` | Claude | story 1.4's CAP-3 |
| D-10 | The administrator's rename | `accountRename`, carrying `users.version` | Claude, **Flag** | story 1.9's D-3 (Kevin's), applied |
| D-11 | The email change (CA-50) | `accountEmail` with the version; refused for another account's or a waiting invitation's email; ends every session; clears the new address's failure counts | Claude | CA-50; story 1.3's D-15 |
| D-12 | Does an email change raise `users.version`? | Yes: email joins name, role and state | **Kevin's** | story 1.9's D-3 |
| D-13 | The email change's activity-log entry | Left to story 1.14 | **Kevin's** | criterion 6; CA-50 |
| D-14 | "Cancels the user's unused links" | Read as the account's own links; none exist yet; story 1.11 cancels reset links on an email change | **Kevin's** | CA-50 reading; story 1.11 |
| D-15 | Which actions confirm; the self-warnings | Role, Deactivate, email change and Sign out everywhere confirm; acting on oneself adds a sentence | Claude | story 1.9's D-6 |
| D-16 | The administrator's "sign out everywhere" | `accountSignOut`, no base version | **Kevin's** | standing rule 1 |
| D-17 | A role removed while Administration is open (criteria 12, 13), and the invite panel then | The page stays open with what was entered; a refused save says "Not saved: access changed."; a panel showing a just-made link closes; a new Administration address shows the standard-user page | **Kevin's** | standing rule 11; story 1.9's D-10 and leftover question; entry 862 |
| D-18 | How the page handles every other outcome of an Administration request | "Not saved:" with the refusal's reason, entry kept; `account_changed` brings the session read; no answer re-reads before another send; unchanged email sends nothing | Claude | standing rule 11 |
| D-19 | The last administrator's disabled controls | From the read's `activeAdministrators`; the reason shown | Claude | story 1.9's D-5 |
| D-20 | The detail's controls by state; Invited rows | Deactivated: rename, role, email, Reactivate; Invited rows open nothing | Claude | |
| D-21 | Restore statement (standing rule 9) | Both new records are installation records, unchanged by a revision restore | Claude | standing rule 9 |
| D-22 | The source sweep | No new `ALLOWED` entry | Claude | story 1.8's D-13 |

## Kevin's rulings (Kevin, 2026-12-03, "(a) for all six")

- **D-17 (Kevin's; ruled (a))** Criterion 12 has a demoted administrator's save "refused and shown as 'not saved: access changed'" with the entry kept (criterion 13); story 1.9's D-10 closes the invite panel and the Create project form on a role drop, its builder left "whether the person should be told why" for Kevin, and entry 862 left "what the panel should do" to him. Options: (a) the page stays with the entry, a refused save says "Not saved: access changed.", a panel showing a just-made link (already cancelled by the demotion) closes as pull request 20 made it; (b) replace the page at once (entry lost); (c) as (a), and also tell the person on the projects page's Create project form.
- **D-16 (Kevin's; ruled (a))** Standing rule 1 and the administrator's "sign out everywhere": no base version, as story 1.6's own sign-out routes take none.
- **D-12 (Kevin's; ruled (a))** Story 1.9's D-3, Kevin's, lists name, role and active state as what raises `users.version`. The email change adds email.
- **D-13 (Kevin's; ruled (a))** Criterion 6's activity-log clause waits for story 1.14, which builds the log.
- **D-14 (Kevin's; ruled (a))** CA-50's "cancels the user's unused links" read as the account's own links, none of which exist yet.
- **D-7 (Kevin's; ruled (a))** Standing rule 2 says the actor recorded is the signed-in account; memberships made at acceptance are recorded as the inviter's.

## Flags (read by the orchestrator before ruling; Claude, accepted on Kevin's instruction, 2026-12-03)

- **D-2** (ruled (a)) extends story 1.9's `accounts` reply, which its tests pin, and adds a read.
- **D-6** (ruled (a)) changes story 1.8's `invite` route (page binding, projects); about 30 test files and one deployed acceptance script post it (`brownfield.md`).
- **D-8** (ruled (a)) moves story 1.4's panel out of the account menu; six browser files open it from there.
- **D-10** (ruled (a)) applies story 1.9's D-3 to the new rename.

## Decisions

1. **D-1 Where Administration lives; what others see at its addresses** (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
   - (a) **Ruled.** The account menu gains "Administration" for an administrator, above "My account", an ordinary link like "Projects" (story 1.7's criterion 8), current inside Administration; it follows the role on a session read, and its focus return when it disappears is the one "Invite a person" has today (`AccountMenu.jsx` 117–132). Administration is its own page at `/administration/users`, with the app header and account menu, the heading "Administration" and a left-hand list holding "Users". A user's detail is at `/administration/users/‹id›` (the id decoded once; an empty or multi-segment id is an unknown id). `/administration` and every other address under it are replaced by `/administration/users`. Every other address keeps story 1.7's rules. A page mounted for a standard user shows only "Only an administrator can open Administration." with "Go to Projects", and sends no Administration request. Signed out, the sign-in page shows at the address and then this page. Where there is no server (`none`), the address shows the prototype as before.
     - Pros: addressable, survives reload; ready for stories 1.11 to 1.15; a standard user is told plainly.
     - Cons: one more page module and address family in `main.jsx`'s `Signed`.
   - (b) A dialog over the projects list. Cons: UX 17.4 makes it its own area; no address for a detail.
   - (c) A standard user silently sent to `/projects`. Cons: looks like a fault.

2. **D-2 What the Users table and a detail read** — **Flag** (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
   - (a) **Ruled.** The `accounts` read becomes the Users read. Each entry keeps `{ id, name, email, role, active, version }` and gains `twoStep` (a `two_step` row exists), `lastSignedInAt` (UTC ISO 8601 or null, D-3) and `projectCount` (memberships with a role). The reply gains `activeAdministrators` (a SQL count over all accounts, for D-19), `invitations` (live ones: not expired, not cancelled; `{ email, name, role, expiresAt, invitedBy, projectCount }`, `invitedBy` the name stored when it was sent, as the invitation page shows it, story 1.8's D-8; never the secret or its hash), `accountsTruncated` and `invitationsTruncated` (D-4). A new read `accountDetail` (GET `/api/v1/accounts/detail`, administratorOnly, input `{ userId }`, retried once) answers one entry as above plus `projects: [{ id, name, role }]` sorted by name with story 1.7's collator; an unknown id is `account_not_found`. The change replies keep the bare entry.
     - Pros: the table's reply is bounded by D-4 (no per-account lists); a detail opens for any account, also beyond the cap; the last-administrator count is exact.
     - Cons: one more route; story 1.9's tests pinning the reply change.
   - (b) Every membership inside the Users read. Cons: rows × projects with no bound; beyond the cap a detail cannot open.
   - (c) Invitations in their own read. Cons: two requests and two failure states for one table.

3. **D-3 Where "last sign-in" comes from** (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
   - (a) **Ruled.** A nullable `users.last_signed_in_at` (INTEGER, UTC ms), created with the table under data format 1. `SignInStore.writeSession` (`signInStore.ts` 1209), the one writer of a new session, sets it in the same step; its callers are sign-in completion with or without the second step (1006, 1156) and invitation accept (`invitationStore.ts` 287). Set-up starts no session (`setupStore.ts` 373–396), so the first administrator shows "Never" until they sign in. Rotations do not write it; it never raises `users.version`. Shown as a date and time in the viewer's locale; "Never" when null.
     - Pros: survives the session's end; one writer.
     - Cons: `CREATE TABLE IF NOT EXISTS` adds no column to an existing table, so an installation not re-created stops signing people in. Every installation is re-created after this build: the local ones, the CI servers (fresh each run) and any deployed test installation (none is kept; story 1.9 spec 1's record lists the same set).
   - (b) The latest `signed_in_at` among live sessions. Cons: lost on sign-out or expiry.

4. **D-4 How large the read may grow** (deferred row A3) (Claude; a new value, 2,000, not a ruled one). (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
   - (a) **Ruled.** One read, no paging. Accounts are selected in a subquery `ORDER BY name COLLATE NOCASE, email LIMIT 2001` and invitations `ORDER BY email LIMIT 2001`; a 2,001st row only sets that list's flag. The kept page is then sorted with the collator as today. Counts (`projectCount`, `activeAdministrators`) are computed outside the limit. Beyond the cap the page says "Only the first 2,000 people, by name, are shown." or "Only the first 2,000 invitations, by email, are shown." The constant `USERS_READ_LIMIT` is in `shared/accounts.ts`; server tests seed 2,001 of each, members of several projects near the cap included.
     - Pros: closes the hardening entry with a stated, tested, stable bound.
     - Cons: past it, people beyond the cap are reached only by their detail address.
   - (b) Uncapped, limit recorded. Cons: leaves the entry open.
   - (c) Paging now. Cons: a cursor and controls for a size no proof-of-concept installation reaches.

5. **D-5 What the Projects column shows** (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
   - (a) **Ruled.** For an administrator, an Invited administrator included, "All projects" (FR-68). Otherwise the count: "None", "1 project", "‹n› projects". The detail lists each membership with its role (read only; changing memberships is story 1.12's).
     - Cons: a count hides which projects until the detail is opened.
   - (b) Names in the cell. Cons: unbounded width and reply.

6. **D-6 Inviting with projects, and the invite's page binding** — **Flag** (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
   - (a) **Ruled.** `inviteInput` gains `accountId` (`invite` gains `bindsAccount: true`, as story 1.8's D-9 foresaw) and optional `projects`: an array of at most 200 `{ projectId, role: "editor" | "viewer" }` (a new value, `INVITE_PROJECTS_LIMIT`), each project at most once; an empty array means none. Over the limit or repeated: `invalid_input` (field `projects`); an unknown project: `project_not_found` (field `projects`); nothing written. Offered for both installation roles. Stored in `invitation_projects` (`invitation_hash`, `project_id`, `role` CHECK editor/viewer; primary key both ids), created beside `invitations` under data format 1 and deleted by every path that deletes an invitation; kept with a cancelled one. In the accepting step, after the account is inserted, one membership per row whose project still exists (`INSERT … SELECT … WHERE EXISTS`), version 1, attributed as D-7 rules; then the rows are deleted. The invitation page is unchanged.
     - Pros: one step, so an accepted account never lacks its projects; the binding closes story 1.8's leftover.
     - Cons: `invite`'s input changes for about 30 test files, the browser helpers and `deploy/acceptance/two-step.mjs` (`brownfield.md`).
   - (b) Memberships through the membership routes after acceptance. Cons: nobody is there to call them.
   - (c) No page binding. Cons: the one administrator change without one.

7. **D-7 Who is recorded as adding an invitee's memberships** — **Kevin's** (standing rule 2: "the actor recorded is always the signed-in account"; FR-69 "name at the time"). (Kevin, 2026-12-03, "(a) for all six"; option (a)).
   - (a) **Ruled.** The inviter: `added_by` the invitation's `inviter_id`, `added_by_name` its `inviter_name` (the name stored when the invitation was sent, story 1.8's D-8), `added_via` its `inviter_via`, `added_at` the accepting time. The inviter made the choice, signed in, at invite time; the accepting step only carries it out.
     - Cons: `added_at` and the name come from different moments.
   - (b) The inviter, by their name at acceptance. Cons: the name of a moment the inviter did nothing.
   - (c) The accepting account. Cons: says the invitee chose their own access.

8. **D-8 Where the invite panel goes** — **Flag** (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
   - (a) **Ruled.** Users holds "Invite a person", which opens the same `InvitePanel` dialog (title, fields, link copy, focus and Escape rules) with a projects section (D-6); the account menu's "Invite a person", its lazy load and its role-drop effect go (its focus-return logic serves "Administration", D-1). A reply after the panel closed changes nothing in it but still brings its session read (story 1.9's D-10). After a successful invite the Users read runs again. Six browser files reach the panel through one helper. A role drop is D-17's.
     - Pros: the panel's tested behaviour carries over.
     - Cons: six browser files change.
   - (b) An inline form. Cons: rewrites a tested dialog.

9. **D-9 Inviting a deactivated account's email** (CA-10) (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
   - (a) **Ruled.** `createInvitation` refuses an email whose account is deactivated `invitation_account_deactivated` (409, field `email`); an active account keeps `invitation_email_taken`; acceptance keeps `invitation_email_taken` for any account.
   - (b) One code naming both cases. Cons: "told the account is deactivated" is then not specific.

10. **D-10 The administrator's rename** — **Flag** (Claude; applies story 1.9's D-3, which Kevin ruled). (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
    - (a) **Ruled.** `accountRename` (POST `/api/v1/accounts/name`, administratorOnly, `bindsAccount`, `countsAsUse`, never retried after a bare reset) with `{ accountId, userId, name, version }`, `personNameField`. After the gate: `account_not_found`, `user_changed`, then the write raising the version; an unchanged name writes nothing and keeps the version. Allowed on oneself and on a deactivated account. Records already made keep the earlier name (FR-69); invitations show the name stored when sent (story 1.8's D-8).
    - (b) Reuse `accountName` with an optional `userId`. Cons: mixes a person-only route with an administrator one.

11. **D-11 The email change** (CA-50) (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
    - (a) **Ruled.** `accountEmail` (POST `/api/v1/accounts/email`, administratorOnly, `bindsAccount`, `countsAsUse`, never retried) with `{ accountId, userId, email, version }`, normalised (story 1.3's D-15). After the gate, in one `transactionSync`: `account_not_found`; `user_changed`; an email equal to the stored one succeeds and changes nothing (the page sends none, D-18); another account with it, active or deactivated: `account_email_taken`; a live invitation for it: `account_email_invited` (field `email`, nothing written). Then the email is written, the version raised (D-12), the per-email failure counts of the new address cleared (they were failures against an address no account held), and for an active account a new public `SignInStore.endAllSessions(accountId)` deletes exactly what `endSessionsForDeactivation` deletes (sessions with details rows, pending sign-ins, tickets, account checks and password tickets, unconfirmed set-ups) and keeps no hash; tombstones are neither kept nor deleted (a tombstone grants nothing once its successor is gone, `signInStore.ts` 1252–1261). `endSessionsForDeactivation` keeps its hashes and then calls it, behaviour unchanged. For a deactivated account nothing is ended and its kept hashes stay, so its old cookies still answer `access_changed`. Otherwise old cookies answer `not_signed_in`. Unchanged: two-step, recovery codes, password, memberships, sent invitations, markers.
      - Pros: CA-50 as written; a check in flight cannot finish on the old address (deferred row B7); nobody can pre-lock the new address.
      - Cons: an invitation to the new address must expire or (story 1.11) be cancelled first. A sign-in mid-way when the change lands answers `signin_failed` with its counts raised (a limit).
    - (b) Cancel a waiting invitation instead of refusing. Cons: a link someone holds stops working unannounced.
    - (c) Keep sessions. Cons: contradicts CA-50.

12. **D-12 Does an email change raise `users.version`?** — **Kevin's** (story 1.9's D-3 lists name, role and active state). (Kevin, 2026-12-03, "(a) for all six"; option (a)).
    - (a) **Ruled.** Yes: email joins the list; `setupStore.ts`'s header comment (21–25) is updated. An administrator's page never overwrites an email it did not see.
      - Cons: a person's own rename refuses an administrator's email change made from an older read (`user_changed`; read again).
    - (b) No: the email change takes no version. Cons: breaks standing rule 1 for a field two administrators can edit.

13. **D-13 The email change's activity-log entry** — **Kevin's** (criterion 6; CA-50). (Kevin, 2026-12-03, "(a) for all six"; option (a)).
    - (a) **Ruled.** Not built here: story 1.14 builds the log and lists "email changes"; a dated line names the entry (time, administrator, account, earlier and new address). Criterion 6 is met in part.
      - Cons: an email change before story 1.14 leaves no record (no installation is in real use before then).
    - (b) A minimal `activity` table now. Cons: fixes part of story 1.14's record shape ahead of it.

14. **D-14 "Cancels the user's unused links"** — **Kevin's** (a reading of CA-50). (Kevin, 2026-12-03, "(a) for all six"; option (a)).
    - (a) **Ruled.** The account's own links: its invitation (always used, since an account exists only after acceptance) and reset links (story 1.11; none exist). Nothing is cancelled here; a dated line gives story 1.11 the rule that an email change cancels the account's unused reset links. Invitations the person sent are untouched.
    - (b) Also cancel invitations the person sent. Cons: punishes invitees for a correction of the sender's address.

15. **D-15 Which actions confirm; the self-warnings** (story 1.9's D-6) (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
    - (a) **Ruled.** An inline confirmation step (Confirm and Cancel; focus to its heading as it appears, a layout effect; Cancel returns focus to its control by script) before a role change (both ways), Deactivate, an email change and Sign out everywhere. Deactivate's step says the person's records keep their name (criterion 7). On oneself each step adds a sentence (`wording.md`). For a deactivated account the email confirmation and status say nothing about sessions. Rename and Reactivate act at once with a status line.
    - (b) Confirm only Deactivate. Cons: an own email change or demotion ends access unwarned.

16. **D-16 The administrator's "sign out everywhere"** — **Kevin's** (standing rule 1). (Kevin, 2026-12-03, "(a) for all six"; option (a)).
    - (a) **Ruled.** `accountSignOut` (POST `/api/v1/accounts/sign-out`, administratorOnly, `bindsAccount`, `countsAsUse`, never retried) with `{ accountId, userId }` and no version: `endAllSessions` (D-11); answers the bare entry, version unchanged; unknown id `account_not_found`; a deactivated account succeeds, ending nothing (its kept hashes stay). On oneself it ends the administrator's session too. A sign-in mid-way answers `signin_failed` (as D-11's limit).
      - Pros: overwrites nothing the page read; matches story 1.6's sign-out routes.
      - Cons: reads standing rule 1 as not covering ending sessions (the reading story 1.9's D-3 made for session changes).
    - (b) Carry the version. Cons: refused because the person renamed themselves a moment before.

17. **D-17 A role removed while Administration is open; the invite panel then** — **Kevin's** (standing rule 11; story 1.9's leftover question; entry 862). (Kevin, 2026-12-03, "(a) for all six"; option (a)).
    - (a) **Ruled.** The Administration page latches "opened as administrator" for as long as it stays mounted. A save refused `administrator_only` says "Not saved: access changed." beside its control, keeps what was entered, sends nothing again, and brings the session read, which removes "Administration" from the menu. The page and its entries stay until the person leaves; a session read that finds the role dropped while nothing is being saved leaves them too. A move to another Administration address (a detail, Back to Users, a reload) then mounts the standard-user page; rows already read are not drawn again. The invite panel: unsaved fields stay and a refused send says the same; a panel showing a just-made link closes when the role drops (that link was cancelled by the demotion, story 1.9's D-8 as Kevin extended it), focus to Users' "Invite a person", as pull request 20 made it; `account-state.spec.mjs` "Demoted with link shown" keeps its assertions with the new entry point.
      - Pros: criteria 12 and 13 literally; the person is told why; no dead link shown.
      - Cons: a demoted person sees refused controls until they leave.
    - (b) Replace the page at once. Cons: entry lost, breaking criterion 13 when the read comes first.
    - (c) As (a), and on the projects page a status line "Not saved: access changed." when Create project closes on a role drop. Cons: changes story 1.9's built form.

18. **D-18 How the page handles every other outcome of an Administration request** (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
    - (a) **Ruled.** Every Administration change keeps what was entered and sends nothing again (standing rule 11). `user_changed`, `last_administrator`, `account_email_taken`, `account_email_invited`, `account_not_found`, `project_not_found`: "Not saved: " and the reason from `wording.md`, on the field where one is named, with "Read again" after `user_changed`. The invite panel's email field errors (`invitation_email_taken`, `invitation_account_deactivated`) keep story 1.4's field-error form without the prefix (clarified by the consistency pass, 2026-12-03, finding C10; no ruling changed). `account_changed`: the session read, as `accountClient.js` 193 does (a different account reloads the page). `not_signed_in`, `access_changed`: story 1.9's D-10. No answer, a failure or `updating`: `wording.md`'s line; after no answer the detail reads the account again before allowing another send (the change may have landed). An email entered equal to the stored one (after normalising) sends nothing and says so. After a success focus moves by script to the status line (a layout effect). A success whose target is the signed-in account brings the session read (the menu's name and role). The Users read or detail read answered `administrator_only` shows the standard-user text in place of the table or detail.
    - (b) Leave these to the builder. Cons: text not in `wording.md` is Ask First, so the builder is blocked.

19. **D-19 The last administrator's disabled controls** (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
    - (a) **Ruled.** When the person is an active administrator and the read's `activeAdministrators` is 1, the role control and Deactivate are `aria-disabled` (focusable) with the reason beside them, linked by `aria-describedby`. The server's `last_administrator` stays the guard (D-18 shows it). The browser test sets the state by intercepting the read (`activeAdministrators: 1`), never by demoting the shared second server's administrators; the server tests already prove the rule (story 1.9).
    - (b) Hide them. Cons: the criterion says disabled.

20. **D-20 The detail's controls by state; Invited rows** (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
    - (a) **Ruled.** Active: rename, role, email, Sign out everywhere, Deactivate. Deactivated: rename, role, email, Reactivate. An Invited row is not a link; its cells: Role its role, State "Invited, expires ‹date›", Two-step "Off", Projects per D-5, Last sign-in "Never". Cancelling is story 1.11's; inviting again replaces it.
    - (b) Rename and email only when active. Cons: a mistyped email of a deactivated account cannot be fixed first.

21. **D-21 Restore statement** (standing rule 9) (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
    - (a) **Ruled.** `invitation_projects` and `users.last_signed_in_at` live in the installation object, which a revision restore does not touch.

22. **D-22 The source sweep** (Claude, accepted on Kevin's instruction, 2026-12-03; option (a)).
    - (a) **Ruled.** No new `ALLOWED` entry: access stays in the gate; "All projects" and the disabled controls are decided on the page from the read; any server role test is SQL.

## Limits recorded (accepted with the rulings)

- The Users read shows at most 2,000 accounts and 2,000 invitations (D-4); others are reached by address.
- "Last sign-in" is "Never" until a person's first sign-in after this build, the first administrator included (D-3).
- An email change before story 1.14 leaves no log entry (D-13).
- A sign-in mid-way when an email change or an administrator's sign-out lands answers `signin_failed`, with its counts raised (D-11, D-16).
- Per-email failure counts of an account's old address lapse on their own (D-11).
- A demoted administrator's open Administration page stays until they leave it (D-17).
- A deactivated administrator's unsaved Administration entry is lost with the page (D-18: the session-ended dialog), except My account's name as story 1.6 keeps it.
- No token exists yet, so the new routes' refusal of tokens (standing rule 2) is story 1.19's (a dated line).

## Notes added while building (2026-12-03)

Verdicts on the leftover notes of each build spec, by the orchestrator ("Claude, accepted on Kevin's instruction, 2026-12-03" unless marked).

- **Spec 1** (commit `3f0e46b`; checked by the orchestrator: typecheck, 495 unit tests, 1,010 server tests in 61 files, build).
  1. The cap chooses its 2,000 accounts in SQLite's `NOCASE` order (ASCII folding only) and then sorts them with the collator, so past 2,000 accounts a name starting with an accented letter can be cut while a later ASCII name is kept. Accepted as part of D-4's limit: the frozen spec asks for the SQL order, the cut is stable, and a cut account still opens by its detail address. Kevin may overrule.
  2. Invitations answer `projectCount: 0` until `invitation_projects` exists. Spec 3's to change; carried in its brief.
  3. The change routes answer the bare entry, without the Users read's added fields. Accepted (D-2); specs 4, 6 and 7 must keep a row's other fields or read again, carried in their briefs.
  4. Every local installation must be re-created (`site-studio/.wrangler/` deleted and set up again), or every sign-in fails for want of `users.last_signed_in_at`. Accepted (D-3's stated cost); told to Kevin, nothing deleted by a session.
  5. Eleven existing test files changed beyond the spec's file list, each for the new route in an operation or route sweep or for the reply's new fields. Accepted.

- **Spec 2** (commit `af0f474`; checked by the orchestrator: typecheck, 495 unit tests, 1,037 server tests in 62 files, build).
  1. Changing one's own email, or signing oneself out everywhere, answers success without clearing the caller's cookie; the next session read clears it. Accepted, as story 1.9's self-deactivation answers the same way; spec 7's page must treat that reply as signed out and show the session-ended dialog (carried in its brief).
  2. The new address's failure count is cleared for a deactivated account's email change too. Accepted: D-11 states the clearing without condition.
  3. `gatedWithoutProject` gained an optional `prepare` that runs beside the gate's `identify`, so the email change's key (an HMAC) is ready before the one synchronous step. It runs for refused callers too. Accepted: it keeps story 1.9's "one await, one step" source test unchanged, and it is one key load and one HMAC that writes nothing; a later `prepare` must stay cheap and write nothing (the comment says so).
  4. The change routes answer the bare entry (as spec 1's note 3).
  5. Ten existing test files changed beyond the spec's file list, each to add the three routes to an operation or route sweep. Accepted.

### Spec 3 (inviting with projects)

  1. The invite panel does not read the session after `account_changed`, and shows `invitation_account_deactivated` as a general line, not on the Email field. Accepted for now: spec 3's frozen text says nothing else on the page changes. Spec 5 must do both.
  2. A refusal naming `projects` (or a nested `projects.N` path) reaches the panel as the generic line. Spec 5 words it.
  3. `checkInviteFields` checks against `inviteInput`, which now requires `accountId`; the extra issue is ignored, so nothing changes. Spec 5 should check the form's fields without `accountId`.
  4. An invitation's project removed before acceptance is left out of its count and adds no membership. Accepted: D-6; tested by direct write, as no route removes a project yet.
  5. Three test files beyond `brownfield.md`'s list changed (`two-step-routes`, `invitation-rules`, `route-classes`), and `src/AccountMenu.jsx` passes `accountId` to the panel. Accepted: the panel has no other way to learn the page's account.
  6. `membershipStore.ts` imports a table name from `invitationStore.ts`, closing an import cycle that is safe only because the name is read when the method runs. Accepted, with its comment; move the constant if a later spec reads it while a module loads.
  7. One query per project checks that each exists (at most 200). Accepted: inside one synchronous step, on an administrator's rare act.
  8. `deploy/acceptance/two-step.mjs` was changed and not run (no Cloudflare call). Its unit test passes against the fake; the deployed run waits for Kevin's go-ahead.
  9. Every local installation must be re-created (new table `invitation_projects`). Told to Kevin; nothing deleted.

### Spec 4 (the Administration area and the Users table)

  1. The page sets no `document.title`, so the tab keeps the earlier title. Accepted for this spec: `wording.md` has no title text and no other page of the app sets one per page. Raised with Kevin as a possible follow-up, not built.
  2. The standard user's page has no heading. Accepted: the frozen text says it shows only its text and link; axe passes.
  3. Nothing is shown while the Users read runs, and after Try again focus sits on the page body until the reply. Accepted: as the projects list; `wording.md` has no loading text.
  4. A `refused` read shows the failure text, not the refusal's message. Accepted: the frozen text.
  5. The page keeps each account's full read entry keyed by `id`, and `activeAdministrators`. Specs 6 and 7 must merge a change route's bare entry into the row or read again.
  6. Name links and the menu item are ordinary links (full page loads). Accepted: that is how a demoted person's next Administration address shows the standard user's page (D-17).
  7. `src/main.jsx` changed outside `Signed` (the lazy import, its one retry and its chunk pattern). Accepted: a lazily loaded page needs them at module level, as the two projects pages have.
  8. `browser-tests/projects.spec.mjs`'s "Menu" test now expects Projects, Administration, My account. Accepted: D-1 adds the item; nothing else in the file changed.
  9. Review fix beyond the matrix: a person promoted again after a read answered `administrator_only` now has the table read again. Accepted: D-17's "a promotion shows the table at once".

### Spec 5 (the invite panel in Users)

  1. Under the latch a demoted person can still open the panel from Users; its project list then shows only their own projects and any send is refused "Not saved: access changed.". Accepted: it follows from D-17 (a) (Kevin's), and the server refuses the send. Named to Kevin.
  2. Two rare double-load cases are not handled: the account menu open while the panel's code loads (the panel opens over it), and My account chosen while the invite's code is loading with the invite's arriving first (both dialogs can open). Accepted for this spec; for the whole-story review to weigh.
  3. A projects read refused as signed out shows only the "could not be loaded" line. Accepted: inviting without projects is still allowed, and the send itself brings the session read.
  4. A failed Users read after an invite replaces the table with the usual failure view. Accepted: Try again reads it.
  5. Files beyond the spec's list: `invitation.css`, `administration.css`, new `browser-tests/invite-helpers.mjs` (a helper cannot live in a spec file), and `administration.spec.mjs`'s "Open" (the menu no longer lists Invite a person). Accepted.
  6. Two unit assertions on `administrator_only`'s message now expect "Not saved: access changed.". Accepted: D-17 and `wording.md`.
  7. Review fix: a failed second read of the projects after a gone project keeps the list instead of dropping it. Accepted.
  8. The build session once started its breakage script during a browser run; it discarded that run, restored the source by hash and re-ran on a clean build. Accepted: the orchestrator's own checks ran on the committed tree.

### Spec 6 (a user's detail)

  1. While the Users read is loading, has failed or gave no answer, the last administrator's controls are enabled. Accepted: the server's `last_administrator` refusal is the guard and its line shows (D-19).
  2. At a detail, "Users" in the left-hand list stays marked as the current page. Accepted for this spec: the detail is inside Users; for the whole-story review to weigh whether `aria-current="true"` fits better there.
  3. Not tested in the browser: the person read again after the session-ended dialog closes over a detail; refusals and no answer on role, Deactivate and Reactivate (the same code path as rename's, which is tested). Accepted for this spec; the first is for the whole-story review to add a test for.
  4. No client check for an empty name; the server's `invalid_input` shows as "Not saved: ...". Accepted: `wording.md` has no client text for it.
  5. The build's one deferred review item (note 3's first part) was not written to `deferred-work.md`. Recorded here instead.
  6. The disabled-controls test presses them from the keyboard, since Playwright will not click an `aria-disabled` control. Accepted: it also shows they stay focusable.
  7. Files beyond the spec's list: `UsersTable.jsx` (chips exported for reuse), `administrationAddress.js` (a comment), `administration.spec.mjs` "Odd address" (a detail address now shows the detail, as spec 4's test said it would). Accepted.
  8. The build session ran the server tests before its review fixes, which touched only `src/admin/` and tests. Accepted: no file under `server/`, `shared/` or `server-tests/` changed since spec 5's run (1,058 passed).

### Spec 7 (email change and sign out everywhere on the page)

  1. On one's own account the status reads "Their sessions have ended." until the session-ended dialog covers it. Accepted: `wording.md` has no self variant; named to Kevin as a possible wording follow-up.
  2. The unchanged-email notice is announced as an alert. Accepted: a second status role would clash with the status line.
  3. Not tested in the browser: a refused or no-answer sign out everywhere, a no-answer email change, Read again after a stale email change (the build's deferred item). Each takes rename's tested code path. For the whole-story review to weigh.
  4. A sign-out step left open could show again if the person is deactivated and then reactivated by later reads. Accepted: rare, and confirming it only signs the person out.
  5. An empty email is sent and the server refuses it on the field; no client check, as spec 6's rename. Accepted.
  6. Reviewers read a scratchpad copy of `UserDetail.jsx` while the breakage script was changing the file. Accepted: the copy was the built source.
  7. Review fixes beyond the matrix: no reads on an ended session after a self change with no answer; only the email codes count as Email-field refusals; the read after a success is held so it cannot overwrite a later change. Accepted.

## Whole-story review, round 1 (2026-12-04)

Findings of the whole-story review (`bmad-review`, 2026-12-04; numbered in its report as in brackets), as ruled by Claude and accepted on Kevin's standing instruction (Kevin may overrule). Record of the fix: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-whole-story-review-1-plan.md`.

| Ruling (review finding) | Finding | Ruling and what was done |
|---|---|---|
| 1 | Must fix: while a read is owed after no answer, a step's Confirm closed the step and sent nothing, silently | `confirmStep` reads the person first with the step kept open on the fresh values; read, the section shows the new line "Not saved: this person was read again first. Check what is shown, then try once more." (added to wording.md as Claude's ruling); a failed read shows the existing failed-read line; rename and reactivate (no step) show the same line; a step that no longer fits closes with focus on the line (the person found deactivated, for Deactivate and Sign out everywhere, the line then under Account; a role step whose role changed, as the change landed: added after the review layer). `user-detail.spec.mjs` "No answer, then the read fails, then a step: …" (failed against the unfixed build); "No answer, then the read fails: …" now expects the line |
| 2 | `account_changed` in the invite panel lacked "Not saved: " | `inviteOutcome` prefixes it. `tests/invitation-client.test.mjs` "account_changed shows \"Not saved: \" …"; `users-invite.spec.mjs` "Other refusals: …" |
| 3 | Deactivating oneself read Users and the person on the ended session | `deactivate` joins the self-ends-session set (`endsOwnSession`) in the success and no-answer branches of `send`. `user-detail.spec.mjs` "Self deactivation: …" and "No answer on oneself, deactivation: …" |
| 4 | No `document.title` for Administration | "Administration · Site Survey Design", set on mount and put back on leaving, as the sign-in, set-up and invitation pages do; added to wording.md as Claude's ruling. `administration.spec.mjs` "Open: …" |
| 5 | No "built" lines in `deferred-work.md` for the items story 1.10 took | Dated built lines for A1, A2 (closed), A3(b) and A4(b) (built; the other parts stay open) and A6 (the invite panel's part built), each naming its tests; six open entries for the deferred findings (8, 10, 16, 13, 12, 6e) |
| 6 | Four held paths had no browser test | `user-detail.spec.mjs`: "Read again after the session-ended dialog: …" (6a), "No answer on oneself, sign out everywhere: …" (6b), "No answer on another person, sign out everywhere: …" and "…, email change: …" (6c), "Stale email change, Read again: …" (6d); and, for ruling 1's closing branch, "No answer on a deactivation that landed, the read failing, then Sign out everywhere: …" |
| 7 | "Users" kept `aria-current="page"` at a detail | `aria-current` is "true" at a detail, "page" on the table. `user-detail.spec.mjs` "Open: …" |
| 8 (9) | My account could open beside the invite panel | `openMyAccount` returns when another dialog (`[aria-modal="true"]`) opened while its code loaded, as `openInvite` does. `account-state.spec.mjs` "My account chosen, then the invite panel opened while My account's code is loading: …" (reached from the keyboard: a press outside the menu already cancels the load) |
| 9 (11) | A refused rename did not mark the Name field | `changeOutcome` adds `field: 'name'` for `invalid_input` naming `name`; the field is `aria-invalid` and described by the line while it holds the refused text. `tests/users-client.test.mjs`; `user-detail.spec.mjs` "Refused name: …" |
| 10 (14) | `emailUnchanged` copies `normaliseEmail` | Left as it is: no email normaliser exists under `src/` (the one is `shared/setup.ts`, which brings zod into the page's first load); the ruling says to leave it then |
| 11 (15) | Hard-coded addresses | The menu's Administration item uses `USERS_PATH`; `server-tests/users-client-routes.test.ts` checks the users client's API paths and methods against `shared/routes.ts` (vitest, because `shared/routes.ts` cannot load under `node --test`) |
| 12 (13) | wording.md said the viewer's locale; the code uses en-GB | Corrected in wording.md as Claude's ruling; the viewer's locale recorded as open in deferred-work.md |

Deferred (open in `deferred-work.md`, source "story 1.10 whole-story review, 2026-12-04"): a project count including removed projects (review 8); the no-answer line kept after a later read (10); more than 200 projects refused without a reason (16; the server's reply carries only the generic message, so not a one-line fix); en-GB dates for every viewer (13); an administrator's explicit memberships hidden behind All projects (12, for Kevin); no browser test of a refused sign out everywhere (6e). No action: the menu's removed check for a demotion while the panel loads (17, intended under D-17).

## Pull request 21, review round 1 (2026-12-04)

Findings of CodeRabbit and Codacy on pull request 21, checked against the code by the orchestrator and again by the fix session, and ruled by Claude, accepted on Kevin's instruction, 2026-12-04 (Kevin may overrule). Each held when checked against the code. Record of the fix: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-pr-21-review-round-1-plan.md`. No on-screen text was added or changed.

| # | Finding | Ruling and what was done |
|---|---|---|
| 1 | `UserDetail.jsx`, `read`: a read in place updated the person but not the Name and Email fields, so an untouched field kept the old value and Save could undo another administrator's change | Fix. Every read installs the person through `install`: a read in place refreshes a field that still equals the value stored before it and keeps a field holding an unsaved edit. `user-detail.spec.mjs` "Read again refreshes an untouched field: …" (failed before the fix) |
| 2 | Same file: a step that no longer fits the person closed only when its own Confirm made the read | Fix. `install` closes an open step that no longer fits the person read, whichever read it is: Deactivate or Sign out everywhere for a person now deactivated, a role step whose role changed since it opened (noted when it opens); a fitting step stays open. If focus was in the closed step it goes to the section's control (Change role; Reactivate under Account). Confirm's read-first branch keeps its line and focus. `user-detail.spec.mjs` "A step that no longer fits closes on a read: …" and "A role step closes on a read that finds the role changed, …" (both failed before the fix); the existing "No answer on a deactivation that landed, …" still passes |
| 3 | Same file, `send` success: a field edited while the save was pending was overwritten with the saved value | Fix. On success a field takes the server's value only while it still holds what was sent; an untouched field still adopts the normalised value. Same for Email. `user-detail.spec.mjs` "Edited while saving: …" (failed before the fix) |
| 4 | `InvitePanel.jsx`, `ProjectsSection`: the refused projects selection set no `aria-invalid` on an element whose role supports it (a `fieldset` group does not) | Fix. Each project's choice is now a `radiogroup` (named by its legend through `aria-labelledby`); while the section's refusal line shows, each chosen one (Editor or Viewer) is `aria-invalid` and described by the line; one left at Not added is not marked (after the review layer). The section keeps its `aria-describedby` (hint and line). `users-invite.spec.mjs` "Other refusals: …" (with axe); its `projectChoice` helper now finds the radio groups |
| 5 | `usersClient.js`, `dateParts`: a new `Intl.DateTimeFormat` per call | Fix. One formatter per option set (time zone, with or without the time), made on first use and kept; still `en-GB` in the viewer's time zone. `tests/users-client.test.mjs` "formatters reused per option set …" |
| 6 | `account-state.spec.mjs`, `menuOffersAdministration`: the link counted once, with no retry | Fix. The helper takes the expected answer and asserts it with a retrying `toHaveCount` inside the open menu before Escape; its eleven callers updated. `administration.spec.mjs`'s copy had the same single count and is changed the same way, with its four callers (one was an `expect.poll` around it, now the retrying assertion; Kevin's instruction, 2026-12-04). `user-detail.spec.mjs` already polls its own copy and is left as it is |
| 7 | `user-detail.spec.mjs` "No answer, then the read fails": Save pressed while the automatic read could still be under way | Fix. The test waits for `aria-busy` to clear first, as the neighbouring test does |
| 8 | `accepted-limits.md`: the password-equals-email row (story 1.2 row 10, and the DW 52 line) still said it was never ruled | Fix. Both now say it was ruled on 2026-12-04, fix planned after story 1.10 is merged (Jira SCRUM-312) |
| 9 | `accepted-limits.md`: story 1.8 row 18 (`invite` page binding) listed as open and unchecked | Checked in the code: `invite` declares `bindsAccount: true` with `accountId` (`shared/routes.ts`, `shared/invitation.ts`), and the gate refuses `account_changed` for another account (`server/installation/gate.ts`), pinned by `server-tests/invitation-projects.test.ts` "Binding". Marked closed in place, as story 1.10 rows 20 and 25 were, and removed from "Not checked against later stories" |
| 10 | `accepted-limits.md`, story 1.10 row 1: implied a cut invitation can be opened | Fix. A cut account opens by its detail address; an Invited row has no detail address (D-20) |
| 11 | `wording.md`, "Beyond the cap": did not say the 2,000 accounts are chosen in `NOCASE` order | Fix, record only: the row's description now says so, and that this can differ from the shown order for accented names. The notice text is unchanged |
| 12 | `UsersTable.jsx`: Codacy's object-injection flag on `STATE_ICONS[kind]` | Fix. `STATE_ICONS` is a `Map` read with `get`; behaviour unchanged |
| Deferred | `UserDetail.jsx`, `lastAdministrator`: the detail's role with the Users read's possibly older `activeAdministrators` can disable Change role and Deactivate on a person just made an administrator until Users is read again; the server's guard is unaffected | Defer, no code change. `deferred-work.md` (section "Deferred from: pull request 21 (story 1.10), review round 1") and `accepted-limits.md` story 1.10 row 31 |

## Pull request 21, review round 2 (2026-12-04)

CodeRabbit's second round on pull request 21, checked against the code by the orchestrator and again by the fix session, and ruled by Claude, accepted on Kevin's instruction, 2026-12-04 (Kevin may overrule). Both held when checked against the code. Record of the fix: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-pr-21-review-round-2-plan.md`. No on-screen text was added or changed.

| # | Finding | Ruling and what was done |
|---|---|---|
| 1 | `UserDetail.jsx`: reads are numbered by `generation` so a newer read wins, but a saved change did not advance it. The read after the session-ended dialog runs without holding the form (it does not set `inFlight`), so Save can be pressed while it is on its way; if it answers after the change's reply, `install` puts back the older name and version, and the next Save is refused as stale | Fix. In `send`, a `changed` reply advances `generation` before the entry is merged, so any read started before it is dropped. A dropped read installs nothing and shows no line, and the only read that can overlap a change (the one after the session-ended dialog) has no caller waiting on its answer; the other reads hold `inFlight`, or run while the form is not shown. `user-detail.spec.mjs` "A read overtaken by a change: …" holds that read's reply until after Save name's (failed before the fix). Corrected in round 3: this text said a sign-out or access refusal met by a dropped read had still been passed on. That held only for a read dropped after its outcome was handled (a sign-out, at the check after the session read); a read dropped as soon as its reply came passed nothing on until round 3, finding 1 |
| 2 | `accepted-limits.md`: story 1.8 row 18 was marked closed in round 1 but story 1.8's count still said 26 | Fix. Every count now means open rows, and "How to read this file" says so: story 1.8 25; story 1.10 29 (rows 20 and 25 closed; row 22, partly closed, still counted; row 31 counted); the total "about 290 open rows". Also found while checking: story 1.5's count was 48, its highest row number, but its rows are numbered 13 to 48, so 36 are present; it now says 36, with a note under "Places not read or not finished". "Since closed" is no longer in the open-rows table |

## Pull request 21, review round 3 (2026-12-04)

CodeRabbit's third round on pull request 21, checked against the code by the orchestrator and again by the fix session, and ruled by Claude, accepted on Kevin's instruction, 2026-12-04 (Kevin may overrule). It held when checked against the code. Record of the fix: `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-pr-21-review-round-3-plan.md`. No on-screen text was added or changed.

| # | Finding | Ruling and what was done |
|---|---|---|
| 1 | `UserDetail.jsx`, `read`: the out-of-date check came straight after `readDetail` answered, before the outcomes `signedOut`, `adminOnly` and `accountChanged` were passed on. Since round 2 a saved change advances `generation`, so the read after the session-ended dialog, overtaken by a Save and answered as not signed in or administrator-only, passed nothing on, and the page kept the signed-in administrator view until a later request | Fix. Right after `readDetail` only an unmounted page drops the reply. An out-of-date read (a newer read or a saved change came after it) still passes on `signedOut` (`onSessionLost`), `adminOnly` and `accountChanged` (`onAccountChanged`), and still installs no person, sets no view and shows no line: not the sign-out's renewed-meanwhile line, nor the refusal's own message when the session read could not be checked (the page then stays as it is, as for any unchecked read; the change that overtook the read was saved, and the next request meets the refusal again). Accepted. The same refusal passed on twice is harmless: refusals that meet while one session read runs share it, and once the session-ended dialog is up a later refusal is ignored (`sessionLost` in `main.jsx`), so the dialog is raised once; `adminOnly` or `accountChanged` twice means one more session read, with the same result. A read superseded by a newer read signals as well, rather than relying on the newer one: one rule for every out-of-date read. `user-detail.spec.mjs` "A read overtaken by a change still passes on a sign-out: …" holds that read before it reaches the server until after Save name's reply and the session read it brings, signs the account out everywhere through the API, then lets the read go: it is refused as not signed in and the dialog shows (failed before the fix, in Chromium) |
