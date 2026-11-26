---
title: "Story 1.6, spec 5: The sign-in page's leftovers from story 1.5"
type: 'chore'
created: '2026-11-26'
status: 'ready-for-dev'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/deferred-intake.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-5-two-step-verification/stories/8-second-step-page.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-5-two-step-verification/review-round-5.md'
---

> Builds to D-13 as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 2, 23, 35). Needs nothing before it and shares no file with specs 1 to 4, but it is built alone, never at the same time as another spec on this machine (the browser servers use fixed ports 8791–8796, `playwright.config.mjs` 29–30, with `reuseExistingServer: false` at 113), at any point before spec 6 (both change `main.jsx`, spec 5 first). Takes `deferred-intake.md` rows 22 to 29.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.5's review rounds 4 and 5 left the sign-in page with untested paths, a missing guard, a reload that fires too widely, and stale-read windows; spec 7a1 must build sign-in in place on this page, so these are settled first.

**Approach:** Tests first for each item, then the smallest change that makes each pass: (1) the page going away while a code submit waits for a running sign-out sends no code; (2) the retried sign-out confirmed after the page has gone reloads; (3) a submit waits for the sign-out's body, not its headers; (4) stale visibility reads held across Back's sign-out and across the retry do not open the app, and an unconfirmed sign-out does not call `onSessionEnded`; (5) the password submit returns when the page has gone after `await finishLeftSignOut()`; (6) round 3's reload narrowed (D-13): the unconditional `!mounted.current` reloads go from `endAbandonedSession` (285) and `endLeftSession` (309), a reload happening only through `sessionEnded`; (7) `endLeftSession` calls `onSessionEnded` when confirmed, and `main.jsx`'s `onSignedIn`, `onSignedOut` and `onRetry` bump `sessionCheck`; and (ruling 1 (orchestrator ruling of 2026-11-26 after the verification read, Claude, accepted on Kevin's instruction)) the sign-in page advances `sessionCheck` through a new `onSessionChanging` callback when it sends a sign-in, a second step or a sign-out, and again when their replies are applied, so a read in flight across them is ignored; (8) the round 5 test's possible flake handled by stubbing `readSession`'s deadline only if it flakes.

## Boundaries & Constraints

**Always:** spec 5 runs alone on the machine (no other spec's build or browser run at the same time); each item's test written first and seen failing (or, for (1), (2) and (3), seen passing against today's code and failing against a deliberate breakage, since they pin existing behaviour); behaviour otherwise unchanged; every existing `second-step.spec.mjs` and `signin.spec.mjs` test passes; the round 3 and 5 tests that pin the reload change only as D-13 requires, each listed.

**Ask First:** any change to `signInClient.js` or a server file.

**Never:** server, route or store files; My account; the in-place dialog (specs 7a1, 7a2); `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Item | Setup | Expected |
|---|---|---|
| (1) | code submit waiting on a held sign-out; the page unmounted (the app opened) | no second-step request is sent |
| (2) | retried sign-out held; page unmounted because the app opened; sign-out released and confirmed | the page reloads (after (6), through `sessionEnded`, which reloads because the app holds a signed-in session) |
| (2b) | `endLeftSession`'s sign-out (a second step that succeeded after Back) held; the app opened meanwhile; released and confirmed | `onSessionEnded` called; the page reloads through `sessionEnded`, not through `endLeftSession` |
| (3) | sign-out headers delivered, body held (init-script fetch stub like `holdSecondStepBody`) | no code or sign-in sent until the body is released; then one |
| (4a, 4b) | a visibility read held across Back's confirmed sign-out, and across the retry's | its answer does not open the app |
| (4c) | sign-out not confirmed | `onSessionEnded` not called (the generation unchanged) |
| (5) | password submit after `finishLeftSignOut` with the page gone | no sign-in sent |
| (6) | a reviewer link by hash change, or "Sign-in cannot be checked", after an abandoned second step's sign-out is confirmed | no reload; what was typed stays |
| (7) | a visibility read held across the account menu's confirmed sign-out, released after it | its answer is ignored (the sign-out bumped `sessionCheck`); the sign-in page stays |
| (7b) | a visibility read held across a sign-in on the sign-in page, released after its reply | its answer is ignored; the app opens once, from the sign-in's own read |

</frozen-after-approval>

## Code Map

- `site-studio/src/admin/SignInPage.jsx` -- the unmount cleanup (135–147), `submit` (171), `finishLeftSignOut` (253), `endAbandonedSession` (271, the reload at 285), `endLeftSession` (302, the reload at 309), `submitSecondStepForm` (321).
- `site-studio/src/main.jsx` -- `sessionCheck` (100), `sessionEnded` (118), the callbacks (189–192).
- `site-studio/browser-tests/second-step.spec.mjs` -- `holdSecondStepBody`, the round 4 and 5 tests (766–932).

## Tasks & Acceptance

**Execution:**
- [ ] `site-studio/browser-tests/second-step.spec.mjs` -- items (1) to (8)'s tests, written first and seen failing (or, for (1) to (3), seen failing against a deliberate breakage).
- [ ] `site-studio/src/admin/SignInPage.jsx`, `src/main.jsx` -- items (5), (6), (7), `onSessionChanging`.
- [ ] `site-studio/browser-tests/signin.spec.mjs` -- only if a test there pins a reload that item (6) removes; the builder lists any change. Otherwise it is run, not changed.

**Acceptance Criteria** (no story criterion; record each proving test's title):
- Items (1) to (7) each proven by a named test in both browser projects (rows 22 to 28). → Tests:
- Item (8): the round 5 test run ten times in a row in each project; if any run fails on the deadline, the deadline is stubbed in that test and the reason recorded (row 29). → Record:

**Deliberate breakages:** remove the `!mounted.current` half of `submitSecondStepForm`'s early return; confirm a sign-out from its headers; restore the unconditional reload in `endAbandonedSession` or `endLeftSession`; drop `onSessionEnded` from `endLeftSession` (row (2b) fails).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run build`, then `npx playwright test --config browser-tests/playwright.config.mjs second-step.spec.mjs signin.spec.mjs`, then `npm run test:browser`.

## Done looks like

Rows 22 to 29 met, each with its test title or record; the existing browser suite passes.
