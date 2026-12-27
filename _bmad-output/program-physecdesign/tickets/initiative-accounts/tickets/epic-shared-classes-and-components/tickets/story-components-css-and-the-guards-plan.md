---
ticket: 1
title: "Story 1.21, spec 1: components.css, its import, and the guards"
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
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/brownfield.md'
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

1. [x] `components.css` and the import. Acceptance: criterion 1's file; `npm run build` green; in the built `index-*.css`, `components.css`'s rules come right after the token rule and before every other rule (read the built file).
2. [x] The style test's kind 8 with the ratchet, the import case, the `components.css` assertion; each planted case fails as the matrix says. Acceptance: criterion 9.
3. [x] The boundary test; planted cases. Acceptance: criterion 10.
4. [x] The two browser modules; the four files' copies replaced. Acceptance: the four browser files pass in both projects.
5. [x] `AGENTS.md`. Acceptance: criterion 8.
6. [x] `evidence.md` spec 1 section.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- Browser files, each project alone on the machine: `browser-tests/account.spec.mjs`, `browser-tests/session-in-place.spec.mjs`, `browser-tests/two-step-required.spec.mjs`, `browser-tests/settings.spec.mjs`.
- No capture yet (spec 2 makes the tools); the static check of story 1.20 against a base build of `8edcf38`: the only differences are the entries of `components.css`'s rules (each selector is a `ui-` class no element carries); record the summary.

## Done looks like

The shared stylesheet exists and loads first after the tokens, three guards are in `npm test`, one backdrop helper remains, rule 17 is in `AGENTS.md`, and nothing on screen has changed.

## Review Triage Log

