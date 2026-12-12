---
title: "Story 1.21, spec 1: components.css, its import, and the guards"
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
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/brownfield.md'
---

> Builds to D-2, D-6, D-9, D-13, D-14, D-15, D-17, D-18. Owns criteria 1, 8, 9, 10; supports 2, 11, 20. **Frozen 2026-12-12 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The comparisons' base is `8edcf38` unless the orchestrator's brief names another.
>
> Touches no markup and no screen stylesheet. No secret, access rule, route, server file or gate. Code-writing subagent: Sonnet 5.5; reviewers Opus.

## Intent

**Problem:** There is no shared stylesheet, nothing guards rule 17, and four browser files carry their own copy of the backdrop helper.

**Approach:** Add `components.css` exactly as `class-map.md` section 1 and import it; add the style test's focus case as a ratchet that passes today, the import-order case, the `src/ui/` boundary test, the shared-class helper (not yet called) and one backdrop-helper module; write rule 17 into `site-studio/AGENTS.md`; record the Settings recount. Nothing on screen changes, because no element carries a `ui-` class yet.

## Boundaries & Constraints

**Always:**
- `src/theme/components.css`: copy `class-map.md` section 1's block verbatim (comment, rules, order). Line endings as the other stylesheets.
- `src/main.jsx`: after line 7 (`import "./theme/tokens.css";`), add the comment line `// The shared ui- classes (story 1.21, K26): right after the tokens, before every screen's styles.` and `import "./theme/components.css";`. Nothing else in the file.
- `tests/style-tokens.test.mjs`, three additions (D-13), in the file's existing style (its tokenizer, its line reporting):
  1. **Kind 8, focus outlines.** For every `.css` under `src/` other than `src/theme/components.css`: a rule whose selector list contains the pseudo-class `:focus` or `:focus-visible` (match `:focus(?![-\w])` and `:focus-visible`; not `:focus-within`) and that declares `outline` or a property starting `outline-` fails with file, line and selector. Exempt: the 16 listed prototype files (story 1.20's list); the exception, by file and exact selector text with whitespace collapsed to one space (not removed: that would turn the descendant selector into a compound one): `src/account-menu.css` and `.account-panel .signout-warning-heading:focus-visible` (it does not exist yet: spec 6 writes it). A selector with `:focus` inside `:is()`, `:where()` or `:not()` counts too. A ratchet list `FOCUS_LISTED = [{ file, count }]` holds each of the 13 Epic 1 files with today's count (`brownfield.md` section 2: 6, 6, 1, 3, 3, 5, 8, 22, 3, 3, 2, 3, 3 = 68); a listed file fails if its count of such rules differs from its number ("more focus rules than recorded" / "fewer than recorded: lower or remove the line"). Count a rule written for several selectors once.
  2. **Import order** (D-13; deferred N-2). The entries are named by path: `src/main.jsx` and `qa/pdf-import-harness.jsx`. In each, the real import of `theme/tokens.css` comes before every other stylesheet import (any `.css`, not only `styles.css`). In `src/main.jsx` only, the import of `theme/components.css` is the next import statement after it. The harness renders no Epic 1 screen and does not import `components.css` (proposal 5.7); the case says so in a comment. Page modules that import their own stylesheet (about 35, for example `SignInPage.jsx`, `MyAccount.jsx`, `App.jsx`) are not entries and are not checked.
  3. **`components.css` declares no custom property** (already refused by story 1.20's kind 4; add one assertion naming the file so a later widening is deliberate).
- `tests/ui-boundary.test.mjs` (new, D-14), in `npm test`: as D-14 (a) says (imports, re-exports, dynamic `import()` and `require`; any reference to the listed network and storage names as an identifier, a member, a constructor call or an assignment; the state hooks bare or as `React.x`), using `createRequire(import.meta.url)('@babel/parser')`; parse `sourceType: 'module'`, `plugins: ['jsx']`. If `src/ui/` does not exist, the test passes with one `t.diagnostic` line saying so. Allowed imports: `react`, `react-dom`, relative `./…` inside `src/ui/`, `../modalLayer.js`, `../BrandMark.jsx`. `STATE_HOOKS_ALLOWED = []` with a comment that an entry needs a file and a reason.
- `browser-tests/shared-classes.mjs` (new, D-15): `export async function expectSharedClasses(page, { within, except = [] } = {})`, one `page.evaluate` (or `locator.evaluate` when `within` is given, checking the `within` element itself as well as its descendants) collecting offenders as D-15 (a) lists (text-like inputs by the `.type` property, not the attribute), then `expect(offenders, '…').toEqual([])`, each offender as `tag.firstClass "accessible name"`. Visible means `element.checkVisibility()` (Chromium) or a non-zero client rect. Not called anywhere in this spec.
- `browser-tests/backdrop-helpers.mjs` (new, D-17): move `BACKDROP_COLOUR`, `readBackdropColours` and `expectBackdropColours` (the three identical copies, `account.spec.mjs` 150–175) and `SETTINGS_BACKDROP` and `expectSettingsBackdrop` (`settings.spec.mjs` 83–106) into it unchanged, exported; add, at the start of `expectBackdropColours` and `expectSettingsBackdrop`, `expect(await locator.evaluate((element) => element.matches(':modal')), "the dialog is a modal (showModal), not the open-attribute fallback").toBe(true)`. In the four browser files, delete the copies and import from the module. No other line of those files changes.
- `site-studio/AGENTS.md`: add D-18's "## Shared parts" section after "## Styles", verbatim (the ruled, final wording).
- `evidence.md` (this folder, new): a "Spec 1" section: the Settings recount (`brownfield.md` section 1's table, D-6's outcome), the commands run and their results, the planted failures.

**Ask First:** any change to `components.css`'s text; a ratchet count that differs from `brownfield.md` section 2 when counted (report the rule; do not adjust silently); `@babel/parser` not resolvable from `site-studio/`.

**Never:** add a `ui-` class to any element; edit a screen stylesheet; change any existing assertion (the `:modal` line is an addition); add a dependency.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Finished spec | `npm test` green; the 13 files listed at 68 focus rules; the app unchanged (no element carries a `ui-` class) |
| Planted `.x:focus-visible{outline:none}` in `src/admin/signin.css` | kind 8 fails: count above recorded, file and line; reverted |
| Planted the same in a new unlisted `src/x.css` | kind 8 fails naming it; removed |
| `.x:focus-within{outline:…}` planted in an unlisted file | passes (not a focus rule); removed |
| `components.css` import moved after `App.jsx` | the import case fails; reverted |
| Planted `src/ui/Bad.jsx` importing `../twoStepRequired.js`, `export { x } from '../projectStorage.js'`, `new WebSocket(u)`, `localStorage.getItem(k)`, `let x`, `const cache = new Map()`, `React.useState()` | seven failures, each named; removed |
| `src/ui/` missing | the boundary test passes with its diagnostic |
| `expectSharedClasses` on a scratch page with a bare `<button>` | fails listing it (shown with a throwaway Playwright test file outside `browser-tests/`, or a temporary test removed before commit) |
| Backdrop module, both projects | the four files pass unchanged apart from `:modal`, which holds for all three native dialogs |

## Code Map

- `src/theme/components.css` (new); `src/main.jsx` (two lines).
- `tests/style-tokens.test.mjs`; `tests/ui-boundary.test.mjs` (new).
- `browser-tests/shared-classes.mjs` (new); `browser-tests/backdrop-helpers.mjs` (new); `browser-tests/account.spec.mjs`, `browser-tests/session-in-place.spec.mjs`, `browser-tests/two-step-required.spec.mjs`, `browser-tests/settings.spec.mjs` (copies removed, imports added).
- `site-studio/AGENTS.md`; `evidence.md` (this folder, new).

## Tasks & Acceptance

1. [ ] `components.css` and the import. Acceptance: criterion 1's file; `npm run build` green; in the built `index-*.css`, `components.css`'s rules come right after the token rule and before every other rule (read the built file).
2. [ ] The style test's kind 8 with the ratchet, the import case, the `components.css` assertion; each planted case fails as the matrix says. Acceptance: criterion 9.
3. [ ] The boundary test; planted cases. Acceptance: criterion 10.
4. [ ] The two browser modules; the four files' copies replaced. Acceptance: the four browser files pass in both projects.
5. [ ] `AGENTS.md`. Acceptance: criterion 8.
6. [ ] `evidence.md` spec 1 section.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- Browser files, each project alone on the machine: `browser-tests/account.spec.mjs`, `browser-tests/session-in-place.spec.mjs`, `browser-tests/two-step-required.spec.mjs`, `browser-tests/settings.spec.mjs`.
- No capture yet (spec 2 makes the tools); the static check of story 1.20 against a base build of `8edcf38`: the only differences are the entries of `components.css`'s rules (each selector is a `ui-` class no element carries); record the summary.

## Done looks like

The shared stylesheet exists and loads first after the tokens, three guards are in `npm test`, one backdrop helper remains, rule 17 is in `AGENTS.md`, and nothing on screen has changed.
