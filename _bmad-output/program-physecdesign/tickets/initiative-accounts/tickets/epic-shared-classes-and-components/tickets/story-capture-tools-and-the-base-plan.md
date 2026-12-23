---
ticket: 2
title: "Story 1.21, spec 2: The capture extended and the base captured"
type: 'chore'
created: '2026-12-12'
status: 'done'
route: 'dispatch'
baseline_revision: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/deferred-intake.md'
  - '{project-root}/site-studio/qa/style-equivalence/README.md'
---

> Builds to D-1, D-12, D-20. Owns criterion 17; supports 18, 19, 21. Takes deferred I4, I5, I7, I8, I10. Needs spec 1. **Frozen 2026-12-12 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The comparisons' base is `8edcf38` unless the orchestrator's brief names another.
>
> Changes no application file and no existing browser test. No secret, access rule, route, server file or gate. The capture's names, emails and passwords are fixed made-up strings already in the file; the one map key stays generated at run time and never written or printed. Code-writing subagent: Sonnet 5.5; reviewers Opus.

## Intent

**Problem:** Story 1.20's capture records computed styles of 28 states, with one Tab press; story 1.21 needs the DOM, the accessibility tree, 19 more states, and the forced hover, focus, busy, disabled and invalid states the code can reach, compared against a base of `8edcf38`.

**Approach:** Extend `style-capture.spec.mjs` and `compare-computed.mjs`, add `compare-dom.mjs`, fix the five deferred tool items, then capture the base twice and show the control at zero.

## Boundaries & Constraints

