---
ticket: "7a1"
title: 'Story 1.6, spec 7a1: The session-ended state and the dialog'
type: 'feature'
created: '2026-11-26'
status: 'done'
baseline_revision: 'c97057aee01194784e5d2e3171172419104849ec'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-two-step-verification/tickets/story-second-step-page-plan.md'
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
- [x] `site-studio/browser-tests/session-in-place.spec.mjs` (new) -- the matrix, written first and seen failing.
- [x] `site-studio/src/main.jsx`, `src/admin/SignInPage.jsx`, `src/admin/signin.css`, `src/modalLayer.js` (new) -- the kind, the dialog variant, the stack, the preload, the first-deliberate-action rule.
- [x] `site-studio/src/account/MyAccount.jsx`, `src/admin/InvitePanel.jsx` -- their key handlers yield to the top dialog (only that).
- [x] `site-studio/browser-tests/signin.spec.mjs` 305 changed.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given a session ended while a page is open, the page asks to sign in again in place, also with the second step (criterion 12). → Test: "Criterion 12: a session ended under My account asks to sign in again in place, over the mounted app behind an opaque backdrop, with My account and the typed name kept (axe)" and "Criterion 12, two-step in place: the second step shows in the dialog; Back to sign in returns to the dialog's password form; a code signs in and the typed name is kept" (`session-in-place.spec.mjs`, both projects)
- Given the same account signing in, the typed name is still there and can be saved (criterion 13). → Test: "Criterion 13: signing in again in place as the same account closes the dialog; the typed name is still there and Save stores it" (both projects)
- Given a held second step and Back in the dialog, the page does not reload (finding 2). → Test: "Held second step, Back: Back to sign in while the second step's reply is held signs out without reloading; the same account then signs in and the typed name is still there" (both projects)
- Given the dialog over My account, focus stays in the dialog and nothing behind it is readable (finding 18). → Test: "Focus and stack: over My account, Tab and Shift+Tab stay in the dialog and Escape does nothing; after a same-account sign-in My account reads again and its own trap and Escape work", with the opaque backdrop and the inert siblings checked in criterion 12's test (both projects)

**Deliberate breakages** (each seen failing): the dialog shown before any deliberate action (the nothing-done row fails); the dialog replaced by the sign-in page; `endLeftSession` reloading in the dialog (the held-second-step row fails); `inert` set on `#root` only (the focus and stack row fails).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run build`, `npx playwright test --config browser-tests/playwright.config.mjs session-in-place.spec.mjs signin.spec.mjs second-step.spec.mjs two-step.spec.mjs`, then `npm run test:browser`.

## Done looks like

Criteria 12 and 13 proven in both projects with axe; rows 1 (in place) and 21 met as `deferred-intake.md` says; only `signin.spec.mjs` 305 changed among existing tests.

## Build record (2026-11-27)

Dated notes, outside the frozen block. Built on `story/1.6` from `c97057aee01194784e5d2e3171172419104849ec` (spec 6) by this spec's own session, directly from the spec: the orchestrator's brief adds rules (tests first, the deliberate breakages, one browser run at a time on this machine, `test-addresses.mjs`) that a context-free implementation subagent would not have, so no implementation subagent was launched.

### Matrix rows and their tests (`browser-tests/session-in-place.spec.mjs`)

| Row | Test |
|---|---|
| Ended under My account | "Criterion 12: a session ended under My account asks to sign in again in place, …" |
| Same account | "Criterion 13: signing in again in place as the same account closes the dialog; …" |
| Two-step in place | "Criterion 12, two-step in place: …" |
| Held second step, Back | "Held second step, Back: …" |
| Another account | "Another account: signing in in the dialog as another account reloads the page as that account" |
| Another account found by a check | "Another account found by a check: …" |
| Nothing done yet | "Nothing done yet: …" |
| Live again elsewhere | "Live again elsewhere: …" |
| Cannot be checked after sign-in | "Cannot be checked after sign-in: …" |
| Deferred check | "Deferred check: …" |
| Focus and stack | "Focus and stack: …" |
| Chunk fails | "Chunk fails: …" |
| Dialog's Sign out | "Dialog's Sign out: with no pending input it signs out and shows the full sign-in page" |
| Unchanged | "Unchanged: after something was typed, the account menu's Sign out still shows the full sign-in page, never the dialog", with `signin.spec.mjs` 294 (a fresh load with an ended cookie, unchanged) and "Held second step, Back" (`sessionEnded` while `ended` does not reload) |

Seen failing first (Chromium, before any code change): 12 of the 14 failed; the two that passed ("Nothing done yet", "Unchanged") pin today's behaviour, which this spec keeps.

### Deliberate breakages

1. `deliberate` starting true (the dialog before any deliberate action): "Nothing done yet" failed (no sign-in heading).
2. The signed-out visibility read applying `signedOut` instead of `ended` (the dialog replaced by the sign-in page): criterion 12's test failed (no dialog).
3. A reload in the dialog's sign-out paths. As the spec words it, in `endLeftSession` (3a), the held-second-step row still passed: Back aborts the held request, so the path that runs is `endAbandonedSession`, and `endLeftSession` runs in the dialog only on a late success after Back or on the dialog going while a step is in flight, which 7a1 cannot reach (visibility reads are deferred and the dialog's Sign out is refused while a step is in flight). The same reload in `endAbandonedSession` (3b) failed the row (the page navigated). Both are guarded the same way: the dialog variant never reloads, and the dialog is given an `onSessionEnded` that only advances `sessionCheck`.
4. `inert` and `aria-hidden` on `#root` only: criterion 12's test failed (My account's portal not inert). The focus and stack row first still passed, because the dialog's own Tab trap holds focus; two assertions were then added to it (My account is not in the accessibility tree, and its Name field cannot take focus when asked), and with them the row failed under the breakage too.

