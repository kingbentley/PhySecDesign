---
ticket: 5
title: "Story 1.6, spec 5: The sign-in page's leftovers from story 1.5"
type: 'chore'
created: '2026-11-26'
status: 'done'
route: 'dispatch'
baseline_revision: 'ea6c4548f5ab8d9808429f7ea886a26054a35f29'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-second-step-page-plan.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/review-round-5.md'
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
- [x] `site-studio/browser-tests/second-step.spec.mjs` -- items (1) to (8)'s tests, written first and seen failing (or, for (1) to (3), seen failing against a deliberate breakage).
- [x] `site-studio/src/admin/SignInPage.jsx`, `src/main.jsx` -- items (5), (6), (7), `onSessionChanging`.
- [x] `site-studio/browser-tests/signin.spec.mjs` -- only if a test there pins a reload that item (6) removes; the builder lists any change. Otherwise it is run, not changed. (Run, not changed: none of its tests pins those reloads.)

**Acceptance Criteria** (no story criterion; record each proving test's title):
- Items (1) to (7) each proven by a named test in both browser projects (rows 22 to 28). → Tests: all in `browser-tests/second-step.spec.mjs`, each passing in chromium and webkit-iphone:
  - (1), row 22: "Spec 5 (1), row 22: a code submit waiting for the failed-read sign-out sends no code once the page has gone (the app opened); the sign-out's confirmation then reloads"
  - (2), row 23, and (5), row 26: "Spec 5 (2) and (5), rows 23 and 26: the retried sign-out confirmed after the app has opened reloads the page, and the password submit that waited for it sends no sign-in"
  - (2b), row 28: "Spec 5 (2b), row 28: the page going while a correct code's reply is held ends that session with endLeftSession; its confirmation after the app has opened reloads the page"
  - (3), row 24: "Spec 5 (3), row 24: a code submit waits for the failed-read sign-out's body, not its headers; the code is sent once the body has arrived" and "Spec 5 (3), row 24: a password submit after Back waits for Back's sign-out body, not its headers; one sign-in is sent once the body has arrived"
  - (4a), row 25: "Spec 5 (4a), row 25: a visibility read that found the session before Back's sign-out was confirmed does not open the app when it arrives after the confirmation"
  - (4), row 25, ruling 1 (added for review row 1): "Spec 5 (4), row 25, ruling 1: a visibility read that found the session before Back's sign-out was sent does not open the app when it arrives while that sign-out runs; nothing reloads"
  - (4b), row 25: "Spec 5 (4b), row 25: a visibility read that found the session before the retried sign-out was confirmed does not open the app when it arrives after the confirmation; the waiting sign-in then opens it"
  - (4c), row 25: "Spec 5 (4c), row 25: a sign-out that is not confirmed does not tell the app the session ended: with the app opened meanwhile, it stays, unreloaded"
  - (6), row 27: "Spec 5 (6), row 27: a reviewer link arriving by a hash change after Back, then Back's sign-out confirmed: no reload, the review stays" and "Spec 5 (6), row 27: a reviewer link arriving by a hash change while a code is being checked, then endLeftSession's sign-out confirmed: no reload, the review stays"
  - (7), row 28: "Spec 5 (7), row 28: a visibility read held across the account menu's confirmed sign-out, its answer arriving before the sign-in page is drawn, is ignored; the sign-in page stays"
  - (7b), row 28: "Spec 5 (7b), row 28: a visibility read held across a sign-in on the sign-in page, its answer arriving after the sign-in's reply, is ignored; the app opens once, from the sign-in's own read"
- Item (8): the round 5 test run ten times in a row in each project; if any run fails on the deadline, the deadline is stubbed in that test and the reason recorded (row 29). → Record: 2026-11-27, on the fixed build, `npx playwright test "second-step.spec.mjs:816" --repeat-each 10`, once per project: chromium 10 of 10 passed (7.1 minutes), webkit-iphone 10 of 10 passed (5.4 minutes), no failure on the deadline or otherwise. So the test is unchanged, as the spec says.

**Deliberate breakages:** remove the `!mounted.current` half of `submitSecondStepForm`'s early return; confirm a sign-out from its headers; restore the unconditional reload in `endAbandonedSession` or `endLeftSession`; drop `onSessionEnded` from `endLeftSession` (row (2b) fails).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run build`, then `npx playwright test --config browser-tests/playwright.config.mjs second-step.spec.mjs signin.spec.mjs`, then `npm run test:browser`.

## Done looks like

Rows 22 to 29 met, each with its test title or record; the existing browser suite passes.

## Build record

2026-11-26 and 2026-11-27, the building session (Opus 5.5), on `story/1.6` from `ea6c4548f5ab8d9808429f7ea886a26054a35f29` (spec 4b), alone on the machine. As for specs 1 to 4b, the workflow's implementation step was done in this session, not handed to a fresh subagent, so the brief's rules (tests first, the breakages, one command at a time) stayed with the session that runs them. The workflow's `sprint-status.yaml` syncs were skipped (the brief forbids changing that file).

**What was built** (outside the frozen block; these narrow nothing in it):
- `src/admin/SignInPage.jsx`: a new optional prop `onSessionChanging`, called when a sign-in, a second step or a sign-out (`endAbandonedSession`, `endLeftSession`) is sent, and again when a sign-in's or a current second step's reply comes back, before it is acted on. The password submit returns, sending nothing, when the page has gone after `await finishLeftSignOut()` (item 5). The unconditional `!mounted.current` reloads are gone from `endAbandonedSession` and `endLeftSession` (item 6); `endLeftSession` calls `onSessionEnded` when its sign-out is confirmed (item 7). Comments updated.
- `src/main.jsx`: `sessionChanging`, a stable callback that advances `sessionCheck`; passed through `Signed` to `SignInPage` as `onSessionChanging`, and called first in `onSignedIn`, `onSignedOut` and `onRetry`. `sessionEnded` is unchanged in code (its comment now names `endLeftSession` and says it is the only reload after such a sign-out).
- After the review (Review Triage Log): `submitSecondStepForm` returns, doing nothing more, when the page has gone during the code check (row 3); `sessionEnded` calls `sessionChanging` (row 15); comments corrected (rows 6, 8).
- `browser-tests/second-step.spec.mjs`: thirteen tests (titles above; the thirteenth added for review row 1) and their helpers, in a new section after the round 4 tests: `steerSessionReads` (a held session read whose reply the page reads in microtasks only, released at the test's call or 200 microtask turns after the page reads a sign-out's or the next session read's body), `holdSignOutBody` (the sign-out's headers at once, its body held, like `holdSecondStepBody`), `holdRoute`, `countLoads`, `expectNotReloaded`, `heldVisibilityRead`, `releaseHeldRead`, `afterSignOutRead`.

**Readings this build made of the frozen block** (for the orchestrator; none changes it):
- Ruling 1's "and again when their replies are applied" was read as: a sign-in's reply and a current second step's reply bump `sessionCheck` whatever they say; a sign-out's reply bumps it only when confirmed (through `onSessionEnded`), so row (4c)'s "the generation unchanged" holds for an unconfirmed reply. The send itself always bumps, so "unchanged" cannot mean "since before the send".
- Row (6)'s "what was typed stays" is shown as "the same document": the reviewer page reached through a hash change with a made-up link shows "Review unavailable", which has no field, so the test marks the document (`window.__notReloaded`, as `signin.spec.mjs`'s hash-change test does) and counts `load` events. Row (6)'s "Sign-in cannot be checked" variant has no test: while an abandoned second step's sign-out runs, nothing on the sign-in page can move the session to `unknown` (every sign-in and second step waits for that sign-out first, and the visibility check ignores an `unknown` answer), so that unmount is not reachable there. The code path is the same (`sessionEnded` reloads only for a signed-in session).
- Rows (2), (2b), (3), (4a), (4b) and (4c) pin behaviour that today's code already has (the round 5 bump already covers Back and the retry, because they run the same `endAbandonedSession`), so like (1) to (3) they were seen passing on today's code and failing against a breakage. Rows (5), (6), (7) and (7b) were seen failing on today's code.
- Row (2b)'s "a second step that succeeded after Back" is reached through the page going while a correct code's reply is held, which runs the same `endLeftSession`: a late success after Back cannot reach the page from a real server since review round 2 (the request is aborted), and the window left (a body already read when Back is pressed) is microtasks only.
- Rows (7) and (7b) can fail only in the time between the session being applied and React's commit of the render that follows (after the commit, the D-16 effect's own clean-up already drops the old reads). The tests release the held read 200 microtask turns after the page reads the confirming body, which lands in that window: today's code failed both in both projects. If React ever committed such updates synchronously, the tests would pass with or without the bump (lost sensitivity, never a false failure).

