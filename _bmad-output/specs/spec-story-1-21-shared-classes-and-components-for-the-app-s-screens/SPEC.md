---
id: SPEC-story-1-21-shared-classes-and-components-for-the-app-s-screens
status: done (built in specs 1 to 10, with fix specs 11 to 13, merged into develop by pull request 32 on 2026-12-14 after a whole-story review and two pull request rounds); frozen 2026-12-12, on the rulings of D-1 to D-22 (all option (a)): D-3, D-8, D-9, D-10, D-11, D-21 and D-22 Kevin's ("Yes, all (a)", 2026-12-12), the rest Claude, accepted on Kevin's instruction, 2026-12-12; spec review applied (review-spec.md); ready for bmad-build
companions:
  - acceptance-trace.md
  - brownfield.md
  - class-map.md
  - shared-components.md
  - decisions.md
  - deferred-intake.md
  - review-spec.md
  - ../spec-story-1-20-theme-tokens-for-the-app-s-styles/decisions.md
  - ../../planning-artifacts/sprint-change-proposal-2026-12-11-shared-component-classes.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../../site-studio/AGENTS.md
  - ../../../site-studio/qa/style-equivalence/README.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test, and validate. Source documents are for traceability only.

# Story 1.21: Shared classes and components for the app's screens

The acceptance contract is story 1.21 of epics draft 0.7 (`epics.md`, "### Story 1.21", 867–903), read with standing rules 15, 16 and 17, the definition of done, CA-62 to CA-66 (each "Yes (Kevin, sprint change proposal on shared component classes, 2026-12-11)"), architecture K26 and its implementer rule, UX section 11's row, and the approved proposal (sections 5.1 to 5.9 and decision 10). Where this spec summarises a criterion, the story's wording governs. `acceptance-trace.md` numbers its 21 criteria and maps each to a capability and the build spec that owns it. Jira: SCRUM-353 (label `1-21-shared-classes-and-components-for-the-app-s-screens`).

