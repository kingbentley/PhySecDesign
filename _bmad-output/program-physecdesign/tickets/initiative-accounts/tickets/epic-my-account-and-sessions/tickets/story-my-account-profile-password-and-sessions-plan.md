---
ticket: 6
title: "Story 1.6, spec 6: My account's profile, password and sessions"
type: 'feature'
created: '2026-11-26'
status: 'done'
baseline_revision: '50689451024fb66474549ba858afce6daa85190a'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md'
---

> Builds to D-4 (page side), D-8 (page side), D-9, D-17 and D-18 as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 13, 27, 29, 33, 34 and the intake's row 32). The generation rule's sending side for its own changes is here (ruling 1 (orchestrator ruling of 2026-11-26 after the verification read, Claude, accepted on Kevin's instruction)). Needs specs 4b and 5. Takes `deferred-intake.md` rows 3 (shown), 17, 18 (file), 32.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** My account holds only two-step verification; the routes for profile, password and sessions exist but no screen uses them; story 1.5 left pending labels, a zero-codes line and the fresh-codes file's account to this story.

**Approach:** In the same dialog (D-18), sections Profile, Password, Two-step verification (story 1.5's, unchanged apart from the deferred labels and line) and Where you're signed in, reading `GET /api/v1/account` with the two-step state when the dialog opens and after each change. Covers CAP-1, CAP-2 (page), CAP-3 (page), CAP-4 (page).

## Boundaries & Constraints

**Always:**
- Every visible string from `wording.md` word for word; refusals from the reply's message; `signin_wait`, `signin_busy`, no answer and `updating` as the sign-in page words them (reused).
- Profile: Name field (16 px, label, `autocomplete="name"`), "Save name", the email read only. The account menu shows a saved name without a reload: a new `onAccountChanged` callback from `main.jsx` (through `App.jsx` and `AccountMenu.jsx` to My account) re-reads the session and applies it with the same `accountId`, so `<App>` is not remounted. Spec 6's changes to `main.jsx` and `App.jsx` are this callback and `onSessionChanging` (below) only (built after spec 5, before spec 7a1).
- Password: three fields, the live rule list reused from `src/admin/invitationRules.js` (`passwordRules`, `RULE_STATE_TEXT`), the hidden `username` field as the other password forms have; the new password sent once; on success the count message and both password fields cleared; the marker cookie arrives in the reply (nothing for the page to do).
- Sessions: the list as `wording.md`; "This device" a chip with label and shape; times with `expiryWording`; the country name with `Intl.DisplayNames`, its `of()` wrapped in try/catch (the code if it throws or has none); a city without a country shows nothing; "Sign out everywhere else" then the list re-read.
- Every account-changing request (name, password, sign out others) sends the `accountId` the page shows; `account_changed` shows its `wording.md` line by the form (spec 7a2 adds the session check after it).
- Password: the submit is disabled while a change is pending; no answer within the timeout shows "The change may have been made…" (`wording.md`), never the generic refusal.
- Generations (ruling 1): the password change, "Sign out everywhere else" and the account menu's sign-out call `onSessionChanging` from `main.jsx` (through `App.jsx` and `AccountMenu.jsx`) when their request is sent and again when their reply is applied, so `sessionCheck` advances and a read in flight across them is ignored.
- Pending labels and the zero-codes-under-mismatch line in the two-step section (rows 17); the fresh-codes file's account from the reply's `email` (row 18); the load-failure texts naming My account (row 32).
- A refusal `not_signed_in` keeps today's `onSignedOut` call in this spec (spec 7a2 changes it).
- Dialog semantics, focus and Escape as story 1.5's dialog; focus moved after an `await` in a layout effect, checked with `watchFocusOnAppear`.
- Tests in a new `browser-tests/account.spec.mjs` on `signInServers(project)[0]`, each with its own email; wrong-password tests with `test-addresses.mjs`; a second browser context for the session list.

**Ask First:** any dependency; any change to `SignInPage.jsx`, or to `main.jsx` beyond `onAccountChanged` and `onSessionChanging`.

**Never:** server files; the in-place dialog, the use ping and the channel, or pending-input storage (specs 7a1, 7a2, 7b, 8); `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Open | signed in | four sections in order; axe clean | N/A |
| Name | a new name; a `window` marker set before Save | "Name saved."; the menu shows it; the marker survives and My account stays open (no reload, no remount); a reload shows it | N/A |
| Name, bad | empty; 81 characters | not sent; field message | field |
| Password | right current, valid new twice | "Password changed. You were signed out of 1 other session."; the other context's next action is refused | N/A |
| Password, in-flight read across the change | a session read held (init-script fetch stub, as `holdSecondStepBody`) across the password change's reply, then released | the page stays signed in; the session cookie set by the change is still present; a following request (the account read) works | N/A |
| Password, wrong current | — | message by Current password | `account_password_wrong` |
| Password, pending | Change password pressed twice quickly | one request; the button disabled while it is pending | N/A |
| Password, no answer | reply held past the timeout | "The change may have been made…" | N/A |
| Wrong account | name save answered `account_changed` (mocked) | its line by the form; nothing else changes | `account_changed` |
| Password, rules | short; equal to email; not matching | not sent; rule list and field messages | field |
| Sessions | two contexts | two rows, "This device" first, device, last use, an address | N/A |
| Place | account read mocked with a city and country code | "Leeds, United Kingdom" | N/A |
| Sign out others | two contexts | "Signed out of 1 other session."; one row; "You are signed in only on this device." | N/A |
| Pending labels | held replies | each button's pending label | N/A |
| Zero codes, mismatch | state read mocked | the new line | N/A |
| Fresh codes file | fresh codes, the reply routed to return another test account's email | the file's Account line is that other email, not the state read's | N/A |
| Load fails | account read 500 | "My account could not be loaded…" with Try again | N/A |
| Menu load fails | the My account chunk fails to load from the menu | the menu shows "My account could not be loaded…" (`AccountMenu.jsx` 17, row 32) | N/A |
| Place, unmocked | the real local account read | a place line is shown (Miniflare supplies `cf`; optional, skipped if Miniflare's `cf` fetch fails) | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/account/MyAccount.jsx`, `TwoStepSetup.jsx`, `twoStepClient.js`, `account.css` -- the dialog, forms and requests.
- `site-studio/src/AccountMenu.jsx` -- `MY_ACCOUNT_NOT_LOADED` (17).
- `site-studio/src/admin/invitationRules.js` -- the password rules list and `expiryWording`.
- `site-studio/browser-tests/two-step.spec.mjs`, `two-step-helpers.mjs`, `test-addresses.mjs` -- helpers and patterns.

## Tasks & Acceptance

**Execution:**
- [x] `site-studio/browser-tests/account.spec.mjs` (new) and `site-studio/server-tests/account-page-text.test.ts` (new) -- written first and seen failing.
- [x] `site-studio/src/account/MyAccount.jsx`, `TwoStepSetup.jsx` (labels only), `account.css`, `accountClient.js` (new: the account read and changes, pure outcome functions like `twoStepClient.js`'s), `twoStepClient.js` (the zero line, the file's email).
- [x] `site-studio/src/AccountMenu.jsx` -- the load-failure text, passing `onAccountChanged`, `onSessionChanging` on the menu's sign-out.
- [x] `site-studio/src/main.jsx`, `src/App.jsx` -- `onAccountChanged` and `onSessionChanging` only.
- [x] `site-studio/server-tests/account-page-text.test.ts` (new) -- the device, place, address (a null address gives "Address not known") and count wording functions, and the country name for `XX`, `T1` and an invalid code without throwing, as `two-step-page-text.test.ts` does.
- [x] `site-studio/browser-tests/account.spec.mjs` (new) -- the matrix; `two-step.spec.mjs` only where the load-failure text is asserted. (Also changed, by the orchestrator's rulings of 2026-11-27 below: lines 540 and 551 and nine selectors; see the build record.)

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given the account menu, My account shows name, email and the two-step controls (criterion 1). → Test: "Open, criterion 1: My account shows Profile (name and email), Password, Two-step verification and Where you're signed in, in that order (axe: each section)" (`browser-tests/account.spec.mjs`, chromium and webkit-iphone)
- Given a new name, it is saved and shown in the menu (criterion 2). → Test: "Name, criterion 2: a new name is saved and the menu shows it without a reload or a remount; a reload shows it too"
- Given two signed-in contexts, both sessions are listed with device, last use and address, the current marked (criterion 5). → Test: "Sessions, criterion 5: two signed-in browsers are both listed with device, last use and address, this one first and marked This device (axe)"
- Given axe on each new section, no serious or critical violation (standing rule 15). → Test: "Open, criterion 1: …" (axe on Profile, Password, Two-step verification, Where you're signed in and the whole dialog), and axe again in "Name, criterion 2", "Name, bad", "Wrong account (mocked)", "Password, rules", "Password, wrong current", "Sessions, criterion 5", the password change, "Sign out everywhere else, supporting criterion 7", "Password, no answer" and "Load fails"
- Supporting criterion 3 (owned by spec 4b): the password form changes the password, shows its rule list, and shows a wrong current password's refusal by its field. → Tests: "Password, supporting criteria 3 and 4: the change says how many sessions ended, clears both new-password fields, the other browser's next action is refused, and only the new password signs in"; "Password, rules: a short new password, one equal to the email and two that do not match are not sent; the rule list and the fields say why"; "Password, wrong current, supporting criterion 3: a wrong current password is refused by its field and the password is unchanged"
- Supporting criterion 4 (owned by spec 3): after a change, the other browser context's next action is refused. → Test: "Password, supporting criteria 3 and 4: …"
- Given a session read in flight across the password change, the new cookie survives and the page stays signed in (C1 as ruled, test 3). → Test: "C1, test 3: a session read sent before the password change and answered after the server rotated the session is ignored; the new cookie survives and the page stays signed in" (and, added for the review, "C1, sign out everywhere else (review): …" and "C1, a read started while the password change is in flight (review): …")
- Supporting criterion 7 (owned by spec 4b): "Sign out everywhere else" leaves one row and the other context's next action is refused. → Test: "Sign out everywhere else, supporting criterion 7: one row is left, the count and the only-this-device line show, and the other browser's next action is refused"

**Deliberate breakages** (each seen failing): `sessionCheck` not advanced on sending the password change (the in-flight read row fails); the current session not marked; the menu keeping the old name; the file taking the state read's email (the routed-email row fails); `<App>` remounted on a name change (the marker row fails).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, `npx playwright test --config browser-tests/playwright.config.mjs account.spec.mjs two-step.spec.mjs`, then `npm run test:browser`.

## Done looks like

Criteria 1, 2 and 5 proven in both projects with axe; rows 17, 18 and 32 met; only the listed existing tests changed.

## Rulings during the build (dated notes; the frozen block is unchanged)

- 2026-11-27, orchestrator ruling (Claude, accepted on Kevin's instruction), the earlier tests' Password selectors: `two-step.spec.mjs` found the two-step password field with `panel.getByLabel("Password")`, a loose match that also finds the new "Current password", "New password" and "New password again" fields. First ruled: add `{ exact: true }`. The build then found that an exact "Password" still matched two elements (the field and the Password section, which `aria-labelledby` names after its heading), and stopped as told. Ruled again: scope the nine selectors to the two-step section (`getByTestId("two-step-section")`) and keep `{ exact: true }`; the three new sections stay named by their headings, because the product does not give up a named region for a test's selector.
- 2026-11-27, orchestrator ruling (Claude, accepted on Kevin's instruction), the load failure: a failed first load shows "My account could not be loaded…" alone under the dialog's heading, with no sections, and a Try again that succeeds moves focus to the first section's heading, "Profile". A failed re-read after a two-step change keeps Profile, Password and Sessions as last read and shows the failure inside the two-step section, whose heading keeps focus. `two-step.spec.mjs` lines 540 and 551 then expect "Profile"; line 560 is unchanged.
- 2026-11-27, orchestrator ruling (Claude, accepted on Kevin's instruction), a failed re-read after a name, password or sign-out-others change: the change's own line shows, with no load-failure message beside it; focus stays where the change left it; `not_signed_in` on the re-read calls `onSignedOut`. The page applies what the successful reply itself proves, whether or not the re-read succeeds: after a name save, the name shown is the reply's stored name; after "Sign out everywhere else" or a password change, the list shows only the current session's row as last read. A test for the sign-out-others case in both projects was asked for (and one for the password case added for the review).

## Build record

2026-11-27, the building session (Opus 5.5), on `story/1.6` from `50689451024fb66474549ba858afce6daa85190a` (spec 5 and spec 3's date fix), alone on the machine. As for specs 1 to 5, the workflow's implementation step was done in this session, not handed to a fresh subagent, so the brief's rules (tests first, the breakages, one command at a time) stayed with the session that runs them. The workflow's `sprint-status.yaml` syncs were skipped (the brief forbids changing that file).

**What was built** (outside the frozen block; none of it narrows the block):
- `src/account/accountClient.js` (new): `readAccount`, `saveName`, `changePassword`, `signOutOthers`; the pure outcome functions `accountOutcome`, `changeRefusal`, `nameOutcome` and `sessionsEndedOutcome`; the field checks `checkName` and `checkPasswordFields`; and the list's wording, `deviceLine`, `lastUsedLine` ("Last used now" within a minute, for the current session only), `countryName` (`Intl.DisplayNames` with `fallback: 'none'`, wrapped, the code when it has no name), `placeLine`, `addressLine`, `passwordChangedLine` and `signedOutOthersLine`. A password change with no answer, or a reply whose body cannot be read, is `noAnswer` with the wording's line.
- `src/account/MyAccount.jsx`: the sections Profile, Password, Two-step verification (story 1.5's, with the pending labels "Making codes…" and "Turning off…" and the zero line) and Where you're signed in. The dialog reads the account, the two-step state and the session when it opens; after a name, password or sign-out-others change it reads the account again. Each change sends the shown `accountId`. A password change and "Sign out everywhere else" call `onSessionChanging` when they are sent and when their reply comes back. The fresh-codes file names the reply's `email`. After the review: name, password and sign-out-others requests hold Close and Escape, as the two-step ones do. Two cases fail closed: a read of the dialog's own that crossed one of its token rotations and answers signed out is not taken as a sign-out, and a read answering another account than the one first read is not shown. The list is read again after a sign-out-others refusal or no answer, or a password change with no answer.
- `src/account/TwoStepSetup.jsx`: the labels "Checking…" and "Turning on…" only (also shown on the invitation page's offer, which uses the same component).
- `src/account/twoStepClient.js`: `recoveryCodesLeftLine(count, availability)`, with the zero line under a mismatch; the unused `loadFailed` text removed.
- `src/account/account.css`: the new sections, the rule list (story 1.4's look), the session rows, the "This device" chip and the status lines.
- `src/AccountMenu.jsx`: `MY_ACCOUNT_NOT_LOADED` reworded; `onAccountChanged` and `onSessionChanging` passed to My account; `onSessionChanging` called when the menu's sign-out is sent. Its confirmation already bumps through `onSignedOut`, so no second bump was added there.
- `src/main.jsx`: `accountChanged`, a session read taking the next generation that applies a same-account answer with the same key, so `<App>` is not remounted. After the review it also applies what it finds as the visibility check would: signed out shows the sign-in page, another account reloads (not at `/invite`). It is passed through `Signed` with `onSessionChanging`. No other change.
- `src/App.jsx`: the two callbacks passed through to the account menu.
- `server-tests/account-page-text.test.ts` (new, 17 tests); `browser-tests/account.spec.mjs` (new, 24 tests per project); `browser-tests/test-addresses.mjs` (`account.spec.mjs` given number 5); `browser-tests/two-step-helpers.mjs` (`watchFocusOnAppear` gains a "status" kind).

**Earlier tests changed** (`browser-tests/two-step.spec.mjs` only), by the rulings above:
- line 546: the load-failure text, now "My account could not be loaded. Check the connection and try again." (the spec's own allowance);
- lines 540 and 551: after a failed first load, Try again's focus is expected on "Profile", not "Two-step verification" (load-failure ruling);
- lines 348, 572, 695, 716, 778, 1002, 1031, 1100 and 1136: `panel.getByLabel("Password")` became `panel.getByTestId("two-step-section").getByLabel("Password", { exact: true })` (selector ruling). These change only where the selector looks; no title, step or other assertion changed.
- Every test in the file passes in both projects. Lines 540 and 551 fail against breakage 7, which removes the focus move to Profile.

**Readings and limits** (for the orchestrator):
- The account made for each test is signed out of the request context that accepted its invitation, so a test's list holds only its browsers' sessions (an accepted invitation signs that context in, which would otherwise be a session no browser holds).
- "Last used now" compares the server's time with the browser's clock; a browser clock more than a minute behind shows the date instead.
- "Signed out of 0 other sessions." comes from `wording.md`'s general form (only n = 1 has its own line); it shows when the other session ended before the press.
- Two token-rotating changes in flight at once: deferred to spec 7a2 (Review Triage Log row 2).
- The rule list's markup is a copy of the invitation page's (labels, states and shapes the same); sharing it would change `InvitationPage.jsx`, which is outside this spec's Code Map.

**Runs** (browser tests in `site-studio/`, `npx playwright test --config browser-tests/playwright.config.mjs … --output <a folder in the system temp folder>`, alone on the machine):
- Run 0, today's code (the build of `5068945`), the new file written first. The file is serial and stopped after the first failure, so it was run again with its serial line switched off for that one run and restored straight after (checked). Result: all 19 tests then in the file failed in both projects (38 failures). Most failed waiting for the session list; "Load fails" and "Menu load fails" failed on the old wording. `server-tests/account-page-text.test.ts` was seen failing (it could not load) with `accountClient.js` moved aside. The client had been written before that run, which is recorded here as it happened.
- Run 1, the implementation: `two-step.spec.mjs` 19 of 19 in each project. `account.spec.mjs` stopped at its first test in both projects because of a fault in the test: the invitation's accepting context left a session no browser holds. The test's account helper was fixed (above).
- Run 2: two failures. "Password, wrong current" (chromium) did not get its sign-in page: the chunk `SignInPage-*.css`, a static stylesheet, failed with `net::ERR_NO_BUFFER_SPACE`, the harness under load, as story 10.1's item (a different error text from the known `ERR_TOO_MANY_RETRIES`). "Name, criterion 2" (webkit-iphone) asserted focus on the Save name button after a click, which WebKit does not give; that assertion, which the spec does not ask for, was removed. The file was then run alone again.
- Run 3: 24 of 26. "C1, test 3" failed in both projects: a held read that Playwright continues is sent with the browser's current cookie, so the test answered on the new cookie. The test now fetches the server's answer to a read on the old cookie from a cookie-less request context and gives the page that reply, headers and all. It also asserts that the reply has no line clearing the cookie. It then passed in both projects.
- A test fault found while running breakage 7: `page.unroute(pathIs(...))` removed nothing, because `pathIs` made a new function each time and Playwright matches a function by identity. It now returns one function per path. The route-dependent tests then passed in both projects (8 of 8). Breakage 7 was run again and failed at the focus check, as it should.
- Run 6, after the review patches: `account.spec.mjs` and `two-step.spec.mjs`, 70 of 72. "Password, pending" failed in both projects because of its second click: it looked the button up by "Change password" while the label was "Changing…", so it waited out the 30-second limit and then clicked. The test now presses the same button twice in one task, and passes in both projects.

**Deliberate breakages**, each applied by a script in the session's scratch folder from saved copies, built, run on its target tests in both projects, then restored (SHA-256 of `MyAccount.jsx` and `main.jsx` checked against the saved copies afterwards):
1. `sessionCheck` not advanced on sending the password change: "C1, test 3" failed in both (the page showed the sign-in page).
2. The current session not marked (no chip, `data-current` false): "Sessions, criterion 5" failed in both.
3. The menu keeping the old name (`accountChanged` applying nothing): "Name, criterion 2" failed in both, at the menu's name.
4. The file taking the state read's email: "Fresh codes file" failed in both ("the file names the reply's account").
5. `<App>` remounted on a name change (its key including the name): "Name, criterion 2" failed in both (My account closed with the remount).
6. Beyond the list, for ruling 2: the ended rows kept when the read after "Sign out everywhere else" fails: its test failed in both.
7. Beyond the list, for the load-failure ruling: Try again not moving focus to Profile. "Load fails" and `two-step.spec.mjs`'s "No key / mismatch, a failed read, …" (line 540) failed in both.
8. After the review, for row 22: `sessionCheck` not advanced on sending "Sign out everywhere else": "C1, sign out everywhere else (review)" failed in both (the sign-in page).
9. After the review, for row 22: `sessionCheck` not advanced when the password change's reply is applied: "C1, a read started while the password change is in flight (review)" failed in both (the sign-in page).
10. After the review, for row 22 (ruling 2): the ended rows kept when the read after a password change fails: "Password, the read after it failing (review, …)" failed in both.
11. After the review, for row 21: Try again in the two-step section moving focus to Profile: "Try again in the two-step section (review)" failed in both, at the focus check.
12. Beyond the list, for the "Password, pending" row: the password form's in-flight guard removed: that test failed in both ("one request").

No breakage was run for the review patches of rows 1, 3, 4, 14 and 15 (busy, `accountChanged`'s answers, the re-read on unsettled replies, the rotation guard, the pinned account): no test reaches them, and each would need a timing a browser test cannot set reliably (row 14) or a second account signing in mid-dialog (row 15). They are leftover notes.

## Review Triage Log

Review round 1, 2026-11-27. Three layers, each a fresh subagent launched with model `opus` and effort `high`, as Kevin instructed. What each said of itself:
- Blind Hunter: Opus 5.5 (`claude-opus-5-5`); "my context shows a setting of 15, but no named level (low, medium, high), so I cannot say which level that is".
- Edge Case Hunter: Opus 5.5; "I cannot see an explicit effort level setting in my context".
- Verification Gap: Opus 5.5; "the only setting I can see is a reasoning_effort value of 15, with no named level".

So none could confirm high, and two saw a value of 15, as the rounds of specs 4b and 5 recorded. The diff reviewed was the code only (`site-studio/`, 126.8 kB, untracked files included, from `50689451024fb66474549ba858afce6daa85190a`); this spec file went to the Edge Case Hunter alone as the claims file. Codes: BH = Blind Hunter (13 findings, floor N = 10), ECH = Edge Case Hunter (16 findings, 4 of them claims), VG = Verification Gap (3 gaps, no other finding). 32 findings in 22 rows.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | BH1, ECH4: Close and Escape are not held while a name, password or sign-out-others request is in flight | medium | Real. The dialog's `busyNow` was set only by the two-step forms. A password change closed during its slow hashes lost its outcome line, the "may have been made" line included. The spec asks for story 1.5's dialog semantics. | patch (each of the three forms calls `onBusy` around its request) |
| 2 | BH2: a password change and "Sign out everywhere else" can be in flight together; the second is answered `not_signed_in` and the page shows the sign-in page | medium | Real, and reachable by two quick presses. But spec 6's frozen block keeps `onSignedOut` for `not_signed_in` until spec 7a2, and D-5's ruling for a second change in flight relies on E1's read, which 7a2 builds. | defer (`deferred-work.md`, owner story 1.6 spec 7a2) |
| 3 | BH3, ECH10: `accountChanged` retires the visibility read in flight, then drops a signed-out or other-account answer | low | Real: its read took the next generation and applied only a same-account answer. | patch (it applies its answer as the visibility check does: signed out shows the sign-in page, another account reloads, not at `/invite`) |
| 4 | BH4, ECH5, ECH6, ECH7: after "Sign out everywhere else" gets no answer or a refusal, or a password change gets no answer, the list still shows sessions that may have ended; a sign-out-others body that cannot be read shows the network line | medium | Real: no re-read on those paths. `wording.md` has a no-answer line for the password form only. | patch (the account is read again on those paths); the network line kept for sign-out-others (no other line worded) |
| 5 | BH5: a failed account read after a two-step change shows "My account could not be loaded" in the two-step section beside drawn sections; the whole-dialog failure reuses `data-testid="two-step-load-failed"` | low (rejected) | The placement is the orchestrator's load-failure ruling. The test id is kept so story 1.5's tests find it; renaming it would change more of them. | reject |
| 6 | BH6, ECH claim 13: `two-step.spec.mjs` changed beyond the spec's allowance, unrecorded | n/a | Changed by the orchestrator's rulings, recorded above, in `brownfield.md` and in the build record. | reject (recorded) |
| 7 | BH7: weak browser assertions: unused focus watches, one password field's 16 px not checked, no check that "Sign out everywhere else" is absent with one session, an `expectAccessible` selector half that matches nothing | low | As cited. | patch (the two unused watches removed; "New password" checked; the button's absence asserted; the selector reduced to the test id) |
| 8 | BH8: `account-page-text.test.ts` gaps: `signOutOthers` with no answer, `updating`, a known and an unknown code, `Retry-After`, an unreadable body, the read's timeout, extra fields, `signedOutOthersLine(0)` | low | As cited; the comment claimed a case that was not asserted. | patch (each added; 17 tests) |
| 9 | BH9: "Signed out of 0 other sessions." | low (rejected) | `wording.md`'s general form, "Signed out of ‹n› other sessions.", names a special line for n = 1 only, so nothing was invented. | reject; leftover note for the orchestrator |
| 10 | BH10: the rule list's markup is copied from the invitation page; a doc comment on `RuleIcon` describes the list | low | Copy: sharing would change `InvitationPage.jsx`, outside the Code Map. Comment: as cited. | patch (comment); the rest rejected |
| 11 | BH11: an empty status line still takes its 14 px flex gap; `account.css`'s header comment broken mid-sentence | low | As cited. | patch (`margin-top: -14px` while empty; comment rejoined) |
| 12 | BH12: the list trusts the server's order and the browser's clock | low (rejected) | The order is the route's contract (D-4, tested by spec 4a's route tests). A browser clock more than a minute behind shows a date instead of "now", which is harmless; guarding it adds a branch. | reject; recorded under the build record's readings |
| 13 | BH13, ECH12: `holdRoute`'s fulfil after the page aborted can reject in the handler | low | As cited. | patch (`.catch(() => {})`) |
| 14 | ECH1, ECH claim 15: a read of the dialog's own in flight across its token rotation answers signed out (C1's tombstone) and calls `onSignedOut` | medium | Real: only `main.jsx`'s reads were retired. | patch (`rotations`: an answer signed out from a read that crossed one of the dialog's rotations is not taken as a sign-out; the load then shows the in-section failure) |
| 15 | ECH2, ECH3: a re-read answering another account replaces the dialog's account, so later changes send that `accountId` and the typed name goes to it | medium | Real: `setAccount` took any account read. | patch (`shownAccountId`: a read for another account than the first is not shown) |
| 16 | ECH8: `invalid_input` naming `name` on the password route shows "Enter your current password." | false | The password route's input has no `name` field (`accountPasswordInput`), so its refusals never name it. | reject |
| 17 | ECH9: typing in the name field during a save is overwritten by the saved name | low (rejected) | Real but unlikely (a sub-second window); the fix adds a branch. | reject |
| 18 | ECH11: `accountChanged`'s read failing, or retired by a password change sent right after, leaves the menu on the old name | low (rejected) | Real but unlikely; the next visibility read corrects it, and a retry adds a branch. | reject |
| 19 | ECH claim 14: the two-step section is not "unchanged" (failure placement, Try again's focus) | n/a | Changed by the orchestrator's load-failure ruling, recorded above. | reject (recorded) |
| 20 | ECH claim 16: the two-step state is not read again after a name, password or sign-out-others change | false | None of those changes alters the two-step state; the spec's "after each change" is met by the account read for these and the full read after a two-step change. | reject |
| 21 | VG gap 1: Try again in the two-step section (sections shown) has no focus assertion left | medium (gap, pre-verified) | As filed. | patch (test "Try again in the two-step section (review): …"; breakage 11 fails it) |
| 22 | VG gaps 2 and 3: the send bump of "Sign out everywhere else", the reply bump of the password change, and the password change's only-this-row after a failed re-read are pinned by no test | medium (gaps, pre-verified) | As filed. | patch (tests "C1, sign out everywhere else (review): …", "C1, a read started while the password change is in flight (review): …" and "Password, the read after it failing (review, …)"; breakages 8, 9 and 10 fail them) |

Tally: 32 findings in 22 rows. Fixed: 12 rows (1, 3, 4, 7, 8, 10 in part, 11, 13, 14, 15, 21, 22). Declined: 9 rows (5, 6, 9, 12, 16, 17, 18, 19, 20) and row 10's other part. Deferred: 1 row (2), with an entry in `deferred-work.md` naming spec 7a2. No intent_gap or bad_spec entry, so no loopback. There was no implementation subagent to re-engage, so this session applied the patches. The patches were not reviewed again by a layer.

### Final verification (2026-11-27)

Run in `site-studio/` on the committed code, one command at a time, Playwright output in the system temp folder:

- `npm run typecheck`: no errors.
- `npm test`: 355 of 355 passed (unchanged from the start).
- `npm run test:server`: 730 of 730 passed in 46 files (713 in 45 at the start, plus the 17 in `account-page-text.test.ts`).
- `npm run build`: built.
- `account.spec.mjs` and `two-step.spec.mjs` together: 84 passed, 42 per project (24 and 18).
- The full browser suite (`npm run test:browser` run as its two parts, the build then Playwright, so the output stays outside the repository): 286 passed, 143 per project (chromium and webkit-iphone), none failed, skipped or flaky; 119 per project at the start, plus the 24 in `account.spec.mjs`.

Not run: `npm run smoke:selfhost` (no server file changed, and this spec's Verification does not name it). Nothing was deployed.

### Orchestrator's verdict on the build (2026-11-27)

Dated note, outside the frozen block; recorded by spec 7a1's build at the orchestrator's request. Orchestrator ruling (Claude, accepted on Kevin's instruction, 2026-11-27): the nine declined triage rows and the leftover notes are accepted as built. The orchestrator's rerun on commit `c97057aee01194784e5d2e3171172419104849ec` gave 355 unit tests, 730 server tests, 286 browser tests (143 per project) and a passing self-hosted smoke test. Tests for the review fixes of rows 1, 3 and 4 are deferred to spec 7a2 (`deferred-work.md`, "Deferred from: story 1.6 spec 6's untested review fixes (2026-11-27)"); rows 14 and 15 stay untested.