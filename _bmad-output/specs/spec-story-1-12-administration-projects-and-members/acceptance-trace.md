# Acceptance trace: story 1.12 criteria to capabilities and specs

The 5 criteria of story 1.12 (epics draft 0.7, "### Story 1.12: Administration: projects and members"), numbered in the story's order: 4 Core, 1 Refusals and edge cases. The story has no Limits and values or Access and restore group; standing rule 9's statement is D-15. Each criterion has the capability whose `success` proves it and the **one** spec that owns it; other specs supply building-block tests under "Supporting". The criteria are shortened; the story's wording governs. "Where checked": S = server test in Cloudflare's runtime (`server-tests/`), B = Playwright in desktop Chromium and WebKit iPhone (`browser-tests/`), U = Node unit test (`tests/`). Test files are new unless marked (existing). Draft: the decisions cited are recommendations awaiting rulings.

Specs, in build order: 1 `1-the-projects-read`; 2 `2-projects-in-administration`; 3 `3-a-projects-members`; 4 `4-administrators-memberships-in-a-users-detail`.

| # | Group | Criterion (short) | CAP | Where checked, evidence | Owner | Supporting |
|---|---|---|---|---|---|---|
| 1 | Core | Administration's left-hand list gains Projects | CAP-1 | B: `admin-projects.spec.mjs`: the list's links are Users and Projects; Projects opens `/administration/projects` and is marked current there, `aria-current="true"` at a project's members; a reload keeps the address; `administration.spec.mjs` (existing, 189 and 196 updated); U: `administration-address.test.mjs` (existing, extended) | 2 | |
| 2 | Core | The Projects table shows every project with its name, members and creation date, and has Create project | CAP-1, CAP-2 | B: `admin-projects.spec.mjs`: projects made through the API appear with their stored name, "None" / "1 member" / "‹n› members" and date; Create project makes one, the row appears without a reload with focus on its link and "Project created."; axe. S: `projects-overview.test.ts`: every project, sorted, counts including a deactivated member and an administrator member, the cap | 2 | 1 (S) |
| 3 | Core | A project's row opens its members: add as Editor or Viewer, change a role, remove | CAP-3 | B: `project-members.spec.mjs`: the row's link opens `/administration/projects/<id>`; add one person as Editor and one as Viewer; Make Viewer / Make Editor; Remove; each status, the table read again; the member's own projects list then shows the new role (accepted limit 1.8 row 23); axe | 3 | 1 (S: counts) |
| 4 | Core | Removing explains that the person's earlier entries stay | CAP-4 | B: `project-members.spec.mjs`: Remove opens the step with "They can no longer open this project. Everything they entered in it stays, with their name on it." and sends nothing until confirmed; Cancel sends nothing and returns focus | 3 | |
| 5 | Refusals | The members controls are absent for a standard user who is the project's Editor | CAP-5 | B: `project-members.spec.mjs`: a standard Editor of a project at `/administration/projects` and at the project's members address sees the standard user's text with Go to Projects and the page sends no request to `/api/v1/projects/all`, `/api/v1/project/members` or `/api/v1/accounts`; on `/projects` and the project's page no Add a member, Make, Remove or Members control. S (existing): `membership-routes.test.ts` refuses an Editor `administrator_only` on each route. S: `projects-overview.test.ts` refuses a standard user | 3 | 1 (S: `allProjects` refused), 2 (B: `/administration/projects` for a standard user) |

## Criteria that are ambiguous, contradict a ruling, or cannot be met as written

- **Criterion 5** names no screen. Read by D-14 (Flag) as "no members control anywhere"; the only screen with members controls is Administration, which story 1.10 already shuts to standard users. Option (b) (a members panel on the project page) has no source.
- **Criterion 2**, "members": a count or the names? D-2 recommends a count in the table, the names on the members page (UX S-31 says "members" with no more). Not a contradiction.
- **Criterion 4**: no project holds entries on the server until story 2.1, so "the person's earlier entries stay" can be shown only as the text; that it is true follows from story 1.8's D-8 (records carry the actor's name at the time) and from removal keeping the membership row (`removeMember`). Limit 4 in `decisions.md`.
- **Criterion 3** and Kevin's open question: whether "add a user" includes administrators is settled only by D-9 (Kevin's). Story 1.19's "An administrator becomes a member of a project as anyone else does, through the project's members" (CG-10) supports including them; nothing contradicts it.
- No criterion contradicts an earlier ruling. Story 1.8's D-11 (administrators shown as Editor on the projects list) is unchanged by D-9.

## Capabilities with no criterion of their own

- **CAP-6** (D-9, D-10, Kevin's) answers Kevin's open question and deferred entry 932; spec 3 builds D-9's page, spec 4 D-10's detail and demotion step.
- **CAP-7** carries `deferred-intake.md`'s verdicts.
