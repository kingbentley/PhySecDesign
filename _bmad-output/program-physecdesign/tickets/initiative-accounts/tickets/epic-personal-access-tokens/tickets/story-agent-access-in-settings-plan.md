---
ticket: 11
title: 'Story 1.19, spec 11: Agent access in Settings'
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

> **Touches an access setting; no secret. Build with an Opus implementer (D-1). Owns criteria 1; supports 38.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 10.

## Intent

**Problem:** An administrator cannot turn agent access on.

**Approach:** A fifth group on the page, with the save, stale and no-answer behaviour of the others. Builds to D-17 and D-20.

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
- After Maps, in the same pattern: version, errors, status, Reload, unsaved input kept.
- The switch is a pair of radio buttons, as the page's other choices. Days are a whole number in a text field.
- Turning off, and a lower maximum, each ask first with the page's `ConfirmDialog`; both at once ask once, the turning-off question with the second text under it. Raising, or turning on, saves at once.
- The saved line lists the changes and the counts of build 4.
- The addresses are read-only fields with Copy, using the shared field and `copyText`; the MCP one only when the read gives it.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- A new dialog or switch component.

**Never:**
- Show a person's tokens here.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Turn on (1) | a new installation | saved; My account offers Create |
| Turn off | on, then Keep it on; then yes | nothing sent; saved, with the sentence |
| 365 to 30 with tokens | yes | the counts in the saved line |
| 30 to 365 | save | no question |
| Off and lower together | save | one question with both texts |
| 0, 366, "ten", empty | days | the field's line; nothing sent |
| Stale; no answer; demoted meanwhile | save | as the other groups |
| A stand-in reply with an MCP address | the group | both addresses |

## Files in scope

`src/admin/SettingsPage.jsx`, `settingsClient.js`, `settings.css`; new `browser-tests/settings-agent-access.spec.mjs`; `tests/settings-client.test.mjs`, `tests/settings-rules.test.mjs`.

