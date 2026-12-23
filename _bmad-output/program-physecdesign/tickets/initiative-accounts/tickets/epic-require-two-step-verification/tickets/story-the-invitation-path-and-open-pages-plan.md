---
ticket: 4
title: "Story 1.16, spec 4: The invitation path and open pages under the setting"
type: 'feature'
created: '2026-12-14'
status: 'done'
route: 'dispatch'
baseline_revision: '2efc27f'
story_key: '1-16-require-two-step-verification-for-everyone'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-16-require-two-step-verification-for-everyone/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/brownfield.md'
---

> **Implementer: screens and tests of screens only (the page's flow after the server has decided); touches no secret, access rule or gate — Sonnet-eligible.** Builds to D-4 (page), D-8, D-9 (page), D-14, D-15. Needs spec 3. Owns criterion 4; supports 2, 3, 12. Changes no server file. **Frozen 2026-12-14 on the rulings (all option (a)); boundaries and matrix corrected 2026-12-16 on rulings 1 to 4 below; ready for `bmad-build`.**

## Intent

**Problem:** After accepting an invitation under the setting the page offers "Skip for now"; the offer's own set-up can lose its codes when confinement arrives (deferred row 1050); nothing shows the whole flow in a browser.

**Approach:** A required account goes from acceptance straight to the app's set-up-only dialog; the offer's set-up holds confinement; one browser file shows every way in.

## Boundaries & Constraints

**Always:**
- `InvitationPage.jsx` `accepted()`: the `required` test comes before the existing `available && !enabled` test; when the state read answers `required: true`, or fails, `location.replace('/')` (no offer; the app's session read decides); otherwise as today (reviews R1-10, R3-8). At `/` the landing's projects read is refused under the dialog and `landingOwed` redoes it once the person is released.
- `main.jsx` and `TwoStepOffer.jsx` (row 1050, D-15): the offer's set-up takes its own hold, separate from `setupHeld`, from "Set up two-step verification" to the recovery codes' closing button; while held, `setupShown` does not draw the set-up-only dialog and the effect at ~1340 does nothing; the closing button reads the session (`setupCheck`, as `TwoStepRequiredDialog`'s `done()`) and the hold is released when that read answers. No change to `main.jsx`'s session handling beyond this hold and rulings 1 to 3.
- Rulings of 2026-12-16 (Claude, accepted on Kevin's instruction; `.memlog.md`). Since build 2 a confirm that completes owed set-up gives the session a new cookie (D-19):
  1. **Tell the other tabs.** When such a confirm has answered with the codes, the page posts the existing `session-changed` message, as the other actions that rotate the session do, so another tab of the same browser reads its session again instead of showing the session-ended dialog for a read sent on the old cookie.
  2. **Protect every set-up.** My account's set-up and the offer's set-up retire session reads in flight the way `TwoStepRequiredDialog.jsx` does since build 2, because the requirement can be turned on while one of them is under way and the confirm then changes the cookie.
  3. **Reads during the confirm.** A session read sent while a confirm is in flight, and answered before the confirm's reply settles, must not replace the set-up or its one-time recovery codes, in any of the three places set-up runs. Hold or discard such reads while the confirm is in flight, and read the session again afterwards. A session that really ended must still reach the session-ended dialog once the confirm has settled without success.
  4. **Wrong row.** The row "Set up, then free" is corrected below: only a session in another browser ends.
- One mechanism serves the three set-up places (the dialog, My account, the offer); state and rules reach shared components through props.
- Browser triggers for a session read: dispatch `visibilitychange` and `focus` events as `two-step-required.spec.mjs` (~204, 210) does; never rely on window focus (unreliable in WebKit).
- Extends `browser-tests/two-step-everyone.spec.mjs` (created by spec 3; D-14's guards and restore). `expectSharedClasses` on the dialog and the invitation page. Never hold a script or stylesheet request the page asks for before `load`.

**Ask First:** a set-up step on the invitation page (D-8 (b)); any change to `TwoStepRequiredDialog.jsx`'s wording.

**Never:** show "Skip for now" to a required account; change `playwright.config.mjs` or `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Invitation (criterion 4) | setting on; accept | the app opens with the set-up-only dialog; no "Skip for now"; Sign out works | N/A |
| Sign-in (supports 2) | setting on; account without two-step signs in | the dialog before any page content can be used | N/A |
| Open page, other tab (supports 3) | B's page open; administrator turns it on in another context; B clicks a gated action | the action is not saved; the dialog opens; pending input stays | two_step_setup_required |
| Set up, then free | B completes set-up in the dialog | dialog closes; the page works; B's other tab of the same browser shares the new cookie and keeps working; only B's session in another browser (or another request context) ends and meets the session-ended dialog (D-19, ruling 4) | N/A |
| Turning off (supports 12) | B confined; setting turned off; B's tab regains focus | the dialog closes at that session read | N/A |
| Row 1050 | the offer's set-up under way after a sign-in; the setting turned on before the code is confirmed | the recovery codes stay shown until their closing button; then the read decides (no dialog: two-step is on) | N/A |
| Not required | setting off; accept | story 1.5's offer, as today | N/A |
| Key missing or mismatched | setting on; accept | the app with the dialog, whose start shows the key's refusal; Sign out works (limit 1) | deployment_key_missing / deployment_key_mismatch |
| State read fails | setting on; the read refused or lost (`page.route` on the state read, not a held script) | the page goes to `/`; the dialog opens | N/A |
| Offer hold from the QR step | setting turned on while the offer's set-up shows its QR step | the offer stays; the confirm succeeds with the scanned code; no new set-up replaces it | N/A |
| Other tab told (ruling 1) | B completes owed set-up in one tab; another tab of that browser has a session read in flight on the old cookie | the first tab posts `session-changed` once, when the codes arrive; the other tab reads again and shows no session-ended dialog | a refused confirm, or one with no answer, posts nothing |
| Read across the confirm (ruling 2) | the requirement turned on during My account's or the offer's set-up; a session read sent before the confirm is answered signed out, on the old cookie, after it | the recovery codes stay shown; the page goes on signed in | N/A |
| Read during the confirm (ruling 3) | dialog, My account and offer: a session read sent while the confirm is in flight is answered signed out before the confirm's reply | the set-up stays, then its codes; the session is read again after the confirm settles | N/A |
| Session really ended (ruling 3) | the session ends while the confirm is in flight, and the confirm settles without success | the session-ended dialog opens | not_signed_in, or no answer |

## Code Map

- `src/admin/InvitationPage.jsx` 251–262; `src/main.jsx` 546–560, 1280–1345; `src/account/TwoStepOffer.jsx`; `src/account/TwoStepRequiredDialog.jsx` 99–140 (the hold pattern); `browser-tests/two-step-required.spec.mjs`, `two-step-helpers.mjs`, `invite-helpers.mjs`, `test-addresses.mjs`, `invitation.spec.mjs`.

Line numbers above are at `2efc27f`; at this build's start (`483769b`): `main.jsx` `checkSession` 1409, `readConfirmed` 804, `refusedOnLoad` 959, `sessionRotated` 1011, `confined`/`setupShown`/`holdSetup` 1280-1290, offer effects 1325-1343; `TwoStepSetup.jsx` `send`/`submitCode` 246-339; `MyAccount.jsx` `rotations` 738, set-up 912.

## Design (2026-12-16, this build)

**One mechanism, `src/confirmHold.js`** (new, plain module, no React, unit-tested in `tests/confirm-hold.test.mjs`): `createConfirmHold()` answers an object with
- `run(request)`: marks a confirm in flight, awaits `request()`, and in a `finally` marks it settled (before the caller sees the result), resolving the waiters when none is left in flight; answers the request's result, rethrows its error. Overlapping runs are counted.
- `inFlight()`; `mark()` (an opaque value taken as a session read is sent); `crossed(mark)`: true when a confirm is in flight now, was when the mark was taken, or started or settled since; `settled()`: a promise resolved once none is in flight.

**`main.jsx`** keeps one hold in a ref and one callback, `runSetupConfirm(request)`:
- It runs the request through the hold. When the result's `kind` is `codes` it posts `session-changed` (the page cannot tell whether the set-up was owed, as the cookie is HttpOnly and the reply says nothing, so it posts for every confirm that answered with codes: for one not owed the other tabs only read once more).
- If a check was discarded meanwhile (below), it runs once, strongest source, in a later task (`setTimeout` 0, as `runDeferredCheck`), so a refusal's read started by the confirm's own reply comes first; a `visibility` one is skipped when a refusal's read (`lostRead`) is running, which covers it.
- The hold must be over before `onSessionLost` is awaited for the confirm's own refusal (else they wait for each other): only the request itself is inside it.

**Reads.** Reads are sent as before (existing tests hold a read sent during the confirm at the network), but an answer that crossed a confirm is never applied:
- `checkSession`: take `mark()` as each read is sent. After the existing retired/kind checks and before the confirming-read check: if the answer crossed a confirm, then while one is still in flight keep the strongest of `run.source` and `run.pending` for after it and return; otherwise read again (`continue`).
- `readConfirmed` (refusals, `accountChanged`, the use ping, `setupCheck`): while a confirm is in flight wait for `settled()` before sending (only then await, so ordering is unchanged without a confirm); an answer that crossed one is read again, not counted as the confirming read. Newer-generation answers still return null.
- `applySetupState`, `readFromPage` and `signedInAgain` are not changed: none runs over a signed-in page with set-up open.

**Props.** `runSetupConfirm` goes to `TwoStepRequiredDialog`, `TwoStepOfferDialog`, `InvitationPage` (its offer is a set-up too, for ruling 1) and, beside `onSessionRotated`, through `Signed`, `ProjectsPage`, `ProjectPage`, `App`, `AdministrationPage` and `AccountMenu` to `MyAccount`. `TwoStepSetup` takes `runConfirm = (request) => request()` and calls it round `confirmTwoStep` only, inside `send`. `TwoStepRequiredDialog` drops its `onBusy` (the mechanism replaces it); its Sign out keeps `onSessionChanging`. `MyAccount` wraps it so its `rotations` counter also goes up as the confirm is sent and as it settles, as a password change does.

**D-15's hold.** State `offerSetupHeld` (an account identifier or null) beside `setupHeld`, cleared with it when the session leaves signed in. `TwoStepOffer` gains `onHold`: true on "Set up two-step verification", false when the set-up is cancelled back to the offer; and `onDone`, used by the recovery codes' closing button, default `onContinue`. While held for the shown account with the offer open, `setupShown` is false and the effect that drops the offer does nothing; `Signed`'s `confined` stays true while the session is confined, so the page beneath still redoes its refused reads once released. `onDone` awaits `setupCheck()`; when it answers (null only counts as no answer), or when the page is not confined, the hold and the offer go together; confined and no answer, the codes stay and the button reads again. `continueFromOffer` (Skip, a failed load) also clears the hold.

**`InvitationPage.accepted()`**: the offer only for a state read with `required !== true`, `available` and not `enabled`; anything else `location.replace('/')`.

**Comments** that describe these rules change with them (`sessionChannel.js`'s list of when a tab posts, `TwoStepSetup`, `TwoStepRequiredDialog`, `TwoStepOffer`, `main.jsx`). No visible text, style, dependency, server or shared file changes.

**Tests.**
- `tests/confirm-hold.test.mjs`: every method, overlap, a rejected request, `crossed` for a read sent before, during and after.
- `two-step-everyone.spec.mjs` (setting on; guards and restore as they are): every row of the matrix that turns the setting on. The other browser is a second context. Key refusals are mocked replies (state read `availability` and the start's refusal), as "Key refusals" does. A password typed on a page is the file's run-time `PASSWORD`. A sign-in that shows the offer needs an account with two-step reset by the administrator while the setting is off.
- `two-step-required.spec.mjs` or `two-step-everyone.spec.mjs`: ruling 2 (read sent before, answered after) and ruling 3 (read sent during, answered signed out before the confirm's reply, then the confirm released; assert a later session read) for dialog, My account and offer; ruling 3's "Session really ended" for both a refused confirm and one with no answer. To make a read answer signed out "on the old cookie", fulfil it with a signed-out body, or use the New token case's pattern.
- `session-use.spec.mjs`: ruling 1, one post when the codes arrive, none after a refused confirm or one with no answer (beside "Rotation post", using its channel helpers), and the second tab's case (beside "Rotation elsewhere").
- Trigger reads by dispatching `visibilitychange` or `focus`. Never hold a script or stylesheet request. Nothing may print a password, code, key, cookie or link. No existing test is weakened; list any changed one with its reason.
- Run all commands in the foreground, in `site-studio/`. Run only the new cases with `-g` while building (`npx playwright test --config browser-tests/playwright.config.mjs --project=chromium <file> -g "<name>" --output <a folder under the system temp directory>`); `npm run build` first, as the server serves the build. The whole browser files are run by the parent session.

## Tasks & Acceptance

**Execution:**
- [x] Browser cases first, run failing; then the two page changes. (Cases and source were written together; the cases were then run against the old source, see the Build Record.)
- [x] `npm run typecheck`, `npm test`, `npm run build`; `two-step-everyone`, `two-step-required`, `two-step`, `invitation` and `session-use` browser files in both projects, alone on the machine.

**Acceptance Criteria:** every matrix row in both projects; the existing cases of `two-step-required.spec.mjs` pass, and new cases may be added to it or to `session-use.spec.mjs`.

## Review Triage Log

Four reviewers, each a context-free subagent on Opus 5.5 (`opus`) at medium effort: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V) and a timing reviewer (T). Baseline `759c296`.

| # | Finding | Verdict | Route and evidence |
|---|---|---|---|
| E1, T7, B5 (retired read) | A newer read retires the offer's closing read, so the closing button does nothing | low | **patch**: `doneFromOffer` reads once more while still confined |
| E2 | The offer's state read answering `required: true` still shows "Skip for now" | medium | **patch**: the frozen "Never" covers it; nothing is offered and the session is read |
| V1 | The offer's closing button is never pressed while the page still thinks set-up is owed | medium | **patch** (tests): both the successful and the failed read |
| V2, B9 (cancel) | Cancelling the offer's set-up while confined is untested | medium | **patch** (test) |
| V3 | The refusal read's wait for a confirm has no page-level test | medium | **patch** (test) |
| V4 | The second read after a crossed visibility read is not asserted | low | **patch** (assertion) |
| V5, B10 | The invitation page's use of the hold is untested | medium | **patch** (test) |
| V6 | The page under a held offer is not shown to reload once released | medium | **patch** (assertion) |
| T2, B1 | In `readConfirmed` the generation check comes before `crossed`, so a saved name's read is dropped | low | **patch**: `crossed` is checked first |
| B2 | `if (crossedConfirm) continue` in `checkSession` cannot run | low | **patch**: removed; the second read goes through `leftOver` |
| B3 | The second read of a crossed visibility read can retire a refusal's read | low | **patch**: the same guard as the timer |
| B8 | `readConfirmed` checks for a confirm in flight once | low | **patch**: `while`. A read sent so would have been read again anyway |
| T1, B7 (no read) | A confirm with no answer starts no session read, so an ended session can look usable | medium | **patch**: the confirm's `noAnswer` outcome starts one read; nothing is posted (the matrix) |
| B7 (codes) | The codes of a confirm whose reply was lost are never seen | medium | **no action**: the server sends them once; fresh codes can be made in My account. Known before this build |
| B11 | "Session really ended" is tested in the dialog only | low | **patch** (tests): all three places |
| B12 | "Key missing or mismatched" mocks only `no_key` | low | **patch** (test): both states |
| B4, T4 | A set-up already scanned in My account is replaced when the requirement arrives before its code is sent | low | **defer**: true before this build (D-17); D-15 gives a hold from the start to the offer only. No codes are lost; a dead entry stays in the authenticator app |
| T3 | Sign out in the set-up-only dialog works while the confirm is in flight, so the codes can arrive with nowhere to show | low | **defer**: true before this build; a deliberate act, 15 seconds at most, and fresh codes can be made |
| T5 | Codes on screen go when the session really ends or changes account | low | **no action**: true before this build, and right for an ended session; fresh codes can be made |
| T6 (brief) | Another tab can briefly show the session-ended dialog when its answer overtakes the first tab's message | low | **no action**: the message then closes it; the password change has the same window, and before this build it lasted longer |
| T6 (lasting) | If the new cookie arrives but the confirm's reply cannot be read, the other tabs are never told | low | **defer**: the frozen matrix says a confirm with no answer posts nothing; changing it needs a ruling |
| B5, V-other (no feedback) | The offer's closing button says nothing when the read fails | low | **no action**: the set-up-only dialog's button does the same, and a new sentence is not in `wording.md` |
| B6 | The offer does not handle `two_step_already_on` | low | **no action**: rare (set up in another tab at the same time), true before this build, and Cancel then "Skip for now" leaves it |
| B9 (password step, failed load) | The requirement arriving at the password step, and a failed load while held, are untested | low | **no action**: the same state and the same `continueFromOffer` as the tested cases |
| B13 | "Nothing happened" checks wait 500 ms | low | **no action**: the file's existing pattern; V4's counter adds an observable event where it matters |
| B14 | Test helpers are repeated in the spec files | low | **no action**: the repository's existing pattern; moving them touches well over a dozen files |

Nothing was written to `deferred-work.md` (outside this build's files); the deferred rows are in the build's report for the orchestrator.

## Build Record

Built 2026-12-16 from `759c296`. Code-writing subagent on Sonnet 5.5; four reviewers on Opus 5.5 at medium effort.

**Changed from the Design after review.** `confirmTwoStep` marks an outcome with no answer (`noAnswer: true`: lost, timed out, or a success without the codes), and `runSetupConfirm` then runs one session read. `readConfirmed` checks `crossed` before the generation. In `checkSession` a read that crossed a confirm is read again through `leftOver`, not `continue`. `doneFromOffer` reads once more when its read was retired. The sign-in's offer is not shown when the state read answers `required: true`; the session is read instead.

**Red runs (chromium).** Against the page source of `759c296` these failed: Invitation; Set up, then free; Offer hold; Read across the confirm (My account, offer); Read during the confirm (dialog, My account, offer); Session really ended (dialog: refused, no answer); Set-up post; Set-up elsewhere. These passed, as they show behaviour earlier builds already gave: Sign-in; Open page, other tab; Turning off; Not required; Key missing or mismatched; State read fails. The cases added after review each failed with their fix undone, except the variants the build's report names.

**In the offer, a session that ended shows the full sign-in page,** not the session-ended dialog: typing in the offer does not count as something done on the page (existing rule), so "Session really ended" expects the sign-in page there.

**Existing test changed.** `two-step-required.spec.mjs` "Elsewhere, Removed": set-up is now completed by a request, not in a second tab, because under ruling 1 the second tab's message closes the first tab's dialog at once. The focus path is still tested, and the two-tab case is in "Set up, then free" and "Set-up elsewhere".

**Checks.** `npm run typecheck` clean; `npm test` 1243 passed; `npm run build` clean; `server-tests/two-step-page-text.test.ts` 13 passed (it covers `twoStepClient.js`). Browser files `two-step-everyone`, `two-step-required`, `two-step`, `invitation`, `session-use`, `account`, `pending-input` and `session-in-place`: 236 passed in `chromium`, 236 in `webkit-iphone`. Not run: the rest of `npm run test:server` (no server or shared file changed) and the whole browser suite (CI).
