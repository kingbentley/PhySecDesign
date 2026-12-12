---
title: "Story 1.21, spec 4: ModalDialog and PanelDialog, and the dialog tests"
type: 'refactor'
created: '2026-12-12'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/shared-components.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/class-map.md'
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

1. [ ] The added tests on the base, both projects; each passes there. Acceptance: recorded.
2. [ ] The shells and the four conversions. Acceptance: every dialog test, old and new, passes in both projects.
3. [ ] Comparisons for the dialog states. Acceptance: criterion 12's list recorded; 0 differences apart from `ui-` tokens.

## Verification

- `npm run typecheck`, `npm test` (the boundary test on the new files), `npm run build`.
- Browser files, each project alone on the machine: `session-in-place.spec.mjs`, `two-step-required.spec.mjs`, `two-step.spec.mjs`, `users-invite.spec.mjs`, `invitation.spec.mjs`, `account.spec.mjs`, `account-state.spec.mjs`, `reset-page.spec.mjs`, `projects.spec.mjs`, `signin.spec.mjs`, `second-step.spec.mjs`.
- The capture of this tree for the dialog states; both comparers against the base.

## Done looks like

Two dialog shells in `src/ui/`, four dialogs on them with every page behaviour where it was, and each dialog's trap, focus brought back, Escape and focus on close tested.
