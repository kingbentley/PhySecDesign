---
title: "Story 1.20, spec 5: Convert Administration and Activity"
type: 'refactor'
created: '2026-12-11'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '1b92e24'
story_key: '1-20-theme-tokens-for-the-app-s-styles'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/token-map.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/brownfield.md'
---

> Builds to D-3, D-4, D-5, D-13. Needs spec 4. Supports criteria 2, 10, and 5, 6, 12 (the list shrinks; a partial static check). **Frozen 2026-12-11 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The static check's base build is `1b92e24` unless the orchestrator's brief names another.
>
> Touches outside stylesheets: the style test's list only. No secret, access rule, route, server file or gate.

## Intent

**Problem:** `administration.css` (Users, user detail, reset links, Projects, members, the frame) and `activity.css` hold 139 colour literals.

**Approach:** Replace the values exactly as `token-map.md` says (D-13 (a): declaration values only, by a throwaway script, then the whole diff read against the map), remove the files from the style test's list, and show the static check at zero.

## Boundaries & Constraints

**Always:**
- `src/admin/administration.css` (115 colours, 72 role rows of which 14 stay literal) and `src/admin/activity.css` (24 colours, 12 role rows of which 1 stays literal): colours by value (section 2), every section 5 row for these files; literal rows untouched. Neither file has a shadow.
- Edit by D-13 (a) and read each whole diff against the map; keep the layout. `administration.css` has rules inside `@media(max-width:850px)` and `(max-width:500px)` blocks written over several lines: the 44 px `min-height` rows there take `--target-field` (D-4); check each against the map's Context column.
- White is written `#fff` in the files and `#ffffff` in the map: expand 3- and 4-digit hex before lookup, and check each file's replacement count per value against the map (D-13, review E5).
- `tests/style-tokens.test.mjs`: remove these two files from the list.
- Static check against the base; summary in `evidence.md`.

**Ask First:** a value with no row in `token-map.md`; a row that looks wrong (report it; do not change the map).

**Never:** change a selector, a value a row marks literal, a comment, another stylesheet, markup or any assertion not named here; leave a `var()` fallback or a prototype variable in these files. (The same rules as SPEC.md "Conversion specs (3 to 6)".)

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Finished spec | static check 0; `npm test` green |
| A narrow-screen 44 px row converted with `--target-desktop` by mistake | static check reports the value change; reverted |
| The current item's teal left border (`administration.spec.mjs` 515) | unchanged |

## Code Map

- `src/admin/administration.css`, `src/admin/activity.css`, `tests/style-tokens.test.mjs`.

## Tasks & Acceptance

1. Convert; diff-read; list. Acceptance: static check 0; `npm test` green.
2. `evidence.md` section for spec 5.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`, the static check.
- Browser files, each project alone: `browser-tests/administration.spec.mjs`, `browser-tests/user-detail.spec.mjs`, `browser-tests/user-detail-security.spec.mjs`, `browser-tests/users-links.spec.mjs`, `browser-tests/admin-projects.spec.mjs`, `browser-tests/project-members.spec.mjs`, `browser-tests/membership.spec.mjs`, `browser-tests/activity.spec.mjs`.

## Done looks like

Administration and Activity on tokens, the static check at zero.