**Earlier tests changed:** none. `second-step.spec.mjs`'s round 3 test ("In flight, Back's sign-out confirmed after the app has opened …") and round 5 test ("A visibility read that found the session before the failed-read sign-out was confirmed …") pass unchanged: the round 3 reload now comes through `sessionEnded` (the app holds a signed-in session), and the round 5 test has no reload. `signin.spec.mjs` is unchanged.

**Runs** (browser tests in `site-studio/`, `npx playwright test … --config browser-tests/playwright.config.mjs --output <a folder in the system temp folder>`, alone on the machine, ports 8791–8796 free):
- Run 0, today's code (the build of `ea6c454`), the new tests written first. The file is serial, so each test was then run on its own. Chromium: (1), (2b), (3) ×2, (4a), (4b), (4c) passed; (2)/(5) failed at "Sign in to …" not visible: the waiting password submit had signed the second account in during the reload, the app showing "Nico Next" (row 26's fault, shown); (6) after Back failed with the context destroyed by a navigation (the reload); (6) while checking timed out waiting for the sign-out's body count, which the reload had wiped; (7) failed at the sign-in heading (the app stayed open); (7b) failed at `account-name` (the sign-in page came back). WebKit iPhone, the five failing ones: (2)/(5) failed exactly at "the password submit sent no sign-in once the page had gone"; (6) ×2 failed with the context destroyed; (7) and (7b) failed as in Chromium.
- Run 1, the fix: the twelve new tests in both projects, 24 of 24 passed (12.2 minutes).

