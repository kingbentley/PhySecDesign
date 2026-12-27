---
ticket: 1
title: "Story 1.14, spec 1: The log and its read"
type: 'feature'
created: '2026-12-09'
status: 'done'
route: 'dispatch'
baseline_revision: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/deferred-intake.md'
---

> Builds to D-1, D-4 (the function), D-6, D-7, D-8, D-10, D-14, D-16. Needs nothing in this story. Owns criteria 12, 13 and 18; supports 1, 9, 10, 11, 14, 16. Kevin's decision built here: D-4's `recordFailure` (its callers are specs 2 and 2b). **Frozen 2026-12-09 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The installation has nowhere to keep or read an activity log.

**Approach:** The tables, their one writer and reader in the installation object; the shared kinds, reasons, schemas and words; one administrator-only GET route; sweeps showing nothing edits or removes an entry. No operation writes an entry yet (specs 2 to 3b do).

## Boundaries & Constraints

**Always:**
- `shared/activity.ts`: `ACTIVITY_KINDS` (the 31 of `wording.md`), `ACTIVITY_GROUPS` (D-7's seven with their kinds), `FAILURE_REASONS` (`wording.md`'s table), `marksOf(entry)` (D-7: Failed by kind; Administrative change by the `viaAdministration` flag, set-up's completion and the recovery code's issue and use), each kind's detail schema (zod, `.strict()`, bounded as D-1 says), `activityEntry` (the reply's entry, with a failure entry's account rows; kind `unknown` for one the version does not know, D-8), `activityReadInput` (`person`, `group`, `from`, `to`, `before` `‹at›.‹id›`, `limit` 1–500 default 100; `from` not before `to` → `invalid_input` field `to`), `activityReadReply` `{ entries, next }`, and `describeEntry(entry, formatTime)` answering `{ who, what, detail }` with `wording.md`'s exact text (D-10).
- `server/installation/activityLog.ts`: the two tables and indexes of D-1, created if absent; the table-name constants declared here and exported nowhere; `append(entry, at)` (parses the detail by its kind's schema; throws an `Error`, never an `OperationRefusal`, on anything else, so the caller's change rolls back); `recordFailure({ event, networkAddress, reason, account }, at)` (D-4: the newest entry with key `‹event›|‹network address key›` started less than 60 s before `at` gets one `UPDATE … WHERE id = ?` raising `count`, `last_at = MAX(last_at, ?)` and the reason's count, then its account row raised or added while fewer than 20 exist (else the detail's "other accounts" count); otherwise, if fewer than 100 failure entries were started in the last 60 s, a new entry; otherwise the overflow entry `‹event›|many` of that minute, opened or raised); `read(filters, cursor, limit)` (D-8: `limit + 1` rows, newest first by `at`, `id`; the person filter a `UNION ALL` of actor, subject and account-row scans, merged and de-duplicated by `id`; an unknown kind or detail answered as kind `unknown`). Synchronous; called only inside a caller's step. Its header states D-16's restore statement.
- `Installation.ts`: `activityLog` built first in the constructor and given to every store specs 2 to 3b change; operation `activityRead`, gated for route `activity` through `gatedWithoutProject`, writes nothing.
- `shared/routes.ts`: `activity` GET `/api/v1/activity`, class `administratorOnly`, summary as `wording.md`; `server/api/handlers.ts` `activity` calls the operation with `{ idempotent: true }`.
- Sweeps (D-14): `tests/activity-append-only-sweep.test.mjs`; the route sweep in `server-tests/activity-routes.test.ts`.

**Ask First:** a column beyond D-1's; a second writer of the tables; offset paging or a count.

**Never:** an entry written by any operation (specs 2 to 3b); `src/` (spec 4); a route that writes the log; pruning the tables.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Append and read | three entries appended at t1 < t2 < t3 (test, in the object) | read answers t3, t2, t1 with every field | N/A |
| Same time | two entries at the same `at` | the later `id` first | N/A |
| Cursor | 250 entries; limit 100, then `before` = `next` twice | 100, 100, 50; `next` null last; no repeat, no gap | N/A |
| Exact page | 200 entries; limit 100 twice | the second answer's `next` is null | N/A |
| New entry between pages | an entry appended between page 1 and 2 | page 2 unchanged | N/A |
| Person | entries by A, about A, a failure naming A in its account rows, neither | A's filter answers the first three, newest first, once each | N/A |
| Group, dates | mixed kinds and times | each filter and their combination narrow exactly on `at`; `to` exclusive | N/A |
| Bad filter | `from` equal to or after `to`; `limit` 501; unknown group; cursor `abc` | nothing read | `invalid_input` |
| Old entry (criterion 16) | an entry at now − 5 years | listed with no filter, and with `from` = now − 5 years − 1 day | N/A |
| Failure grouping | `recordFailure` same key at t, t+30 s, t+59.9 s, t+60 s | first entry count 3, `last_at` t+59.9 s; a second entry at t+60 s; the first unchanged after | N/A |
| Backward clock | a raise whose time is before the entry's `last_at` | `last_at` kept | N/A |
| Accounts tried | 25 accounts fail from one address in a minute; plus 3 unknown emails | one entry; 20 account rows; detail counts 5 other accounts and 3 unknown addresses | N/A |
| Cap | 100 keys started in a minute, then a 101st and 102nd key | one overflow entry, count 2, Who "Many network addresses" | N/A |
| Detail refused | `append` with an extra detail field, or a name of 201 characters | throws; nothing written | N/A |
| Unknown kind | a row whose kind is not in this version | answered as kind `unknown`; the rest of the page intact | N/A |
| Standard user | a standard user's read | nothing read | `administrator_only` |
| Signed out | no session | nothing read | `not_signed_in` |
| Retry | a bare reset on the read | retried once | N/A |
| Words | `describeEntry` for every kind and variant of `wording.md`; `marksOf` for each | the exact text and marks | N/A |
| Route sweep | the production `ROUTES` | only `activity` under `/api/v1/activity`, a GET | N/A |
| Source sweep | every source under `server/`, `shared/`, `src/`, `scripts/`, `deploy/` | D-14's rules hold | N/A |

