# Story 1.10: decisions (draft, awaiting rulings)

**Open.** Nothing here is ruled. Each item gives its options, pros, cons and a recommendation (option (a) unless it says otherwise), and says whose ruling it is: **Kevin's** (it touches one of Kevin's own rulings, a standing rule, a ruled value, or a product question earlier stories left for him) or **Claude** (the orchestrator rules it as "Claude, accepted on Kevin's instruction"). **Flag** marks a Claude item that changes another story's ruling, reply shape or scope, so the orchestrator should read it before ruling. Earlier stories' decisions are named "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `ad15532` (`develop`), as read on 2026-12-03.

## All decisions at a glance

| D | Question | Recommended | Whose | Touches |
|---|---|---|---|---|
| D-1 | Where Administration lives, and what a standard user or a signed-out person sees at its address | "Administration" in the account menu for administrators; `/administration/users` and `/administration/users/‹id›`; a standard user sees "Only an administrator can open Administration." with a link to Projects; signed out, the sign-in page, then the same address | Claude | story 1.7's D-5, D-6 (addresses) |
| D-2 | What the Users table reads | Extend the `accounts` read: each account gains `twoStep`, `lastSignedInAt`, `projects`; the reply gains `invitations` (live ones) and `truncated` | Claude, **Flag** | story 1.9's D-4 reply shape |
| D-3 | Where "last sign-in" comes from | A new `users.last_signed_in_at`, written by `writeSession` (every new session: sign-in, invitation accept, set-up); "Never" when null | Claude | standing rule 8 (re-create) |
| D-4 | How large the read may grow (deferred row A3) | One unpaged read, each list capped at 2,000 rows, `truncated` set and said on the page beyond it | Claude | deferred entry 857(b) |
| D-5 | What the Projects column shows | Administrators: "All projects"; others: the number of memberships ("None", "1 project", "‹n› projects"); the detail lists each with its role | Claude | |
| D-6 | Inviting with projects; the invite's page binding | `invite` gains `accountId` (`bindsAccount`) and optional `projects: [{ projectId, role }]`, stored in `invitation_projects`, added as memberships in the accepting step, attributed to the inviter | Claude, **Flag** | story 1.8's D-9, D-10; story 1.4's route |
| D-7 | Where the invite panel goes | The same panel, a dialog opened by "Invite a person" in Users; removed from the account menu; story 1.9's D-10 panel rules move with it, replaced by D-15 for a role drop | Claude, **Flag** | story 1.4's CAP-1; story 1.9's D-10 |
| D-8 | Inviting a deactivated account's email (CA-10) | A new refusal `invitation_account_deactivated` with its own text; an active account keeps `invitation_email_taken` | Claude | story 1.4's CAP-3 |
| D-9 | The administrator's rename | `accountRename`, carrying `users.version` (`user_changed`); an unchanged name writes nothing | Claude, **Flag** | story 1.9's D-3 (Kevin's) |
| D-10 | The email change (CA-50) | `accountEmail` with the version; normalised as the invite does; refused `account_email_taken` (any other account) or `account_email_invited` (a live invitation); ends everything "sign out everywhere" ends; raises the version | Claude | CA-50; story 1.3's D-15 |
| D-11 | The email change's activity-log entry | Left to story 1.14, which builds the log and already lists "email changes" | **Kevin's** | criterion 6, CA-50 |
| D-12 | "Cancels the user's unused links" | Nothing of that kind exists yet; story 1.11 cancels an account's reset links on an email change; invitations the person sent are not cancelled | Claude, **Flag** | CA-50 reading; story 1.11 |
| D-13 | Which actions confirm, and the self-warnings (story 1.9's D-6) | Role change, deactivate, email change and sign out everywhere confirm; acting on oneself adds a sentence saying what follows; rename and reactivate do not confirm | Claude | story 1.9's D-6 |
| D-14 | The administrator's "sign out everywhere" | `accountSignOut`, no base version; deletes what deactivation deletes, keeps no hash; an old cookie answers `not_signed_in` | **Kevin's** | standing rule 1 |
| D-15 | A role removed while Administration is open (criteria 12, 13) | The page stays with what was entered; a refused save says "Not saved: access changed." and is not sent again; the menu loses Administration on the session read that follows | **Kevin's** | standing rule 11; story 1.9's leftover product question |
| D-16 | The last administrator's disabled controls | Computed from the read; role and Deactivate disabled with the `last_administrator` sentence beside them; the server's refusal stays the guard | Claude | story 1.9's D-5 |
| D-17 | The detail's controls by state; Invited rows | Deactivated: rename, role, email and Reactivate; no sign out. Invited rows open no detail (cancel is story 1.11's) | Claude | |
| D-18 | Restore statement (standing rule 9) | `invitation_projects` and `last_signed_in_at` are installation records; a revision restore leaves them unchanged | Claude | standing rule 9 |
| D-19 | The source sweep | No new `ALLOWED` entry; every rule in SQL or the gate | Claude | story 1.8's D-13 |

## Items Kevin must see first

- **D-15 (Kevin's).** Criterion 12 has a demoted administrator's save "refused and shown as 'not saved: access changed'" with the entry kept (criterion 13). Story 1.9's D-10 closes the invite panel and the Create project form on a role drop, and its builder left "whether the person should be told why" as a product question for Kevin. Recommended: in Administration the page stays open with what was entered, a refused save says "Not saved: access changed.", and the person leaves when they choose. Option (c) also tells the person why on the projects page's Create project form.
- **D-14 (Kevin's).** Standing rule 1 forbids a change without a base version. Ending another person's sessions edits no field the administrator read, so the recommendation sends none, as story 1.6's own "sign out everywhere else" sends none. Kevin may prefer the version for uniformity.
- **D-11 (Kevin's).** Criterion 6 asks that an email change be "recorded in the activity log with the earlier and new address". The log is story 1.14, built after this one; its criteria list "email changes". Recommended: leave the entry to story 1.14, so criterion 6 is met in part here and a dated line hands the rest on. The alternative builds a minimal log table now.
- **D-6, D-7, D-9 (Flag).** Change story 1.8's `invite` route (page binding, projects), move story 1.4's panel out of the account menu (six browser files change), and apply story 1.9's D-3 to the new rename.
- **D-2 (Flag).** Adds fields to story 1.9's `accounts` reply, which its tests pin.
- **D-12 (Flag).** Reads CA-50's "cancels the user's unused links" against this code base.

## Decisions

1. **D-1 Where Administration lives, and what others see at its address** (Claude).
   - (a) **Recommended.** The account menu gains "Administration" for an administrator, above "My account", an ordinary link like "Projects" (story 1.7's criterion 8), marked as the current page inside Administration; it follows the role on a session read as "Create project" does (story 1.9's D-10). Administration is its own page at `/administration/users` (and `/administration`, replaced by it), with the app header and account menu, a heading "Administration" and a left-hand list holding "Users" (later stories add items). A user's detail is at `/administration/users/‹id›`, so Back and a reload keep it. Every other address keeps story 1.7's rules. For a standard user, any `/administration` address shows "Only an administrator can open Administration." with a link "Go to Projects", and no Administration request is sent. Signed out, the sign-in page shows at the address, and after signing in the page for that address shows (story 1.7's D-6 for project addresses). Where there is no server (`none`), Administration does not exist; the address shows the prototype as before.
     - Pros: addressable, survives reload; the left-hand list is ready for stories 1.11 to 1.15; a standard user is told plainly.
     - Cons: one more page module and address family in `main.jsx`'s `Signed`.
   - (b) Administration as a dialog over the projects list. Cons: UX 17.4 makes it its own area with a left-hand list; no address to reopen a detail.
   - (c) A standard user at the address is silently sent to `/projects`. Cons: says nothing; the criterion asks only that they cannot open it, so either works, but a silent move looks like a fault.

2. **D-2 What the Users table reads** — **Flag** (Claude).
   - (a) **Recommended.** Extend the `accounts` read (story 1.9's D-4) into the Users read. Each account entry keeps `{ id, name, email, role, active, version }` and gains `twoStep` (boolean: a confirmed two-step row exists), `lastSignedInAt` (UTC ISO 8601 or null, D-3) and `projects` (`[{ id, name, role }]`, the account's memberships, sorted as the projects list sorts). The reply gains `invitations`: every live invitation (not expired, not cancelled), `{ email, name, role, expiresAt, invitedBy, projects }` with `invitedBy` the inviter's current name and `projects` as D-6 stores them; never its secret or hash. And `truncated` (D-4). Accounts sorted as today (story 1.7's collator by name, then email); invitations by email. The three change replies keep the bare entry; the page merges a reply into its row and reads again after an email change or sign-out.
     - Pros: one request draws the table; the reply story 1.9 built and tested is extended, not duplicated.
     - Cons: story 1.9's tests that pin the reply exactly change (`brownfield.md` lists them); the read joins memberships and two-step rows.
   - (b) A separate `users` read beside `accounts`. Cons: two reads of the same accounts; the old one is then unused by any page.
   - (c) Invitations in their own read. Cons: two requests and two failure states for one table; story 1.11 can still add one when it adds cancelling.

3. **D-3 Where "last sign-in" comes from** (Claude).
   - (a) **Recommended.** A new nullable `users.last_signed_in_at` (INTEGER, UTC ms), created with the table under data format 1 (re-creating development and test installations, standing rule 8). `SignInStore.writeSession` (`signInStore.ts` 1208), the one writer of a new session, sets it to `now` in the same step: a completed sign-in (with or without the second step), an invitation's acceptance, and set-up. A session rotation (`replaceSession`, sign-out everywhere else, a password change) is not a sign-in and does not write it. It does not raise `users.version`. Shown as a date and time in the viewer's locale; "Never" when null.
     - Pros: survives the session's end, which the session rows do not; one writer.
     - Cons: one column; a deployed installation made before this build shows "Never" until each person signs in again (none exists, story 1.13 aside).
   - (b) The latest `signed_in_at` among live sessions. Cons: lost on sign-out or expiry; "last sign-in" would read "Never" for anyone signed out.

4. **D-4 How large the read may grow** (deferred row A3) (Claude).
   - (a) **Recommended.** One read, no paging. Each of `accounts` and `invitations` is capped at 2,000 rows in SQL (`LIMIT 2001`, the 2,001st only setting `truncated: true`); the page then says "Only the first 2,000 people are shown." under the table. A server test seeds 2,001 accounts and checks the cap and the flag; the cap is a constant in `shared/accounts.ts`. The table is not virtualised.
     - Pros: closes the hardening entry with a stated, tested bound; the proof of concept's installations hold tens of people.
     - Cons: a new value (2,000; Claude's, not a ruled value); past it, people beyond the cap cannot be reached from Users until paging is built.
   - (b) Keep it uncapped and record the limit. Cons: leaves the entry open with no bound.
   - (c) Page it now (cursor by name). Cons: sorting, a cursor and a "more" control for a size no installation will reach in this proof of concept.

5. **D-5 What the Projects column shows** (Claude).
   - (a) **Recommended.** For an administrator, "All projects" (they open every project as Editor, FR-68). For a standard user, the count of their memberships: "None", "1 project", "‹n› projects". An Invited row shows the count of projects the invitation will add, with the same words. The detail lists each membership's project name and role (read only; changing memberships is story 1.12's).
     - Pros: short in a table; never implies an administrator lacks access.
     - Cons: a count hides which projects until the detail is opened.
   - (b) Project names in the cell, cut short. Cons: unbounded width; the names are in the detail anyway.

6. **D-6 Inviting with projects, and the invite's page binding** — **Flag** (Claude).
   - (a) **Recommended.** `inviteInput` gains `accountId` (the page binding; `invite` gains `bindsAccount: true`, as story 1.8's D-9 anticipated "until story 1.10 moves it") and an optional `projects`: an array of `{ projectId, role: "editor" | "viewer" }`, each project at most once (`invalid_input`, field `projects`, on a repeat), every project existing (`project_not_found`, field `projects`, writing nothing). Offered for both installation roles (a membership matters to an administrator only if later demoted). Stored in a new `invitation_projects` (`invitation_hash` TEXT, `project_id` TEXT, `role` TEXT CHECK editor/viewer; primary key both ids), created beside `invitations` under data format 1. Replacing an invitation for the same email replaces its projects; cancelling (story 1.9's D-8) keeps them with the row. In the accepting step (`invitationStore.ts` `acceptInvitation`, one `transactionSync`), after the account is created, a membership row is inserted for each, with version 1, `added_by` the inviter's id, `added_by_name` the inviter's name at that moment, and `added_via` the invitation's `inviter_via`; the invitation's project rows are deleted with it. The invitation page (`invitationRead`) is unchanged.
     - Pros: one step, so an accepted account never lacks its chosen projects; attribution to the person who chose them (FR-69); the binding closes story 1.8's leftover.
     - Cons: `invite`'s input changes, so story 1.4's and 1.8's tests and the panel send `accountId`; one table.
   - (b) Apply the projects through the membership routes after acceptance. Cons: nobody is there to call them; the criterion says they apply on acceptance.
   - (c) Leave `invite` without a page binding. Cons: the one administrator change still without one.

7. **D-7 Where the invite panel goes** — **Flag** (Claude).
   - (a) **Recommended.** Users holds "Invite a person", which opens the same `InvitePanel` dialog (title, fields, link copy, focus rules unchanged) with a projects section added (D-6). The account menu's "Invite a person" is removed. Story 1.9's D-10 panel rules move with it: a reply after the panel closed is ignored except for the session read it brings; a refusal `administrator_only` brings the session read. A role drop no longer closes the panel by itself: D-15 governs. On a successful invite the Users read runs again, so the new Invited row shows. The browser files that open the panel from the menu (`invitation.spec.mjs`, `account-state.spec.mjs`, `pending-input.spec.mjs`, `session-use.spec.mjs`, `session-in-place.spec.mjs`, `two-step.spec.mjs`) open it from Users instead, through one helper; what each test checks is unchanged unless `brownfield.md` names it. The unchecked session read after `access_changed` shows the refusal's own message in the panel (deferred row A6, one browser test).
     - Pros: the panel's tested behaviour carries over; one helper absorbs the new route to it.
     - Cons: six browser files change.
   - (b) An inline form on the Users page. Cons: rewrites a tested dialog; loses its focus and Escape rules.

8. **D-8 Inviting a deactivated account's email** (CA-10) (Claude).
   - (a) **Recommended.** `createInvitation` refuses an email whose account is deactivated with a new code `invitation_account_deactivated` (409, field `email`): "That email belongs to a deactivated account. Reactivate it in Users instead." An active account keeps `invitation_email_taken`. Acceptance (`invitationStore.ts` 283) keeps `invitation_email_taken` for any account, as a link cannot reach the administrator.
     - Pros: the administrator is told what to do; no other account's state is revealed (only administrators invite).
     - Cons: a second code for one rule.
   - (b) Keep one code with a message naming both cases. Cons: "told the account is deactivated" is then not specific.

9. **D-9 The administrator's rename** — **Flag** (follows story 1.9's D-3, Kevin's) (Claude).
   - (a) **Recommended.** A new route `accountRename` (POST `/api/v1/accounts/name`, administratorOnly, `bindsAccount`, `countsAsUse`, never retried after a bare reset) with `{ accountId, userId, name, version }`, the name under `personNameField` (story 1.6's rules). In one `transactionSync` after the gate: `account_not_found`, then `user_changed` for another version, then the write raising the version; a name equal to the stored one writes nothing and keeps the version (story 1.9's whole-story finding 2). Answers the bare entry. Allowed on oneself and on a deactivated account. Records already made keep the earlier name (FR-69); the invitation page shows an inviter's current name (story 1.4's D-10).
     - Pros: D-3 as Kevin ruled; same shape as the other account changes.
     - Cons: none beyond one route.
   - (b) Reuse `accountName` with an optional `userId`. Cons: mixes a personOnly route with an administrator one; the person's own rename takes no version (D-3).

10. **D-10 The email change** (CA-50) (Claude).
    - (a) **Recommended.** A new route `accountEmail` (POST `/api/v1/accounts/email`, administratorOnly, `bindsAccount`, `countsAsUse`, never retried) with `{ accountId, userId, email, version }`; the email under the set-up email field and `normaliseEmail` (trim, lower case, no Unicode normalisation; story 1.3's D-15). In one `transactionSync` after the gate: `account_not_found`; `user_changed` for another version; an email equal to the stored one succeeds and changes nothing; another account with that email, active or deactivated, is `account_email_taken` (409, field `email`); a live invitation for that email is `account_email_invited` (409, field `email`). Then the email is written, the version raised, and everything sign-out-everywhere ends is ended through a new public `SignInStore.endAllSessions(accountId, now)`: the account's sessions and their details rows, tombstones whose successor is one of them, pending second steps, sign-in tickets, account checks and password tickets, and unconfirmed two-step set-ups. It shares `endSessionsForDeactivation`'s deletions but keeps no hash. Old cookies then answer `not_signed_in`. Two-step, recovery codes, password, memberships and sent invitations are unchanged. Allowed on oneself (the page then shows the session-ended dialog) and on a deactivated account (nothing to end). Per-email sign-in failure counts stay keyed by the old address's hash and lapse (a recorded limit).
      - Pros: CA-50 as written; a check in flight cannot finish on the old address (deferred row B7); no silent loss of a pending invitation.
      - Cons: the administrator must wait for, or (story 1.11) cancel, an invitation to that email before changing an account to it.
    - (b) As (a), but a live invitation to the new email is cancelled instead of refusing. Cons: a link someone holds stops working with no word to the administrator.
    - (c) Keep sessions alive. Cons: contradicts CA-50.

11. **D-11 The email change's activity-log entry** — **Kevin's** (criterion 6; CA-50).
    - (a) **Recommended.** Not built here. Story 1.14, which builds the activity log, already lists "email changes" among its entries; a dated line in `deferred-work.md` names the entry's content (time, the administrator, the account, the earlier and new address). Criterion 6 is met here in part, and the trace says so.
      - Pros: no throwaway log; one story owns the log's shape, export and retention.
      - Cons: an email change made between story 1.10 and story 1.14 leaves no record (no installation is deployed for use before then).
    - (b) A minimal append-only `activity` table now, with one kind of entry, that story 1.14 adopts. Cons: designs part of story 1.14's record ahead of it; its filters, CSV and retention rules (CA-31, CA-56) would bind a shape chosen here.

12. **D-12 "Cancels the user's unused links"** — **Flag** (CA-50 reading) (Claude).
    - (a) **Recommended.** Read as the account's own links: its invitation (always used, since an account exists only after acceptance, story 1.9's D-5) and its reset links (story 1.11; none exist). So nothing is cancelled here, and a dated line hands story 1.11 the rule that an email change cancels the account's unused reset links. Invitations the person *sent* are not touched: changing their address does not compromise them.
      - Pros: the reading CA-28 uses for the same words; no rule for a record that does not exist.
      - Cons: story 1.11 must remember it (the dated line).
    - (b) Also cancel invitations the person sent. Cons: punishes invitees for a correction of the sender's address.

13. **D-13 Which actions confirm, and the self-warnings** (story 1.9's D-6) (Claude).
    - (a) **Recommended.** A confirmation step (in the detail, not a separate dialog; Confirm and Cancel, focus to its heading as it appears, Cancel returning focus to the control) before: a role change (both ways), Deactivate, an email change and Sign out everywhere. Deactivate's step says the person's records keep their name (criterion 7). When the person is the signed-in administrator, each step adds a sentence saying what follows for them (`wording.md`): a self-demotion loses Administration at once; a self-deactivation signs them out and they cannot sign in again until another administrator reactivates them; an own email change and an own sign out everywhere sign them out. Rename and Reactivate act at once with a status line.
      - Pros: story 1.9's D-6 warning lands where it said; the deactivation criterion has its place.
      - Cons: one more step for routine role changes.
    - (b) Confirm only Deactivate. Cons: an own email change or demotion ends access without a warning.

14. **D-14 The administrator's "sign out everywhere"** — **Kevin's** (standing rule 1).
    - (a) **Recommended.** A new route `accountSignOut` (POST `/api/v1/accounts/sign-out`, administratorOnly, `bindsAccount`, `countsAsUse`, never retried) with `{ accountId, userId }` and no version: it calls `endAllSessions` (D-10) and answers the bare entry (its version unchanged). An unknown `userId` is `account_not_found`; a deactivated account succeeds, ending nothing. Old cookies answer `not_signed_in`, so the person's open page shows the session-ended dialog. On oneself it ends the administrator's own session too. Story 1.14 will log it.
      - Pros: ending sessions overwrites nothing the page read, so a stale page cannot undo anyone's work; matches story 1.6's own sign-out routes, which take none.
      - Cons: standing rule 1's wording ("every change ... through a versioned operation") is read as not covering ending sessions (the reading story 1.9's D-3 made for password, two-step and session changes, which do not raise the version).
    - (b) Carry the version, refusing `user_changed`. Cons: an administrator is refused signing someone out because that person renamed themselves a moment before.

15. **D-15 A role removed while Administration is open** (criteria 12, 13) — **Kevin's** (standing rule 11; story 1.9's leftover product question).
    - (a) **Recommended.** Every Administration save (the detail's changes, the invite) maps `administrator_only` to "Not saved: access changed." beside the control, keeps what was entered, sends nothing again, and brings the session read (story 1.9's D-10), which removes "Administration" from the account menu. The Administration page itself stays as it is, its controls usable but each refused the same way, until the person leaves; a session read that finds the role dropped while nothing is being saved also leaves the page as it is. Returning to an `/administration` address then shows D-1's standard-user page. Other refusals of a change made underneath (`user_changed`, `last_administrator`, `account_email_taken`, `account_email_invited`, `account_not_found`) also keep the entry and say "Not saved:" followed by their reason, with "Read again" for `user_changed`. A deactivated administrator's save gets the session-ended dialog as today (story 1.9's D-10), with the entry kept as pending input where story 1.6 keeps it (My account's name only; elsewhere it is lost with the page, a recorded limit).
      - Pros: meets criteria 12 and 13 literally; answers story 1.9's question for Administration (the person is told why).
      - Cons: a demoted administrator keeps seeing a page of refused controls until they leave.
    - (b) On a role drop, replace the page at once with D-1's standard-user page. Cons: the entry is lost, breaking criterion 13 whenever the read comes before the save.
    - (c) As (a), and also tell the person on the projects page: when the Create project form closes on a role drop, a status line says "Not saved: access changed." Cons: changes story 1.9's built and tested form; new text there.

16. **D-16 The last administrator's disabled controls** (Claude).
    - (a) **Recommended.** From the Users read: when the person is an active administrator and the read holds no other active administrator, the role control and Deactivate are disabled (`aria-disabled` with the reason linked by `aria-describedby`, so they stay focusable) and the reason is shown beside them: "This is the only active administrator. Make another person an administrator first." The server's `last_administrator` remains the guard when the read is stale, shown as D-15's "Not saved:" line.
      - Pros: the criterion's "with the reason shown"; no new server rule.
      - Cons: a stale read can show a control enabled that the server refuses (handled).
    - (b) Hide the controls. Cons: the criterion says disabled.

17. **D-17 The detail's controls by state; Invited rows** (Claude).
    - (a) **Recommended.** Active account: rename, role, email, Sign out everywhere, Deactivate. Deactivated: rename, role, email and Reactivate (story 1.9 allows a role change of an inactive account); no Sign out everywhere (nothing to end) and no Deactivate. An Invited row opens no detail in this story; cancelling and re-issuing is story 1.11's, and inviting the same email again replaces it (CA-10).
      - Pros: every control acts on something; nothing of story 1.11 is built early.
      - Cons: an Invited row is not clickable while the others are.
    - (b) Rename and email only for active accounts. Cons: a mistyped email on a deactivated account could not be corrected before reactivation.

18. **D-18 Restore statement** (standing rule 9) (Claude).
    - (a) **Recommended.** Story 1.10 adds two installation records, `invitation_projects` and `users.last_signed_in_at`; both live in the installation object, which a revision restore does not touch (story 1.8's D-12, story 1.9's D-11).

19. **D-19 The source sweep** (Claude).
    - (a) **Recommended.** No new `ALLOWED` entry in `tests/access-checks.test.mjs`: every access decision stays in the gate; the Projects column's "All projects" is decided by `role` on the page, where the sweep does not look, and any server role test is SQL. A build that needs an entry adds it with its reason and count and names it in its record.

## Limits recorded (accepted only with the rulings)

- The Users read shows at most 2,000 accounts and 2,000 invitations (D-4).
- "Last sign-in" starts empty for accounts made before this build (D-3).
- An email change's activity-log entry is not recorded until story 1.14 (D-11, if ruled (a)).
- Per-email sign-in failure counts for an account's old address lapse on their own after an email change (D-10).
- A demoted administrator's open Administration page stays until they leave it (D-15, if ruled (a)).
- A deactivated administrator's unsaved Administration entry is lost with the page, except what story 1.6 keeps as pending input (D-15).
