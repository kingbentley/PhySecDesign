---
ticket: 5
title: "Story 1.21, spec 5: Shared classes in the JSX, part A (sign-in, set-up, invitation, account, dialogs)"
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
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/brownfield.md'
---

> Builds to D-2, D-4, D-6, D-8, D-9. Supports criteria 2, 7, 13, 16. Needs spec 4. **Frozen 2026-12-12 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The comparisons' base is `8edcf38` unless the orchestrator's brief names another.
>
> JSX `className` values only. No stylesheet, no logic. No secret, access rule, route, server file or gate. Code-writing subagent: Sonnet 5.5; reviewers Opus.

## Intent

**Problem:** The part-A screens' elements do not yet carry their shared classes, so their stylesheets cannot lose what the shared classes now give.

**Approach:** Add, in front of the existing classes, the shared classes `class-map.md` section 3 gives each element, and the focus classes of section 6, in the part-A files. Each shared body is a subset of what the element already declares, so nothing changes; the comparison proves it.

## Boundaries & Constraints

**Always:**
- Files: `src/admin/SignInPage.jsx`, `SetupPage.jsx`, `InvitationPage.jsx`, `RecoverPage.jsx`, `ResetPasswordPage.jsx`, `NewPasswordForm.jsx`, `InvitePanel.jsx`; `src/account/MyAccount.jsx`, `TwoStepSetup.jsx`, `TwoStepOffer.jsx`, `TwoStepRequiredDialog.jsx`; `src/AccountMenu.jsx`; `src/main.jsx` (the session-ended dialog's and the reset notice's elements only).
- For each element: the rows of `class-map.md` section 3 for its screen class (buttons with their variant, `ui-button-compact` and `ui-button-busy-fill` where listed; fields, hints, errors and choices not rendered by `Field`; chips `account-chip`, `two-step-chip`; the `account-error` alert; the alerts' `ui-focus-ring` comes from `Message` already) and section 6's lists A and B for the part-A elements (headings, status lines, the invite projects fieldset, links, the radio buttons; the sign-out warning heading takes `ui-focus-target`).
- Shared classes first, in the order of section 3, then the existing classes unchanged. A class built in code gains the shared classes in every branch.
- `ui-button-busy-fill` on exactly `signin-button`, `setup-button`, `two-step-button`, `invite-button`, `invitation-button` (every use, busy or not: the modifier only acts while `aria-disabled="true"`).
- D-8: `ResetPasswordPage.jsx` 94's "Done" paragraph gets no focus class (D-8 (a)).
- `compare-dom --expect` against the base for all 47 states (the account menu renders on most of them; review E8): the only differences are the expected `ui-` tokens; `compare-computed` (plain and forced): 0 differences.
- `evidence.md`: the count of elements changed per file, and the comparison summaries.

**Ask First:** an element of a part-A screen whose screen class has no row in `class-map.md`; a focusable element in neither of section 6's lists; any computed difference.

**Never:** remove, rename or reorder a screen class; add a class not in `class-map.md`; touch a stylesheet or a file of part B; change anything but `className` values.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Sign-in button | `ui-button ui-button-primary ui-button-busy-fill signin-button` |
| The invite alert while empty | `ui-alert ui-focus-ring invite-alert invite-alert-empty` (through `Message`) |
| Sign-out warning Cancel | `ui-button ui-button-quiet ui-button-compact signout-warning-cancel` |
| Account menu item link | `ui-button account-item` |
| My account section heading | `ui-focus-target two-step-section-heading` |
| Forced `:focus-visible` on every element, every part-A state | the same outline and offset as the base |

## Code Map

- The 13 files above; `evidence.md`.

## Tasks & Acceptance

1. [x] Classes added file by file, each file's diff read against `class-map.md`.
2. [x] Comparisons. Acceptance: DOM differences only the listed `ui-` tokens; 0 computed differences.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture of this tree; both comparers against the base.
- Browser files, each project alone on the machine: `signin.spec.mjs`, `second-step.spec.mjs`, `setup.spec.mjs`, `invitation.spec.mjs`, `recover.spec.mjs`, `reset-page.spec.mjs`, `users-invite.spec.mjs`, `two-step.spec.mjs`, `two-step-required.spec.mjs`, `account.spec.mjs`, `account-state.spec.mjs`, `pending-input.spec.mjs`, `session-in-place.spec.mjs`.

## Done looks like

Every part-A element carries its shared classes, and nothing a user or a test can see has changed.

## Review Triage Log

Review of 2026-12-13: three layers started with `model: opus`, effort medium (Blind Hunter B1–B10, Edge Case Hunter: no findings, Verification Gap V1 and one other finding), over the diff of this spec against `7678e62`, the worktree's start (builds 1, 2, 10, 3 and 4 were reviewed in their own sessions; the frontmatter's `baseline_commit` `8edcf38` is the comparisons' base). Each layer reported Opus 5.5 and thought its effort looked low. No patch round: no finding needed a code change. Nothing was written to `deferred-work.md` (the orchestrator's brief forbids it); the open items are in the build report.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1, V-o1 | `evidence.md` has no spec 5 section and the status is `in-review` with the tasks unticked | false | The review ran on the diff before step 5; the comparisons had already run (both at 0 differences) and are recorded in `evidence.md`'s "Spec 5" section; the tasks are ticked | rejected |
| B2 | `two-step-modal-error` (`TwoStepRequiredDialog.jsx`, `role="alert"`) has no row and was left bare | false | `class-map.md` section 2 lists `ui-alert`'s seven members by name and this is not one; its look is inline text in its own colour, not the alert box; it takes no focus, so section 6 does not reach it; the computed comparison shows no change | rejected |
| B3 | `ui-focus-target` on four form `h1`s that cannot take focus, while the reset page's other `h1`s stay bare | false | Section 6 list B names "the form's" `h1` of set-up, the invitation and reset pages and sign-in's `h1`; the class acts only on focus, so it is inert there (0 computed differences); the bare `h1`s (the invitation's checking view, the reset page's Done and reading views) are in neither list | rejected |
| B4 | No static guard keeps each screen class paired with its shared classes | low | Real for later edits, but the fix is a new test outside this spec's files (className values only); D-15's helper and the capture are the story's guards; listed for the orchestrator with V1 | rejected (outside the Code Map; in the report) |
| B5 | The long class strings are typed by hand about 30 times; constants would stop drift | low | Section 3 gives the literal form (`className="ui-button ui-button-primary ui-button-busy-fill signin-button"`); constants would change more than `className` values, which the spec forbids; the DOM comparison checks every captured use | rejected |
| B6 | `TwoStepOffer`'s local `Heading` sets `ui-focus-target` itself while `TwoStepSetup`'s takes it from callers | low | Both render the class on every use (checked by the edge-case layer and in the DOM files); merging the components changes logic, outside a className-only spec | rejected |
| B7 | No source comment marks D-8's paragraph or D-9's heading as deliberate | low | Comments are not `className` values (spec: "change anything but className values" is Never); `site-studio/AGENTS.md`'s "Shared parts" and `class-map.md` sections 5 to 7 list both; the deny rules of `compare-dom --expect` refuse a focus class on the paragraph | rejected |
| B8 | `ui-button-busy-fill` on three `<a>` buttons that never get `aria-disabled` | false | The spec says "every use, busy or not"; section 3's rows for `setup-button` and `invitation-button` name the `<a>` lines (79; 110, 95) under the same classes | rejected |
| B9 | The class map's line numbers are stale, with no mapping | low | The orchestrator ruled elements are found by screen class, not line; `evidence.md` gives the elements per file by what they are | rejected |
| B10 | `ui-field-hint` is used on notes that are not a field's hint | false | Section 2 lists `setup-hint`, `invite-projects-note` and `two-step-hint` as members; the shared class holds colour only, never spacing (the map's rule), so spec 6 cannot move them | rejected |
| V1 | The variant, modifier and focus classes are pinned only by the local capture, never in CI; after spec 6 a dropped class would ship with CI green | medium | True: `expectSharedClasses` checks only `ui-button`, `ui-field-control`, `ui-choice` and the dialog classes, and the capture is local only; no harm today, because the screen rules still give every look | defer (not written to `deferred-work.md`, per the brief: in the build report for the orchestrator, for spec 6 or 9) |
| E | (none) | — | The edge-case layer found no unhandled path and confirmed the claims | — |
| S1 (build session, chromium run) | `signin.spec.mjs:141` asserts the set-up finished link's whole `outerHTML` as `<a href="/">Sign in</a>`; section 6 list A gives that link (`SetupPage.jsx` 68 at `8edcf38`) `ui-focus-ring`, which fails it | Ask First | Changing an existing assertion is a Never (SPEC.md); the element was put back to `<a href="/">Sign in</a>`, the rest of part A kept; `signin.spec.mjs` then gave 21 passed on chromium. The link appears in no captured state (coverage lists it unseen), so the comparisons are unaffected. Until ruled, spec 6 must keep a focus rule that reaches this link, or the test changes | element left unchanged; options in the build report |
| S2 (build session, chromium run) | `pending-input.spec.mjs:790` (and 804, never reached) reads the My account and invite backdrops' `className` and expects `my-account-backdrop` / `invite-backdrop` exactly | Ask First (not caused by this spec) | The received `ui-dialog-backdrop ui-dialog-backdrop-dim my-account-backdrop` is rendered by `PanelDialog` (build 4, `54793ad`); this spec does not touch `src/ui/` or the two backdrops, so it fails on `7678e62` as well (read from the code; not run on that commit). Build 4 did not run this file. The fix is the test's helper (match by class, not equality), which only the orchestrator can allow | reported; the rest of the file passes (20 passed) |
| S1, S2 follow-up | The orchestrator ruled both Ask First items (Claude, accepted on Kevin's instruction, 2026-12-13) | — | S1 option (a): the link carries `ui-focus-ring` and `signin.spec.mjs` pins the exact `outerHTML` with the class; S2 option (a), narrow: `drawnOverTrigger` returns the matched screen class, and the expectations are unchanged. `signin`, `setup` and `pending-input` pass in full on both projects (59 each) | fixed in the follow-up commit |
