---
title: "Story 1.21, spec 2: The capture extended and the base captured"
type: 'chore'
created: '2026-12-12'
status: 'draft'
route: 'dispatch'
baseline_commit: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/deferred-intake.md'
  - '{project-root}/site-studio/qa/style-equivalence/README.md'
---

> Builds to D-1, D-12, D-20. Owns criterion 17; supports 18, 19, 21. Takes deferred I4, I5, I7, I8, I10. Needs spec 1. **Draft: not buildable until the spec is frozen on the rulings.**
>
> Changes no application file and no existing browser test. No secret, access rule, route, server file or gate. The capture's names, emails and passwords are fixed made-up strings already in the file; the one map key stays generated at run time and never written or printed. Code-writing subagent: Sonnet 5.5; reviewers Opus.

## Intent

**Problem:** Story 1.20's capture records computed styles of 28 states, with one Tab press; story 1.21 needs the DOM, the accessibility tree, 17 more states, and forced hover, focus, busy, disabled and invalid states, compared against a base of `8edcf38`.

**Approach:** Extend `style-capture.spec.mjs` and `compare-computed.mjs`, add `compare-dom.mjs`, fix the five deferred tool items, then capture the base twice and show the control at zero.

## Boundaries & Constraints

**Always:**
- Keep every rule of story 1.20's capture (README): skipped unless `STYLE_CAPTURE_OUT` is set; `chromium` only; 1280 × 800 then 390 × 844 on the same page; other hosts answered empty; reduced motion; the still-page wait; the QR placeholder; the `.leaflet-container` subtree skipped.
- **States:** add 29 to 45 of `brownfield.md` section 7, named `29-signin-field-errors` and so on, each reached as the screen's existing browser file reaches it (name the file and test in a comment beside each state). A state that cannot be reached is reported in `evidence.md` and the report, never dropped silently.
- **Per state and width**, write: `<state>-<width>.json` (as today); `<state>-<width>.dom.json` (D-12 step 2: each element in document order: `path`, `tag`, `attrs` sorted by name with `class` as a sorted token array, `text` its own text nodes joined and trimmed; `<head>` and the Leaflet subtree skipped, the QR path's `d` replaced as in the computed capture); `<state>-<width>.aria.yml` (`await page.locator('body').ariaSnapshot()`), with `document.title` and `document.body.className` written into the `.dom.json`'s header.
- **Forced states** (D-12 step 3), `<state>-<width>.forced.json`: open one CDP session (`page.context().newCDPSession(page)`), enable `DOM` and `CSS`; for each target element (every visible button and `a[href]` for `hover`; every element that matches `button, a[href], input, select, textarea, [tabindex]` and is visible for `focus-visible` and for `focus` alone), get its node id (`DOM.getDocument`, `DOM.querySelector` on a temporary `data-capture-id` attribute that the capture sets and removes, so the DOM capture never sees it), call `CSS.forcePseudoState({ nodeId, forcedPseudoClasses: [...] })`, read that element's computed style and `::before`/`::after`, then clear the forced state. Then for each visible button: set `aria-disabled="true"`, read, restore; set `disabled`, read, restore; for each field control (`input` of a text-like type, `select`, `textarea`): set `aria-invalid="true"`, read, restore. Restore means the attribute's earlier value or its absence. Record per element `{ path, forced, style }`.
- **Prove the forcing works** on the base before relying on it: in state 02 the sign-in button's `background-color` differs between plain and forced `hover`, and its `outline-style` is `solid` under forced `focus-visible` and `none` under forced `focus`. If Chromium refuses `focus-visible`, stop and Ask First (D-12 limit 3).
- **The Tab press is removed** (deferred I7, N-8): forced `focus-visible` replaces it at both widths.
- `qa/style-equivalence/compare-computed.mjs`: also compares the `.forced.json` files element by element and forced state by forced state, under the same leave-out rules. Deferred I4 (N-3): the set of properties a leave-out line may never name equals the README's list and adds `text-decoration-color`, `caret-color`, `outline-color`, `column-rule-color`; show a planted line for each refused.
- `qa/style-equivalence/compare-dom.mjs` (new; Node modules only): `--before <dir> --after <dir>`; refuses as `compare-computed.mjs` does (same folder, empty, different file sets); per state: element counts and paths equal, else an error naming the first differing path; per element: every attribute equal, except `class`, where `after` may hold extra tokens that start with `ui-` and must hold every `before` token; own text equal; the aria snapshot, title and body class equal byte for byte. Prints `DIFF` lines and a `SUMMARY`; exit 0 only with none. Shown failing on planted cases: a removed class, an added non-`ui-` class, a changed attribute, a moved element, a changed accessible name.
- **Deferred I5 (N-5):** the capture refuses (fails at once, naming the folder) when `STYLE_CAPTURE_OUT` is not empty.
- **Deferred I8:** first look for the cause of the `net::ERR_TOO_MANY_RETRIES` stops (for example the local server's limits in `browser-tests/serve.mjs`) and record what is found; then in the capture's route handler, a same-origin `/assets/` request (stylesheet or script) that fails is fetched again up to three times (`route.fetch()`), and only then stops the capture naming the file.
- **Deferred I10:** the capture's skip condition also skips when `process.env.CI` is set; `tests/style-capture-ci-guard.test.mjs` (new, `npm test`) fails if any file under `.github/workflows/` contains `STYLE_CAPTURE_OUT`.
- **The base:** build `8edcf38` in a temporary worktree outside the repository (README), copy this spec's `style-capture.spec.mjs` into it, capture twice into this tree's `.out/base/` and `.out/base-control/` (absolute paths), compare with both comparers: zero differences, with `leave-out.txt` holding only what the control shows varying, each with a reason (a property on the refused list that varies is fixed in the capture, never excused). Copy `.out/base/` to the shared notes folder the orchestrator names, with a SHA-256 manifest, and record its path in `evidence.md`. Remove the temporary worktree after the copy is checked.
- Record base sizes: the static check's CSS sizes and the JavaScript sizes (raw, gzip 9, brotli; D-12 step 6) of the base build, in `evidence.md`.
- `qa/style-equivalence/README.md`: describe the new files, states, forcing, the DOM comparer and the five fixes.

**Ask First:** a state that cannot be reached; a refused property varying in the control; Chromium refusing a forced state; a capture that needs a server or app change.

**Never:** change an application file, an existing browser test or `playwright.config.mjs`; keep a stopped run's files; write a capture into a tracked folder.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Base captured twice | both comparers: 0 differences; 45 states × 2 widths × 4 files in each folder |
| Planted: a `ui-` class added to one element of a copy of the base capture | `compare-dom` 0 differences |
| Planted: a class removed, an attribute changed, an element moved, a name changed | `compare-dom` reports each, exit 1 |
| Planted: a forced-hover background changed in a copy | `compare-computed` reports it |
| `STYLE_CAPTURE_OUT` set to a non-empty folder | the capture fails at once naming the folder |
| `CI=1` with `STYLE_CAPTURE_OUT` set | every capture test skipped |
| A workflow file naming `STYLE_CAPTURE_OUT` (scratch) | `npm test` fails; reverted |

## Code Map

- `browser-tests/style-capture.spec.mjs`; `qa/style-equivalence/compare-computed.mjs`, `compare-dom.mjs` (new), `leave-out.txt`, `README.md`.
- `tests/style-capture-ci-guard.test.mjs` (new).
- `evidence.md` (this folder).

## Tasks & Acceptance

1. [ ] The 17 states; the DOM and aria files. Acceptance: criterion 17's list in `evidence.md`.
2. [ ] Forced states, proven on state 02.
3. [ ] `compare-dom.mjs` and the `compare-computed.mjs` extension, with planted cases.
4. [ ] Deferred I4, I5, I7, I8, I10.
5. [ ] Base and control; the copy and manifest; base sizes. Acceptance: 0 differences.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture twice on the base (above), and once on this spec's tree (which changes no application file): `compare-dom` and `compare-computed` against the base, 0 differences.
- No other browser file (this spec changes none).

## Done looks like

A capture that records what a user sees and what assistive technology reads, in 45 states with every interactive state forced, a base of `8edcf38` with a clean control, and the five deferred tool items closed.
