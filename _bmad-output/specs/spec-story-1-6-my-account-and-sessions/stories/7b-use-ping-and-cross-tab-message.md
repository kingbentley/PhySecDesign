---
title: 'Story 1.6, spec 7b: The use ping and the cross-tab message'
type: 'feature'
created: '2026-11-26'
status: 'ready-for-dev'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/brownfield.md'
---

> Builds to D-1 (page side) and D-11 as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 8, 14, 15), cut from `SPEC.md` "The session on the page" (events E2, E4, E5 without the pending-input drop, the posting rule, E6's and E9's posts, and the ping rule). Needs specs 7a1 and 7a2. Takes `deferred-intake.md` rows 4 (page), 8 (c), 20.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The page records no use when it opens or when the person opens a view or a dialog; other tabs learn of a session change only when shown again.

**Approach:** A pure ping rule in `src/sessionUse.js` decides when `POST /api/v1/session/use` goes out, and `main.jsx` and the app call it. It goes out when a page opens visible and signed in. A page loaded hidden sends its one page-open ping the first time it is shown. It also goes out after a same-account sign-in in place, and on deliberate openings: My account, the invite panel, and later a view, project or floor. The page-open and sign-in-in-place pings are always sent and start a 60-second window; a deliberate opening inside the window sends none. It is never sent on a timer, on another visibility change, on a message, or on an automatic read. A refused ping on a load shows the full sign-in page (E2); a refused ping later is E1 (spec 7a2).

`src/sessionChannel.js` holds one module-level `BroadcastChannel("site-survey-design-session")` per tab:
- `session-changed` is posted after this tab's own sign-in, its token rotation (a password change or "Sign out everywhere else"), or its own first move into `ended` that no message started;
- `signed-out` is posted after this tab's confirmed deliberate sign-out;
- nothing is posted in reaction to a message.

A receiving tab runs one read, deferred while its own sign-in or second step is in flight, and acts as E4 or E5 says. A read answered signed out is confirmed by one more read before moving to `ended` when a `session-changed` message arrived within the last 2 seconds or arrives while the read is in flight (ruling 1 (orchestrator ruling of 2026-11-26 after the verification read, Claude, accepted on Kevin's instruction)). A page loaded hidden runs its visibility read first on first show and sends the page-open ping only after that read answers signed in; before the first deliberate action a signed-out read shows the full sign-in page (ruling 3). Covers CAP-6 (page), CAP-7 (other tabs).

## Boundaries & Constraints

**Always:**
- The ping rule and the posting rule of `SPEC.md` "The session on the page", exactly; the throttle and the "first show of a hidden load" decision are pure functions with Node unit tests in `tests/session-use.test.mjs`. The window is pinned at 60 000 ms: a deliberate opening 59 999 ms after the last ping is skipped, one at 60 000 ms is sent. `sessionUse.js` reads the time through an injected clock; the browser tests move it with Playwright's `page.clock` (Playwright 1.63.0 is pinned), never by waiting.
- Messages are `{ kind: "session-changed" }` or `{ kind: "signed-out" }` and carry nothing else. One channel object per tab, created once at module level; a React effect only subscribes and unsubscribes. A message a tab posted itself is never acted on.
- On `signed-out`, the receiving tab's read decides what it shows: signed out shows the full sign-in page; the same account stays; another account reloads. Spec 8 adds the pending-input drop before the read.
- Deferral: while this tab's sign-in or second step is in flight (in the dialog or on the full page), message-started and visibility reads are coalesced into one read when it settles.
- A browser without `BroadcastChannel` keeps the visibility check only (tested by deleting `window.BroadcastChannel` in an init script).
- The generation rule (`sessionCheck`) applies to every read.

**Ask First:** any server or route change; changing `signInClient.js`'s outcomes.

**Never:** browser storage (spec 8); `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Load, visible | page load signed in | exactly one `POST /session/use` | N/A |
| Load, hidden | page loaded hidden; then shown; then hidden and shown again | none while hidden; on the first show the read, then one ping; none on the second show | N/A |
| Load, hidden, ended | page loaded hidden; the session ended; then shown | the read answers signed out; the full sign-in page; no ping; no dialog | N/A |
| Rotation elsewhere | tab 1 changes the password; tab 2 shows the page at the same moment, its read answering signed out on the old cookie | one confirming read; tab 2 stays on the app; no dialog appears | N/A |
| Deliberate opening | the page clock moved 60 s past the page-open ping; My account opened; closed and opened again within the minute | one ping, then none | N/A |
| Opening inside the window | My account opened within 60 s of the page-open ping | no ping | N/A |
| Sign-in in place | same-account sign-in in the dialog, within a minute of another ping | one ping (always sent) | N/A |
| No automatic use | visibility changes, cross-tab checks, My account's reads, a minute open with nothing done | no `POST /session/use`; only GETs | N/A |
| Refused ping on load | the ping answered `not_signed_in` on a load | the full sign-in page | `not_signed_in` |
| Cross-tab, sign-out | tab 1 signs out from the menu; tab 2 visible | tab 2 shows the full sign-in page without being hidden and shown | N/A |
| Cross-tab, ended | tab 1 finds the session ended on its own visibility check | tab 1 posts once; tab 2 shows the dialog; tab 2 posts nothing | N/A |
| Bound | three tabs; one signs out | at most one session read per tab within 2 seconds; no further posts | N/A |
| Rotation | tab 1 changes the password | tab 2's read finds the same account; nothing changes there | N/A |
| Deferred | a message arrives while this tab's second step is held | no read until it settles; then one | N/A |
| No channel | `BroadcastChannel` absent | the visibility check still works; no error | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/main.jsx` -- the visibility check (139–166), `sessionCheck` (100), the callbacks (189–192).
- `site-studio/src/AccountMenu.jsx` -- `openMyAccount`, `openInvite` (where the deliberate-opening ping goes), `signOut` (98–113).
- `site-studio/src/admin/signInClient.js` -- `readSession` (unchanged; the ping is its own module).

## Tasks & Acceptance

**Execution:**
- [ ] `site-studio/tests/session-use.test.mjs` (new) and `site-studio/browser-tests/session-use.spec.mjs` (new) -- written first and seen failing.
- [ ] `site-studio/src/sessionUse.js` (new), `src/sessionChannel.js` (new).
- [ ] `site-studio/src/main.jsx`, `src/App.jsx`, `src/AccountMenu.jsx`, `src/admin/SignInPage.jsx` (the post after a sign-in only) -- the ping, the posts and the listener.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given an open page, it sends no use request by itself; it sends one when it opens visible and on a deliberate opening (criterion 11). → Test:
- Given two tabs, a session change in one is seen by the other at once (row 20). → Test:
- Given three tabs and one sign-out, the reads are bounded and nothing loops (finding 15). → Test:

**Deliberate breakages** (each seen failing):
- A ping on every visibility change fails the hidden-load row.
- No confirming read fails the rotation-elsewhere row.
- Posting in reaction to a message fails the bound row.
- A second channel object per render fails the bound row.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run build`, `npx playwright test --config browser-tests/playwright.config.mjs session-use.spec.mjs session-in-place.spec.mjs signin.spec.mjs second-step.spec.mjs`, then `npm run test:browser`.

## Done looks like

Criterion 11 proven in both projects; rows 4 (page), 8 (c) and 20 met as `deferred-intake.md` says; no existing test changed.