Each breakage was restored from a kept copy and checked equal by hash.

### Readings and choices (for the orchestrator)

- **The first deliberate action** (ruling 3) is any `input`, `submit` or `click` event, captured at the document, while the app is shown signed in and outside the session-ended dialog. The sign-in page's own fields and button do not count, so a page whose only action was signing in shows the full sign-in page. A click anywhere in the app counts (wider than "a deliberate opening"), which errs towards keeping what is on screen.
- **Deferral** is applied to the dialog's sign-in and second step only, as this spec's Always says. `SPEC.md`'s rule also names the full page; there the generation rule already retires a read in flight, and deferring it there too would add a read after every full-page sign-in. Left for spec 7b, which adds message-started reads.
- **Coalescing with E6.** When the dialog's sign-in succeeds, the deferred visibility read is not run separately: E6's own read (`signedInAgain`), made in the same task, is the one read after settling. After a refusal or Back the deferred read runs once.
- **A failed chunk load.** Chromium and WebKit both keep a failed dynamic import failed for the life of the document, so a plain retry fails again. The retry asks for the chunk's address with a `?retry=n` query; the address is read from the source text of the import function as the build wrote it (`signInChunkAddress`). If it cannot be found, the retry asks as before. Tested in both projects.
- **`signin.css`** is also imported by `main.jsx`, so the dialog's opaque backdrop is drawn when the chunk fails.
- **Keys in the dialog** stop at its backdrop (a bubbling listener), so the app's own window shortcuts (Escape, which clears drafts; undo) never act behind it. Escape is also stopped in the dialog's capture handler.
- **My account re-runs its load** when the session-ended dialog closes (the layer's `onResume`), which is the one change to `MyAccount.jsx` besides the key handler's yield. It resets the two-step section's view to the overview, as any load does.
- **Spec 5's deferred row 10** is settled in `main.jsx` (`signedInFromPage`, `sessionApplied`); see `deferred-work.md`.
- **Files outside the Code Map:** `browser-tests/test-addresses.mjs` gains `session-in-place.spec.mjs` (number 6), as every file with a counted failure needs. No server file changed.
- **Existing tests changed:** `signin.spec.mjs` 305 only: title "when the tab becomes visible again after a sign-out elsewhere, the session-ended dialog shows over the app (D-16; story 1.6, D-10)"; it opens the account menu first (a deliberate action) and expects the dialog over the app instead of the sign-in page.

## Review Triage Log

Review layers, started together by Kevin's instruction (relayed by the orchestrator on 2026-11-27: "I'm ok with reviews using Opus Medium") on the latest Opus model (`opus`) at medium effort: Blind Hunter (17 findings), Edge Case Hunter (8), Verification Gap (5 gaps). Each layer reported its own model as Claude Opus 5.5 (`claude-opus-5-5`) and its effort as "low, as far as I can tell", not the medium it was started with; the difference is recorded as reported. All three read `C:\Users\Kevin\AppData\Local\Temp\7a1-review.diff` (95.3 kB, the diff from the baseline with the new files). BH = Blind Hunter, ECH = Edge Case Hunter, VG = Verification Gap.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | BH1, ECH4: a visibility read can run while a sign-out this page sent is in flight (Back's `endAbandonedSession`; the dialog's Sign out), find the session still live, close the dialog, and the sign-out then ends it | medium | Read in the code: `backToSignIn` cleared `inFlight` before its sign-out settled, and `signOutFromDialog` reported nothing. | patch (`reportBusy`: `onInFlight` is true while a sign-in, a second step, the dialog's sign-out or a left second step's sign-out runs) |
| 2 | BH2, ECH2: `deliberate` is never reset, so after a sign-out and a fresh sign-in with nothing done the dialog shows | medium | As cited: the ref lived for the document. | patch (reset in `applySession` when the app opens from a kind other than `signedIn` or `ended`); test "Nothing done yet, after signing out and in again: …" |
| 3 | BH3: keyboard-only changes (undo, Escape) do not count as deliberate; a click anywhere counts | low (rejected) | Undo and Escape act on edits that were made by a click or typing, which already count; a keyboard user typing or pressing Enter on a button produces `input` or `click`. The click reading is recorded for the orchestrator in the build record. | reject; leftover note |
| 4 | BH4: when focus falls to the body as the dialog's content changes, a key reaches the app's window shortcuts | low | Real: the backdrop's bubbling stop sees only keys targeted inside it. The fix is one line. | patch (the dialog's capture handler stops a key whose target is outside it while it is on top) |
| 5 | BH5, ECH6: the dialog's cleanup always resumes the layer beneath, also after a sign-out or before a reload | low | Real but harmless (a load on an unmounting My account); the fix is a direct correction. | patch (`closingSignedIn`: resume only when the page is signed in again) |
| 6 | BH6, VG3: the dialog's Sign out when the server does not confirm it is untested | gap | Pre-verified (VG). | patch (test "Dialog's Sign out, not confirmed: …") |
| 7 | BH7: no row for the dialog's Sign out with pending input | false | E7 is built "without spec 8's warning yet" (this spec's Always); the warning and its row are spec 8's. | reject |
| 8 | BH8, VG1: the invite panel's yield to the dialog is untested | gap | Pre-verified (VG). | patch (test "Focus and stack, the invite panel: …") |
| 9 | BH9: the coalescing of a waiting read with E6's read on a successful sign-in rests on timing no test checks | low (rejected) | The sign-in page calls `onInFlight(false)` and `onSignedIn` in one synchronous continuation, and `signedInAgain` clears the waiting read before the timer runs; since row 19's fix it also holds reads while it runs. A test would need a held visibility event across a held sign-in with a success, a branch of the "Deferred check" test that adds two minutes per run for a structural property. | reject |
| 10 | BH10, VG4: spec 5's row 10 is marked closed with no test of `signedInFromPage` | gap | Pre-verified (VG). | patch (test "Spec 5's row 10: …", both cases: a newer read that fails, and one that answers first) |
| 11 | BH11: the Deferral reading (dialog only) and the click reading are tracked nowhere | medium (tracking) | As cited. | defer (full-page deferral: `deferred-work.md`, owner spec 7b); the click reading goes to the orchestrator as a leftover note |
| 12 | BH12: the build record has no verification results | low | As cited, at the time of review. | patch (Final verification, below) |
| 13 | BH13: `restoreAll` writes back the snapshot over changes made while isolated, and keeps detached nodes until the layer closes | low (rejected) | Nothing in the app sets `inert` or `aria-hidden` on a child of the body; the detached references are released when the dialog closes, minutes at most. | reject |
| 14 | BH14: `SignInPage.jsx` imports `SIGN_OUT_NOT_CONFIRMED` from `AccountMenu.jsx` | low (rejected) | `AccountMenu.jsx` is in the main chunk, which `App` imports statically, so the sign-in chunk gains no new request; one source for the reused line. | reject |
| 15 | BH15: `signInChunkAddress` depends on how the build prints the import; the retry skips `__vitePreload` | false | The "Chunk fails" browser test runs on the built output in both projects and fails if the address is not found (checked: it failed before the address was read this way). The chunk's own static imports load its dependencies; `__vitePreload` only starts them earlier. | reject |
| 16 | BH16: two `@media (max-width:900px)` blocks in `signin.css` | low | As cited. | patch (merged) |
| 17 | BH17: fixed `waitForTimeout(500)` in the "Deferred check" test | low (rejected) | A negative assertion ("no read") needs a window; the window is bounded and the following `expect.poll` waits for the positive. | reject |
| 18 | ECH1, ECH7: My account's or the invite panel's code finishing loading after the dialog opened puts its layer on top, so the dialog's trap and Escape stop | medium | Real: `AccountMenu` mounts them after an awaited import. | patch (`openLayer`: a layer that does not isolate goes beneath the topmost isolating one) |
| 19 | ECH3: a visibility read started while `signedInAgain`'s read runs can retire it and fail, leaving the dialog on its form with no "cannot be checked" | medium | Real: only the sign-in in flight deferred reads. | patch (`endedReading`: reads wait while that read runs; one that waited runs after, only if the dialog is still open) |
| 20 | ECH5: `accountChanged` finding the session signed out after something was done shows the sign-in page instead of the dialog | medium | Real: it applied `signedOut`. | patch (`endedFrom`, shared with the visibility read) |
| 21 | ECH8: `MyAccount.jsx` changes beyond its key handler (`onResume` re-runs the load) | false (recorded) | This spec's Always requires "After a same-account sign-in, My account (if open) re-runs its load"; the change is the layer that carries it, recorded in the build record with its effect on the two-step view. | reject |
| 22 | VG2: the "never at /invite" guard on entering `ended` is untested | gap | Pre-verified (VG). | patch (test "At /invite nothing changes: …") |
| 23 | VG5: "Nothing done yet" reloads before ending the session, so the sign-in page's own actions are not shown not to count | gap | Pre-verified (VG). | patch (the reload dropped from that test; with row 2's test) |

