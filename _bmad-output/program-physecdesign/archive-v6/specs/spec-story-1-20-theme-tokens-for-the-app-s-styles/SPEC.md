---
id: SPEC-story-1-20-theme-tokens-for-the-app-s-styles
status: done (built in specs 1 to 7, with fix specs 8 and 9, merged into develop by pull request 31 on 2026-12-12 after a whole-story review and one pull request round); frozen 2026-12-11, on the rulings of D-1 to D-18 (all option (a)): D-2 Kevin's ("Yes, keep all three", 2026-12-11), the rest Claude, accepted on Kevin's instruction, 2026-12-11; spec review applied (review-spec.md); ready for bmad-build
companions:
  - acceptance-trace.md
  - brownfield.md
  - token-map.md
  - decisions.md
  - deferred-intake.md
  - review-spec.md
  - ../../planning-artifacts/sprint-change-proposal-2026-12-10-theme-tokens.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../../site-studio/AGENTS.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test, and validate. Source documents are for traceability only.

# Story 1.20: Theme tokens for the app's styles

The acceptance contract is story 1.20 of epics draft 0.7 (`epics.md`, "### Story 1.20: Theme tokens for the app's styles", 837–865), read with standing rules 5, 15, 16 and 17, the definition of done, the choices CA-59 to CA-61 (each "Yes (Kevin, sprint change proposal on theme tokens, 2026-12-10)"), architecture K25, UX section 10's "Theme tokens" row, and the approved proposal's sections 5.3 to 5.5. Story 1.21 (867–905, CA-62 to CA-66) follows and owns shared `ui-` classes, shared components, focus rules and markup; this story changes no markup and no class. Where this spec summarises a criterion, the story's wording governs. `acceptance-trace.md` numbers its 14 criteria and maps each to a capability and the one build spec that owns it. Jira: SCRUM-352 (label `1-20-theme-tokens-for-the-app-s-styles`).