**Deliberate breakages**, each applied by a script in the session's scratch folder from saved copies, built, run on its target tests in both projects, then restored (SHA-256 of `SignInPage.jsx`, `main.jsx` and `signInClient.js` checked against the saved copies afterwards):
1. The `!mounted.current` half of `submitSecondStepForm`'s early return removed: (1) failed in both, "the waiting code was never sent".
2. A sign-out confirmed from its headers (`requestSignOut` answering on a 200's headers, `signInClient.js`, temporary): both (3) tests failed in both, "no code sent …" and "no sign-in sent while the sign-out's body is held".
3. The unconditional reloads restored in `endAbandonedSession` and `endLeftSession`: both (6) tests failed in both (the context destroyed by the reload).
4. `onSessionEnded` dropped from `endLeftSession`: (2b) failed in both (no reload: the wait for `load` timed out).
5. Beyond the list, for (4a) and (4b): `onSessionEnded` dropped from `endAbandonedSession`, with the password submit's pre-send bump: (4a) and (4b) failed in both (the app opened with the first account).
6. Beyond the list, for (4c): `onSessionEnded` called on an unconfirmed sign-out: (4c) failed in both (the page reloaded).
7. Beyond the list, for (7) and (7b): `sessionChanging` made a no-op: (7) and (7b) failed in both. Rerun after the review patches (the window checks added): both still failed in both, at their final checks, after the new "the app was (not yet) drawn at release" assertions had passed.
8. After the review, for its row 1: the bump when `endAbandonedSession` sends its sign-out removed: the new ruling 1 test failed in both (the app opened).

- Run 2, after the review patches: the thirteen new tests in both projects, 26 of 26 passed (11.6 minutes).
- The spec's two-file command (`second-step.spec.mjs signin.spec.mjs`), before the review patches: 108 of 108 passed (27.5 minutes).
- The review patch in `submitSecondStepForm` (row 3) has no test of its own: what it prevents (one more bump, and state set on a gone page) has no effect a test can see, as row 3 says.

## Review Triage Log

Review round 1, 2026-11-27. Three layers, each a fresh subagent launched with model `opus` and effort `high`, as Kevin instructed. What each said of itself: Blind Hunter, Opus 5.5 (`claude-opus-5-5`), effort "not visible to me"; Edge Case Hunter, Opus 5.5, "no named level (low/medium/high) is shown to me. The only effort indicator I can see is a reasoning_effort value of 15"; Verification Gap, Opus 5.5, "I cannot see it". So none could confirm high, and one saw a value of 15, as story 1.5's rounds 4 and 5 recorded. The diff reviewed was the code only (`site-studio/`, 41.5 kB, from `ea6c4548f5ab8d9808429f7ea886a26054a35f29`); this spec file went to the Edge Case Hunter alone as the claims file. Codes: BH = Blind Hunter (12 findings, floor N = 7), ECH = Edge Case Hunter (7, two of them claims), VG = Verification Gap (2 gaps, 2 other findings). 23 findings in 16 rows.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | VG gap 1: the bumps when a sign-out (or a sign-in, a second step) is sent are pinned by no test | medium (gap, pre-verified) | Every stale-read test started its read after the sign-out was sent; removing the bump in `endAbandonedSession` would let a read started before Back open the app, then `sessionEnded` reload it | patch (test "Spec 5 (4), row 25, ruling 1: a visibility read that found the session before Back's sign-out was sent does not open the app when it arrives while that sign-out runs; nothing reloads"; breakage 8 below fails it). The other send bumps cannot be seen: a read they retire answers what the page already shows (signed out, on the sign-in page; or the app's own account once the page has gone) |
| 2 | VG gap 2, BH8: (7) and (7b) do not check that their release lands in the window they test | low | As cited: a timing change would make them pass with or without the bump | patch (the held read records `appDrawnAtRelease`; (7) asserts the app was still drawn at release, (7b) that it was not yet drawn) |
| 3 | BH1, ECH2: after the page goes during a code check, the aborted reply still bumps `sessionCheck` and sets state | low | Real: the clean-up aborts the request without moving `secondStepRun`, so the refusal branch ran on a gone page; the bump could retire a read the opened app had started | patch (`if (!mounted.current) return;` after the Back check, before the bump; a late success after Back still reaches `endLeftSession`) |
| 4 | BH2, ECH1: the password submit's reply after the page has gone still calls `onSignedIn`, which applies the other account without D-16's reload | low (rejected) | Pre-existing (before spec 5 the reply did the same). `onSignedIn` reads the session again, so the app shows the account whose cookie the browser now holds; returning instead would leave the app showing the first account while its requests run as the second. The extra bump retires only reads that `onSignedIn`'s own read replaces | reject |
| 5 | BH3, ECH3: the bumps on refused replies (and on an unconfirmed sign-out's send) also retire a correct read, for example one that found a sign-in made in another tab | low (rejected) | Real, as story 1.5 round 5's T6 accepted for the confirmed sign-out: that tab waits for its next visibility check. Ruling 1 says "again when their replies are applied" without exception; narrowing it, or ECH's re-check flag, adds branches for an unlikely case | reject; leftover note for the orchestrator |
| 6 | BH5, ECH6, VG other 2: `SignInPage`'s docblock says an unconfirmed sign-out "tells neither", though its sending bumps | low | As cited | patch (the reply tells `onSessionEnded` only when confirmed; an unconfirmed reply tells neither callback) |
| 7 | ECH claims 6 and 7: row (4c)'s "the generation unchanged" and ruling 1's "again when their replies are applied" read differently from the code | n/a | The build record states the reading ("Readings this build made"): the send always bumps, an unconfirmed reply does not, so (4c) holds for the reply. The frozen block is not edited | reject (recorded); leftover note for the orchestrator |
| 8 | BH6: two comments give "Sign-in cannot be checked" as an unmount after which nothing reloads, a case not reachable while such a sign-out runs | low | As cited, per the build record | patch (both now say "a reviewer link arriving by a hash change, for example") |
| 9 | BH7: `expectNotReloaded`'s docblock says it marks the document; `countLoads` keeps unused times and never removes its listener | low | The docblock was wrong; the rest is harmless (the page closes with the test) | patch (docblock); the rest rejected |
| 10 | BH4, ECH4: `onSignedIn`'s and `onRetry`'s reads are applied without a generation check | low | Pre-existing (story 1.4); no harmful sequence shown, and the obvious guard would leave a person who just signed in on the sign-in page when a newer read fails | defer (`deferred-work.md`, owner story 1.6 spec 7a1) |
| 11 | VG other 1: the CI browser job's 30-minute limit may be exceeded with 26 more tests | maybe-false (medium if true) | CI speed not measured here; settled by the next CI run | defer (`deferred-work.md`, owner story 10.1) |
| 12 | ECH5: a late success after Back runs `endLeftSession`, which `leftSessionEnding` does not track, so a next sign-in could race it | low (rejected) | Pre-existing (round 1); reachable only if the success's body was read before Back's abort, a window of microtasks (Back is a task), and the fix adds tracking | reject |
| 13 | BH9: the test helpers repeat themselves (the fail-then-hold route, the never-answering route, the liveness check) | low (rejected) | No named harm; folding them changes the tests for no behaviour | reject |
| 14 | BH10: absence checks wait a fixed 500 ms or 1 s | low (rejected) | Each first waits for a positive signal ("Checking…", two frames and a task, the sign-out body count); the sleeps are a margin. Breakages 2, 3 and 6 show the tests fail when the behaviour breaks | reject |
| 15 | BH11: `sessionEnded` and `sessionChanging` each advance `sessionCheck` | low | Two definitions of "retire the reads in flight" | patch (`sessionEnded` calls `sessionChanging`) |
| 16 | BH12: the test section's header names row 29, which has no test there | low | As cited | patch (rows 22 to 28; row 29 is a run record in this file) |

Tally: 23 findings in 16 rows. Fixed: 8 rows (1, 2, 3, 6, 8, 9 in part, 15, 16). Declined: 6 rows (4, 5, 7, 12, 13, 14) and row 9's other part. Deferred: 2 rows (10, 11), each with an entry in `deferred-work.md`. No intent_gap or bad_spec entry, so no loopback. There was no implementation subagent to re-engage, so this session applied the patches. The patches were not reviewed again by a layer.

### Verification (2026-11-27, in `site-studio/`, one at a time, on the final code)

- `npm run typecheck`: exit 0. `npm test`: 355 passed, 0 failed. `npm run build`: exit 0.
- `npx playwright test --config browser-tests/playwright.config.mjs second-step.spec.mjs signin.spec.mjs` (with `--output` a folder in the system temp folder): 110 passed, 0 failed (27.4 minutes); chromium 55, webkit-iphone 55; no retry. (Before the review patches the same command gave 108 of 108; the review added one test per project.)
- `npm run test:browser`, run as its two parts (the build, then Playwright with `--output` outside the repository, as the brief asks): 238 passed, 0 failed (42.6 minutes); chromium 119, webkit-iphone 119 (212 before this spec, plus 13 per project); no retry, and no `ERR_TOO_MANY_RETRIES` (the harness item story 10.1 owns) in the log.
- A note on the record: during the full-suite run, the earlier `.log` files this session had written to the system temp folder were removed by something outside this session (only the log still being written survived), so the first final runs of type-check, unit tests, build and the two-file command lost their results. Those four were run again after the full suite, on the same code, with their logs in the session's scratch folder; the counts above are from that rerun. The breakage and earlier runs above were read from their logs before the removal.

Not run: `npm run test:server` and `npm run smoke:selfhost` (no server file changed; the spec's Verification does not name them). Nothing deployed; no Cloudflare or Wrangler call. `sprint-status.yaml` not changed (the brief forbids it).

2026-11-27, orchestrator's verdicts (Claude, accepted on Kevin's instruction): the six declined triage rows and the build session's ten leftover notes are accepted as built, including the reading of ruling 1 (a sign-out always bumps when sent, its reply only when it confirms), the bumps on refused replies with no exception, and the untested gone-page code-check guard (nothing it prevents is visible in a browser). The orchestrator's rerun on 212f683: 238 of 238 browser tests; the server suite's one failure was spec 3's date-dependent test, fixed in 5068945.
