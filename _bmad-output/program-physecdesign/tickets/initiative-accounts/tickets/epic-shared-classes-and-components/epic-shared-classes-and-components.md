---
tracker_id: "SCRUM-353"
type: epic
title: "Story 1.21: Shared classes and components for the app's screens"
parent: "initiative-accounts"
covers: ["R11"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/class-map.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/evidence.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/shared-components.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md", "_bmad-output/program-physecdesign/sprint-change-proposal-2026-12-11-shared-component-classes/sprint-change-proposal-2026-12-11-shared-component-classes.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "site-studio/AGENTS.md", "site-studio/qa/style-equivalence/README.md"]
after: ["epic-theme-tokens-for-the-app"]
status: done
---

# Story 1.21: Shared classes and components for the app's screens

## Description

As a designer, I want buttons, fields, chips, panels and dialogs drawn by one set of shared classes, and their repeated mechanics written once, so that every screen's controls look and behave alike and a new screen gets them without copying code.

The product owner asked for one set of shared classes and components (2026-12-11, CA-62 to CA-66), following finding F2 of the theme-tokens proposal. Every Epic 1 screen styles its own buttons, fields, chips, panels and dialogs, and rewrites the same mechanics: field wiring three times, the dialog focus trap four times (and the copies already differ), the page title seven times, the page frame four times. Each new screen copies one of them. Story 1.20 gave every screen the same values; this story gives them the same parts, with no change on screen apart from one approved fix, so that stories 1.16 to 1.19 and Epic 3 start from them.

## Outcome

Every screen's controls look and behave alike and a new screen gets them without copying code.

## Requirements

- R1 (CAP-1): One stylesheet of shared `ui-` classes, loaded right after the token file, draws every button, field, chip, panel, notice, alert and dialog of the converted screens, and holds all their focus styling on classes. Success: `src/theme/components.css` equals `class-map.md` section 1; `main.jsx` imports it on the line after `theme/tokens.css`; each element carries the classes of `class-map.md` section 3 and each screen rule keeps only what section 4 says stays; no Epic 1 stylesheet keeps a focus outline rule apart from the listed exception (criteria 1, 2, 7, 14, 15).
- R2 (CAP-2): The mechanics several screens repeat are written once, as stateless components that take content, handlers and state from the page. Success: `src/ui/` holds the eight parts of `shared-components.md`, each used where it is a drop-in and nowhere else; each renders the DOM it replaces; the boundary test passes; neither dialog closes itself or moves focus on close (criteria 3–6, 12).
- R3 (CAP-3): Nothing changes in appearance or behaviour, apart from the invite panel's Tab trap bringing back focus that has got outside it. Success: zero differences in the DOM, accessibility-tree and computed-style comparisons of the 47 states at 1280 and 390 px, forced states included, after a zero-difference control; the existing browser tests pass with assertions unchanged; the added dialog tests, including the invite panel bringing back focus from outside, pass (D-21) (criteria 12, 13, 16, 18–20).
- R4 (CAP-4): Tests keep rule 17 for every later story. Success: the style test's focus case, the `src/ui/` boundary test and the shared-class helper each fail on a planted breach, naming it, and pass on the finished tree (criteria 9–11).
- R5 (CAP-5): People and agents working in `site-studio/` find rule 17 where they work. Success: `site-studio/AGENTS.md` has D-18's "Shared parts" section (criterion 8).
- R6 (CAP-6): The story's evidence is recorded. Success: `evidence.md` holds the state list, each comparison's commands, commits and results, the copies converted and kept, the Settings recount, and the built CSS and JavaScript sizes before and after, raw, gzip and brotli (criteria 17–21).
- R7 (CAP-7): Deferred items that bind this story are met and hand-offs recorded. Success: every row of `deferred-intake.md` marked Taken is met by the spec it names; D-20's dated lines are written at the freeze.

## Constraints

