---
ticket: 1
title: "Story 1.12, spec 1: The Projects read"
type: 'feature'
created: '2026-12-06'
status: 'done'
route: 'dispatch'
baseline_revision: '8ea67c1'
story_key: '1-12-administration-projects-and-members'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-12-administration-projects-and-members/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/deferred-intake.md'
---

> Builds to D-2, D-9 (counts), D-13 (counts), D-15 and D-17 as ruled. **Frozen 2026-12-06 on the rulings (all option (a)); ready for `bmad-build`.** Owns no criterion; supports 2, 3 and 5. Takes deferred row I2; D-2's own table cap is built here (I3, the projects list's paging, is handed on to story 2.1 by D-3). No Kevin's decision is built here.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing answers every project with its member count, so the Projects table has nothing to read; and a Users-read `projectCount` would count memberships of a removed project.

**Approach:** A new route `allProjects` (D-2) served by a new `ProjectStore` read under the gate, and `EXISTS` in `USERS_READ_COLUMNS`' project count (D-17). Covers CAP-1's server part.

## Boundaries & Constraints

**Always:**
- `shared/projects.ts`: `allProjectsItem` `{ id, name, createdAt, memberCount }` and `allProjectsReply` `{ projects, projectsTruncated }`, strict; `PROJECTS_READ_LIMIT = 2000`.
- `shared/routes.ts`: `allProjects` GET `/api/v1/projects/all`, input `{}`, class `administratorOnly`, no project field, no page binding, not counted as use, summary from `wording.md`.
- `ProjectStore.allProjects(gate, accepts, now, decidingClock)`: `identify`, then in one step `decide` and the read: every project with `(SELECT COUNT(*) FROM project_members m WHERE m.project_id = p.id AND m.role IS NOT NULL)`, sorted with `sortProjects`, the first 2,000 kept, `projectsTruncated` when more. No role literal; the gate's `administratorOnly` decides.
- `Installation.ts`: `PROJECT_ROUTES.listAllProjects: ["allProjects"]`, its input schema and operation; `handlers.ts` `allProjects`, read-only, `idempotent: true`, answering the declared reply.
- `accountAdminStore.ts` 130: `AND EXISTS (SELECT 1 FROM projects p WHERE p.id = m.project_id)` in `project_count` (D-17).
- Every server test that lists the installation's operations (`brownfield.md`, "Operation sweeps") gains `listAllProjects`; `route-classes.test.ts` and `signin-declarations.test.ts` gain the route.

**Ask First:** any change to the `projects` read or to story 1.8's membership routes.

**Never:** page files; a new table or column.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Every project | three projects, names "b", "A", "a" (two equal by the collator) | all three, sorted as `sortProjects` (name, then creation time, then id), each with id, name, ISO `createdAt` | N/A |
| Counts | project with an Editor, a Viewer, a removed member, a deactivated member and an administrator member | `memberCount` 4 (the removed row not counted) | N/A |
| None | no project | `{ projects: [], projectsTruncated: false }` | N/A |
| Cap | 2,001 projects (direct writes) | 2,000 answered, the first by `sortProjects`; `projectsTruncated: true` | N/A |
| Standard user | an Editor of a project | refused, nothing read | `administrator_only` 403 |
| Signed out; ended session | no cookie; deactivated account's cookie | refused | `not_signed_in` 401; `access_changed` 403 |
| Confined | account required to set up two-step, not set up | refused | `two_step_setup_required` 403 |
| Removed project counted | a member of a project whose row is then deleted directly | Users-read `projectCount` excludes it; the detail already does | N/A |

</frozen-after-approval>

## Code Map

- `shared/projects.ts` 105–127 (reply schemas beside `projectsReply`); `shared/routes.ts` 728–767 (after `project`); `server/installation/projectStore.ts` 98–124 (`listProjects`, the pattern); `Installation.ts` 144–148, 199–201, 480–508; `handlers.ts` 884–914; `accountAdminStore.ts` 127–130.
- Tests: new `server-tests/projects-overview.test.ts`; `route-classes.test.ts`; `signin-declarations.test.ts`; `account-users-read.test.ts` (the removed-project count); the operation sweeps in `setup-store.test.ts`, `signin-store.test.ts`, `two-step-store.test.ts`, `project-store.test.ts` (418 `PROJECT_ROUTES` `toEqual`, 446 `others`: certain changes) and any other file that lists `listProjects` as an operation.

## Tasks & Acceptance

**Execution:**
- [x] Server tests first (the matrix), then the schemas, route, store, operation and handler; then `EXISTS`.

**Acceptance Criteria:**
- Supporting 2: → "Every project", "Counts", "None", "Cap". Supporting 3: → "Counts". Supporting 5: → "Standard user".
- Deferred I2: → "Removed project counted".
- `tests/access-checks.test.mjs` passes with no new allow-list entry.

**Deliberate breakages:** counting removed rows; cutting before sorting; a role literal in the store.

## Verification

`npm run typecheck`, `npm run test:server`, `npm test`, `npm run build`. No browser file (no page change).

## Done looks like

The matrix passes in the runtime's tests; the route is declared and classed; nothing else changes shape.

