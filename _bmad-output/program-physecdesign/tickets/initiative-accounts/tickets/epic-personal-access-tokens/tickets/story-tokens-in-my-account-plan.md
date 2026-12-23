---
ticket: 10
title: 'Story 1.19, spec 10: Access tokens in My account'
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

> **Touches a secret in the page: the new token, and the password as it is typed. Build with an Opus implementer (D-1). Owns criteria 2, 3, 20, 39, 57.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 9.

## Intent

**Problem:** A person cannot make a token.

**Approach:** A fifth section of My account and a panel above it, after the pattern of the invite panel. Builds to D-2, D-5, D-16, D-20.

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
- First: a second `PanelDialog` above My account works with the dialog stack (Escape, Tab, focus back). If it does not, the panel becomes a view inside My account, as two-step set-up is; that choice goes in the record.
- The section comes after "Where you're signed in". It reads `accessTokens` when My account opens and after each change; a failed read shows its own line and leaves the rest of My account usable.
- The list is a table in its own scrolling region, as Users; ended rows are greyed by a token for muted text that still meets 4.5:1. Chips: the shared chip with a shape and a label. "Expires soon" from 7 days before.
- Create: fields with the shared `Field` and radio buttons; chosen projects as checkboxes in a labelled group with its own scroll. All input is kept after a refusal. `token_limit`, `agent_access_off` and `token_expiry` also read the section again.
- The token: in a read-only field, held only in the panel's state, `spellCheck` off, `autoComplete` off, no name a browser would keep. Copy uses `copyText`. Done, Close and Escape ask first until it was copied with the button, or selected and copied by keyboard.
- If the session ends while the token is on the screen and the same person signs in in place, the panel stays; another account or a sign-out removes it.
- No answer to Create: the line of `wording.md`, and the list is read again. Never sent twice by the page.
- Revoke asks in an inline step, as a user's detail does. Focus goes to the status line after it.
- "Sign out everywhere else" and the password change each gain their sentence.
- A token's name is drawn with its direction isolated (`<bdi>`), here and in builds 9 and 12.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- A place for the token anywhere else (a file, a QR code, a link).

**Never:**
- Put the token in the address, storage, a title, a log or an error report.
- Show Create while agent access is off.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Create, read only, all projects (2) | on; the right password | the token once, the API address, the notice; the list has it as Active |
| Chosen projects; none chosen; an administrator | the panel | by the rules; the administrator's line |
| The maximum at 30 (39) | the panel opens | 30 offered, "At most 30 days" |
| A wrong password; 10 active; turned off meanwhile | Create | its line; what was typed stays, but the password |
| Close before copying (3); after copying | Escape, Close, Done | asks; closes |
| Copy refused by the browser | Copy | the token selected, the line |
| The MCP address (D-20) | a stand-in reply with one | a second address |
| Off (20) | tokens exist | the line, no Create, Revoke works |
| Expiring in 8 and 6 days; expired; revoked by each reason | the list | chips, reasons, greyed |
| Revoke, Keep it; twice in two tabs; no answer | a row | by `wording.md` |
| The token used for real after Create | `GET /api/v1/projects` from the test | works; after Revoke, refused |
| A phone; keyboard only | all of it | reachable, 44 px targets, nothing wider than the screen |

## Files in scope

