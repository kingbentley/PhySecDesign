---
ticket: 8
title: "Story 1.21, spec 8: Stylesheets, part B (Administration, Activity, Settings, projects)"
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

1. [x] Deletions file by file; focus rules.
2. [x] Ratchet emptied; `npm test`.
3. [x] Helper calls; comparisons; `evidence.md`.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture; both comparers against the base, all 47 states.
- Browser files, each project alone on the machine: the nine above, plus `user-detail-security.spec.mjs`, `membership.spec.mjs`, `projects-standard-create.spec.mjs`, `project-data.spec.mjs`.

## Done looks like

Every Epic 1 stylesheet holds only what the shared classes leave to it, no focus rule remains outside `components.css` but the one exception, and every screen is unchanged.

## Review Triage Log

Review of 2026-12-13: three layers started with `model: opus`, effort medium (Blind Hunter B1–B13, Edge Case Hunter E1–E5, Verification Gap V1 and two other findings), over the diff of this build against `fe18a97`, the worktree's start (the frontmatter's `baseline_commit` `8edcf38` is the comparisons' base). Each layer reported Opus 5.5. None could see its effort; one thought its run looked low. One patch round (P1–P9), sent to the same implementer. Nothing was written to `deferred-work.md` (the orchestrator's brief forbids it); the open items are in the build report.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1, V-o1 | The helper call in `user-detail.spec.mjs` runs before any reset link exists, so the panel is never checked in a browser | low | True: no test in `user-detail.spec.mjs` shows the panel; only `user-detail-security.spec.mjs` does. The orchestrator ruled (2026-12-13) that this file joins the scope for the import and one call | patch (P1) |
| B2, V-o2 | `evidence.md` has no spec 8 section; the tasks are unticked | false | The review ran on the diff before step 5; the capture and comparisons had already run (0 differences); the section and the ticks are written in step 5 | rejected |
| B3 | `tests/shared-class-pairs.test.mjs` is outside the Code Map and recorded nowhere | false | Added to this build's scope by the orchestrator's brief (2026-12-13), and recorded in `evidence.md`'s spec 8 section | rejected |
| B4, B5, V1 | Focus rings, `ui-button-busy-dim` and `ui-notice` now depend only on JSX classes that no CI check verifies | medium | True: the pairs test left these kinds out, and the helper does not judge them (D-15). The static read can judge busy-dim by container and notices by parent within a file, and `tabIndex` elements and links by element; the helper itself stays as D-15 ruled | patch (P2; any kind the static read cannot judge left out and reported) |
| B6 | Residuals X3 and X4 tie with the shared rules at (0,1,0) and win only by stylesheet order | false | The order is the design (`class-map.md` section 1's cascade notes), and it is pinned in CI: the style test's import case requires `components.css` as the import right after `tokens.css` in `main.jsx`, so every screen stylesheet loads after it | rejected |
| B7, E1 | `cap()` drops branches past 64 without a report | low | True; the fix is direct | patch (P3) |
| B8, E4 | `OPEN_PLACES` matches presence, so a second identical run-time class string in the same file passes unlisted | low | True; the fix is a count per entry | patch (P4) |
| B9, E5 | `readAll()` reads only the folders' top level | low | True; the fix is a recursive read | patch (P5) |
| B10 | A default or namespace import of a shared component is not recognised | low | True, but it fails loudly (the forwarded classes are not credited, so the test reports the missing classes); no such import exists; the fix adds branches | rejected (low; noted) |
| B11 | `@babel/parser` is a transitive, undeclared dependency | false | D-14 (a) ruled this for the boundary test: it is loaded through `createRequire` with a clear message, and adding it to `devDependencies` is the Ask First alternative; the brief forbids a dependency | rejected |
| B12 | "No new ratchet entry" is enforced only inside a reader test | low | True; moving the assertion into a named test is direct | patch (P6) |
| B13 | The `.settings-dialog` exemption is explained in neither test | low | True; a comment is direct | patch (P7) |
| E2 | The forwarding test accepts a component whose class string drops its `ui-` class on one branch | low | True (`some` over holders and branches); the fix is `every` | patch (P8) |
| E3 | A local component named like a shared one (`SetupPage.jsx` and `InvitationPage.jsx` define their own `Field`) would be credited with `ui-field` | low | True, though both local `Field`s take no `className` today; the fix is to credit only names bound to a `ui/` import | patch (P9) |
