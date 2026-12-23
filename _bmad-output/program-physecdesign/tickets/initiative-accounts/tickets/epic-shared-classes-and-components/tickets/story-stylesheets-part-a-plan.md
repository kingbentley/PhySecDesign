---
ticket: 6
title: "Story 1.21, spec 6: Stylesheets, part A (sign-in, set-up, reset notice, account menu, two-step, account, invitation)"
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

> Builds to D-2, D-3, D-4, D-9, D-13, D-15. Supports criteria 2, 7, 9, 11, 13, 16. Takes deferred R7 (two layer comments). Needs spec 5. **Frozen 2026-12-12 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The comparisons' base is `8edcf38` unless the orchestrator's brief names another.
>
> Stylesheets, the style test's ratchet lines, and helper calls in browser files. No application logic. No secret, access rule, route, server file or gate. Code-writing subagent: Sonnet 5.5; reviewers Opus.

## Intent

**Problem:** The part-A stylesheets still declare what the shared classes now give, and keep 32 focus rules.

**Approach:** Delete, rule by rule, exactly the declarations `class-map.md` section 4 marks **Moves** for these files and every focus rule of section 6 in them, write the one listed exception, take the files off the style test's focus ratchet, and call the shared-class helper in their screens' browser files.

## Boundaries & Constraints

