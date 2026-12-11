---
title: "Story 1.15, spec 4: Projects created by standard users"
type: 'feature'
created: '2026-12-10'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '15bd21a'
story_key: '1-15-settings-installation-sign-in-and-maps'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/brownfield.md'
---

> Builds to D-7, D-8 (both Kevin's), D-11 (`project_created`). Needs spec 3. Owns criteria 8, 13. **Frozen 2026-12-10 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Only administrators can create projects, whatever the setting says.

**Approach:** `projectCreate` becomes person only with one gate rule reading the setting; a standard creator becomes Editor in the same step; the list's `canCreate` and the entry's mark follow.

## Boundaries & Constraints

**Always:**
- `shared/routes.ts`: `projectCreate` class `personOnly` (still `bindsAccount`, `countsAsUse: true`), summary from `wording.md`; the comment naming story 1.15 updated.
- `gate.ts`: one exported function `mayCreateProject(role, standardUsersCreate)`; in `decide`, for route `projectCreate` only, a standard account while `SettingsStore.standardUsersCreate()` is false → `administrator_only`, after the account-binding check (the gate holds the settings store since spec 3).
- `projectStore.ts`: `canCreate` from `mayCreateProject` in the list's step; in `createProject`'s step, for a standard creator, a `project_members` row through a new `MembershipStore.addCreator(projectId, actor, at)` (editor, version 1, added by the creator at the deciding time) that writes no activity entry and makes none of `addMember`'s checks; the `project_created` entry marked `viaAdministration` when the creator is an administrator, with `creatorMadeEditor: true` for a standard creator; `shared/activity.ts` gains that detail flag and its words.
- `src/projects/ProjectsPage.jsx`, `CreateProjectForm.jsx` and `projectsClient.js`: the lines of `wording.md`'s "Projects list"; Create project shown from `canCreate`; the empty-list text chosen by the account's role (154's role effect stops setting `canCreate` from the role and reads the list instead; 239 picks by role); after a create refused `administrator_only`, the session read runs as now, and when it still answers a standard user the form shows the new line and the list is read again (so `canCreate` is current), while a demoted administrator keeps story 1.9's D-10 behaviour.
- Tests first: `server-tests/project-creation-setting.test.ts`; `tests/activity-describe.test.mjs` (the `project_created` variant); `browser-tests/projects-standard-create.spec.mjs`, which turns the setting on through the API and puts it back in `afterEach` (D-19), ending with a check that it is off; `route-classes.test.ts`, `activity-administration.test.ts` and the older project tests updated only where `brownfield.md` says.

**Ask First:** a rate limit; a new refusal code.

**Never:** an access check for creation in the store; a membership row for an administrator's creation; a `member_added` entry for the creator; a change to member routes' classes; leaving the setting on after a browser test.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Off (default) | a standard user's list; a standard user's create | `canCreate: false`; create refused, nothing written, no entry | administrator_only |
| On (criterion 8) | the setting on; a standard user's list; their create | `canCreate: true`; project created; an Editor row for them; the list answers it with role `editor`; exactly one entry, "Project: ‹name›. The creator became its Editor.", without the Administrative change mark | N/A |
| Empty list | the setting on; a standard user with no project | "No projects yet. Create one, or ask an administrator to add you to a project." and Create project | N/A |
| Cannot add members (criterion 8) | that creator adds a member to their project | refused | administrator_only |
| Editor works | that creator reads their project | admitted as Editor | N/A |
| Administrator | an administrator creates, setting off or on | created; no membership row; entry marked Administrative change | N/A |
| Turned off (criterion 13) | the setting on; two projects created by standard users with members added by an administrator; the setting turned off | every project, Editor row and member unchanged; the creators still open their projects as Editor; a new create refused | administrator_only |
| Turned off meanwhile | the list read with the setting on; the setting turned off; the create sent | refused; the page's form shows "Not created: only an administrator can create projects on this installation now." | administrator_only |
| Demoted | an administrator demoted while the setting is on | can still create, as a standard user (Deferred I15) | N/A |
| Token | (story 1.19) | person only: tokens refused when 1.19 builds them | N/A |
| Browser (criterion 8) | an administrator turns the setting on through the API; a standard user opens the projects list | sees Create project, creates one, opens it; axe on the list unchanged; the setting put back afterwards | N/A |
| Browser, turned off meanwhile | the list shown with Create project; the setting turned off through the API; the user creates | the new line; Create project gone after the list's re-read | N/A |

</frozen-after-approval>

## Code Map

- `shared/routes.ts` 772–787; `gate.ts` 147–190; `projectStore.ts` 101–124, 172–219; `membershipStore.ts` 50–60, 145–174 (`addMember`, which writes `member_added`: not reused); `src/projects/ProjectsPage.jsx` 45, 150–156, 239, 272; `CreateProjectForm.jsx` 70–80; `projectsClient.js` 105–110; `server-tests/project-routes.test.ts`, `project-store.test.ts`, `activity-administration.test.ts`, `route-classes.test.ts`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] The class; the gate rule; `canCreate`; the Editor row; the entry; the page lines.

**Acceptance Criteria:**
- Criterion 8: "On", "Cannot add members", "Editor works", "Browser". Criterion 13: "Turned off".
- Deferred I1, I12, I14, I15, I17.

**Deliberate breakages:** the rule checked in the store instead of the gate; no Editor row; the mark from the route's class.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; `npx playwright test --config browser-tests/playwright.config.mjs projects-standard-create projects membership admin-projects` in each project.

## Done looks like

The matrix passes, in Chromium and WebKit iPhone for the browser row; the route sweeps list `projectCreate` as person only.