## Review Triage Log

Review of 2026-12-06: three layers, each a subagent on Opus (`opus`) at medium effort (Kevin's explicit instruction): Blind Hunter (12 findings), Edge Case Hunter (2, and no claim falsified), Verification Gap (no gap, no other finding). Every finding has one row. B = Blind Hunter, E = Edge Case Hunter.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1 | The summary's "2,000" and the test's literal are not tied to `PROJECTS_READ_LIMIT` | low | True: a changed constant would leave the summary stale with the tests passing. The fix is one assertion | patch: the declaration test also checks the summary contains the limit |
| B2 | The summary leaves out the identifier tie-break | low | True, but the summary is `wording.md`'s text word for word, as the spec requires; the fix edits the spec's wording | rejected (fix edits the spec) |
| B3 | "Writes nothing" snapshots only four literally named tables | low | True: invitations, reset links and two-step tables are not compared. Direct correction | patch: snapshot every table in `sqlite_master` |
| B4 | Every project's count is computed, then all but 2,000 thrown away | low | True only past 2,000 projects. Each count is a lookup on the `(project_id, account_id)` key. The spec says how to count; the reordering adds steps | rejected (unlikely in use; fix adds complexity) |
| B5 | `member_count` has no check that the account row exists, unlike D-17 | false | No server code deletes a user row (`grep` finds no `DELETE FROM users`); accounts are deactivated, and D-9 counts them | rejected |
| B6 | The `sortProjects` cross-check in the sorted test proves nothing | low | True: it re-sorts the server's own order with the same function; the exact `toEqual` above pins the order. Deletion | patch: removed |
| B7 | The counts test fakes the removed member instead of using the removal route | false | Story 1.8's removal is `UPDATE … SET role = NULL` (`membershipStore.ts` 207), which is exactly what the fixture writes | rejected |
| B8 | The D-17 test uses the raw table name `projects` | low | True, against the suite's use of `PROJECTS_TABLE`. Direct correction | patch: uses the constant |
| B9 | No record that `project-routes.test.ts` was checked, nor of the access-checks line | low | The file has only a reset test for `listProjects`, not a sweep (checked); the fix is a spec note | rejected (fix edits the spec); the check is recorded in the build record below |
| B10 | The spec file is missing from the diff | false | Deliberate: the workflow gives the spec to the edge-case layer alone, as its claims file | rejected |
| B11 | The handler copies the reply field by field without saying why | false | The same pattern as the `projects` and `project` handlers beside it (`handlers.ts` 884–914): the handler answers exactly the declared fields | rejected |
| B12 | No test sends a query string through the router to the new GET | false | The router checks every GET's query against the route's input (`router.ts` `readInput`, then `checkInput(route.input, …)`), and the input is `z.object({}).strict()`, which the declaration test shows refuses `{ projectId }` | rejected |
| E1 | Every project row is read and sorted before the cut, so the cap bounds only the reply | low | True by design: D-2 caps the reply and sorts before the cut (spec "Deliberate breakages"), and the projects list's paging (I3) is handed to story 2.1 by D-3 | rejected (ruled; owned by story 2.1) |
| E2 | `member_count` counts memberships of an account row that no longer exists | false | As B5: no account row is ever deleted | rejected |

No intent_gap, bad_spec or defer entry; nothing added to `deferred-work.md`.

## Build Record

Built 2026-12-06 with `bmad-build` (story 1.12 build spec 1, Jira subtask SCRUM-323). The implementation was done by an Opus subagent from this spec; the four patch findings above were applied by the same subagent.

- **Matrix:** every row is covered in `server-tests/projects-overview.test.ts`; "Removed project counted" is in `account-users-read.test.ts`. "Every project" uses four projects (the matrix's three and one more, so both tie-breaks are shown). "Cap" also checks that exactly 2,000 projects is not truncated, and includes a name ("Ébène") that SQLite's NOCASE would sort last, so a cut made in SQL would fail.
- **Deliberate breakages, each tried by the implementer and caught:** counting removed rows (the counts test fails); `LIMIT 2000` in SQL before the sort (the cap test fails); no `EXISTS` (the D-17 test fails). A role literal in the store was not tried; `tests/access-checks.test.mjs` is the sweep for it, and it passes with no new allow-list entry (also confirmed by the edge-case layer, 12 of 12).
- **Operation sweeps:** `listAllProjects` added in `setup-store`, `signin-store`, `two-step-store`, `project-store`, `account-store`, `invitation-store`, `invitation-routes` and `two-step-routes` (the last two the compiler required). `project-routes.test.ts` was checked: it names `listProjects` only in a bare-reset test, not a sweep, so it is unchanged.
- **Checks on the final tree (in `site-studio/`):** `npm run typecheck` clean; `npm test` 604 of 604 passed; `npm run test:server` 69 files and 1,164 tests passed; `npm run build` succeeded (the existing chunk-size warning only). No browser test was run (no page change).
- **Not done here, by the orchestrator's brief:** `sprint-status.yaml` was not synced (the workflow's in-progress and review syncs were skipped); `deferred-work.md` gets no "built" line for entry 907 (I2) from this build.
