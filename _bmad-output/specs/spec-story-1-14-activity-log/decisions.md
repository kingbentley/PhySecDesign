# Story 1.14: decisions (ruled and frozen 2026-12-09)

**Decided (2026-12-09).** Every item is ruled as its option (a), as recommended. Seven are Kevin's own rulings, on the orchestrator's recommendation (he answered "A" to "Accept option (a) on all seven, or discuss some first?"): D-3, D-4, D-5, D-11, D-12, D-13 and D-17. The other thirteen (D-1, D-2, D-6 to D-10, D-14 to D-16, D-18 to D-20) are "Claude, accepted on Kevin's instruction, 2026-12-09": the orchestrator's rulings, not Kevin's item by item, and Kevin may overrule any. The twenty-two limits at the end are accepted with the rulings. The spec was frozen on these rulings on 2026-12-09. Rejected options are kept for the record; the ruled one is marked **Ruled**. "Whose" says who ruled; "Security" marks items that set security behaviour. Earlier stories' decisions are "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `f51009d` (`develop`, story 1.13 closed), read on 2026-12-09 (`brownfield.md`). Placeholders only: no password, code, secret, key, cookie value or token appears in this folder. The spec review's accepted findings are applied, as `review-spec.md` records (three lenses, 66 findings and 4 minor notes).

Two words are kept apart throughout. **Address** alone, in the criteria's quoted "unknown address" (CA-32), means the **email address** typed at sign-in. A machine's address is always the **network address**.

## All decisions at a glance

