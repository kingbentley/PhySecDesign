---
title: "Story 1.14, spec 1: The log and its read"
type: 'feature'
created: '2026-12-09'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/deferred-intake.md'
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
- [ ] Tests first, run failing.
- [ ] `shared/activity.ts`; `activityLog.ts`; the operation, route and handler; the sweeps; the existing lists.

**Acceptance Criteria:**
- Criterion 12: → "Source sweep", "Route sweep", "Failure grouping" (the closed entry unchanged). Criterion 13: → "Standard user". Criterion 18: D-16's statement in `activityLog.ts`'s header (no revision restore exists; story 4.2 tests it).
- Supporting 1: → "Append and read", "Same time". 9: `marksOf` in "Words". 10: → "Person", "Group, dates", "Cursor". 11: → "Detail refused". 14: → "Failure grouping", "Accounts tried", "Cap". 16: → "Old entry".

**Deliberate breakages:** ordering by `id` only; a cursor that includes its own row; dropping the 60-second bound from the UPDATE; letting `append` accept an unknown detail field; declaring the route `read`; answering `next` without the extra row.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; the route-class and declaration sweeps list `activity`; no operation yet writes an entry.
