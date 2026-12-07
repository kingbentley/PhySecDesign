---
title: "Story 1.12, spec 1: The Projects read"
type: 'feature'
created: '2026-12-06'
status: 'draft'
route: 'dispatch'
baseline_commit: '8ea67c1'
story_key: '1-12-administration-projects-and-members'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/deferred-intake.md'
---

> Builds to D-2, D-9 (counts), D-13 (counts), D-15 and D-17 **as recommended; draft, awaiting rulings: do not build until the orchestrator marks it ready-for-dev.** Owns no criterion; supports 2, 3 and 5. Takes deferred row I2; D-2's own table cap is built here (I3, the projects list's paging, is handed on to story 2.1 by D-3). No Kevin's decision is built here.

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
- [ ] Server tests first (the matrix), then the schemas, route, store, operation and handler; then `EXISTS`.

**Acceptance Criteria:**
- Supporting 2: → "Every project", "Counts", "None", "Cap". Supporting 3: → "Counts". Supporting 5: → "Standard user".
- Deferred I2: → "Removed project counted".
- `tests/access-checks.test.mjs` passes with no new allow-list entry.

**Deliberate breakages:** counting removed rows; cutting before sorting; a role literal in the store.

## Verification

`npm run typecheck`, `npm run test:server`, `npm test`, `npm run build`. No browser file (no page change).

## Done looks like

The matrix passes in the runtime's tests; the route is declared and classed; nothing else changes shape.
