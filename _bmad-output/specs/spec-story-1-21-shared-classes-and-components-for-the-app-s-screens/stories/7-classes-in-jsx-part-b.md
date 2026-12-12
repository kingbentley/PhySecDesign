---
title: "Story 1.21, spec 7: Shared classes in the JSX, part B (Administration, Activity, Settings, projects)"
type: 'refactor'
created: '2026-12-12'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/class-map.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/brownfield.md'
---

> Builds to D-2, D-4, D-6, D-8, D-9, D-10. Supports criteria 2, 7, 13, 14, 16. Needs spec 6. **Frozen 2026-12-12 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The comparisons' base is `8edcf38` unless the orchestrator's brief names another.
>
> JSX `className` values only. No stylesheet, no logic. No secret, access rule, route, server file or gate. Code-writing subagent: Sonnet 5.5; reviewers Opus.

## Intent

**Problem:** The part-B screens' elements do not yet carry their shared classes.

**Approach:** As spec 5, for Administration (Users, unused links, user detail and reset link, Projects, members, Activity, Settings) and the projects pages.

## Boundaries & Constraints

**Always:**
- Files: `src/admin/AdministrationPage.jsx`, `UsersTable.jsx`, `UnusedLinks.jsx`, `UserDetail.jsx`, `ResetLinkPanel.jsx`, `ProjectsAdmin.jsx`, `ProjectMembers.jsx`, `ActivityPage.jsx`, `SettingsPage.jsx`; `src/projects/CreateProjectForm.jsx`, `ProjectsPage.jsx`, `ProjectPage.jsx`.
- For each element, the rows of `class-map.md` section 3 (buttons: `users-button` primary or secondary, `projects-button`, `project-page-button`; `ui-button-busy-dim` on exactly the `users-button`s inside `.project-members`, `.activity-more`, `.settings-actions`, `.settings-status-area`, and on `users-links-cancel` (D-4; not the `.activity-export` buttons, X10); fields, hints and errors: Activity, members, Settings, the user detail's two inputs, the reset link field, the create-project field; `ui-choice ui-focus-ring` on the Settings checkbox and `ui-choice` on the members radio buttons (no `ui-focus-ring`: D-8 (a)); chips `users-chip`, `activity-mark`; `ui-notice` on the `<p>` inside `projects-admin-status`, `project-members-status`, `activity-status`, `projects-status`, `settings-status`; `ui-alert` on the `<p>` inside `projects-form-alert`) and section 6's lists A and B for these files. D-8: `UserDetail.jsx` 140's links and `ProjectMembers.jsx` 600's radio buttons get no focus class (D-8 (a)). D-10: the Settings dialog element gets no shared class; its two buttons do (`ui-button ui-button-primary`, `ui-button ui-button-secondary`).
- Where a page renders a status `<p>` through a small component (for example a `Line`), the class goes on that `<p>`; the build names each place in `evidence.md`.
- `compare-dom --expect` against the base for all 47 states (only the expected `ui-` tokens added) and `compare-computed` (plain and forced): 0 differences.
- `evidence.md`: elements changed per file; comparison summaries.

**Ask First / Never:** as spec 5, for part B.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Members page Save while saving | `ui-button ui-button-primary ui-button-busy-dim users-button`, dimmed as before |
| A `users-button` on the user detail while busy | no `ui-button-busy-dim`; its own `.55` look (X6) |
| Settings status line | its `<p>` carries `ui-notice` |
| Activity's failed-event chip | `ui-chip activity-mark activity-mark-failed`, its colours unchanged |

## Code Map

- The 12 files above; `evidence.md`.

## Tasks & Acceptance

1. [ ] Classes added file by file, diffs read against `class-map.md`.
2. [ ] Comparisons. Acceptance: only listed `ui-` tokens; 0 computed differences.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture of this tree; both comparers against the base.
- Browser files, each project alone on the machine: `administration.spec.mjs`, `users-links.spec.mjs`, `user-detail.spec.mjs`, `user-detail-security.spec.mjs`, `admin-projects.spec.mjs`, `project-members.spec.mjs`, `membership.spec.mjs`, `activity.spec.mjs`, `settings.spec.mjs`, `projects.spec.mjs`, `projects-standard-create.spec.mjs`, `project-page.spec.mjs`, `project-data.spec.mjs`.

## Done looks like

Every part-B element carries its shared classes, and nothing a user or a test can see has changed.
