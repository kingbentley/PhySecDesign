---
title: "Story 1.21, spec 8: Stylesheets, part B (Administration, Activity, Settings, projects)"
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

> Builds to D-2, D-3, D-4, D-13, D-15. Owns criteria 2, 7, 14; supports 9, 11, 13, 16. Needs spec 7. **Frozen 2026-12-12 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The comparisons' base is `8edcf38` unless the orchestrator's brief names another.
>
> Stylesheets, the ratchet's last lines, and helper calls. No application logic. No secret, access rule, route, server file or gate. Code-writing subagent: Sonnet 5.5; reviewers Opus.

## Intent

**Problem:** The part-B stylesheets still declare what the shared classes give, and keep 36 focus rules.

**Approach:** As spec 6, for `administration.css`, `activity.css`, `settings.css`, `projects.css`, `projectsList.css` and `project-page.css`; the style test's focus ratchet then holds no file, and only the listed exception remains anywhere.

## Boundaries & Constraints

**Always:**
- Files: `src/admin/administration.css` (22 focus rules), `src/admin/activity.css` (3), `src/admin/settings.css` (3), `src/projects/projects.css` (2), `src/projects/projectsList.css` (3), `src/projects/project-page.css` (3).
- Delete exactly the **Moves** declarations of `class-map.md` section 4 for these files (a rule left empty is deleted), and every focus rule; diff-read each file against the rows. Residuals X2 to X6, X9 and X10 stay exactly as written; the alternative field border colours and the chips' status colours stay.
- `tests/style-tokens.test.mjs`: remove the last six `FOCUS_LISTED` lines and the list itself if empty (keep the code path, with a comment that a new entry is not allowed: new screens use `components.css`).
- `expectSharedClasses(page)` once per screen in desktop Chromium, in: `administration.spec.mjs` (Users), `users-links.spec.mjs`, `user-detail.spec.mjs` (with the reset link panel shown), `admin-projects.spec.mjs`, `project-members.spec.mjs`, `activity.spec.mjs`, `settings.spec.mjs` (Settings; with the Remove key dialog open, `except: ['.settings-dialog']` (D-10 (a))), `projects.spec.mjs` (the list; the create form), `project-page.spec.mjs` (the project page's own frame; the prototype workspace state `within: '.account-menu'`).
- Both comparers against the base for all 47 states: only the expected `ui-` tokens added; 0 computed differences.
- `evidence.md`: per file, declarations and focus rules deleted (counts matching `class-map.md`), comparisons, browser results.

**Ask First / Never:** as spec 6, for part B.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| `.users-button` after | `{gap:8px;min-height:40px;padding:0 18px;font-size:15px}` |
| `.users-button.secondary`, `.users-button:hover` | deleted (empty) |
| `.activity-field input[aria-invalid=true]` | unchanged (X2) |
| `rg ":focus" src/**/*.css` outside `components.css` and the prototype files | only `account-menu.css`'s exception |
| The style test | passes with no Epic 1 file listed |

## Code Map

- The six stylesheets above; `tests/style-tokens.test.mjs` (list); the nine browser files above (helper import and calls); `evidence.md`.

## Tasks & Acceptance

1. [ ] Deletions file by file; focus rules.
2. [ ] Ratchet emptied; `npm test`.
3. [ ] Helper calls; comparisons; `evidence.md`.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture; both comparers against the base, all 47 states.
- Browser files, each project alone on the machine: the nine above, plus `user-detail-security.spec.mjs`, `membership.spec.mjs`, `projects-standard-create.spec.mjs`, `project-data.spec.mjs`.

## Done looks like

Every Epic 1 stylesheet holds only what the shared classes leave to it, no focus rule remains outside `components.css` but the one exception, and every screen is unchanged.
