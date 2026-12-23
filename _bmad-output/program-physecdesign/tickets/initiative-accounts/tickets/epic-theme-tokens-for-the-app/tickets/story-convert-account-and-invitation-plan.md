---
ticket: 4
title: "Story 1.20, spec 4: Convert My account and the invitation pages"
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

1. [x] Convert; diff-read; list. Acceptance: static check 0; `npm test` green.
2. [x] `evidence.md` section for spec 4.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`, the static check.
- Browser files, each project alone: `browser-tests/account.spec.mjs`, `browser-tests/two-step.spec.mjs`, `browser-tests/second-step.spec.mjs`, `browser-tests/invitation.spec.mjs`, `browser-tests/users-invite.spec.mjs`, `browser-tests/recover.spec.mjs`, `browser-tests/reset-page.spec.mjs`.

## Done looks like

Two more stylesheets on tokens, nothing else changed, the static check at zero.

## Review Triage Log

Review of 2026-12-11 over the diff from `9a9b579` (builds 1 to 3 merged into `story/1.20`; the spec's `baseline_commit` `1b92e24` is kept, but those builds' own changes were reviewed in their builds) to the working tree, `site-studio/` only (27,288 bytes). Three layers, each on `opus` at medium effort: Blind Hunter (BH, 10 findings), Edge Case Hunter (EC, 0), Verification Gap (VG, 1 gap and 2 others). 13 raw findings, grouped into 11 rows where reviewers reported the same thing. No patch round and no loopback: no finding routed to patch, bad_spec or intent_gap. `deferred-work.md` is not edited by this build (the orchestrator's instruction); notes for later stories go to the build report.

| # | Source | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|---|
| 1 | BH1, VG other 1 | `evidence.md` has no spec 4 section | false | reject | The review ran before task 2, as the workflow orders; the section (static check, per-value counts, planted radius, checks, browser files) was written before the commit. |
| 2 | BH2 | Status moved to `in-review` before task 2 was done | false | reject | Step 4 of `bmad-build` sets `in-review` before the review; the status is `done` only after task 2. |
| 3 | BH3 | Button text on the accent takes `--color-surface`, a background token | low | reject | Real for a later theme, but `token-map.md` section 2 says so in words ("`#ffffff` as button text takes `--color-surface`", D-3); changing it changes the frozen map. Carried to the build report for story 3.4. |
| 4 | BH4 | Borders take text tokens (`.invitation-retry`, the chips) | low | reject | Same root as row 3: D-3 maps colours by value, wherever used; near-duplicates and role splits are story 3.4's (the token file's own comment). Carried to the report. |
| 5 | BH5 | `--target-field` applied unevenly; 36 px desktop heights literal | false | reject | Section 5's rules: `min-height:44px` inside a `max-width` query takes `--target-field`, other 24, 32 and 44 px stay literal (D-4); 36 px has no token. The file follows the rows exactly (the session's independent rebuild: every line equal). |
| 6 | BH6 | `--text-field` (16 px) not used on fields | false | reject | D-5 and section 5: 16 px stays literal in Epic 1; `token-map.md` notes `--text-field` is defined for later stories' field shell. The I/O matrix row "16 px field text: unchanged literal" requires this. |
| 7 | BH7 | No comment marks the values left literal on purpose | low | reject | Spec "Never: change ... a comment" and D-13 (declaration values only) forbid adding one; the reasons are in `token-map.md` section 5. |
| 8 | BH8, VG gap | Nothing in `npm test` or CI checks a declaration took the right token (radius, offset, hover colour) | medium | defer | Verified: `style-tokens.test.mjs` accepts any defined token, and `static-check.mjs` and the style capture are run by hand only (D-10, D-11 by design). This build ran the static check at 0 and its planted wrong radius was caught (`differences 2`, exit 1). Whether CI should run it is a story-level choice; carried to the report. |
| 9 | BH9 | The monospace font stack is repeated three times, no token | low | reject | Pre-existing and outside story 1.20 (no font-family token, CA-59). Carried to the report as a note for story 1.21. |
| 10 | BH10 | The two dialogs' rules are near-identical (backdrop, panel, alert, buttons) | low | reject | Pre-existing; shared classes are story 1.21's. Carried to the report. |
| 11 | VG other 2 | Every substituted value resolves to the literal it replaced | false | reject | A confirmation, not a defect; agrees with the session's independent rebuild and the Edge Case Hunter's check. |
