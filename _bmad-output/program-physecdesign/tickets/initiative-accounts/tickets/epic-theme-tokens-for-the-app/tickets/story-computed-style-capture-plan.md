---
ticket: 2
title: "Story 1.20, spec 2: The computed-style capture and the base capture"
type: 'chore'
created: '2026-12-11'
status: 'done'
route: 'dispatch'
baseline_revision: '1b92e24'
story_key: '1-20-theme-tokens-for-the-app-s-styles'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/brownfield.md'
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

1. [x] Capture file and comparer. Acceptance: the matrix rows.
2. [x] Base worktree; two captures; control 0. Acceptance: supports criterion 13.
3. [x] `evidence.md` section for spec 2.
4. [x] Deferred I1 (in part): a failed stylesheet request fails the capture at once, naming the file (matrix row). Acceptance: shown with a blocked `.css` request in a scratch run.

## Verification

- `npm test` (unchanged), `npm run build`.
- In the base worktree: `npm run build`, then the capture twice with `--project chromium`, then the comparer: 0.
- In this tree: a normal run of `browser-tests/style-capture.spec.mjs` without the variable shows the tests skipped in both projects.

## Done looks like

A repeatable record of every Epic 1 screen's computed style on the base build, a comparer that finds a planted difference, and a control run of zero.

## Review Triage Log

Review of 2026-12-11 over the diff from `7230db6` (spec 1 merged into `story/1.20`; the spec's `baseline_commit` `1b92e24` is kept, but spec 1's own changes were reviewed in build 1) to the working tree. Three layers, each on `opus` at medium effort: Blind Hunter (BH, 13 findings), Edge Case Hunter (EC, 7), Verification Gap (VG, 1 gap and 1 other). 22 raw findings, grouped into 21 rows where reviewers reported the same defect. One patch round sent to the implementer (`sonnet`). `deferred-work.md` is not edited by this build (the orchestrator's instruction); "defer" items go to the build report instead.

**States not reached:** none; all 28 states were captured at both widths. **Readings for the orchestrator** (also in `evidence.md`): state 6 is the project page's "Project not found" frame only (Opening, load failure and claim failure are not in the table and were not captured); state 12 is the second step of two-step set-up (QR code and key); Activity (23) is captured before the Remove key dialog (22); Tab focus is pressed before the 1280 capture only and stays when the page narrows; the `<head>` is not captured.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| 1 | VG | No test runs `compare-computed.mjs`; its rules are shown only by one-off scratch runs | medium | Deferred to the orchestrator: the fix is a new `tests/` file, outside spec 2's file list (Ask First). Same shape as limit 13 for the static check. |
| 2 | VG, EC | A pseudo-element without its own `n` falls back to its element's `n` | low | Patched: fallback is `left.n ?? beforeProps` / `right.n ?? afterProps`. Latent: no element or pseudo-element in the base capture has its own `n`. |
| 3 | BH | Two empty folders give `differences 0, errors 0`, exit 0 | medium | Patched: no state file in either folder is an ERROR (exit 1). |
| 4 | BH | The base capture lives only in this worktree's ignored `.out/base/`; no manifest | medium | Patched by the session (evidence only): copied outside the repository with a SHA-256 manifest; the location is in `evidence.md`. |
| 5 | BH | The QR path `d` (state 12) is drawn from the account's two-step key and is in the capture files; the header said nothing prints a secret | low | Patched: wording corrected in the capture file and `evidence.md`. A throwaway test account on a temporary server; no real secret. Not re-captured. |
| 6 | BH | The README says the backdrop assertions cover the backdrops, in the present tense, before specs 3 and 6 exist | low | Patched. |
| 7 | BH | Widths between 390 and 1280 and above 1280 never live; reduced motion only; no touch | low | Patched: listed in the README's capture limits (D-11 fixes the two widths). |
| 8 | BH, EC | `<head>`, `.leaflet-container`, shadow roots, non-modal backdrops and WebKit-only pseudo-elements are not captured | low | Patched as documentation in the README's limits. `::-webkit-details-marker` and `::-webkit-inner-spin-button` occur only in the prototype's `coverage-ui.css` and `styles.css`, which this story does not convert. |
| 9 | BH | The comment on test 17 cites `user-detail-security.spec.mjs`, not the table's `users-links.spec.mjs` | low | Patched. |
| 10 | BH | Departures from the spec's helper list (`OWN_ADDRESS`, `signInWithPassword`, `turnOnThroughApi` unused) are not recorded | low | Patched: recorded in `evidence.md`. |
| 11 | BH | The readings for the orchestrator are not in this log | low | Patched: above. |
| 12 | BH, EC | Duplicate leave-out lines overwrite each other; the first is reported as matching nothing | low | Rejected: the entry still applies; it is unlikely, and the fix adds a branch. |
| 13 | BH, EC | An unreadable or malformed state file throws instead of an ERROR line | low | Rejected: it fails loudly with a non-zero exit. |
| 14 | BH | The comparer ignores the recorded viewport | low | Rejected: `setViewportSize` failing throws; unlikely, and the fix adds a check. |
| 15 | BH | Capture files do not record which build they came from | low | Rejected: `evidence.md` records the commits of each run; the fix adds structure. |
| 16 | BH | The Tab focus target and the hovered element are not recorded | low | Rejected: the same build and markup give the same focus; story 1.20 changes no markup. |
| 17 | BH | The Chromium-only skip tests `browserName`, not the project name | low | Rejected: `chromium` is the only Chromium project; unlikely. |
| 18 | EC | A stylesheet failure after the last check leaves the run's files in the folder | low | Rejected: the test still fails at `afterEach`, and the README says a stopped capture is repeated whole into an empty folder. |
| 19 | EC | A failing cleanup in test 21's `finally` hides the first error | low | Rejected: rare, and the fix adds a branch. |
| 20 | EC | A rejected `ensureSecondData` stays cached | false | The file runs in serial mode: the first failure stops every later test. |
| 21 | EC | "Every element's computed style" is not literally true (claim) | low | Same as row 8; documented. |

Verification after the patch round (session): `npm run typecheck` exit 0; `npm test` 1122 pass, 0 fail; `npm run build` clean; comparer base against control with `leave-out.txt` `differences 0, errors 0`, without it `differences 2`; planted `background-color` difference reported, exit 1; the capture file without `STYLE_CAPTURE_OUT` in both projects: `48 skipped`.
