---
title: 'Story 1.6, spec 7a1: The session-ended state and the dialog'
type: 'feature'
created: '2026-11-26'
status: 'ready-for-dev'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-5-two-step-verification/stories/8-second-step-page.md'
---

> Builds to D-10, D-12 and D-13 as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 2, 16, 18), cut from `SPEC.md` "The session on the page" (events E3, E6, E7, E10 and the rules on deferral, reloads, stacking and preloading). Review finding 24 split spec 7 into 7a and 7b; 7a would have touched about 9 source files with about 20 rows of new behaviour, so it was split again into 7a1 (this spec) and 7a2. Needs specs 5 and 6. Takes `deferred-intake.md` rows 1 (in place) and 21.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** When a session ends under an open page, the app is replaced by the sign-in page and everything on it is lost.

**Approach:** `main.jsx` gains the session kind `ended(A)`. When the visibility check finds the session signed out while the app shows A, `<App>` stays mounted, and a modal dialog shows `SignInPage` with `variant="dialog"` over an opaque backdrop. `inert` and `aria-hidden` go on every sibling of the dialog under `document.body`, portals included. A new `src/modalLayer.js` keeps the dialog stack, and only the top dialog's key handler acts. A sign-in in the dialog is followed by a session read. For the same account the dialog closes and every field stays as it was. For another account the page reloads. If the read cannot be checked, the dialog stays with "Sign-in cannot be checked" and Try again. In `ended`, `sessionEnded` only advances `sessionCheck`, and no path in the dialog variant reloads. Visibility reads are deferred while the dialog's sign-in or second step is in flight. Request refusals reach this state in spec 7a2; the ping and the channel come in spec 7b. Covers CAP-7 (state, dialog).

## Boundaries & Constraints

