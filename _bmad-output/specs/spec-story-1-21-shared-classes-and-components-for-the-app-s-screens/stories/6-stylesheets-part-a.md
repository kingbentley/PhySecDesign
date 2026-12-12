---
title: "Story 1.21, spec 6: Stylesheets, part A (sign-in, set-up, reset notice, account menu, two-step, account, invitation)"
type: 'refactor'
created: '2026-12-12'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/class-map.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/brownfield.md'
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

1. [ ] Deletions file by file, diff-read against section 4.
2. [ ] Focus rules and the exception.
3. [ ] Ratchet lines; `npm test`.
4. [ ] Helper calls; comparisons; `evidence.md`.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture of this tree; both comparers against the base, all 47 states.
- Browser files, each project alone on the machine: the twelve above, plus `account-state.spec.mjs`.

## Done looks like

Seven stylesheets holding only size, placement, layout, the allowed colours and the listed residuals, no focus rule but the one exception, and every part-A screen unchanged.
