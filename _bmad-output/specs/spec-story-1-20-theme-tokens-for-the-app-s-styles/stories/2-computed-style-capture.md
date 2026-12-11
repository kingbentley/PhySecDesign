---
title: "Story 1.20, spec 2: The computed-style capture and the base capture"
type: 'chore'
created: '2026-12-11'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '1b92e24'
story_key: '1-20-theme-tokens-for-the-app-s-styles'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/brownfield.md'
---

> Builds to D-11, D-15. Needs spec 1 (the `.out/` ignore line and `evidence.md`). Supports criterion 13; takes deferred I1 in part. **Frozen 2026-12-11 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The static check's base build is `1b92e24` unless the orchestrator's brief names another.
>
> Touches outside stylesheets: one new browser-test file (skipped unless asked), one new Node script, the README. No application file. No secret, access rule, route, server file or gate.

## Intent

**Problem:** Criterion 13 needs a computed-style record of every converted screen before any stylesheet changes, and a way to compare it with the finished story.

**Approach:** A capture file that, when `STYLE_CAPTURE_OUT` is set, visits each listed state in desktop Chromium at two widths and writes every element's computed style; a comparer; a control run on the base to prove the capture is repeatable; the base capture kept for spec 7.

## Boundaries & Constraints

**Always:**
- `browser-tests/style-capture.spec.mjs`: `test.skip(!process.env.STYLE_CAPTURE_OUT, "style capture runs only when asked (story 1.20, D-11)")` at the top, and skipped in every project but `chromium`. It uses the existing helpers (`two-step-helpers.mjs`: `completeSetupThroughApi`, `accountThroughApi`, `signInWithPassword`, `turnOnThroughApi`, `SIGN_IN_ADMIN`; `project-test-helpers.mjs`; `invite-helpers.mjs`; `test-addresses.mjs`) and reaches each state as the named browser file does:

  | State | As in |
  |---|---|
  | Set-up page before set-up (first test, fresh server) | `setup.spec.mjs` |
  | Sign-in page; with a refusal shown | `signin.spec.mjs` |
  | Projects list with projects; Create project form open | `projects.spec.mjs` |
  | Project page (Epic 1 frame); the prototype workspace at a project's address | `project-page.spec.mjs`, `project-data.spec.mjs` |
  | Account menu open; pending-changes notice; sign-out warning | `account-state.spec.mjs`, `pending-input.spec.mjs` |
  | My account open; two-step set-up in My account | `account.spec.mjs`, `two-step.spec.mjs` |
  | Two-step-required dialog | `two-step-required.spec.mjs` |
  | Session-ended dialog | `session-in-place.spec.mjs` |
  | Reset notice | `reset-page.spec.mjs` |
  | Users; a user's detail with its reset-link panel; invite panel open | `administration.spec.mjs`, `user-detail.spec.mjs`, `users-links.spec.mjs`, `users-invite.spec.mjs` |
  | Administration Projects; a project's members | `admin-projects.spec.mjs`, `project-members.spec.mjs` |
  | Settings; Remove key dialog open | `settings.spec.mjs` |
  | Activity | `activity.spec.mjs` |
  | Invitation page; reset-password page; administrator recovery page | `invitation.spec.mjs`, `reset-page.spec.mjs`, `recover.spec.mjs` |
  | Two-step offer dialog after a sign-in; second-step sign-in page | `two-step-required.spec.mjs` (the offer), `second-step.spec.mjs` |

  Names, emails, passwords and project names are fixed strings in the capture file (test values, never real; passwords generated as the other files do are not allowed because they would differ between runs: use fixed test passwords of the form the existing files use for fixed accounts). Any value the server makes (dates, codes, links) is allowed to differ; it affects only left-out properties. The Settings states: the page with no key saved; then, for the Remove key dialog (which needs a saved key), a key made by a copy, in the capture file, of `settings.spec.mjs`'s `generatedKey()` (183–188: random, never printed; the existing file is not changed, review E9) (never a real key; the capture records computed styles only, never field values or text), removed again after the capture.
