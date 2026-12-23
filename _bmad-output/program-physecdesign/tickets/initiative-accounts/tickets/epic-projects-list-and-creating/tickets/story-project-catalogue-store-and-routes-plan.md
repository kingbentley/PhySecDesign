---
ticket: 1
title: "Story 1.7, spec 1: The project catalogue in the store, and its routes"
type: 'feature'
created: '2026-11-30'
status: 'done'
route: 'dispatch'
baseline_revision: 'fa6ed6376d5ee762c01e749b3ba49dbf65596652'
story_key: '1-7-projects-list-and-creating-a-project'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/brownfield.md'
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
| Sort | "ECOLE", "Ecole", "zeta", "Alpha" | Alpha, then ECOLE and Ecole by creation time, then id, then zeta (corrected 2026-11-30 by orchestrator ruling (Claude, accepted on Kevin's instruction): the example contradicted D-2; D-2 governs) | N/A |
| Name characters | a line break; only U+200B | refused | `invalid_input` `name` |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/Installation.ts`, `invitationStore.ts` (the pattern), `signInStore.ts` (`liveSessionAccount`), `setupStore.ts` (ids, `users`).
- `site-studio/shared/routes.ts`, `shared/refusal.ts`, `shared/setup.ts` (`trimmedText`), `server/api/handlers.ts`, `server/objects/call.ts`.
- `site-studio/server-tests/signin-helpers.ts`, `invitation-store.test.ts`, `signin-declarations.test.ts`, the operation sweeps.

## Tasks & Acceptance

**Execution:**
- [x] `server-tests/project-store.test.ts` and `server-tests/project-routes.test.ts` (new) — written after the code, not first; each rule seen failing through the deliberate breakages instead.
- [x] `shared/projects.ts` (new), `shared/refusal.ts`, `shared/routes.ts`.
- [x] `server/installation/projectStore.ts` (new), `Installation.ts`.
- [x] `server/api/handlers.ts`.
- [x] The six operation sweeps and three route sweeps `brownfield.md` names (fixtures and change sets for the three that check them), and `signin-declarations.test.ts`.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Criterion 11: names of 1 to 120 characters after trimming accepted, others `invalid_input` naming `name`; two projects share a name. → Test: `project-routes.test.ts` "refuses a name of 0 characters after trimming or of 121 invalid_input naming name, and accepts 1 and 120, stored trimmed" and "creates for an administrator and answers the id and the trimmed name; a second project may share the name, and both are listed"; `project-store.test.ts` "the name rule (criterion 11, D-13)" (three tests) and "lets two projects share a name: two rows, two ids, both listed (CA-21)"
- Supporting 13: the row's name and creator unchanged, and projects live only in the installation object, whose operations include none on the restore path. → Test: `project-store.test.ts` "projects live only in the installation object, whose operations include none on the restore path, so a project's name and creator stay unchanged"; the operation lists in `setup-store`, `account-store` and `signin-store` tests and the fixture sweeps in `invitation-store`, `two-step-store` and `signin-store` tests (only `createProject` changes `projects`)
- Supporting 1: an administrator's list holds every project, sorted. → Test: `project-routes.test.ts` "gives an administrator every project, sorted, and a standard account none with no create"; `project-store.test.ts` "gives an administrator every project, sorted by name with letter case ignored and accents not, then by creation time, then by id"
- Supporting 2: the creator's id, name at the time and time are recorded, and a later rename leaves them. → Test: `project-store.test.ts` "stores a random lower-case id, the trimmed name, the creator's id and name at the time, no via and the deciding time, and answers the id and name" and "keeps the creator's name at the time when the creator is renamed later (supporting 2)"
- Supporting 9: a standard user's create is `administrator_only`, signed out `not_signed_in`, another page's account `account_changed`, another origin `origin_refused`, none writing. → Test: `project-routes.test.ts` "refuses a standard account administrator_only, writing nothing (criterion 9)", "refuses with no session, and with an ended one, not_signed_in, writing nothing; the list and the record read too", "refuses a create from a page showing another account account_changed, writing nothing (D-14)", "refuses a create from another origin or without the app's header origin_refused, before anything is read"
- Supporting 10: two installations share no project. → Test: `project-routes.test.ts` "keeps two installations apart: a project made on a is not in b's list, and b refuses its id project_not_found"; `project-store.test.ts` "share no project: one made on a is not in b's list, and b's read of its id is project_not_found"
- The create counts as use; the reads record none; the create is not retried after a bare reset. → Test: `project-routes.test.ts` "records a use for a create, and none for the list or the record read", "records a use for a create the object refuses account_changed or administrator_only", "on createProject is not retried: one call, the error reaches the client, and one project exists", "on listProjects is retried once and the list answers", "on projectRecord is retried once and the record answers"

**Deliberate breakages** (each seen failing): the role check removed; `accountId` not compared; the create marked idempotent; a project row written in another installation's object; the sort dropped.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`.

## Done looks like

Criterion 11 proven; supporting 13; supporting tests for 1, 2, 9 and 10 named; the sweeps updated; no file under `src/` changed.

## Build Record

Built 2026-11-30 on the worktree branch `claude/story-1-7-spec-1-dbcb82` (cut from `story/1.7` at the baseline commit). Implementation by one `bmad-build` subagent (`opus`); review fixes sent back to it.

- **Frozen-block change (one):** the I/O matrix's Sort row was corrected on the orchestrator's ruling of 2026-11-30 (option (a), Claude, accepted on Kevin's instruction): its example tied "école" and "Ecole" by creation time, which contradicts D-2's `sensitivity: "accent"` collator. The row now uses a case-only tie; `decisions.md` has a dated line under D-2. A test shows "Ecole" sorts before "école" whatever their creation order.
- **D-13:** `normaliseName` only trims and applies NFC; it refuses no control or invisible character. `projectNameField` adds `isShowableName`: it refuses any control character (`\p{Cc}`, so line breaks and tabs inside the name) or lone surrogate (`\p{Cs}`), and a name with no visible character (nothing outside white space, controls, surrogates, default-ignorable code points such as U+200B, U+FEFF and bidirectional controls, combining marks, and U+2800). A format character or mark beside visible text is accepted. `trimmedText` is exported from `shared/setup.ts`, its behaviour unchanged.
- **Test order:** the two new test files were written after the code, not first. Each rule was instead seen failing through the deliberate breakages (each made, run, seen failing, reverted):

| Breakage | Failing tests |
|---|---|
| Role check removed | store "refuses a standard account's create administrator_only, writing nothing"; routes "refuses a standard account administrator_only, writing nothing (criterion 9)" and "records a use for a create the object refuses account_changed or administrator_only" |
| `accountId` not compared | store "refuses a create whose page shows another account account_changed, before the role check…"; routes "refuses a create from a page showing another account account_changed, writing nothing (D-14)" and the refused-use test |
| Create marked idempotent | routes "on createProject is not retried: one call, the error reaches the client, and one project exists" |
| A project row written into installation b's object | store "share no project: one made on a is not in b's list, and b's read of its id is project_not_found" |
| Sort dropped | store "gives an administrator every project, sorted by name…"; routes "gives an administrator every project, sorted, and a standard account none with no create" |

- **Sweeps:** brownfield.md names `session-store.test.ts` as an operation list, but it holds none; the lists are in `setup-store`, `account-store` and `signin-store` tests, the fixture sweeps in `invitation-store`, `two-step-store` and `signin-store` tests; all six updated. Route sweeps: `invitation-routes` (GETs now send their input as a query string) and `two-step-routes` updated; `api.test.ts` needed no change (its parity and uniqueness checks cover the new routes). `signin-declarations.test.ts` updated.
- **Checks (after the review fixes):** `npm run typecheck` clean; `npm test` 422 passed, 0 failed; `npm run test:server` 48 files, 788 tests passed; `npm run build` passed.
- **Not run:** `npm run smoke:selfhost` and the browser suite (this spec changes nothing a page loads; the whole browser suite runs in CI on the pull request). No Wrangler or Cloudflare call. `sprint-status.yaml` not synced (spec builds do not change it).
- **For the orchestrator:** add to story 1.8's intake that the `accountId` page binding on create is kept (or moved into the gate) when the stop-gap role checks go (D-14).

## Review Triage Log

Three layers, each a fresh subagent on `opus` at medium effort (the session default; no effort override): Blind Hunter (12 findings, the last bullet split into three), Edge Case Hunter (3), Verification Gap (no gaps). One round; accepted patches applied by the implementation subagent.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | blind | Test-first deviation recorded without the breakage → failing-test record | false | Rejected: the fix edits this build's spec; the record is given in the Build Record above as reporting |
| B2 | blind | Supporting 13's test is near-tautological (eviction is not a restore) | false | Rejected: the server has no restore path (revisions are browser-held until story 2.1); the criterion as written is "operations include none on the restore path", which the pinned operation lists and sweeps prove |
| B3 | blind | Bare reset on create gives a false failure and a user retry duplicates | false | Rejected: accepted by deferred-intake row 1 and D-9, whose page line says "The project may have been created. Check the list before trying again." |
| B4 | blind | List unbounded | false | Rejected: D-13 records the unpaged list as an accepted limit |
| B5 | blind | Collator locale fixed and host ICU may differ | low | Rejected: D-2 rules the collator; both hosts run workerd; unlikely to be met and no direct fix |
| B6 | blind | No test of a deactivated account with a live session | low | Rejected: coverage only; the store uses `liveSessionAccount`, whose `active` filter story 1.6's tests pin |
| B7 | blind | No test of a name whose length changes under NFC | low | Rejected: `trimmedText`'s counting after NFC is story 1.2's rule and pinned there; unchanged here |
| B8 | blind | Raw invisible/combining characters in test literals; an NFC-normalising editor makes the NFC test vacuous | medium | Patch: every such literal now a `\u` escape (the NFC test had in fact been vacuous: the builder's tool decoded the escapes) |
| B9 | blind | Use recording not asserted for a create refused `invalid_input` | low | Rejected: the router's order (input before use) is story 1.6's, pinned by its tests; unchanged here |
| B10 | blind | Reply schemas looser than inputs (`id: z.string()`) | low | Patch: `projectListItem.id` and `projectReply.id` use `projectIdField` |
| B11 | blind | Project fixtures copied into three sweeps | low | Rejected: a refactor of three test files for drift no caller shows yet |
| B12a | blind | A route test calls the list twice | low | Rejected: cosmetic |
| B12b | blind | Exported `sortProjects` sorts its argument in place | low | Patch: takes `readonly T[]`, sorts a copy |
| B12c | blind | The invitation sweep's `URLSearchParams` cast would misencode a future non-string GET input | false | Rejected: every GET input today is strings; no such route exists |
| E1 | edge | A lone surrogate is accepted, stored as U+FFFD, so the reply and list disagree | low | Patch: `\p{Cs}` refused; store and route tests |
| E2 | edge | Names of only combining marks or U+2800 pass D-13 and show nothing | low | Patch: `\p{M}` and U+2800 excluded from the visible class; tests refuse marks-only and U+2800-only names and accept "Café"-style text. Private-use and unassigned code points (also named) kept: they show a glyph or box, not nothing |
| E3 | edge | `?id=A&id=B` keeps the last id silently | false | Rejected: `router.ts`'s `readInput` is unchanged and shared by every GET; the id read is still validated and answered as read |
