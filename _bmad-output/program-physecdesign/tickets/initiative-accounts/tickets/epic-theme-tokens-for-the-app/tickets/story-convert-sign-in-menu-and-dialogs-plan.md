---
ticket: 3
title: "Story 1.20, spec 3: Convert sign-in, set-up, the account menu, the reset notice and the two-step dialog"
type: 'refactor'
created: '2026-12-11'
status: 'done'
route: 'dispatch'
baseline_revision: '1b92e24'
story_key: '1-20-theme-tokens-for-the-app-s-styles'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/token-map.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/brownfield.md'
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

0. [x] Add the D-12 assertions first and run their browser files in both projects on the unconverted stylesheets: they pass; record it (review A13).
1. [x] Convert the five files; diff-read. Acceptance: static check 0; criterion 2 for these files.
2. [x] Update the list. Acceptance: `npm test` green.
3. [x] Backdrop assertions. Acceptance: criterion 8 in both projects.
4. [x] `evidence.md` section for spec 3.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`, the static check.
- Browser files, each project alone on the machine: `browser-tests/signin.spec.mjs`, `browser-tests/setup.spec.mjs`, `browser-tests/session-in-place.spec.mjs`, `browser-tests/account.spec.mjs`, `browser-tests/account-state.spec.mjs`, `browser-tests/pending-input.spec.mjs`, `browser-tests/two-step-required.spec.mjs`, `browser-tests/reset-page.spec.mjs`.

## Done looks like

Five stylesheets with no colour literal, the static check still at zero, and the two opaque backdrops pinned to `#eef3f1` in both browsers.

## Review Triage Log

Review of 2026-12-11 over the diff from `5f9848d` (builds 1 and 2 merged into `story/1.20`; the spec's `baseline_commit` `1b92e24` is kept, but those builds' own changes were reviewed in their builds) to the working tree, `site-studio/` only. Three layers, each on `opus` at medium effort: Blind Hunter (BH, 11 findings), Edge Case Hunter (EC, 2), Verification Gap (VG, 1 gap and 1 other). 15 raw findings, grouped into 13 rows where reviewers reported the same defect. One patch round sent to the implementer (`sonnet`). `deferred-work.md` is not edited by this build (the orchestrator's instruction); notes for later stories go to the build report.

**D-12 in WebKit:** WebKit did not answer `""`. On the converted tree after the patch round, `webkit-iphone` passed all 113 tests of the four files and no test logged the D-12 fallback line, so the `::backdrop` read differed from the element's own style and was exactly `rgb(238, 243, 241)` in all three files. The `::backdrop` assertion therefore holds in both projects; no WebKit limit is recorded.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| 1 | BH, VG (other), EC | When WebKit's `::backdrop` read is rejected, the helper returns without any record, so a run cannot show whether the check was skipped | medium | Patched: the branch adds a `D-12` test annotation and logs one line. Rerun: no line in either project. |
| 2 | VG | Token choice is checked only by the manual static check, and its result was not yet recorded for spec 3 | low | Patched by the session: static check run against `1b92e24` (0 differences) and recorded in `evidence.md`; an independent session script also compared every line of the five files with the map-derived expectation. |
| 3 | EC | `page.context().browser()` can be null, giving a TypeError | low | Patched: optional chaining. |
| 4 | BH | In Chromium, a rejected read fails as `expected "" to be ...`, which reads like an empty style | low | Patched: the assertion message says what `""` means. |
| 5 | BH | `account.spec.mjs` still accepts any `rgb()` colour beside the exact check, which D-12 says replaces it | low | Patched: `opaque` checks the opacity alone; the exact colour is the helper's. |
| 6 | BH | The helper block splits the one-line locator helpers in `two-step-required.spec.mjs` | low | Patched: moved, unchanged, after the text constants. |
| 7 | BH | The helper is pasted into three files; story 3.4 and spec 6 will edit or add copies | low | Rejected: the fix is a shared module, outside this spec's file list; the three copies are identical (checked) and found by one search. Noted for the orchestrator. |
| 8 | BH | `evidence.md`, the task-0 record and this log were missing; `in-review` claimed a later stage | false | The reviewers saw the tree mid-workflow; step 4 sets `in-review` and the records are written in steps 4 and 5 (this log, `evidence.md` spec 3 section). |
| 9 | BH | Map rows look wrong: 16 px field text and 44 px targets stay literal although `--text-field` and `--target-field` exist | false | Not a defect of this build: section 5's rules keep 16 px text and 44 px outside a `max-width` query literal on purpose (D-4, D-5), and D-15 hands the unused tokens to story 1.21. Applied as the map says; reported to the orchestrator as an observation, the map not changed. |
| 10 | BH | White text on accent and danger fills is `--color-surface`, tying text contrast to the surface colour | low | Rejected: D-3 maps by value; the fix edits the map (story 3.4's theme work). Noted for the orchestrator. |
| 11 | BH | `session-in-place.spec.mjs` asserts the element's background twice | low | Rejected: the spec asks for both (the exact element colour replacing the "any opaque" check, and the helper's pair). |
| 12 | BH | Comments in `twoStepRequired.css` and `resetNotice.css` restate layer numbers now held by tokens | low | Rejected: this spec may not change comments; the numbers are still true. Noted for story 1.21. |
| 13 | BH | The padding test fails silently if `::backdrop` ever gets the element's padding | false | Not silent: in Chromium a rejected read is `""` and the exact-colour assertion fails; in WebKit the new annotation and log line show it. |

Verification after the patch round (session): `npm run typecheck` exit 0; the three helper copies byte-identical; the four browser files in `chromium` `113 passed (13.4m)` and in `webkit-iphone` `113 passed (12.2m)`. No stylesheet changed in the patch round, so `npm test`, `npm run build` and the static check (run before it) stand.
