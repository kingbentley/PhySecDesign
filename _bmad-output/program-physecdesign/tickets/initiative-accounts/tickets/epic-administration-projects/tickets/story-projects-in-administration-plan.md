---
ticket: 2
title: "Story 1.12, spec 2: Projects in Administration"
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

> Builds to D-1, D-2 (page), D-4 and D-14 (the Projects address for a standard user) as ruled. **Frozen 2026-12-06 on the rulings (all option (a)); ready for `bmad-build`.** Needs spec 1. Owns criteria 1 and 2; supports 5. Takes deferred rows I6 (Create project's fallback) and I7 (the guard, on the new page). No Kevin's decision is built here.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Administration lists only Users; there is no place that shows every project or creates one from Administration.

**Approach:** Projects in the left-hand list and the Projects table at `/administration/projects` (D-1, D-2), with Create project through story 1.7's form moved into a shared component (D-4). A project's address (`/administration/projects/<id>`) is recognised here; until spec 3a fills it, it shows only the Back to Projects link (Code Map). Covers CAP-1 and CAP-2.

## Boundaries & Constraints

**Always:**
- `administrationAddress.js`: `PROJECTS_PATH`, `projectAdminPath(id)`, and `administrationView` answering `{ view: 'projects' }` and `{ view: 'members', projectId }` (one segment, decoded once; `/administration/projects/`, multi-segment and undecodable ids replaced by `/administration/users`, as story 1.10's D-1; a segment that is not a lower-case UUID replaced by `/administration/projects`, the pattern copied and pinned equal to `shared/projects.ts`'s `PROJECT_ID_PATTERN` by the unit test). No imports, so the unit test loads it.
- `AdministrationPage.jsx`: the left-hand list Users then Projects, `aria-current` as D-1; the projects view reads `allProjects` (new `src/admin/projectsAdminClient.js`, its outcomes mapped as `usersClient.js` maps the Users read: `signedOut`, `adminOnly`, `accountChanged`, `failed`, with `noteTwoStepSetupRequired`); the latch, standard user's text and title apply to the new views unchanged; a standard user at either new address sends no Administration request. The page's Users read runs only at the Users and detail views. The projects view takes a `refresh` prop raised when the session-ended or set-up-only dialog closes over it as the same account, and reads again then; a read answered `administrator_only` shows the standard user's text in place of the section with the session read, and a later promotion reads the view again (D-1).
- New `src/admin/ProjectsAdmin.jsx`: heading, Create project, the table (caption, Name link to `projectAdminPath`, Members, Created), empty text, truncation line, failure with Try again, one status line (`role="status"`, class `projects-admin-status`, always rendered). Focus after a reply in a layout effect, never behind an open dialog.
- New `src/projects/CreateProjectForm.jsx`: `ProjectsPage.jsx`'s `CreateForm` and `nameFault` moved unchanged (props, outcomes, texts, story 1.7's lines in its alert rather than "Not saved:", D-4), importing `projects.css` so a load straight into Administration is styled; `ProjectsPage.jsx` imports it. In Administration Cancel returns focus to Create project by script; a late success reads the table again; the fallback row is `{ id, name, createdAt: now, memberCount: 0 }`; a new project beyond the cap sends focus to the status line. In Administration: on success the table is read again (the row from the reply if the read fails), focus to the new row's link, the form closes, "Project created." on the status line.
- `administration.spec.mjs` 189 and 196 updated as `brownfield.md` says; no other older test changes.

**Ask First:** any change of behaviour or text in the projects list's form; a column the story leaves to later stories.

