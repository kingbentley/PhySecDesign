---
title: 'Story 1.6, spec 7a2: Refused requests reach the dialog'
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
---

> Builds to D-10 (request refusals) and D-8 (page side) as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 13, 16, 17). It is cut from `SPEC.md` "The session on the page": events E1 and E11. It is the second half of spec 7a, split for size (see spec 7a1). Needs spec 7a1. Takes `deferred-intake.md` row 1 (requests).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After spec 7a1 the dialog opens on a visibility check, but a form or read refused `not_signed_in` still calls `onSignedOut`, which shows the full sign-in page and loses the page. A refusal on the old cookie, after this browser signed in again or rotated its token, would open the dialog for a person who is signed in.

**Approach:** The call sites below send a `not_signed_in` refusal to a new callback, `onSessionLost`, passed from `main.jsx` through `App.jsx` and `AccountMenu.jsx`. Every call site is listed in Code Map. `onSessionLost` runs a session read before anything is shown:
- the same account stays, and the form shows "That did not go through because your session was renewed meanwhile. Try again.";
- another account reloads;
- signed out moves to `ended(A)`;
- a read that cannot be checked leaves the page as it is, as a failed visibility read does today, and the form shows the refusal's own message.

`onSignedOut` stays for a deliberate sign-out only. An `account_changed` refusal shows its line by the form and then runs the same read. Covers CAP-7 (requests).

## Boundaries & Constraints

**Always:**
- The cells of `SPEC.md`'s state table for E1 and E11, exactly; nothing is shown before the read answers.
- The callback is named `onSessionLost`, never `onSessionEnded` (which is the sign-in page's "a sign-out was confirmed", wired to `sessionEnded`).
- Every listed call site changes. Each is tested: end the session through the API, submit the form, check the dialog opens with My account (or the invite panel) still mounted. The same test, with the session still live and only the cookie stale, checks that the form shows the "renewed meanwhile" line and nothing else happens.
- My account's own load refused, then the same account signs in: My account re-runs its load and shows the overview, never staying on loading (`MyAccount.jsx` 239–249).
- The tests that pinned the old replacement on a refused request change: `invitation.spec.mjs` 702 and `two-step.spec.mjs` 609–620 (`brownfield.md`).

**Ask First:** any server or route change; changing `signInClient.js`'s outcomes.

**Never:** browser storage (spec 8); the ping and the channel (spec 7b); `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Per form, ended | the session ended through the API; then each of: Save name, Change password, Sign out everywhere else, Make fresh codes, Turn off, two-step set-up's Continue, the invite form, My account's load | the dialog over the app; the form's dialog still mounted behind it | `not_signed_in` |
| Stale cookie, still signed in | the refusal mocked `not_signed_in` while the session read answers the same account | no dialog; the form shows "That did not go through because your session was renewed meanwhile. Try again." | `not_signed_in` |
| Another account | the refusal, and the read answers account B | the page reloads as B | N/A |
| Cannot be checked | the refusal, and the read answers 500 | no dialog; the page as it was; the form shows "Sign in to do this." | `not_signed_in` |
| My account load, then sign-in | My account's load refused; same-account sign-in in the dialog | My account shows its overview | N/A |
| Wrong account | Save name answered `account_changed` | its line by the form; then a read: another account reloads | `account_changed` |
| Second password change | two tabs of A change the password; the second's answer `not_signed_in` | the read finds A; the renewed-meanwhile line by the form; no dialog | `not_signed_in` |
| Deliberate sign-out | the account menu | the full sign-in page, as today | N/A |

</frozen-after-approval>

## Code Map

Every call site that today sends a `not_signed_in` refusal to `onSignedOut`:
- `site-studio/src/account/MyAccount.jsx`: 75 (fresh codes), 135 (turn off) and 244 (the load); the `TwoStepSetup` prop at 335; spec 6's name, password and sign-out-others forms.
- `site-studio/src/account/TwoStepSetup.jsx` 258.
- `site-studio/src/admin/InvitePanel.jsx` 60.
- `site-studio/src/AccountMenu.jsx`: 149–150 passes the callback to both dialogs; 111 is the deliberate sign-out, which is unchanged.
- `site-studio/src/App.jsx` 654 and `src/main.jsx`, the callbacks at 189–192: `onSessionLost` is added there.

## Tasks & Acceptance

**Execution:**
- [ ] `site-studio/browser-tests/session-in-place.spec.mjs` -- the matrix's rows added, written first and seen failing.
- [ ] `site-studio/src/main.jsx`, `src/App.jsx`, `src/AccountMenu.jsx` -- `onSessionLost` and its read.
- [ ] `site-studio/src/account/MyAccount.jsx`, `src/account/TwoStepSetup.jsx`, `src/admin/InvitePanel.jsx` -- each call site; My account's reload after a same-account sign-in.
- [ ] `site-studio/browser-tests/invitation.spec.mjs` 702 and `two-step.spec.mjs` 609–620 changed.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Supporting criterion 12 (owned by spec 7a1): each listed form's refusal opens the dialog in place. → Tests:
- Given a refusal while the session is live, no dialog opens (finding 16). → Test:

**Deliberate breakages:**
- One call site left on `onSignedOut`: that form's row fails.
- The read skipped, so the dialog opens at once: the stale-cookie row fails.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run build`, `npx playwright test --config browser-tests/playwright.config.mjs session-in-place.spec.mjs invitation.spec.mjs two-step.spec.mjs account.spec.mjs`, then `npm run test:browser`.

## Done looks like

Every listed call site tested in both projects; only the two listed existing tests changed.
