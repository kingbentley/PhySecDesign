# Story 1.14: decisions (proposed, awaiting rulings)

**Proposed, not ruled.** Every item below recommends its option (a), and the spec is written to (a) throughout. None is ruled. "Whose" says who should rule: **Kevin's** where the item touches one of his earlier rulings, security, privacy or what the product promises; otherwise the orchestrator's (Claude, accepted on Kevin's instruction, once ruled). "Security" marks items that set security behaviour. Earlier stories' decisions are "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `f51009d` (`develop`, story 1.13 closed), read on 2026-12-09 (`brownfield.md`). Placeholders only: no password, code, secret, key, cookie value or token appears in this folder.

Two words are kept apart throughout. **Address** alone, in the criteria's quoted "unknown address" (CA-32), means the **email address** typed at sign-in. A machine's address is always the **network address**.

## All decisions at a glance

| D | Question | Proposed (option (a)) | Whose | Touches |
|---|---|---|---|---|
| D-1 | The record and when it is written | One append-only table `activity_log` in the installation object; each entry written by one module in the same synchronous step and transaction as the change it records, so a refused change leaves none and a failed write fails the change | Orchestrator, Security | AD-17, standing rules 1, 8 |
| D-2 | Which actions write which entries | The catalogue in `wording.md`: every event the criteria list, plus an administrator's rename, a person's own name change, a reset link's use and an invitation's projects; one entry per action, its consequences named in its detail; expiries, idle ends, account checks and reads write none | Orchestrator | criteria 2–6; FR-70, FR-71 |
| D-3 | What a failed sign-in is, and where it is written | A wrong password, an unknown email, a deactivated account, a wrong second-step code or recovery code, and an attempt refused by a wait; written in the step that decides it; a deactivated account is recorded with its account | **Kevin's**, Security | CA-32; story 1.3's D-2, D-5 |
| D-4 | One entry per network address per minute (CA-56) beside "no function edits an entry" | A failed sign-in entry stays open for 60 seconds from its first failure; later failures with the same network address, account and reason only raise its count and last time; after that minute it never changes | **Kevin's**, Security | CA-56, criterion 12 |
| D-5 | Which network address is kept, and on which entries | The counting key (IPv4 whole, IPv6 by its /64, "Network address not known"), on failed sign-ins, sign-ins, accepted invitations and the administrator recovery code's use and failures; kept for the life of the installation | **Kevin's**, privacy | CA-32, FR-71; story 1.3's D-11 |
| D-6 | Who an entry names | The actor (an account with its name at the time and `via`, the host, the holder of an administrator recovery code, or a network address) and, where there is one, the account and the project acted on, each with its name (and the account's email) at the time | Orchestrator | FR-69, FR-74; AD-22's actor |
| D-7 | Kinds, filter groups and marks | 31 kinds in 7 groups; two marks, "Failed" and "Administrative change", each an icon and a label | Orchestrator | criteria 9, 10; standing rule 3 |
| D-8 | Reading the log | One administrator-only GET route, filtered by person, group and time, newest first by time, paged by a cursor, at most 500 an answer; no route changes an entry | Orchestrator, Security | criteria 10, 12, 13 |
| D-9 | The Activity page | `/administration/activity`, third in the left-hand list; filters above a table of Time, Who, What and Detail; 100 entries, then "Show older entries" | Orchestrator | UX S-36, criterion 1 |
| D-10 | Where the words for an entry live | `shared/activity.ts` turns an entry into its "What" and "Detail" text, used by the page and the export alike | Orchestrator | standing rule 6 |
| D-11 | The CSV export | Built in the browser from the read route, 500 entries a request, the applied filters; UTF-8 with a byte-order mark, RFC 4180; a cell beginning with `=`, `+`, `-`, `@`, a tab or a carriage return gets an apostrophe | **Kevin's** (extends CA-56), Security | CA-31, CA-56 |
| D-12 | The administrator recovery code's entries | Issue recorded from the host when the installation first sees a new code; use recorded with the network address; wrong codes recorded as failed sign-ins are (D-4) | **Kevin's**, Security | criterion 6; story 1.13's D-17, limit 10 |
| D-13 | Reads by network address (deferred entry 511) | Not logged; the entry is closed with the reason and story 1.6's limit 8 stands | **Kevin's**, Security | story 1.6's D-4 |
| D-14 | Showing that no function edits or removes an entry | A source sweep (only `activityLog.ts` writes the table, with one insert and D-4's one count update, and no delete) and a route sweep (only the read route under `/api/v1/activity`) | Orchestrator | criterion 12 |
| D-15 | Showing that no entry holds a secret | A server test makes every secret the flows use, then searches every stored column of the log for each secret and its hash | Orchestrator, Security | criterion 11 |
| D-16 | Old entries, restore and backup | Nothing removes an entry, by age or otherwise; a test entry dated five years back is listed and exported; a revision restore leaves the log unchanged | Orchestrator | criteria 16, 18; standing rule 9 |
| D-17 | The deployed 100,000-entry export | A throwaway Worker built with a seed route that only an acceptance build contains; 100,000 entries seeded, then exported through the real page in Chromium; one run, from Kevin's workstation, with his go-ahead | **Kevin's** | criterion 17 |
| D-18 | Browser tests | Real actions make the entries; refusals mocked; the download checked in both projects; axe on the page | Orchestrator | standing rule 15 |
| D-19 | Times | The page: `en-GB`, the viewer's time zone, with seconds; the export: ISO 8601 in UTC | Orchestrator | story 1.10's wording |
| D-20 | Hand-offs | Dated lines for story 1.19 (the read route with tokens) and updates on the entries this story takes; later stories add their own events | Orchestrator | |

## Decisions

1. **D-1 The record and when it is written** (Orchestrator; Security; AD-17).
   - (a) **Proposed.** A new table in the installation object, created if absent under data format 1 (standing rule 8: new tables only, so no installation is re-created):
     - `activity_log`: `id` (INTEGER PRIMARY KEY, insertion order), `at` (ms, the deciding clock of the step), `last_at` (ms; equal to `at` except on D-4's open entries), `kind` (D-7), `group_name` (D-7), `actor_kind` (`account`, `host`, `code_holder`, `network`; D-6), `actor_id`, `actor_name`, `actor_via` (JSON text or null, `viaText`; story 1.19 fills it), `subject_id`, `subject_name`, `subject_email`, `project_id`, `project_name`, `network_address`, `count` (1 except on D-4's entries), `failure_key` (D-4's grouping key; null on every other entry), `detail` (JSON, validated by the kind's schema in `shared/activity.ts`).
     - Indexes: `(at, id)`; `(actor_id, at, id)`; `(subject_id, at, id)`; `(group_name, at, id)`; `(failure_key, at)`.
     - One module, `server/installation/activityLog.ts`, owns the table: `append(entry)`, D-4's `recordFailure(...)`, and `read(filters, cursor, limit)`. Every other store calls it; none writes the table itself.
     - Each entry is appended inside the step that makes the change, in the same `transactionSync`, with that step's deciding clock. A change refused or rolled back leaves no entry; an append that throws rolls back the change, so no change happens unlogged.
     - `detail` holds only the fields its kind's schema allows (names, emails, roles, project names, counts, times, network addresses, fixed choices); `append` parses it and refuses anything else, so a request's free text cannot reach the log.
     - Pros: atomic with the change; one writer to audit; the shape already carries `via` for story 1.19 and a kind list later stories extend without a shape change.
     - Cons: a log write failing stops the action it records (availability traded for completeness); one row per event for life.
   - (b) Append after the change, in a second step. Pros: the change succeeds even if the log write fails. Cons: an action can happen unlogged; two steps break the one-step rule every store follows.
   - (c) Free-text entries. Cons: wording frozen into stored rows; secrets could reach a row through text.

2. **D-2 Which actions write which entries** (Orchestrator; criteria 2–6; FR-70, FR-71).
   - (a) **Proposed.** `wording.md`'s catalogue maps each kind to the operation that writes it (spec 2 or 3). Beyond the criteria's list it records: an administrator's rename of a person (an FR-70 control; story 1.10's D-13 hand-off), a person's own name change (a name changes how every later entry reads), a reset link's use (story 1.11's D-26 hand-off), an invitation's projects in its issue entry and the memberships its acceptance adds in the acceptance entry (story 1.10's D-13 hand-off).
     - One entry per action. Consequences of an action are named in its detail, not written as entries of their own: a deactivation's ended sessions and cancelled invitations and reset links; a demotion's cancelled invitations and reset links; a promotion's, password change's or email change's cancelled reset links; an invitation acceptance's sign-in and memberships.
     - No entry for: an invitation, reset link, administrator recovery code or session expiring, or a session ending by the idle or 30-day limit (no person acted); wrong passwords in account checks (password change, turning two-step off, renewing codes; counted by story 1.5's account checks); wrong set-up codes (no administrator exists to read them); reads (D-13); a two-step set-up started but not confirmed.
     - Pros: every FR-70 control and every hand-off is covered once; one entry per click keeps the log readable.
     - Cons: implicit consequences are not separately filterable (a cancelled invitation by deactivation is found under the deactivation).
   - (b) A separate entry for each consequence. Cons: one click writes many entries; harder to read.
   - (c) Only the events the criteria name. Cons: leaves story 1.10's and 1.11's hand-offs (rename, reset link use) unmet.

3. **D-3 What a failed sign-in is, and where it is written** (**Kevin's**: a reading of CA-32 and of story 1.3's counting; Security).
   - (a) **Proposed.**
     - A failed sign-in is: a wrong password on an active account; an email that matches no account; an email of a deactivated account; a wrong two-step code or wrong recovery code at the second step; an attempt (first or second step) refused because a wait applies (`signin_wait`).
     - Not a failed sign-in: `signin_busy` (the server's capacity), `invalid_input`, `origin_refused`, `second_step_expired` (an expired pending step), `deployment_key_mismatch`, an account changed between the two calls (it was the account's own change, logged there).
     - Where each is written, always in the step that decides it: an unknown email, a deactivated account and a wait refusal in `SignInStore.attempt`'s step (the outcome is already certain there); a wrong password on an active account in `complete`'s step, before `signin_failed` is thrown; second-step failures and waits in `secondStep`'s step.
     - A deactivated account matches an account: its entry names it (reason "Account deactivated"). Only an email matching no account reads "Unknown address", and the text entered is never stored (CA-32).
     - Pros: every failure that reaches a decision is recorded, including the waits that show a guessing run; nothing waits for the Worker for an outcome already known; a deactivated account being tried is visible.
     - Cons: an attempt counted but never completed (the hash queue filled after counting, the client went away, the object reset between the calls) on an active account leaves no entry (limit 1); `attempt` writes an entry on some paths and `complete` on others (each path still writes exactly one row, so the stand-in's equal steps are kept to within one insert).
   - (b) Record only `signin_failed` completions. Pros: one place. Cons: a deactivated account reads as "unknown address" (its ticket has no account); waits invisible.
   - (c) Record at the attempt for every case, as "attempt", and the outcome later. Cons: two entries per sign-in; an edit or a second entry for the outcome.

4. **D-4 One entry per network address per minute, beside "no function edits an entry"** (**Kevin's**: a reading of criterion 12 against CA-56; Security).
   - (a) **Proposed.** `recordFailure` keys a failure by `failure_key` = network address key + account id (or "unknown") + reason (D-3's reasons, and D-12's wrong administrator recovery code). If an entry with that key was first written less than 60 seconds before the deciding time, the same statement raises its `count` by one and sets `last_at`; otherwise it appends a new entry with `count` 1. An entry is "open" only during its first minute; after it, nothing changes it. This count raise is the only change any function makes to an existing row (D-14), and criterion 12 is read as: no page or server function edits an entry's content or removes it, and a failed sign-in entry's count grows only during its own minute.
     - Pros: CA-56's bound holds (at most one entry per network address, account and reason a minute); the entry appears at once; no timer.
     - Cons: during its minute a reader may see the count rise; individual times inside the minute are lost (only first and last kept, limit 2).
   - (b) Count failures in a separate counting table and write the entry once, when the minute ends (on the next request or an alarm). Pros: an entry never changes after it is written. Cons: up to a minute's delay, or an alarm; failures pending at an object reset are lost; more moving parts.
   - (c) One entry per failure. Cons: breaks CA-56.

5. **D-5 Which network address is kept, and on which entries** (**Kevin's**: privacy, kept for life; CA-32).
   - (a) **Proposed.** The counting key the waits already use (`clientAddressKey`): an IPv4 address whole, an IPv6 address as its /64 prefix (`2001:db8:1:2::/64`), an IPv4-mapped address as IPv4, and "unknown" shown as "Network address not known" (story 1.3's D-11; deferred entry 179's "treat an unknown address the same way"). Recorded on failed sign-ins, successful sign-ins (first step or second), accepted invitations (they sign in), and the administrator recovery code's use and wrong codes. Other entries are made in a signed-in session and record none.
     - Pros: one value groups and shows (D-4); a sign-in's address is what an administrator checks after a suspicious failure run; an IPv6 /64 stores less about a person than a full address.
     - Cons: addresses kept for the life of the installation (FR-71 sets no retention); an IPv6 host is not identified within its /64 (limit 4); self-hosted, until stories 2.21 and 2.22, a client chooses the address its entries show (limit 5).
   - (b) The full canonical address (as a session's details hold it). Pros: identifies a single IPv6 host. Cons: more personal data kept for life; the group key and the shown value differ.
   - (c) Failed sign-ins only, as the criterion says. Cons: a successful sign-in after a failure run cannot be matched to it.

6. **D-6 Who an entry names** (Orchestrator; FR-69, FR-74, AD-22's actor).
   - (a) **Proposed.**
     - Actor: `account` (the gate's actor for a signed-in action: id, name at the time, `via`; for sign-in, set-up and an accepted invitation, the account itself), `host` (the administrator recovery code's issue, D-12), `code_holder` (the code's use: the holder is not known to be that administrator), or `network` (a failed sign-in or wrong administrator recovery code: the network address acts; the account, when the email matched one, is the subject).
     - Subject: the account acted on, with its name and email at the time; absent when the actor acts on themselves (sign-in, own password change), which the page shows as no "Account" detail.
     - Project: id and name at the time, on project and membership entries.
     - The person filter (D-8) matches the actor's or the subject's account id, so a renamed person's earlier entries are still found.
     - Pros: names stay as they were (FR-74 "the owner's name at that time"); a failed sign-in never names a person as its actor.
     - Cons: an account's later name is not shown on its old entries (by design).
   - (b) Store ids only and show today's names. Cons: rewrites history; a renamed or re-emailed account's entries read wrongly.

7. **D-7 Kinds, filter groups and marks** (Orchestrator; criteria 9, 10; standing rule 3).
   - (a) **Proposed.** The 31 kinds of `wording.md`, each in one of 7 groups the Kind filter offers: Sign-ins and sign-outs; Failed sign-ins; Passwords and two-step verification; Invitations and reset links; Accounts and roles; Projects and members; Administrator recovery. Two marks, each an icon, a label and a colour (status language): **Failed** (failed sign-ins and wrong administrator recovery codes) and **Administrative change** (every entry made through an administrator-only route, project creation included while that route is administrator-only, set-up's completion and the administrator recovery code's issue and use; a person's own name change is not one). Other entries carry no mark.
     - Pros: groups an administrator thinks in; the marks pick out exactly what criterion 9 names.
     - Cons: no filter by single kind (a group holds at most eight kinds).
   - (b) Filter by each of the 31 kinds. Cons: a long list on a phone.

8. **D-8 Reading the log** (Orchestrator; Security; criteria 10, 12, 13).
   - (a) **Proposed.** Route `activity`: GET `/api/v1/activity`, class `administratorOnly`, no page binding (a GET), not counted as use. Input (query string): `person` (account id, optional), `group` (one of D-7's, optional), `from` and `to` (ISO 8601 instants, optional; `from` inclusive, `to` exclusive; `from` after `to` is `invalid_input` field `to`), `before` (the cursor, optional), `limit` (1 to 500, default 100). Reply: `entries` (each as `shared/activity.ts` declares: id, `at`, `lastAt`, kind, group, actor, subject, project, network address, count, detail) newest first by `at`, then `id`; and `next`, the cursor after the last entry or null. The cursor is `‹at›.‹id›` of the last entry; an answer reads only rows strictly after it, so new entries never shift a page.
     - The object operation `activityRead` is gated by the route's class in one step (`gatedWithoutProject`), writes nothing, and may be retried once after a bare reset.
     - No route creates, changes or removes an entry (D-14). A standard user's call answers `administrator_only` (criterion 13).
     - Pros: one route serves the page, its filters and the export; keyset paging stays fast at 100,000 entries.
     - Cons: no total count is shown (limit 9).
   - (b) Offset paging with a total. Cons: slower and shifting under new entries.

9. **D-9 The Activity page** (Orchestrator; UX S-36, 17.4).
   - (a) **Proposed.** `/administration/activity`: the left-hand list becomes Users, Projects, Activity. Above the table, a filter form: Person (a list of the Users read's accounts, "Everyone" first, at most its 2,000 accounts, limit 8), Kind (D-7's groups, "All kinds" first), From and To (date fields, read in the viewer's time zone: From at the start of its day, To at the end of its day), and the buttons Apply filters and Clear filters. A table of Time, Who, What and Detail, newest first, 100 entries, then "Show older entries" for the next 100. Export (D-11) beside the filters exports what the applied filters show. An entry's marks (D-7) sit in the What cell. On a phone the table scrolls sideways, as the Users table does. A standard user reaching the address sees story 1.10's administrator-only text.
     - Pros: S-36 as drawn in words; filters apply on a button, so a slow read is not sent at every keystroke.
     - Cons: a person beyond the first 2,000 accounts cannot be picked (limit 8).
   - (b) Filters applied on every change. Cons: a read per change, racing answers.

10. **D-10 Where the words for an entry live** (Orchestrator; standing rule 6).
    - (a) **Proposed.** `shared/activity.ts` declares the kinds, groups, marks and each kind's detail schema, and `describeEntry(entry)` answers `{ who, what, detail }` as `wording.md` gives them, without times (the caller formats times, D-19). The page and the export both use it, so the table and the file read alike. Tested once, in `tests/` and `server-tests/` as the shared modules are.
    - (b) Words in the page and again in the export. Cons: two copies drift.

11. **D-11 The CSV export** (**Kevin's**: extends CA-56's guard; Security; CA-31).
    - (a) **Proposed.** "Export CSV" reads the log with the applied filters through the read route, 500 entries a request, cursor after cursor, newest first, then saves `activity-log-‹YYYY-MM-DD›.csv` (the viewer's date).
      - Columns: Time (UTC), Last time (UTC), Who, Who's email, Via, What, Detail, Account, Account's email, Project, Network address, Count, Marks. The text comes from `describeEntry`.
      - UTF-8 with a byte-order mark (so spreadsheets read names correctly), CRLF line ends, RFC 4180 quoting (a cell holding a comma, quote, CR or LF is quoted, quotes doubled).
      - Formula guard: a cell whose text begins with `=`, `+`, `-`, `@`, a tab or a carriage return is prefixed with an apostrophe (`'`). CA-56 names the first four; the other two are OWASP's, added because a spreadsheet treats them alike.
      - While running: "Exporting… ‹n› entries" and a Cancel button; a failed read stops the export with its message and saves nothing.
      - Pros: the same read and filters as the table; the work is spread over small requests, within every Worker limit; the guard covers every known formula trigger.
      - Cons: the browser holds the whole file before saving (limit 15).
    - (b) The Worker streams the CSV in one response, reading the object page by page. Pros: no browser memory. Cons: one long request against Worker time limits; a second path for the same text.
    - (c) CA-56's four characters only. Cons: tab and carriage return still trigger formulas in some spreadsheets.

12. **D-12 The administrator recovery code's entries** (**Kevin's**: security, extends criterion 6; story 1.13's D-17).
    - (a) **Proposed.**
      - Issue: written in `AdminRecoveryStore.attempt`'s step when a never-seen code becomes current: actor `host` ("The host (administrator recovery command)"), subject the active administrator the secret's email names, or, when none, that email alone (the email comes from the operator, not from a request); detail its expiry and that it was recorded when the installation first saw it. A code nobody tries is never logged, as the command cannot reach the installation (limit 6). A code recorded as replaced (an old Worker copy) writes no issue entry.
      - Use: written in `use`'s step: actor `code_holder`, subject the recovered account, the network address (D-5), detail the effects (story 1.13's D-6).
      - Wrong codes: an attempt whose code did not match is recorded through `recordFailure` (D-4), reason "Wrong administrator recovery code", group Failed sign-ins, mark Failed; actor `network`, no subject (a wrong code names no account).
      - Pros: whoever controls the Cloudflare account can no longer take over an administrator without a trace (story 1.13's limit 10); a guessing run against recovery is visible.
      - Cons: the issue's time is the first attempt's, not the command's; failures are an event the criteria do not list.
    - (b) Issue and use only, as the criterion says. Cons: guessing against recovery is invisible.

13. **D-13 Reads by network address** (deferred entry 511; **Kevin's**: security; story 1.6's D-4).
    - (a) **Proposed.** Not logged. GETs write nothing by design (story 1.3's D-4 amended); logging reads would write on every page load, grow the log with ordinary use and break the rule that a read is safe to retry. The entry is closed with this reason; story 1.6's limit 8 (a copied cookie used only to read is invisible) stands as a post-proof-of-concept limit (limit 7).
    - (b) Log each signed-in GET's network address when it differs from the session's last. Cons: writes on reads; a per-session state machine; still misses a reader on the same network address.

14. **D-14 Showing that no function edits or removes an entry** (Orchestrator; criterion 12).
    - (a) **Proposed.** `tests/activity-append-only-sweep.test.mjs` reads every `.ts` and `.js` source under `server/`, `shared/` and `src/`: the table's name appears only in `activityLog.ts`; that file holds exactly one `INSERT INTO activity_log`, exactly one `UPDATE activity_log` (D-4's, whose `WHERE` requires `at` within the last minute and a non-null `failure_key`), and no `DELETE`, `REPLACE` or `DROP`. `server-tests/activity-routes.test.ts` sweeps `ROUTES`: the only route whose path starts `/api/v1/activity` is the GET read. A store test shows a closed entry's count unchanged by a later failure.
    - (b) A trigger in the database refusing updates and deletes. Cons: D-4's raise needs an exception; triggers are new to this codebase.

15. **D-15 Showing that no entry holds a secret** (Orchestrator; Security; criterion 11).
    - (a) **Proposed.** `server-tests/activity-secrets.test.ts` runs, through the routes: set-up with its code; a sign-in with a password; a failed sign-in with another password; two-step set-up, a sign-in with a code and one with a recovery code, then renewing codes; an invitation issued and accepted; a reset link issued and used; a password change; an administrator recovery attempt (wrong) and use. It collects every secret used (passwords, set-up code, invitation and reset secrets and their links, session and pending cookies, two-step secret and codes, recovery codes, the administrator recovery code, the deployment key) and the SHA-256 hex of each, then reads every column of every `activity_log` row directly from storage and fails if any contains any of them. It also searches with each password's first 12 characters, to catch a truncated copy.
    - (b) A schema-only argument (D-1's detail schemas). Cons: the criterion asks for the search.

16. **D-16 Old entries, restore and backup** (Orchestrator; criteria 16, 18; standing rule 9).
    - (a) **Proposed.** No code removes an entry: the log is outside every `prune` (D-14's sweep covers it). A server test writes an entry dated five years before now through `activityLog.ts`'s `append` in the object (`runInDurableObject`, test only; no route) and reads it back through the route with no filter and with a `from` five years and a day back; the export's builder test exports an entry of that date. Restore: the log is an installation record; a revision restore leaves it unchanged (no revision restore exists yet). Epic 8 already includes the log in the installation's backups (epics line 3734).
    - (b) A test-build route to write dated entries. Cons: a route for one test.

17. **D-17 The deployed 100,000-entry export** (**Kevin's**: uses the Cloudflare test account; criterion 17).
    - (a) **Proposed.** Spec 6, run only with Kevin's go-ahead at the time, from his workstation, on the "PhySec Site Studio" test account, on a throwaway Worker deleted afterwards:
      - The build: `npm run build` with `SITE_STUDIO_ACTIVITY_SEED=1`, which sets a new define `__SITE_STUDIO_ACTIVITY_SEED__` to true; only then does the build contain one route, `activitySeed` (POST, `administratorOnly`, app-origin-only), that appends up to 1,000 entries of an existing kind per call (`name_changed` of the signed-in administrator, from "Acceptance seed ‹n›" to their name). Every other build drops it, as the test routes are dropped (`shared/testRoutes.ts`); a unit test shows the production bundle holds neither the path nor the define.
      - The run (`deploy/acceptance/activity-export.mjs`): deploy with the deploy command, complete set-up through the API, seed 100,000 entries in 100 calls, then open the real Activity page in Playwright Chromium, press Export CSV, wait for the download, and check it has a header and 100,000 rows. Pass: the download completes within 15 minutes. One run; the record keeps counts and times only. The Worker is deleted in a `finally`.
      - Pros: shows the real page and route exporting 100,000 entries on Cloudflare; seeding takes 100 requests, not 100,000.
      - Cons: a build variant exists for this check (limit 18); the seeded entries are of one kind.
    - (b) Make 100,000 real entries (renaming accounts 100,000 times). Pros: the production build only. Cons: 100,000 requests and their time and cost on the test account.
    - (c) Measure a smaller export and extrapolate. Cons: does not meet the criterion.

18. **D-18 Browser tests** (Orchestrator; standing rule 15).
    - (a) **Proposed.** `browser-tests/activity.spec.mjs`, in desktop Chromium and WebKit iPhone: an administrator's real actions (sign-in, a failed sign-in on another address, an invitation, a role change, a project's creation) appear newest first with Time, Who, What and Detail; the Failed and Administrative change marks show; each filter narrows the table; Clear filters restores it; Show older entries loads more (with mocked pages); a standard user at the address sees the administrator-only text; the read's failure and `invalid_input` show their messages (mocked); Export CSV downloads a file whose header and rows match the table, with a cell beginning `=` guarded (the name of an account renamed to begin with `=`). Axe on the page with entries, filters open and an export running. `administration.spec.mjs`'s left-hand-list checks are updated for the third item (spec 4 names the older files it runs with).
    - (b) Mock every read. Cons: never shows a real entry reaching the page.

19. **D-19 Times** (Orchestrator; story 1.10's wording).
    - (a) **Proposed.** The page: `Intl.DateTimeFormat('en-GB')`, the viewer's time zone: day, month name, year and 24-hour time with seconds ("9 December 2026, 14:03:22"); an open or counted failure entry shows its first time in the Time cell and "‹n› attempts, the last at ‹time›" in its detail. The export: ISO 8601 in UTC with seconds (`2026-12-09T14:03:22Z`), so a file reads the same in every time zone.
    - (b) Local time in the export. Cons: the file depends on who exported it.

20. **D-20 Hand-offs** (Orchestrator).
    - (a) **Proposed.** With the rulings, in `deferred-work.md` (written as draft lines now, `deferred-intake.md`):
      - story 1.19: the `activity` route refuses every token, an administrator's included (standing rule 2); token entries, "via agent" and the "Agent actions" filter are already its criteria, and D-1's `actor_via` column is ready for them;
      - updates on the entries this story takes (`deferred-intake.md`).
      - Later stories add their own events through `activityLog.ts`'s `append` and new kinds in `shared/activity.ts`, as epics' Notes line says (1.15, 1.17, 1.19, 4.10, 4.11, 6.16, Epic 8, Epic 9); nothing new is handed to them.

## Limits recorded (proposed with the decisions)

| # | Limit | Decision | Fixed by |
|---|---|---|---|
| 1 | A sign-in attempt counted but never completed on an active account (queue full after counting, client gone, object reset between the calls) leaves no failed sign-in entry | D-3 | Nothing later: post-proof-of-concept limit (the count is still raised) |
| 2 | Failed sign-ins from one network address, account and reason within a minute are one entry: only the first and last times are kept | D-4 | Nothing later: by design (CA-56) |
| 3 | Many network addresses can still add one entry each a minute | D-4 | Nothing later: post-proof-of-concept limit (Cloudflare rate rules) |
| 4 | IPv6 failures are shown by their /64 prefix, not the single host | D-5 | Nothing later: by design (the counting key) |
| 5 | Self-hosted, until a trustworthy client address exists, a client chooses the network address its entries show | D-5 | Stories 2.21 and 2.22 |
| 6 | An administrator recovery code nobody tries is never logged; the issue entry's time is the first attempt's | D-12 | Nothing later: post-proof-of-concept limit (the command cannot reach the installation) |
| 7 | Reads are not logged, so a copied session cookie used only to read leaves no trace (story 1.6's limit 8) | D-13 | Nothing later: post-proof-of-concept limit |
| 8 | The Person filter lists at most the Users read's first 2,000 accounts | D-9 | Nothing later: post-proof-of-concept limit |
| 9 | Activity shows no total number of entries | D-8 | Nothing later: post-proof-of-concept limit |
| 10 | Wrong current passwords in account checks and wrong set-up codes are not logged | D-2 | Nothing later: post-proof-of-concept limit (both are counted) |
| 11 | Expiries and sessions ended by the idle or 30-day limit leave no entry | D-2 | Nothing later: post-proof-of-concept limit |
| 12 | Actions taken before this story is built have no entries | D-1 | Nothing later (no installation is in real use before then) |
| 13 | The read route is untested with tokens | D-20 | Story 1.19 |
| 14 | The log is in no backup until Epic 8 | D-16 | Epic 8 (its criteria include it) |
| 15 | The export holds the whole filtered file in the browser's memory before saving | D-11 | Nothing later: post-proof-of-concept limit |
| 16 | Settings, token, reviewer-link, archive, backup and update events are not yet logged | D-20 | Stories 1.15, 1.17, 1.19, 4.10, 4.11, 6.16, Epic 8, Epic 9 (their criteria) |
| 17 | A log write that fails also fails the action it records | D-1 | Nothing later: by design (no change happens unlogged) |
| 18 | The 100,000-entry export is shown on a build that adds a seed route, with entries of one kind | D-17 | Nothing later: test limit |
