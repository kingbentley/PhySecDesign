---
ticket: 13
title: 'Story 1.19, spec 13: The run on Cloudflare'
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

> **Touches a deployed installation, a token and an administrator's password, all made up for the run. Build with an Opus implementer (D-1). Owns criteria 54; supports 32.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`. The run needs the product owner's go-ahead on the day.** After: builds 1 to 12.

## Intent

**Problem:** That a count in one object's memory holds for requests over several connections is shown only on this machine.

**Approach:** A script tried against fakes first, then run once with the product owner. Builds to D-24 as ruled. **The run needs the product owner's go-ahead on the day, and their presence. The script and its tests need neither.**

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
- `deploy/acceptance/tokens.mjs`, on the parts of `sessions.mjs` and `two-step.mjs`: checks the account and that `site-studio-test-19a` does not exist; deploys; sets up; turns agent access on; makes one read-only token; sends 360 reads of `GET /api/v1/projects` at once over at least six connections, all started within 20 seconds; counts the answers; sends one request with a made-up value, never the real token, starting `ssat_` in its address, made so that Cloudflare's own guess would not hide it (fewer than two digits).
- Passes when exactly 300 answered 200 and 60 answered 429, each with a `Retry-After` from 1 to 60, and nothing else came back. If the requests took longer than 60 seconds, the run shows nothing: it waits a minute and tries once more.
- The product owner looks in Cloudflare's log for the request with the made-up value and answers "hidden" or "shown".
- The Worker is deleted in a `finally`, also after a failure or a first Ctrl+C, and its absence checked. The script prints the Worker's name at the start, for deletion by hand.
- The password and the token live in memory. The record holds counts, the spread of the waits, times and versions only.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- The go-ahead, on the day.
- A second run, another account, another name.

**Never:**
- Run against anything but the test account.
- Put the token, the password or a cookie in the output, the record or a command line.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| The fakes: all well | 300 and 60 | pass; the Worker deleted |
| 301 accepted; a 500 among them; a 429 without `Retry-After` | each | fail, with the reason |
| Slower than a minute | once; twice | again after a minute; "shows nothing" |
| Failure at each step; Ctrl+C | each | the Worker deleted, or its name printed |
| The output and the record searched for the made values | all of the above | none |

## Files in scope

New `deploy/acceptance/tokens.mjs`, new `deploy/acceptance/tokens-record.mjs`, the record in `deploy/acceptance/runs/`; new `tests/acceptance-tokens.test.mjs`.

## Tasks & Acceptance

- [x] Tests first, from the matrix, run failing.
- [ ] The work above. (The script is done; the run is still to come.)
- [x] Checks: `npm run typecheck`, `npm test`.

**Done:** the script passes against fakes; after the go-ahead, the run's record is committed and its result ruled. Without a go-ahead the build stops there and says so. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-20)

From build 5, see `decisions.md`, "Rulings made during the builds". In scope for this build:

- Check that Wrangler accepts `"redact_query_string": true` under `observability` in `deploy/cloudflare/wrangler.jsonc` (build 5 wrote it without a Wrangler call), and that Cloudflare's log of a request with a query string shows none. If the setting is not known or does not do this, say so in the report and propose the right one; do not guess.

## Build notes (2026-12-22, written before the implementation)

**Scope of this session: the script and its tests.** No go-ahead has been given, so nothing here calls Wrangler or Cloudflare, not even to read (`wrangler whoami`, `--version`, `--dry-run`): every such effect is injected and the tests use fakes and loopback stand-ins. Another build is working in `src/`, `shared/`, `server/` and `browser-tests/`: read them, change nothing there. No push. The orchestrating session commits. Models: Opus 5.6 at high effort for the implementer and the reviews (the ruling of 2026-12-21), in place of the line above.

**Code map**

