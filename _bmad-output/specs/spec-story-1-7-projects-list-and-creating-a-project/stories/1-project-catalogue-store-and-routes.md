---
title: "Story 1.7, spec 1: The project catalogue in the store, and its routes"
type: 'feature'
created: '2026-11-30'
status: 'draft'
route: 'dispatch'
story_key: '1-7-projects-list-and-creating-a-project'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/deferred-intake.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/brownfield.md'
---

> Builds to D-1, D-2, D-3, D-13 and D-14 once ruled. First spec. Takes the rows `deferred-intake.md` routes to spec 1.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The installation has no projects: nothing stores one, lists them or decides who may create one.

**Approach:** A `projects` table and a `ProjectStore` in the installation object with three operations, the access checks as story 1.4's stop-gap, the shared name rule, and three declared routes. Covers CAP-2 (server), CAP-5.

## Boundaries & Constraints

**Always:**
- `projects` (`id` TEXT PRIMARY KEY, `name` TEXT NOT NULL, `created_by` TEXT NOT NULL, `created_by_name` TEXT NOT NULL, `created_via` TEXT (null for a person), `created_at` INTEGER NOT NULL), created if absent beside the other stores' tables, under data format 1.
- `shared/projects.ts`: `PROJECT_NAME_MAX = 120`, `projectNameField` with story 1.2's `trimmedText` rule (export what is needed from `shared/setup.ts` without changing its behaviour), `projectIdField` (a lower-case UUID), and the reply schemas; the field also refuses control characters and names with no visible character unless `normaliseName` already does (D-13; record which). `src/` imports the rule from here as `accountClient.js` imports `personNameField`.
- Operations `listProjects`, `createProject`, `projectRecord`, each deciding in one synchronous step with one clock reading, as D-3 orders: `createProject` checks session, then `accountId` (`account_changed`), then role, then inserts with `crypto.randomUUID()`, the account's id and current name; `listProjects` returns `{ canCreate, projects: [{ id, name, createdAt }] }` sorted in code with `Intl.Collator("en", { sensitivity: "accent" })`, then `created_at`, then `id`; `projectRecord` returns `{ id, name }` or `project_not_found`. Each role and session check commented "stop-gap until story 1.8's gate"; the `accountId` check commented as a page binding story 1.8 keeps (D-14).
- `project_not_found` (404) in `shared/refusal.ts` with `wording.md`'s message.
- Routes as D-2 with D-14's input; handlers in `handlers.ts`; reads `callObject(..., { idempotent: true })`, the create never idempotent; each declaration commented with its story 1.8 class.
- Server tests use `installationFor` and the existing sign-in helpers; no real clock waits.

**Ask First:** any change to `trimmedText`'s behaviour; any dependency.

**Never:** files under `src/` or `browser-tests/`; a project room; any route outside `/api/v1/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Create | administrator, "Head office" | `{ project: { id, name } }`; row with creator id, creator name, time | N/A |
| Duplicate | the same name twice | two rows, two ids, both listed | N/A |
| Name bounds | "", "   ", 121 chars; 1 and 120 chars | refused; accepted, stored trimmed | `invalid_input` `name` |
| Standard user | create | nothing written | `administrator_only` |
| Signed out / ended session | create, list, record | nothing written | `not_signed_in` |
| Other account's page | create with another `accountId` | nothing written | `account_changed` |
| Other origin | create without the app header | nothing read | `origin_refused` |
| List | administrator; standard user | every project, sorted; `{ canCreate: false, projects: [] }` | N/A |
| Record | administrator, known id; unknown id; standard user, known id; malformed id | `{ id, name }`; refused; refused; refused | `project_not_found`; `invalid_input` `id` |
| Two installations | made on a | not in b's list; b's record read refused | `project_not_found` |
| Creator renamed | creator changes name after creating | `created_by_name` unchanged | N/A |
| Use | create; list; record | create counts as use; the GETs record none (with `last_used_at` aged first) | N/A |
| Bare reset | create | not retried; reads retried once | N/A |
| Refusal order | signed out or standard user with an invalid name | `invalid_input` first (the router checks input before the handler) | `invalid_input` |
| Refused create counts | create refused `account_changed` or `administrator_only` | the presented session's use recorded (story 1.6's D-1) | refusal |
| Sort | "école", "Ecole", "zeta", "Alpha" | Alpha, then école and Ecole by creation time, then zeta | N/A |
| Name characters | a line break; only U+200B | refused | `invalid_input` `name` |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/Installation.ts`, `invitationStore.ts` (the pattern), `signInStore.ts` (`liveSessionAccount`), `setupStore.ts` (ids, `users`).
- `site-studio/shared/routes.ts`, `shared/refusal.ts`, `shared/setup.ts` (`trimmedText`), `server/api/handlers.ts`, `server/objects/call.ts`.
- `site-studio/server-tests/signin-helpers.ts`, `invitation-store.test.ts`, `signin-declarations.test.ts`, the operation sweeps.

## Tasks & Acceptance

**Execution:**
- [ ] `server-tests/project-store.test.ts` and `server-tests/project-routes.test.ts` (new) — written first and seen failing.
- [ ] `shared/projects.ts` (new), `shared/refusal.ts`, `shared/routes.ts`.
- [ ] `server/installation/projectStore.ts` (new), `Installation.ts`.
- [ ] `server/api/handlers.ts`.
- [ ] The six operation sweeps and three route sweeps `brownfield.md` names (fixtures and change sets for the three that check them), and `signin-declarations.test.ts`.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Criterion 11: names of 1 to 120 characters after trimming accepted, others `invalid_input` naming `name`; two projects share a name. → Test:
- Supporting 13: the row's name and creator unchanged, and projects live only in the installation object, whose operations include none on the restore path. → Test:
- Supporting 1: an administrator's list holds every project, sorted. → Test:
- Supporting 2: the creator's id, name at the time and time are recorded, and a later rename leaves them. → Test:
- Supporting 9: a standard user's create is `administrator_only`, signed out `not_signed_in`, another page's account `account_changed`, another origin `origin_refused`, none writing. → Test:
- Supporting 10: two installations share no project. → Test:
- The create counts as use; the reads record none; the create is not retried after a bare reset. → Test:

**Deliberate breakages** (each seen failing): the role check removed; `accountId` not compared; the create marked idempotent; a project row written in another installation's object; the sort dropped.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`.

## Done looks like

Criterion 11 proven; supporting 13; supporting tests for 1, 2, 9 and 10 named; the sweeps updated; no file under `src/` changed.