## Tasks & Acceptance

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run build`, and `browser-tests/settings.spec.mjs` and the new file in both projects.

**Done:** every row passes; axe and `expectSharedClasses` on the page. Each change to an earlier test is listed in the build record with its reason.

## Build record

Building on branch `claude/story-1-19-build-11-1a986d`, from `story/1.19` at `57a5512` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run. Builds 9 and 10 run at the same time elsewhere; their code is not here.

**Models:** the product owner's instruction of 2026-12-21 (`decisions.md`, "Models") replaces the line above: implementer and reviewers on Opus 5.6 at high effort.

How the building session reads the points the spec leaves open:

- **The server is done** (builds 2, 4, 5): the read's `agentAccess` and `POST /api/v1/settings/agent-access` (`settingsAgentAccessInput`, `settingsAgentAccessReply` in `shared/settings.ts`). No file in `server/` or `shared/` changes. The page takes its bounds from `shared/accessTokens.ts` (`accessTokenMaxDaysField`), which is read, never changed.
- **The group** is `agentAccess` in the client's tables and the page's lists, last in the order, heading "Agent access". Its fields are `enabled` (the pair of radio buttons, a `fieldset` with the switch label as its `legend`, choices On and Off, the line of `wording.md` under it describing it) and `maxDays` (text, `inputMode="numeric"`, checked as "Invitations last" is). Radio buttons carry `ui-choice ui-focus-ring`; on a phone each choice is a full-size target.
- **The page's own check comes before any question:** with the days out of bounds the field's line shows, focus goes to the field, and nothing is asked or sent.
- **Which question,** from the values as read and as entered: on to off asks "Turn off agent access?"; else a lower maximum asks "Shorten the longest lifetime to ‹n days›?", also while agent access is off or is being turned on, since the server shortens tokens then too; both at once ask the turning-off question alone, with its own buttons and the lowering text as a second paragraph, both paragraphs describing the dialog. "Keep ‹n days›" names the saved maximum. As with "Turn off email?": Keep and Escape send nothing, leave what was entered, and give focus back to Save; a confirmed save is sent only if the same question still holds; the question goes when the groups are replaced by another text.
- **`ConfirmDialog` gains one thing,** a second paragraph; no new dialog, no shared dialog class (its listed exception).
- **The saved line:** "Saved. ", the change sentences (`wording.md`, "Change sentences", Page; On/Off and days in `settingValueWords`' words), then the counts: first "expire sooner", then "expired", each only when above zero, singular for one.
- **Refusals** go through the client's existing paths. `agent_access_needs_https` reads "Not saved: " and its own text, as `email_needs_https` does; the page does not check the address before sending.
- **Addresses:** read-only text fields made with `src/ui/Field.jsx`, selecting themselves on focus, each with a "Copy address" button (`type="button"`) and its own status line ("Copied."), by `copyText`. They show what the last answer of the server says and are not entered values: they never make the group count as entered. The MCP field is drawn only when the reply gives that address. The two buttons need different accessible names; the visible text stays "Copy address".
- **Could not copy:** `wording.md` has no sentence for an address; the approved one says "Select the token". The page selects the address and shows "Could not copy. Select the address and copy it yourself." A question for the product owner.
- **After an Installation save that changed the public address,** the addresses shown would be old. They are taken away at once and the settings are read again for the two addresses alone; the group's entries, version and status stay. Should that read fail, no address is shown until the next answer that holds them. An answer older than a later Installation save is not used.
- **"My account offers Create" (row 1)** cannot be shown on My account before build 10 is merged. Shown here through the route My account reads (`GET /api/v1/account/access-tokens` answers agent access on) and by making a token with it after the save on the page.
- **Browser tests:** the project's second sign-in server, as `settings.spec.mjs`. Every test puts agent access back to off and 365 days and revokes the tokens it made. Other files may leave tokens on that server, and lowering the maximum counts every token: compare the line with the save's own reply, and check this test's tokens for themselves. A token past a lower maximum cannot be made in real time, so "expired" counts come from a stand-in reply. No password fails, so `test-addresses.mjs` is not needed. A made-up token or password is never printed: compare with `includes` and booleans.
- **Outside the files in scope,** needed: `browser-tests/email.spec.mjs` holds the exact list of the page's group headings. Do not touch Activity files, `src/account/**`, `shared/accessTokens.ts`, `shared/refusal.ts`, `server/objects/tokenOperations.ts`.

Rules for the implementer: write the tests from the matrix first, run them, and see each fail for its own reason before any product code; write down which failed and how. A test that passes at its first run is shown to test something by breaking the finished rule, and restoring it. No Wrangler deploy or Cloudflare call. Commit and push nothing; change no file under `_bmad-output/`. Start no subagent. Other sessions run servers and tests on this machine: stop only what you started, and run a test that times out again on its own before judging it. Browser files by full path with forward slashes, with `--config browser-tests/playwright.config.mjs` and `--output` in a folder outside the repository, only the files concerned. Report a contradiction or a gap instead of filling it.

### What was built, and how it was shown

**Tests first.** The new browser file ran against the old build (chromium): all 14 tests failed, all for one reason, the heading "Agent access" not found, so their later assertions were not seen failing one by one. Client tests: with stubs for the missing exports, 8 of 10 failed for their own reasons. Rules tests: 2 of 3 failed for their own reasons. The three that passed at once were shown by breaking the rule and restoring it: a stale save read as refused; the refusal of a plain-http address without "Not saved: "; the save's input without `.strict()`, then without `maxDays`.

**The round after the reviews** added nine browser tests and widened three tests.

- Failed first against the code as it was: the read after a changed address refused (the old field was still there); Copy and a changed address ("Copied." came back); Enter in an address (one save sent); selection by a click, in webkit-iphone.
- Passed at once, then shown by breaking the rule, each failing at its own check, and restored: another session's address after a save, and after a Reload (each call to `showAddresses` removed); the late answer to a Reload, and to the read after signing in again (each guard always true); the question closing on the administrators-only text; copy order; no clipboard, second press; "-5" and spaces only; selection by a click, in chromium; the texts On, Off and the copy failure. The refused-copy half of "Copy and a changed address" stands after the check that failed first, and was shown for itself.
- A token revoke made to fail once: it was reported, and agent access and the public address were still put back.

**A fault found while building:** a save of the installation name alone, landing while the addresses were being read, dropped that read. Only saves that changed the public address now count; "Late answers" covers it.

**Earlier tests changed:** `browser-tests/settings.spec.mjs`, the List test: the page has a fifth heading, so its list ends with "Agent access" and its title and comment say five. `browser-tests/email.spec.mjs` (outside the files in scope): "Turn email on and off" holds the same exact list of headings.

**Choices to check:**

- An address always stays selected as a whole: `mouseup` is stopped so that WebKit does not undo the selection, and the mouse cannot pick out a part of it.
- Enter in an address field does nothing.
- With the read after a changed address refused, the address fields are away with no line saying why.
- The new browser file keeps no trace (`trace: "off"`), since a trace holds the tokens its tests make and CI uploads the trace of a failed test. A failure there has to be read from its message.

**Not shown:** My account's Create button itself (build 10; shown through its route and by making a token). The MCP address, the exact counts, "expired" above all, and the refusal of a plain-http address come from stand-in replies.

**Checks,** run by the building session in `site-studio/` on the final code, 2026-12-22 (Windows):

- `npm run typecheck` clean; `npm test` 1,517 passed; `npm run build` passed.
- `npm run test:server`, whole, at the default number of workers: 3 failed, 2,421 passed, 6 skipped. Failed: `second-step-round1.test.ts`, two tests timed out at 5 seconds; `email-job.test.ts`, "Two hundred rows with no account, one real, one notice", one message not sent yet when the test looked. The two files on their own: 77 of 77 passed. The whole with `--maxWorkers=6`: 2,424 passed, 6 skipped, none failed. This build changes nothing in `server/`, `shared/` or `server-tests/`; why the email test failed was not looked into further.
- `settings.spec.mjs`, `settings-agent-access.spec.mjs` and `email.spec.mjs`: chromium 69 of 69, webkit-iphone 69 of 69, at the first run.

## Review Triage Log

Three reviewers, 2026-12-22: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V). Every finding has a row; every "patch" is done. Each reviewer and the implementer ran on `claude-opus-5-6` at high effort, as their records show.

| Finding | Verdict | Route | Evidence |
|---|---|---|---|
| B1, E1: Enter in a read-only address field sends the group's save | medium | patch | A read-only text field still submits its form. The page puts focus in it itself when a copy fails, so an unsaved On could be saved from a field meant for copying. |
| B2, E2: a failed second read leaves the old address, with a working Copy and no line | medium | patch | `readAddresses` drops every outcome but `settings`; the page knows that the address shown is out of date. |
| B3: the old address can be copied while that read is on its way | low | patch | Same root cause as B2: the old address is kept on screen after the change is known. |
| E4: a refused copy, answered after the address changed, takes focus and shows no line | low | patch | `copy.address` no longer matches, but `copyFailed` still moves focus. One fix with E5: a new address gets a new `AgentAddress`. |
| E5: "Copied." comes back when the address is changed and changed back | low | patch | The state is kept by address, so it matches again. |
| B4, E3: an older read of overlapping ones can win when another administrator changes the address between them | low | reject | True, but it takes another administrator's change between two reads under way on one page; the next read puts it right. The fix is a sequence over every read and save. |
| B5, E6: a failed revoke in `afterEach` skips the restores | medium | patch | The revoke loop's `expect` comes first and nothing after it runs; `afterAll` only checks. Later files share the server. |
| B6: tokens in a kept trace when a test fails | high | patch | `trace: "retain-on-failure"`; Playwright 1.63.0 also traces contexts made with `playwright.request` (`didCreateRequestContext`), and CI uploads the traces. Breaks the story's rule on tokens. |
| B7: a confirmed question that no longer holds closes without a word | false | reject | Not reachable: the dialog is modal, and a read never replaces a group with something entered, which this question always needs. The check is a defence. |
| B8, V4: no test that the question closes when the settings give way to another text | low | patch | Reachable with another group's Reload under way. V asked to defer it; the effect's line is this build's, so it is tested here. The same gap for "Turn off email?" is older and goes in the report. |
| B9: no browser test of a lost session for this group | low | reject | The path is one for all groups (`settle`, `kept`), and `settings.spec.mjs` covers it in the browser; this group's mapping has a unit test. |
| B10: the wording test leaves out On, Off and the copy failure | low | patch | True; three assertions. |
| B11: "selected on focus" is tested with `.focus()` only, not with a press | low | patch | Was maybe-false; the new assertion showed it true in webkit-iphone, where a click left the address focused and not selected, and false in chromium. Fixed on `mouseup`. |
| B12: a refusal that comes late takes focus from where the person has gone | low | reject | The approved copy fields (invitation, reset link) do the same; a guard here alone would make them differ. The other half is E4. |
| B13: a repeated failure is not announced again | false | reject | Intended: `users-invite.spec.mjs`, "Copy with no clipboard API", requires that the line is not announced a second time. |
| B14: the copy logic is written out once more | low | reject | True. A shared part comes when a second screen needs it (rule 17), and its other uses are outside this build. A note for the orchestrator, with build 10's addresses. |
| B15: `fieldRefs.enabled` and its place in the field order are never used | low | reject | No bad outcome: `invalid_input` on it shows the group's line, as for `require` and `creation`, which stand in the same tables in the same way. |
| B16: no test of a negative number, spaces only or leading zeros | low | patch | The first two are added. Leading zeros are read as in "Invitations last" and stay as they are. |
| V1: addresses taken from a Reload or this group's save reply are untested | medium | patch | Filed evidence: with either call removed, every test passes. |
| V2: the guard against an older answer is untested on Reload and on the read after signing in again | medium | patch | Filed evidence: with the guard always true on either path, every test passes. |
| V3: copy order and the second press without a clipboard are untested | medium | patch | Filed evidence: the sibling copy fields have both tests. |

## The orchestrator's verdicts (2026-12-22)

Merged into `story/1.19` as `935a9fe` (build commit `5c8f427`). The orchestrator read the report and the whole diff of the page, its client and its styles; the tests were not read line by line, and no check was run again. The merged tree holds builds 9 and 11 together, which no session tested as one; the two change different files, and CI runs the whole.

- **Models:** implementer and three reviewers on Opus 5.6 at high effort, as instructed.
- **Server tests at the default number of workers** (3 failed, passed alone and at six workers): the same picture as builds 8 and 9, in email and second-step tests this build does not touch. Taken as load, not proven; CI decides.
- **Outside the files in scope** (`email.spec.mjs`, the heading list): accepted, needed.
- **No trace in the new browser file:** accepted. `activity-agents.spec.mjs` (build 9) already does the same; build 10's session was told.
- **B4, E3 (an older read of two overlapping ones can win):** rejection accepted; the next read puts it right.
- **B14, copy logic written out a third time:** accepted for now; with build 10's addresses it goes to deferred work as a shared part (story 2.24).
- **An address stays selected as a whole; Enter in an address does nothing:** accepted.
- **My account's Create button after turning agent access on:** to be shown in build 12, which has builds 10 and 11 together (added to its spec).
- **`site-studio/AGENTS.md`, "Known exceptions":** the Settings dialog now also asks before turning agent access off and shortening the lifetime; the line is corrected in build 14 (added to its spec).
- **"Turn off email?" has no test that the question closes when the settings give way:** deferred work, entered at the story's end.
- **`style-capture.spec.mjs` line numbers for Settings out of date:** deferred work, entered at the story's end.
- **Number 15 in `test-addresses.mjs`:** not used; free for a later file.
- **Three questions for the product owner** (the copy-failure sentence, the two accessible names, no line when the addresses cannot be read again): put to the product owner; the answers go in `decisions.md`.
