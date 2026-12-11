---
title: "Story 1.20, spec 4: Convert My account and the invitation pages"
type: 'refactor'
created: '2026-12-11'
status: 'draft'
route: 'dispatch'
baseline_commit: '1b92e24'
story_key: '1-20-theme-tokens-for-the-app-s-styles'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/token-map.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/brownfield.md'
---

> Builds to D-3, D-4, D-5, D-13. Needs spec 3. Supports criteria 2, 10. **Draft for rulings: not ready for `bmad-build` until frozen.**
>
> Touches outside stylesheets: the style test's list only. No application JavaScript, no browser-test change. No secret, access rule, route, server file or gate.

## Intent

**Problem:** `account.css` (My account, two-step set-up and offer) and `invitation.css` (invitation, invite panel, recovery and reset pages) hold 120 colour literals.

**Approach:** As spec 3: values from `token-map.md`, list shortened, static check at zero.

## Boundaries & Constraints

**Always:**
- `src/account/account.css` (60 colours including 1 in a shadow, 39 role rows of which 11 stay literal) and `src/admin/invitation.css` (60 colours including 1 in a shadow, 48 role rows of which 17 stay literal): colours by value (section 2), shadows whole (section 3), every section 5 row for these files; literal rows untouched.
- Edit by D-13 (a) and read each whole diff against the map; keep the one-rule-per-line layout.
- `tests/style-tokens.test.mjs`: remove these two files from the list.
- Static check against the base; summary in `evidence.md`.

**Ask First / Never:** as spec 3.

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
- Browser files, each project alone: `account`, `two-step`, `second-step`, `invitation`, `users-invite`, `recover`, `reset-page`.

## Done looks like

Two more stylesheets on tokens, nothing else changed, the static check at zero.