**Status: frozen 2026-12-12.** Every D-n in `decisions.md` (D-1 to D-22) was ruled on 2026-12-12 as its option (a): D-3, D-8, D-9, D-10, D-11, D-21 and D-22 by Kevin ("Yes, all (a)", shown each with its alternative), the other fifteen by the orchestrator session (Claude, accepted on Kevin's instruction; Kevin may overrule any). The eleven recorded limits are accepted with the rulings. The spec review (three lenses on `opus` at medium effort: 38 findings) is applied as `review-spec.md` records. `deferred-intake.md`'s hand-offs are in `deferred-work.md` under "Deferred from: story 1.21 spec (2026-12-12)". The build order is strictly 1 to 9. Nothing is built. Code references are to `site-studio/` at `8edcf38` (`develop`, story 1.20 merged and marked done).

**Planning notes (recorded here, not in the epics).** The proposal's counts predate story 1.15; the recount with Settings is `brownfield.md` section 1, and its one addition is `ui-choice` (D-6), as the story's Notes allow. Rule 17's sentence "an element the app moves focus to … carries `ui-focus-target`" would move seven alerts from today's 2 px offset to 4 px; this spec classes by today's offset instead (D-9, Kevin's ruling), and `site-studio/AGENTS.md` says so (D-18). The story's one approved exception, the invite panel's Tab trap bringing back focus from outside, describes what the panel already does at `8edcf38`; the unified trap changes nothing a user can do there (D-21, Kevin's). The criteria hold as written, apart from what Kevin ruled in D-3, D-8, D-9, D-10, D-11 and D-21.

## The product owner's rules for shared parts (binding)

> "Share stable behavior, not specific business rules. Keep shared components focused on generic mechanics (like focus management, layout, or core utilities) and let individual pages pass in specific business logic or content."

> "Keep shared components stateless. Pass data in via parameters/props rather than storing mutable state inside the shared class itself."

Read with ruling R2 (CA-64): no business or page data in a shared part; the page owns open or closed, values, error and hint text, busy and disabled, and where focus goes; a shared part may hold only mechanics of no interest to the page (a dialog's layer, a native dialog's open state, the element focused before it opened, a focus trap's bookkeeping).

## Why

Kevin asked for one set of shared classes and components (2026-12-11, CA-62 to CA-66), following finding F2 of the theme-tokens proposal. Every Epic 1 screen styles its own buttons, fields, chips, panels and dialogs, and rewrites the same mechanics: field wiring three times, the dialog focus trap four times (and the copies already differ), the page title seven times, the page frame four times. Each new screen copies one of them. Story 1.20 gave every screen the same values; this story gives them the same parts, with no change on screen apart from one approved fix, so that stories 1.16 to 1.19 and Epic 3 start from them.

## Capabilities

- **CAP-1**
  - **intent:** One stylesheet of shared `ui-` classes, loaded right after the token file, draws every button, field, chip, panel, notice, alert and dialog of the converted screens, and holds all their focus styling on classes.
  - **success:** `src/theme/components.css` equals `class-map.md` section 1; `main.jsx` imports it on the line after `theme/tokens.css`; each element carries the classes of `class-map.md` section 3 and each screen rule keeps only what section 4 says stays; no Epic 1 stylesheet keeps a focus outline rule apart from the listed exception (criteria 1, 2, 7, 14, 15).
- **CAP-2**
  - **intent:** The mechanics several screens repeat are written once, as stateless components that take content, handlers and state from the page.
  - **success:** `src/ui/` holds the eight parts of `shared-components.md`, each used where it is a drop-in and nowhere else; each renders the DOM it replaces; the boundary test passes; neither dialog closes itself or moves focus on close (criteria 3–6, 12).
- **CAP-3**
  - **intent:** Nothing changes in appearance or behaviour, apart from the invite panel's Tab trap bringing back focus that has got outside it.
  - **success:** zero differences in the DOM, accessibility-tree and computed-style comparisons of the 47 states at 1280 and 390 px, forced states included, after a zero-difference control; the existing browser tests pass with assertions unchanged; the added dialog tests, including the invite panel bringing back focus from outside, pass (D-21) (criteria 12, 13, 16, 18–20).
- **CAP-4**
  - **intent:** Tests keep rule 17 for every later story.
  - **success:** the style test's focus case, the `src/ui/` boundary test and the shared-class helper each fail on a planted breach, naming it, and pass on the finished tree (criteria 9–11).
- **CAP-5**
  - **intent:** People and agents working in `site-studio/` find rule 17 where they work.
  - **success:** `site-studio/AGENTS.md` has D-18's "Shared parts" section (criterion 8).
- **CAP-6**
  - **intent:** The story's evidence is recorded.
  - **success:** `evidence.md` holds the state list, each comparison's commands, commits and results, the copies converted and kept, the Settings recount, and the built CSS and JavaScript sizes before and after, raw, gzip and brotli (criteria 17–21).
- **CAP-7**
  - **intent:** Deferred items that bind this story are met and hand-offs recorded.
  - **success:** every row of `deferred-intake.md` marked Taken is met by the spec it names; D-20's dated lines are written at the freeze.

## Constraints

- No change in appearance or behaviour (CA-65) apart from the invite panel's fuller Tab trap (Kevin, 2026-12-11). Anything else that would change a pixel, a ring, a DOM node, an accessible name or a key's effect is a decision for Kevin, never settled in a build.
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
- Local checks are targeted (Kevin's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run build`, plus each spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request.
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

## Non-goals

- One size per kind of control, and the focus exception's end (proposal decision 10: story 3.4's spec decides).
- A status chip component and which statuses exist (story 3.3); merging near-duplicate colours and contrast fixes (story 3.4).
- Tables, page layouts, headers, a popover component (on a second popover), and the parts `class-map.md` section 7 leaves out.
- The prototype's screens (each uses the shared parts when a story rebuilds it, rule 17).
- The Settings Remove key dialog's mechanics (D-10).
- The deferred items `deferred-intake.md` marks Left.

## Access and restore

No record, route or access rule is added or changed. Nothing is restored.

## Limits recorded

As listed at the end of `decisions.md` (eleven, accepted with the rulings).

## Success signal

- `npm test`: the style test's focus case and the boundary test pass on the finished tree and fail on each planted breach.
- The capture: zero DOM, accessibility-tree and computed-style differences, forced states included, in all 47 states at both widths, after a clean control.
- The browser tests in Chromium and WebKit iPhone pass with assertions unchanged; the added dialog tests pass.
- `expectSharedClasses` passes on every converted screen.

## Assumptions

- The base is `8edcf38`; nothing else merges into `develop` before story 1.21 is built (stories 1.16 to 1.19 wait).
- Chromium's DevTools protocol forces `:focus-visible` (proposal section 9 had not tried it; spec 2 proves it or Asks First).
- `@babel/parser` stays installed with Vite's React plugin (D-14).
