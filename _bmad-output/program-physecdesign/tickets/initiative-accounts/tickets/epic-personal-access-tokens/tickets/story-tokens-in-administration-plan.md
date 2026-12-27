---
ticket: 12
title: 'Story 1.19, spec 12: Tokens in Administration'
type: 'feature'
created: '2026-12-19'
status: 'done'
route: 'dispatch'
baseline_revision: '2eb16e5'
story_key: '1-19-personal-access-tokens-for-agents'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/wording.md'
---

> **Touches access (an administrator ends another person's token); no secret. Build with an Opus implementer (D-1). Owns criteria 21; supports 8, 29.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 11.

## Intent

**Problem:** An administrator cannot see or end a person's tokens.

**Approach:** A section in the user's detail and one column in Users, from the reads of build 4b. Builds to D-3's sentence and D-21.

## Boundaries & Constraints

**Rules of the story (every build):**
- No token, token secret, password, key or cookie value in any file, log, test name, failure output, commit or message. Tests generate their values and compare them with `includes`, never with a matcher that prints them.
- A token is stored only as its SHA-256 hash, never in clear, and never sent to the installation object.
- Any screen: theme tokens and shared classes and components (standing rules 16 and 17, `site-studio/AGENTS.md`). Shared components carry generic mechanics only and hold no business state; the page owns content, values, errors, busy and focus.
- No Wrangler or Cloudflare call without the product owner's go-ahead.
- Targeted local checks only, never the whole browser suite.
- An `opus` implementer; review subagents on `opus` at medium effort (the product owner's explicit instruction, D-1). The report says which model and effort each review ran on.
- Commit hooks are never skipped. In repository files write "the product owner", never a name.

**Always:**
- The section sits between Sessions and Password, or before Account where Sessions is not shown. The list, chips, reasons and words come from one part shared with My account if the two are the same; it stays outside `src/ui/`, since it knows about tokens.
- Revoke asks in an inline step and behaves as the detail's other changes: the read again after it, "Read again" after no answer, one change at a time.
- A deactivated person's ended tokens are shown. Agent access off has its line.
- Users: the column "Active tokens" after Projects; an Invited row shows nothing there but a dash read as "None".
- The texts of Deactivate and Sign out everywhere, the members page's line, and the last line of the reset and the recovery page change as `wording.md` says.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Any other text of these pages.

**Never:**
- Offer an administrator a way to make a token for someone else.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| A person with 2 active and 1 expired (21) | Users; the detail | 2; three rows |
| Revoke, then Keep it; then yes | a row | nothing sent; ended, the count follows |
| One's own detail | Revoke | works; the entry says by an administrator |
| Ended meanwhile by its owner | Revoke | success; the list shows why it ended |
| Deactivate | the step; afterwards | the new sentence; all shown as Revoked |
| Agent access off | the detail | its line; Revoke works |
| A phone | the table | scrolls in its region |

## Files in scope

`src/admin/UserDetail.jsx`, `UsersTable.jsx`, `usersClient.js`, `membersClient.js`, `resetLinkClient.js`, `adminRecoveryClient.js`, `administration.css`, the part shared with `src/account/AccessTokens.jsx`; new `browser-tests/user-tokens.spec.mjs`; `tests/users-client.test.mjs`, `tests/members-client.test.mjs`, `tests/reset-link-client.test.mjs`, `tests/admin-recovery-client.test.mjs`.

## Tasks & Acceptance

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run build`, and `browser-tests/administration.spec.mjs`, `user-detail.spec.mjs`, `project-members.spec.mjs`, `reset-page.spec.mjs`, `recover.spec.mjs` and the new file in both projects.

**Done:** every row passes; axe and `expectSharedClasses` on both screens. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-21)

From build 9's question 1 (`decisions.md`, "Rulings made during the builds"), part of this build, tests first:

- A token's name that contains `ssat_` is refused by the shared name rule in `shared/accessTokens.ts`, on the server and in the Create panel alike. Tests: the shared rule, the route, and the panel in `browser-tests/access-tokens.spec.mjs`.
- Ask First: the sentence for a name that is not valid (`wording.md`, "Name not valid") must say it. Approved on 2026-12-21: "Enter a name of 1 to 80 characters, without double quotes, hidden characters or an access token." as `wording.md` now has it. Build 10 was built with the earlier sentence; this build changes it wherever it stands, with the tests that pin it.
- Files added to the scope for this: `shared/accessTokens.ts`, its tests, `src/account/CreateTokenPanel.jsx` and `accessTokensClient.js` where they hold the sentence, `browser-tests/access-tokens.spec.mjs`.
- Models: the implementer and the review subagents run on Opus 5.6 at high effort (the product owner, 2026-12-21), replacing the line on models above.

## Added after build 11 (2026-12-22)

- With builds 10 and 11 both here, show in the browser what build 11 could not: after an administrator turns agent access on in Settings, My account offers Create; after it is turned off, it does not. One test in `browser-tests/access-tokens.spec.mjs` or `browser-tests/settings-agent-access.spec.mjs`.
- Any browser file that makes or sends tokens carries `test.use({ trace: "off" })`: a failed test keeps its trace and CI uploads it, and a trace holds request headers and replies.

## Added by rulings after builds 10 and 11 (2026-12-22)

The product owner's rulings of 2026-12-22 (`decisions.md`, "Rulings made during the builds"; the texts are in `wording.md`), part of this build, tests first:

- **An address that cannot be copied.** Beside a new token, the Create panel says "Could not copy. Select the address and copy it yourself." when an address cannot be copied; it says nothing now. Settings already says it.
- **The list of tokens.** The Name column stays in place while the list scrolls sideways, and the column that holds Revoke has the heading "Revoke" for screen readers only. Both belong to the part My account and the user's detail share, so both lists have them. Check it on a phone's width and with axe.
- **Revoking a token that had already expired.** The page says `"‹name›" had already expired.`, announced as the line for a revoked token is. In the user's detail too if the shared part carries the line.
- **A longest lifetime of 1 day.** The hint reads "At most 1 day."
- **Whose list it is.** The reply that lists a person's own tokens (`shared/accessTokens.ts` and the route that answers it) carries the account's id, and My account shows a list only when it belongs to the account signed in on that page; a list of another account is never shown, and the page then does what it already does when the account changed. No new text. Tests: the shared reply, the route, the client, and one browser test with a stand-in reply.
- "Enter your current password." and "Choose at least one project." stay as build 10 uses them; nothing to do.
- Files added to the scope for these: `src/account/AccessTokens.jsx`, `CreateTokenPanel.jsx`, `accessTokensClient.js`, `MyAccount.jsx` where the list is read, `account.css`, `shared/accessTokens.ts` and the server route that answers the list, with their tests (`tests/access-tokens-client.test.mjs`, the route's server tests, `browser-tests/access-tokens.spec.mjs`).
- Known from build 10, not part of this build unless it falls out of the work: the copy logic is written out in several places (to be shared in story 2.24).

## Build record

Building on branch `claude/story-1-19-build-12-d82243`, from `story/1.19` at `d057939` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run. Read first: "Rulings made during the builds" in `decisions.md`; "My account, Access tokens", "Create token", "The new token" and "Administration (build 12)" in `wording.md`; both `AGENTS.md` files (the root's and `site-studio/`'s); and "How the building session reads the points the spec leaves open" in `stories/10-tokens-in-my-account.md`, which still holds for My account except where a ruling above changes it.

**Models:** the implementer and every review subagent run on Opus 5.6 at high effort (the product owner).

### Code Map (2026-12-22)

- `src/account/AccessTokens.jsx`: `CHIPS`, `TokenChip`, `Reach`, `TokenRow`, `RevokeStep`, `RevokedLine`, and the section's own reading and revoking (`generation`, `onWrongAccount`). `accessTokensClient.js`: `TOKEN_MESSAGES`, `tokenState`, `revokedReasonLine`, `withEntry`, `tokensOutcome`, `revokeOutcome`, `daysHint`. `CreateTokenPanel.jsx`: `Address` says nothing when a copy fails. `account.css`: `.access-tokens-*`, `.access-token-*`. `MyAccount.jsx`: `showAccount` and `wrongAccount`.
- `src/admin/UserDetail.jsx`: `send`, `sendSecurity`, `readHeld`, `readAgain`, `readFirst`, `install`, `landedCheck`, `STEP_SECTIONS`, `NO_LINES`, `lineRefs`, `Step`, `Line`, `focusAfter`. `usersClient.js`: `USERS_MESSAGES`, `confirmDeactivate`, `confirmSignOut`, `SECURITY_CHANGE_URLS`, `SECURITY_REPLIES`, `securityChangeInput`, `securityOutcome`. `UsersTable.jsx`: the columns and the Invited row. `membersClient.js`, `resetLinkClient.js`, `adminRecoveryClient.js`: one sentence each.
- The server is ready for Administration: the detail's reply already has `accessTokens`, `agentAccessEnabled` and `activeTokens`; each entry of Users has `activeTokens`; `POST /api/v1/accounts/tokens/revoke` takes `{accountId, userId, tokenId}` and answers `accessTokenRevokeReply`; a token that already ended is answered as it is, with success; an unknown one is `access_token_not_found`.
- `shared/accessTokens.ts`: `accessTokenNameField` with `REFUSED_IN_NAME`, `ACCESS_TOKEN_PREFIX`, `accessTokensReply` (strict). `server/installation/tokenStore.ts`, `read(accountId, now)`, builds that reply; `server/api/handlers.ts`, `accessTokens`, copies its fields by name.
- Old texts stand in: `browser-tests/access-tokens.spec.mjs` (the name's sentence, the empty copy status in two places, the list of column headings), `project-members`, `recover`, `reset-page`, `style-capture` (the reset sentence, about line 2027; outside the scope, needed), `user-detail` (two places) and `administration` (`COLUMNS`) spec files; `tests/access-tokens-client`, `admin-recovery-client`, `members-client`, `reset-link-client` and `users-client` test files; `server-tests/access-tokens-store.test.ts` (name rule, route, list helper).
- Guards: `tests/style-tokens.test.mjs`, `tests/shared-class-pairs.test.mjs` (new screen classes go into its `REQUIRED`), `tests/ui-boundary.test.mjs`, `tests/access-checks.test.mjs`. `browser-tests/test-addresses.mjs`: `user-tokens.spec.mjs` takes 15.

### How the building session reads the points the spec leaves open

- **The shared part** is `src/account/AccessTokenList.jsx` with a stylesheet of its own that it imports, so that Administration has the styles without `account.css`. It is stateless: the table in its focusable scrolling region, the row, the chips, the reasons, and the line after a revoke. Tokens, the region's name, the text for "all projects", held, `onRevoke` and the buttons' refs come by props. It holds no request, no question, no focus and no rule about who may do what. The pure rules it needs (`tokenState`, the reason's line, the chips' words) go to a small module without zod, which both clients and the unit tests can load. My account keeps its own reading, question and texts. My account's list looks and behaves as before, except for the rulings.
- **Administration's region name** is the section's heading ("Access tokens"), by `aria-labelledby`: `wording.md` has no other text.
- **The Name column** is `position: sticky; left: 0`, head and body, with an opaque background from the theme's tokens, above the other cells; the table's borders are drawn so that they move with the cell (`border-collapse: separate; border-spacing: 0`). On a phone's width its own width is limited, so that at least half of the region stays free for the other columns; a long name wraps. The focus ring of Revoke is not hidden under it when Revoke has focus and the list was scrolled.
- **The Revoke column's heading** is a `th scope="col"` with "Revoke" in the shared screen-reader-only class, in place of the empty cell. The region stays `position: relative`, so that absolutely placed hidden text makes the page no wider or longer.
- **Users, "Active tokens":** a plain number for every account, 0 included; an Invited row has a dash hidden from assistive technology, and "None" for it only.
- **Where the section stands:** between Sessions and Password; without Sessions (a deactivated person), directly before Account.
- **"Agent access is off, so none of these work now."** stands only when at least one token is listed: with none, "none of these" says nothing.
- **Revoke in the detail** goes through the same machinery as the detail's other security changes. After success the reply's entry is shown at once, the status line takes focus, and the detail and Users are read again. `access_token_not_found` is handled as the detail's other "is gone" refusals: its sentence, and both read again. No answer: the detail's existing line with "Read again"; `landed` is that the token is no longer active. Keep it gives focus back to the row's Revoke. An open question closes if a read shows the token gone or no longer active. While any change of the detail is in flight, Revoke is held, and the reverse. A row the server calls active but whose time has passed on this device keeps its Revoke (build 10, E2).
- **After Deactivate** (never one's own account) the detail is read again, so that all tokens are shown as Revoked, "The account was deactivated."; the active ones are shown so at once, so that a read that fails does not leave them Active.
- **Revoked by its owner meanwhile:** the row says Revoked and nothing under it: `wording.md` has no reason for the owner's own.
- **`"‹name›" had already expired.`** when the reply's entry is `expired`; also in the detail, since the shared line carries it. The name in `<bdi>`, as elsewhere.
- **Whose list it is:** `accessTokensReply` has a required `accountId`, given by the store and copied by the handler. The page compares it with the account it shows; a different one is never drawn: `onWrongAccount()` is called, as elsewhere, and the section otherwise stays as after a read that failed (its existing line and Try again), so that it is never left busy.
- **`ssat_`** is looked for after the rule's normalisation, anywhere in the name, with the constant `ACCESS_TOKEN_PREFIX`, in this case only: a token's prefix is always lower case.
- **Settings, then My account:** one test through the real screens, in `settings-agent-access.spec.mjs`; agent access is put back as it was, also after a failure.

### Rules for this build

No token, password, key, cookie value or hash of a real token in any file, log, test name, failure output, screenshot, trace or message, also not from a failing check: compare with `includes` or a boolean made in the page, never with a matcher or a locator expectation that prints the value. Every browser file that makes or sends tokens has `test.use({ trace: "off" })`. A real token in `user-tokens.spec.mjs` is made through the API and never put on a screen. No Wrangler or Cloudflare call of your own (the tests' local server is the exception); no real email service. No name of a real person: use the made-up names of the other browser files. Commit and push nothing; change nothing in `_bmad-output/`, `site-studio/README.md`, `.claude/`, nor any file of the main checkout. Start no subagent. Stop only processes you started. Never `git stash`.

**Tests first, truly:** write the tests from the matrix, the added sections and the readings above, and run them BEFORE any product code of this build. Record for each new or changed test that it failed at the first run and why. A test that passed at the first run, or failed only for a missing function, is shown to test something: afterwards break the finished rule, one at a time, see the test fail for that reason, restore it, record it. Each matrix row and each added item has a test that names it. Every change to an earlier test is reported with its reason. Correct every comment the change makes untrue. A file outside the scope is changed only if it must be, minimally, and is reported with the reason. Report a contradiction or a gap instead of filling it; a question of security, access or visible wording that this file does not settle is not decided: build the rest and report the question. Keep the tests short and in the manner of the files beside them; comments in plain English.

**In `user-tokens.spec.mjs`:** real accounts and real tokens through the API for the matrix's rows (2 active and 1 expired may have the expired one from a stand-in reply), and stand-in replies for what is hard to reach. Axe and `expectSharedClasses` on the detail with its section and on Users. A phone: the table scrolls in its region, the name stays in view while Revoke is reached, nothing is wider than the screen, targets are 44 px.

**The implementer's checks**, with exact counts reported: `npm run typecheck`, `npm test`, `npm run build`, the server test files concerned, and the browser files `administration`, `user-detail`, `user-detail-security`, `project-members`, `reset-page`, `recover`, `access-tokens`, `account`, `settings-agent-access` and `user-tokens` in `chromium` and `webkit-iphone`, after a build. Checks that do not depend on each other run at the same time, in one call. Playwright's output goes to a scratch folder outside the repository. Fixed ports (8791 to 8798) are shared with other sessions: if one is taken, wait; never stop a process you did not start. Never a browser run beside a build. Anything longer than two minutes runs in the background. A test that times out is run again on its own before it is judged, and both results are reported. Never the whole browser suite.

`tests/outgoing-requests.test.mjs` can fail in `npm test` with ENOENT for `browser-tests/.local/chromium/.dev.vars`: a race with `tests/browser-serve.test.mjs`, there before this build. Report it, do not fix it; run that file alone.

### What was built

- **The shared list:** `src/account/AccessTokenList.jsx` with `access-token-list.css`, stateless, drawn by My account and by a user's detail; `accessTokenRules.js`, the rules it needs, without zod.
- **Administration:** the Access tokens section of a user's detail, with Revoke through the detail's security changes; the column "Active tokens"; the texts of Deactivate, Sign out everywhere, the members, reset and recovery pages. After a deactivation the person is read again, and the active tokens are shown as Revoked at once.
- **Rulings:** a name with `ssat_` is refused by the shared rule, on the server and in the Create panel, with the new sentence; the line beside an address that could not be copied; the Name column in place and the "Revoke" heading for screen readers; `"‹name›" had already expired.`; "At most 1 day."; the list's reply with its `accountId`, compared by My account. `MyAccount.jsx` needed no change.
- **From the review, for every section of the detail that has them:** where a change raises no version (Issue, Cancel, two-step Reset, Revoke), only the read's state clears the line after no answer; Read again that fails to load keeps its button and focus.
- **Outside "Files in scope", each as small as it can be:** `browser-tests/style-capture.spec.mjs` (it waits for the old sentence of the reset page), `browser-tests/test-addresses.mjs` (the new file's own address, as the task says), `browser-tests/token-list-helpers.mjs` (new: the phone check of the shared list, used by two files), `browser-tests/user-detail.spec.mjs` and `user-detail-security.spec.mjs` (texts; a wait), `browser-tests/administration.spec.mjs`, `project-members.spec.mjs`, `recover.spec.mjs` and `reset-page.spec.mjs` (texts and the column), `tests/shared-class-pairs.test.mjs` (one line for the new class).

### Tests first, and what was broken to show the rest

As the implementer recorded it; the building session read the code and the tests, and did not repeat the breaks.

- **Seen failing first,** before any product code: 13 unit tests, 16 server tests, all 9 of the first `user-tokens.spec.mjs` and 14 in the earlier browser files (in `chromium`), each on the missing text, column, section or behaviour. From the review: the renamed person, Read again failing, focus on Read again, the held look and the dash.
- **Passed at once:** "Settings, then My account" (builds 10 and 11 already did it), and from the review Deactivate with an ended token, the read-first path (two tests) and the failing read after a Revoke. Each was shown by a break.
- **Breaks, one at a time, all restored:** 24, and 5 more for the review. All are noticed now; one was not at first (`.users-scroll` without `position:relative`), and the phone test was given an Invited row for it.

### Matrix

In `browser-tests/user-tokens.spec.mjs`, each test named after its row. Rows 1 and 2: one test with two real tokens and one expired from a stand-in. Row 3: with the entry read from Activity. Row 4. Row 5: with the read after it failing, and after a reload. Row 6. Row 7: at 375 and 320 pixels, axe. The rest: no answer (six tests), stand-in replies, the read after a Revoke failing, one change at a time.

Added items: `ssat_` in `server-tests/access-tokens-store.test.ts` (rule and route), `tests/access-tokens-client.test.mjs` and `browser-tests/access-tokens.spec.mjs` (panel); the address, the headings, the Name column, "had already expired", "At most 1 day." and whose list it is in `browser-tests/access-tokens.spec.mjs`, the last also in the reply's, the route's and the client's tests; Settings, then My account in `browser-tests/settings-agent-access.spec.mjs`. Every browser file that makes or sends tokens has `trace: "off"`.

### Earlier tests changed

- **New texts:** `tests/users-client`, `members-client`, `reset-link-client`, `admin-recovery-client` and `access-tokens-client`; `browser-tests/user-detail` (two places), `project-members`, `recover`, `reset-page`, `style-capture`, `access-tokens`.
- **The new column:** `administration.spec.mjs` (the headings; Last sign-in is one cell further) and `tests/users-client`.
- **`accountId` in the list's reply:** the list helper and the exact reply in `server-tests/access-tokens-store.test.ts`; the stand-in list in `browser-tests/access-tokens.spec.mjs` and `tests/access-tokens-client`.
- **New behaviour in `access-tokens.spec.mjs`:** the eighth column heading; the line for an address that could not be copied, where nothing was expected; the line for a token that had already expired, where focus on the heading and no line were expected.
- **Moved rules:** `tests/access-tokens-client` takes `tokenState` and `revokedReasonLine` from `accessTokenRules.js`.
- **The section's name and the sixth security change:** `tests/users-client`.
- **A wait** before Reactivate, for the read that now follows Deactivate: `user-detail-security.spec.mjs` ("The panel goes with its link") and `user-detail.spec.mjs` ("Last administrator, after a change").
- `tests/shared-class-pairs.test.mjs`: one line added.

### Known limits

- V5, E1, E5, B5 to B12 of the review.
- When the list is scrolled sideways, the cells beside the name are cut off without a line or a shadow.
- At 1280 pixels Users scrolls sideways to its last column. By the widths it did so before this build; that was not run.
- A token its owner revoked says Revoked and no reason, as `wording.md` has none.

### Not shown

- `style-capture.spec.mjs` runs only when asked for: its changed sentence was not run.
- A real screen reader, and a real phone.
- The whole browser suite.

### Models

Read from each subagent's record: the implementer (tests, product code, the fixes after the review), the Blind Hunter, the Edge Case Hunter and the Verification Gap reviewer each ran on Opus 5.6 (`claude-opus-5-6`) at high effort. The reviewers read the code before the fixes; the building session, on Opus 5.6, read the fixes and wrote this record.

### Checks (2026-12-22, by the building session)

| Check | Untouched tree (`d057939`) | Final code |
|---|---|---|
| `npm run typecheck` | clean | clean |
| `npm test` | 1,555 passed, 0 failed, exit 1: one suite of `outgoing-requests.test.mjs` stopped with ENOENT for `browser-tests/.local/chromium/.dev.vars`; alone 12 of 12 | 1,563 passed, 0 failed |
| `npm run build` | exit 0 | exit 0 |
| Server tests, whole | half the workers, beside two browser runs: 2,426 passed, 6 skipped, 6 failed, in `email-invitation-and-notice`, `email-send` and `email-smtp-send`; the three files alone: 109 of 109 | `npm run test:server`, default workers: 113 files; 2,434 passed, 6 skipped, 0 failed (before the review's fixes, which touch nothing in `server/`, `shared/` or `server-tests/`) |
| Browser files, `chromium` | the eight earlier files: 208 passed | the ten files: 247 passed, 0 failed |
| Browser files, `webkit-iphone` | 208 passed | 247 passed, 0 failed |

The ten: `administration`, `user-detail`, `user-detail-security`, `project-members`, `reset-page`, `recover`, `access-tokens`, `account`, `settings-agent-access`, `user-tokens`; the eight are the same without `user-detail-security` and `user-tokens`. Builds 9, 10 and 11 together broke nothing in them. The ENOENT is a race between two test files of story 1.18, not caused or changed here; the six email failures came with a machine under load. No text shaped as a token is in the logs or in the code.

## Review Triage Log

Round 1, 2026-12-22, on the diff from `d057939` without this file. V: Verification Gap (V5 and V6 are its "Other findings"); E: Edge Case Hunter; B: Blind Hunter; O: the building session's own reading. Nothing was sent back to the spec or the intent, and nothing was deferred. Findings whose cure is a text are questions in the report: a builder adds no text.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| V1 | Two earlier tests press Reactivate while the new held read after Deactivate may still run, and the press is dropped | medium | patch | As filed: `send` returns while `inFlight` is set. The tests now wait for the read. |
| V2 | A Revoke answered, or a token not found, is never tested with the read after it failing | medium | patch | As filed. |
| V3 | Revoke's confirmation after no answer and a failed read is untested | medium | patch | As filed. |
| V4 | Deactivate's relabelling is tested with active tokens only | medium | patch | As filed. |
| V5 | Reactivate pressed at once after Deactivate does nothing until the read answers | low | rejected | Real, for the length of one read; the detail behaves the same after an email change and after a sign out everywhere (story 1.10), and the fix is a held state for every button of the detail. |
| V6 | Read again that fails after a Revoke without an answer loses its button, the focus and the warning | medium | patch | Real: `read` replaced the line by one without `readAgain`. The next Revoke still reads first, so nothing could be sent twice. |
| E1 | A token whose time passed since the read is shown as Revoked by the deactivation until the next read | low | rejected | Real only if a token expires between the read and Deactivate and the read after it fails as well; reading the page again cures it. |
| E2 | As V6 | medium | patch | With V6. |
| E3 | Focus on the new Read again button is lost when the held read clears the line | low | patch | Real; a direct correction. |
| E4 | The line after no answer goes when the person's version rose for another reason, though the Revoke did not land | medium | patch | Real: a version that differs cleared it, also where `landed` said otherwise. |
| E5 | With a longest lifetime of 1 day the refusal reads "from 1 to 1" | low | rejected | `wording.md` has that sentence for every maximum; the ruling of 2026-12-22 changed the hint alone. In the report. |
| B1 | As E4 | medium | patch | With E4. |
| B2 | As V6 | medium | patch | With V6. |
| B3 | The read-first path is untested; its line says "Not saved" also when the first Revoke had landed | medium | patch in part | The test: with V3. The line is the detail's existing one and stands so for every other step (story 1.10, D-18): that half is rejected. |
| B4 | A held Revoke looks live | low | patch | Real; one shared class (`ui-button-busy-dim`), no new style. |
| B5 | Two tokens of one name are not told apart in the question | low | rejected | Real, but the approved question holds the name alone, in My account too. A question in the report. |
| B6 | The section and the list in it are two regions of one name | low | rejected | Real; no other approved text for the list's name. A question in the report. |
| B7 | "They are not told." and "They have…" on one's own detail | low | rejected | The approved texts have no form for oneself. A question in the report. |
| B8 | Sign out everywhere always says that tokens keep working | low | rejected | `wording.md` adds the sentence without a condition. |
| B9 | The email step does not say that tokens keep working | low | rejected | Real; the text of that step is not in `wording.md`, and any other text is Ask First. A question in the report. |
| B10 | The texts before a reset or a recovery do not say that tokens will be revoked | low | rejected | As B9. A question in the report. |
| B11 | "None of these work now" stands also when every listed token has ended | low | rejected | The sentence is true then too, and `wording.md` has it "while agent access is off". |
| B12 | Users does not say that active tokens do not work while agent access is off | low | rejected | No approved text; D-21 asks for the count alone. |
| B13 | Revoke's question and a callback of one line are written in both pages | low | rejected | The two questions have different texts and different owners, each pinned by a test; the shared part is to hold no question. |
| B14 | Another account's list is tested only at the first read | low | rejected | `tokensOutcome` passes nothing of such a list on (unit test), so a later read has nothing to show; the list kept is the one of the account shown, and the page reads the session. |
| O1 | The Invited row's dash is an en dash; the app draws "—" elsewhere | low | patch | `MaterialsPanel.jsx`, `RouteInspector.jsx`. |

## The orchestrator's verdicts (2026-12-22)

Read: the report and the whole product diff (`server/`, `shared/`, `src/` without the styles). Not read: the tests and the styles line by line. No check was run again; the merged tree is the tree the session tested, with three spec files more.

- **Models:** the implementer and the three reviewers on Opus 5.6 at high effort, as instructed. Accepted.
- **Review:** 26 findings, 13 fixed, 13 rejected. The rejections are accepted: each is either a text no one approved (put to the product owner below) or an existing behaviour of the detail (V5, B3's second half, B8, B11, B12, B13, B14, E1). The fixes were read by the building session only, not by a reviewer.
- **Files outside the scope:** `style-capture.spec.mjs`, `test-addresses.mjs` (number 15), `token-list-helpers.mjs`, `user-detail.spec.mjs`, `user-detail-security.spec.mjs`, `administration.spec.mjs`, `project-members.spec.mjs`, `recover.spec.mjs`, `reset-page.spec.mjs`, `shared-class-pairs.test.mjs`: each a text, a column, a wait or the new class. Accepted.
- **Builds 9, 10 and 11 together:** the session ran its checks on the untouched tree first and nothing failed from joining them. The six email server tests that failed under load passed alone (109 of 109): taken as load, not proven.
- **`npm test` can stop with ENOENT** (`tests/outgoing-requests.test.mjs` reads `browser-tests/.local/` while `tests/browser-serve.test.mjs` makes and removes a file there; from story 1.18): build 14 leaves `.local/` out of that reading, with a test.
- **The file `nul` made in the main checkout by a wrong redirect** and removed by the implementer: checked, it is gone and that checkout is clean.
- **The session's four readings** (0 shown as "0"; the off line only with at least one token listed; the dash "—"; `SSAT_` in capitals allowed in a name): accepted.
- **Known limits:** V5 (Reactivate pressed during the read after Deactivate is dropped), E1, the list's cut edge beside the Name column (question 7), Users scrolling sideways at 1280 pixels (not run before this build), a token its owner revoked showing no reason. To `accepted-limits.md` or the product owner's answer.
- **Not shown:** `style-capture.spec.mjs` with its changed sentence; a real screen reader; a real phone; the whole browser suite (CI).
- **Put to the product owner:** the report's seven questions.
