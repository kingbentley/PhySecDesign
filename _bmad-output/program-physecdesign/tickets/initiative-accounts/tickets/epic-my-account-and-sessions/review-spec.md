# Review of the story 1.6 spec: My account and sessions

- **Reviewed:** these files, as they stand untracked on `story/1.6` at `c19b07d`:
  - `SPEC.md`, `decisions.md` (D-1 to D-18), `wording.md`, `acceptance-trace.md`, `brownfield.md`, `deferred-intake.md`, `stories.yaml`;
  - the nine files under `stories/`.
- **Workflow:** `bmad-review` (BMAD 6.12.4), with three lenses: adversarial (ADV), edge cases (EDGE) and verification gaps (VER).
  - Each lens ran in its own subagent, independently of the others.
  - Each subagent was requested on Opus (`opus`) at high effort. Each one reported Opus 5.5 (`claude-opus-5-5`); none could see its own effort.
  - The customization resolver was not run: the Bash tool hung in this environment (PowerShell worked). The shipped `customize.toml` was used: there are no override files in `_bmad/custom/`.
  - The skill keeps every lens's findings separately. The task asked for them merged instead: each finding below names the lenses that found it.
- **Checked against:**
  - story 1.6 in `epics.md` (lines 370–401): its 19 criteria, the standing rules and the definition of done (lines 131–152);
  - CA-16 to CA-20, CA-47 and CA-48 in `draft-0.7-working/choicesA.md` (lines 15–19, 45–46);
  - FR-67, UX 17.3 and S-29, and AD-5, AD-6, AD-12 and AD-16 in `architecture.md`;
  - `deferred-work.md` (the working copy, lines 1–409);
  - the code and tests in `site-studio/` at `c19b07d`.
- **Severities:**
  - high: fix before building;
  - medium: fix in the spec before the spec file it names is built;
  - low: fix when convenient, or note.