- `deploy/acceptance/activity-export.mjs` and its record module and test are the nearest pattern: fixed Worker name, `--confirm-cloudflare`, injected effects, `finally`, record writer, signals, usage text that refuses and starts nothing.
- Take, do not copy: `admin-recovery.mjs` (`CONFIRM_FLAG`, `createDeployCommand`, `createWranglerRunner`, `createSourceRevision`, `monotonicNow`, `secretShaped`, `workerOrigin`), `two-step.mjs` (`ACCOUNT_NAME`, `checkAccount`, `createBrowser`, `createFreshConnectionFetch`, `isNotFound`, `readDeployLines`, `fixedMessage`, `AcceptanceError`), `smtp-prompts.mjs` (`createTerminal`, `isTerminal`), `sessions-record.mjs` (`holdsAny`, `yesNo`). An export missing from one of them may be added; their behaviour stays.
- The product's side, to read: `shared/routes.ts` (`settings`, `settingsAgentAccess`, `accessTokenCreate`, `projects`), `shared/settings.ts` (`settingsAgentAccessInput`), `shared/accessTokens.ts`, `server/installation/tokenRates.ts` (a sliding minute, 300 accepted), `server/index.ts` (`hasTokenInQuery`, asked before any route is looked up), `shared/refusal.ts`. Tests check what the script sends against the product's own schemas, as the earlier acceptance tests do.

**Readings and design**