**Always:**
- Files: `src/admin/signin.css` (6 focus rules), `src/admin/setup.css` (3), `src/admin/resetNotice.css` (1), `src/account-menu.css` (6), `src/account/twoStepRequired.css` (3), `src/account/account.css` (5), `src/admin/invitation.css` (8).
- For each row of `class-map.md` section 4 in these files: delete the declarations in its **Moves** column, keep the rest in their order; a rule left empty is deleted. For the two rules written for both warning or both pending buttons, follow section 4's note on which declarations move. Keep each file's layout (one rule per line, no added spaces) so the diff shows only deletions. Edit by hand or with a throwaway script (not committed) driven by section 4's rows; either way, read each file's whole diff against the rows, line by line (story 1.20's D-13 exception extends to these files only if the orchestrator says so in the brief).
- Delete every focus rule (`:focus` or `:focus-visible` with an outline) in these files. In `account-menu.css`, replace lines 39–40 with the one listed exception: `.account-panel .signout-warning-heading:focus-visible{outline-offset:3px}` (D-9 (a)); before that, confirm from the base capture's forced files the heading's offset in states 10, 44 and 45 (3, 4, 4 px), and Ask First if another place shows 3 px.
- Residuals (`class-map.md` section 5: X1, X7, X8) stay exactly as written.
- `twoStepRequired.css` and `resetNotice.css`: reword the comments that restate layer numbers ("5000", "700", "800") to name the layer tokens instead (deferred R7; comment only).
- `tests/style-tokens.test.mjs`: remove these seven files' lines from `FOCUS_LISTED`. The test passes with them judged unlisted (the exception matched by its exact selector).
- `expectSharedClasses(page)` called once per screen, in desktop Chromium only (`test.skip` in `webkit-iphone` as the axe checks do, or inside a chromium-only test), after the screen is shown, and again after each dialog opens, in: `signin.spec.mjs` (sign-in page), `session-in-place.spec.mjs` (the session-ended dialog; review S9), `second-step.spec.mjs`, `setup.spec.mjs`, `invitation.spec.mjs`, `recover.spec.mjs`, `reset-page.spec.mjs` (the reset page and the reset notice), `users-invite.spec.mjs` (the invite panel: `within` the panel, as Users is part B), `two-step.spec.mjs` (My account), `two-step-required.spec.mjs` (the required dialog; the offer), `account.spec.mjs` (the account menu open: `within: '.account-menu'`), `pending-input.spec.mjs` (the pending bar: `within: '.pending-notice'`). One call per screen, not per test.
- `compare-dom --expect` (only the expected `ui-` tokens added) and `compare-computed` (plain and forced: 0 differences) against the base for all 47 states.
- `evidence.md`: per file, declarations deleted and focus rules deleted (counts matching `class-map.md`), the comparison summaries, the browser results.

**Ask First:** a declaration whose row says Moves but whose element lacks the shared class (spec 5 missed it); any computed difference; a helper failure.

**Never:** delete a declaration section 4 marks Stays; change a value, selector or `@media` block other than deleting moved declarations and focus rules; touch part B's files.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| `.signin-button` after | `{min-height:48px;padding:0 22px;font-size:16px}` |
| `.signin-button:hover`, `.signin-button[aria-disabled="true"]` | deleted (empty) |
| Sign-out warning heading, keyboard focus, in the menu / in the two-step dialog | 3 px / 4 px offset, as before |
| A planted focus rule left in `signin.css` | the style test fails (unlisted file), naming it; reverted |
| `expectSharedClasses` on each part-A screen | passes |

## Code Map

- The seven stylesheets above; `tests/style-tokens.test.mjs` (list lines); the twelve browser files above (helper import and calls only); `evidence.md`.

## Tasks & Acceptance

1. [x] Deletions file by file, diff-read against section 4.
2. [x] Focus rules and the exception.
3. [x] Ratchet lines; `npm test`.
4. [x] Helper calls; comparisons; `evidence.md`.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture of this tree; both comparers against the base, all 47 states.
- Browser files, each project alone on the machine: the twelve above, plus `account-state.spec.mjs`.

## Done looks like

Seven stylesheets holding only size, placement, layout, the allowed colours and the listed residuals, no focus rule but the one exception, and every part-A screen unchanged.

## Review Triage Log

Review of 2026-12-13: three layers started with `model: opus`, effort medium (Blind Hunter B1–B13, Edge Case Hunter E1–E3, Verification Gap V1, V2 and one other finding), over the diff of this spec against `bb19a16`, the worktree's start (the frontmatter's `baseline_commit` `8edcf38` is the comparisons' base). Each layer reported Opus 5.5; two said no effort was given to them, one that it was low. One patch round (P1–P4). Nothing was written to `deferred-work.md` (the orchestrator's brief forbids it); the deferred items are in the build report.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1 | `evidence.md` has no spec 6 section; status `in-review` with the tasks unticked | false | The review ran before step 5 writes the evidence; the comparisons had already run (both at 0 differences); the section and the ticks are written in step 5 | rejected |
| B2 | `browser-tests/shared-classes.spec.mjs` is outside the Code Map | false | Added to this spec's scope by the orchestrator's brief (2026-12-13); recorded in `evidence.md` | rejected |
| B3, B4, B5, V1 | The helper checks `ui-button` but not the variants, `<a>` drawn as buttons, `ui-focus-ring` on choices, alerts, chips, panels or focus targets; after this spec only the opt-in capture would see a dropped class | medium | True: the screen rules no longer carry the look, so a later dropped variant or focus class fails no CI check. The helper's reach is D-15's ruling and the capture stays out of CI by design; extending either is outside this spec's files (the brief forbids editing the helper). Same root as build 5's V1/B4 | defer (orchestrator) |
| B6 | A `within` selector matching nothing waits for the action timeout with a generic message | low | True of `locator.first().elementHandle()`; every call here names an element the test has already shown; the fix is in the helper, outside this spec's files | rejected (low; noted) |
| B7, V2 | No helper call covers the sign-out warning, whose button look this diff moves to the shared classes | low | True: no call ran while the warning showed | patch (P2) |
| B8, E2 | The reader test's ratchet case names `admin/administration.css`; when spec 8 empties `FOCUS_LISTED`, `.find` gives `undefined` and the test throws | low | True for spec 8, which edits these lines anyway; `focusProblemsOf` reads the module's list, so a synthetic list would need a new parameter | rejected (low; noted for spec 8) |
| B9 | The planted-focus-rule row has no lasting unit assertion for a file just taken off the ratchet | low | True: only the manual planted run showed it | patch (P3) |
| B10, V-o2 | `signin.css`'s comment still says "4000" | low | True, but deferred R7 names only `twoStepRequired.css` and `resetNotice.css`; the spec changes nothing else in the comments | rejected (low; noted) |
| B11 | `resetNotice.css` names `--layer-header`, but the open menu uses `--layer-menu` | false | The open menu's header is raised to `--layer-header` (`account-menu.css`, `.app-header:has(.account-panel)`); that stacking context is what the notice sits under, as the original "800" said | rejected |
| B12 | The reset page's "Done" paragraph has no `ui-focus-target` | false | D-8 (a), Kevin's: it keeps the browser's own ring; the deny list refuses a focus class there | rejected |
| B13 | Inline `if (project === "chromium")` instead of `test.skip`; the new file skips on `browserName` | false | The spec allows "inside a chromium-only test"; the inline guard is the files' existing pattern (`invitation.spec.mjs` 252, `two-step.spec.mjs` 323); the new file has no other test to keep running | rejected |
| E1 | `account.spec.mjs` calls the helper right after the trigger click, before the panel is known to show | low | True: the menu's items could be unrendered when it runs | patch (P1) |
| E3 | The self-test's `failure()` turns any error (a timeout) into a message string | low | True; a direct fix rethrows errors that are not the helper's assertion | patch (P4) |
| V-o1 | `style-tokens.test.mjs` 640 says "The 13 Epic 1 stylesheets are on a ratchet" | false | The sentence goes on "until their conversion specs remove their lines", which describes the process accurately | rejected |