**Always:**
- The kinds and cells of `SPEC.md`'s state table for E3 (a visibility read), E6 (the dialog's sign-in), E7 (the dialog's "Sign out", without spec 8's warning yet) and E10 (`sessionEnded`), exactly; E4, E5 and E9's posting are spec 7b's.
- `SignInPage` with `variant="dialog"`: no page title change, no `Frame` heading; `wording.md`'s dialog heading and text; the password form, the second step with a code or a recovery code, Back to sign in and every abandoned-sign-out path as on the page (spec 5's behaviour); `role="dialog"` labelled by its heading, focus moved in and kept, no Escape close.
- No reload in the dialog variant: the unmount cleanup (`SignInPage.jsx` 135–147), `endLeftSession` (309) and `endAbandonedSession` (285) never reload there; in `ended` `sessionEnded` (`main.jsx` 118–121) only advances `sessionCheck`.
- Deferral: while the dialog's sign-in or second step is in flight, a visibility read is deferred and run once when it settles, never dropped.
- `modalLayer.js`: a stack of open dialogs; `inert` and `aria-hidden` on every sibling of the top dialog under `document.body` (the app's root and every portal, My account and the invite panel included), restored on close; My account's and the invite panel's capture-phase key handlers (`MyAccount.jsx` 257–283, the invite panel's) act only when their dialog is the top one, and resume when the session-ended dialog closes for the same account. The backdrop is opaque: no text of the app or My account is visible behind it.
- `SignInPage`'s chunk is preloaded once the app opens; a failed import shows `wording.md`'s load-failure line with "Try again", which retries the import; never a page reload.
- After a same-account sign-in, My account (if open) re-runs its load.
- A deliberate sign-out from the account menu, a fresh page load with an ended session, and a session read that cannot be checked at load behave as today. At `/invite` nothing changes (story 1.4's D-4).
- The unconfirmed sign-out stays as D-12 rules; no retry loop.
- The test that pinned the old replacement on a visibility check changes: `signin.spec.mjs` 305 (`brownfield.md`).

**Ask First:** any server or route change; changing `signInClient.js`'s outcomes.

**Never:** browser storage (spec 8); the request-refusal path (spec 7a2); the ping and the channel (spec 7b); `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Ended under My account | name typed in My account; session ended through the API; tab hidden and shown | the dialog over the app; behind an opaque backdrop no My account text is visible; My account and the typed name still mounted; axe clean | N/A |
| Same account | password (and code, two-step on) in the dialog | dialog closes; the name still typed; Save stores it (session read shows it) | N/A |
| Two-step in place | an account with two-step on | the second step in the dialog; a code signs in; Back to sign in returns to the dialog's password form | N/A |
| Held second step, Back | in the dialog, the second step's reply held (`holdSecondStepBody`); Back to sign in; the sign-out confirms; then the same account signs in | a `window` marker survives (no reload); the typed name is still there | N/A |
| Another account | B signs in in the dialog | the page reloads as B | N/A |
| Another account found by a check | in `ended(A)`, a visibility read finds account B signed in | the page persists nothing new and reloads as B | N/A |
| Nothing done yet | a page opened, nothing opened, typed or submitted; the session ended; hidden and shown | the full sign-in page, not the dialog (ruling 3) | N/A |
| Live again elsewhere | the dialog open; the same account signs in in another tab; this tab hidden and shown | the dialog closes; nothing else changes | N/A |
| Cannot be checked after sign-in | the read after the dialog's sign-in answers 500 | the dialog stays with "Sign-in cannot be checked" and Try again; Try again re-reads | N/A |
| Deferred check | a visibility change while the dialog's sign-in is held | no read until the sign-in settles; then one | N/A |
| Focus and stack | My account open under the dialog | Tab and Shift+Tab stay in the dialog; Escape does nothing; after a same-account sign-in, My account's trap works again | N/A |
| Chunk fails | the sign-in chunk's request fails once | the load-failure line and Try again; Try again shows the form; no reload | N/A |
| Dialog's Sign out | no pending input | the full sign-in page | N/A |
| Unchanged | the account menu's sign-out; a fresh load with an ended cookie; `sessionEnded` while `ended` | the sign-in page as today (`signin.spec.mjs` 294 unchanged); in `ended` no reload | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/main.jsx` -- `Start`, `Signed` (77), `applySession`, `sessionEnded` (118–121), the visibility check (139–166), the callbacks (189–192), the lazy pages (16).
- `site-studio/src/admin/SignInPage.jsx` -- props (102), the unmount cleanup (135–147), `endAbandonedSession` (271–291), `endLeftSession` (302–310).
- `site-studio/src/account/MyAccount.jsx` (257–283, the key handler; 352, the portal), `src/admin/InvitePanel.jsx` (193, the portal; its key handler).
- `site-studio/browser-tests/signin.spec.mjs` (`setVisibility`), `two-step-helpers.mjs` (`watchFocusOnAppear`), `second-step.spec.mjs` (`holdSecondStepBody`).

## Tasks & Acceptance

**Execution:**
- [ ] `site-studio/browser-tests/session-in-place.spec.mjs` (new) -- the matrix, written first and seen failing.
- [ ] `site-studio/src/main.jsx`, `src/admin/SignInPage.jsx`, `src/admin/signin.css`, `src/modalLayer.js` (new) -- the kind, the dialog variant, the stack, the preload, the first-deliberate-action rule.
- [ ] `site-studio/src/account/MyAccount.jsx`, `src/admin/InvitePanel.jsx` -- their key handlers yield to the top dialog (only that).
- [ ] `site-studio/browser-tests/signin.spec.mjs` 305 changed.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given a session ended while a page is open, the page asks to sign in again in place, also with the second step (criterion 12). → Test:
- Given the same account signing in, the typed name is still there and can be saved (criterion 13). → Test:
- Given a held second step and Back in the dialog, the page does not reload (finding 2). → Test:
- Given the dialog over My account, focus stays in the dialog and nothing behind it is readable (finding 18). → Test:

**Deliberate breakages** (each seen failing): the dialog shown before any deliberate action (the nothing-done row fails); the dialog replaced by the sign-in page; `endLeftSession` reloading in the dialog (the held-second-step row fails); `inert` set on `#root` only (the focus and stack row fails).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run build`, `npx playwright test --config browser-tests/playwright.config.mjs session-in-place.spec.mjs signin.spec.mjs second-step.spec.mjs two-step.spec.mjs`, then `npm run test:browser`.

## Done looks like

Criteria 12 and 13 proven in both projects with axe; rows 1 (in place) and 21 met as `deferred-intake.md` says; only `signin.spec.mjs` 305 changed among existing tests.