Tally: 30 findings in 23 rows. Fixed: 14 rows (1, 2, 4, 5, 6, 8, 10, 12, 16, 18, 19, 20, 22, 23). Declined: 8 rows (3, 7, 9, 13, 14, 15, 17, 21). Deferred: 1 row (11, with an entry in `deferred-work.md` naming spec 7b). No intent_gap or bad_spec entry, so no loopback. There was no implementation subagent to re-engage, so this session applied the patches. The patches were not reviewed again by a layer.

### Review fixes seen failing

Two of the review's new tests were run against the code with their fix taken out (Chromium): without the reset of `deliberate`, "Nothing done yet, after signing out and in again" failed (the dialog showed); with `signedInFromPage` back on a plain generation check (the trap spec 5's row 10 names), "Spec 5's row 10" failed (the person stayed on the sign-in page when the newer read failed). Both restored and checked equal by hash. The other review-fix tests were not run against their breakages.

### Final verification (2026-11-27)

Run in `site-studio/` on the final code, one command at a time, Playwright output in the system temp folder:

- `npm run typecheck`: no errors.
- `npm test`: 355 of 355 passed (unchanged).
- `npm run build`: built.
- `npx playwright test --config browser-tests/playwright.config.mjs session-in-place.spec.mjs signin.spec.mjs second-step.spec.mjs two-step.spec.mjs`: 184 passed, 92 per project (chromium and webkit-iphone), none failed, skipped or flaky.
- The whole browser suite (`npm run test:browser` run as its two parts, the build then Playwright, so the output stays outside the repository): 324 passed, 162 per project, none failed, skipped or flaky; 143 per project at the start, plus the 19 in `session-in-place.spec.mjs`.