- For each state, in the table's order: capture at 1280 × 800, then `page.setViewportSize` to 390 × 844 on the same page and capture again (one-shot states are reached once). The `.leaflet-container` subtree is not captured; the mouse is parked at (0, 0) except where a state hovers; the Activity state is captured before any action that adds rows. For each capture: wait for the state's landmark, then in the page collect, for every element in document order, its path (tag names and child indexes from `html`), and `getComputedStyle` for the element and its `::before`, `::after`, `::placeholder` (inputs, textareas), `::marker` (list items) and `::backdrop` (an open modal `<dialog>`), every property (`for (const name of style)`); write `<out>/<state>-<width>.json`.
- A listener on `response` and `requestfailed`: any same-origin `/assets/*.css` request that fails or is answered other than 200 or 304 fails the capture at once, naming the file (deferred I1). Requests to other hosts (Google Fonts, map tiles) are answered empty by `page.route` in every run; `page.emulateMedia({ reducedMotion: 'reduce' })`; collect only when `document.getAnimations()` is empty and the DOM has not changed for 500 ms (D-11, review E6, E7).
- Names starting `--` are not captured per element; the five prototype variables are captured once from `html` (review E2). In the account menu state the first item is hovered, and in every state one control is focused with the Tab key (review E12).
- `qa/style-equivalence/compare-computed.mjs --before <dir> --after <dir> [--leave-out <file>]`: same set of state files; per state the same element paths; per element and pseudo-element the same value for every property except the left-out list (built in: `width`, `height`, `inline-size`, `block-size`, `transform-origin`, `perspective-origin`; plus any in the `--leave-out` file, one entry per line as `state | element path | property  # reason`; the comparer refuses an entry for `color`, `background-color`, any `border-*-color`, any `outline-*`, `box-shadow`, any `border-*-radius`, `font-size`, `z-index`, `opacity`, `accent-color` or `min-height`). A property present in one capture and not the other is a difference. Prints a summary and every difference; exits non-zero on any.
- The control: on a temporary worktree of the base commit (spec 1's README), with this spec's capture file copied into its `browser-tests/`, build and capture twice into two folders; compare. If properties differ, add them to `qa/style-equivalence/leave-out.txt` with a reason each, and repeat until the control shows 0. The base capture kept for spec 7 is the first of the two, written by an absolute `STYLE_CAPTURE_OUT` to this tree's `qa/style-equivalence/.out/base/` (ignored by git), never inside the base worktree, which is removed afterwards as spec 1's README says (review E8). Record in `evidence.md`: the commands, the base commit, states captured (and any state not reached, with why), element counts, the left-out list.
- A state that cannot be reached by the capture is listed in `evidence.md` and in this spec's Review Triage Log; the orchestrator decides. Do not drop a state silently.

**Ask First:** a state not in the table; a property left out that the control run did not show varying.

**Never:** change an application file or an existing browser file; run the capture in CI; commit captures.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| `STYLE_CAPTURE_OUT` unset | the file's tests are skipped in both projects (a normal run is unchanged) |
| Base captured twice | comparer: 0 differences (after the left-out list) |
| Planted difference | one property edited in a copy of a capture file: comparer reports it with state, path and property, exits non-zero |
| Missing state file | comparer fails naming it |
| Element count differs | comparer fails naming the state and the first differing path |
| A stylesheet request fails during capture | capture fails naming the file |
| A property present in only one capture | comparer reports it |
| A colour property in the leave-out file | comparer refuses the file |

## Code Map

- `browser-tests/style-capture.spec.mjs` (new); `browser-tests/playwright.config.mjs` (unchanged: `testMatch` takes the new file; servers start fresh each run).
- `qa/style-equivalence/compare-computed.mjs`, `leave-out.txt` (new), `README.md`.

## Tasks & Acceptance

1. Capture file and comparer. Acceptance: the matrix rows.
2. Base worktree; two captures; control 0. Acceptance: supports criterion 13.
3. `evidence.md` section for spec 2.
4. Deferred I1 (in part): a failed stylesheet request fails the capture at once, naming the file (matrix row). Acceptance: shown with a blocked `.css` request in a scratch run.

## Verification

- `npm test` (unchanged), `npm run build`.
- In the base worktree: `npm run build`, then the capture twice with `--project chromium`, then the comparer: 0.
- In this tree: a normal run of `browser-tests/style-capture.spec.mjs` without the variable shows the tests skipped in both projects.

## Done looks like

A repeatable record of every Epic 1 screen's computed style on the base build, a comparer that finds a planted difference, and a control run of zero.
