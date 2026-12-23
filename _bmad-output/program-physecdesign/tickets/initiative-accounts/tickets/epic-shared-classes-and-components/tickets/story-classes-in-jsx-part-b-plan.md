---
ticket: 7
title: "Story 1.21, spec 7: Shared classes in the JSX, part B (Administration, Activity, Settings, projects)"
type: 'refactor'
created: '2026-12-12'
status: 'done'
route: 'dispatch'
baseline_revision: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/class-map.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/brownfield.md'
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

1. [x] Classes added file by file, diffs read against `class-map.md`.
2. [x] Comparisons. Acceptance: only listed `ui-` tokens; 0 computed differences.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture of this tree; both comparers against the base.
- Browser files, each project alone on the machine: `administration.spec.mjs`, `users-links.spec.mjs`, `user-detail.spec.mjs`, `user-detail-security.spec.mjs`, `admin-projects.spec.mjs`, `project-members.spec.mjs`, `membership.spec.mjs`, `activity.spec.mjs`, `settings.spec.mjs`, `projects.spec.mjs`, `projects-standard-create.spec.mjs`, `project-page.spec.mjs`, `project-data.spec.mjs`.

## Done looks like

Every part-B element carries its shared classes, and nothing a user or a test can see has changed.

## Review Triage Log

Review of 2026-12-13: three layers started with `model: opus`, effort medium (Blind Hunter B1–B10, Edge Case Hunter: no findings, Verification Gap V1 and no other finding), over the diff of this spec against `c501945`, the worktree's start (builds 1, 2, 10, 3, 4, 5 and 6 were reviewed in their own sessions; the frontmatter's `baseline_commit` `8edcf38` is the comparisons' base). Each layer reported Opus 5.5 and thought its effort looked low. No patch round: no finding needed a code change. Nothing was written to `deferred-work.md` (the orchestrator's brief forbids it); the open item is in the build report.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1, B2 | `evidence.md` has no spec 7 section; the status is `in-review` with the tasks unticked | false | The review ran on the diff before step 5; `evidence.md`'s "Spec 7" section records the elements per file, the comparisons (both at 0 differences) and the browser files; the tasks are ticked | rejected |
| B3 | The `Line` placements are not named in `evidence.md` | false | `evidence.md`'s "Spec 7" names both: `CreateProjectForm.jsx`'s `Line` (the `projects-form-alert` `<p>` and, through `ProjectsPage.jsx`, the `projects-status` `<p>`) and `UserDetail.jsx`'s `Line` (an alert with `tabIndex`, list B, `ui-focus-target`; no row gives it `ui-alert`) | rejected |
| B4 | `Line` gives `ui-notice` to any role other than `alert` | low | `Line` has two callers, `role="alert"` and `role="status"`; each gets its section 3 class (read in the code; no captured state shows either `<p>`, so the DOM comparison does not see them). A guard for a third caller adds a branch for a use that does not exist | rejected |
| B5 | `ui-button-busy-dim` on buttons that never set `aria-disabled` (the members' Try again and Cancel, Activity's older Try again) | false | D-4 and section 3: "every `users-button` inside `.project-members`, `.activity-more`, `.settings-actions` and `.settings-status-area`"; `expected-ui-classes.json` gives it by container; the modifier acts only on `aria-disabled`, so it is inert there (0 computed differences); spec 5 gave `ui-button-busy-fill` to every use the same way | rejected |
| B6 | `ui-focus-target` on the two Activity `h2`s, which the app never focuses | low | Section 6 list B names "the Users and Activity sections'" `h2`s; the build session ruled the class on (as spec 5 did for the four form `h1`s section 6 names); inert without focus (0 computed differences). Correcting the map is a planning change, not this build's | rejected (recorded in the report) |
| B7 | `ui-field-error` and `ui-field-hint` on messages that are not a field's (Activity's older-entries failure, `activity-note`, `user-detail-hint`) | false | Section 2 lists `activity-error`, `activity-note` and `user-detail-hint` as members by screen class; the shared classes hold colour or weight only, and the screen rules keep X3 and X4 | rejected |
| B8 | `users-invite-error`, `user-detail-line`'s alert `<p>` and `activity-export-failed` look like errors but get no class and no ruling | false | None is a member in section 2 (which lists each family's members by name) and none has a row in section 3; as spec 5's B2 (`two-step-modal-error`), they keep their markup; the `user-detail-line` `<p>` takes `ui-focus-target` from list B | rejected |
| B9 | Status lines with no ruling (`project-page-quiet`, `projects-admin-quiet`, `activity-export-status`) | false | `ui-notice`'s five members are named in section 2; these are not among them and take no focus; section 7 is not a complete list of what is left plain | rejected |
| B10 | No source comment marks D-8's two elements | low | Comments are not `className` values (spec 5's Never); the deny rules of `compare-dom --expect` refuse a focus class on both, and section 6 lists them | rejected |
| V1 | Part B's variant, modifier, notice, chip, hint, error and focus classes are checked only by the local capture, not in CI | medium | True, the same root as spec 5's V1 and spec 6's B3–B5: no part-B browser file calls `expectSharedClasses` yet (spec 8 adds the calls), and the helper never judges notices, chips, hints, errors or focus classes. No harm today: the part-B screen rules still give every look | defer (not written to `deferred-work.md`, per the brief: in the build report, for spec 8 and the orchestrator) |
| E | (none) | — | The edge-case layer found no unhandled path and confirmed D-4's placement, D-8's three elements and the `Line` callers | — |