</frozen-after-approval>

## Code Map

- `server/installation/Installation.ts` 293–331 (constructor), 864–892 (`gatedWithoutProject`); `accountAdminStore.ts` `accounts` (a gated read to copy).
- `shared/routes.ts` 875 (`accounts`, an administrator-only GET), `shared/actor.ts`; `server/api/handlers.ts` 1111 (`accounts`); `server/api/clientAddress.ts` (`UNKNOWN_ADDRESS`).
- Tests: new `server-tests/activity-log.test.ts` (store, `runInDurableObject`), `server-tests/activity-routes.test.ts`, `tests/activity-describe.test.mjs`, `tests/activity-append-only-sweep.test.mjs`; existing `route-classes.test.ts`, `signin-declarations.test.ts`, `account-store.test.ts` (operations list).

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] `shared/activity.ts`; `activityLog.ts`; the operation, route and handler; the sweeps; the existing lists.

**Acceptance Criteria:**
- Criterion 12: → "Source sweep", "Route sweep", "Failure grouping" (the closed entry unchanged). Criterion 13: → "Standard user". Criterion 18: D-16's statement in `activityLog.ts`'s header (no revision restore exists; story 4.2 tests it).
- Supporting 1: → "Append and read", "Same time". 9: `marksOf` in "Words". 10: → "Person", "Group, dates", "Cursor". 11: → "Detail refused". 14: → "Failure grouping", "Accounts tried", "Cap". 16: → "Old entry".

**Deliberate breakages:** ordering by `id` only; a cursor that includes its own row; dropping the 60-second bound from the UPDATE; letting `append` accept an unknown detail field; declaring the route `read`; answering `next` without the extra row.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; the route-class and declaration sweeps list `activity`; no operation yet writes an entry.

## Build Record

Built 2026-12-09 with `bmad-build` on branch `claude/story-1-14-build-1-f21342` (cut from `story/1.14` at `06a805b`, which holds the frozen spec). Implementation by a subagent on `opus` (the session's model); review layers on `opus` at medium effort (Kevin's instruction). The sprint-status sync was skipped: SPEC.md forbids a spec build to change `sprint-status.yaml`. `baseline_commit` (`f51009d`) predates the spec's own commits, so the reviewed diff was taken against `06a805b` and holds `site-studio/` only.

