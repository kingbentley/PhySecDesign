---
title: "Story 1.13, spec 5: Evidence on Cloudflare"
type: 'chore'
created: '2026-12-07'
status: 'in-review'
route: 'dispatch'
baseline_commit: 'b86911a'
story_key: '1-13-recovery-when-the-only-administrator-is-locked-out'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/acceptance-trace.md'
---

> Builds to D-14 as ruled. Needs specs 1 to 4 merged into the story branch. Owns criterion 14. Kevin's decision built here: D-14. **Frozen 2026-12-07 on the rulings (all option (a)); ready for `bmad-build`.** As ruled, the deployed run is part of the story; it still happens only with Kevin's go-ahead at the time, from his workstation, on the "PhySec Site Studio" test account.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Criterion 14 needs a deployed Cloudflare installation: the code must work within 60 seconds of the command finishing.

**Approach:** A runner script in `deploy/acceptance/` (the pattern of story 1.5's spec 9) on a throwaway Worker, three timed runs, a run record with no secret in it.

## Boundaries & Constraints

**Always:**
- Kevin gives the go-ahead at the time of the run, and approves its Worker name; it runs from his workstation, with Wrangler as pinned, signed in to the "PhySec Site Studio" test account.
- `deploy/acceptance/admin-recovery.mjs`: deploys with `npm run deploy:cloudflare -- --name <test worker>`, sets up with a generated throwaway administrator (password and set-up code in memory only), then three times: runs `recover:cloudflare` with `--name` and `--url`, reads the code from its output in memory, notes the exit time, posts the use once a second with the app's header and origin and a fresh generated password until `{}` or 60 s; records seconds to success and each reply code seen; then one more use of the same code (expect `admin_recovery_used`); signs in once with the newest password to confirm. At the end deletes the Worker.
- Run record `deploy/acceptance/runs/admin-recovery-‹date›.md`: date, Wrangler version, Worker name, per run the seconds and reply codes; no code, password, hash or cookie.
- Both commands are spawned with standard output piped and parsed in memory, never inherited or echoed: the deploy command prints the deployment key and the set-up code (review A8).
- `tests/admin-recovery-acceptance.test.mjs`: the runner's parsing and timing with stand-ins (no network), and that no 24-symbol or 43-character value reaches its output or the record.

**Ask First:** everything that touches Cloudflare; a rerun after a failure.

**Never:** a real installation; keeping the Worker; printing a secret.

## I/O & Edge-Case Matrix

| Scenario | Expected |
|---|---|
| Three runs | each use answers `{}` within 60 s of the command's exit |
| Window replies | `admin_recovery_replaced`, `admin_recovery_not_issued`, `admin_recovery_code_wrong` or `admin_recovery_wait` before success noted, not failures |
| Second use | `admin_recovery_used` |
| Sign-in | the last password signs in without a second step |
| Clean-up | the Worker is gone from the account |

</frozen-after-approval>

## Code Map

- `deploy/acceptance/two-step.mjs` (story 1.5 spec 9's runner, the pattern; its `SETUP_CODE_LINE` parse at 403); `scripts/recover-administrator.mjs`; `scripts/deploy-cloudflare.mjs`.
- New: `deploy/acceptance/admin-recovery.mjs`, `tests/admin-recovery-acceptance.test.mjs`, the run record.

## Tasks & Acceptance

**Acceptance Criteria:** Criterion 14: → "Three runs", with the run record.

**Deliberate breakages:** starting the timer before the command exits; writing the code to the record.

## Verification

`npm test` (runner unit test); the deployed run as above.

## Done looks like

The run record shows three passes; a failure goes back to the orchestrator with the record.

## Build Record

**Status: built, evidence pending.** The runner and its unit test are built and pass. The deployed runs have not been made: they need Kevin's go-ahead and his approval of the Worker's name at the time of the run. Criterion 14 and the run record stay open, and this spec stays `in-review` until the record shows three passes.

- Built on `claude/story-1-13-build-5-67f34c` from `eee9d6c` (spec 4's merge into `story/1.13`). The review diff is against `eee9d6c`, not the frontmatter's `baseline_commit` (`b86911a`, which predates every spec of this story).
- New: [admin-recovery.mjs](../../../../site-studio/deploy/acceptance/admin-recovery.mjs) (the runner), [admin-recovery-record.mjs](../../../../site-studio/deploy/acceptance/admin-recovery-record.mjs) (the record's fields and markdown, as story 1.6's `sessions-record.mjs`), [admin-recovery-acceptance.test.mjs](../../../../site-studio/tests/admin-recovery-acceptance.test.mjs) (41 tests, stand-ins only).
- Command line, in `site-studio/`: `node deploy/acceptance/admin-recovery.mjs --name <throwaway test Worker> --confirm-cloudflare`. Without both, or with a name that is not `site-studio-test-` and short lower-case words (40 characters at most), it prints its usage line, exits 2 and starts nothing.
- Implemented directly, not through step 3's context-free subagent: the dispatch could not carry the hard limit that nothing may touch Cloudflare in this build.
- Matrix rows and their tests (all ran and passed, against stand-ins):
  - **Three runs:**
    - "three runs pass, each within 60 s of the command's exit…"
    - "the 60-second timer starts only when the recovery command has exited"
    - "a success that arrives just past 60 s fails…"
    - "a use not accepted within 60 s of the exit fails the run…"
  - **Window replies:**
    - "each window reply the matrix names is noted, not a failure"
    - "any other reply in the window is recorded and fails the run…"
  - **Second use:** "the second use of the same code: used or not issued is refused as expected; a success or anything else fails" (see doubt 1).
  - **Sign-in:** in "three runs pass…" (the newest password, no second step).
  - **Clean-up:**
    - "the Worker is deleted after an unexpected error…"
    - "…after a failed set-up"
    - "…after a failed deploy"
    - "a delete that fails is recorded as not confirmed…"
    - the three interrupt tests
  - **No secret reaches the output or the record:**
    - `assertNothingSecret` in the main runs: no 24-symbol code, bare or grouped, and no 43-character value.
    - "a line or a record that would hold a known secret is withheld…"
- Deliberate breakages, each run before and after the review patches, then reverted (checked with `cmp`):
  - **Starting the timer at the command's start instead of its exit** was caught by:
    - "the 60-second timer starts only when the recovery command has exited";
    - "three runs pass…";
    - "a use not accepted within 60 s…";
    - after the patches, also "a success that arrives just past 60 s…".
  - **Writing the code into the record** (a `code` field kept by the record builder and shown in the table) was caught by:
    - "the record keeps only its own fields";
    - "the markdown holds … no secret";
    - "three runs pass…" and nine others. The runtime guard withholds such a record, so every whole-run test fails.
- Rulings on the two doubts below (Claude, accepted on Kevin's instruction, 2026-12-09, from the orchestrator):
  1. **The second use: accepted as built.** `admin_recovery_used` and `admin_recovery_not_issued` both count as refused, and the record keeps the reply seen. No reply is treated as transient for the second use.
  2. **Other replies in the window: changed.**
     - "no answer" and `signin_busy` are transport or load noise. They are noted per run in their own "transient" list, with counts, and do not fail a run.
     - Every other reply outside the four window replies still fails the run.
     - The 60-second limit is unchanged, so a use whose reply was lost still fails by time.
     - Built in the second commit, with these tests:
       - "no answer and signin_busy before a success are noted as transient, not failures";
       - "a 5xx before a success is unexpected and fails the run…";
       - "any other refusal in the window, such as admin_recovery_expired, still fails the run";
       - "a use whose reply was lost, then only 'not issued' until 60 s…";
       - "the second use treats no reply as transient…".
- Doubts for the orchestrator, as first raised (now ruled above):
  1. **The second use.** The matrix expects `admin_recovery_used`. As built (D-4, `adminRecoveryStore.ts` 218), a used current code answers `admin_recovery_not_issued`, and `admin_recovery_used` goes only to the loser of two uses at once. On the orchestrator's instruction, the runner counts either reply as refused and records the one it gets. The record's text says so.
  2. **Other replies in the window.** The matrix lists four replies as "not failures". The runner reads that list as complete, so any other reply fails the run: "no answer", `signin_busy` or a 5xx. The use goes on, and its seconds are still recorded. A single dropped request on Cloudflare would therefore fail a run, and a rerun needs Kevin's approval.

## Review Triage Log

Three layers reviewed the diff against `eee9d6c`, each on model `opus` at effort `medium` (Kevin's instruction): Blind Hunter (BH), Edge Case Hunter (EC) and Verification Gap (VG). Each prompt had one line added: read only, run nothing that deploys or contacts the network.

| # | Layer | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|---|
| 1 | EC, BH | `pass` checked the rounded seconds, so a success 60.00–60.049 s after the exit passed | medium | patch | Verified: `seconds` was rounded to 0.1 s before `<= 60`. The raw milliseconds are now compared; test "a success that arrives just past 60 s fails…". |
| 2 | EC | A late success (started before 60 s, answered after it) failed only through the rounded check | low | patch (with 1) | Same root as 1. With raw milliseconds it fails, and it is recorded with its seconds. |
| 3 | EC | On Windows, a killed shell whose grandchild holds the pipes never closes, so the run hangs before its clean-up | medium | patch | `killTree` signals nothing once the child has exited, so `close` may never come. `watchChild` now settles `KILL_GRACE_MS` after a kill; test "a killed child that never closes its pipes…". |
| 4 | EC | An abort that kills a child that never closes keeps the run from its `finally` | medium | patch (with 3) | Same root and fix as 3. |
| 5 | EC | A withheld printed line set `error`, but the exit code stayed 0 | low | patch | `exitCodeFor` ignored `error`; it now fails the run. Covered in the exit-code test. |
| 6 | EC | A `whoami` or listing call that throws ends the run with no record | low | patch | A synchronous spawn failure would reject `runAdminRecoveryAcceptance`. Both calls are now caught and stop the run with a record; test "an account check that throws…". |
| 7 | EC, BH | The Wrangler `--name` guard missed `--name=other`, and a `delete` with no `--name` would use wrangler.toml's Worker | low | patch | Every call is fixed today, but this guard stands between the run and the real Worker. `--name=` is now refused, and `delete` and `secret` must carry `--name`; tested. |
| 8 | EC | Any 200 on the use counts as success, not only `{}` | low | reject | The route's reply schema is strict `{}` (`shared/adminRecovery.ts` 96). The case is unlikely, and the fix adds a branch with no better outcome: the password would have changed either way. |
| 9 | EC | A use is accepted but its reply is lost: later `not_issued` replies look normal and the sign-in uses a stale password | low | reject | The run still fails: "no answer" is an unexpected reply, no success is seen, and the sign-in fails. The record shows the sequence. |
| 10 | EC | A refusal code with digits, or one longer than the label pattern, shows as "other" | false | reject | `refusalCode` (`two-step.mjs`) already keeps only `^[a-z_]{1,64}$`, and anything else becomes "status n". The label pattern accepts every value it can produce. |
| 11 | EC, BH, VG | The second use accepts `admin_recovery_not_issued` against the matrix's `admin_recovery_used` | medium | doubt for the orchestrator (no loopback) | The build follows the orchestrator's explicit instruction, which matches the server as built (D-4). Patched only to state the rule in the record's text; doubt 1. |
| 12 | BH | One false positive in the shape check wipes the whole record | low | reject | Only a label of 43 or more characters could trip it. The longest refusal code is 31 characters, and Worker names are capped at 40. Unlikely, and the fix adds complexity. |
| 13 | BH | The markdown hides why a run failed (code lines, timeout, address reported) | low | patch | Added the command's "timed out" and "code lines" columns, and "address reported" to the deploy line. |
| 14 | BH, VG | The interrupt path is untested | medium | patch | No test passed a signal. Added three interrupt tests (in a run's window, after the account check, during the deploy), plus one that the Wrangler runner starts only a clean-up call after an abort. |
| 15 | BH | The set-up retry loop is untested | low | patch | Added a retry test (no answer, 404, `setup_code_not_configured`) and a limit test. |
| 16 | BH | The Wrangler runner's environment and input handling are untested | low | patch | Added a test: no shell, input piped and ended, key removed, account set. |
| 17 | BH | The "no use before exit" assertion cannot fail | low | patch | True: the fake resolves only after its exit. Removed; the seconds bound and the fake-spawn `exitedAt` test carry the check. |
| 18 | BH | "No answer" and 5xx in the window fail the run | medium | doubt for the orchestrator | This reads the frozen matrix's four "not failure" replies as the complete list. Stated in the record's text; doubt 2. |
| 19 | BH | An interrupt during the deploy loses the deploy's facts | low | patch | `checkAbort` ran before `observed.deploy` was set. Moved after it; test "during the deploy…". |
| 20 | BH | A no-op ternary in the test fake; `yesNo` defined again; a test that restates constants | low | patch (ternary); reject (others) | The ternary is fixed. `yesNo` follows `sessions-record.mjs`'s own copy, and the constants test pins the spec's 60 s and three runs. |
| 21 | BH | The spec goes to `in-review` with no run record | low | reject | Expected: the deployed run waits for Kevin. The Build Record says plainly that criterion 14 stays open. |
| 22 | VG | `printSafe`'s guard is untested: the "withheld" test never makes a printed line hold a secret | medium | patch | Verified. The record-withheld test now makes the run lines hold the stand-in secret. It asserts the withheld-line message, and that no printed line holds it. |