**Never:** server files; the members page (specs 3a, 3b); `UserDetail.jsx`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| List | administrator opens Administration | links Users, Projects; Projects → `/administration/projects`, current; reload keeps it | N/A |
| Table | three projects made through the API (one with 2 members, one with 1, one with none) | rows with stored names, "2 members", "1 member", "None", each date; caption; axe | N/A |
| Empty (mocked) | `allProjects` answers `[]` | "There are no projects yet." | N/A |
| Cap (mocked) | `projectsTruncated: true` | the truncation line | N/A |
| Read fails | 500, then success on Try again | failure text, Try again; then the table, focus on the heading | N/A |
| Create | name, Create | "Project created.", the row present without reload, focus on its link; the projects list shows it too | N/A |
| Create refused | `administrator_only` (demoted meanwhile) | the form keeps the name, story 1.7's line; session read | N/A |
| Create fallback | `access_changed` and a session read that cannot be checked | the form shows `access_changed`'s own message | N/A |
| Create no answer | reply held past the limit | story 1.7's no-answer line; the table read again | N/A |
| Demoted, Try again | the page's administrator demoted through the API, then a failed-then-retried read | standard user's text in place of the table; session read; promoted again, the table returns | N/A |
| Dialog closes | the session ends under the table and the same account signs in again in the dialog | the table is read again | N/A |
| Not a UUID | `/administration/projects/abc` | replaced by `/administration/projects`, no request for it | N/A |
| Create cancelled | Create project, Cancel | focus on Create project (WebKit included) | N/A |
| Styled on load | a reload at `/administration/projects`, the form opened | the form's fields and buttons have the projects list's styles | N/A |
| Standard user | Editor of a project at `/administration/projects` and `/administration/projects/<id>` | standard user's text and Go to Projects; no request to `/api/v1/projects/all` | N/A |
| Odd address | `/administration/projects/`, `/administration/projects/a/b` | replaced by `/administration/users` | N/A |
| Projects list unchanged | the list's create tests (existing `projects.spec.mjs`) | pass unchanged | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/administrationAddress.js` 1–45; `AdministrationPage.jsx` 68–74 (views), 76–79 (latch), 302–356 (main and list); `src/projects/ProjectsPage.jsx` 25–121 (`nameFault`, `CreateForm`), 311–320 (`created`); `projectsClient.js` `createProject`, `PROJECTS_MESSAGES`, `createdLine`; `usersClient.js` `getJson` pattern (copy its shape; do not change `usersClient.js`, which spec 4 owns).
- The members address: to keep files apart, **spec 2 does not create `ProjectMembers.jsx`** (spec 3a makes it, 3b extends it). At `{ view: 'members' }` it renders only the Back to Projects link in the section; spec 3a replaces that branch.
- Tests: `tests/administration-address.test.mjs` (extended); new `tests/projects-admin-client.test.mjs`; new `browser-tests/admin-projects.spec.mjs` (projects only on `signInServers(project)[1]`, names with the file's label, browser project and repeat); `browser-tests/administration.spec.mjs` 189, 196. `administration.css` for the table and form.

## Tasks & Acceptance

**Execution:**
- [x] Unit tests and browser tests first.
- [x] Address module; the extracted form (run `projects.spec.mjs` at once); the client; the page.

**Acceptance Criteria:**
- Criterion 1: → "List". Criterion 2: → "Table", "Create", "Empty", "Cap". Supporting 5: → "Standard user".
- D-1's view rules: → "Demoted, Try again", "Dialog closes", "Not a UUID". D-4's details: → "Create cancelled", "Styled on load", "Create no answer".
- Deferred I6: → "Create fallback". I7: the new page's focus effect has the open-modal guard (by reading, and one test that a reply arriving under My account moves no focus).

**Deliberate breakages:** the left-hand list without `aria-current`; the form duplicated rather than shared; the table read sent for a standard user.

## Verification

`npm run typecheck`, `npm test`, `npm run build` (no server change, so no `npm run test:server`); then `admin-projects.spec.mjs administration.spec.mjs projects.spec.mjs membership.spec.mjs users-invite.spec.mjs account-state.spec.mjs` in **one** invocation per browser project (Chromium, then WebKit iPhone), alone on the machine. A delayed reply (Create no answer) is tested with `page.route` holding the request past the client's limit, as `projects.spec.mjs` "Create, no answer" does.

## Done looks like

The matrix passes in both projects with axe clean, and the six named files pass together.

## Review Triage Log

Review of 2026-12-06: three layers, each a subagent on Opus (`opus`) at medium effort (Kevin's explicit instruction): Blind Hunter (13 findings, floor 10), Edge Case Hunter (4), Verification Gap (2 gaps, 1 other finding). The diff was taken from `bb151ac` (the tip of `story/1.12` this worktree was cut from), not from the frontmatter's `baseline_commit` `8ea67c1`, which predates spec 1 and was kept as the workflow requires. Every finding has one row. B = Blind Hunter, E = Edge Case Hunter, V = Verification Gap.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| V1 | No test reaches the fallback row (`read({ added })`) shown when the read after a create fails | medium | Gap, pre-verified: every route on `/api/v1/projects/all` in the file fails only the first load; removing the branch would fail no test | patch: a "Create, read fails" browser test |
| V2 | No test drives a Projects read answered as signed out (dialog, or the refusal's own message when the session read cannot be checked) | medium | Gap, pre-verified: only the create is refused signed out in the tests; `read()`'s `sessionLost` path is unexercised | patch: a browser test of both cases |
| V3 | `created()` moves focus to the status line at once when its read is superseded, and the newer read does not apply the fallback row | low | True: `read` returns null and `requestFocus` drops `waiting`. Reached only when another read starts in the few milliseconds of a create's read (a late success of an earlier no-answer create, say); the fix adds state carried across reads | rejected (unlikely in use; fix adds complexity) |
| B1 | A failed read after a create shows the table from the last read plus the row, with no failure line; one row if the table never loaded | low | True, and as the spec rules it ("the row from the reply if the read fails"), as the projects list does (D-4). The one-row case needs a failed first read then a successful create; keeping both the row and a failure line adds a state | rejected (as ruled; fix adds complexity) |
| B2 | The fallback row is appended, not placed by name, and its date is the browser's clock | low | The date is the spec's own `createdAt: now`; the order lasts only until the next read, which the server sorts | rejected (as specified; transient) |
| B3 | A read answered with another known refusal (`refused`) shows the connection line, not its own message | low | True, and the same as story 1.10's Users read (`AdministrationPage.jsx` `read`, which the spec says to copy): a GET of this route meets such refusals (`origin_refused` and the like) only in misuse | rejected (matches the Users read the spec copies) |
| B4 | `createdDate` slices `createdLine`'s output, so a rewording would break it silently | false | `tests/projects-admin-client.test.mjs` lines 54–55 pin the exact output ("3 December 2026"), so a rewording fails that test | rejected |
| B5 | `getJson` and its helpers are copied from `usersClient.js` | false | The spec's Code Map says to copy the shape and not change `usersClient.js`, which story 1.12 spec 4 owns (not yet built) | rejected |
| B6 | Superseded create read moves focus early | low | Same claim as V3 | rejected (as V3) |
| B7 | The members address has no heading and no axe check | low | A heading would be text `wording.md` does not give (the spec: only Back to Projects until spec 3a), so that part is rejected; the missing axe check is true and a direct addition | patch: `expectAccessible` at the members address |
| B8 | No `deferred-work.md` line for I6 and I7, task list not ticked | low | True when reviewed (the tasks were ticked before review closed) | patch, by the orchestrating session: dated "built" lines on entries 865 (I6's part) and 1003 (I7's part for spec 2's page) |
| B9 | The component logic has no tests (create read fails, superseded, promotion reached directly, `refused`) | low | The first is V1; superseded is V3; promotion after `administrator_only` is the "Demoted, Try again" test (the same effect, whatever made the read); `refused` is B3 | rejected (covered by V1, or as V3 and B3) |
| B10 | Weak or fragile browser assertions: "Create" checks `reads >= 1`; "Create no answer" pins exact counts; "Guard" does not close the dialog; "Not a UUID" filters on `"abc"` | low | The first is true and a direct correction. The exact counts are what the matrix's "no resend" needs and passed in every run; focus after the dialog closes is the dialog's own, tested by story 1.10; only this page's requests reach the route filter | patch: the "Create" test counts reads from just before Create; the rest rejected |
| B11 | `/administration/projects/` and multi-segment Projects addresses go to Users | false | The spec's Always rule and matrix row "Odd address" require exactly this (story 1.10's D-1) | rejected |
| B12 | Create project uses `users-button` while the shared form uses `projects-button`, and `projects.css` now reaches Administration | low | The form is moved unchanged with its own stylesheet by D-4 ("Styled on load" requires the projects list's styles); the page's own button follows Administration's | rejected (as ruled, cosmetic) |
| B13 | The members branch takes no `refresh` or `standardOnly`; the read's own 10-second no-answer is not browser-tested | false | The members branch is spec 3a's; a standard user never reaches it (the latch shows the standard user's text, "Standard user" test). The read's deadline is unit-tested (`projects-admin-client.test.mjs` line 129) | rejected |
| E1 | Superseded create read: fallback not applied, focus early | low | Same claim as V3 | rejected (as V3) |
| E2 | `retry()` requests no focus when its read is superseded, and the pressed Try again was unmounted, so focus falls to the body | low | True (`retry` sets loading, then `outcome` null skips `requestFocus`). A one-line direct correction | patch: focus the heading when the outcome is null |
| E3 | A read answered `administrator_only` while the form is open unmounts it, losing the name | low | Reached only when a table read (refresh, Try again, late success) answers `administrator_only` while the form is open; the create itself keeps the name (matrix "Create refused", tested) | rejected (unlikely in use; fix adds a branch) |
| E4 | `refused` message discarded | low | Same claim as B3 | rejected (as B3) |

No intent_gap, bad_spec or defer entry, so no loopback.

## Build Record

Built 2026-12-06 with `bmad-build` (story 1.12 build spec 2, Jira subtask SCRUM-324). The implementation was done by an Opus subagent from this spec; the five patch findings above were applied by the same subagent, and the orchestrating session then made the "Read fails" test answer its retried read with a mocked project, so it shows the matrix's table on a fresh server too (the subagent had loosened it to accept the empty line).

- **Decision, Claude's (not a ruling change):** `projects.css` is split. Imported whole by the shared form, Vite moved all of it into a shared `CreateProjectForm-*.css` chunk, so no `ProjectsPage-*.css` was built, which broke `projects.spec.mjs`'s "Chunk retry" test and the list's stylesheet retry. `projects.css` now holds only the buttons and the Create project form, unchanged, and is imported by `CreateProjectForm.jsx` (so "Styled on load" holds); the list page's own rules moved unchanged into a new `src/projects/projectsList.css`, imported by `ProjectsPage.jsx`. No rule's text or effect changed. Left as is: `main.jsx`'s page retry reloads only stylesheets named after the page, so a failed `CreateProjectForm-*.css` leaves the form unstyled until a reload, the same gap shared JS chunks already have.
- **Decision, Claude's:** "Dialog closes" ends the session through the API and learns it from a refused create, then signs in again in the dialog and checks the table is read again; a hidden-then-shown tab did not open the dialog in the test browser. The view's `refresh` is the page's `detailRefresh` count, which the page raises when either dialog closes as the same account.
- **Matrix:** every row is covered in `browser-tests/admin-projects.spec.mjs` (18 tests: the 15 page rows, the I7 guard test, "Create, read fails" and "Read signed out"); "Projects list unchanged" is `projects.spec.mjs`, unchanged and passing. Unit tests: `tests/administration-address.test.mjs` (extended; the pattern is pinned to `shared/projects.ts`'s by reading that file as text) and the new `tests/projects-admin-client.test.mjs`.
- **Checks on the final tree (in `site-studio/`, one at a time):** `npm run typecheck` clean; `npm test` 625 of 625 passed; `npm run test:server` 69 files and 1,164 tests passed (run although the spec needs it not, as the brief asked); `npm run build` succeeded (the existing chunk-size warning only). The six files (`admin-projects`, `administration`, `projects`, `membership`, `users-invite`, `account-state`) in one invocation per browser project: Chromium 83 passed (8.4 min), WebKit iPhone 83 passed (6.7 min), no flaky or retried test.
- **Deliberate breakages:** not tried by hand. Each is covered by a test that would fail: `aria-current` by "List" (and `administration.spec.mjs` line 191); a duplicated form by `projects.spec.mjs` and "Styled on load" sharing one component (a reviewer's reading); a read for a standard user by "Standard user", which counts requests to `/api/v1/projects/all`.
- **Not done here, by the orchestrator's brief:** `sprint-status.yaml` was not synced (the workflow's in-progress and review syncs were skipped). `deferred-work.md` gets dated "built" lines for entries 865 (I6's part) and 1003 (I7, spec 2's page) in a separate commit.
