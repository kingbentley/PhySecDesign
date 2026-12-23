---
ticket: 5
title: "Story 1.20, spec 5: Convert Administration and Activity"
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

1. [x] Convert; diff-read; list. Acceptance: static check 0; `npm test` green.
2. [x] `evidence.md` section for spec 5.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`, the static check.
- Browser files, each project alone: `browser-tests/administration.spec.mjs`, `browser-tests/user-detail.spec.mjs`, `browser-tests/user-detail-security.spec.mjs`, `browser-tests/users-links.spec.mjs`, `browser-tests/admin-projects.spec.mjs`, `browser-tests/project-members.spec.mjs`, `browser-tests/membership.spec.mjs`, `browser-tests/activity.spec.mjs`.

## Done looks like

Administration and Activity on tokens, the static check at zero.

## Review Triage Log

Review of 2026-12-12 over the diff from `e248295` (builds 1 to 4 merged into `story/1.20`; the spec's `baseline_commit` `1b92e24` is kept, but those builds' own changes were reviewed in their builds) to the working tree, `site-studio/` only (32,185 bytes). Three layers, each on `opus` at medium effort: Blind Hunter (BH, 10 findings), Edge Case Hunter (EC, 1), Verification Gap (VG, no gap and 1 other). 12 raw findings, grouped into 10 rows where reviewers reported the same thing. No patch round and no loopback: no finding routed to patch, bad_spec or intent_gap. `deferred-work.md` is not edited by this build (outside the files the orchestrator put in scope); notes for later stories go to the build report.

| # | Source | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|---|
| 1 | BH1, EC1, VG other 1 | `evidence.md` has no spec 5 section | false | reject | The review ran before task 2, as the workflow orders; the section was written after the review and before the commit. |
| 2 | BH2 | The reviewed diff leaves out the spec file's one-line change | false | reject | The diff was scoped to `site-studio/` on purpose; the spec's change at review time was its `status` line, which step 4 sets. |
| 3 | BH3 | `.user-detail .users-button[aria-disabled=true]:hover{background:var(--color-surface)}` puts a white label on white | false | reject | The only buttons that take `aria-disabled` on the user detail page are `users-button secondary` (`UserDetail.jsx` 878 to 879 and 959 to 961), whose label is `--color-accent-text` (`#005a52`), not white. The value is the base's `#fff` unchanged. |
| 4 | BH4 | Label text on the teal `.users-button` takes `--color-surface`, a background token | low | reject | Real for a later theme, but `token-map.md` section 2 says so in words (D-3); changing it changes the frozen map. Carried to the build report for story 3.4. |
| 5 | BH5 | Chip borders (`.users-role`, `.users-twostep-off`) take `--color-text-muted`, a text token | low | reject | Same root as row 4: D-3 maps colours by value wherever used (`#4f5b57` "color 13, border 3" in the map). Carried to the report for story 3.4. |
| 6 | BH6 | The 40 px and 36 px `min-height` declarations have no section 5 row | false | reject | Section 5's rules list only 24, 32 and 44 px heights; other sizes are "not listed: they stay as written", and the files keep them unchanged. Carried to the report as a note for story 1.21's size work. |
| 7 | BH7 | `.users-links h3` and `.project-members h3` take `--text-h3` while `.user-detail-section h3` stays 17 px, and `.administration-section h2` stays 21 px | low | reject | As the map rules (D-4, D-5): only 18, 22 and 28 px on an always-that-level heading take a heading token; 17 and 21 px have none. Changing it changes the frozen map. Carried to the report. |
| 8 | BH8 | The conversion fixes near-duplicate tokens in place (`--color-control-border-alt`, `--color-danger-soft-alt`) | low | reject | By design (D-2, D-3: every distinct value keeps its own token, merges are story 3.4's); `brownfield.md` section 4 lists the pairs. Carried to the report. |
| 9 | BH9 | Nothing in `npm test` checks that a narrow-screen `min-height` takes `--target-field` and not `--target-desktop` | medium | defer | Verified: `style-tokens.test.mjs` accepts any defined token; the static check is run by hand only (D-10, D-11 by design). This build's planted `--target-desktop` was caught by the static check (`differences 4`, exit 1). Same as spec 4's row 8; carried to the report. |
| 10 | BH10 | Disabled `.users-button` states use opacity `.55` in one place and `.6` elsewhere | low | reject | Pre-existing and outside the token set (opacity is not a token in CA-59). Carried to the report as a story 1.21 candidate. |
