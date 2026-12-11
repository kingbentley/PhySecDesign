---
title: "Story 1.20, spec 4: Convert My account and the invitation pages"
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

> Builds to D-3, D-4, D-5, D-13. Needs spec 3. Supports criteria 2, 10, and 5, 6, 12 (the list shrinks; a partial static check). **Frozen 2026-12-11 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The static check's base build is `1b92e24` unless the orchestrator's brief names another.
>
> Touches outside stylesheets: the style test's list only. No application JavaScript, no browser-test change. No secret, access rule, route, server file or gate.

## Intent

**Problem:** `account.css` (My account, two-step set-up and offer) and `invitation.css` (invitation, invite panel, recovery and reset pages) hold 120 colour literals.

**Approach:** Replace the values exactly as `token-map.md` says (D-13 (a): declaration values only, by a throwaway script, then the whole diff read against the map), remove the files from the style test's list, and show the static check at zero.

## Boundaries & Constraints

**Always:**
- `src/account/account.css` (60 colours (1 inside a shadow), 1 shadow, 39 role rows of which 12 stay literal, `.two-step-heading`'s 18 px among them) and `src/admin/invitation.css` (60 colours (1 inside a shadow), 1 shadow, 48 role rows of which 17 stay literal): colours by value (section 2), shadows whole (section 3), every section 5 row for these files; literal rows untouched.
- Edit by D-13 (a) and read each whole diff against the map; keep the one-rule-per-line layout.
- White is written `#fff` in the files and `#ffffff` in the map: expand 3- and 4-digit hex before lookup, and check each file's replacement count per value against the map (D-13, review E5).
- `tests/style-tokens.test.mjs`: remove these two files from the list.
- Static check against the base; summary in `evidence.md`.

**Ask First:** a value with no row in `token-map.md`; a row that looks wrong (report it; do not change the map).

**Never:** change a selector, a value a row marks literal, a comment, another stylesheet, markup or any assertion not named here; leave a `var()` fallback or a prototype variable in these files. (The same rules as SPEC.md "Conversion specs (3 to 6)".)

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Finished spec | static check 0; `npm test` green |
| A planted wrong radius (`--radius-md` for one `8px`) | static check reports it; reverted |
| The 16 px field text (D-5) | unchanged literal; the existing `font-size: 16px` assertions pass |

## Code Map

- `src/account/account.css`, `src/admin/invitation.css`, `tests/style-tokens.test.mjs`.

## Tasks & Acceptance

1. Convert; diff-read; list. Acceptance: static check 0; `npm test` green.
2. `evidence.md` section for spec 4.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`, the static check.
- Browser files, each project alone: `browser-tests/account.spec.mjs`, `browser-tests/two-step.spec.mjs`, `browser-tests/second-step.spec.mjs`, `browser-tests/invitation.spec.mjs`, `browser-tests/users-invite.spec.mjs`, `browser-tests/recover.spec.mjs`, `browser-tests/reset-page.spec.mjs`.

## Done looks like

Two more stylesheets on tokens, nothing else changed, the static check at zero.