Review of 2026-12-12 on the diff of `site-studio/` against `b7d2799` (the spec folder's merge; `8edcf38..b7d2799` holds only the frozen spec folder). Three layers, each on Opus 5.5 at medium effort: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V). Verdicts by the build session. No finding routed to patch, intent_gap or bad_spec, so there was no patch round.

| # | Layer | Finding | Verdict | Route and evidence |
|---|---|---|---|---|
| 1 | V | `expectSharedClasses` has no committed self-test, so a broken helper would pass every later call | medium | Rejected for this spec because the fix edits the spec. The matrix row says the scratch case is "shown with a throwaway Playwright test file outside `browser-tests/`, or a temporary test removed before commit", and the Code Map has no such file. The implementer showed the scratch case, and so did the build session: a bare button is listed as `button.(no class) "Save" lacks ui-button`, `within` checks its root, and `except` skips. Leftover note for the orchestrator: add a committed `setContent` self-test before spec 9 relies on the helper. |
| 2 | B | AGENTS.md names `src/ui/` parts and `expectSharedClasses` calls that do not exist yet | false | This is D-18's ruled final wording, copied verbatim. Specs 3 and 4 add the parts, and spec 9 adds the calls. |
| 3 | E | AGENTS.md's focus bullet does not mention the 13-file ratchet | low | Deferred: AGENTS.md is an agent-context file, and the D-18 text is ruled and copied verbatim. The ratchet is temporary; after spec 8 it is gone and the bullet is exact. Not appended to `deferred-work.md` because the build brief limits this session to the Code Map's files; reported to the orchestrator instead. |
| 4 | B | The boundary test passes with a diagnostic when `src/ui/` is missing | false | The spec and D-14 require this: "If `src/ui/` does not exist, the test passes with one `t.diagnostic` line". |
| 5 | B | `@babel/parser` is only a transitive dependency | false | D-14 (a) ruled `createRequire` with no new dependency. Adding one is both Ask First and a Never. If the test cannot load the parser, it fails with a clear message. |
| 6 | B, E | The module-state check misses `new Array()`, closures returned by an IIFE, objects returned by a call, `export default {}` and static class fields | low | Rejected. D-14 names the shapes to check and says review covers the rest (CA-66). Each extra shape adds branches, and no `src/ui/` code exists yet. |
| 7 | B, E | Banned names can be reached through template-literal or optional computed keys and through `window.document.cookie`; hooks through an alias, an optional call or a computed key | low | Rejected. These are deliberate evasion shapes, unlikely in everyday code, and each fix adds branches. The dotted forms, optional or not (`window?.fetch`, `localStorage?.getItem`), are still caught by the identifier rule. |
| 8 | B, E | Any identifier named `fetch`, `caches` and so on is flagged, even `props.caches` or an object key | low | Rejected. D-14 says "any reference … identifier", and the outcome is a loud failure naming file and line, never a silent pass. |
| 9 | B, E | Only `.js` and `.jsx` files under `src/ui/` are scanned | false | D-14 (a) says "each `src/ui/*.js(x)`", and `src/` has no `.ts`, `.tsx` or `.mjs` sources. |
| 10 | B, E | `input type=submit` and `type=button` are skipped, and `reset` or `image` inputs would need `ui-field-control` | false | D-15 lists `submit` and `button` as not text-like. A search of `src/**/*.jsx` finds no `reset` or `image` inputs. Activity's `date` inputs (`ActivityPage.jsx` 453 and 460) are meant to carry `ui-field-control` (`class-map.md` section 3), which is what the helper requires. |
| 11 | B | `role="alertdialog"` and `[role=button]` elements are not checked | false | D-15 names the kinds to check, and `src/` has no `alertdialog`. Links drawn as buttons are judged in review (D-15, Cons). |
| 12 | B | Only `ui-button` is checked, not a variant, and a `role=dialog` card with `.ui-dialog` alone would fail | false | D-15 (a) defines exactly these checks. |
| 13 | E | `except` should also skip a matched container's descendants | false | D-15 says elements that match a selector are skipped. D-10 gives the Settings dialog's own buttons `ui-button`, so they must still be checked. |
| 14 | E | `visible()` counts controls hidden with `visibility:hidden` or `opacity:0` as visible | low | Rejected. The spec defines visible as `element.checkVisibility()`, and the outcome would be a loud failure, not a silent pass. |
| 15 | B, E | When `within` matches nothing, the call waits out the timeout with an unclear error, and the handle is not disposed | low | Rejected. The test still fails, and the handle goes when the page closes. |
| 16 | E | An invalid `except` selector throws without naming it | low | Rejected. The failure is loud, and the selector is on the calling line. |
| 17 | B | The Chromium-only restriction is only a comment | false | D-15 puts the restriction at the call sites: they are skipped in `webkit-iphone`, like the axe checks. |
| 18 | B | `.ui-dialog-backdrop-solid` does not reset the native dialog's sizing | false | `components.css` is `class-map.md` section 1 verbatim, and any change is Ask First. No element carries the class yet, and the screens keep their own size rules (D-2). |
| 19 | E | The variants' hover rules apply to disabled and busy buttons | false | The text is verbatim. The busy modifiers come after the hover rules in the same file and set the fill, and the shared rules copy the screens' current rules. |
| 20 | E | `ui-dialog-backdrop` alone does not centre the dialog | false | The text is verbatim, and `class-map.md` section 3 always pairs the class with `-solid` or `-dim`. |
| 21 | B | The header comment says every value is a token apart from the dialog's padding and gap, yet borders, `.6` and font weights are literals | low | Rejected. The comment is the ruled verbatim text, it is about colours and sizes, and any change is Ask First. |
| 22 | B | The button variants are uneven: no hover on danger-outline, no padding reset on the link button, no `[disabled]` state | false | Each body holds exactly what every copy writes alike (D-2, `class-map.md` section 4). |
| 23 | B | The invalid border goes from 1 px to 2 px and shifts the layout | false | That is how every screen looks today, and D-2 forbids a visible change. |
| 24 | B | The backdrop read relies on a padding heuristic | false | The heuristic is story 1.20's (D-12), and the spec requires the move to keep it unchanged. |
| 25 | B | `expectSettingsBackdrop` keeps its own read code, and its WebKit branch differs | false | The spec says to move the code "unchanged". The difference comes from story 1.20, and D-17 (b) leaves it to story 3.4. |
| 26 | B | `:modal` is now required, with no proof that every caller opens its dialog with `showModal` | false | Layer E confirmed that every caller uses `showModal`; the browser-file results are in `evidence.md`. |
| 27 | B | `FOCUS_PROTOTYPE_FILES` repeats the 16 names of the colour ratchet | low | Rejected. The two lists mean different things: a prototype can leave the colour list (its count at zero) and still be a prototype, so deriving one list from the other would start refusing its focus rules. D-13 names "the 16 files". |
| 28 | B | Kind 8 checks only `outline`, not rings drawn with `box-shadow` or `border` | false | D-13 (a) defines kind 8 as `outline` or `outline-*`. |
| 29 | B | `ENTRIES` is hard-coded | false | D-13 says "The entries are named by path". |
| 30 | B, E | `isSheet` misses stylesheets imported with `?inline` or `?url` and named imports such as `import s from "x.css"` | low | Rejected. A search finds none in `src/` or `qa/`, and supporting these forms adds branches for a case nobody writes here. |
| 31 | B | The new import case overlaps story 1.20's import test | false | The spec asks for an addition, and changing an existing assertion is a Never. |