| D | Question | Ruled (option (a)) | Whose | Touches |
|---|---|---|---|---|
| D-1 | The record and when it is written | One append-only table `activity_log` (and D-4's child table) in the installation object; each entry written by one module in the same synchronous step and transaction as the change it records, so a refused change leaves none and a failed write fails the change | Claude (ruled (a), 2026-12-09), Security | AD-17, standing rules 1, 8 |
| D-2 | Which actions write which entries | The catalogue in `wording.md`: every event the criteria list, plus an administrator's rename, a person's own name change, a reset link's use and an invitation's projects; one entry per action, its consequences named in its detail as they happened; no-ops, expiries, idle ends, account checks, reads and attempts before set-up write none | Claude (ruled (a), 2026-12-09) | criteria 2–6; FR-70, FR-71 |
| D-3 | What a failed sign-in is, and where it is written | A wrong password, an unknown email, a deactivated account, a wrong second-step code or recovery code, and an attempt refused by a wait; each written in the step that decides it, a wait refusal in its own step after the refused one rolls back | **Kevin's** (Kevin, 2026-12-09, (a)), Security | CA-32; story 1.3's D-2, D-5 |
| D-4 | One entry per network address per minute (CA-56) beside "no function edits an entry" | One open entry per network address and event a minute, naming up to 20 accounts tried; an installation-wide cap of 100 new failure entries a minute, then one overflow entry; the count rises only during the entry's own minute | **Kevin's** (Kevin, 2026-12-09, (a)), Security | CA-56, criteria 12, 14 |
| D-5 | Which network address is kept, and on which entries | The counting key (IPv4 whole, IPv6 by its /64, "Network address not known") on failures, sign-ins, set-up, accepted invitations, reset link uses and the administrator recovery code's use; kept for the life of the installation | **Kevin's** (Kevin, 2026-12-09, (a)), privacy | CA-32, FR-71; story 1.3's D-11 |
| D-6 | Who an entry names | The actor (an account with its name and email at the time and `via`; the host; the holder of a reset link or administrator recovery code; or a network address) and the account and project acted on; an administrator route always names the account acted on | Claude (ruled (a), 2026-12-09) | FR-69, FR-74; AD-22's actor |
| D-7 | Kinds, filter groups and marks | 31 kinds in 7 groups; two marks, "Failed" and "Administrative change", each an icon and a label | Claude (ruled (a), 2026-12-09) | criteria 9, 10; standing rule 3 |
| D-8 | Reading the log | One administrator-only GET route, filtered by person, group and first time, newest first, paged by a cursor, at most 500 an answer; tolerant of kinds it does not know; no route changes an entry | Claude (ruled (a), 2026-12-09), Security | criteria 10, 12, 13 |
| D-9 | The Activity page | `/administration/activity`, third in the left-hand list; filters above a table of Time, Who, What and Detail; 100 entries, then "Show older entries" | Claude (ruled (a), 2026-12-09) | UX S-36, criterion 1 |
| D-10 | Where the words for an entry live | `shared/activity.ts` turns an entry into its Who, What and Detail text, used by the page and the export alike | Claude (ruled (a), 2026-12-09) | standing rule 6 |
| D-11 | The CSV export | Built in the browser from the read route, 500 entries a request, the filters applied when it starts; UTF-8 with a byte-order mark, RFC 4180; a cell beginning `=`, `+`, `-`, `@`, a tab or a carriage return gets an apostrophe | **Kevin's** (Kevin, 2026-12-09, (a)) (extends CA-56), Security | CA-31, CA-56 |
| D-12 | The administrator recovery code's entries | Issue recorded from the host when the installation first sees a new code; use recorded with the network address; wrong codes and waits recorded as D-4's failures | **Kevin's** (Kevin, 2026-12-09, (a)), Security | criterion 6; story 1.13's D-17, limit 10 |
| D-13 | Reads by network address (story 1.6's finding 28) | Not logged; the deferred entry is closed with the reason and story 1.6's limit 8 stands | **Kevin's** (Kevin, 2026-12-09, (a)), Security | story 1.6's D-4 |
| D-14 | Showing that no function edits or removes an entry | A source sweep over every source file (only `activityLog.ts` names the tables; one insert each, D-4's bounded updates, no delete, upsert or replace) and a route sweep over the production routes | Claude (ruled (a), 2026-12-09) | criterion 12 |
| D-15 | Showing that no entry holds a secret | A server test runs every flow, then searches every stored column of the log for every secret, its stored forms and every secret-bearing value in the other tables | Claude (ruled (a), 2026-12-09), Security | criterion 11 |
| D-16 | Old entries, restore and backup | Nothing removes an entry; an entry dated five years back is listed and exported through the route; a revision restore leaves the log unchanged, handed to story 4.2 as a test | Claude (ruled (a), 2026-12-09) | criteria 16, 18; standing rule 9 |
| D-17 | The deployed 100,000-entry export | A throwaway Worker built with a seed route only an acceptance build contains; 100,000 entries seeded, then exported through the real page in Chromium; one run, from Kevin's workstation, with his go-ahead | **Kevin's** (Kevin, 2026-12-09, (a)) | criterion 17 |
| D-18 | Browser tests | Real actions make the entries; refusals mocked; the download checked in both projects; axe on the page | Claude (ruled (a), 2026-12-09) | standing rule 15 |
| D-19 | Times | The page: assembled from `en-GB` parts in the viewer's time zone, with seconds; the export: ISO 8601 in UTC | Claude (ruled (a), 2026-12-09) | story 1.10's wording |
| D-20 | Hand-offs | Dated lines for story 1.19 (the read route with tokens) and story 4.2 (its restore leaves the log unchanged), and updates on the entries this story takes | Claude (ruled (a), 2026-12-09) | stories 1.19, 4.2 |

## Decisions

1. **D-1 The record and when it is written** (Orchestrator; Security; AD-17). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
   - (a) **Ruled.** New tables in the installation object, created if absent under data format 1 (standing rule 8: new tables only, so no installation is re-created):
     - `activity_log`: `id` (INTEGER PRIMARY KEY, insertion order), `at` (ms), `last_at` (ms; equal to `at` except on D-4's entries), `kind` (D-7), `group_name` (D-7), `actor_kind` (`account`, `host`, `link_holder`, `code_holder`, `network`; D-6), `actor_id`, `actor_name`, `actor_email`, `actor_via` (JSON text or null, `viaText`; story 1.19 fills it), `subject_id`, `subject_name`, `subject_email`, `project_id`, `project_name`, `network_address`, `count` (1 except on D-4's entries), `failure_key` (D-4's key; null on every other entry), `detail` (JSON, validated by the kind's schema in `shared/activity.ts`).
     - `activity_failure_accounts` (D-4): `entry_id`, `account_id`, `name`, `email` (each at the time), `count`; at most 20 rows an entry.
     - Indexes: `activity_log (at, id)`, `(actor_id, at, id)`, `(subject_id, at, id)`, `(group_name, at, id)`, `(failure_key, at)`; `activity_failure_accounts (account_id, entry_id)`, `(entry_id)`.
     - One module, `server/installation/activityLog.ts`, owns both tables: `append(entry, at)`, D-4's `recordFailure(...)`, and `read(filters, cursor, limit)`. Every other store calls it; none writes, reads or names the tables itself (D-14).
     - Each entry is appended inside the step that makes the change, in the same `transactionSync`, with that step's deciding clock; `acceptInvitation` and `AdminRecoveryStore.attempt`, which have no separate deciding clock, use their `now`. A change refused or rolled back leaves no entry (the one exception is D-3's and D-12's wait refusal, written in its own step). An append that throws rolls back the change, so no change happens unlogged.
     - `detail` holds only the fields its kind's schema allows (names, emails, roles, project names, counts, times, network address keys, fixed choices and flags), each bounded by the limits the inputs already have (a name at most 200 characters, an email at most 320, at most 200 projects of at most 120 characters); `append` parses it and throws on anything else, so a request's free text cannot reach the log.
     - Pros: atomic with the change; one writer to audit; the shape carries `via` for story 1.19 and a kind list later stories extend without a shape change.
     - Cons: a log write failing stops the action it records (limit 17); one row per event for life.
     - Ruled knowingly: the fail-closed write (limit 17) was accepted with D-4's installation cap as its guard, so a flood cannot fill the store and so block every action.
   - (b) Append after the change, in a second step. Pros: the change succeeds even if the log write fails. Cons: an action can happen unlogged; two steps break the one-step rule every store follows.
   - (c) Free-text entries. Cons: wording frozen into stored rows; secrets could reach a row through text.

2. **D-2 Which actions write which entries** (Orchestrator; criteria 2–6; FR-70, FR-71). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
   - (a) **Ruled.** `wording.md`'s catalogue maps each kind to the operation that writes it and the build spec that adds it. Beyond the criteria's list it records: an administrator's rename of a person (an FR-70 control; story 1.10's D-13 hand-off), a person's own name change (a name changes how every later entry reads), a reset link's use (story 1.11's D-26 hand-off), an invitation's projects in its issue entry and the memberships its acceptance adds in the acceptance entry (story 1.10's D-13 hand-off).
     - One entry per action. Consequences are named in its detail, not written as entries of their own, and only as they happened: the detail carries flags or counts read in the step (sessions ended, reset links cancelled, invitations and links the account sent cancelled, an earlier invitation to the same email replaced, two-step verification on before a recovery), and `describeEntry` words only those that are true.
     - No-ops write no entry: each operation's no-op is the state it already holds (the same role, name, email, active state or requirement); `changeRole` gains an explicit same-role check before its write, as the others have. Sign out everywhere (an administrator's) and sign out everywhere else are logged even when no session was live, as a request made, with "No session was live." or "No other session was live." in the detail.
     - No entry for: an invitation, reset link, administrator recovery code or session expiring, or a session ending by the idle or 30-day limit (no person acted); wrong passwords in account checks (password change, turning two-step off, renewing codes; counted by story 1.5's account checks); wrong set-up codes, and sign-in attempts while set-up is open (no administrator exists to read them, and the stand-in path must not fill the log before one does); reads (D-13); a two-step set-up started but not confirmed.
     - Pros: every FR-70 control and every hand-off is covered once; the permanent record never states a consequence that did not happen.
     - Cons: implicit consequences are not separately filterable.
   - (b) A separate entry for each consequence. Cons: one click writes many entries.
   - (c) Only the events the criteria name. Cons: leaves story 1.10's and 1.11's hand-offs unmet.

3. **D-3 What a failed sign-in is, and where it is written** (**Kevin's**: a reading of CA-32 and of story 1.3's counting; Security). (Kevin, 2026-12-09; option (a))
   - (a) **Ruled.**
     - A failed sign-in is: a wrong password on an active account; an email that matches no account; an email of a deactivated account; a wrong two-step code or wrong recovery code at the second step; an attempt (first or second step) refused because a wait applies (`signin_wait`).
     - Reason precedence, one reason per attempt: a wait found before anything is checked → `wait`; otherwise, at the first step, `unknown_address`, `deactivated` or `wrong_password`; at the second step, `wrong_code` or `wrong_recovery_code`, even when that failure itself starts a wait.
     - Not a failed sign-in: `signin_busy` before counting, `invalid_input`, `origin_refused`, `second_step_expired`, `deployment_key_mismatch`, an account changed between the two calls (its own change is logged).
     - Where: an unknown email and a deactivated account in `SignInStore.attempt`'s step (the outcome is certain there), so they are logged even if that request later answers busy; a wrong password on an active account in `complete`'s step, in a `transactionSync` before `signin_failed` is thrown; second-step failures in `secondStep`'s step (its refusals are returned from inside the transaction, so they commit). A wait refusal at the first step is thrown inside `attempt`'s transaction (`countAttempt`, `signInStore.ts` 803), which rolls back anything written there, so `attempt` catches that refusal, writes the wait failure in its own `transactionSync`, and throws it again; the administrator recovery code's wait is handled the same way (D-12).
     - A deactivated account matches an account: its failure names it. Only an email matching no account reads "Unknown address", and the text entered is never stored, nor its hash or key (CA-32).
     - Pros: every failure that reaches a decision is recorded, the waits that show a guessing run included; a deactivated account being tried is visible.
     - Cons: an attempt counted but never completed on an active account leaves no entry (limit 1); a correct password on a two-step account whose second step never comes leaves no entry (limit 20); the stand-in path writes its row in `attempt` and the active path in `complete` (limit 21).
   - (b) Record only `signin_failed` completions. Cons: a deactivated account reads as "unknown address"; waits invisible.
   - (c) Record at the attempt for every case, and the outcome later. Cons: two entries per sign-in.

4. **D-4 One entry per network address per minute, beside "no function edits an entry"** (**Kevin's**: a reading of criteria 12 and 14 against CA-56; Security). (Kevin, 2026-12-09; option (a))
   - (a) **Ruled.**
     - `recordFailure` keys a failure by `failure_key` = event (`signin` or `admin_recovery`) + network address key, nothing else, so criterion 14 holds as written: failed sign-ins from one network address within one minute are one entry. The two events are apart because a wrong administrator recovery code is not a sign-in.
     - If the newest entry with that key was first written less than 60 seconds before the deciding time, one statement raises its `count` by one, sets `last_at` to the larger of its `last_at` and the deciding time, and raises the reason's count in its detail; one more statement raises (or adds, while fewer than 20 exist) the matched account's row in `activity_failure_accounts`. Otherwise a new entry is appended with `count` 1. Both updates target the one row by `id`. An entry is open only during its first minute; after it nothing changes it.
     - The entry names, in its child rows, up to 20 accounts tried (name and email at the time, with a count each); failures beyond 20 accounts, and failures whose email matched none, are counted in the detail as "other accounts" and "unknown addresses". The Person filter finds an entry through these rows (D-8).
     - Installation cap: at most 100 new failure entries are started a minute across the installation; a failure that would start the 101st raises one overflow entry for that minute instead (`failure_key` = event + `many`, Who "Many network addresses", no network address), so a client changing its network address per request (many IPv6 /64s, or a self-hosted client setting its header) cannot grow the log beyond about 101 entries a minute.
     - Criterion 12 is read as: no page or server function edits an entry's content or removes it; a failure entry's count, last time, reason counts and account rows grow only during its own minute. The page's lead says so (`wording.md`), and an export taken inside that minute can hold a count that later rises.
     - Pros: criterion 14 literally; a bounded log under any flood; the accounts tried stay findable by person.
     - Cons: a reader may see a count rise during its minute; individual times inside the minute are lost (limit 2); beyond 20 accounts in a minute from one network address, the rest are counted, not named.
   - (b) Key by network address, account and reason. Cons: one network address with a list of emails writes one entry per account and reason each minute, against CA-56's aim.
   - (c) Count failures in a separate counting table and write the entry once, when the minute ends. Pros: an entry never changes after it is written. Cons: up to a minute's delay or an alarm; failures pending at an object reset are lost.

5. **D-5 Which network address is kept, and on which entries** (**Kevin's**: privacy, kept for life; CA-32). (Kevin, 2026-12-09; option (a))
   - (a) **Ruled.** The counting key the waits already use (`clientAddressKey`): an IPv4 address whole, an IPv6 address as its /64 prefix, an IPv4-mapped address as IPv4; the key `unknown` (no client-address header) is stored as such and shown as "Network address not known" everywhere (story 1.3's D-11; the deferred entry on the unknown bucket). Recorded on: D-4's failures, successful sign-ins (first step or second), set-up's completion, accepted invitations, a reset link's use, and the administrator recovery code's use: the entries made without a session, or that create one. The handlers of set-up, the sign-in completion, invitation acceptance, the reset link's use and the recovery use add `address: clientAddressKey(request)` to their object inputs.
     - Pros: one value groups and shows (D-4); a sign-in's or a link's use's network address is what an administrator checks after a failure run.
     - Cons: addresses kept for the life of the installation (FR-71 sets no retention); an IPv6 host is not identified within its /64 (limit 4); self-hosted, until stories 2.21 and 2.22, a client chooses the network address its entries show (limit 5; D-4's cap bounds the growth).
   - (b) The full canonical address. Cons: more personal data kept for life; the key and the shown value differ.
   - (c) Failed sign-ins only. Cons: a successful sign-in or link use after a failure run cannot be matched to it.

6. **D-6 Who an entry names** (Orchestrator; FR-69, FR-74, AD-22's actor). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
   - (a) **Ruled.**
     - Actor: `account` (the gate's actor for a signed-in action, with name, email and `via` at the time; for sign-in, set-up and an accepted invitation, the account itself); `host` (the administrator recovery code's issue, D-12); `link_holder` (a reset link's use: the holder is not known to be the account's owner); `code_holder` (the administrator recovery code's use); `network` (D-4's failures: the network address acts; the accounts tried are named in the entry's child rows, never as its actor).
     - Subject: the account acted on, with its name and email at the time. A person's own change made on their own pages (My account, sign-out) has no subject. A change made through an administrator route always names its subject, even when the administrator acts on their own account.
     - Project: id and name at the time, on project and membership entries.
     - Pros: names stay as they were (FR-74 "the owner's name at that time"); a guessing run never shows its victim as the one who acted; a leaked link's use is not shown as the owner acting.
     - Cons: an account's later name is not shown on its old entries (by design).
   - (b) Store ids only and show today's names. Cons: rewrites history.

7. **D-7 Kinds, filter groups and marks** (Orchestrator; criteria 9, 10; standing rule 3). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
   - (a) **Ruled.** The 31 kinds of `wording.md`, each in one of 7 groups the Kind filter offers: Sign-ins and sign-outs (4); Failed sign-ins (1); Passwords and two-step verification (8); Invitations and reset links (5); Accounts and roles (6); Projects and members (4); Administrator recovery (3, wrong codes included, so a guessing run against recovery shows beside its use). Two marks, each an icon, a label and a colour (status language): **Failed** (`signin_failed`, `admin_recovery_failed`) and **Administrative change** (every entry made through an administrator-only route, which `append` records as the detail flag `viaAdministration`; set-up's completion; the administrator recovery code's issue and use). Project creation is marked while its route is administrator-only (story 1.15 may open it to standard users; the flag follows the route).
     - Pros: groups an administrator thinks in; the mark follows the route, not a guess from the kind.
     - Cons: no filter by single kind (a group holds at most eight kinds).
   - (b) Filter by each of the 31 kinds. Cons: a long list on a phone.

8. **D-8 Reading the log** (Orchestrator; Security; criteria 10, 12, 13). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
   - (a) **Ruled.** Route `activity`: GET `/api/v1/activity`, class `administratorOnly`, not counted as use. Input (query string): `person` (account id), `group` (one of D-7's), `from`, `to` (ISO 8601 instants; `from` inclusive, `to` exclusive; `from` not before `to` is `invalid_input` field `to`), `before` (the cursor), `limit` (1 to 500, default 100). Reply: `entries` newest first by `at`, then `id`, each as `shared/activity.ts` declares, with its account rows for a failure entry; and `next`, the cursor after the last entry, or null.
     - The time filter matches an entry's first time (`at`) only; a failure entry whose minute crosses `to` is shown in the earlier range.
     - The read asks for `limit + 1` rows and answers `next` only when the extra row exists, so a page never ends with an empty older page. The cursor is `‹at›.‹id›`; an answer reads only rows strictly older, so new entries never shift a page.
     - The person filter is a `UNION ALL` of three range scans (actor, subject, a failure entry's account rows), each ordered by `(at, id)` and limited to `limit + 1`, merged, de-duplicated by `id` and cut, so it stays an index read on a large log.
     - An entry whose kind or detail the running version does not know (a later version's, after an update is rolled back, AD-20) is answered with kind `unknown` and no detail, and shown as "Recorded by a later version of the software."; it never fails the page.
     - The operation `activityRead` is gated by the route's class in one step (`gatedWithoutProject`), writes nothing, and is retried once after a bare reset. No route creates, changes or removes an entry (D-14). A standard user's call answers `administrator_only` (criterion 13).
     - Pros: one route serves the page, its filters and the export; keyset paging stays fast at 100,000 entries.
     - Cons: no total count is shown (limit 9).
   - (b) Offset paging with a total. Cons: slower and shifting under new entries.

9. **D-9 The Activity page** (Orchestrator; UX S-36, 17.4). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
   - (a) **Ruled.** `/administration/activity`: the left-hand list becomes Users, Projects, Activity.
     - Filters: Person (the Users read's accounts, "Everyone" first, at most its 2,000, limit 8; if the Users read fails or is refused, only "Everyone", with a line, and the table still loads), Kind (D-7's groups, "All kinds" first), From and To (date fields in the viewer's time zone: From is the start of its day; To is the start of the following day, exclusive; both made by calendar arithmetic, `new Date(y, m, d)` and `new Date(y, m, d + 1)`, never by adding 24 hours, so daylight-saving days are whole), Apply filters and Clear filters.
     - A table of Time, Who, What and Detail, newest first, 100 entries, then "Show older entries". Apply and Clear reset the rows and the cursor; every read carries a sequence number and an answer that is not the latest is dropped, so a stale answer never replaces or extends the table.
     - The marks (D-7) sit in the What cell. On a phone the table scrolls sideways, as the Users table does. A standard user reaching the address sees story 1.10's administrator-only text.
     - Pros: S-36 as drawn in words; filters apply on a button.
     - Cons: a person beyond the first 2,000 accounts cannot be picked (limit 8).
   - (b) Filters applied on every change. Cons: a read per change, racing answers.

10. **D-10 Where the words for an entry live** (Orchestrator; standing rule 6). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
    - (a) **Ruled.** `shared/activity.ts` declares the kinds, groups, failure reasons, marks and each kind's detail schema, and `describeEntry(entry, formatTime)` answers `{ who, what, detail }` with `wording.md`'s text, times formatted by the caller's function (D-19). The page and the export both use it.
    - (b) Words in the page and again in the export. Cons: two copies drift.

11. **D-11 The CSV export** (**Kevin's**: extends CA-56's guard; Security; CA-31). (Kevin, 2026-12-09; option (a))
    - (a) **Ruled.** "Export CSV" takes the filters applied when it starts (a later Apply does not change a running export), reads through the read route, 500 entries a request, cursor after cursor, then saves `activity-log-‹YYYY-MM-DD›.csv` (the viewer's date). Export is disabled while one runs; Cancel, and leaving the section, abort the running request; an abort reads as cancelled, never as a failure.
      - Columns: Time (UTC), Last time (UTC), Who, Via, What, Detail, Account, Account's email, Project, Network address, Count, Marks. A failure entry's Account and Account's email cells list its named accounts, separated by "; ".
      - UTF-8 with a byte-order mark, CRLF line ends, RFC 4180 quoting.
      - Formula guard, applied before quoting: a cell whose text begins with `=`, `+`, `-`, `@`, a tab or a carriage return is prefixed with an apostrophe. CA-56 names the first four; the other two are OWASP's.
      - Pros: the same read and filters as the table; the work is spread over small requests.
      - Cons: the browser holds the whole file before saving (limit 15); a spreadsheet set to split on `;` can still start a cell mid-value (limit 19).
    - (b) The Worker streams the CSV in one response. Cons: one long request against Worker time limits; a second path for the same text.
    - (c) CA-56's four characters only. Cons: tab and carriage return still trigger formulas in some spreadsheets.

12. **D-12 The administrator recovery code's entries** (**Kevin's**: security, extends criterion 6; story 1.13's D-17). (Kevin, 2026-12-09; option (a))
    - (a) **Ruled.**
      - Issue: written in `AdminRecoveryStore.attempt`'s new-code `transactionSync` when a never-seen code becomes current: actor `host`, subject the active administrator the secret's email names, or, when none, that email alone (it comes from the operator, not from a request); detail its expiry. A code nobody tries is never logged (limit 6). A code recorded as replaced writes no issue entry.
      - Use: written in `use`'s step: actor `code_holder`, subject the recovered account, the network address, and the effects as they happened (two-step verification reset only when it was on).
      - Failures: an unmatched attempt that is counted, and an attempt refused by `admin_recovery_wait`, go through `recordFailure` (D-4, event `admin_recovery`, reasons `wrong_code` and `wait`), group Administrator recovery, mark Failed. The wait is written in its own step, as D-3's. A wrong code names no account.
      - Pros: whoever controls the Cloudflare account can no longer take over an administrator without a trace (story 1.13's limit 10); a guessing run against recovery is visible.
      - Cons: the issue's time is the first attempt's, not the command's; failures are an event the criteria do not list.
    - (b) Issue and use only. Cons: guessing against recovery is invisible.

13. **D-13 Reads by network address** (story 1.6's finding 28; **Kevin's**: security; story 1.6's D-4). (Kevin, 2026-12-09; option (a))
    - (a) **Ruled.** Not logged. GETs write nothing by design (story 1.3's D-4 amended); logging reads would write on every page load, grow the log with ordinary use and break the rule that a read is safe to retry. The deferred entry is closed with this reason; story 1.6's limit 8 stands as a post-proof-of-concept limit (limit 7).
    - (b) Log each signed-in GET's network address when it differs from the session's last. Cons: writes on reads; still misses a reader on the same network address.

14. **D-14 Showing that no function edits or removes an entry** (Orchestrator; criterion 12). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
    - (a) **Ruled.** `tests/activity-append-only-sweep.test.mjs` reads every source file under `server/`, `shared/`, `src/`, `scripts/` and `deploy/` (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`): the tables' names, and the constants that hold them, appear only in `activityLog.ts`, which exports neither; that file holds, per table, exactly one `INSERT` (with no `ON CONFLICT`, `OR REPLACE` or `REPLACE`), D-4's `UPDATE`s only (each targeting one `id` and requiring `at` within the last minute), and no `DELETE`, `DROP` or `ALTER`. `server-tests/activity-routes.test.ts` sweeps the production `ROUTES`: the only route whose path starts `/api/v1/activity` is the GET read. Spec 6's seed route lives under `/api/v1/acceptance/`, in a list built only when its constant is on (D-17), which the production `ROUTES` never holds. A store test shows a closed entry unchanged by a later failure.
    - (b) A database trigger refusing updates and deletes. Cons: D-4's raise needs an exception; triggers are new here.

15. **D-15 Showing that no entry holds a secret** (Orchestrator; Security; criterion 11). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
    - (a) **Ruled.** `server-tests/activity-secrets.test.ts` runs, through the routes: set-up with its code; a sign-in; a failed sign-in with another password; a failed sign-in with an unknown email; two-step set-up, a sign-in with a code and one with a recovery code, then renewing codes; an invitation issued and accepted; a reset link issued and used; a password change; a wrong administrator recovery code and a use. It collects every secret used (passwords, the unknown email entered, set-up code, invitation and reset secrets and their links, session, pending and marker cookies, two-step secret and codes, recovery codes in entered and normalised form, the administrator recovery code, the deployment key), the SHA-256 hex of each and of each normalised form, the unknown email's HMAC key, and every value of every secret-bearing column in the installation's other tables (password hashes and salts, session and ticket hashes, pending rows, two-step ciphertexts and recovery-code hashes, the administrator recovery fingerprints). It reads every text column of every row of both log tables directly from storage and fails if any contains any of them, or a password's first 12 characters. Six-digit codes are matched only as whole tokens in text columns, so a time never matches by chance.
    - (b) A schema-only argument. Cons: the criterion asks for the search.

16. **D-16 Old entries, restore and backup** (Orchestrator; criteria 16, 18; standing rule 9). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
    - (a) **Ruled.** No code removes an entry: the log is outside every `prune` (D-14's sweep). A server test writes an entry dated five years before now through `activityLog.ts`'s `append` in the object (`runInDurableObject`, test only) and reads it back through the route with no filter and with `from` five years and a day back; spec 5's export test runs `exportActivity` against that route and finds the entry in the file. Restore: the log is an installation record; a revision restore leaves it unchanged. No revision restore exists yet: story 4.2 builds one, and a dated line asks it to test that the log is unchanged by it. Epic 8 already includes the log in the installation's backups (epics line 3734).
    - (b) A test-build route to write dated entries. Cons: a route for one test.

17. **D-17 The deployed 100,000-entry export** (**Kevin's**: uses the Cloudflare test account; criterion 17). (Kevin, 2026-12-09; option (a))
    - (a) **Ruled.** Spec 6, run only with Kevin's go-ahead at the time, from his workstation, on the "PhySec Site Studio" test account, on a throwaway Worker deleted afterwards:
      - The build: `npm run build` with `SITE_STUDIO_ACTIVITY_SEED=1`, which sets a new define `__SITE_STUDIO_ACTIVITY_SEED__` to true; only then does the build contain one route, `activitySeed` (POST `/api/v1/acceptance/activity-seed`, `administratorOnly`; its `accountId` is the page binding that class requires, so it is always the signed-in administrator), that appends up to 1,000 `name_changed` entries of that administrator per call. Every other build, the server tests' included, defines it false; the seed's own server test builds with it on. A unit test checks, as `tests/route-class-build.test.mjs` does for the test routes, that the constant is false without the variable and that the seed's declarations sit behind it.
      - The run (`deploy/acceptance/activity-export.mjs`): deploy with the deploy command, complete set-up through the API, read the log's size, seed 100,000 entries in 100 calls (never retried: a call that fails stops the run), then open the real Activity page in Playwright Chromium, press Export CSV, wait for the download, and check it has a header and the starting size plus 100,000 rows. Pass: the download completes within 15 minutes. One run; the record keeps counts and times only. In a `finally`, and on an interrupt, the Worker is deleted and its absence checked; a failed delete is recorded as "Worker left deployed", exits non-zero and prints the manual step; the script then rebuilds without the variable, so no seed build is left in `dist/`.
      - Pros: shows the real page and route exporting 100,000 entries on Cloudflare; seeding takes 100 requests.
      - Cons: a build variant exists for this check (limit 18); the seeded entries are of one kind.
    - (b) Make 100,000 real entries. Cons: 100,000 requests and their time and cost on the test account.
    - (c) Measure a smaller export and extrapolate. Cons: does not meet the criterion.

18. **D-18 Browser tests** (Orchestrator; standing rule 15). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
    - (a) **Ruled.** `browser-tests/activity.spec.mjs`, in desktop Chromium and WebKit iPhone: an administrator's real actions appear newest first with Time, Who, What and Detail; the marks show; each filter narrows the table; Clear filters restores it; Show older entries loads more (mocked pages); a standard user at the address sees the administrator-only text; read failures and `invalid_input` show their messages (mocked); Export CSV downloads a file matching the table, with a cell beginning `=` guarded. Axe on the page with entries and with an export running. `administration.spec.mjs`'s list check (line 190) gains the third item.
    - (b) Mock every read. Cons: never shows a real entry reaching the page.

19. **D-19 Times** (Orchestrator; story 1.10's wording). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
    - (a) **Ruled.** The page: assembled from `Intl.DateTimeFormat('en-GB', …).formatToParts` in the viewer's time zone as "‹day› ‹month name› ‹year›, ‹HH›:‹mm›:‹ss›" (for example "9 December 2026, 14:03:22"), never from `format`, whose separator differs between engines (as `invitationRules.js` and `membersClient.js` already avoid). The export: ISO 8601 in UTC with seconds (`2026-12-09T14:03:22Z`).
    - (b) Local time in the export. Cons: the file depends on who exported it.

20. **D-20 Hand-offs** (Orchestrator; stories 1.19, 4.2). (Claude, accepted on Kevin's instruction, 2026-12-09; option (a))
    - (a) **Ruled.** In `deferred-work.md` (written as draft lines with the draft and ruled at the freeze, `deferred-intake.md`):
      - story 1.19: the `activity` route refuses every token, an administrator's included (standing rule 2); token entries, "via agent" and the "Agent actions" filter are already its criteria, and D-1's `actor_via` column is ready for them;
      - story 4.2: its revision restore leaves `activity_log` and `activity_failure_accounts` unchanged, with a test (standing rule 9; criterion 18);
      - updates on the entries this story takes.
      - Later stories add their own events through `activityLog.ts` and new kinds in `shared/activity.ts`, as epics' Notes line says.

## Limits recorded (accepted with the rulings, 2026-12-09)

| # | Limit | Decision | Fixed by |
|---|---|---|---|
| 1 | A sign-in attempt counted but never completed on an active account (queue full after counting, client gone, ticket expired before the completion, object reset between the calls) leaves no failed sign-in entry | D-3 | Nothing later: post-proof-of-concept limit (the count is still raised) |
| 2 | Failed sign-ins from one network address within a minute are one entry: only the first and last times are kept | D-4 | Nothing later: by design (CA-56) |
| 3 | A flood from many network addresses still adds up to about 101 failure entries a minute | D-4 | Nothing later: post-proof-of-concept limit (Cloudflare rate rules) |
| 4 | IPv6 failures are shown by their /64 prefix, not the single host | D-5 | Nothing later: by design (the counting key) |
| 5 | Self-hosted, until a trustworthy client address exists, a client chooses the network address its entries show | D-5 | Stories 2.21 and 2.22 |
| 6 | An administrator recovery code nobody tries is never logged; the issue entry's time is the first attempt's | D-12 | Nothing later: post-proof-of-concept limit (the command cannot reach the installation) |
| 7 | Reads are not logged, so a copied session cookie used only to read leaves no trace (story 1.6's limit 8) | D-13 | Nothing later: post-proof-of-concept limit |
| 8 | The Person filter lists at most the Users read's first 2,000 accounts | D-9 | Nothing later: post-proof-of-concept limit |
| 9 | Activity shows no total number of entries | D-8 | Nothing later: post-proof-of-concept limit |
| 10 | Wrong current passwords in account checks, wrong set-up codes and sign-in attempts while set-up is open are not logged | D-2 | Nothing later: post-proof-of-concept limit (all are counted) |
| 11 | Expiries and sessions ended by the idle or 30-day limit leave no entry | D-2 | Nothing later: post-proof-of-concept limit |
| 12 | Actions taken before this story is built have no entries | D-1 | Nothing later (no installation is in real use before then) |
| 13 | The read route is untested with tokens | D-20 | Story 1.19 |
| 14 | The log is in no backup until Epic 8 | D-16 | Epic 8 (its criteria include it) |
| 15 | The export holds the whole filtered file in the browser's memory before saving | D-11 | Nothing later: post-proof-of-concept limit |
| 16 | Settings, token, reviewer-link, archive, backup and update events are not yet logged | D-20 | Stories 1.15, 1.17, 1.19, 4.10, 4.11, 6.16, Epic 8, Epic 9 (their criteria) |
| 17 | A log write that fails also fails the action it records | D-1 | Nothing later: by design (no change happens unlogged) |
| 18 | The 100,000-entry export is shown on a build that adds a seed route, with entries of one kind | D-17 | Nothing later: test limit |
| 19 | A spreadsheet that splits a comma file on `;` can start a cell in the middle of a value, past the formula guard | D-11 | Nothing later: post-proof-of-concept limit |
| 20 | A correct password on a two-step account whose second step never comes leaves no entry, so a stolen password without the second factor is invisible | D-3 | Nothing later: post-proof-of-concept limit |
| 21 | An unknown email's failure is written in the attempt and an active account's in the completion: a one-insert difference in where the work falls within the request | D-3 | Nothing later: post-proof-of-concept limit (both requests do the same work in total) |
| 22 | A revision restore's effect on the log is shown only when story 4.2 builds one | D-16 | Story 4.2 |