1. *The burst.* 12 lanes, each with its own kept-alive connection and one request at a time, share 360 requests; nothing is retried. The number of connections really opened is counted from the sockets and must be at least six. A request carries `Authorization: Bearer` and no cookie, and no `Origin` is needed. Times are taken on the monotonic clock: the first start, the last start, the last answer.
2. *"Shows nothing"* when the last answer came more than 60 seconds after the first start, or a request started more than 20 seconds after the first: it waits a minute and ten seconds from the last answer (the ten for requests the server counts after they were given up) and tries once more, then stops with "shows nothing" (not a pass). Any other wrong answer (another count, another status, no answer, a 429 with no `Retry-After` or one that is not a whole number from 1 to 60, fewer than six connections) fails at once, each reason named, and is not tried again. When a burst is slow, "shows nothing" is decided first.
3. *Before the burst* at least six minutes pass after the deploy command ended (`SETTLE_MS`; two until the review, finding B1): the command puts secrets, which makes new versions, and an object that restarts on one starts its counts again. R11 saw a busy object change up to about five minutes after a deployment. Set-up, sign-in, the setting and the token are done within that time.
4. *The made-up value.* Sent as a query value to a path no route has, `/api/v1/log-check`, so that the product owner finds the request in the log by its path and the value is never printed. It starts with `ssat_`, has letters and no digit, and is not of a token's length. The answer must be the refusal `token_in_address`; the record keeps its status and code.
5. *The question.* Input and output must be a terminal, checked before anything starts. The script prints where to look and what to look for (never the value) and takes `h` hidden, `s` shown, `n` not in the log yet, which asks again. It is asked before the Worker is deleted, and has a time limit (15 minutes), after which the answer is "not answered", or "request not found" when `n` was pressed. It is asked after a burst that failed too, when the request could be sent. The run passes only with a burst that passed and the answer "hidden"; the record gives the two results apart.
6. *The clean-up.* After the deploy command was started, always: up to three times delete and check, until the Worker is gone; otherwise "Worker left deployed", the Worker's name and the manual command, and a failing exit code. Nothing is deleted when the name was in use. A second Ctrl+C prints the name and ends.
7. *The record*: `runs/tokens-‹date›.md`, never overwriting; the fields of this spec only (counts by status, the spread of the waits as least, median and most, connections, times, versions of Wrangler and the commit, the log's answer). Every printed line and the record pass the guard (`holdsAny` over all values made or read, `secretShaped`, and any text holding `ssat_`).
8. *`redact_query_string`*: checked without a Wrangler call against the installed Wrangler 4.164.0: `node_modules/wrangler/config-schema.json` has it under `observability` as a boolean ("Whether query strings are removed from request URLs in logs and traces.", default false), and its bundled code reads and sends it. A test pins that the installed schema knows the key and that `wrangler.jsonc` sets it. That Cloudflare's log then shows no query string is what the run's question shows.

**Tests** (`tests/acceptance-tokens.test.mjs`): each matrix row; the wrong account and the used name (nothing deployed, nothing deleted); a failure and an interrupt at every step after the deploy started; a delete that fails; the time limits by a fake clock; the lanes' connections against a loopback server; the real effects' arguments with a fake `spawn`; the product's own schemas; a search of all output, record files and command lines for every made value, on every scenario.

## Review Triage Log

Round 1, 2026-12-22, on the diff from `e53477f`. E: Edge Case Hunter; B: Blind Hunter; V: Verification Gap; M: the building session. No finding needed the spec's own text changed, and none is deferred.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| E1, B3 | Set-up took effect, its reply was lost, and the repeat's `setup_closed` stops the run | medium | `setupStore.ts` refuses with `setup_closed` once a user exists; the loop did not list it | fixed: after a repeat it goes on to sign-in |
| E2, B8 | An interrupt during the clean-up replaces the real reason for stopping | low | `finish` set `stopped` whenever the signal was aborted | fixed |
| E3, B9 | The second burst starts 60 s after the last answer, with no margin for requests counted after they were given up | medium | the server counts at arrival, the client's time is the give-up | fixed: 70 s |
| E4 | After an unhandled rejection the record says PASS and the process ends with 1 | low | true; no such rejection is known, the line and the exit code tell it, and the fix adds a parameter through the run | rejected |
| E5 | An interrupt while the record is written leaves a PASS | low | everything the run had to do is done by then, the Worker is gone and the result is true | rejected |
| E6 | Closing the window on Windows ends the process within seconds, before the clean-up | medium | Windows gives a closed console a few seconds; a delete takes longer | fixed by a warning in the first line; a detached delete is more than it is worth |
| B1 | The wait after the deploy is shorter than R11's five minutes | high | `architecture.md`, R11 first part: a busy object keeps the old code for about five minutes; a restart in the burst gives more than 300 | fixed: six minutes; the mistake was in build note 3 |
| B2 | The record does not show that the wait was kept | medium | the times were printed only | fixed |
| B4 | The delete is tried once | medium | `cleanup` repeated the check only | fixed: delete and check up to three times |
| B5 | One key decides the log question; `n` ends it too early | medium | `n` led straight to the clean-up | fixed for `n`, which asks again; a second key to confirm `h` or `s` rejected: what was typed before the question is dropped, the answer is printed, and the result is ruled afterwards |
| B6 | The request with the made-up value is sent once | medium | status 0 returned without asking | fixed: up to three times |
| B7 | A burst cut off is recorded as "not run", the question as "not asked" | low | both were written after the step | fixed |
| B10 | A connection counts when the headers arrive; answers for each connection are not recorded | low | the comment said otherwise | fixed for the count; the second part rejected: each lane sends one request at a time, so the share is even |
| B11, V9 | The fake replies are not held to the product's reply schemas | medium | they were written by hand and incomplete | fixed |
| B12, V6 | Only one of set-up's passing faults is tested, and not the limit | medium | shown by breaks that survived | fixed |
| B13 | Nothing is printed during the long waits | low | true, and longer now | fixed |
| B14 | The made-up value without its prefix passes the guard and the tests' search | low | 24 small letters match no other check | fixed |
| B15 | "Worker deleted: yes (delete exit 1)" | low | the line looked at the check only | fixed |
| V1 | The fake's two clocks are one | medium | a mixed-up clock survived | fixed |
| V2 | The check after Ctrl+C could stop working unseen | medium | the fake ignored `cleanup` | fixed |
| V3 | The guard is tested for the password only | medium | shown by breaks that survived | fixed |
| V4 | The command could end with 0 for a failed run, unseen | medium | shown by a break | fixed |
| V5 | The spread is checked with equal waits only | medium | shown by breaks | fixed |
| V7 | The burst's https path is never run | medium | shown by a break | fixed |
| V8 | Most of the real effects' wiring is unchecked | medium | shown by breaks | fixed |
| M1 | A placeholder in Cloudflare's log, such as REDACTED, would be answered "shown" | medium | the text called anything after the path "shown" | fixed |

## Build record (2026-12-22)

**The script and its tests are done. The run on Cloudflare has not been made: there is no go-ahead.** The status is therefore `in-progress`, not `done`: criterion 54 is shown only by the run's record. No Wrangler or Cloudflare call was made. `sprint-status.yaml` was not touched, as `SPEC.md` says.

**Built:** `deploy/acceptance/tokens.mjs` (the run), `deploy/acceptance/tokens-record.mjs` (the judgement and the record), `tests/acceptance-tokens.test.mjs` (128 tests). No other file of the product and no earlier test was changed.

**Tests first:** the record's module was written before the tests; the tests then failed for want of `tokens.mjs`. In the review's round 32 of 128 failed before the fixes. What passed at once was shown by breaks, one at a time, all restored; this is the implementer's report, and the building session did not repeat them.

**The matrix**

| Row | Shown by |
|---|---|
| The fakes: all well | "a run where all is well": the counts come from the product's own `TokenRates` |
| 301 accepted; a 500; a 429 without `Retry-After` | "a wrong burst", with four more cases |
| Slower than a minute, once and twice | "a burst slower than a minute" |
| Failure at each step; Ctrl+C | "a failure or an interrupt at each step once the deploy started" (eleven steps), "a Worker that may still be there" |
| The output and the record searched | every run in the tests, with its command lines; "what is printed and recorded" for the guard itself |

Also: the wrong account, a second account and the name in use, each with nothing deployed and nothing deleted ("before anything is deployed").

**Tried once against the real product, on this machine only:** the implementer sent the script's own requests to the built product under local `workerd`, with the deploy, Wrangler and the terminal faked: 300 accepted, 60 refused over 12 connections, and the made-up value refused with `token_in_address`. That was before the review's fixes, was not repeated, and its harness was deleted.

**`redact_query_string`:** the installed Wrangler 4.164.0 knows it under `observability`, by its own schema, and reads and sends it, by its bundled code. No change to `wrangler.jsonc` is needed. What Cloudflare's log then shows is not shown yet.

**Not shown, and needing the run:** the limit on Cloudflare over several connections (criterion 54); the 429s' `Retry-After` there; Cloudflare's log without the query string (supports 32); HTTPS to a real address, the real deploy and delete, and the question in a real Windows terminal.

**Known limits:** a 429 is judged by its status and `Retry-After`, as the spec says, not by its code, so one from Cloudflare itself would count. If the installation object restarts during the burst all the same, more than 300 are accepted and the run fails; the record's time since the deploy helps to tell this. E4, E5 and the parts of B5 and B10 named above.

**Checks, by the building session**

| Check | Untouched tree (`e53477f`) | Final code |
|---|---|---|
| `npm run typecheck` | clean | clean |
| `npm test` | 1,563 passed, 0 failed | 1,691 passed, 0 failed |
| `npm run build` | not run | exit 0 |

The known ENOENT did not occur. No text shaped as a token is in the code, the tests or the logs.

**Models,** read from each subagent's record: the implementer (also the review's fixes), the Blind Hunter, the Edge Case Hunter and the Verification Gap reviewer each ran on Opus 5.6 (`claude-opus-5-6`) at high effort. The reviewers read the code before the fixes; the building session read the fixes.