**Status: frozen 2026-12-11.** Every D-n in `decisions.md` (D-1 to D-18) was ruled on 2026-12-11 as its option (a): D-2 by Kevin ("Yes, keep all three"), the other seventeen by the orchestrator session (Claude, accepted on Kevin's instruction; Kevin may overrule any). The eleven recorded limits are accepted with the rulings. The spec review (three lenses on `opus` at medium effort: 53 findings) is applied as `review-spec.md` records. `deferred-intake.md`'s dated lines are in `deferred-work.md`, dated 2026-12-11. The build order is strictly 1 to 7. Nothing is built. Code references are to `site-studio/` at `1b92e24` (`develop`, story 1.15 merged).

**Planning notes (recorded here, not in the epics).** CA-59's counts (36 colours, 4 shadows) were taken before story 1.15 merged; its `settings.css` and the account menu's use of `--mint` add three values, kept as tokens by D-2. Criterion 8 names two backdrops; the Settings dialog's `::backdrop` is a third, asserted too (D-12). The criteria hold as written.

## Why

The app has no shared style values. The 13 stylesheets of Epic 1's screens type 451 colour literals (42 distinct values) and their radii, type sizes, focus ring, targets and layers by hand; the prototype's 16 stylesheets type 883 more (at `1b92e24`; 878 once the five variables leave `styles.css`). Changing the teal or fixing a contrast reading means editing many files, and each new screen copies the last. Kevin asked for theme tokens (2026-12-10, CA-59 to CA-61): one place for each value, with Epic 1 converted now while it is small, and no change on screen.

## Capabilities

- **CAP-1**
  - **intent:** One token file defines the app's colours, shadows, radii, type sizes, focus ring, targets and layers, with today's values, and every entry point loads it before the stylesheets that use it.
  - **success:** `src/theme/tokens.css` matches `token-map.md` section 1 (D-1, D-2); `main.jsx` imports it second and the PDF harness before `styles.css` (D-7); the five prototype variables resolve to their old values (D-6); no spacing token; the style test's token-file and import-order cases pass (criteria 1, 3, 11).
- **CAP-2**
  - **intent:** The 13 Epic 1 stylesheets take every colour and shadow from the tokens, and radii, type sizes, focus, targets and layers from the token whose role fits.
  - **success:** each file's declarations equal `token-map.md` (D-3 to D-6); none holds a colour literal, a `var()` fallback or a prototype variable; the style test lists none of them (criterion 2).
- **CAP-3**
  - **intent:** A unit test keeps colour, shadow and layer literals out of new styles and lets the prototype's counts only fall.
  - **success:** `tests/style-tokens.test.mjs` in `npm test` fails on each kind of D-8 with file and line, on a count that differs from the list (D-9) and on an undefined token, and passes on the finished tree; a deliberate breakage of each kind is shown to fail (criteria 5, 6, 7).
- **CAP-4**
  - **intent:** Nothing changes in appearance.
  - **success:** the static check reports zero differences between the base build and the finished build, and equal values for the five variables (D-10); the computed-style comparison of 28 states at two widths reports zero differences after a zero-difference control (D-11); the three backdrops keep their colours in Chromium and WebKit iPhone (D-12); the existing browser tests pass unchanged apart from D-12's backdrop assertions, which are first run on the unconverted files (criteria 8, 10, 12, 13).
- **CAP-5**
  - **intent:** People and agents working in `site-studio/` find rule 16 where they work.
  - **success:** `site-studio/AGENTS.md` has D-14's "Styles" section (criterion 4).
- **CAP-6**
  - **intent:** The story's evidence is recorded, and the story leaves JavaScript colours alone.
  - **success:** `evidence.md` holds both comparisons' commands, commits and results, and the CSS sizes before and after (raw, gzip, brotli); the story's diff changes no `.js` or `.jsx` file except the two import lines (criteria 9, 12, 13, 14).
- **CAP-7**
  - **intent:** Deferred items that bind this story are met and hand-offs recorded.
  - **success:** every row of `deferred-intake.md` marked Taken or Taken in part is met by the spec it names; D-17's dated lines are written at the freeze.

## Constraints

- No visible change: every token's value is one the app uses today (CA-60), and every converted value resolves to exactly what it was. Where exact equivalence would fail or two values would merge, it is a decision (D-2), never settled in a build.
- Values only: no selector, class, markup, JavaScript behaviour or file location changes. Shared classes, components and focus rules are story 1.21's (CA-62 to CA-66).
- No new dependency and no CI change: the style test runs in `npm test`; the checking scripts use Node's own modules (D-8, D-10).
- No spacing, weight or line-height tokens (CA-59). Type sizes and targets with no fitting role stay literal (D-4, D-5).
- The token file is the only stylesheet that declares custom properties or holds colour literals among converted files; it is imported after `invitationAddress.js`, which stays first in `main.jsx`.
- Tokens are defined on `:root, ::backdrop` (the proposal's `::backdrop` reason, not re-verified).
- The prototype's 16 stylesheets are not converted; their literals only fall (D-9).

### Always

- Build to the decisions in `decisions.md` as ruled (2026-12-11); a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, in the order of `stories.yaml` (1 → 7). Files, in that order (a later spec edits an earlier spec's file only for its own rows). This list governs; each build spec's Code Map must equal its entry:
  - spec 1: `src/theme/tokens.css` (new), `src/main.jsx` (one import line and its comment), `qa/pdf-import-harness.jsx` (one import line), `src/styles.css` (line 2: the five declarations removed), `tests/style-tokens.test.mjs` (new), `qa/style-equivalence/static-check.mjs` and `README.md` (new), `.gitignore` (the `.out/` folder), `site-studio/AGENTS.md`, `evidence.md` (this folder, new);
  - spec 2: `browser-tests/style-capture.spec.mjs` (new), `qa/style-equivalence/compare-computed.mjs` and `leave-out.txt` (new), `qa/style-equivalence/README.md`, `evidence.md` (this folder);
  - spec 3: `src/admin/signin.css`, `src/admin/resetNotice.css`, `src/account-menu.css`, `src/account/twoStepRequired.css`, `src/admin/setup.css`, `tests/style-tokens.test.mjs` (list), `browser-tests/session-in-place.spec.mjs`, `browser-tests/account.spec.mjs`, `browser-tests/two-step-required.spec.mjs` (backdrop assertions), `evidence.md`;
  - spec 4: `src/account/account.css`, `src/admin/invitation.css`, `tests/style-tokens.test.mjs` (list), `evidence.md`;
  - spec 5: `src/admin/administration.css`, `src/admin/activity.css`, `tests/style-tokens.test.mjs` (list), `evidence.md`;
  - spec 6: `src/admin/settings.css`, `src/projects/projects.css`, `src/projects/projectsList.css`, `src/projects/project-page.css`, `tests/style-tokens.test.mjs` (list), `browser-tests/settings.spec.mjs` (backdrop assertion), `evidence.md`;
  - spec 7: `evidence.md`, `qa/style-equivalence/README.md` (corrections only).
- Every spec runs the static check against the same base build (`1b92e24`, or the base the orchestrator names) and records its summary in `evidence.md`.
- Local checks are targeted (Kevin's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run build`, plus each spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request.

### Conversion specs (3 to 6)

- Ask First: a value with no row in `token-map.md`; a row that looks wrong (report it; do not change the map).
- Never: change a selector, a value a row marks literal, a comment, another stylesheet, markup or an assertion other than D-12's; leave a `var()` fallback or a prototype variable in a converted file.
- Edit by D-13 (a): a throwaway script (not committed) changing declaration values only, then the whole diff of each file read line by line against the map; layout kept (one rule per line, no added spaces).
- Each records the static check's summary against the base in `evidence.md` and shows one planted wrong token failing it, then reverts it.

### Ask First

- Any token, name or value not in `token-map.md` section 1; any value that cannot keep its exact look.
- Any dependency, or a change to CI.
- Any change outside the spec's file list.

### Never

- Change a selector, a class, markup, a JavaScript behaviour or a test's assertion other than D-12's backdrop colours.
- Merge two values, round a value, or pick a token by its value where `token-map.md` says literal.
- Leave a colour fallback inside `var()` in a converted file, or use a prototype variable in one.
- Convert a JavaScript colour, an inline style, Leaflet's stylesheet or the harness's inline `<style>`.
- Edit files by bulk search-and-replace outside the D-13 exception for the spec's own stylesheets; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build; write a secret anywhere (none is involved).

## Non-goals

- Shared `ui-` classes, shared components, one focus rule, uniform sizes (story 1.21).
- Converting the prototype's 16 stylesheets (each when a story rebuilds its screen, standing rule 16).
- Merging near-duplicate colours and contrast fixes (story 3.4); status colours beyond today's (story 3.3).
- A dark or high-contrast theme; spacing tokens.
- Loading the map workspace on demand (the proposal's finding F1, a separate change by Kevin's ruling on its decision 9).
- Colours in JavaScript, inline styles, the logo, the QR code, the load-failure message (criterion 9).
- The deferred items `deferred-intake.md` marks "not this story's".

## Access and restore

No record, route or access rule is added or changed. Nothing is restored.

## Limits recorded

As listed at the end of `decisions.md` (fourteen: eleven accepted at the freeze, 12 and 13 added after build 1's review, 14 after build 2's review).

## Success signal

- Unit tests: `style-tokens.test.mjs` passes on the finished tree and fails on a planted colour literal, named colour, fallback, undefined token, custom property, shadow literal, layer literal, a count above or below the list, and a missing token-file import.
- The static check: zero differences between the base and finished production builds; the five prototype variables equal; sizes recorded.
- The computed-style comparison: zero differences in 28 states at 1280 and 390 px after a clean control run.
- Browser tests in Chromium and WebKit iPhone: the three backdrops' exact colours; the files of each converted screen pass unchanged.

## Assumptions

- The base commit for "before" is `1b92e24`; nothing else merges into `develop` before story 1.20 is built (story 1.21 and 1.16 wait for it).
- Story 1.21's build sessions recount with these tokens and extend the capture tools (D-15).
- The browser versions Playwright 1.63 installs pass `:root`'s custom properties to `::backdrop`; the `::backdrop` selector in the token file covers older ones (proposal, not re-verified).
