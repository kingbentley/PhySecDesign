---
tracker_id: "SCRUM-352"
type: epic
title: "Story 1.20: Theme tokens for the app's styles"
parent: "initiative-accounts"
covers: ["R11"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/evidence.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/token-map.md", "_bmad-output/program-physecdesign/sprint-change-proposal-2026-12-10-theme-tokens/sprint-change-proposal-2026-12-10-theme-tokens.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "site-studio/AGENTS.md"]
after: ["epic-settings-installation-sign"]
status: done
---

# Story 1.20: Theme tokens for the app's styles

## Description

As a designer, I want the app's colours and shared style values defined once, so that a change made in one place reaches every screen and new screens match the old ones.

The app has no shared style values. The 13 stylesheets of Epic 1's screens type 451 colour literals (42 distinct values) and their radii, type sizes, focus ring, targets and layers by hand; the prototype's 16 stylesheets type 883 more (at `1b92e24`; 878 once the five variables leave `styles.css`). Changing the teal or fixing a contrast reading means editing many files, and each new screen copies the last. The product owner asked for theme tokens (2026-12-10, CA-59 to CA-61): one place for each value, with Epic 1 converted now while it is small, and no change on screen.

## Outcome

A change made in one place reaches every screen and new screens match the old ones.

## Requirements

- R1 (CAP-1): One token file defines the app's colours, shadows, radii, type sizes, focus ring, targets and layers, with today's values, and every entry point loads it before the stylesheets that use it. Success: `src/theme/tokens.css` matches `token-map.md` section 1 (D-1, D-2); `main.jsx` imports it second and the PDF harness before `styles.css` (D-7); the five prototype variables resolve to their old values (D-6); no spacing token; the style test's token-file and import-order cases pass (criteria 1, 3, 11).
- R2 (CAP-2): The 13 Epic 1 stylesheets take every colour and shadow from the tokens, and radii, type sizes, focus, targets and layers from the token whose role fits. Success: each file's declarations equal `token-map.md` (D-3 to D-6); none holds a colour literal, a `var()` fallback or a prototype variable; the style test lists none of them (criterion 2).
- R3 (CAP-3): A unit test keeps colour, shadow and layer literals out of new styles and lets the prototype's counts only fall. Success: `tests/style-tokens.test.mjs` in `npm test` fails on each kind of D-8 with file and line, on a count that differs from the list (D-9) and on an undefined token, and passes on the finished tree; a deliberate breakage of each kind is shown to fail (criteria 5, 6, 7).
- R4 (CAP-4): Nothing changes in appearance. Success: the static check reports zero differences between the base build and the finished build, and equal values for the five variables (D-10); the computed-style comparison of 28 states at two widths reports zero differences after a zero-difference control (D-11); the three backdrops keep their colours in Chromium and WebKit iPhone (D-12); the existing browser tests pass unchanged apart from D-12's backdrop assertions, which are first run on the unconverted files (criteria 8, 10, 12, 13).
- R5 (CAP-5): People and agents working in `site-studio/` find rule 16 where they work. Success: `site-studio/AGENTS.md` has D-14's "Styles" section (criterion 4).
- R6 (CAP-6): The story's evidence is recorded, and the story leaves JavaScript colours alone. Success: `evidence.md` holds both comparisons' commands, commits and results, and the CSS sizes before and after (raw, gzip, brotli); the story's diff changes no `.js` or `.jsx` file except the two import lines (criteria 9, 12, 13, 14).
- R7 (CAP-7): Deferred items that bind this story are met and hand-offs recorded. Success: every row of `deferred-intake.md` marked Taken or Taken in part is met by the spec it names; D-17's dated lines are written at the freeze.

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
- Local checks are targeted (the product owner's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run build`, plus each spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request.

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

## Done when

- Unit tests: `style-tokens.test.mjs` passes on the finished tree and fails on a planted colour literal, named colour, fallback, undefined token, custom property, shadow literal, layer literal, a count above or below the list, and a missing token-file import.
- The static check: zero differences between the base and finished production builds; the five prototype variables equal; sizes recorded.
- The computed-style comparison: zero differences in 28 states at 1280 and 390 px after a clean control run.
- Browser tests in Chromium and WebKit iPhone: the three backdrops' exact colours; the files of each converted screen pass unchanged.

## Boundaries

- Shared `ui-` classes, shared components, one focus rule, uniform sizes (story 1.21).
- Converting the prototype's 16 stylesheets (each when a story rebuilds its screen, standing rule 16).
- Merging near-duplicate colours and contrast fixes (story 3.4); status colours beyond today's (story 3.3).
- A dark or high-contrast theme; spacing tokens.
- Loading the map workspace on demand (the proposal's finding F1, a separate change by the product owner's ruling on its decision 9).
- Colours in JavaScript, inline styles, the logo, the QR code, the load-failure message (criterion 9).
- The deferred items `deferred-intake.md` marks "not this story's".

### Access and restore

No record, route or access rule is added or changed. Nothing is restored.

### Limits recorded

As listed at the end of `decisions.md` (fourteen: eleven accepted at the freeze, 12 and 13 added after build 1's review, 14 after build 2's review).

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R11
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.20: Theme tokens for the app's styles"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/evidence.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/token-map.md
- source — _bmad-output/program-physecdesign/sprint-change-proposal-2026-12-10-theme-tokens/sprint-change-proposal-2026-12-10-theme-tokens.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — site-studio/AGENTS.md

## Notes

- Waits on epic-settings-installation-sign because: it needs its stylesheets, so that they are included.
- Assumption: The base commit for "before" is `1b92e24`; nothing else merges into `develop` before story 1.20 is built (story 1.21 and 1.16 wait for it).
- Assumption: Story 1.21's build sessions recount with these tokens and extend the capture tools (D-15).
- Assumption: The browser versions Playwright 1.63 installs pass `:root`'s custom properties to `::backdrop`; the `::backdrop` selector in the token file covers older ones (proposal, not re-verified).
