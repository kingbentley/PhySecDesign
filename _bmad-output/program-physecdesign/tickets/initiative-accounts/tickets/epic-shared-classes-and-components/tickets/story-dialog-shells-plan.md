---
ticket: 4
title: "Story 1.21, spec 4: ModalDialog and PanelDialog, and the dialog tests"
type: 'refactor'
created: '2026-12-12'
status: 'done'
route: 'dispatch'
baseline_revision: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/shared-components.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/class-map.md'
---

> Builds to D-5, D-11, D-16, D-21, D-22 and the product owner's two rules. Owns criteria 3, 5, 12, 20; supports 16. The story's one approved behaviour change (the invite panel's Tab trap bringing back focus from outside, Kevin, 2026-12-11) is already the panel's behaviour at `8edcf38`; the unified trap adds out-of-order handling no user can reach there (D-21). Needs spec 3. **Frozen 2026-12-12 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The comparisons' base is `8edcf38` unless the orchestrator's brief names another.
>
> Touches the session-ended dialog, which sits over the sign-in path, but no sign-in logic, request, session rule or gate: the sign-in module loading, retry, `closingSignedIn` and the session channel stay in `main.jsx` unchanged. No secret, access rule, route or server file. Code-writing subagent: Sonnet 5.5; reviewers Opus (D-22 (a), Kevin's ruling).

## Intent

**Problem:** The four dialogs carry four copies of their layer, key and focus-trap code, and the copies differ.

**Approach:** Create `ModalDialog`, `PanelDialog` and the shared focusable list (`shared-components.md` sections 7 and 8), move the four dialogs onto them with every page-owned behaviour left in the page, and add the tests D-16 lists first, so each is shown passing (or, for the approved change, failing) on the base.

## Boundaries & Constraints

**Always:**
- **Tests first** (D-16), in the dialogs' existing browser files, run on the unchanged tree in both projects before any shell exists: each passes there (record it in `evidence.md`), and must still pass after. How focus is put outside (review E9): for a panel, focus a real element outside it (the account trigger, the Users heading) with `page.evaluate`, and assert it is outside before pressing Tab; for a native dialog, whose page is inert, `document.activeElement.blur()` and assert `document.activeElement === document.body` first. The tests:
  - session-ended (`session-in-place.spec.mjs`): Tab from the last item wraps to the first and Shift+Tab from the first to the last (assert the element); focus blurred to the body and Tab brings it to the first item, Shift+Tab to the last; after signing in, focus returns to the element focused before the dialog opened (`main.jsx` 270), on the path where the sign-in module is not yet loaded as the dialog opens (a page reached signed in by cookie; name the path in the test; limit 9).
  - two-step-required and the offer after sign-in (`two-step-required.spec.mjs`): the offer's Tab trap (both directions, asserted target), Escape leaving it open, focus brought back from outside; the required dialog's focus brought back from outside; when the required dialog opens over My account and over the invite panel, focus is on its heading (review A7).
  - My account (`two-step.spec.mjs`): plain Tab wrapping (asserted target); focus on the account trigger outside the panel, then Tab brings it back to the first item, Shift+Tab to the last.
  - invite panel (`users-invite.spec.mjs`): plain Tab wrapping (asserted target); **focus on an element outside the panel (the Users heading), and Tab brings it to the first item, Shift+Tab to the last**: the story's evidence for the approved exception, passing on the base and after (D-21).
- Create `src/ui/focusable.js` (the one constant), `src/ui/ModalDialog.jsx` and `src/ui/PanelDialog.jsx` exactly as `shared-components.md` sections 7 and 8.
- `ModalDialog` reads `resumeOnClose` and `onClosed` through refs updated on each render (review A8).
- `src/main.jsx` `SessionEndedDialog`: render `ModalDialog` with `className="signin-dialog-backdrop"`, `cardClassName="signin-dialog"`, `testId="session-ended"`, `labelledBy="session-ended-heading"`, `headingRef={heading}`, `resumeOnClose={closingSignedIn}`, `onClosed={({ previous }) => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); }}`; delete the copied layer, open, reopen, key and trap code and the module `FOCUSABLE` constant if nothing else uses it. Everything else in the component stays.
- `src/account/TwoStepRequiredDialog.jsx`: `AccountModal` keeps its name and props for its two callers and becomes a wrapper: `ModalDialog` with `className="two-step-modal-backdrop"`, `cardClassName="two-step-modal"`, its `testId`, `labelledBy`/`label`, `headingRef`, and `onClosed={() => { if (closingDone.current?.() === true) focusPageHeading(); }}`; `closesOthers` dispatches `TWO_STEP_DIALOG_OPENED_EVENT` in the wrapper's own `useLayoutEffect` (after the shell's, as today). Delete the copied mechanics and the file's `FOCUSABLE`.
- `src/admin/InvitePanel.jsx`: inside its existing `createPortal`, `PanelDialog` with `className="invite-backdrop"`, `panelClassName="invite-panel"`, `labelledBy={headingId}`, `onRequestClose={onClose}`; delete its layer, key handler, trap and `FOCUSABLE`. Its focus effects, the two-step-event listener and the demotion close stay.
- `src/account/MyAccount.jsx`: inside its `createPortal`, `PanelDialog` with `className="my-account-backdrop"`, `panelClassName="my-account-panel"`, `labelledBy={headingId}`, `onRequestClose={close}` (still busy-gated), `onResume={() => { loadNow.current({ keepView: true }); }}`; delete its layer, key handler, trap and `FOCUSABLE`. The heading focus (through `useFocusOnMount` since spec 3), the busy gate and the event listener stay.
- The shells add `ui-` classes (`ui-dialog-backdrop`, `-solid` or `-dim`, `ui-dialog`, `ui-panel`, `ui-panel-raised`) in front of the screen classes; each is a subset of what the element declares, so nothing changes on screen (`class-map.md` section 4 rows).
- `compare-dom --expect` and `compare-computed` against the base for all 47 states: only the expected `ui-` tokens added; 0 computed differences. Record in `evidence.md` the deliberate differences (D-11): one focusable list; the invite panel's trap now also handling out-of-order focus (not reachable, D-21); My account's key handler now a layout effect; the invite panel's handler registered once instead of on each `onClose` change; the two-step wrapper's `closesOthers` dispatch now after the heading focus (focus unchanged).
- `evidence.md`: the per-dialog coverage table after this spec (each of trap, focus brought back, Escape, focus on close: covered, file:line).

**Ask First:** any test of the four files failing after the change other than the one expected to change; any difference in the comparisons; any need for a shell option `shared-components.md` does not name.

**Never:** change where focus goes on close, what Escape does, whether a dialog isolates the page, `aria-modal`, the portal, or any page logic; touch `SettingsPage.jsx`'s dialog (D-10); change an existing assertion.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Session-ended dialog, Escape | nothing; stays open; focus stays |
| The browser closes the session-ended dialog (`dialog.close()` in the page) | reopened at once, focus on its heading (`session-in-place.spec.mjs` 805–808) |
| Signing in from the session-ended dialog with My account beneath | My account reloads (resume), focus back where it was |
| Two-step-required dialog over the invite panel | the panel closes (the event), the dialog isolates the page; on success, focus to the page heading |
| My account, Escape while saving | stays open (the page refuses) |
| Invite panel, focus moved outside it, Tab | focus on the panel's first item, before and after (D-21) |
| Invite panel closed | focus on the Invite button (the page's), as before |
| Nothing focusable in a native dialog | Tab focuses its heading, as before |

## Code Map

- `src/ui/focusable.js`, `ModalDialog.jsx`, `PanelDialog.jsx` (new).
- `src/main.jsx` (`SessionEndedDialog`), `src/account/TwoStepRequiredDialog.jsx`, `src/admin/InvitePanel.jsx`, `src/account/MyAccount.jsx`.
- `browser-tests/session-in-place.spec.mjs`, `two-step-required.spec.mjs`, `users-invite.spec.mjs`, and the file holding My account's trap tests (`two-step.spec.mjs`): added tests only.
- `evidence.md`.

## Tasks & Acceptance

1. [x] The added tests on the base, both projects; each passes there. Acceptance: recorded.
2. [x] The shells and the four conversions. Acceptance: every dialog test, old and new, passes in both projects.
3. [x] Comparisons for the dialog states. Acceptance: criterion 12's list recorded; 0 differences apart from `ui-` tokens.

## Verification

- `npm run typecheck`, `npm test` (the boundary test on the new files), `npm run build`.
- Browser files, each project alone on the machine: `session-in-place.spec.mjs`, `two-step-required.spec.mjs`, `two-step.spec.mjs`, `users-invite.spec.mjs`, `invitation.spec.mjs`, `account.spec.mjs`, `account-state.spec.mjs`, `reset-page.spec.mjs`, `projects.spec.mjs`, `signin.spec.mjs`, `second-step.spec.mjs`.
- The capture of this tree for the dialog states; both comparers against the base.

## Done looks like

Two dialog shells in `src/ui/`, four dialogs on them with every page behaviour where it was, and each dialog's trap, focus brought back, Escape and focus on close tested.

## Review Triage Log

Review of 2026-12-12: three layers started with `model: opus`, effort medium (Blind Hunter B1–B16, Edge Case Hunter E1–E6, Verification Gap V1–V2 and one other finding), over the diff of this spec against `5d63b7d`, the worktree's start (builds 1, 2, 10 and 3 were reviewed in their own sessions; the frontmatter's `baseline_commit` `8edcf38` is the comparisons' base). One patch round (two tests and one comment). Nothing was written to `deferred-work.md` (the orchestrator's brief forbids it); the open items are in the build report.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1, E1 | The two-step wrapper's `closesOthers` dispatch now runs after the shell focuses the heading, and only the page's inertness keeps the closing panel's focus-on-close from taking focus | false | Recorded as D-11's deliberate difference and in `shared-components.md` section 7 ("Timing check"); the A7 test (`two-step-required.spec.mjs`, "opening over My account and over the invite panel puts focus on its heading") passes on the base and after, and the comment in `AccountModal` states the order | rejected |
| B2, E2 | `ModalDialog` reads `headingRef.current` with no guard, though the prop could be left out | low | All three callers pass `headingRef`, which section 7 makes the dialog's focus target; the two replaced copies read it the same way; adding a guard is an option no use needs (rule 6) | rejected (no reachable harm) |
| B3, E3 | An omitted `className`, `cardClassName` or `panelClassName` would render a literal `undefined` class | low | Every caller passes all of them; sections 7 and 8 give the templates verbatim; build 3 ruled the same for `Message` (its B4) | rejected (no reachable harm) |
| B4 | The screen stylesheets still declare what the shared classes now give | false | Specs 6 and 8 delete the moved declarations (D-19); spec 4 adds classes only, and the computed comparison shows 0 differences | rejected |
| B5 | `ModalDialog` keys in a passive effect while `PanelDialog` uses a layout effect | false | D-11 (Kevin's ruling): the modal keeps the two copies' passive timing, the panel takes a layout effect | rejected |
| B6 | `PanelDialog` does nothing when nothing is focusable and has no `aria-label` fallback | false | Section 8 gives My account's trap ("nothing focusable: nothing done") and `labelledBy` only; both panels are labelled by their headings | rejected |
| B7, E6 | The invite panel gains out-of-order handling, and both panels the longer focusable list, without a test | false | D-11 and D-21 (Kevin's rulings) record both: no out-of-order element sits before the invite panel's first item or after its last, and neither panel holds a `select` or `textarea` (checked again by search); `evidence.md` lists them as deliberate differences | rejected |
| B8 | The shared list counts every radio as a Tab stop, so a radio group at a panel's end would break the trap | low | Pre-existing: every replaced list already matched `input:not([disabled])`; no radio group is a first or last item in any dialog today | rejected (pre-existing, not reachable) |
| B9 | The "never emptied" checks could pass with no mutation recorded | low | The checks assert what the matrix asks (no empty text between presses) on the same status node, as build 3's test does; one render is the expected outcome | rejected |
| B10, V1 | No test makes `writeText` throw synchronously, so the restored `try`/`catch` in `copyText` is unguarded | medium (test gap) | Confirmed: every clipboard stub is either missing, rejecting or pending; removing the `catch` fails no test | patch (a test in `users-invite.spec.mjs`) |
| B11 | The corrected comment in `two-step.spec.mjs` cites a line number that can go stale again | low | The comment names the function (`useCopy`) as well as the line; the brief asked for the reference to be corrected | rejected |
| B12 | The invite-panel test leaves `tabindex="-1"` on the Users heading | false | The page is discarded at the end of the test; nothing after it reads the heading | rejected |
| B13, E4 | The held-chunk route is never released if an assertion fails first | low | A failure still fails the test; Playwright closes the page and its routes at teardown; the fix adds structure for a failing-run nicety | rejected |
| B14 | Escape and resume after the move have no shell-specific tests | false | Covered by existing tests that run against the shells: Escape and the busy gate (`account.spec.mjs`, `two-step.spec.mjs`, `session-in-place.spec.mjs`), the invite panel's Escape (`invitation.spec.mjs`, `users-invite.spec.mjs`), resume (`session-in-place.spec.mjs`), the native dialogs' Escape (`session-in-place.spec.mjs`, `two-step-required.spec.mjs`) | rejected |
| B15, E5 | "Passing on the unchanged tree" cannot be checked from the diff, and the approved change is not shown failing on the base | false | The build session ran the ten tests on the unchanged tree before any shell existed (chromium and webkit-iphone, `10 passed` each, `evidence.md`); D-21 rules that the approved change already holds at the base, so its test passes there | rejected |
| B16 | `SessionEndedDialog`'s doc comment still lists the mechanics as the dialog's own, with a bracket added | low | The comment reads as a run-on and attributes the key handling to the component | patch (comment) |
| V2 | The matrix row "nothing focusable in a native dialog: Tab focuses its heading" has no test | medium (test gap) | Confirmed: the held-chunk test reaches the empty dialog but presses no Tab there | patch (Tab and Shift+Tab in the held-chunk test) |
| V-o1 | The spec's `AccountModal` bullet says `closingDone.current?.()`; the code calls `closingDone?.()` | false | The callers pass a function, as before (the old code read it through a ref it set from the prop); the code is right and the spec is frozen | rejected (recorded) |