New `src/account/AccessTokens.jsx`, new `src/account/CreateTokenPanel.jsx`, new `src/account/accessTokensClient.js`; `src/account/MyAccount.jsx`, `account.css`, `accountClient.js`; new `browser-tests/access-tokens.spec.mjs`, `browser-tests/test-addresses.mjs` (the new file's number), new `tests/access-tokens-client.test.mjs`.

## Tasks & Acceptance

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run build`, and `browser-tests/account.spec.mjs`, `session-in-place.spec.mjs` and the new file in both projects.

**Done:** every row passes; axe and `expectSharedClasses` on the section and both states of the panel; screenshots for the orchestrator with made-up tokens covered. Each change to an earlier test is listed in the build record with its reason.


## Build record

Building on branch `claude/story-1-19-build-10-77ff50`, from `story/1.19` at `57a5512` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run. Read first: D-2, D-5, D-16, D-20 and "Rulings made during the builds" in `decisions.md`; "My account, Access tokens", "Create token", "The new token", the revoked reasons under "Activity", and the refusals in `wording.md`; both `AGENTS.md` files (the root's and `site-studio/`'s).

**Rulings for this build, given to the building session** (they stand above the lines they touch):

- **Models:** the implementer and every review subagent run on Opus 5.6 at high effort (the product owner, 2026-12-21).
- **Not to be changed, two other builds have them now:** `shared/activity.ts`, `src/admin/Activity*`, any `activity*.js`, `activity.css`, `src/admin/SettingsPage.jsx`, `settingsClient.js`, `settings.css`, `shared/accessTokens.ts`, `shared/refusal.ts`, `server/objects/tokenOperations.ts`. If one is needed, stop and report. Importing from them is allowed.
- **`browser-tests/test-addresses.mjs`:** `access-tokens.spec.mjs` takes the number 14, the one entry added, after `email-smtp.spec.mjs`. 15 belongs to another build.
- **"After: build 9" is order only.** Nothing of build 9 or 11 is here.

### Code Map

- `src/account/MyAccount.jsx`: `load` (first read, with `keepView` on resume), `sessionLost`, `wrongAccount`, `onBusy` (counted), `PasswordSection`, `SessionsSection` (the model for a section with an `Alert` and a `StatusLine`), the sections' order in `content`, the portal and `PanelDialog`. `src/account/account.css`.
- `src/account/accountClient.js`: the model for the client: pure outcome functions, one deadline per request, `changeRefusal`, `NO_ANSWER`, `bodyUnreadable`. `src/admin/postJson.js`.
- `src/admin/InvitePanel.jsx`: `InviteResult` is the model for a value shown once with Copy (press counter, a late reply dropped), `ProjectsSection` for a labelled group; `invitation.css` for its scroll and touch targets. `src/ui/`: `PanelDialog`, `Field`, `Message`, `copyText`, `useFocusOnMount`. `src/modalLayer.js`: only the top layer gets Escape, Tab and `onResume`.
- `src/admin/UsersTable.jsx` and its stylesheet: the table in its own focusable scrolling region, and chips with a shape and a label. `UserDetail.jsx`: inline steps before a change.
- `shared/accessTokens.ts`: `accessTokensReply`, `accessTokenCreateReply`, `accessTokenRevokeReply`, `accessTokenNameField`, the limits and the default days. `shared/refusal.ts`: the sentences. Routes at `shared/routes.ts`, `accessTokens`, `accessTokenCreate`, `accessTokenRevoke`; their order of refusals in `server/installation/tokenStore.ts` and `server/api/handlers.ts`. The server is complete: change nothing in `server/`.
- Guards that see new files: `tests/style-tokens.test.mjs`, `tests/shared-class-pairs.test.mjs`, `tests/ui-boundary.test.mjs`, `tests/access-checks.test.mjs`. The line numbers for `MyAccount.jsx` in `browser-tests/style-capture.spec.mjs` were taken at another commit and are already out of date: leave them.

### How the building session reads the points the spec leaves open

- **Two panels.** Try the second `PanelDialog` above My account first (Escape, Tab both ways, focus back to the button, and the session-ended dialog above both), and record the result. The stack calls `onResume` on the top layer only: the panel must pass it on, so that My account and the section read again after a sign-in in place, while the panel stays as it was.
- **Where focus goes when the panel closes:** to Create token; if that button is no longer there, to the section's heading.
- **Held while sending:** while Create or Revoke is in flight, Escape, Close and Cancel do nothing, through the counted `onBusy`, so that a token the server makes is not lost unseen. When the set-up-only dialog opens (`TWO_STEP_DIALOG_OPENED_EVENT`) My account and the panel close at once, as they do today.
- **The administrator's line** needs the role: take it from the session read that `load` already makes, checked there; do not change `AccountMenu.jsx` or `main.jsx`.
- **Ten active:** the line stands in place of the Create button. **Off:** the line, no Create button in the section; tokens and Revoke stay.
- **An active token whose time has passed** since the list was read is shown as Expired. Exactly 7 days left is "Expires soon".
- **"The longest lifetime was lowered."** stands under the chip Expired, or under the date of an active token, only where `expiryLowered` is true. The reason stands under the chip Revoked, in Activity's words, and nothing for the owner's own. Take the words from where `shared/activity.ts` already exports them if it does; if not, write them once in `accessTokensClient.js`, and a test compares them with Activity's.
- **Create's refusals.** The password field is emptied after every refusal and after no answer; everything else stays. `account_password_wrong` stands by its field, `token_expiry` by the days with the reply's own sentence (it names the maximum), a refused name, projects or days by its field; the rest in the panel's alert with the sentence of `shared/refusal.ts`. `token_limit`, `agent_access_off`, `token_expiry` and `project_not_found` also have the section read again, and the panel shows the new maximum and projects from it, keeping what was typed and the choices still offered. `account_changed` and a lost session behave as My account's other forms do.
- **No answer to Create** is: no reply in time, a reply that cannot be read or has not the declared shape, or a server failure that does not say that nothing was done (`internal_error` and any unknown 5xx). The line stands in the panel, the list is read again, and nothing is sent again unless the person types the password again and presses Create. The same rule for Revoke, whose line says that the list was read again: show it only once a read has succeeded; until then the section's own failure line stands.
- **A failed read** shows its line with Try again and keeps the list as last read, if there is one.
- **After Revoke** the row takes the reply's entry at once, then the list is read again.
- **Copied** means: the button's copy was accepted by the browser, or a `copy` event on the token's field while its whole value was selected. Copying an address, or part of the token, does not count.
- **The question before closing** is a step in the panel, in place of Done; the token stays visible. Focus goes to the question; Escape there is "Go back".
- **Copy address** twice on one screen: each button keeps that text and is described by its address's label. There is no approved text for an address that could not be copied: select it and show no line; the question goes in the report.
- **The token** is in React state of the panel alone: never in a ref that outlives it, a data attribute, a key, a title, a log or an error. No `name` attribute, no `form` around it, `readOnly`, `spellCheck={false}`, `autoComplete="off"`.
- **The days** are a text field with a numeric keyboard: only digits after trimming, from 1 to the maximum. The hint's date follows what is typed; while that is not valid, the hint is its first sentence alone.
- **Names** (a token's, a project's) are each in `<bdi>` wherever they are drawn, the heading, the question and the status line included.
- **Dates** are written by the function the page already uses (`expiryWording`).

### Rules for this build

No token, password, key, cookie value or hash of a real token in any file, log, test name, failure output, screenshot, trace or message, also not from a failing check: compare with `includes` or a boolean made in the page, never with a matcher or a locator expectation that prints the value (a failing locator prints the element, with an input's `value`). Playwright also writes a trace, a screenshot and a page snapshot (`error-context.md`) when a test fails: turn off trace and screenshots in the new file, and make sure, by one forced failure whose output folder is searched, that no snapshot holds the token (for example by leaving the page before the test ends, also after a failure). No Wrangler or Cloudflare call of your own (the tests' local server is the exception); no real email service. No name of a real person: use the made-up names of the other browser files. Commit and push nothing; change nothing in `_bmad-output/`, `site-studio/README.md`, `.claude/`, nor any file of the main checkout. Start no subagent. Stop only processes you started.

**Tests first, truly** (the product owner's explicit instruction): write the tests from the matrix and from the readings above, and run them BEFORE writing any product code of this build. Where a file would not load, a stand-in with no finished rule may be used. Record, for each new or changed test, that it failed at the first run and why. A test that passed at the first run, or failed only for a missing function, is shown to test something: afterwards break the finished rule, one at a time, see the test fail for that reason, restore it, and record it. Each matrix row has a test that names it. Every change to an earlier test is reported with its reason. Correct every comment the change makes untrue. A file outside "Files in scope" is changed only if it must be, minimally, and is reported with the reason. Report a contradiction or a gap instead of filling it; a question of security, access or visible wording that this file does not settle is not decided: build the rest and report the question. Keep the tests short and in the manner of the files beside them; comments in plain English.

**In the browser file:** agent access is turned on through the settings route and put back as it was at the end, also after a failure. A real token is made through the page, used against `GET /api/v1/projects` from a request context without cookies, revoked through the page, and refused. States that are hard to reach (expiries, reasons, the MCP address, no answer, a refused clipboard) are given by `page.route`. Sweep: after Create, and again after the panel closed, the token is not in the address, the title, `localStorage`, `sessionStorage` or a console message, and after closing not in the page. axe and `expectSharedClasses` on the section and both states of the panel. A phone: nothing wider than the screen, 44 px targets, everything reachable by keyboard.

**Screenshots:** of the section with a filled list, the Create panel, the new token and the question before closing, on a desktop and a phone, with made-up data and the token's field covered (Playwright's `mask`), written to the folder `story-1-19-build-10-screens` in the orchestrator's notes folder, outside the repository, by a temporary script or spec that is deleted afterwards. Look at them.

**The implementer's checks**, with exact counts reported: `npm run typecheck`, `npm test`, `npm run build`, any server test file concerned, and the browser files `browser-tests/account.spec.mjs`, `browser-tests/session-in-place.spec.mjs` and `browser-tests/access-tokens.spec.mjs` in `chromium` and then `webkit-iphone` (`npx playwright test --config browser-tests/playwright.config.mjs --project=<name> <files with forward slashes> --output <a folder in the system's temp directory>`), after a build; the output folder is deleted afterwards. Checks that do not depend on each other (`typecheck`, `npm test`) run at the same time, in one call. Never two browser runs at once, nor one beside a build: both projects share fixed ports (8791 to 8798), and **another session's worktree uses the same ports**. If a server cannot start because a port is taken, wait for it to be free and run again; never stop a process you did not start. Run anything longer than two minutes in the background. A test that times out is run again on its own before it is judged, and both results are reported. Never the whole browser suite; the whole of `npm run test:server` is the building session's.

### What was built

- **`src/account/accessTokensClient.js`** (new): wording, a token's state, the panel's checks, the mapping of each reply, and the three calls. **`AccessTokens.jsx`** (new): the section, the list, Revoke's question and the result lines. **`CreateTokenPanel.jsx`** (new): the form, the new token shown once, the question before closing.
- **`MyAccount.jsx`**: the fifth section, the sentence at the password change and at "Sign out everywhere else" (there only while that button shows), the role from the session read that `load` already made, and `resume`, which also has the tokens read again. **`accountClient.js`**: `getJson` taken out of `readAccount` for both reads, and the sentence. **`account.css`**: the new styles.
- **Two panels:** the second `PanelDialog` above My account works with the dialog stack (Escape, Tab both ways, focus back, the session-ended dialog above both). No view inside My account was needed.
- **Outside "Files in scope":** `tests/shared-class-pairs.test.mjs`, three lines for the new chip, panel and backdrop classes; without them no check would notice a new class without its shared one (review, V8).
- No file of the "not to be changed" list, nothing in `server/` and nothing in `shared/` was changed.

### Tests first, and what was broken to show the rest

As the implementer recorded it; the building session read the code and the tests, and did not repeat the breaks.

- **Seen failing first.** Unit file: all 30, against a stand-in with no rules. Browser file: the 20 written first, because the section was not there. `account.spec.mjs`, "Open, criterion 1": on the old list of headings. From the review: the three fixes of behaviour (E1, E2, B6), each on the code before its fix.
- **Written after the code, shown by a break:** the read crossed by this dialog's own change of the session; the second half of E1's test (two breaks); the six missing tests V1 to V6; the class table (V8).
- **Breaks, one at a time, in builds outside the repository:** 46 in the unit file, all caught; 66 in the browser file, 65 caught. **Not caught:** one `location.reload()` taken out of `main.jsx` (another account signs in while the token is on the screen); the token was gone all the same. `main.jsx`, which this build does not change, compares the account and reloads in several places; which of them took over was not traced.
- **Not seen failing by itself:** the second changed heading list of `account.spec.mjs` (that run was cut off); in V1's test, the check of the revoked row (the test stopped at the new token, which the same line of code serves); the exact sentence that B14 put in place of a pattern.

### Matrix

Rows 1 and 11 (Create, read only; the token used for real): one test with a real token, made, used, revoked and refused. Row 2: two tests. Rows 3 to 9: one test each, named after the row. Row 10: "Revoke, Keep it; twice in two tabs", "Revoke, no answer" and the same "then Create token". Row 12: one test at 375 pixels by keyboard alone. The rest: no answer to Create, a failed read, held while sending, the two panels, the session that ends (three tests), a crossed read, refused as another account. 23 in all, in `browser-tests/access-tokens.spec.mjs`; the rules behind them in `tests/access-tokens-client.test.mjs`.

### Earlier tests changed

- `browser-tests/account.spec.mjs`: two lists of headings, one title and the list of sections given to axe take in "Access tokens", since My account has a fifth section.
- `tests/shared-class-pairs.test.mjs`: three lines added, none changed.

### No token anywhere

`access-tokens.spec.mjs` turns trace, screenshot and video off, with the reason beside it (CI uploads the trace of a failed test, which holds headers and replies). `account.spec.mjs` makes and sends no token and keeps the common setting. Each test that may show a token leaves the page before it ends, also after a failure, and takes anything shaped as a token out of the error. One failure was forced in Chromium with a real token on the screen: its output folder and log held no token and no page snapshot. It was not repeated in WebKit.

### Choices to check

- **Revoke stays on a row shown as Expired while the server's list still says active** (E2). The server decides; should the token have ended meanwhile, no "was revoked" line is shown, the row reads Expired and the heading takes focus.
- "Your access tokens keep working…" stands beside "Sign out everywhere else" only while that button shows.
- An empty password has My account's own sentence, "Enter your current password.", and a refused `projects` field has "Choose at least one project."; neither use is in `wording.md`.
- With a longest lifetime of 1 day the hint reads "At most 1 days."

### Known limits

- If the set-up-only dialog opens while Create is in flight or the token is on the screen, both panels close at once, as My account does today: the token is never seen again, and must be revoked.
- After a failed read the list stays as last read, under its line and Try again.
- E3, E4 and E6 of the review.

### Not shown

- A copy by the real keyboard and clipboard in WebKit: there the copy event is sent by the test, and the button's clipboard is a stand-in.
- The MCP address in a real reply: there is no `/mcp` yet.
- A real screen reader, and a real phone.
- The screenshots were taken before the review's fixes, which change none of the views they show.

### Models

Read from each subagent's record: the implementer (tests, product code, the fixes after the review), the Blind Hunter, the Edge Case Hunter and the Verification Gap reviewer each ran on Opus 5.6 at high effort. The reviewers read the code before the fixes; the building session, on Opus 5.6, read the fixes and wrote this record.

### Checks on the final code (2026-12-22, by the building session)

| Check | Result |
|---|---|
| `npm run typecheck` | clean |
| `npm test` | 1,534 passed, 0 failed |
| `npm run build` | exit 0 |
| `npm run test:server`, whole, default workers, first run | 112 files; 2,424 passed, 6 skipped, 0 failed |
| `account`, `access-tokens` and `session-in-place` browser files, `chromium` | 103 passed, 0 failed |
| The same, `webkit-iphone` | 103 passed, 0 failed |

Two Chromium runs of the implementer failed earlier with "Set-up through the API answered 403" and were run again. The first was put down to another session's server on the same ports; the second looked the same and was not traced. The whole browser suite was not run.

## Review Triage Log

Round 1, 2026-12-22, on the diff from `57a5512` without this file. E: Edge Case Hunter; B: Blind Hunter; V: Verification Gap (V7 and V8 are its "Other findings"). Nothing was sent back to the spec or the intent, and nothing was deferred. The Blind Hunter was given the diff alone, but says that it also read this spec and `wording.md`.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| E1 | The held-back "Not known whether the token was revoked" takes focus out of the open Create panel | medium | patch | Real: `unknown.current` waits for any read that succeeds, Create token stays usable meanwhile, and `Alert` focuses itself in a layout effect, behind the panel and perhaps beside a new token. |
| E2 | A device whose clock runs ahead shows a working token as Expired, without Revoke | medium | patch | Real: `tokenState` compares with the browser's clock and `TokenRow` drew no button for `expired`. Revoke now follows the server's `state`. |
| E3 | A row stays Active when its time passes while the dialog stays open and nothing is drawn again | low | rejected | Real, but it needs My account open across the moment; the server decides in any case, and the fix is a timer. |
| E4 | A longest lifetime raised after the list was read is not known to the panel | low | rejected | Real, rare: opening My account again cures it, and the hint shows the maximum used. The spec has the list read at opening and after each change. |
| E5 | A read answered signed out while the session goes on shows the general line, not the one `onSessionLost` answers | low | rejected | Real; `wording.md` has one line for a list that could not be read, Try again is right in both cases, and the fix adds a second state for the line. |
| E6 | Another tab signs in as someone else, and a read shows that account's tokens here until the session check reloads the page | low | rejected | Real for a moment: the reply names no account. Changes are refused (`account_changed`) and the page reloads at its next session read. The fix is a field in `shared/accessTokens.ts`, not to be changed in this build; in the report as a suggestion. |
| B1 | As E2 | medium | patch | With E2. |
| B2 | As E1 | medium | patch | With E1. |
| B3 | As E6 | low | rejected | With E6. |
| B4 | As E3 | low | rejected | With E3. The spec's reading holds at each drawing. |
| B5 | Create's "Look in the list" can stand while the read after it failed | low | rejected | Real, but the section then says itself, above the list, that it could not be loaded, with Try again. The spec has the line stand at once. |
| B6 | An earlier `"X" was revoked.` stays through a Create and stands beside a new token of the same name | low | patch | Real, and usual when a token is replaced; the fix is what `ask()` does. |
| B7 | Create and Revoke do not allow for this dialog's own change of the session's cookie | low | rejected | The 401 is not taken as a sign-out: `onSessionLost` reads the session first and answers a line to try again; what was typed stays. My account's other forms do the same. |
| B8 | `submit` goes on after the panel was closed by the set-up-only dialog | low | rejected | Only a GET whose answer is dropped, and state set on nothing. A token made in that moment is never seen: a known limit, below. |
| B9 | As E5 | low | rejected | With E5. |
| B10 | A failed read is not announced | low | rejected | Real; My account's own failure line is the same. A change for both belongs to a pass of its own. |
| B11 | "Copy address" refused says nothing | low | rejected | As this spec says: no approved text. A question in the report. |
| B12 | "10 active tokens" and "1 to 80" are written by hand beside constants | low | patch | Real; a direct correction, the text unchanged. |
| B13 | The Revoke column has no header, and the name is off the screen when Revoke is on it | low | rejected | `wording.md` names seven columns; each button is read with its token's name and the question names it before anything is done. A question in the report. |
| B14 | `backToOverview`'s comment says that everything is read again; one test accepts several sentences | low | patch | Both real: the comment and the test are corrected. The tokens need no read after a two-step change. |
| V1 | An entry shown at once is not observed: every change in the tests is followed by a read that succeeds | medium | patch | As filed. |
| V2 | The ten-active rule is not shown to leave out ended tokens | medium | patch | As filed. |
| V3 | A title claims Revoke refused as another account; it is not run | medium | patch | As filed. |
| V4 | The panel's own words for a field refused without a sentence are untested | medium | patch | As filed. |
| V5 | Reading the tokens again after a sign-in in place is tested only with the panel open | medium | patch | As filed. |
| V6 | Copying while the question stands is untested | medium | patch | As filed. |
| V7 | As E1 | medium | patch | With E1. |
| V8 | The new chip class is outside the shared-class guard | low | patch | Real; three lines in `tests/shared-class-pairs.test.mjs`, outside "Files in scope". |

## The orchestrator's verdicts (2026-12-22)

Merged into `story/1.19` (build commit `1f10915`). The orchestrator read the report and the product code whole (`accessTokensClient.js`, `AccessTokens.jsx`, `CreateTokenPanel.jsx`, the changes to `MyAccount.jsx` and `accountClient.js`); the tests and the styles were not read line by line, and no check was run again. The merged tree holds builds 9, 10 and 11 together, which no session tested as one; build 12 runs its checks on it, and CI runs the whole.

- **Models:** implementer and three reviewers on Opus 5.6 at high effort, as instructed. The Blind Hunter also read the spec; its findings stand.
- **Review:** 28 findings, 15 fixed, 13 rejected; the rejections are accepted (E6 apart, below). The fixes were read by the building session alone.
- **Outside the files in scope** (`tests/shared-class-pairs.test.mjs`, three lines): accepted, needed.
- **E2, Revoke by the server's word:** accepted; the server decides.
- **The break no test caught** (`location.reload()` in `main.jsx`, not this build's file): noted for the whole-story review.
- **Two Chromium runs answered 403 at set-up and passed when run again:** taken as another session's server on the same ports; the second was not traced.
- **Known limit, the set-up-only dialog closing both panels with a token on the screen:** accepted; the token must be revoked, as the panel's own text says for a token not copied.
- **The name sentence** in `accessTokensClient.js` is the earlier one; build 12 replaces it with the approved one and adds the `ssat_` rule (already in its spec). The report's question 6 was ruled on 2026-12-21.
- **E6, B3, the list's reply does not say whose it is:** put to the product owner with the report's questions 1 to 5.
- **Screenshots** beside the report show a real place name: never attached to a pull request or to Jira.
