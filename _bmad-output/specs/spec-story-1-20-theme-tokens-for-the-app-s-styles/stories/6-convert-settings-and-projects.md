---
title: "Story 1.20, spec 6: Convert Settings and the projects pages"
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

> Builds to D-2 (Kevin's: the Settings dialog's backdrop and shadow), D-3, D-4, D-5, D-12, D-13. Needs spec 5. Owns criterion 2 (the last Epic 1 file leaves the list); supports 8, 10, and 5, 6, 12 (the list shrinks; a partial static check). **Frozen 2026-12-11 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The static check's base build is `1b92e24` unless the orchestrator's brief names another.
>
> Touches outside stylesheets: `browser-tests/settings.spec.mjs` (one backdrop assertion, D-12) and the style test's list. No secret, access rule, route, server file or gate; the Maps key is not entered.

## Intent

**Problem:** `settings.css` (story 1.15) and the three projects stylesheets hold the last 81 Epic 1 colour literals, including the two values D-2 rules on.

**Approach:** Replace the values exactly as `token-map.md` says (D-13 (a)), remove the files from the style test's list, show the static check at zero, plus a `::backdrop` assertion for the Settings dialog in both projects. After this spec the style test lists only the 16 prototype stylesheets.

## Boundaries & Constraints

**Always:**
- `src/admin/settings.css` (30 colours (1 inside a shadow), 1 shadow, 18 role rows of which 3 stay literal; `.settings-dialog::backdrop` takes `--color-backdrop-alt` and `.settings-dialog` `--shadow-dialog-alt` under D-2 (a); under another ruling, as ruled), `src/projects/projects.css` (20 colours, 15 role rows of which 3 stay literal), `src/projects/projectsList.css` (19 colours, 17 role rows of which 5 stay literal), `src/projects/project-page.css` (12 colours, 14 role rows of which 6 stay literal).
- Edit by D-13 (a): declaration values only, by a throwaway script, then each file's whole diff read against the map; layout kept.
- White is written `#fff` in the files and `#ffffff` in the map: expand 3- and 4-digit hex before lookup, and check each file's replacement count per value against the map (D-13, review E5).
- `tests/style-tokens.test.mjs`: remove these four files; the "Epic 1 being converted" part of the list is now empty and is deleted with its comment.
- `browser-tests/settings.spec.mjs`: in the existing test that opens the Remove key dialog, in both projects, assert `getComputedStyle(dialog, "::backdrop").backgroundColor` equals `rgba(23, 49, 38, 0.396)` (from `#17312665`, alpha 101/255) in Chromium, and in WebKit the form WebKit gives for the same value (record it in the Review Triage Log); the read counts only if it differs from the dialog's own `background-color` (white), else D-12's WebKit fallback applies (review E10, E11): if WebKit cannot read it, record the limit "Settings `::backdrop` not verified in WebKit" and keep the Chromium assertion (review A7). The Remove key dialog appears only with a saved key: the test saves one made by `settings.spec.mjs`'s own `generatedKey()`, never a real key, and removes it after.
- Static check against the base; summary in `evidence.md`. If D-2 is ruled (b) or (c), the static check's expected differences are exactly the ruled values, listed in `evidence.md`.

**Ask First:** a value with no row in `token-map.md`; a row that looks wrong (report it; do not change the map).

**Never:** change a selector, a value a row marks literal, a comment, another stylesheet, markup or any assertion not named here; leave a `var()` fallback or a prototype variable in these files. (The same rules as SPEC.md "Conversion specs (3 to 6)".)

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Finished spec | static check 0 (under D-2 (a)); `npm test` green with only the 16 prototype files listed |
| Settings dialog open, both projects | `::backdrop` the base build's colour |
| Projects form border and Create button (`projects.spec.mjs` 400–403) | unchanged |
| A planted wrong token (`--color-backdrop` for `.settings-dialog::backdrop`) | static check reports it; reverted |

## Code Map

- `src/admin/settings.css`, `src/projects/projects.css`, `src/projects/projectsList.css`, `src/projects/project-page.css`, `tests/style-tokens.test.mjs`, `browser-tests/settings.spec.mjs`.

## Tasks & Acceptance

0. Add the D-12 assertions first and run their browser files in both projects on the unconverted stylesheets: they pass; record it (review A13).
1. Convert; diff-read; list emptied of Epic 1. Acceptance: criterion 2; static check 0.
2. Settings backdrop assertion. Acceptance: supports criterion 8.
3. `evidence.md` section for spec 6.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`, the static check.
- Browser files, each project alone: `browser-tests/settings.spec.mjs`, `browser-tests/projects.spec.mjs`, `browser-tests/projects-standard-create.spec.mjs`, `browser-tests/project-page.spec.mjs`, `browser-tests/project-data.spec.mjs`.

## Done looks like

No Epic 1 stylesheet holds a colour literal; the style test lists only the prototype; the static check at zero.
