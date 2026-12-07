---
title: "Story 1.12, spec 2: Projects in Administration"
type: 'feature'
created: '2026-12-06'
status: 'ready-for-dev'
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
- [ ] Unit tests and browser tests first.
- [ ] Address module; the extracted form (run `projects.spec.mjs` at once); the client; the page.

**Acceptance Criteria:**
- Criterion 1: → "List". Criterion 2: → "Table", "Create", "Empty", "Cap". Supporting 5: → "Standard user".
- D-1's view rules: → "Demoted, Try again", "Dialog closes", "Not a UUID". D-4's details: → "Create cancelled", "Styled on load", "Create no answer".
- Deferred I6: → "Create fallback". I7: the new page's focus effect has the open-modal guard (by reading, and one test that a reply arriving under My account moves no focus).

**Deliberate breakages:** the left-hand list without `aria-current`; the form duplicated rather than shared; the table read sent for a standard user.

## Verification

`npm run typecheck`, `npm test`, `npm run build` (no server change, so no `npm run test:server`); then `admin-projects.spec.mjs administration.spec.mjs projects.spec.mjs membership.spec.mjs users-invite.spec.mjs account-state.spec.mjs` in **one** invocation per browser project (Chromium, then WebKit iPhone), alone on the machine. A delayed reply (Create no answer) is tested with `page.route` holding the request past the client's limit, as `projects.spec.mjs` "Create, no answer" does.

## Done looks like

The matrix passes in both projects with axe clean, and the six named files pass together.
