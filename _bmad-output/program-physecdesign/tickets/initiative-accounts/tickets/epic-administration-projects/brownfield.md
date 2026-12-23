# Brownfield notes: the code story 1.12 changes

What stories 1.1 to 1.11 left in `site-studio/`, read on 2026-12-06 at `8ea67c1` (`develop`, story 1.11 merged by pull request 23 and marked done). Paths are under `site-studio/`; line numbers as read that day, by hand. Nothing here is built for story 1.12. **None of these exists yet:** a Projects item in Administration, an administrator's read of every project with member counts, any page that calls the membership routes, a way to rename or remove a project.

## Membership on the server (story 1.8; used unchanged, D-11)

- **Table** (`server/installation/membershipStore.ts` 41–55): `project_members(project_id, account_id, role NULL|'editor'|'viewer', version, added_by, added_by_name, added_via, added_at, PK(project_id, account_id))`, index on `account_id`. A removal keeps the row with `role = NULL` and the next version; an add after a removal reuses it with the next version (story 1.8's D-1).
- **Store**: `membershipRow` (83, the gate's one read), `members(projectId)` (100: rows with a role, joined to `users`, sorted by `NAME_ORDER` then email; each `{ accountId, name, email, role, version, addedAt, active }`), `addMember` (133: refuses `account_not_found`, `account_deactivated`, `member_exists`, in that order), `addFromInvitation` (166), `changeRole` (187: `membership_changed` for no row, a removed row or another version; the same role keeps the version), `removeMember` (204: `membership_changed` likewise).
- **Routes** (`shared/routes.ts` 768–826), all `administratorOnly` with project field `projectId`: `projectMembers` GET `/api/v1/project/members` (no page binding), `projectMemberAdd` POST `/api/v1/project/members` `{ accountId, projectId, memberId, role }`, `projectMemberRole` POST `/api/v1/project/members/role` (+ `version`), `projectMemberRemove` POST `/api/v1/project/members/remove` (+ `version`); each change binds the page's account and counts as use. Schemas in `shared/projects.ts` 49–103: `projectMember` (no `active`), `projectMembersItem` (adds `addedAt`, `active`), `projectMemberRemoveReply` `{ removed: true }` (no version).
- **Handlers** (`server/api/handlers.ts` 916–960): the read retried once (`idempotent: true`), changes never retried. **Operations** (`server/installation/Installation.ts` 125–137 `MEMBERSHIP_ROUTES` and inputs; 509–545 the four registrations through `this.gated`).
- **Refusal texts** (`shared/refusal.ts` 143–154): `project_not_found`, `member_exists`, `account_not_found`, `membership_changed` ("… Read the members again."), `account_deactivated`.
- **Tests that pin them**: `server-tests/membership-routes.test.ts`, `membership-store.test.ts`, `gate-input-and-via.test.ts`, `route-classes.test.ts`, `signin-declarations.test.ts`. A standard user, an Editor of the project included, is refused `administrator_only` on each route, before the project is looked at (deferred entry 802, closed). No client calls these routes; `browser-tests/membership.spec.mjs` calls them through the API.

## The gate and administrators (story 1.8's D-3, D-11)

- `server/installation/gate.ts` `decide` 147–187: for a route naming a project, `membershipRow` is the stored role and `membership` is `"editor"` for any administrator (174); `seesAllProjects` is true for an administrator (184). An administrator-only route refuses a standard account `administrator_only` (167) before `project_not_found` (172). Story 1.11's set-up-only refusal (163) applies to every gated route outside `SETUP_ONLY_ROUTES`, so the new read is refused `two_step_setup_required` for a confined session with no change.
- The members read therefore answers an administrator's **stored** role while the gate admits them as Editor (accepted limit 1.8 row 15; D-9).

## Projects (story 1.7; the read D-2 adds beside them)

- **Table** (`server/installation/projectStore.ts` 31–40): `projects(id, name, created_by, created_by_name, created_via, created_at)`; `NAME_ORDER` (64), `sortProjects` (73: name, creation time, id).
- **Store**: `listProjects` (98: an administrator gets every project as `editor` and `canCreate: true`; a standard user only memberships with a role), `createProject` (132), `projectRecord` (163). The pattern for a new read: `identify` (the only await), `decideAt`, `decide`, then the read, in one step.
- **Routes**: `projects` GET `/api/v1/projects` (730, class `read`), `projectCreate` POST `/api/v1/projects` (744, `administratorOnly`, `bindsAccount`, `countsAsUse`), `project` GET `/api/v1/project?id=` (758, class `read`, project field `id`; an administrator passes as Editor). `PROJECT_ROUTES` (`Installation.ts` 144–148), operations 480–508; handlers 884–914.
- **Operation sweeps**: tests that list every installation operation and call each, so a new operation must be added to them: `server-tests/setup-store.test.ts` (636), `signin-store.test.ts` (864, 975, 1138), `two-step-store.test.ts` (1169), and the others that name `listProjects` (`account-store.test.ts`, `invitation-store.test.ts`, `invitation-routes.test.ts`, `project-routes.test.ts`; each to be checked by the build). Certain: `project-store.test.ts` 418 pins `PROJECT_ROUTES` with `toEqual`, and its `others` list at 446 names every gated route beside them; both gain the new operation and route (review A14).

## Accounts read (story 1.10; D-6's person list, D-17)

- `server/installation/accountAdminStore.ts` `USERS_READ_COLUMNS` 127–130: `project_count` counts `project_members` rows with a role and **no** check that the project exists (deferred entry 907; D-17). `accounts(now)` 162 (capped at 2,000 by `name COLLATE NOCASE, email`, `accountsTruncated`), `detail(userId, now)` 198 (each membership joined to `projects`, for administrators too, sorted by `sortProjects`). Test: `server-tests/account-users-read.test.ts`.
- `src/admin/usersClient.js`: `readUsers` 207 (GET `/api/v1/accounts` through `getJson` 178, which calls `noteTwoStepSetupRequired`), `USERS_MESSAGES` 18 (`allProjects` "All projects", `accountsCapped`), `projectsText` 62, `roleText` 42, date helpers 75–116, `DETAIL_MESSAGES` 262 (`projects: 'Projects:'`, `memberRoles`, `confirmRole` 287–293 with "They keep only the projects they are a member of, and invitations they sent stop working."), `changeOutcome` 365 (story 1.10's D-17, D-18 mapping), `notSaved` 256.
- `src/admin/UserDetail.jsx` `Memberships` 126–140: "Projects: All projects" for an administrator; otherwise each membership as text "‹name› — ‹role›" (D-10, D-18 change it). Its focus layout effect has no open-modal guard (deferred entry 1003).
- `src/admin/UsersTable.jsx`: `StateChip` 18, `TwoStepChip` 41, `RoleChip` 51, names link with `userPath` (82).

## Administration page (stories 1.10, 1.11)

- `src/admin/administrationAddress.js` (45 lines, no imports so `tests/administration-address.test.mjs` loads it): `ADMINISTRATION_PATH`, `USERS_PATH`, `isAdministrationPath`, `administrationView` 26 (`users`, `detail`, else `replace` by `/administration/users`), `userPath` 43.
- `src/admin/AdministrationPage.jsx` (379 lines): the view switch 68–74; the latch 76–79 (story 1.10's D-17); the Users read 160–190; reads again when a dialog over it closes 213–222; the focus layout effect with the open-modal guard 227–238; Unused links' cancel 245–290; the left-hand list 319–324 (one item, Users, `aria-current` `page` or `true`); the detail in place 325–333; the standard user's text 302–307 (`TEXT.standardOnly`, link "Go to Projects"). `src/main.jsx` 467–470 renders it for every signed-in `/administration` address (lazy, 111–112).
- `src/admin/administration.css`: the list 15–18, tables and chips; story 1.12 adds its own rules.

## Projects list page (story 1.7; D-4's extraction)

- `src/projects/ProjectsPage.jsx` (382 lines): `nameFault` 25, `Line` 31, `CreateForm` 44–121 (the form, its in-flight guard, outcomes, `onCreated`, `onUnsettled`, `onLateSuccess`, `onSessionLost`, `onAccountChanged`), the page 129–382 (the status line `role="status"` `.projects-status` 377; `created()` 311 adds the row from the reply when the read fails).
- The form's classes (`projects-form`, `projects-field`, `projects-button`) live in `src/projects/projects.css`, which only `ProjectsPage.jsx` imports (8); the extracted form must import it so a load straight into Administration is styled (review A5).
- `src/projects/projectsClient.js`: `PROJECTS_MESSAGES` 20 (the reused texts), `createdLine` 65, `listOutcome` 77, `createOutcome` 99, `readProjects` 131, `createProject` 166 (never resent; `onLateSuccess` after a time-out), `readProject` 233 (the `project` read the members page reuses), `recordOutcome` 222.

## Shared files between this story's build specs

| File | Specs | Each spec's part |
|---|---|---|
| `src/admin/AdministrationPage.jsx` | 2, 3a, 3b | 2: the Projects item, the projects view and its reads; 3a: rendering the members page at a project's address; 3b: passing it the `refresh` signal |
| `src/admin/administration.css` | 2, 3a, 3b | 2: the Projects table and its form; 3a: the members page; 3b: the Remove step, if needed |
| `src/admin/ProjectMembers.jsx`, `browser-tests/project-members.spec.mjs` | 3a, 3b | 3a makes them (page, add, role); 3b adds Remove, no answer, held controls, refresh, guard and their rows |
| `src/admin/membersClient.js`, `tests/members-client.test.mjs` | 3a (3b only if Remove's send was left untested) | 3a: the whole client and its mappings |
| `src/admin/administrationAddress.js` | 2 (3a, 3b and 4 import only) | 2: the new paths and views |
| `src/admin/usersClient.js` | 4 (2 copies `getJson`'s shape without changing the file; 3a imports `readUsers`) | 4: the detail's new texts |

Each spec's own files are listed in its Code Map; this table holds only the files more than one spec touches.

## Older tests at risk (story 1.11's lesson)

- `browser-tests/administration.spec.mjs` 189 expects the left-hand list's links to be exactly `["Users"]`, and 196 finds `getByRole("link", { name: "Projects" })` page-wide, meaning the account menu's Projects: with a Projects item in the left-hand list both break (strict-mode duplicate). Spec 2 updates both: 189 to `["Users", "Projects"]`, 196 scoped as other files already scope that link, `page.getByRole("group", { name: "Account" }).getByRole("link", { name: "Projects" })` (`project-page.spec.mjs` 124).
- `browser-tests/projects.spec.mjs` 707 asserts the **first** sign-in server's list stays empty: every project this story's tests make goes on `signInServers(project)[1]`.
- `browser-tests/membership.spec.mjs` and `projects.spec.mjs` find their projects by id or by names no other file uses (`namesFor`); a bare `getByRole("status")` already matches two regions (the reset notice's live region, story 1.11), hence their `projectsStatus` helper. New pages must give their status line its own class and tests must scope by it.
- `browser-tests/users-invite.spec.mjs` lists every project of the second server in the invite panel's projects section; new projects lengthen it but no test counts it (to be confirmed by running it with spec 2).
- Accepted limit 1.9 row 12: tests break if the second server's administrator has exactly one project (a landing then opens it): tests that land at `/` keep that in mind; the second server already holds several projects from other files.
- `browser-tests/user-detail.spec.mjs` and `user-detail-security.spec.mjs` read the detail's membership text, which spec 4 turns into links with the same text. `user-detail.spec.mjs` 286 pins an administrator's "Projects: All projects" exactly: it changes with D-10 (review A1). `tests/users-client.test.mjs` 234 pins `confirmRole`'s standard text; D-10 adds its paragraph separately, so that test stays.
- Every spec that adds links or names (project names, member names on the members page, membership links in the detail) searches its co-run files for page-wide `getByRole("link", { name: … })` and `getByText` locators that the new elements could match, and scopes them (review E24).
- Specs 3a and 3b make accounts and projects on the second server: `users-invite.spec.mjs` (which lists every project) and `administration.spec.mjs` (which reads the Users table) run with it.
