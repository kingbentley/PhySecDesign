---
ticket: 4
title: 'Story 1.18, spec 4: The real run: experiment R13 on both hosts (gate)'
type: 'chore'
created: '2026-12-18'
status: 'done'
route: 'dispatch'
baseline_revision: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/wording.md'
---

> **Touches a real mailbox's password and a deployed installation: build with an Opus implementer. Owns criteria 2, 3, 12 and 13.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build`.**
> **The run needs the product owner's go-ahead in that session, for D-1 and D-2 as ruled, and their presence.** The script and its tests need none.

## Intent

**Problem:** Nothing shows a complete delivery from Cloudflare.

**Approach:** A script tried against stand-ins first, then one session with the product owner. Builds to D-1, D-2, D-5 (its open point), D-21.

## Boundaries & Constraints

**Always:**
- `deploy/acceptance/smtp.mjs`, in the manner of `admin-recovery.mjs`: every outside effect passed in, refuses to start without `--name` (a throwaway name) and `--confirm-cloudflare`, checks the account is "PhySec Site Studio" and that neither Worker exists, deletes both in a `finally`, checks they are gone, and writes the record.
- The product owner runs it in their own terminal. It asks at hidden prompts for the mailbox's address, user name and password. The provider's host is a constant in the script, as D-2 is ruled, and is shown before the prompt. It refuses to run when input is not a terminal. The script itself never puts these values in an argument, an environment variable, a file, the output or the record; the installations store them as the product does. A line that would hold one, or its base64, is withheld.
- Phase 1, Cloudflare: deploy; set up with a generated administrator whose email is the mailbox; save the server for port 465, send a test; save for 587, send a test; a wrong generated password; the provider's server by its number, once for each form, with a generated password (its certificate then names another host). The settings read answers `cloudflare`. Then D-21's routes and probe.
- Phase 2, self-hosted: the same build under `workerd` with `config.capnp` unchanged, its public address a loopback one, its storage in a fresh temporary folder and its deployment key only in the child's environment; the same two messages and three refusals; the read answers `selfhost`; the probe.
- Clean-up, in a `finally` and on an interrupt (Ctrl+C), as `admin-recovery.mjs` handles one (the names and the folder are printed at the start, for a clean-up by hand): save Off on each installation, delete both Workers, stop `workerd`, delete the folder, check that all are gone, and say plainly what could not be deleted.
- Each message's subject names the host and form through the installation's generated name, so the product owner can tell the four apart. The script asks for each: arrived, in spam, or not there.
- The record, `deploy/acceptance/runs/smtp-‹date›.md`: commit, versions, times, the provider's host, outcome, number, step and duration of each attempt, the product owner's answers, whether Cloudflare's log showed the reason for the refused certificate (the script stops before the clean-up and asks; the product owner looks in the dashboard; the script starts no log reader, and after an interrupt it does not ask), D-21's two results, the deletion, and what was not shown.
- The wrong password is tried once for each host, so that the provider does not lock the mailbox.
- Afterwards the product owner removes the app password or the mailbox; the record says that they confirmed it.
- A pass is D-1's: on each host both forms delivered, and `secure_failed` for the wrong certificate with both. A refusal counts only for a form that delivered on that host. A sign-in sent to a server with a wrong certificate fails the gate; `not_reached` there is "not shown".
- If Cloudflare's log does not hold the reason, the line in `wording.md` needs a ruling before build 6; say so in the hand-over.
- The result goes to the product owner: pass on both hosts, or not. Only their ruling opens builds 6 and 7. One form missing on a host goes back to them with D-1's choices, not decided here.
- D-21's probe is a small Worker beside the password probe in `deploy/probe/`: a Durable Object reads the clock, hashes a generated password, reads the clock again, and answers the two readings' difference and nothing else.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Run anything against Cloudflare or a real mail server before the go-ahead.
- Use any account but "PhySec Site Studio", or leave a Worker behind.
- Ask for the password in a chat, or accept one given there.
- Change product code. A fault found goes back to its build.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Stand-in run | every effect replaced | the whole order, the record, nothing secret in output or record |
| Failed or interrupted at each step | a stand-in that fails there; an interrupt there | email saved Off, both Workers and the folder deleted; the record says where it stopped |
| A secret in a line | a stand-in that echoes one | withheld |
| Wrong account, or a Worker of that name exists | stand-ins | stops before anything is deployed |
| Not a terminal | input from a file | refuses |
| The run (3, 12, 13) | real | the record, pass or not for each host |