- No change in appearance or behaviour (CA-65) apart from the invite panel's fuller Tab trap (the product owner, 2026-12-11). Anything else that would change a pixel, a ring, a DOM node, an accessible name or a key's effect is a decision for the product owner, never settled in a build.
- No class the screens have today is removed or renamed: shared classes are added in front of them (264-plus test lookups and three code lookups depend on them).
- A shared class holds exactly what every copy of its kind writes alike, never a size or spacing; sizes, spacing, placement and layout stay on each screen's class (CA-62, CA-65); the dialog's padding and gap are the one shared spacing.
- Shared parts follow the two rules quoted above, and share only what repeats (R3): every class and option has two or more real uses or is named by CA-62 or CA-63.
- `components.css` obeys rule 16 (tokens only; no custom property; no colour literal) and is imported right after `tokens.css`, before every screen stylesheet.
- No new dependency and no CI change. Checks run in `npm test`; the capture stays skipped unless `STYLE_CAPTURE_OUT` is set.
- The prototype's stylesheets, its classes, its focus rule and its screens are untouched.

### Always
- Build to the decisions in `decisions.md` as ruled (2026-12-12); a change to a ruling is recorded in `.memlog.md` first, and in `class-map.md` or `shared-components.md` before a build uses it.
- One `bmad-build` session per spec file, strictly in the order of `stories.yaml` (1 → 9). Files, per spec (a later spec edits an earlier spec's file only for its own rows; this list governs, and each build spec's Code Map must equal its entry):
  - spec 1: `src/theme/components.css` (new), `src/main.jsx` (one import line and its comment), `tests/style-tokens.test.mjs` (focus case, ratchet list, import case), `tests/ui-boundary.test.mjs` (new; it passes while `src/ui/` does not exist yet, spec 3 creates it), `browser-tests/shared-classes.mjs` (new), `browser-tests/backdrop-helpers.mjs` (new), `browser-tests/account.spec.mjs`, `browser-tests/session-in-place.spec.mjs`, `browser-tests/two-step-required.spec.mjs`, `browser-tests/settings.spec.mjs` (the copies removed, `:modal` added), `site-studio/AGENTS.md`, `evidence.md` (this folder, new);
  - spec 2: `browser-tests/style-capture.spec.mjs`, `qa/style-equivalence/compare-computed.mjs`, `qa/style-equivalence/compare-dom.mjs`, `coverage.mjs`, `expected-ui-classes.json` (new), `qa/style-equivalence/leave-out.txt`, `qa/style-equivalence/README.md`, `tests/style-capture-ci-guard.test.mjs` (new), `evidence.md`;
  - spec 3: `src/ui/Field.jsx`, `Message.jsx`, `CardPage.jsx`, `useFocusOnMount.js`, `usePageTitle.js`, `copyText.js` (new); the pages that use them (spec 3's Code Map); one added browser test in `browser-tests/users-invite.spec.mjs` (copy with no clipboard API); `evidence.md`;
  - spec 4: `src/ui/ModalDialog.jsx`, `PanelDialog.jsx`, `focusable.js` (new); `src/main.jsx`, `src/account/TwoStepRequiredDialog.jsx`, `src/admin/InvitePanel.jsx`, `src/account/MyAccount.jsx`; the dialog tests (D-16) in their existing browser files; `evidence.md`;
  - spec 5: the JSX of part A (`src/admin/SignInPage.jsx`, `SetupPage.jsx`, `InvitationPage.jsx`, `RecoverPage.jsx`, `ResetPasswordPage.jsx`, `NewPasswordForm.jsx`, `InvitePanel.jsx`; `src/account/MyAccount.jsx`, `TwoStepSetup.jsx`, `TwoStepOffer.jsx`, `TwoStepRequiredDialog.jsx`; `src/AccountMenu.jsx`; `src/main.jsx`), shared classes added only; `evidence.md`;
  - spec 6: `src/admin/signin.css`, `setup.css`, `resetNotice.css`, `invitation.css`; `src/account-menu.css`; `src/account/twoStepRequired.css`, `account.css`; `tests/style-tokens.test.mjs` (ratchet lines); part A's browser files (helper calls); `evidence.md`;
  - spec 7: the JSX of part B (`src/admin/AdministrationPage.jsx`, `UsersTable.jsx`, `UnusedLinks.jsx`, `UserDetail.jsx`, `ResetLinkPanel.jsx`, `ProjectsAdmin.jsx`, `ProjectMembers.jsx`, `ActivityPage.jsx`, `SettingsPage.jsx`; `src/projects/CreateProjectForm.jsx`, `ProjectsPage.jsx`, `ProjectPage.jsx`), shared classes added only; `evidence.md`;
  - spec 8: `src/admin/administration.css`, `activity.css`, `settings.css`; `src/projects/projects.css`, `projectsList.css`, `project-page.css`; `tests/style-tokens.test.mjs` (ratchet lines); part B's browser files (helper calls); `evidence.md`;
  - spec 9: `evidence.md`, `qa/style-equivalence/README.md` (corrections only).
- Every spec runs the comparisons against the same base capture (`8edcf38`, or the base the orchestrator names) for the states its change can reach, and records the summary in `evidence.md`.
- Local checks are targeted (the product owner's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run build`, plus each spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request.
- Every class added or declaration moved follows `class-map.md`; every component follows `shared-components.md`.

### Ask First
- A class, a declaration or an element not in `class-map.md`; a member whose declarations do not match its row (report it; do not change the map).
- Any comparison difference other than the invite panel's trap; any element whose path changes in the DOM comparison.
- Any option on a shared part that `shared-components.md` does not name; any `useState`-family hook in `src/ui/`.
- Any dependency, or a change to CI; any change outside the spec's file list.

### Never
- Remove or rename a class the screens have today; change an assertion of an existing browser test (D-17's added `:modal` and the helper calls are additions).
- Change a size, a colour value, a text, an accessible name, an attribute or the order of elements; put a business rule, a network call or page data in `src/ui/`.
- Edit the prototype's stylesheets or screens, `tokens.css`, `.github/`, the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a build; write a secret anywhere (none is involved).

### The product owner's rules for shared parts (binding)

> "Share stable behavior, not specific business rules. Keep shared components focused on generic mechanics (like focus management, layout, or core utilities) and let individual pages pass in specific business logic or content."

> "Keep shared components stateless. Pass data in via parameters/props rather than storing mutable state inside the shared class itself."

Read with ruling R2 (CA-64): no business or page data in a shared part; the page owns open or closed, values, error and hint text, busy and disabled, and where focus goes; a shared part may hold only mechanics of no interest to the page (a dialog's layer, a native dialog's open state, the element focused before it opened, a focus trap's bookkeeping).

## Done when

- `npm test`: the style test's focus case and the boundary test pass on the finished tree and fail on each planted breach.
- The capture: zero DOM, accessibility-tree and computed-style differences, forced states included, in all 47 states at both widths, after a clean control.
- The browser tests in Chromium and WebKit iPhone pass with assertions unchanged; the added dialog tests pass.
- `expectSharedClasses` passes on every converted screen.

## Boundaries

- One size per kind of control, and the focus exception's end (proposal decision 10: story 3.4's spec decides).
- A status chip component and which statuses exist (story 3.3); merging near-duplicate colours and contrast fixes (story 3.4).
- Tables, page layouts, headers, a popover component (on a second popover), and the parts `class-map.md` section 7 leaves out.
- The prototype's screens (each uses the shared parts when a story rebuilds it, rule 17).
- The Settings Remove key dialog's mechanics (D-10).
- The deferred items `deferred-intake.md` marks Left.

### Access and restore

No record, route or access rule is added or changed. Nothing is restored.

### Limits recorded

As listed at the end of `decisions.md` (eleven, accepted with the rulings).

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R11
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.21: Shared classes and components for the app's screens"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/class-map.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/evidence.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/shared-components.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md
- source — _bmad-output/program-physecdesign/sprint-change-proposal-2026-12-11-shared-component-classes/sprint-change-proposal-2026-12-11-shared-component-classes.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — site-studio/AGENTS.md
- source — site-studio/qa/style-equivalence/README.md

## Notes

- Waits on epic-theme-tokens-for-the-app because: it needs the theme tokens.
- Assumption: The base is `8edcf38`; nothing else merges into `develop` before story 1.21 is built (stories 1.16 to 1.19 wait).
- Assumption: Chromium's DevTools protocol forces `:focus-visible` (proposal section 9 had not tried it; spec 2 proves it or Asks First).
- Assumption: `@babel/parser` stays installed with Vite's React plugin (D-14).