Not run: `npm run test:server` and `npm run smoke:selfhost` (no server file changed, and this spec's Verification does not name them). Nothing was deployed.

## Orchestrator's verdict on the build (2026-11-27)

Dated note, outside the frozen block. Orchestrator ruling (Claude, accepted on Kevin's instruction, 2026-11-27): the eight declined triage rows and leftover notes 1, 2 and 6 are accepted as built (a click anywhere counts as deliberate; the chunk retry by address; `signin.css` in the main chunk). Note 4 (a late refusal from My account in `ended`) is spec 7a2's own scope. Note 5 (the app's native pop-ups) is settled by the follow-up below. Note 3 (My account's resume resetting the two-step view) is deferred to spec 7a2 (`deferred-work.md`, "Deferred from: story 1.6 spec 7a1's resume of My account (2026-11-27)").

## Follow-up: over the app's own pop-ups (2026-11-27)

Asked for by the orchestrator after its rerun of `293c007b3960d557476fe38888f824dd9c805f78`. The app opens its pop-ups (`Modal`, `App.jsx` 55) with the native `showModal()`, which puts them in the browser's top layer, above any z-index.

- **Test first.** "Over the app's own pop-up: with Review the design open (a native modal), …" (`session-in-place.spec.mjs`), run on `293c007`: it failed in both projects, at its first check (no point of the viewport was the dialog's: the pop-up was drawn over it).
- **Fix (the orchestrator's option a).** The session-ended dialog's outer element is now a native `<dialog>` opened with `showModal()`, so it is the last in the top layer, above any pop-up opened earlier, and the browser makes everything else inert; the modal layer's `inert` and `aria-hidden` stay. Its `cancel` is refused (Escape does nothing); if the browser closes it all the same it is opened again at once with focus on its heading; if `showModal()` throws it is shown as an ordinary fixed overlay; it is closed before it unmounts. Its `::backdrop` is opaque. `App.jsx` is unchanged. The test checks focus on the heading as it opens, nothing behind (`expectNothingBehind`), the reopen after a forced close, the password field taking focus and typing, Tab staying in, Escape doing nothing, axe, and after a same-account sign-in the pop-up still open and its own Escape closing it.
- **`aria-modal="true"`** is kept on the native dialog (redundant with `showModal()`, harmless), as criterion 12's test asserts it.
- **Deliberate breakage.** The dialog opened with `show()` (not in the top layer) instead of `showModal()`: the pop-up row failed (no point of the viewport was the dialog's). Restored from a kept copy and checked equal by hash.

### Review round 2

One review subagent on the follow-up diff (`C:\Users\Kevin\AppData\Local\Temp\7a1-round2.diff`, 7.2 kB), started on `opus` at medium effort by Kevin's instruction of 2026-11-27; it reported its model as Claude Opus 5.5 (`claude-opus-5-5`) and its effort as "low, as far as I can tell".

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | If `showModal()` throws, the dialog stays closed (`display:none`) over an inert page: no sign-in form | low | Real if reached; the element is connected and never opened another way, so it is not reachable today. The fix is a direct fallback. | patch (`open` attribute on failure: shown as the fixed overlay) |
| 2 | Reopening after a close leaves focus wherever the browser puts it, and a frame without the dialog | low | Real for the focus; the frame is the cost of reopening at all. | patch (focus the heading on reopen); the frame accepted |
| 3 | A close request that is not a key press (Android back, VoiceOver escape) may close the app's pop-up beneath, through close-watcher grouping | maybe-false (medium if true) | Could not be checked here: neither browser project sends such a request. Escape is refused by the dialog's capture handler first. | defer (`deferred-work.md`, owner spec 7a2, with the manual check that settles it) |
| 4 | A pop-up the app opens while the dialog is open goes above it | low (rejected) | The app is inert under the dialog, so nothing in it can be pressed; no timer or reply in `App.jsx` opens a `Modal` by itself. A watcher that re-raises the dialog adds a branch for a case not shown to happen. | reject |
| 5 | The CSS comment still explains the dialog by its z-index | low | As cited. | patch (comment rewritten: the top layer, the opaque `::backdrop`, the z-index only for the fallback) |
| 6 | Test gaps: the native close and reopen path; `expectNothingBehind` not used; focus on opening; the pop-up's own Escape after sign-in; Sign out, another account and a failed chunk with the pop-up open; plain Tab on the iPhone profile | low | The first four are cheap and cover what changed: added. The others run the same code paths the existing rows cover without the pop-up; the Tab loop checks focus stays in, as the other rows do. | patch (first four); the rest rejected |
| 7 | `aria-modal` redundant on a native modal; the accessible name now on the full-viewport element | false | Harmless, and asserted by criterion 12's test; axe is clean. | reject |

Tally: 7 findings in 7 rows. Fixed: 4 rows (1, 2, 5, 6 in part). Declined: 2 rows (4, 7) and row 6's other part. Deferred: 1 row (3). The patches were not reviewed again.

### Follow-up verification (2026-11-27)

Run in `site-studio/` on the final code, one command at a time, Playwright output in the system temp folder: `npm run typecheck` no errors; `npm test` 355 of 355; `npm run build` built; `session-in-place.spec.mjs` 40 passed, 20 per project; the whole browser suite 326 passed, 163 per project (chromium and webkit-iphone), none failed, skipped or flaky. Not run: `npm run test:server` and `npm run smoke:selfhost` (no server file changed).

## Orchestrator's verdict on the follow-up (2026-11-27)

Dated note, outside the frozen block, recorded by spec 7a2's builder at the orchestrator's request. The orchestrator's rerun on `ccb5d02c298536a66f7cd601ffa80dbc0da00d89` gave 355 unit tests, 730 server tests, 326 browser tests (163 per project) and a passing self-hosted smoke test. It accepted the follow-up's two declined review rows (4 and 7) and leftover notes 2 and 3 as built, and moved the close-request check (review round 2, row 3) to story 10.6 (orchestrator ruling, Claude, accepted on Kevin's instruction, 2026-11-27; see `deferred-work.md`).