**Always:**
- Keep every rule of story 1.20's capture (README): skipped unless `STYLE_CAPTURE_OUT` is set; `chromium` only; 1280 × 800 then 390 × 844 on the same page; other hosts answered empty; reduced motion; the still-page wait; the QR placeholder; the `.leaflet-container` subtree skipped.
- **States:** add 29 to 47 of `brownfield.md` section 7, named `29-signin-field-errors` and so on, each reached as the screen's existing browser file reaches it (name the file and test in a comment beside each state). A state that cannot be reached is reported in `evidence.md` and the report, never dropped silently.
- **Coverage script** (review E6): a short Node script (kept in `qa/style-equivalence/`, `coverage.mjs`) reads the base `.dom.json` files and lists every screen class of `class-map.md` section 3 and every element of section 6 that no state shows; `evidence.md` gives, for each, the browser test that covers it instead.
- **Masking** (D-12 step 2; review E3): before writing a `.dom.json` or `.aria.yml`, replace with fixed placeholders, counting each replacement per state: the authenticator key (`two-step-key`), the invite link and the reset link (input values and any text showing them), recovery codes, expiry and event times, and ids inside `href`s. The list and each state's expected count live in the capture file; a count that differs fails the state. No secret value is written anywhere, the shared notes copy included.
- **Per state and width**, write: `<state>-<width>.json` (as today); `<state>-<width>.dom.json` (D-12 step 2: each element in document order: `path`, `tag`, `attrs` sorted by name with `class` as a sorted token array, `text` its own text nodes joined and trimmed; `<head>` and the Leaflet subtree skipped, the QR path's `d` replaced as in the computed capture); `<state>-<width>.aria.yml` (`await page.locator('body').ariaSnapshot()`), with `document.title` and `document.body.className` written into the `.dom.json`'s header.
- **Forced states** (D-12 step 3), `<state>-<width>.forced.json`: open one CDP session (`page.context().newCDPSession(page)`), enable `DOM` and `CSS`; for each target element, get its node id (`DOM.getDocument`, `DOM.querySelector` on a temporary `data-capture-id` attribute that the capture sets and removes after the DOM file is written, so the DOM capture never sees it), call `CSS.forcePseudoState({ nodeId, forcedPseudoClasses })`, read that element's computed style and `::before`/`::after`, then clear the forced state. The forced sets: `['hover']` on every visible button and `a[href]`; `['focus','focus-visible']` (keyboard focus) and `['focus']` (a click) on every visible element matching `button, a[href], input, select, textarea, [tabindex]` (review E5). Then the attributes the code can set, and only on the elements whose JSX sets them (a list in the capture file by source file and line, written from a search of `aria-disabled`, `disabled=` and `aria-invalid` in the Epic 1 JSX; review E4): `aria-disabled="true"`, read, then with `['hover']` forced too, read (review E18), restore; `disabled` on `CreateProjectForm.jsx` 131–132 and `ActivityPage.jsx` 522's buttons, read, restore; `aria-invalid="true"` on the field controls whose JSX sets it, read, restore. Restore means the attribute's earlier value or its absence. Record per element `{ path, forced, style }`.
- **Prove the forcing works** on the base before relying on it: in state 02 the sign-in button's `background-color` differs between plain and forced `hover`, and its `outline-style` is `solid` under forced `focus-visible` and `none` under forced `focus`. If Chromium refuses `focus-visible`, stop and Ask First (D-12 limit 3).
- **The Tab press is removed** (deferred I7, N-8): forced `focus-visible` replaces it at both widths.
- `qa/style-equivalence/compare-computed.mjs`: reads only `<state>-<width>.json` and `.forced.json` (today it reads every `*.json`, line 119, and derives the state from the name, 128: filter explicitly; review E7); compares the forced files element by element and forced state by forced state, under the same leave-out rules. Deferred I4: the refused set already covers colours, `fill`, `stroke`, `text-shadow`, `background-image` and `outline-*` (34–53); add `cursor`, `font-weight`, `display` and `text-decoration-line`, the properties this story moves; show a planted line for each refused.
- `qa/style-equivalence/compare-dom.mjs` (new; Node modules only): `--before <dir> --after <dir> [--expect <file>] [--leave-out <file>]`; reads only `.dom.json` and `.aria.yml`; refuses as `compare-computed.mjs` does (same folder, empty, different file sets); per state: element counts and paths equal, else an error naming the first differing path; per element: every attribute equal, except `class`, where `after` may hold extra tokens that start with `ui-` and must hold every `before` token, and, with `--expect`, only the tokens that map gives the element's screen classes (`qa/style-equivalence/expected-ui-classes.json`, written by this spec from `class-map.md` sections 3 and 6; review E13); own text equal; the aria snapshot, title and body class equal byte for byte. A leave-out line (state, path, attribute, reason) may never name `class`, `role` or an `aria-*` attribute. Prints `DIFF` lines and a `SUMMARY`; exit 0 only with none. Shown failing on planted cases: a removed class, an added non-`ui-` class, an unexpected `ui-` token under `--expect`, a changed attribute, a moved element, a changed accessible name.
- **Deferred I5 (N-5):** the capture refuses (fails at once, naming the folder) when `STYLE_CAPTURE_OUT` is not empty.
- **Deferred I8:** first look for the cause of the `net::ERR_TOO_MANY_RETRIES` stops (for example the local server's limits in `browser-tests/serve.mjs`) and record what is found; then in the capture's route handler, a same-origin `/assets/` request (stylesheet or script) that fails is fetched again up to three times (`route.fetch()`), and the existing stylesheet watcher (`style-capture.spec.mjs` 100–117) stops the capture, naming the file, only after the retries are used up (review E17).
- **Deferred I10:** the capture's skip condition also skips when `process.env.CI` is set; `tests/style-capture-ci-guard.test.mjs` (new, `npm test`) fails if any file under `.github/workflows/` contains `STYLE_CAPTURE_OUT`.
- **The base:** build `8edcf38` in a temporary worktree outside the repository (README), copy this spec's `style-capture.spec.mjs` into it, capture twice into this tree's `.out/base/` and `.out/base-control/` (absolute paths), compare with both comparers: zero differences, with `leave-out.txt` holding only what the control shows varying, each with a reason (a property on the refused list that varies is fixed in the capture, never excused). Copy `.out/base/` to the shared notes folder the orchestrator names, with a SHA-256 manifest covering `*.json` and `*.yml` (the README's command, line 99, covers `*.json` only: correct it), and record its path in `evidence.md`. Remove the temporary worktree after the copy is checked.
- Record base sizes: the static check's CSS sizes and the JavaScript sizes (raw, gzip 9, brotli; D-12 step 6) of the base build, in `evidence.md`.
- `qa/style-equivalence/README.md`: describe the new files, states, forcing, the DOM comparer and the five fixes.

**Ask First:** a state that cannot be reached; a refused property varying in the control; Chromium refusing a forced state; a capture that needs a server or app change.

**Never:** change an application file, an existing browser test or `playwright.config.mjs`; keep a stopped run's files; write a capture into a tracked folder.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Base captured twice | both comparers: 0 differences; 47 states × 2 widths × 4 files in each folder |
| A state's masking count differs (for example the key not found) | that state fails, naming the value kind, never writing it |
| Planted: a `ui-` class added to one element of a copy of the base capture | `compare-dom` 0 differences |
| Planted: a class removed, an attribute changed, an element moved, a name changed | `compare-dom` reports each, exit 1 |
| Planted: a forced-hover background changed in a copy | `compare-computed` reports it |
| `STYLE_CAPTURE_OUT` set to a non-empty folder | the capture fails at once naming the folder |
| `CI=1` with `STYLE_CAPTURE_OUT` set | every capture test skipped |
| A workflow file naming `STYLE_CAPTURE_OUT` (scratch) | `npm test` fails; reverted |

## Code Map

- `browser-tests/style-capture.spec.mjs`; `qa/style-equivalence/compare-computed.mjs`, `compare-dom.mjs` (new), `coverage.mjs` (new), `expected-ui-classes.json` (new), `leave-out.txt`, `README.md`.
- `tests/style-capture-ci-guard.test.mjs` (new).
- `evidence.md` (this folder).

## Tasks & Acceptance

1. [x] The 19 states; the DOM and aria files, masked; the coverage list. Acceptance: criterion 17's list in `evidence.md`.
2. [x] Forced states, proven on state 02.
3. [x] `compare-dom.mjs` and the `compare-computed.mjs` extension, with planted cases.
4. [x] Deferred I4, I5, I7, I8, I10.
5. [x] Base and control; the copy and manifest; base sizes. Acceptance: 0 differences.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture twice on the base (above), and once on this spec's tree (which changes no application file): `compare-dom` and `compare-computed` against the base, 0 differences.
- No other browser file (this spec changes none).

## Done looks like

A capture that records what a user sees and what assistive technology reads, in 47 states with every interactive state the code can reach forced, no secret in any file, a base of `8edcf38` with a clean control, and the five deferred tool items closed.

## Review Triage Log

Review of 2026-12-12: three layers on `opus` at medium effort (Blind Hunter B1–B13, Edge Case Hunter E1–E16, Verification Gap V1–V4), over the diff of this spec against `c74b231`. One patch round. Nothing was written to `deferred-work.md` (the orchestrator's brief forbids it); deferred and open items are in the build report.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| E1 | CDP `querySelectorAll` order assumed equal to the marking order | low | `DOM.querySelectorAll` returns document order, which is the marking order; a re-render that drops a marker fails the count check. Only a move between marking and query could misalign, unlikely on a still page | rejected (low, guard adds complexity) |
| E2 | A marked element gone gives a bare TypeError | low | The page is still before the pass; a failure would still stop the state | rejected (low) |
| E3, B7 | The 3-second transition wait times out silently | low | Three runs gave 0 differences over 3,684 forced records each, so no read varied; a timed-out read is still unlogged | patch (log line only) |
| E4 | Absolute `href`s are not masked | false | No state's DOM has an `href` starting `http` (searched in all 376 base files); only `/…` and `#…` | rejected |
| E5, B4 | Aria counts printed, never asserted; README wider than the residue check | medium | `checkMasks` compares only `dom.masks`; README says a secret or date still present fails the state | patch |
| E6, B4 | Residue check does not look for a UUID | low | `checkMasks` tests secrets by value, two date patterns, key-last4 | patch (direct addition) |
| E7 | `proveForcing` locator may match two buttons | false | State 02 has one `button.signin-button`; the proof ran on all six full runs | rejected |
| E8 | `STYLE_CAPTURE_OUT` naming a file gives a raw ENOTDIR | low | Real, but nobody names a file; the error still stops the run | rejected (low) |
| E9 | `CI=false` skips the capture | false | The spec says the capture skips "when `process.env.CI` is set"; the code does exactly that | rejected |
| E10 | `accountIdOf` with no entry gives an obscure failure | low | The account is made by the same test just before | rejected (low) |
| E11 | A script chunk failing after retries surfaces as a `ready()` timeout | low | Pre-existing behaviour of story 1.20's capture, documented in the README | rejected (pre-existing, documented) |
| E12, B1 | `compare-computed` does not pair `.json` with `.forced.json` within a folder | medium | `checkFolders` checks the two folders' sets against each other only; a state missing its forced file on both sides is never compared | patch |
| E13 | `--expect` rules not type-checked | low | The file is this spec's own and passes | rejected (low) |
| E14 | `coverage.mjs` focus entries not validated | low | As E13 | rejected (low) |
| E15, B9 | CI guard passes when `.github/workflows` is missing; does not scan `.github/actions` or `package.json` | medium (missing folder); false (scope) | `if (!existsSync(workflows)) return;`. The spec names `.github/workflows/` only | patch (missing folder fails); the wider scan rejected (spec's scope) |
| E16 | `aria-busy` never forced | low | No Epic 1 rule targets `aria-busy`; the spec lists the three attributes | rejected |
| B2 | Misnamed `.json` files skipped silently | low | The capture writes only the patterned names | rejected (low) |
| B3 | Id masking hides a swapped link or option | low | Story 1.21 changes no attribute value; adds or removals change the exact counts | rejected; noted as a limit in the report |
| B5 | A `FORCED_ATTRIBUTES` selector that never matches goes unreported | medium | Nothing logs per-selector hits; an attribute state could go uncompared silently | patch (log at the end of the run) |
| B6 | `aria-invalid` with forced focus, and `disabled` with hover, are not captured | medium | Every Epic 1 form has both an invalid rule and a focus rule; story 1.21 moves rules between files. The spec's forced sets list neither combination | open for the orchestrator (the frozen spec draws the line; adding records changes every forced file) |
| B8 | `compare-dom`'s leave-out accepts `id`, `for`, `href` | false | The spec names exactly `class`, `role` and `aria-*`; the file is empty and every line needs a reason | rejected |
| B10 | The retry was never shown on a real failure; 404 retried without pause; the 304 branch is unchecked | low | Shown by the two plants; no run needed it; a 304 never occurred in seven runs (all passed) | rejected (low); recorded in evidence |
| B11 | The no-secrets search was by hand, base only | low | Rerun by the build session on `.out/base-control/` and `.out/after/`: nothing found | rejected (a script is beyond the spec) |
| B12 | `setup-finished-link` covered by neither a state nor an assertion | low | `setup.spec.mjs` 314 reaches the page; no assertion on the link | open for the orchestrator (a note, not a patch) |
| B13 | `href` masking written twice; quoted `/url:` unmasked | low | Both copies agree (aria 0 differences in three runs); no quoted `/url:` occurs | rejected (low) |
| B14 | States 23 and 42's `time` counts depend on the whole run | low | True: they count activity rows from earlier tests | patch (comment) |
| V1 | No automated test of the comparers' verdict logic | medium | `npm test` runs no comparer; the plants were by hand | open for the orchestrator (a new test file is outside the Code Map: Ask First) |
| V2 | The CI guard's second case is a source-text regex | low | Case 1 is the real protection, as the reviewer says | rejected (low) |
| V3 | The Activity `disabled` selector also reaches the filter row's first button | low | `ActivityPage.jsx` 467 and 519 both have `.activity-buttons`; forced the same in both builds | patch (comment) |
| V4 | Ancestor `:focus-within` or `:has()` styling not recorded | false | No such selector in the Epic 1 stylesheets or `components.css` | rejected; noted for later specs |
