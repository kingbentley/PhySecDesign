---
title: "Story 1.14, spec 1: The log and its read"
type: 'feature'
created: '2026-12-09'
status: 'proposed'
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

> Builds to D-1, D-4 (the function), D-6, D-7, D-8, D-10, D-14, D-16. Needs nothing in this story. Owns criteria 12, 13 and 18; supports 1, 9, 10, 11, 14, 16. Kevin's decisions built here: D-4's `recordFailure` (its callers are spec 2's). **Proposed: awaiting rulings; build only after the freeze.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The installation has nowhere to keep or read an activity log.

**Approach:** The table, its one writer and its reader in the installation object; the shared kinds, schemas and words; one administrator-only GET route; sweeps showing nothing edits or removes an entry. No operation writes an entry yet (specs 2 and 3 do).

## Boundaries & Constraints

**Always:**
- `shared/activity.ts`: `ACTIVITY_KINDS` (the 31 of `wording.md`), `ACTIVITY_GROUPS` (D-7's seven, with their kinds), `marksOf(entry)` (D-7, `name_changed` marked only with a subject), each kind's detail schema (zod, `.strict()`: only names, emails, roles, project names, counts, times as ms, network address keys and fixed choices), `activityEntry` (the reply's entry), `activityReadInput` (`person` account id, `group`, `from`, `to` ISO instants, `before` cursor `‹at›.‹id›`, `limit` 1–500 default 100; `from` after `to` → `invalid_input` field `to`), `activityReadReply` `{ entries, next }`, and `describeEntry(entry, formatTime)` answering `{ who, what, detail }` with `wording.md`'s text, times formatted by the caller (D-10, D-19).
- `server/installation/activityLog.ts`: the table and indexes of D-1, created if absent; `append(entry, at)` (parses the detail by its kind's schema, refuses unknown fields with an `Error`, never an `OperationRefusal`, so the change rolls back); `recordFailure(key parts, entry, at)` (D-4: one `UPDATE … SET count = count + 1, last_at = ? WHERE failure_key = ? AND at > ? - 60000` on the newest open entry, else `append` with count 1); `read(filters, cursor, limit)` ordered `at DESC, id DESC`, person matching `actor_id` or `subject_id`. Synchronous; called only inside a caller's step.
- `Installation.ts`: `activityLog` built first in the constructor and given to every store that will write (specs 2, 3 add the calls); operation `activityRead`, gated for route `activity` through `gatedWithoutProject`, writes nothing.
- `shared/routes.ts`: `activity` GET `/api/v1/activity`, class `administratorOnly`, summary as `wording.md`; `server/api/handlers.ts` `activity` calls the operation with `{ idempotent: true }`.
- Sweeps (D-14): `tests/activity-append-only-sweep.test.mjs`; the route sweep in `server-tests/activity-routes.test.ts`.

**Ask First:** a column beyond D-1's; a second writer of the table; offset paging or a count.

**Never:** an entry written by any operation (specs 2, 3); `src/` (spec 4); a route that writes the log; pruning the table.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Append and read | three entries appended at t1 < t2 < t3 (test, in the object) | read answers t3, t2, t1 with every field | N/A |
| Same time | two entries at the same `at` | the later `id` first | N/A |
| Cursor | 250 entries; limit 100, then `before` = `next` twice | 100, 100, 50; `next` null last; no repeat, no gap | N/A |
| New entry between pages | an entry appended between page 1 and 2 | page 2 unchanged (it is newer than the cursor) | N/A |
| Person | entries by A, about A, neither | A's filter answers the first two | N/A |
| Group, dates | mixed kinds and times | each filter and their combination narrow exactly; `to` exclusive | N/A |
| Bad filter | `from` after `to`; `limit` 501; unknown group; cursor `abc` | nothing read | `invalid_input` |
| Old entry (I16 support) | an entry at now − 5 years | listed with no filter, and with `from` = now − 5 years − 1 day | N/A |
| Failure grouping | `recordFailure` same key at t, t+30 s, t+59.9 s, t+60 s | first entry count 3, `last_at` t+59.9 s; a second entry at t+60 s; the first unchanged after | N/A |
| Other key | same network address, another account or reason | separate entries | N/A |
| Detail refused | `append` with an extra detail field | throws; nothing written | N/A |
| Standard user | a standard user's read | nothing read | `administrator_only` |
| Signed out | no session | | `not_signed_in` |
| Retry | a bare reset on the read | retried once | N/A |
| Words | `describeEntry` for every kind and variant of `wording.md` | the exact text | N/A |
| Route sweep | `ROUTES` | only `activity` under `/api/v1/activity`, a GET | N/A |
| Source sweep | sources under `server/`, `shared/`, `src/` | the table named only in `activityLog.ts`; one INSERT, one bounded UPDATE, no DELETE, REPLACE or DROP | N/A |

</frozen-after-approval>

## Code Map

- `server/installation/Installation.ts` 293–331 (constructor), 864–892 (`gatedWithoutProject`); `accountAdminStore.ts` `accounts` (a gated read to copy).
- `shared/routes.ts` 875 (`accounts`, an administrator-only GET), `shared/actor.ts`; `server/api/handlers.ts` 1111 (`accounts`).
- `server/api/clientAddress.ts` (`UNKNOWN_ADDRESS`, for `describeEntry`'s "Network address not known").
- Tests: new `server-tests/activity-log.test.ts` (store, `runInDurableObject`), `server-tests/activity-routes.test.ts`, `tests/activity-describe.test.mjs`, `tests/activity-append-only-sweep.test.mjs`; existing `route-classes.test.ts`, `signin-declarations.test.ts`, `account-store.test.ts` (operations list).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] `shared/activity.ts`; `activityLog.ts`; the operation, route and handler; the sweeps; the existing lists.

**Acceptance Criteria:**
- Criterion 12: → "Source sweep", "Route sweep", "Failure grouping" (the closed entry unchanged). Criterion 13: → "Standard user". Criterion 18: D-16's statement in `activityLog.ts`'s header (no revision restore exists).
- Supporting 1: → "Append and read", "Same time". 9: `marksOf` in "Words". 10: → "Person", "Group, dates", "Cursor". 11: → "Detail refused". 14: → "Failure grouping". 16: → "Old entry".

**Deliberate breakages:** ordering by `id` only; a cursor that includes its own row; dropping the 60-second bound from the UPDATE; letting `append` accept an unknown detail field; declaring the route `read`.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; the route-class and declaration sweeps list `activity`; no operation yet writes an entry.
