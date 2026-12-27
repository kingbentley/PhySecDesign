---
ticket: "7a2"
title: 'Story 1.6, spec 7a2: Refused requests reach the dialog'
type: 'feature'
created: '2026-11-26'
status: 'done'
baseline_revision: 'ccb5d02c298536a66f7cd601ffa80dbc0da00d89'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/brownfield.md'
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

## Build record (2026-11-27)

Dated notes, outside the frozen block. Built on `story/1.6` from `ccb5d02c298536a66f7cd601ffa80dbc0da00d89` (spec 7a1's follow-up) by this spec's own session, directly from the spec, as spec 7a1 was: the orchestrator's brief adds rules (tests first, the deliberate breakages, one browser run at a time, `test-addresses.mjs`, deferred items A to D) that a context-free implementation subagent would not have, so no implementation subagent was launched. The Tasks & Acceptance checkboxes are inside the frozen block and are left as written; this record stands for them.

### Tasks

- `browser-tests/session-in-place.spec.mjs`: the matrix's rows and the deferred items' tests added, written first and seen failing (below).
- `src/main.jsx`: `sessionLost` (passed as `onSessionLost` through `Signed`, `App.jsx` and `AccountMenu.jsx`); `closedby="none"` on the session-ended `<dialog>` (deferred item D).
- `src/account/MyAccount.jsx`, `src/account/TwoStepSetup.jsx`, `src/admin/InvitePanel.jsx`: every call site; My account's resume keeps a set-up step, a fresh-codes or turn-off form, or unsaved codes on screen (deferred item C).
- `browser-tests/invitation.spec.mjs` 702 and `two-step.spec.mjs` 609–620 changed (below).

### How E1 and E11 are built

- `onSessionLost()` resolves to the line the form shows, or null. In `signedIn` it reads the session (next generation): the same account resolves to the renewed-meanwhile line (and applies a changed name or role, as the visibility read does); another account reloads (the app is never shown at `/invite`); signed out applies `ended(A)` through `endedFrom` (the full sign-in page if nothing was done yet, ruling 3); a read that cannot be checked resolves to `not_signed_in`'s own message ("Sign in to do this."). In any other kind (`ended` included) it does nothing and resolves to null, so a late refusal under the dialog no longer replaces the app (7a1's leftover note 4). A read retired by a newer generation (this tab's own rotation applied meanwhile) is read again, at most three times, then treated as one that cannot be checked. Refusals that arrive while that read runs share it (review row 1).
- Each form keeps its busy state (button label, My account's held Close and Escape) until that read answers, and shows nothing before it. The password change and "Sign out everywhere else" advance `sessionCheck` for their reply before E1's read starts, so their own generation step does not retire it.
- E11: `account_changed` shows its message by the form (as before), then calls `onAccountChanged`, spec 6's `accountChanged` read (another account reloads; signed out moves to `ended`; the same account applies its name).
- My account's load refused `not_signed_in`: signed out leaves My account loading under the dialog, and the resume after a same-account sign-in loads it (the overview). Still signed in, or cannot be checked: the failure view shows the line E1 resolved to, in place of the load-failure text, with its Try again. A reading: `wording.md` gives the renewed-meanwhile line "by the form"; the load has no form, and its own failure text ("Check the connection") would be wrong for a renewed session.
- `refreshAccount` (the read after a change) also sends a refusal to `onSessionLost` and shows no line from it: the change's own line stays.
- `TwoStepSetup` takes an optional `onSessionLost`; without it (the invitation page's offer at `/invite`) it calls `onSignedOut` as before.

### Matrix rows and their tests (`browser-tests/session-in-place.spec.mjs`)

| Row | Test |
|---|---|
| Per form, ended; Stale cookie, still signed in | One test per form, each checking the stale cookie first and then the ended session: "Per form, Save name: …", "Per form, Change password: …", "Per form, Sign out everywhere else: …", "Per form, Make fresh codes: …", "Per form, Turn off: …", "Per form, two-step set-up's Continue: …", "Per form, the invite form: …", "Per form, My account's load: …" |
| Another account | "Another account, refused: …" |
| Cannot be checked | "Cannot be checked, refused: …" |
| My account load, then sign-in | "Per form, My account's load: …" (its last part) |
| Wrong account | "Wrong account: Save name answered account_changed …" |
| Second password change | "Second password change: two tabs of the same account …" |
| Deliberate sign-out | Unchanged: spec 7a1's "Unchanged: after something was typed, the account menu's Sign out still shows the full sign-in page, never the dialog" |

Deferred items: A "Both in flight: …"; B "Close and Escape held: …", "After a saved name: …", "Read again after an unsettled change: …"; C "Resume keeps the two-step view: … a set-up step …", "… fresh recovery codes …" and "… the turn-off form and its typed password …".

Added for the review (see the triage log): "Two refusals at once: …", "Retired read: …", "Renamed elsewhere: …", "Wrong account, password and sessions: …", "Read after a change refused: …".

**Acceptance criteria.** Supporting criterion 12 → the eight "Per form, …" tests (their ended part). Finding 16 (no dialog while the session is live) → the eight "Per form, …" tests (their stale part), "Cannot be checked, refused" and "Second password change".

Seen failing first (Chromium, on the built `ccb5d02` code with only the tests changed): 18 failed, 2 passed, 5 did not run, of the 25 selected. The two that passed ("After a saved name", "Read again after an unsettled change") test spec 6's existing review fixes. One that failed, "Close and Escape held", failed because of the test itself: Playwright's click waits while Close is `aria-disabled`, so it outlasted the name request's 15-second limit. It now clicks with `force`, and passes against the changed code. It was not rerun against the old code.

### Deliberate breakages

1. The invite panel given the menu's `onSignedOut` as its `onSessionLost` (one call site left on `onSignedOut`): "Per form, the invite form" failed (no renewed-meanwhile line; the sign-in page).
2. `sessionLost` applying `ended` at once without its read: "Per form, Save name" failed at its stale-cookie part (no renewed-meanwhile line; the dialog opened).

Each breakage was restored from a kept copy and checked equal by hash.

### Existing tests changed

- `invitation.spec.mjs` 702: title "an invite refused as not signed in while the session is still live says the session was renewed meanwhile, and the panel stays (story 1.6, E1)"; it expects the renewed-meanwhile line in the panel's alert, no sign-in page and the panel still visible, instead of the sign-in page.
- `two-step.spec.mjs` 609–620 (in "No key / mismatch, a failed read, Set-up replaced or expired …", title unchanged): the state read mocked `not_signed_in` while the session is live now expects My account's failure view with the renewed-meanwhile line and Try again, and no sign-in page, instead of the sign-in page with My account gone.

- `account.spec.mjs` 148–153 (now 148–180), the helper `expectSignedOut`, used by "Password, supporting criteria 3 and 4: …" and "Sign out everywhere else, supporting criterion 7: …" (titles and every other step unchanged): it no longer expects the full sign-in page. It now asserts that My account's account read was answered 401 `not_signed_in`, that the session-ended dialog ("Your session has ended") shows, that My account shows none of the account's sections (Profile, the email, the session list), that every other child of the body is inert and hidden behind an opaque backdrop covering the page, and that the account menu is out of the accessibility tree. By the orchestrator's ruling below.

No other existing test changed. `browser-tests/test-addresses.mjs` is unchanged (`session-in-place.spec.mjs` already has number 6); the new tests that send passwords or codes use `useOwnAddress`.

### Orchestrator ruling on `expectSignedOut` (2026-11-28)

Dated note, outside the frozen block. The spec's named run found `account.spec.mjs` 389 failing in both projects (the 28 tests after it in that serial file did not run): spec 6's helper `expectSignedOut` expected the full sign-in page where E1 now opens the session-ended dialog. `brownfield.md` did not list it, since spec 6 wrote that file after the brownfield read. Ruling (orchestrator; Claude, accepted on Kevin's instruction, 2026-11-28): "option (a). Change only the helper. Reason: the helper's old expectation is the behaviour this story replaces (E1 and the matrix row "Per form, ended … My account's load"); (b) would stop testing the next action, which is the point of both tests." Conditions: the helper still proves the refusal (the account read answered 401 `not_signed_in`), then the dialog, and that none of the account's data is readable or reachable behind it; the two tests' titles and every other step are kept.

## Review Triage Log

Three review layers, started together on the latest Opus model (`opus`) at medium effort, by Kevin's instruction relayed by the orchestrator ("I'm ok with reviews using Opus Medium", 2026-11-27): Blind Hunter (15 findings), Edge Case Hunter (5), Verification Gap (6 gaps). Each layer reported its model as Claude Opus 5.5 (`claude-opus-5-5`) and its effort as "low" as far as it could tell, not the medium it was started with; recorded as reported. All three read `C:\Users\Kevin\AppData\Local\Temp\7a2-review.diff` (89.2 kB, the diff from the baseline). BH = Blind Hunter, ECH = Edge Case Hunter, VG = Verification Gap.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | BH2, ECH1: two refusals at once (two forms, or a form and `refreshAccount`) each take a generation, retire each other's reads, and can both end on "Sign in to do this." while signed in | medium | Read in the code: each call ran its own loop of reads with `++sessionCheck`. | patch (refusals share one in-flight read, `lostRead`); test "Two refusals at once: …" |
| 2 | BH1: at `/invite`, another account skipped the reload and fell through to the renewed-meanwhile line | low | Unreachable (the app is not shown at `/invite`), but the branch was wrong; deleting the exception is a direct correction. | patch (the exception removed) |
| 3 | BH3, ECH3: `InviteForm` calls `onSessionLost()` unguarded | low | Every caller passes it today; the guard is one operator. | patch (`onSessionLost?.()`) |
| 4 | BH4: the My account forms set state after E1's read with no mount guard | low (rejected) | Setting state on an unmounted component is a no-op in React 18; My account's `onBusy` already checks `live`. | reject |
| 5 | BH5, VG1: E11 tested only for Save name | gap | Pre-verified (VG). | patch (test "Wrong account, password and sessions: …") |
| 6 | BH6, VG4: kept views `fresh` and `off` untested on resume | gap | Pre-verified (VG). | patch (test "Resume keeps the two-step view: … the turn-off form and its typed password …"); `fresh` takes the same branch and is not tested separately |
| 7 | BH7: a kept view whose resume read is refused or fails shows no line | low (rejected) | By design: the kept views hold what the person has not saved (codes, a key, a typed password), and they use only the email and installation name already read; a load-failure line there would invite a Try again that replaces them. Recorded in the build record. | reject |
| 8 | BH8: "cannot be checked" tested only on Save name | low (rejected) | One function resolves the line for every form; each form shows it through the same `lost` branch, and the load's display of a line is tested by its stale part. | reject |
| 9 | BH9: no regression test for the invitation page's set-up offer refused `not_signed_in` | low (rejected) | The branch without `onSessionLost` calls `onSignedOut` exactly as before; a test of an unchanged path is outside this spec. Leftover note for the orchestrator. | reject |
| 10 | BH10: the build record has no verification results | low | As cited, at the time of review. | patch (Final verification, below) |
| 11 | BH11: "Close and Escape held" checks any status text, and was not seen failing in its final form | low | Real for the check. The test covers spec 6's existing fix, so it passes on the old code by design; no breakage was run for it. | patch (each case expects its own success line) |
| 12 | BH12: `refusedFormRow`'s checks: no "no line" check in the ended part, typed values kept checked only for two forms, the read count not polled | low (rejected) | The read count is taken after the line, which is set only after the read answers, so it cannot be early; the ended part's alert still holds the stale part's line; typed values are kept by not remounting, which the mounted-panel check covers. | reject |
| 13 | BH13: story 10.6's own planning record does not mention the moved phone check | low (rejected here) | The owner change is the orchestrator's ruling; editing the epics parts is outside this spec. Leftover note for the orchestrator. | reject |
| 14 | BH14: `closedby="none"` not asserted | low | A one-line assertion. | patch (in "Per form, Save name") |
| 15 | BH15: spec 7a1's file ends without a final newline | low | As cited. | patch |
| 16 | ECH2: `load`'s kept view was decided before its reads, so a step opened while the resume read ran was replaced | low | Real; moving the check after the await is a direct correction. | patch |
| 17 | ECH4: "After a saved name"'s one-shot mock could be used up by the resume's own session read | medium (test) | Real race: the resume's reads may still run when the mock is installed. | patch (the mock answers only after the second name's save was sent) |
| 18 | ECH5: `accountChanged`, used for E11, drops a retired read without reading again | low (rejected) | A read that retires it is newer and applies the same outcomes (another account reloads), except this tab's own rotation, after which the next visibility read applies them; spec 6's function, unchanged here. | reject |
| 19 | VG2: the read-again path after a retired read is untested | gap | Pre-verified (VG). | patch (test "Retired read: …") |
| 20 | VG3: a same-account read with a new name is untested | gap | Pre-verified (VG). | patch (test "Renamed elsewhere: …") |
| 21 | VG5: the form staying busy until E1's read answers is unobserved | gap | Pre-verified (VG). | patch (in "Two refusals at once": sending labels, no line, Close and Escape held while the read is held) |
| 22 | VG6: the read after a change refused is untested | gap | Pre-verified (VG); filed as defer, but the test is short. | patch (test "Read after a change refused: …") |

Tally: 26 findings in 22 rows. Fixed: 15 rows (1, 2, 3, 5, 6, 10, 11, 14, 15, 16, 17, 19, 20, 21, 22). Declined: 7 rows (4, 7, 8, 9, 12, 13, 18). Deferred: none. No intent_gap or bad_spec entry, so no loopback. There was no implementation subagent to re-engage, so this session applied the patches. The patches were not reviewed again by a layer.

### Review fixes seen failing

Two of the review's new tests were run against the code with their fix taken out (Chromium): with each refusal running its own read (no shared read), "Two refusals at once" failed (both forms showed "Sign in to do this."); with a retired read not read again (`continue` replaced by a return of `not_signed_in`'s message), "Retired read" failed the same way. Both restored and checked equal by hash. The other review-fix tests were not run against breakages.

### Final verification (2026-11-28)

Run in `site-studio/` on the final code, one command at a time, Playwright output in the system temp folder:

- `npm run typecheck`: no errors.
- `npm test`: 355 of 355 passed (unchanged).
- `npm run build`: built.
- `npx playwright test --config browser-tests/playwright.config.mjs session-in-place.spec.mjs invitation.spec.mjs two-step.spec.mjs account.spec.mjs`: 230 passed, 115 per project (chromium and webkit-iphone), none failed, skipped or flaky. (Its first run, before the orchestrator's ruling on `expectSignedOut`, gave 200 passed, 2 failed (`account.spec.mjs` 389 in each project), 28 did not run.)
- The whole browser suite (`npm run test:browser` run as its two parts, the build then Playwright, so the output stays outside the repository): 374 passed, 187 per project, none failed, skipped or flaky; 163 per project at the start, plus the 24 new tests in `session-in-place.spec.mjs`.

Not run: `npm run test:server` and `npm run smoke:selfhost` (no server file changed, and this spec's Verification does not name them). `sprint-status.yaml` was not changed (the brief forbids it; the workflow's sync to `review` was skipped). Nothing was deployed or pushed.

### Orchestrator ruling on the build (2026-11-28)

Dated note, outside the frozen block, recorded by spec 7b's build session at the orchestrator's request. Orchestrator ruling (Claude, accepted on Kevin's instruction, 2026-11-28): the orchestrator's rerun on `2d6e402` gave 355 unit tests, 730 server tests, 374 browser tests and a passing self-hosted smoke test. It accepted the seven declined triage rows (4, 7, 8, 9, 12, 13, 18) and the nine leftover notes as built. That includes two points: the resume keeps all four two-step views, and when My account's load is refused while the session is live, it shows the renewed-meanwhile line with Try again.