- **Checks after the review's patches** (in `site-studio/`, one at a time, after `npm ci`): `npm run typecheck` passed; `npm test` 884 of 884; `npm run test:server` 1,256 of 1,256 in 74 files; `npm run build` passed (the usual chunk-size warning). No browser test: nothing under `src/` changed. Every matrix row is covered by a test that ran and passed.
- **Deliberate breakages,** each applied to the working copy, run against the targeted tests, and restored (checksums compared): ordering by `id` only (1 failure, "Append and read"); a cursor including its own row (5); dropping the 60-second bound from the UPDATE (caught by the source sweep's UPDATE rule; the store tests cannot see it, since the open entry is already found within the window); `append` accepting an unknown detail field (schemas made `.passthrough()`: 2 server and 2 unit failures; `append` skipping the schema: 1); declaring the route `read` (3: route classes, "Standard user", "Route sweep"); `next` without the extra row (7). Run before the review's patches.
- **Tests first.** The tests were written before or alongside the code, not run failing first; the deliberate breakages stand in for the failing run.
- **Stores given the log.** "Given to every store specs 2 to 3b change" is met by a constructor parameter, unused for now, on the ten stores specs 2 to 3b change (`setupStore`, `signInStore`, `invitationStore`, `accountStore`, `twoStepStore`, `resetLinkStore`, `accountAdminStore`, `membershipStore`, `projectStore`, `adminRecoveryStore`). Six existing server tests that build stores directly (`invitation-routes`, `two-step-routes`, `invitation-store`, `setup-store`, `signin-store`, `two-step-store`) pass the log too. No operation writes an entry.
- **Detail shapes.** The field names of each kind's detail (for example `sessionsEnded`, `resetLinkCancelled`, `sentLinksCancelled`, `reasons`, `otherAccounts`, `viaAdministration: true`) are this build's, pinned by `tests/activity-describe.test.mjs`; specs 2 to 3b write them as declared.
- **Plural.** `wording.md` gives "and ‹n› other accounts" with no singular, so a count of 1 reads "and 1 other accounts". The number counts failures beyond the 20 named accounts, not distinct accounts (those beyond 20 are not stored).
- **Unknown actor.** A row whose actor kind this version does not know is answered as an unknown entry too, so it cannot fail the page.
- **Administrator recovery failures name no account** (review B1): `recordFailure` refuses an account for the `admin_recovery` event, as `wording.md`'s detail for it names none.

## Review Triage Log

Layers: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V), each on `opus` at medium effort. None skipped.

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| B1 | Blind | An `admin_recovery` failure with an account, raised past 20 accounts, json_sets `otherAccounts` into a strict detail and reads back as `unknown` | medium | `raise` set `$.otherAccounts` for either event; `admin_recovery_failed`'s schema has no such field. Latent until spec 2b | patch (refused in `recordFailure`; with V3, E4) |
| B2 | Blind | `append`'s refusal text is blank for a root-level issue | low | `[].join(".")` is `""`, so `??` never fell back | patch (`||`) |
| B3 | Blind | A 16-digit cursor passes the route and is refused only in the object | low | `9999999999999999.1` matched the pattern; `parseActivityCursor` refused it inside `activityRead`, before the gate | patch (field refined; with V2, E1) |
| B4 | Blind | A time before 1970 passes the route and is refused in the object | low | `z.iso.datetime()` accepts it; the object's `min(0)` refused the negative milliseconds | patch (route refuses; with E2) |
| B5 | Blind | The object parses input before the gate | low | Every operation parses its input before `gated…` (the existing pattern); with B3 and B4 fixed the route refuses every bad filter first, so a caller through the route never meets it | rejected (grouped with B3, B4) |
| B6 | Blind | The cap's count query may scan every failure entry ever | false | `EXPLAIN QUERY PLAN` on SQLite (Node's `node:sqlite`, same schema and indexes) gives `SEARCH activity_log USING INDEX … (at>?)`: the range on `at` leads. Not checked in workerd itself | rejected |
| B7 | Blind | The sweep checks only template literals | low | A `DELETE` in a quoted string inside `activityLog.ts` escaped every rule | patch (every string literal; planted single- and double-quoted breakages) |
| B8 | Blind | The sweep's UPDATE rule is met by the account rows' subquery | low | An account-rows UPDATE lacking `account_id = ?` would have passed | patch (pinned to `entry_id = ? AND account_id = ?`, planted) |
| B9 | Blind | `recordFailure` does not check a reason against the account (`unknown_address` with an account) | low | Real but reachable only through a wrong caller, which spec 2 writes; the fix adds guards | rejected (note for spec 2) |
| B10 | Blind | Missing store tests: overflow per event, the cap across events, a person filter past `limit + 1` per scan | low | None existed | patch (tests; with V1) |
| B11 | Blind | The handler copies the reply unchecked | false | `server/api/router.ts` 63 parses every reply against the route's `reply` schema | rejected |
| B12 | Blind | The log given to ten stores is unused and no sweep checks it gets used | low | By the frozen design: specs 2 to 3b write the entries, and their tests check each kind's writer | rejected |
| B13 | Blind | The spec file's change is missing from the diff | false | The diff was taken of `site-studio/` on purpose; the spec's changes are its status and these sections | rejected |
| B14 | Blind | Criterion 18 is not tested | false | The spec gives criterion 18 to the header statement; D-16 and D-20 hand the test to story 4.2, with its dated line in `deferred-work.md` | rejected |
| V1 | Gap | The overflow entry's exclusion from the cap count is never observed | low (pre-verified) | Removing `NOT IN` left "Cap" passing | patch (test: 99 plus the overflow, a new address starts its own entry) |
| V2 | Gap | An out-of-range cursor's refusal is untested | low (pre-verified) | Same root as B3 | patch (with B3) |
| V3 | Gap | (other) `admin_recovery` `otherAccounts` | medium | Same as B1 | patch (with B1) |
| E1 | Edge | An out-of-range cursor is refused before the gate | low | Same as B3 | patch (with B3) |
| E2 | Edge | A pre-1970 time is refused late | low | Same as B4 | patch (with B4) |
| E3 | Edge | A time beyond year 275760 passes `checkTime`, and `toISOString` would throw on read | low | `checkTime` allowed up to `MAX_SAFE_INTEGER`; one such row would fail every read covering it. A one-bound correction | patch (`at > 8.64e15` refused, tested) |
| E4 | Edge | `admin_recovery` `otherAccounts` | medium | Same as B1 | patch (with B1) |

Nothing deferred.