- **Checking:** I read specs 1, 3, 4, 5, 7 and 8 (and spec 2's constraints and matrix) myself, and opened the code lines behind every high finding. For medium and low findings, any code citation I did not reopen is marked "per the … lens".
- No password, code, key, cookie value or token appears in this file.

Most proposed changes fall inside `<frozen-after-approval>` blocks. The spec is still a draft, so they can be made now, but Kevin should see each change that alters a decision.

## Summary

| Severity | Count | Findings |
|---|---|---|
| High | 4 | 1–4 |
| Medium | 20 | 5–24 |
| Low | 16 | 25–40 |

**What holds up.**
- **The server side follows the code it extends.** Spec 2's two limits sit in the one SQL condition that every session lookup already uses: `liveSessionAccount` at `signInStore.ts:940–952` is the source of the two-step store's `sessionAccount` and of the invitation store. The idle limit therefore reaches every route without new call sites.
- **The session read stays read-only.** `signin-routes.test.ts:143–153` pins this. D-1 keeps it, so a cross-site navigation cannot refresh a session. The router already checks the origin before it reads the body (`router.ts:23`), which is the right place for the use call.
- **D-3's side table is the right call.** `CREATE TABLE IF NOT EXISTS` never adds columns, and the same fact is the source of finding 1.
- **The password check reuses `accountCheck`, as it should.** Spec 3's "Sign-in across a change" rows depend on `hashIdentity`, which `complete` (680), `secondStep` (820) and `checkedAccount` (371) already compare. Those rows are tests, not new code, as `brownfield.md` says.
- **D-9 is exact**, and `renewRecoveryCodes`' checked account already holds the email.
- **The ruled choices are not reopened.**
- **Criterion ownership is clean.** Each of the 19 criteria has exactly one owner in `acceptance-trace.md`.
- **The rest of `brownfield.md` matches the code.** The VER lens listed the line citations it checked (in `signInStore.ts`, `twoStepStore.ts`, `router.ts`, `main.jsx`, `SignInPage.jsx`, `shared/*.ts`, `twoStepClient.js`, `Installation.ts` and others). Apart from the borrowed lines in finding 38, they hold.
- **The intake covers what it should, with three gaps.** Its 33 rows cover the entries that name story 1.6; three more are missing (finding 37). The coverage of each "taken" row is in "Intake: taken rows" below.
- **The plan writes no secret anywhere it names.** The spec forbids passwords, codes, tokens, cookie values, session hashes and the raw `User-Agent` in replies, logs, refusals and browser storage (`SPEC.md:71`, `:92–93`). The only browser storage it proposes holds a name (D-14). What it does not yet test is listed under "Security and privacy".

---

## High

### 1. The password check's new purpose cannot be stored on an existing installation (EDGE)

- **Where:** spec 3, "Always" bullet 1 (`accountCheck` gains `change_password`); D-5; `brownfield.md` row "Password change, counted".
- **Evidence:**
  - `twoStepStore.ts:97` creates `account_check_tickets` with `purpose TEXT NOT NULL CHECK (purpose IN ('turn_on', 'turn_off', 'fresh_codes'))` inside `CREATE TABLE IF NOT EXISTS`. Every installation made since story 1.5 keeps that check.
  - Inserting a `change_password` ticket at `twoStepStore.ts:427–429` fails the constraint on any installation whose table already exists: developers' local state and any installation kept since story 1.5. The zod enum at `twoStepStore.ts:106` must change too.
  - No planned test would fail. Server tests and each browser-test run make fresh installations, which would get the new constraint. The defect would appear only on kept installations, after the story is done.
  - `decisions.md:20` (D-3 (b)) uses the same argument to reject new columns. The spec does not apply it to this constraint.
- **Recommended change:**
  - Spec 3 states how the purpose gets in. The recommendation is a separate ticket table for password changes, created if absent (for example `account_password_tickets`), consumed by the same `consumeTicket` pattern.
  - The alternative is that standing rule 8's "re-create instead of convert" is invoked explicitly, with a note for developers to delete local state.
  - Either way, add a server test that runs a password change against a table created with the story 1.5 schema.
  - Record the choice in D-5.

### 2. In the session-ended dialog, three paths still reload the app (ADV, EDGE, VER)

- **Where:** D-10, D-13; spec 5 item (6); spec 7, "Always" bullet 2 ("any remaining `!mounted.current` path is checked against the dialog").
- **Evidence:**
  - D-13 and spec 5 narrow only `endAbandonedSession`'s reload (`SignInPage.jsx:285`).
  - Three other paths remain:
    - `endLeftSession` still runs `if (confirmed && !mounted.current) window.location.reload()` (`SignInPage.jsx:309`).
    - The unmount cleanup abandons an in-flight second step and calls `endLeftSession` (`SignInPage.jsx:137–146`).
    - `main.jsx`'s `sessionEnded` reloads whenever `sessionNow.current?.kind === "signedIn"` (`main.jsx:118–121`). Every confirmed abandoned sign-out reaches it through `onSessionEnded` (`SignInPage.jsx:282`).
  - D-10 keeps `<App>` mounted under the dialog. Spec 7 defines no `session.kind` for the ended state and no change to `sessionEnded` (spec 7 lines 24 and 30; line 30 only asks that "any remaining `!mounted.current` path is checked"). If `sessionNow` still holds A's signed-in session, "Back to sign in" with a second step in flight reloads the page and loses the pending input criterion 13 protects.
  - Spec 7's matrix row "Back to sign in" holds no request in flight, so its tests cannot reach these paths.
- **Recommended change:** in spec 7, and D-10 with it:
  1. Give the session-ended state its own `session.kind` (for example `ended`, holding the earlier `accountId`). `sessionEnded` then only advances `sessionCheck` in that state.
  2. In the dialog variant, the unmount cleanup and `endLeftSession` never reload. Apply D-13 to `SignInPage.jsx:309` as well.
  3. While the dialog's sign-in or second step is in flight, defer visibility and cross-tab checks.
  4. Add a browser test: in the dialog, hold the second step's reply (`holdSecondStepBody`), press Back to sign in, let the sign-out confirm, then sign in as the same account. A `window` marker must survive, and the typed name must still be there.

  D-10 needs answers to points 1 and 3 before it is ruled.

### 3. The once-a-minute write leaves the "records no use" tests unable to fail, and quietly shortens the 24 hours (VER, ADV, EDGE)

- **Where:** spec 2, "Always" bullet 2 and matrix row "Throttle"; spec 4 matrix rows "Use" and "Not use", and its deliberate breakage "`countsAsUse` ignored for GETs"; `acceptance-trace.md` rows 8, 10, 11 and 18.
- **Evidence:**
  - Spec 2:28: `recordUse` "writes nothing when the stored last use is less than 60 seconds old".
  - Route tests sign in at the real clock and send their requests within seconds. So "last use unchanged" holds whether or not the router records use for a GET, a refused request or a sign-out. The deliberate breakage at spec 4:84 would pass every planned test.
  - The existing `signin-routes.test.ts:143–153` already has this shape: sign in, read three times, compare `last_used_at`.
  - The operations sweep signs in at `Date.now()` (`signin-store.test.ts:811`), so a `recordUse` fixture is throttled and shows no write (finding 10).
  - A use at t + 30 s is never written, so the session ends at t + 24 h, up to a minute before 24 hours after the last action. The boundary tests (trace rows 8 and 18) use a single use and cannot see this. CA-18 (`choicesA.md:17`) rules 24 hours.
- **Recommended change:**
  - In D-1 and D-2, state for Kevin's ruling: "Last use is recorded to the minute. A session may end up to 60 seconds before 24 hours after the latest action."
  - In spec 2, add the matrix row "uses at t and t + 30 s → refused at t + 24 h".
  - In spec 4, `session-use-routes.test.ts` sets `last_used_at` more than 60 seconds back (through `runInDurableObject`) before every "records" and every "does not record" assertion. Name that test against the breakage at line 84.

### 4. A copy of the current cookie survives both the password change and "Sign out everywhere else" (ADV, EDGE)

- **Where:** D-5 ("the current session kept"), D-7 ("except the one presented"); spec 3, "Always" bullet 2; spec 2, "Always" bullet 5.
- **Evidence:**
  - Both controls keep the presented token (`decisions.md:33, 44`). A copied cookie is the same token, so it is kept too.
  - A thief who also knows the password passes the counted check and can keep the session alive with `POST /session/use` until the 30-day limit.
  - These are the controls a person reaches for when they suspect a stolen session.
  - CA-47 (`choicesA.md:45`) already issues a new token at sign-in and after the second step. `writeSession` (`signInStore.ts:907–917`) replaces a presented session in one step.
- **Recommended change:** put this to Kevin as a change to D-5 and D-7:
  - "Both also replace the current session with a new token, keeping its `signed_in_at` and `expires_at`. The old hash is deleted with its details, and the reply sets the new session cookie. The person stays signed in (CA-16)."
  - Add matrix rows: the old cookie is refused afterwards, and the new one works.
  - If Kevin keeps today's design, record the limit in `SPEC.md` and `wording.md`, so the button is not presented as a way to recover from theft.

## Medium

### 5. A password change would inherit two-step verification's key and two-step refusals; no test runs without a key (EDGE, VER)

- **Where:** spec 3, "Always" bullet 1 ("no two-step or key precondition"), and its matrix; spec 4, "Always" bullet 3.
- **Evidence:**
  - The existing code is written as "any purpose but X":
    - `twoStepStore.ts:409` reads the key status for every purpose except `turn_off`;
    - `:421` refuses `two_step_off` for every purpose except `turn_on`;
    - `:422–423` applies `keyRefusal`;
    - `handlers.ts:173` passes the deployment key for every purpose except `turn_off`.
  - Adding a fourth purpose without rewriting all four lines refuses the change for most accounts. A two-step-off account fails loudly in any happy-path test.
  - The key case stays silent: the server tests' Worker always has `DEPLOYMENT_KEY` (`server-tests/vitest.config.mjs:24`), as do the browser servers and the smoke suite. A self-hosted installation without a key would lose password changes.
- **Recommended change:**
  - Spec 3 names the four lines to rewrite as explicit lists.
  - Add these matrix rows, in the store and on the route with `withKey(installed, null)` as `two-step-routes.test.ts:225` does:
    - "two-step off → change succeeds";
    - "no deployment key → change succeeds";
    - "key mismatch → change succeeds".

### 6. The new-password rules have no defined place before counting, and a wrong current password still hashes the new one (EDGE, ADV)

- **Where:** spec 4, "Always" bullet 3; D-5.
- **Evidence:**
  - "Equal to the email is `invalid_input`" (spec 4:30), but the Worker holds no email before `accountCheck`, whose answer is only `{ ticket, passwordHash }` (`twoStepStore.ts:134–138`).
  - If the rule is checked after counting, a repeated rule mistake raises the email's count towards a wait. The precedent is `acceptInvite`, which reads the email first (`handlers.ts:431–435`, per the EDGE lens; I did not reopen these lines).
  - D-5 says the Worker "verifies … then hashes" with no failure branch. `checkAccountPassword` (`handlers.ts:176–185`) returns `outcome: failure` and carries on, so a wrong password costs a second scrypt run. A second run that finds the queue full answers `signin_busy` instead of `account_password_wrong`.
- **Recommended change:**
  - Spec 4: read the account's email with the read-only profile read (retried once), and refuse `invalid_input` naming `newPassword` before `accountCheck`. `changePassword` re-checks in its step that the email is unchanged.
  - Skip `hashPassword` when the outcome is failure, and complete with `failure`.
  - Add tests: five equal-to-email refusals do not raise the count; a wrong current password makes one hash run.

### 7. `countsAsUse` defaults to true, and the use route would record twice (ADV, EDGE)

- **Where:** D-1; spec 4, "Always" bullet 2; D-8 (`POST /session/use`).
- **Evidence:**
  - Spec 4:29 says the flag "defaults to true". D-1's own reason for rejecting (b) (`decisions.md:9`) applies to it: a forgotten flag on a future background POST keeps sessions alive. AD-6 has open pages checking every 3 seconds.
  - The declaration flags are optional today (`shared/routes.ts:32, 38`).
  - The use route counts in the router and must also answer from the result, so as written it records use twice. It could also answer `{ signedIn: true }` after a use the router logged as failed, since a router failure "does not block".
- **Recommended change:**
  - Make `countsAsUse` required, with no default, on every non-GET `readsSessionCookie` declaration. `signin-declarations.test.ts` fails when it is absent, or when a GET sets it.
  - Declare `sessionUse` with `countsAsUse: false`. Its handler calls `recordUse` once and answers from it.

### 8. CA-19 is read more narrowly than ruled: in-app deliberate actions without a write do not count (ADV)

- **Where:** D-1; `SPEC.md` "Assumptions" ("Opening a dialog without changing anything is not use; opening a page is"); spec 7's "Use ping".
- **Evidence:**
  - CA-19 (`choicesA.md:18`) and the story (`epics.md:386`) count "opening a page, saving, uploading or any other deliberate action".
  - The app is one page: `main.jsx` keeps one `<App>`. Moving to another view, opening My account or later opening a project floor is not a page load and sends no ping, so someone reading and reviewing for a day is signed out mid-work.
  - The ping is also sent on a page load in a hidden tab (restored tabs, or a reload after another account's sign-in). The visibility check already treats hidden tabs as idle (`main.jsx:147`).
- **Recommended change:** put this to Kevin as a ruling on D-1:
  - Either the page also sends the use ping on deliberate view and dialog openings (throttled in the page, never on a timer, a visibility change or the cross-tab check);
  - or `SPEC.md` records that reading without acting counts as idle.
  - In either case the ping on opening is sent only while visible.

### 9. Session details: not every delete path is covered, the new table is outside the read-only sweep, and older sessions never gain a row (ADV, EDGE, VER)

- **Where:** D-3; spec 2, "Always" bullet 3 and its deliberate breakages.
- **Evidence:**
  - Sessions are deleted in four places:
    - the generic prune, `DELETE … WHERE rowid IN (…)`, which returns no `token_hash` (`signInStore.ts:447`);
    - `secondStep` (`:853`);
    - `writeSession`'s presented session (`:908`);
    - `endSessionByHash` (`:983`).
  - The new `endOtherSessions` and `changePassword` add two more.
  - Idle pruning needs `last_used_at <= now − IDLE`, which the generic `column <= now` loop cannot express.
  - Spec 2's only breakage is "details left behind by `endOtherSessions`". The privacy constraint in `SPEC.md:71` has no storage test for the raw `User-Agent`.
  - `SIGNIN_TABLES` (`signInStore.ts:91–99`) drives the "the session read writes nothing" test (`signin-store.test.ts:747–761`, per the EDGE lens), so `session_details` and `marker_floors` would be outside it.
  - `recordUse` on a session made before 1.6 has no row to update, so its "address of last use" stays unknown.
- **Recommended change:** in spec 2:
  - Make deletion structural. Use a foreign key with `ON DELETE CASCADE`, or an `AFTER DELETE` trigger on `sessions`, once a server test shows workerd enforces it. Otherwise route all six paths through one helper using `DELETE … RETURNING token_hash`, plus a bounded orphan sweep in `prune`.
  - Add one test per path, asserting that no orphaned details rows remain. Cover the presented-session sign-in, a second step, sign-out, the 30-day prune and the idle prune.
  - Add a storage check that the test's `User-Agent` string is in no table.
  - Add both new tables to `SIGNIN_TABLES`.
  - `recordUse` upserts the details row (device null), and only in the step that found the session live.

### 10. Four operation sweeps pin the operations list, not two, and the sessions sweep cannot see the new writers (VER, EDGE)

- **Where:** `brownfield.md` lines 30–31; spec 2 task "pinned operation and session-writer lists"; spec 3 task ("only those lines") and "Done".
- **Evidence:**
  - `instance.ops.keys()` is pinned in four test files:
    - `setup-store.test.ts:607`;
    - `signin-store.test.ts:812`;
    - `invitation-store.test.ts:707`;
    - `two-step-store.test.ts:975`.
  - `brownfield.md` lists only the first two.
  - The sessions sweep signs in at `Date.now()` (`signin-store.test.ts:811`), so `recordUse` is throttled. `endOtherSessions` and `changePassword` with a single session change nothing, and the sweep compares only `sessions`.
- **Recommended change:**
  - List all four sweeps in `brownfield.md` and in specs 2 and 3, and say that each new operation needs a succeeding fixture in each.
  - Give `recordUse` a fixture that first ages `last_used_at`. Give `endOtherSessions` and `changePassword` fixtures that first create a second session.
  - Snapshot `session_details` too.

### 11. The marker floor: the fresh marker can sit below its own floor; the floor is read outside the deciding step; one breakage cannot be observed (ADV, EDGE, VER)

- **Where:** D-6; spec 3, "Always" bullets 2 and 4, matrix row "Markers", breakage "the floor not checked in `countingInputs`".
- **Evidence:**
  - The floor is "the deciding time" (spec 3:29), but `makeMarker` derives the expiry from the `now` it is given (`marker.ts:58`).
  - `complete` signs with the entry `now` (`signInStore.ts:710`); `secondStep` signs with `decideAt` (`:867`). Spec 1's tests run a deciding clock ahead of `now`, so copying `complete` leaves the changing browser's fresh marker below the floor.
  - `countingInputs` is documented as storage-free (`signInStore.ts:486–497`, per the EDGE lens), and `accountCheck` calls it before its synchronous step (`twoStepStore.ts:410`). A floor read there races a change.
  - `countingInputs` is used only by `accountCheck`, which needs a live session, while the matrix's B2 sessions are ended by the change. So the breakage spec 3 lists cannot be observed.
- **Recommended change:**
  - Sign the fresh marker with the same deciding time that is written as the floor.
  - Compare the floor inside the deciding step (after `attempt`'s last await; inside `accountCheck`'s `transactionSync`), keeping `countingInputs` storage-free.
  - Add a matrix row: the changing session presents its pre-change marker on an `accountCheck` while the email is in a wait, and the answer is `signin_wait`.

### 12. The address shown is the raw header text, which a client can choose when self-hosted (ADV, EDGE, VER)

- **Where:** D-4 "Address"; spec 4, "Always" bullet 5; `deferred-intake.md` (the missing row).
- **Evidence:**
  - D-4 stores `CF-Connecting-IP` "as received, trimmed … only if it parses".
  - `clientAddress.ts:4–6`: self-hosted, the header is read if present until stories 2.21 and 2.22. `ipv6Groups` drops a zone suffix before parsing (`:24–26`, per the ADV and EDGE lenses), so arbitrary text after `%` passes and is stored.
  - `deferred-work.md` lines 52–54 record the spoofing for counting. The intake does not carry it to display, although row 3's source entry points to it.
- **Recommended change:**
  - Store the canonical text rebuilt from the parsed value (IPv4 digits; IPv6 from `ipv6Groups`, zone dropped, lower case).
  - Add an intake row for lines 52–54. Self-hosted addresses are spoofable until stories 2.21 and 2.22; either show them as "Address not known" until then, or state the limit in D-4 for Kevin.

### 13. A tab still showing account A can rename or sign out account B (ADV)

- **Where:** D-8 (`account/name`, `account/password`, `account/sessions/sign-out-others` take no account); D-11; CA-20.
- **Evidence:**
  - The account is found from the cookie alone.
  - D-11 admits a tab can show the other account (`decisions.md:74`). Story 1.5 left the same cross-tab residue (intake row 20).
  - Tab 2 shows A's My account with an unsaved name, tab 1 signs in as B, and Save in tab 2 makes A's typed name B's name. That breaks criterion 14's "neither shown to it nor sent", and "Sign out everywhere else" signs out B's devices from a page B never saw.
- **Recommended change:**
  - Each account-changing route takes the `accountId` the page shows. The object refuses `account_changed` (409, with a `wording.md` line asking for a reload) in the same synchronous step when it differs.
  - Add a spec 4 matrix row and a spec 8 two-tab test.

### 14. A deliberate sign-out in one tab leaves the input in another tab, which can write it back (ADV, EDGE)

- **Where:** D-10, D-11, D-14 "Removal"; spec 8, "Always" bullet 3.
- **Evidence:**
  - Tab 1 removes the entry and signs out. Tab 2 gets `session-changed`, finds the session ended and opens the in-place dialog with the app and the name still mounted (D-10).
  - Its name is still in memory and written on each change (spec 8:27), and D-10 "persists the earlier account's pending input" when another account signs in.
  - CA-48 (`choicesA.md:46`) requires removal "from the browser". Criterion 16's storage check passes only in one tab.
- **Recommended change:**
  - D-11 posts a distinct kind for a deliberate sign-out, with no account data. On it, other tabs show the full sign-in page and drop that account's pending input from memory.
  - D-14: input is never re-persisted for an account whose entry a deliberate sign-out removed.
  - Add a spec 8 two-tab test, with a storage check after each step.

### 15. D-11's message can loop between tabs, can race an in-flight sign-in, and claims a benefit it cannot give (ADV, EDGE, VER)

- **Where:** D-11; spec 7, "Always" bullet 6 and matrix row "Cross-tab".
- **Evidence:**
  - D-11 posts after "a session found ended" (`decisions.md:72`). A tab that receives the message checks, finds the session ended, and posts again.
  - Several channel objects in one tab, from StrictMode's double effects, can deliver a tab's own message to itself.
  - A broadcast-started check that finds a new session unmounts another tab's `SignInPage` mid second step, and its cleanup signs the browser out (`SignInPage.jsx:137–146`), ending the new session.
  - The claimed benefit, "other tabs show 'sign in again' promptly after a password change" (`decisions.md:73`), cannot happen: tabs of one browser share the kept session, and the ended sessions are in other browsers.
  - Spec 7's only test asserts that tab 2 shows the dialog, which passes during a loop.
- **Recommended change:**
  - Post only for a change this tab made, or for its own first move into the ended state, never in reaction to a message.
  - Use one module-level channel per tab.
  - Defer a broadcast-started check while this tab's sign-in or second step is in flight.
  - Delete the false benefit from D-11.
  - Add a test: three tabs, one sign-out, at most one session read per tab within 2 seconds.

### 16. Several of the session-ended dialog's transitions are undefined (EDGE)

- **Where:** D-10; spec 7, "Triggers", "Always" and matrix.
- **Evidence (the EDGE lens's references; I checked the first two against the code):**
  - A request sent with the old cookie answers `not_signed_in` after this browser has already signed in again elsewhere (`writeSession` ends the presented session, `signInStore.ts:908`). The dialog asks a signed-in person for a password, and signing in ends the new session.
  - The dialog is open and a visibility or cross-tab check finds a live session. The listener runs only for `signedIn` and `signedOut` (`main.jsx:141`), so nothing closes the dialog.
  - The dialog's sign-in succeeds but the follow-up read answers unknown. `onSignedIn` applies it (`main.jsx:189`), and `SignInUnknown` replaces the app and its input.
  - My account's own load was refused. After a same-account sign-in it stays on loading (`MyAccount.jsx:240–249`).
  - `SignInPage` is a lazy chunk (`main.jsx:16`). If it cannot load, the only offer is "Reload" (the page-load boundary), which loses the input.
  - Reusing the prop name `onSessionEnded` for "session lost" wires it to `sessionEnded`'s reload.
  - A refused ping on a fresh load opens the dialog over an empty app.
- **Recommended change:** in spec 7, cover each case:
  - A `not_signed_in` reply runs a session read before opening the dialog: same account stays, another account reloads, and only signed out opens the dialog.
  - A check that finds the same account closes the dialog; another account persists the input and reloads.
  - An unknown read after a dialog sign-in keeps the dialog open with "Sign-in cannot be checked" and Try again.
  - My account re-runs its load after a same-account sign-in.
  - `SignInPage` is preloaded once the app opens, and a failed load retries the import.
  - The new callback gets a new name.
  - A refused ping with no in-page state shows the full sign-in page.

  Add a matrix row for each, and the missing lines to `wording.md`.

### 17. Other forms send a `not_signed_in` refusal to the deliberate sign-out callback (VER)

- **Where:** spec 7, task "`onSessionEnded` on a `not_signed_in` refusal" and matrix (Save name only).
- **Evidence:** `onSignedOut` is also called on refusals in four places, and both dialogs share it (`AccountMenu.jsx:149–150`, per the VER lens):
  - `MyAccount.jsx:75` (fresh codes);
  - `MyAccount.jsx:135` (turn off);
  - `TwoStepSetup.jsx:258` (set-up, passed in at `MyAccount.jsx:335`);
  - spec 6's new password and sign-out-others forms.
- **Recommended change:**
  - List every call site in spec 7's tasks and in `brownfield.md`.
  - In `session-in-place.spec.mjs`, add one case per form: end the session through the API, submit the form, and check the dialog opens with My account still mounted.

### 18. The session-ended dialog does not hide My account, which is rendered outside the app's tree (ADV, EDGE)

- **Where:** spec 7, "Intent" ("`<App>` stays mounted, inert, under a modal dialog") and "Always" bullet 4 (stacked dialogs).
- **Evidence:**
  - My account and the invite panel are portals to `document.body` (`MyAccount.jsx:352`, `InvitePanel.jsx:193`), so `inert` on `<App>` does not reach them.
  - No backdrop opacity is specified. The email, the session addresses and the typed input stay readable on an unattended screen after the idle limit, which is the case the idle limit exists for.
  - My account's capture-phase key handler pulls focus to its own first control when focus leaves it (`MyAccount.jsx:257–283`, per the EDGE lens).
- **Recommended change:**
  - The backdrop is opaque.
  - `inert` and `aria-hidden` are set on every sibling of the dialog under `document.body`, portals included.
  - A dialog stack lets only the top dialog's key handler act.
  - Add a test: Tab and Shift+Tab stay in the dialog, and no My account text is visible behind it.

### 19. Pending input: memory, the 7-day removal, the dialog's Sign out, and tests that cannot tell right from wrong (ADV, EDGE, VER)

- **Where:** D-14; spec 8, "Always" and matrix; `acceptance-trace.md` rows 16 and 17.
- **Evidence:**
  - **Memory.** Closing My account unmounts it (`AccountMenu.jsx:70` sets it to null). When `localStorage` throws, the unsaved name is lost on close, contrary to "the page working without it".
  - **Seven days.** D-14 removes old entries only "on every page load". CA-48 exists because "on a shared device it would stay readable", and an entry stays for weeks if nobody opens the app. The test loads a page, so it cannot tell the two readings apart.
  - **Where the purge runs.** If it lives in `App.jsx`, it runs only when someone is signed in (`main.jsx:72`).
  - **Test resolution.** Seeds at 7 days plus 1 minute and at 6 days pass for any limit in between.
  - **Malformed entries.** Entries with a future `changedAt` are never purged.
  - **The dialog's Sign out** must also warn and remove (spec 8 Approach), but no test exercises it.
  - **The sign-out test** asserts "no `site-survey-design:pending:` key". That fails a correct build while another account's entry is present, and passes one that deletes other accounts' entries.
- **Recommended change:**
  - Hold the pending value in memory above My account and mirror it to storage.
  - Put the 7-day reading to Kevin: at the next page load only, or also by a timer while a page is open.
  - Run the purge on every load, signed out included, across all keys, removing malformed and future entries, and re-check the age before each offer.
  - Pin the limit at exactly 604 800 000 ms in `tests/pending-input.test.mjs`. The browser test seeds another account's old entry and loads the sign-in page.
  - Add a test of the dialog's Sign out with warning and removal.
  - Assert no key for the signing-out account, and that another account's seeded entry is kept.

### 20. Nothing checks that every session-making route passes the device, address and place (VER)

- **Where:** spec 4, "Always" bullet 5; spec 4 matrix (place for a password sign-in only); `acceptance-trace.md` row 5.
- **Evidence:**
  - `wording.md` makes "Unknown device" and "Address not known" valid displays, and spec 6's test asserts only that "an address" is shown.
  - The Worker could pass the client details only on the password sign-in and leave out the second step, the accepted invitation, or `recordUse`'s update, and every planned test passes.
- **Recommended change:** in `account-routes.test.ts`:
  - For each of the three session-making routes, send a known `User-Agent`, an address and `cf`, and assert the exact label, address and place listed.
  - Then send one counted request (after aging `last_used_at`) from a different address and place, and assert both are updated.

### 21. The hash-queue breakage and the race after counting have no test that would fail (VER)

- **Where:** spec 4, "Always" bullet 3; matrix row "Password, busy"; breakage "the new hash made outside the queue"; `deferred-intake.md` row 6 ("a race after counting answers it too").
- **Evidence:** the only queue test fills the queue before the request, so the request is refused before counting. A second hash that skips `hashQueue`, or a busy second hash that becomes a 500, passes every planned test.
- **Recommended change:**
  - Assert two runs per change through `hashQueue.stats()` or a spy.
  - Add a test that lets the verify run, then fills the queue (`holdHashSlot` from `signin-helpers.ts` plus 20 waiting) before the second hash. It must answer `signin_busy` with the count raised, the password unchanged and the ticket consumed.

### 22. Spec 1's matrix and acceptance leave out four operations, and nothing tests the installation object's clock wiring (EDGE, VER)

- **Where:** spec 1, matrix and acceptance ("the four operations"); D-15.
- **Evidence:**
  - Spec 1's Code Map names `startTwoStep` (460) and `turnOffTwoStep` (551). Its matrix (lines 34–39) and acceptance ("the four operations", line 57) do not, and neither names `SignInStore.complete`.
  - `consumeTicket` runs in its own transaction with the entry `now` (`twoStepStore.ts:335–349`). `startTwoStep`, `turnOffTwoStep` and `renewRecoveryCodes` then decide in a second step with that same `now` (EDGE lens: `:472–474`, `:553–555`, `:584–586`).
  - `SignInStore.complete` awaits before its step (`signInStore.ts:655–680`).
  - None of these has a matrix row.
  - Every row injects the clock at store level. If `Installation.ts` does not pass `() => Date.now()`, the store's default keeps the entry time in production, and every test passes. The existing pattern is `Installation.ts:139–147`, tested by `second-step-round1.test.ts:298–330`.
- **Recommended change:**
  - Name one deciding reading, taken before `consumeTicket` and used in both steps.
  - Add `startTwoStep`, `turnOffTwoStep`, `renewRecoveryCodes` and `complete` to the matrix.
  - Add operation-level "the real clock" tests through `instance.ops`, like `second-step-round1.test.ts`'s.

### 23. Spec 5 cannot be built beside spec 4: the browser servers use fixed ports (ADV)

- **Where:** `SPEC.md` "Always" bullet 2; `stories.yaml` spec 5; spec 5's note; `brownfield.md` "Shared files and their order".
- **Evidence:**
  - Both specs run `npm run test:browser`. `playwright.config.mjs` fixes ports 8791–8796 (lines 29–30) with `reuseExistingServer: false` (line 113).
  - A worktree does not separate ports, and `SPEC.md` forbids changing the config.
  - Two builds at once on the workstation fail at server start, or one attaches to the other's servers.
- **Recommended change:** "Spec 5 is built alone, never at the same time as another spec on the same machine, at any point before spec 7." Remove the worktree permission from all four places.

### 24. Spec 7 is too large for one build session (ADV)

- **Where:** spec 7 (the whole file); `stories.yaml` spec 7.
- **Evidence:**
  - Spec 7 holds:
    - a new session state in `main.jsx`;
    - a dialog variant of the page whose sign-out paths took five review rounds;
    - stacked-dialog focus;
    - the use ping and `BroadcastChannel`;
    - three existing tests rewritten;
    - a new 10-row browser spec.
  - That is 8 source files and 4 test files (spec 7:69–71), before findings 2 and 14 to 18 add to it.
- **Recommended change:**
  - Split it:
    - 7a, "Session-ended state and dialog variant": criteria 12 and 13, the three existing tests, finding 2;
    - 7b, "Use ping and cross-tab message": criterion 11, intake row 20, findings 8 and 15.
  - Spec 8 depends on both.
  - Update `brownfield.md`'s file order and `acceptance-trace.md`'s owners.

## Low

### 25. `sessionsEnded` would count dead rows (EDGE)

Expired or idle rows stay until a prune: pruning runs only in attempts, completions and second steps (`signInStore.ts:436`). "Signed out of 3 other sessions" could follow a list that showed one.

**Recommended change:** in specs 2 and 3, count only rows live at the deciding time, and delete the rest anyway.

### 26. A sign-in already counted completes just after "Sign out everywhere else" (EDGE)

`endOtherSessions` deletes sessions and `signin_pending` rows, but not `signin_tickets`. `complete` does not check for a session end. The window is bounded by the ticket's 5 minutes (`shared/signin.ts:40`).

**Recommended change:** in spec 2, also delete the account's `signin_tickets`, and add a matrix row.

### 27. Two password changes at once, and a change with no answer (EDGE)

- **Two at once.** A double submit or two tabs: the second ticket's `hash_identity` no longer matches, so the correct password is answered "not correct" and the count stays raised (`twoStepStore.ts:365–373`).
- **No answer.** A change that completed but did not answer within `PASSWORD_TIMEOUT_MS` shows a generic refusal (`twoStepClient.js:26, 245–248`, per the EDGE lens). The person then retries with the old password.

**Recommended change:**
- Spec 3: a distinct refusal when the hash changed since the check, with no count raised.
- Spec 6: a no-answer row ("The change may have been made…"), with its line in `wording.md`.

### 28. "Address of last use" never shows a thief who only reads (ADV)

Address and place are updated only by recorded use, and GETs never record (D-1), so a copied cookie used only to read leaves the owner's sign-in details on the row. UX 17.3 promises a "place of last use".

**Recommended change:** state in D-4 and `SPEC.md` that the list shows where the session last acted, not where it was last seen. Kevin rules on that limit; story 1.14's activity log is where reads by address would be recorded.

### 29. Place validation and list order (EDGE)

- **Place.** `cf.country` can be `XX`, `T1` or malformed, and `Intl.DisplayNames(...).of()` throws a `RangeError` on invalid input (platform behaviour, not read in this repo), so the list could fail to render.
- **Order.** Sessions signed in within the same millisecond tie on `last_used_at` (`signInStore.ts:913–914`).

**Recommended change:**
- Accept a country only as `/^[A-Z]{2}$/`, excluding `XX` and `T1`.
- Wrap `of()` in try/catch.
- Show nothing for a city without a country.
- Order by `last_used_at DESC, signed_in_at DESC, token_hash`.

### 30. D-12's remedy does not exist in that browser (ADV, EDGE)

D-12 says the unconfirmed session is seen "as 'This device'" and can be ended there (`decisions.md:77`). But that tab shows the sign-in form, so My account cannot be reached, and the next sign-in replaces the presented session (`signInStore.ts:908`).

**Recommended change:** reword D-12: the session is listed on the person's other devices, and ended by "Sign out everywhere else" there.

### 31. Standing rule 1 (a base version for edits) is not addressed for the name (ADV)

`epics.md:133`: no story adds an edit without a base version. `account/name` takes `{ name }` alone, and UX S-30 later gives an administrator a rename.

**Recommended change:** `SPEC.md` "Constraints" states either that rule 1 covers project records only (Kevin confirms), or that the input gains `currentName` with an `account_name_changed` refusal.

### 32. Local runs do supply `request.cf`, with a place (VER)

Miniflare fetches `cf.json` from `workers.cloudflare.com` (`node_modules/miniflare/dist/src/index.js:152328`), or falls back to a stand-in with city "Austin" (`:152335`). Spec 9's premise that "local runs and server tests set `request.cf` themselves", and part of D-16's case for the run, are therefore wrong.

**Recommended change:**
- Correct spec 9 and D-16.
- Optionally assert, unmocked, that `account.spec.mjs` shows a place line.
- Note that local state and traces may hold the developer's city.

### 33. The fresh-codes file test cannot tell the two emails apart (VER)

In a normal run the reply's email and the state read's email belong to the same account, so spec 6's breakage "the file taking the state read's email" (line 87) passes.

**Recommended change:** route the reply to return another test account's email, and assert that the file names it.

### 34. Two displays are not observed (VER)

- **"Address not known".** Browser servers always set an address, and the place row uses a mocked read with an address, so nothing renders a null address.
- **"Without a reload".** Criterion 2 asks that the new name appear without a reload; a reload or a remount would also show it.

**Recommended change:**
- Add the null address to `account-page-text.test.ts`.
- Set a `window` marker before Save, and assert after Save that it survives and that My account stays open.

### 35. Two of spec 5's items have no workable test (VER)

- **Item (7).** It aims at a window inside a single frame ("between `applySession` and React's commit"), which a browser test cannot target.
- **Intake row 28.** Its first half ("`endLeftSession` calls `onSessionEnded` when confirmed") has no matrix row.

**Recommended change:**
- Reframe (7) as a visibility read held across the menu's confirmed sign-out.
- Add a row for `endLeftSession`.

### 36. Spec 9 names no failing-first test (VER)

Story 1.5's acceptance script has `tests/acceptance-two-step.test.mjs`. Spec 9 names no test for `sessions.mjs`'s record builder.

**Recommended change:** add `tests/acceptance-sessions.test.mjs`, written first, proving that the record keeps outcomes and the country code only.

### 37. The intake misses three entries (VER)

These `deferred-work.md` entries are not in the intake:

- **Lines 52–54:** the spoofable self-hosted address (finding 12).
- **Lines 148–150:** installations on one host name share cookies. Likely not applicable, but it falls under the intake's own rule.
- **Lines 4–9:** retrying writes after a bare reset. `SPEC.md:72` now retries `recordUse`, which is a write.

**Recommended change:** add each with a verdict.

### 38. `brownfield.md`'s borrowed line numbers are wrong, and one pinned test is missing (ADV, EDGE, VER)

- **Buttons.** The `aria-disabled` buttons are at:
  - `MyAccount.jsx` 94 and 96 (fresh codes), and 153 and 156 (turn off);
  - `TwoStepSetup.jsx` 351–352 and 368–369.

  `brownfield.md` line 19 has 92, 149, 333 and 350, which point at a code field, a form and a branch head. All checked by me.
- **`onSignedOut`.** The load path calls it at `MyAccount.jsx:244`, not 243 (`brownfield.md` line 18).
- **Missing pinned test.** `two-step-page-text.test.ts:152–153` pins `codesOutcome(200, { recoveryCodes })`, which D-9 changes, and it is not listed.

**Recommended change:** correct the numbers, delete the "taken from story 1.5's review" exception (`brownfield.md` line 46), and add the test to spec 4's list.

### 39. Smaller pending-input points (EDGE)

- **Two tabs of one account.** Saving in tab A deletes the single per-account entry while tab B holds another unsaved value.
- **Two prompts.** After a same-account sign-in in place, the notice and My account's "Not saved yet" both prompt for the same change.

**Recommended change:**
- Compare and delete (remove only an entry equal to this tab's value), and listen to the `storage` event.
- Show the notice only when no mounted view already shows the value.

### 40. The router's use-failure path and its retry have no test (VER)

Spec 4, "Always" bullet 2 (line 29): `recordUse` is retried once after a bare reset, and its failure "is logged without values and does not block the request". No matrix row, acceptance criterion or breakage in any spec tests either the log or the retry.

**Recommended change:** add a test using the existing `installationFor(name, wrap)` helper (`server-tests/signin-helpers.ts:40–60`, per the VER lens). Make the use call throw, then:
- the handler still answers normally;
- one log line is written, with no cookie, address or `User-Agent` in it;
- after a bare reset, exactly one call is retried.

## Intake: taken rows

From the VER lens's per-row check of the 24 "taken" rows against the spec file each names (I did not reopen its line citations). Row 9's two parts are counted separately, giving 25 entries:
- **Covered (12):** rows 1, 8 (c), 9 (1), 17, 19 and 22 to 27, and 29 (a recorded condition).
- **Covered only if run:** row 11, if D-16 is ruled as recommended and Kevin approves spec 9.
- **Partly covered (12):**

| Row | Gap | Finding |
|---|---|---|
| 2 | the `countingInputs` breakage has no catching row | 11 |
| 3 | "Address not known" never shown | 34 |
| 4 | the throttle hides the route-level "not use" rows | 3 |
| 6 | no test of the second hash or the race after counting | 21 |
| 7 | no test of the dialog's Sign out warning | 19 |
| 9 (2) | no row excludes a session past 30 days from the list | add to spec 2's "List" row |
| 18 | the two emails never differ | 33 |
| 20 | no bound on session reads | 15 |
| 21 | no row sets up the unconfirmed sign-out itself | recorded as a known limit; acceptable |
| 28 | `endLeftSession`'s `onSessionEnded` untested; item (7) untargetable | 35 |
| 30 | missing operations and the wiring | 22 |
| 32 | the menu's load-failure text (`AccountMenu.jsx:17`) has no row in spec 6 | add a row |

## The proposed decisions

When the lenses disagree, the "Lenses" column shows each lens's view.

| D | Verdict | Reason | Lenses |
|---|---|---|---|
| D-1 | Differently | Make `countsAsUse` required (7). The use route answers from its own single `recordUse` (7). State the minute's tolerance for a ruling (3). Ping only from a visible page; rule on counting in-app openings (8). | ADV, EDGE differently; VER as recommended with test conditions |
| D-2 | As recommended, with 3 | The single SQL condition is right. The idle prune needs its own statement (9). Which tests break: see "D-2: the existing tests" below. | all as recommended |
| D-3 | Differently | Keep the side table, but make deletion structural or route all six paths through one helper. Add the tables to `SIGNIN_TABLES`. Upsert on use (9). | ADV, EDGE differently; VER as recommended with tests |
| D-4 | Differently | Store a canonical address, and decide how a self-hosted address is shown (12). Validate the country (29). State "last acted, not last seen" (28). | ADV, EDGE differently; VER as recommended |
| D-5 | Needs answers first | How the purpose is stored on existing installations (1). Where the email rule runs, before counting (6). Whether the current token is replaced (4). The explicit purpose lists (5). | EDGE needs answers; ADV differently; VER as recommended with tests |
| D-6 | As recommended, with 11 | Sign the fresh marker at the floor's time, and compare inside the deciding step. | all as recommended |
| D-7 | Differently | Replace the current token (4). Bind the request to the page's account (13). Also delete sign-in tickets, and count only live rows (25, 26). | ADV, EDGE differently; VER as recommended |
| D-8 | Differently | Add `accountId` to the account-changing inputs, with an `account_changed` refusal (13). Address standing rule 1 for the name (31). | ADV differently; EDGE, VER as recommended |
| D-9 | As recommended | Exact. Test it with differing emails (33). | all as recommended |
| D-10 | Needs answers first | What `session.kind` the ended state has, and what `sessionEnded` does in it (2). What closes the dialog when a check finds a live session (16). An opaque backdrop and inert portals (18). | EDGE needs answers; ADV, VER differently |
| D-11 | Differently | Post only on this tab's own changes, with a distinct kind for a deliberate sign-out. One channel per tab. Defer checks during an in-flight sign-in. Drop the false benefit (14, 15). | all differently |
| D-12 | As recommended, reworded | Correct the "This device" remedy (30). | all as recommended |
| D-13 | Differently | Narrow `endLeftSession`'s reload (`SignInPage.jsx:309`) and the unmount cleanup too, together with D-10's ended state (2). | EDGE differently; ADV, VER as recommended with conditions |
| D-14 | Needs an answer first | The 7-day reading of CA-48 (19). Then: a memory holder, a purge on every load for all keys, a per-account sign-out check, other tabs on a deliberate sign-out (14, 19, 39). | ADV needs an answer; EDGE differently; VER as recommended with tests |
| D-15 | As recommended, extended | Add `startTwoStep`, `turnOffTwoStep`, `renewRecoveryCodes` and `complete`, one named reading, and wiring tests (22). | all as recommended |
| D-16 | As recommended, premise corrected | Local runs do supply `cf` (32). The run's remaining value is Cloudflare's real values and intake row 11. | all as recommended |
| D-17 | As recommended | `wording.md` needs lines for findings 13, 16 and 27. | all as recommended |
| D-18 | As recommended | What story 1.5's D-1 promised; matches S-29. | all as recommended |

### D-2: the existing tests

`brownfield.md` line 32 leaves open which server tests find a session live more than 24 hours after its last use. The VER lens read them (I did not reopen these):

- **Breaks on the limit itself:** only `signin-store.test.ts:705–711` ("is signed in just before 30 days after sign-in and not at 30 days"), as `brownfield.md` says.
- **Checked as not broken:**
  - `invitation-store.test.ts`: T0 sessions are used at most up to T0 + 2 s; line 321 uses a fresh session; the accept at T0 + 1 day (line 391) runs no session prune.
  - `second-step-store.test.ts`, `second-step-round1.test.ts:299–330` and `two-step-store.test.ts`: seconds after sign-in, or `Date.now()`.
  - `signin-store.test.ts` 671–685 and 747–761, `signin-routes.test.ts:155–174`, and the browser tests (fresh servers per run).
- **Must change for other reasons:** the four operation sweeps (finding 10) and `two-step-routes.test.ts:430` (the fresh-codes reply).
- **Caveat:** if idle pruning is added to `acceptInvitation` or `writeSession`, `invitation-store.test.ts:421–431` breaks. Spec 2 should say where the idle prune runs.

## Security and privacy

- **What the list reveals, and to whom.** The list shows only the signed-in account's own sessions: device label, last use, address and place, with no hash or token (D-8). Anyone holding an open session sees the addresses and places of every other device of that account. The address is the raw header and is spoofable when self-hosted (finding 12). It shows where a session last acted, not where it was last seen (finding 28).
- **What is stored.** The device label, address, city and country per session go in `session_details` until the session ends. Finding 9 shows how that "until" can fail. The unsaved name goes in `localStorage` for up to 7 days, readable on a shared machine (finding 19 on the 7-day reading, finding 14 on another tab). No password or code is proposed for storage.
- **What a stolen open session can do without the password:**
  - rename the account;
  - sign out every other device, the owner's included;
  - read the account's other sessions' addresses;
  - keep itself alive with the use ping until the 30-day limit.

  Only the password change needs the current password, and that check is counted. A copied cookie survives both recovery controls (finding 4). A tab showing one account can act as another (finding 13). The session-ended dialog leaves My account readable (finding 18).
- **Secrets in files, logs and storage.** No path in the plan writes a secret. Two points are untested:
  - the raw `User-Agent` never reaching a table (finding 9);
  - the router's "logged without values" use failure (finding 40).

## Spec size and order

- The order 1 → 2 → 3 → 4 → 6 → 7 → 8 holds against the files: each shared file has one writer at a time, as `brownfield.md` lists.
- **Spec 5** cannot run beside spec 4 on one machine (finding 23).
- **Spec 7** should be split (finding 24).
- **Specs 2 and 3** grow with findings 9, 10 and 11, but each stays server-only and fits one session.
- **Spec 3's Code Map** names `twoStepStore.ts` and possibly a new `accountStore.ts`. Spec 1 must finish first because it also edits `twoStepStore.ts`, which the stated order already ensures.
- **File owners if finding 1 is taken.** A new ticket table goes in spec 3's files only.
- **Tests and done.** Specs 1 to 8 each name new test files to write first and seen failing, deliberate breakages, verification commands and a "Done looks like". Each has a place for the proving test's title after every acceptance criterion. The weak points are breakages no planned test would catch:
  - spec 4's `countsAsUse` and queue breakages (findings 3, 21);
  - spec 3's `countingInputs` breakage (finding 11);
  - spec 6's fresh-codes breakage (finding 33).

  Spec 9 names no test (finding 36).

## Coverage of the story's criteria

Each of the 19 criteria has one owner. Where the named evidence would not fail on a wrong build, the fixes are:

| Criterion | Fix |
|---|---|
| 10 and 11 | the throttle (finding 3) |
| 5 | details on every route (finding 20) |
| 13 | the dialog's reload paths (finding 2) |
| 14 | the cross-tab case (finding 13) |
| 16 | the other tab, and the dialog's Sign out (findings 14 and 19) |
| 17 | resolution and placement (finding 19) |
| 2 | "without a reload" (finding 34) |

The standing rules:

- Rule 9's evidence depends on finding 10's sweeps.
- Rule 13 is covered.
- Rule 1 is not addressed (finding 31).

## What I did not read or could not check

**Read by me:**

- **In full:** `SPEC.md`, `decisions.md`, `acceptance-trace.md`, `stories.yaml`, `brownfield.md`, `deferred-intake.md`, and specs 2 (lines 24–83), 3 and 4 (lines 24–93).
- **In the code, directly:** the cited ranges of:
  - `twoStepStore.ts` (90–139, 330–429);
  - `signInStore.ts` (430–454, and the `DELETE FROM sessions` lines);
  - `main.jsx` (95–194);
  - `SignInPage.jsx` (130–314);
  - `handlers.ts` (160–187);
  - `shared/routes.ts` (24–41);
  - `signin-routes.test.ts` (135–159);
  - `playwright.config.mjs`, `vitest.config.mjs` and Miniflare's `cf` code (by search);
  - the `aria-disabled` and `onSignedOut` lines of `MyAccount.jsx` and `TwoStepSetup.jsx`, the portals, and the four `ops.keys()` sweeps.
- **Specs I read myself:** specs 1 (lines 18–67), 3 (in full), 5 (lines 18–71), 7 (in full) and 8 (lines 18–77).
- **More code, directly:** `clientAddress.ts` (1–30); the `hashIdentity` and `sessionMarker` lines of `signInStore.ts` (680, 710, 820, 867); `MyAccount.jsx:244`; `main.jsx:72`.
- **In the planning documents:** story 1.6 in `epics.md`, and CA-16 to CA-20, CA-47 and CA-48.

**Read only by the lenses (taken on their report; not every line reopened):** where a finding cites these, it says "per the … lens".

- `wording.md`;
- specs 6 and 9;
- `.memlog.md` was read by none of the three;
- the rest of `MyAccount.jsx`, `TwoStepSetup.jsx`, `AccountMenu.jsx`, `twoStepClient.js`, `signInClient.js`, `clientAddress.ts`, `marker.ts` and `smoke.mjs` (in part);
- the browser test bodies (in part);
- `deferred-work.md` (in full, by the VER lens);
- FR-67, UX 17.3 and AD-12 (by the ADV lens);
- story 1.5's commits a6f74c8 and 7c578cb (by the EDGE lens; 525c65b's diff was not opened).

**Not checked by running:**

- whether workerd enforces SQLite foreign keys or triggers (finding 9);
- how `Intl.DisplayNames` behaves on invalid codes (finding 29);
- `BroadcastChannel`'s delivery to channels in the same tab (finding 15);
- whether the `ipv6Groups` zone handling passes arbitrary text (finding 12; the ADV and EDGE lenses read it, I did not).

No test suite was run, and no Wrangler or Cloudflare call was made. I did not check the UX canvas screens.