## Code Map

New `deploy/acceptance/smtp.mjs`, its pure helpers beside it, `tests/smtp-acceptance.test.mjs`, the record; `deploy/probe/` (a second probe and its configuration).

## Tasks & Acceptance

- [x] Tests first, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run build`, and the run itself once approved.

**Done:** the stand-in rows pass; then, after the go-ahead, the record is committed and the product owner's ruling on the gate is in `decisions.md`. Without a go-ahead the build stops after its stand-in rows and says so. Each change to an earlier test is listed in the build record with its reason.

## Review Triage Log

Review of 2026-12-19 by the workflow's three layers, each a subagent started on `opus` at medium effort: Blind Hunter (B, 14 findings), Edge Case Hunter (E, 9), Verification Gap (V, 8 gaps, shown by changing a copy, and 1 other, O). S is this session's own. None is `high`; none needed a change of the spec.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| S1 | Arrival and readability are one question | medium | True: an arrived message with a garbled subject had no honest answer | patch |
| B1 | A failure on Cloudflare skips the self-hosted half | medium | True: both sit in one `try`. The session with the mailbox is made once | patch; a failed deploy still stops the run |
| B2, E7 | A wrong host kind is told only beside the table | medium | True. Criterion 6 relies on this reading; it is not part of D-1's pass | patch: said in the result; the gate is unchanged |
| B3 | A wrong password that is not refused is told only in the table | medium | True | patch, the same way |
| B4, E8 | The record states a configuration and a made-up user that were never used | low | True for a run stopped early | patch |
| B5, V6 | The clock probe is compiled and run by no check | medium | V broke it in five ways; all passed | patch: one server test, a file beyond the Code Map |
| B6 | The self-hosted configurations were never tried under `workerd` | low | No standing check does, but the implementer ran both with the real build, and V served the probe's | rejected: a preflight in the script is more than the one run needs |
| B7 | Closing the window leaves `workerd` running with the mail details | medium | True: Windows sends `SIGHUP`, which nothing handled | patch |
| B8 | The exit code of an unhandled rejection is overwritten | medium | True | patch |
| B9, E5 | The check that a user name is not ordinary text covers part of the text only | low | True, and simple to widen. A user name that is an address cannot meet it | patch |
| B10, E9 | Another process could take the port just before `workerd` | low | Needs a local program to take that very port within milliseconds and to answer HTTP | rejected |
| B11 | What is typed between prompts is shown | medium | True: a password pasted too early would stand on the screen | patch: a warning at the start |
| B12 | A failure before the start gives the wrong advice and hides the cause | low | True | patch |
| B13 | The table of failures accepts a swallowed one | medium | True: exit 0 passed for any call | patch |
| B14, O1 | A test's comment promises a case that is missing; a variable is misnamed | low | True | patch |
| E1, E2 | Escape pressed alone, then a value beginning with `]`, `P`, `_`, `^`, `O` or `[`, loses characters | low | True. An app password of this provider has small letters only; Ctrl+C at a prompt leaves nothing deployed | rejected |
| E3 | Listeners stay if raw mode cannot be set | low | The run ends there | rejected |
| E4 | An interrupt during a send leaves the record saying "not tried" | medium | True: the attempt was noted only after its answer | patch |
| E6 | Ctrl+C at the last question still exits 0 | false | By then the evidence, the clean-up and the record are complete, and the record says "not confirmed" | rejected |
| V1 | The long limit of a test message's request is not shown to be used | medium | The short one put in its place: all passed | patch |
| V2 | A clean-up that answers "still there" is untested | medium | The answers ignored: all passed | patch |
| V3 | A deploy that fails by its exit code is untested | medium | The checks removed: all passed | patch |
| V4 | Several lines of the record are unasserted | medium | Each falsified: all passed | patch |
| V5 | The real effects' wiring is run by no test | medium | The clock and the interrupt handler removed: all passed | patch |
| V7 | Set-up's two refusals while the secret spreads are untested | medium | Both conditions removed: all passed | patch |
| V8 | `killNow`, the assets folder and `detached` are unasserted | low | True; `detached` matters only off Windows, where the run is not made | patch for the first two |
## Build Record

Building on branch `claude/story-1-18-build-4-3035c2`, from `story/1.18` at `2f97512` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run.

**This build has two parts. The implementer makes part 1 only:** the script, its helpers, the second probe and the tests, with every outside effect replaced. Part 2, the real run, waits for the product owner.

### Notes for the implementer

How this session reads the points the spec leaves open:

- **Names.** `--name` is the installation's Worker and must be a throwaway name ending in `a` (D-1: `site-studio-test-18a`). The probe's Worker is the same name with that last `a` as `b` (`site-studio-test-18b`). Both are checked absent before anything is deployed.
- **Reuse.** Import what `two-step.mjs` and `admin-recovery.mjs` export (account check, `isNotFound`, `createBrowser`, `createFreshConnectionFetch`, the deploy and Wrangler factories, `createSourceRevision`, `killTree`, `readDeployLines`, `deriveWorkerAddress`); change neither file. One Wrangler runner for each Worker. `wrangler deploy` for the probe must always carry `--config` and `--name`; a deploy without them is refused, as `delete` is.
- **The provider's host** is a constant, `smtp.gmail.com` (D-2), shown before the prompts. No option changes it. A test never writes it as a literal: it imports the constant.
- **Prompts** (a small raw-mode reader of its own, the streams passed in): nothing typed is shown, not even its length. Backspace works; a paste ends at its first line break and the rest is dropped; escape sequences are ignored. **In raw mode Ctrl+C arrives as the character 3, not as a signal: it must do what SIGINT does.** Raw mode is always put back. Both the input and the output must be terminals. They come after the safety checks and before the deploy, so that nothing is deployed if they are abandoned.
  - Address: checked lightly, asked again if not valid. User name: Enter takes the address; shorter than 6 characters is asked again (it could not be told from ordinary text). Password: white space is removed, since Google shows an app password in groups; 8 to 256 characters; not equal to the user name. What was typed is never repeated in a refusal.
  - Questions after the sends are answered with one key each. Only the chosen answer's fixed words are printed or recorded, never free text.
- **Secrets, for every printed line and the record:** address, user name, password (as typed and without spaces), every generated password, deployment keys, set-up codes, cookies; each also lower-cased, in base64 and base64url, JSON-escaped and percent-encoded; and the base64 of `\0user\0password`. Compare without regard to case. Keep `secretShaped` too (a commit id of 40 characters passes it). The server's reply words are not printed or recorded at all.
- **The administrator** has the mailbox's address as email and a generated password. The name of the installation becomes the message's subject ("Test message from ‹name›"), so the script saves a new name (`POST /api/v1/settings/installation`, with the group's version) before each of the four messages. The name holds the host, the port, a few random letters for this run and accented letters, and is long enough (at most 80 characters, NFC) that the subject needs more than one encoded word. The script prints the subject and the body's sentence to compare with. The Worker's name is separate and stays plain.
- **The order on a host:** set up; sign in; read the settings (the host's kind); for each form: name, save, test; then one wrong generated password, with the right server, by a form that delivered, else port 465; then the server by its IPv4 number (looked up once on the workstation, passed in), both forms, each with a new generated password. So the mailbox's own password is no longer stored after the fifth save. The questions about the two messages come after the refusals, which gives them time to arrive; the script says to look in spam and to wait a few minutes before answering "not there". A message that ended `accepted`, `unconfirmed` or without an answer is asked about; one that certainly was not sent is not.
  - **Do not lock the mailbox:** if the server refuses the sign-in with the typed password, that password is not tried again on that host and the wrong-password attempt is left out there; the number attempts and the other host still run. The record says "not tried" and why.
  - Saves are tried again while a new Worker version or its secret spreads (no answer, 404, 5xx, the deployment key refusals), within a limit; a save whose version moved is read again. A test message is tried again only for a refusal that certainly sent nothing (the deployment key refusals, 404), never after no answer or a 5xx.
  - A test message's request waits 70 seconds at least. An interrupt ends the waiting at once.
- **Judging the number attempts:** `secure_failed` is the refusal wanted. Any outcome that can only come after encryption was up (`accepted`, `unconfirmed`, `sign_in_not_offered`, a refusal at `sign_in` or later; for the form "from the start" also a refusal at `greeting` or `hello`, and `not_smtp`) means that the wrong certificate was taken: the gate fails. Everything else is "not shown". A refusal counts only for a form that delivered (arrived or in spam).
- **The result** is given for each host: "pass", "not a pass: the wrong certificate was taken", or "not a pass", with what is missing, and whether it is a case that goes back to the product owner with D-1's choices (one form only, or a wrong certificate not shown). The exit code is 0 only for a pass on both hosts with the clean-up confirmed and the record written. D-21's results are recorded and do not decide the gate.
- **D-21's routes:** the six paths and methods of `shared/testRoutes.ts`, and a made-up path beside them as a control; every one must answer as the control does, "not found". A test compares the script's list with the paths in that file.
- **D-21's probe:** `deploy/probe/clock.ts` and `deploy/probe/clock.wrangler.jsonc`, with the app's compatibility date and flags (a test compares them). One Durable Object class (SQLite, as the plan needs); the app's own `hashPassword` with a password generated in the object; the answer is `{ "differenceMs": n }` and nothing else. Called three times on each host. Under the self-hosted runtime it is bundled with `wrangler deploy --dry-run --outdir`, as `probe.mjs` does, with a small configuration of its own in the run's folder.
- **Self-hosted:** the deploy command has just made `dist/`. The run's folder (fresh, under the system's temporary folder, its path printed at the start) has the repository's shape: `deploy/selfhost/config.capnp`, `dist/worker/index.js`, the storage. Set-up cannot be completed without a set-up code, and the delivered configuration has no binding for one. So the folder's copy gains **one line and nothing else**: a `SETUP_CODE` binding read `fromEnvironment`, so that no code stands in any file. Code and deployment key are given only in the child's environment. The delivered file itself is not changed, and its network is the delivered one. The record says so. `workerd`'s output is held in memory, never printed; the record says only whether it held `NotValidForName` or `UnknownIssuer`.
- **The log question** comes after both hosts' attempts and before the clean-up: the script prints the UTC times of Cloudflare's two number attempts and where to look (the dashboard, the Worker, Observability), and takes yes, no or "could not tell"; after yes, whether it read `NotValidForName` or something else.
- **Clean-up**, each step independent of the others' failure and of the interrupt: Off on each installation where a save was ever started (read the version first; sign in again if the session is gone; a short limit); delete both Workers if their deploy was started; stop `workerd`; delete the folder (Windows may hold a file for a moment: try again); check each. What could not be confirmed is named plainly, with what to do by hand.
- **The record is written before the last question** (has the app password or the mailbox been removed?), and that answer is then added to the same file. If the window is closed at that point the record exists and says "not confirmed". After an interrupt nothing is asked.
- **What the run cannot see** goes under "Not shown": whether the server ever answered with a number alone (the product's answer does not tell); `expectedServerHostname` (the product does not give one, so the number attempts show what each host does without it).
- **Durations** by the monotonic clock, wall time only for the UTC stamps.

Rules for this build: no Wrangler command, no Cloudflare call, no mail server, no lookup of a real name; nothing of the script's `main` is run beyond its refusals. No real address, password, key or code in any file; tests make up their values, with addresses ending `.test` or `.invalid`, and compare booleans so that a failing check prints none. New files only, as the Code Map says; no product code (`server`, `shared`, `src`), no `package.json`. Do not touch this spec's folder, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Start no subagent. Commit and push nothing. Run the new tests and see them fail before writing the code, and report how they failed. Cover every row of the matrix but "The run"; "failed or interrupted at each step" means a table over all steps, each failing and each interrupted, the prompts, the questions and the clean-up included. The Git Bash shell hangs on this machine: use PowerShell.

### Part 1 built 2026-12-19; the real run not made

By `bmad-build` (BMAD 6.12.4). Implementation and review fixes by one subagent on `opus`, with no effort named; the three reviewers on `opus` at medium effort. The status stays `in-progress` until the run and the ruling on the gate. `sprint-status.yaml` and `deferred-work.md` were not changed.

- **Tests first** (as the implementer reported): the whole new file failed before the code, because the script did not exist; no single test was then seen failing for its own reason. Afterwards the implementer broke 11 guarded lines, and 44 more with the review's fixes, one at a time. One gap found so was closed; two survivors remain, each doubled by a second guard.
- **Checks** in `site-studio/`, by the building session on the final code: `npm run typecheck` clean; `npm test` 1,429 passed; `npm run build` passed; `npm run test:server` 102 files, 2041 passed (run because of the new `clock-probe.test.ts`).
- **Rehearsed** by the building session on the final code: the whole run with the real effects, the built app under `workerd` standing in for both hosts, Wrangler and the prompts replaced, and the mail host rewritten to 127.0.0.1, which the runtime blocks. Set-up, saves, sends (`not_reached`, as they had to be), the routes, the probe, email off, and the stop and the deletion worked; neither the address nor the password showed in the output or the record. That script is not kept.
- **Earlier tests changed:** none. One file beyond the Code Map: `server-tests/clock-probe.test.ts`, so that the probe is compiled, type-checked and run by a check.

**Readings added while building:** the attempts by number use a made-up user name as well; a failure (not an interrupt) on Cloudflare after the deploy does not cost the self-hosted half its turn; after a failure the questions are still asked; on port 465 a number attempt that ends as `connection_lost`, or waiting for a reply, counts as "not shown", with "look closer" beside it; the exit code is also 1 if a line was withheld.

**Not shown:** anything on Cloudflare or with a real mail server; the real deploy and the probe's build by Wrangler from this script; the lookup of the provider's number; the prompts, Ctrl+C and closing the window in a real Windows terminal (only with stand-in streams).

### Part 2, the real run, made 2026-12-19; the gate not ruled

The product owner ran the script twice in their own terminal, from commit `11a724e`. That they had finished reached this session through the orchestrator. Records, in `site-studio/deploy/acceptance/runs/`: `smtp-2026-12-19-failed-first-run.md` (the account's normal password was typed, refused with 535 on both hosts; renamed, with a note at its top) and `smtp-2026-12-19-2.md` (with an app password, as the script wrote it). Both were searched for addresses and secrets before the commit; they hold none.

| Second run | Cloudflare | Self-hosted |
|---|---|---|
| Both forms delivered, subject and text right | yes | yes |
| Wrong password | refused, 535 at `sign_in` | refused, 535 at `sign_in` |
| Server by its number, both forms | `connection_lost`, no step: **not shown** (the same in the first run) | `secure_failed`; the log held `NotValidForName` |
| Result by D-1 | **not a pass**, goes back to the product owner | pass |

- **Cloudflare's log** did not show the reason, so the line in `wording.md` for a failed secure connection on Cloudflare needs a ruling before build 6.
- **D-21:** on Cloudflare every test route answered "not found". The clock did not move over a password hash inside a Durable Object there (0 ms three times); self-hosted it moved by 205 to 208 ms.
- **Clean-up** confirmed by the script in both runs; the product owner confirmed that the app password or the mailbox was removed.
- The status stays `in-progress`: the gate is the product owner's to rule.

### Addendum 2026-12-19: the script reads a connection dropped while securing

The product half is the addendum of `3-sending-by-smtp.md`; the same branch, baseline `4d5e6ba` and rules. A third run follows, made by the product owner. The parts above stay as they are. Files: `deploy/acceptance/smtp-record.mjs`, `deploy/acceptance/smtp.mjs`, `tests/smtp-acceptance.test.mjs`.

- `judgeNumber` gains a fourth answer, for `connection_lost` with step `secure`, on both forms: "dropped while securing, no sign-in sent". Neither "refused" nor "taken". `connection_lost` without a step stays "not shown".
- `judgeHost`: where both forms delivered and each attempt by number is "refused" or the new answer, with at least one new answer, the result is "pass only if the product owner rules that a connection dropped while securing counts as a refusal (D-1)"; `missing` names each form it applies to; it goes back to the product owner. Never a plain "pass"; the exit code is 1. "Taken" wins over everything, as now. Where a form did not deliver or an attempt is "not shown", the result stays "not a pass", and a dropped attempt of a form that delivered is named in `missing` too. `complete` decides `goesBack` as now.
- The record shows `secure` in its Step column for these rows, and its Result section says which case applied. The line "goes back to the product owner" names the question to rule in this case, and D-1's choices in the others, in the record and in the last printed lines alike.
- `sampleOf` in `smtp.mjs` must also produce the new fixed words, since the check that a user name is not ordinary text reads them there.
- Nothing else in the script changes: prompts, clean-up, guard, the fixed mail server.

Cases to test: the new answer on both forms; one new and one "refused", in both orders; a new answer beside "taken", beside "not shown", and beside a form that did not deliver; a run cut short; whole stand-in runs with the new answer on one host (exit code 1, the record's row, Result section and printed line) while the other passes; the sample of words.

- [x] Tests first, each seen failing for its own reason.
- [x] The work above; each change to an earlier test listed with its reason.

**Rules for the implementer (both addenda):** no Wrangler command by hand, no Cloudflare call, no mail server but the stand-in, and never run `smtp.mjs` itself beyond its refusals. No real address, password, key or code in any file; checks on what the stand-in received compare booleans. Touch no other file: not `decisions.md`, `wording.md`, this spec's folder, `package.json`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Start no subagent. Commit and push nothing. Run the affected test files, `npm run typecheck` and `npm test` while working; the building session runs every check afterwards. The Git Bash shell hangs on this machine: use PowerShell. Report how each new test failed before the code.

**Built 2026-12-19**, with the product half; models, checks, the review's log and two questions for a ruling are in the addendum of `3-sending-by-smtp.md`.

- **Tests first** (as the implementer reported): the 14 new tests of `smtp-acceptance.test.mjs` all failed before the code: "not shown" for the attempt, "not a pass" or no mention of the drop for the host, and the new words accepted as a user name. No earlier test was changed.
- **Besides the new case:** the last printed line for a host that goes back now spells out D-1's choices, as the record always did, since both use one function.
- The third run is not made, and the gate is not ruled.

**Changed later on 2026-12-19**, by the orchestrator's ruling on B1, E1 and V1 (Claude, accepted on the product owner's instruction; on the script's judging, not on the gate). It replaces "`connection_lost` without a step stays 'not shown'" above for port 465:

- `judgeNumber`: on port 465, `connection_lost` without a step is "taken", since it can only come once the greeting was read over encryption. On port 587 it stays "not shown": it may have come before STARTTLS.
- `timed_out` at `reply` on port 465 stays "not shown". The same reasoning does not hold there: the greeting itself may never have come, so it does not show that anything was read over encryption. It is now the only case marked "look closer", and the words say so: "a reply over encryption did not come in time".
- B2 and E2 (a drop in the middle of the first secured reply) are accepted as they are.
- **Tests first:** four tests of `smtp-acceptance.test.mjs` were changed and failed before the code: the attempt's answer (two), the whole run with a lost connection on port 465 (now "taken"), and the "look closer" words. No test was added beside them.
- **Checks:** `npm run typecheck` clean; `npm test` 1,443 passed. No product code changed. Made by the building session itself (Opus 5.5), with no review round, as the orchestrator said.

## Orchestrator's verdicts (2026-12-19; Claude, accepted on Kevin's instruction)

Merged into `story/1.18` as `9c0a6f6` from `claude/story-1-18-build-4-fix-28e7dd` at `71f64fa` (build 4 `11a724e`, records `4d5e6ba`, the fix `c4f1039`, the script's judging `1390a2d`, the last records `71f64fa`); the merged tree equals the branch's tree.

**Checked by the orchestrator:** the three script files of `11a724e` read line by line; the product-code and script diff of `c4f1039` and of `1390a2d` read line by line; all four run records read. The test files were not read. The sessions' checks were not rerun: the fix's full checks ran on `c4f1039` (typecheck clean, 1,443 unit, 2,050 server, build and `smoke:selfhost` passed), typecheck and the unit tests again on `1390a2d`; `71f64fa` adds records only. Browser tests were not run for the fix (no page, wording or schema changed).

**The gate:** ruled a pass by the product owner on 2026-12-19 ("Yes to both."); the ruling, the line for Cloudflare and limits 15 to 17 are in `decisions.md` and `wording.md`. The status of this spec is done.

**Runs:** four, all by the product owner in their own terminal. 1: the account's normal password, refused (kept as the failed first run). 2: delivered on both hosts; on Cloudflare the attempts by number were a lost connection without a step. 3: by mistake from the old folder, before the fix; the same as 2. 4: on the fix (`1390a2d`); on Cloudflare both attempts by number dropped while securing, no sign-in sent. Clean-up confirmed by the script in each; the orchestrator saw no leftover folder or `workerd` process, and did not look in Cloudflare.

**Readings of build 4 (its report's five):** all accepted. The temporary copy of `config.capnp` with one `SETUP_CODE` binding is the only way to set up under the delivered file and is said in each record.

**Review findings left open, accepted:** build 4's six rejections (its report); the fix's B2/E2 (a drop in the middle of the first secured reply reads as dropped while securing; no sign-in is sent either way), B3 to B6, B8 to B11.

**Notes carried on:**
- Build 5: the standing check should produce `connection_lost` with the step `secure` against the stand-in under the self-hosted runtime if that is cheap; the README says where the log shows why a secure connection failed (self-hosted only) and that Cloudflare shows none (limit 15).
- Build 6: the new line of `wording.md` for a connection closed while securing; the stored failure has no step, so `emailFailure` must take it if the last failure is to say so; the comment above `settingsEmailTest` in `server/installation/Installation.ts` does not name the step.
- Story 1.6 (from D-21): inside a Durable Object on Cloudflare the clock did not move over a password hash (0 ms, three calls, in each run); self-hosted it moved by about 210 ms. Every test route of story 1.8 answered "not found" on the deployed installation.
- After the story's pass the orchestrator adds outgoing sockets to AD-16 (D-24), through the architecture's own change route.
- Seen in Cloudflare's log by the product owner: the Durable Object ran another script version id than the stateless Worker in the same second, as R11 found. Same code in both; no effect on the result.
- Whole-story review: limits 14 to 17 go into the accepted limits.

**Not verified:** that the certificate was the reason for the drop on Cloudflare; another mail provider or Cloudflare location; Linux, Docker and CI; the hidden prompts were used four times in a real Windows terminal and worked, once taking a stray key at the user-name prompt.
