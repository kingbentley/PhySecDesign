---
title: "Story 1.20, spec 3: Convert sign-in, set-up, the account menu, the reset notice and the two-step dialog"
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

> Builds to D-2 (Kevin's: `--color-accent-tint` in the account menu), D-3, D-4, D-5, D-6, D-12, D-13. Needs spec 2. Owns criterion 8; supports 2, 10, and 5, 6, 12 (the list shrinks; a partial static check). **Frozen 2026-12-11 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The static check's base build is `1b92e24` unless the orchestrator's brief names another.
>
> Touches outside stylesheets: three browser-test files, only to assert the backdrops' exact colours (D-12), and the style test's list. No application JavaScript. No secret, access rule, route, server file or gate.

## Intent

**Problem:** Five Epic 1 stylesheets, four of them in the always-loaded or dialog paths, still hold 111 colour literals and 14 prototype-variable uses.

**Approach:** Replace their values with tokens exactly as `token-map.md` says, remove them from the style test's list, prove no change with the static check, and pin the two opaque backdrops' colours in both browser projects.

## Boundaries & Constraints

**Always:**
- Files and what `token-map.md` gives each: `src/admin/signin.css` (32 colours (1 inside a shadow), 1 shadow, 29 role rows of which 12 stay literal), `src/admin/resetNotice.css` (9 colours (1 inside a shadow), 1 shadow, 9 role rows, none literal), `src/account-menu.css` (37 colours (1 inside a shadow and 1 inside a `var()` fallback), 1 shadow, 14 `var()` uses of section 4, 42 role rows of which 7 stay literal), `src/account/twoStepRequired.css` (11 colours (1 inside a shadow), 1 shadow, 9 role rows of which 3 stay literal), `src/admin/setup.css` (22 colours, no shadow, 16 role rows of which 5 stay literal).
- White is written `#fff` in the files and `#ffffff` in the map: expand 3- and 4-digit hex before lookup, and check each file's replacement count per value against the map (D-13, review E5).
- Colours by value (section 2), shadows whole (section 3), the account menu's `var()` uses (section 4), and every row of section 5 for these files, no more, no less. A row marked literal is left exactly as it is.
- Edit by D-13 (a): a throwaway script (not committed) that edits declaration values only, from the map; then read each file's whole diff against the map, line by line. Keep each file's layout (one rule per line, no added spaces), so the diff shows only values.
- `tests/style-tokens.test.mjs`: remove these five files from the list. The test must then pass with them judged as unlisted files (every kind of D-8).
- D-12 assertions, in both `chromium` and `webkit-iphone`:
  - `browser-tests/session-in-place.spec.mjs` `expectNothingBehind`: the element's background equals `rgb(238, 243, 241)` (replacing the "any opaque `rgb()`" check, which this implies), and `getComputedStyle(dialog, "::backdrop").backgroundColor` equals `rgb(238, 243, 241)`.
  - `browser-tests/account.spec.mjs` (around line 171): the same two exact colours.
  - `browser-tests/two-step-required.spec.mjs`: in an existing test that opens the two-step-required dialog, the same two exact colours for `.two-step-modal-backdrop`.
  - A `::backdrop` read counts only if it differs from the element's own style where they must differ (`padding-top`: 64 px on the element); a read equal to the element's is treated as `""` (D-12, review E10).
  - If WebKit answers `""` for the `::backdrop`, assert the element colour in WebKit only (the `::backdrop` of these two full-screen dialogs is hidden behind the element), note it in the Review Triage Log and the report, and keep the `::backdrop` assertion in Chromium (D-12).
- Run the static check against the same base as spec 1 and record the summary in `evidence.md`.

**Ask First:** a value with no row in the map; a row that looks wrong (report it, do not fix it in the map).

**Never:** change a selector, a literal-marked value, a comment, another stylesheet, markup or any other assertion; leave a `var()` fallback or a prototype variable in these files.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Finished spec | static check: 0 differences against base; `npm test` green with the five files unlisted |
| A planted wrong token (for example `--color-text-lead` for one `#17231f`) | static check reports that one declaration; reverted |
| A planted literal left in `signin.css` | style test fails naming file and line; reverted |
| Session-ended dialog, both projects | element and `::backdrop` `rgb(238, 243, 241)` |
| Two-step-required dialog, both projects | the same |
| Account menu hover | unchanged colour (static check; spec 7's capture hovers the first item) |

## Code Map

- `src/admin/signin.css`, `src/admin/resetNotice.css`, `src/account-menu.css`, `src/account/twoStepRequired.css`, `src/admin/setup.css`.
- `tests/style-tokens.test.mjs` (the list).
- `browser-tests/session-in-place.spec.mjs` (`expectNothingBehind`, about 148–170), `browser-tests/account.spec.mjs` (about 160–180), `browser-tests/two-step-required.spec.mjs`.

## Tasks & Acceptance

0. Add the D-12 assertions first and run their browser files in both projects on the unconverted stylesheets: they pass; record it (review A13).
1. Convert the five files; diff-read. Acceptance: static check 0; criterion 2 for these files.
2. Update the list. Acceptance: `npm test` green.
3. Backdrop assertions. Acceptance: criterion 8 in both projects.
4. `evidence.md` section for spec 3.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`, the static check.
- Browser files, each project alone on the machine: `browser-tests/signin.spec.mjs`, `browser-tests/setup.spec.mjs`, `browser-tests/session-in-place.spec.mjs`, `browser-tests/account.spec.mjs`, `browser-tests/account-state.spec.mjs`, `browser-tests/pending-input.spec.mjs`, `browser-tests/two-step-required.spec.mjs`, `browser-tests/reset-page.spec.mjs`.

## Done looks like

Five stylesheets with no colour literal, the static check still at zero, and the two opaque backdrops pinned to `#eef3f1` in both browsers.