## The orchestrator's verdicts on the script (2026-12-22)

Read: the report and `deploy/acceptance/tokens.mjs` whole. Not read: `tokens-record.mjs` and the tests line by line. No check was run again. The run itself has not been made.

- **Models:** the implementer and the three reviewers on Opus 5.6 at high effort, as instructed. Accepted.
- **No Wrangler or Cloudflare call** was made by the session, by its report; the script refuses without its flag and without a terminal, so an agent's shell cannot start it. Accepted.
- **Review:** 30 findings, 28 fixed (two in part), 2 rejected (E4, E5), one more found and fixed by the session. Accepted. The fixes had no second review.
- **The session's choices beyond the spec:** six minutes between the deploy and the burst (R11); a burst whose requests did not all start within 20 seconds shows nothing; the made-up value sent to a path no route has; any answer but "hidden" fails the run. Accepted.
- **Status `in-progress`** until the run: accepted. The Jira subtask stays In Progress.
- **"No commit hooks installed"** in this repository: noted; the rule is that none is skipped, and none was.
- **Known limits:** a 429 from Cloudflare itself would count as one of the 60; an object that restarts during the burst fails a good run. To the run's record if either is seen.
- **Still to show, by the run only:** criterion 54 on Cloudflare; the log without the query string; the real deploy and delete. The run needs the product owner's go-ahead and presence, in their own terminal.

## The run (2026-12-22)

Made by the product owner in their own terminal, with their go-ahead, from `story/1.19` at `d490f80`; record `site-studio/deploy/acceptance/runs/tokens-2026-12-22.md`. Read by the orchestrator.

- **Result: PASS.** One burst, 360.0 s after the deploy: 300 answered 200 and 60 answered 429, none without an answer, every `Retry-After` 59 s, over 12 connections; the last request started 1.6 s after the first. Criterion 54 is shown on Cloudflare.
- **Cloudflare's log: hidden.** The product owner found the request for `/api/v1/log-check` (status 400, `token_in_address`) in the Worker's log; its address ended at the path in every place it stood. The orchestrator saw the entry and agrees. Supports criterion 32; `redact_query_string` works as configured.
- **Clean-up:** the Worker `site-studio-test-19a` deleted (exit 0) and confirmed gone, by the record. The orchestrator made no Cloudflare call to check it again.
- Wrangler 4.164.0; no local changes. The record holds counts, times and versions only.
- Status set to `done`.
