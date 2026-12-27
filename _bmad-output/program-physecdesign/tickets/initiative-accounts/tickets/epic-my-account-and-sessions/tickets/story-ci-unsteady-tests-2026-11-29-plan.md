---
ticket: 10
title: 'Story 1.6: three unsteady browser tests (CI on 1110f9c, and a local whole-suite run)'
type: 'bugfix'
created: '2026-11-29'
status: 'done'
route: 'oneshot'
baseline_revision: '1110f9c4116859b2e1c91985452bbc5d91cd2511'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CI ran twice on `1110f9c`, and each browser job failed in one run and passed in the other. Chromium failed `session-in-place.spec.mjs:1357` ("one session read for both refusals", 2 instead of 1); WebKit iPhone failed `session-use.spec.mjs:799` (the renewed-meanwhile line not shown). In the orchestrator's local whole-suite run on `e8b1b22`, Chromium's `invitation.spec.mjs:702` timed out on the account trigger. Kevin approved finding and fixing the causes.

**Approach:** Show each cause, reproducing it where possible. A test's fault is fixed without fixed sleeps, raised timeouts or retries, and without weakening what the test asserts, and the fix is shown to bite. A race in the page is reported with options before any production change.

</frozen-after-approval>

## Implementation Notes

- **Workflow.** This install has no `bmad-quick-dev`. Its catalog's small-fix equivalent is `bmad-build` on the one-shot route, as in review rounds 1 to 3. This file is the change's spec, build record and triage log.
- **Remote check.** `origin/story/1.6` was `1110f9c` at the start and before the commit.
- **Evidence.** The orchestrator saved the failed jobs' logs. The CI trace artifacts (runs 46280206029 and 46280199331) and the local run's trace were read in the scratchpad, outside the repository.
- **Production scope.** After the report, the orchestrator ruled option (a) for test 2: fix the page. Only the session-read logic in `src/main.jsx` was opened for it. Recorded in `decisions.md` as a dated note, "Claude, accepted on Kevin's instruction, 2026-11-29".

## The three tests

| Test | Cause (shown) | Verdict | Fix | Bite check |
|---|---|---|---|---|
| `session-in-place.spec.mjs` "Two refusals at once" (Chromium, CI) | The test's own fault. It released the held session read once "Making codes…" showed, which proves only that the request was sent. When the fresh-codes refusal reached the page after the read had answered, the page rightly started a read of its own (`sessionLost` shares only a read still running). Reproduced: with the refusal's reply delayed 800 ms, the test fails with CI's own error (expected 1, received 2). | test | New helper `countHandledReplies`. An init script wraps `Response.prototype.text` (how `postJson` reads a reply) and counts a reply one task after its body is read; from there to `onSessionLost` the page runs only microtasks. The test releases the read only after the refusal is counted. The assertions are unchanged. With the 800 ms delay the hardened test passes 3 of 3. | With the shared read disabled (`main.jsx`'s `if (!lostRead.current)` made always true), it fails: the renewed line is not shown, "Sign in to do this." is. |
| `session-use.spec.mjs` "Confirming read, the 2-second window" (WebKit, CI) | A real race in the page. The CI page snapshot shows "Sign in to do this." in My account, with no ended dialog. The CI trace shows the message's read (143 ms) still in flight when the refusal's read starts, then five more reads in pairs. In the code, a message's read that is retired is read again (`checkSession`'s `leftOver`), and so is a refusal's read (`readAfterRefusal`). Each new read retired the other loop's read until the refusal used up `SESSION_LOST_READS` (3) and showed its own message while the session was live. Reproduced on WebKit by answering each read only after the next one started: the same page state. | page (orchestrator ruling (a)) | `checkSession`: signed in, while a refusal's read runs, a message's read does not start. It runs once that read settles, merged with any message that came meanwhile (`afterRefusalRead`, by `strongerSource`). `readAfterRefusal`: when a `signed-out` message waits and the session is gone, it shows the full sign-in page, with no dialog and nothing posted. The window test now waits for every read started so far to be handled before the refusal, so it tests the window alone. Two new tests, "Overlapping reads" and "Overlapping reads, signed out", use a page-side `fetch` wrapper (`watchSessionReads`) on which each read's reply arrives only after the next read starts. | Overlap test without the fix: fails on both projects (6 and 5 reads started where 4 are expected). Signed-out test without the `signed-out` branch: fails on both projects (the ended dialog, not the sign-in page). Window test with the 2-second clause of `needsConfirmingRead` turned off: fails on both projects at its first confirming read (2 reads, not 3). |
| `invitation.spec.mjs:702` (Chromium, local whole suite) | Machine load. The failure's trace holds one console error, `Failed to load resource: net::ERR_NO_BUFFER_SPACE`, for the app's stylesheet. The page rendered unstyled: the screenshot shows only the map over the whole viewport, so Leaflet's tile container lay over the account trigger for the full 150 s. Not reproduced; the file passed 29 of 29 alone. | machine, no change | None. Recorded in `deferred-work.md`, with a possible hardening (fail at once when the page's stylesheet or script fails to load). | n/a |

## Nothing a message's read applies is lost (condition 1)

The held read is not dropped: it runs as before, only after the refusal's read has settled. So each outcome is applied by the message's own read; the refusal's read does not stand in for it.

| What a message's read applies (`applyChecked`) | After the change |
|---|---|
| Signed out, after something was done: `ended` (the dialog); a `signed-out` message: the full sign-in page | Applied by the held read when it runs. If the refusal's read already moved the page, the held read decides from the new kind as any later read would. With a `signed-out` message waiting, the refusal's read itself shows the sign-in page. |
| Another account: reload | Applied by the held read, unless the refusal's read already reloaded. |
| The same account with a new name or role | Applied by the held read (the refusal's read applies it too). |
| A read that cannot be checked: nothing, or "Sign-in cannot be checked" for a `signed-out` message | Unchanged: the held read answers it. |
| `sessionObserved` raised on an answer | Raised by the held read. |
| E5's drop of pending input on a `signed-out` message | Unchanged: it happens when the message arrives, before any read. |
| The refusal's read is retired, fails, times out, or throws | Its promise settles in every case (each read has a 5-second deadline), and `runWaiting` runs on fulfilment or rejection. |
| The page unmounts | `runWaiting` and `checkSession` check `live` first. |
| The page leaves `signedIn` meanwhile | The held read runs under the new kind's rules (`ended` defers while the dialog's sign-in is in flight, as before). No new read is held outside `signedIn`. |

## The reverse direction, and two refusals with a message (condition 2)

- **Ping-pong.** A message's read can no longer retire a refusal's read: it cannot start while one runs, and one the refusal's read retired waits too.
- **Other sources of retirement.** A refusal's read can still be retired by:
  - a visibility read (not held);
  - `accountChanged` or the page-open refusal's read (`readConfirmed`);
  - this tab's own change of session (`sessionChanging`).

  Each costs one attempt, once per event. None loops: a visibility read retired by the refusal's retry is not read again. Three such events during one refusal are needed to exhaust `SESSION_LOST_READS`. This is recorded as a known limit in `decisions.md`.
- **Two refusals and a message.** The two refusals share one `lostRead`, and the message waits once (one `.then`, guarded by `waiting`). One message read runs afterwards.
- **A new refusal in the gap as `lostRead` settles.** `runWaiting` runs after `lostRead` is cleared. If a refusal started there, the held read waits again, and nothing is lost.

## Review Triage Log

Two layers ran on the diff, each started on `opus` at medium effort on Kevin's instruction:
- **Blind Hunter** (diff only): reported "Claude Opus 5.5 (`claude-opus-5-5`) at a low-to-medium reasoning effort".
- **Edge Case Hunter** (diff and project): reported "Claude Opus 5.5 (`claude-opus-5-5`). I can't read my reasoning-effort setting directly… treat medium as unconfirmed".

| # | Finding (layer) | Verdict | Route |
|---|---|---|---|
| V1 | A `signed-out` message during a refusal's read: the dialog flashes and `session-changed` is posted before the held read shows the sign-in page (ECH 1) | true | patch: `readAfterRefusal` shows the sign-in page when a `signed-out` read waits; test "Overlapping reads, signed out" (seen failing without it) |
| V2 | Reads held outside `signedIn`, where a refusal's read applies nothing (ECH 2) | true | patch: held only when signed in |
| V3 | A refusal's read can still use up its attempts through visibility reads, `accountChanged`, `refusedOnLoad` or `sessionChanging` (ECH 3, BH 1) | true, bounded | record: a known limit in `decisions.md` |
| V4 | The window test's "handled" baseline can be satisfied by an older read (ECH 4, BH 10) | true | patch: waits until every read started so far is handled |
| V5 | The overlap test passes without overlapping if the held read reaches its 5-second deadline (ECH 5) | true | patch: asserts the refusal came within 4 seconds of the held read |
| V6 | The held read runs even after the refusal's read reloads the page (BH 2) | true, harmless | record: the answer is never applied; in `decisions.md`'s limits |
| V7 | A held source carries across a change of kind (BH 3) | partly | covered by V2; the held read re-reads the kind when it runs |
| V8 | A message can wait behind refusals that keep coming (BH 4) | true, bounded by deliberate acts | record: in `decisions.md`'s limits |
| V9 | The new comment is hard to parse and cites a CI run (BH 5) | true | patch: reworded, citing `decisions.md` |
| V10 | The "handled" signal assumes only microtasks follow; React's scheduler could start a read later (BH 6) | false here | reject: both paths checked (`postJson` → `onSessionLost`, `readSession` → `checkSession` → `checkSessionNow`); no React state between. The ECH confirmed both. |
| V11 | The counter's `setTimeout` uses the page's installed clock (BH 7) | true, not a failure | reject: the clock is never paused in that test; the app's own deferred checks rely on it too |
| V12 | The helpers fail with bare timeouts; a `URL` input is missed (BH 8, BH 9) | true | patch: the waits name their counts; `URL` inputs handled |
| V13 | Missing cases: a second message while one waits, a visibility read during a refusal, what other tabs see (BH 11) | partly | patch: the signed-out test asserts this tab posts nothing; the rest are covered by the analysis above, not tested |

Tally: 13. Patched 7 (V1, V2, V4, V5, V9, V12, V13 in part). Recorded 3 (V3, V6, V8). Covered 1 (V7). Rejected 2 (V10, V11). No HALT.

## Build record (2026-11-29)

Files changed:
- `site-studio/src/main.jsx` (the fix only);
- `site-studio/browser-tests/session-in-place.spec.mjs`;
- `site-studio/browser-tests/session-use.spec.mjs`;
- `decisions.md`;
- `deferred-work.md`;
- this file.

All runs below are after the last code edit. Playwright output went to the scratchpad (`--output`).

| Check | Result |
|---|---|
| Both "Overlapping reads" tests, `chromium` and `webkit-iphone`, `--repeat-each=10` | 40 passed |
| "Confirming read, the 2-second window", `webkit-iphone`, `--repeat-each=10` | 10 passed |
| "Two refusals at once", `chromium`, `--repeat-each=10` | 10 passed |
| `session-use`, `session-in-place`, `pending-input`, `signin`, `two-step` specs, both projects | 258 passed (28.7 min) |
| `npm run typecheck` (`tsc`), after the last edit | exit 0 |
| `npm test` | 422 passed |
| `npm run build` | passes |

Not run:
- the rest of the browser suite (the orchestrator runs the whole suite next);
- `npm run test:server` (nothing under `server/` or `shared/` changed);
- anything on Cloudflare.

`invitation.spec.mjs:702` was not reproduced.

## After commit `a7c8b0f`: a test server that could not start (2026-11-29)

CI run 46322771626 (`a7c8b0f`, pull request): the job `browser (chromium)` failed after 1 minute 6 seconds, before any test ran. `browser (webkit-iphone)` and `site-studio` passed. The log ends with one `wrangler dev` reporting `Address already in use (socket "direct:1:default")`, and Playwright then reporting that a server from `config.webServer` could not start. This is the first time it has been seen in CI. A read-only search of the last 40 failed runs' logs found "Address already in use" only in this run. Run `1110f9c`'s failures were real test failures, fixed in `d13dc94`.

- **Cause, from the installed packages (Wrangler 4.164.0, Miniflare 5.20261116.0-beta).**
  - **The socket is the inspector's.** `direct:1:default` is Wrangler's inspector socket:
    - Miniflare names a direct socket `${SOCKET_DIRECT_PREFIX}:${workerIndex}:${entrypoint}`, with `SOCKET_DIRECT_PREFIX = "direct"` (`node_modules/miniflare/dist/src/index.js`, lines 44881-44883 and 44969).
    - In Wrangler's proxy Miniflare, worker 0 is `ProxyWorker` and worker 1 is `InspectorProxyWorker`, pushed only when the inspector is on (`node_modules/wrangler/wrangler-dist/cli.js`, lines 215984-215986 and 216037-216038).
    - Worker 1 alone has `unsafeDirectSockets: [{ host: …dev?.inspector?.hostname, port: …dev?.inspector?.port ?? 0 }]` (cli.js 216062-216066).
  - **How its port is picked.** `resolveInspectorConfig` takes `input.dev?.inspector?.port ?? config.dev.inspector_port ?? await getInspectorPort(hostname)` (cli.js 214913-214923). `getInspectorPort = memoizeGetPort(DEFAULT_INSPECTOR_PORT, "127.0.0.1")` with `DEFAULT_INSPECTOR_PORT = 9229` (cli.js 215348 and 214582).
  - **The race.** Each of the six servers a browser job starts checks whether 9229 is free and then binds it. Started together, more than one can pick the same port, and the losers exit with that error.
- **Fix.** `browser-tests/serve.mjs` passes `--inspector-port <port + 1000>`, so the servers on 8791 to 8796 take inspector ports 9791 to 9796. No race is left.
  - **The flag.** It is `wrangler dev`'s own: `--inspector-port   Port for devtools to connect to  [number]` (`wrangler dev --help`, 4.164.0). The dev command maps it to `inspector: { hostname: args.inspectorIp, port: args.inspectorPort }` (cli.js 372822-372825), which `resolveInspectorConfig` uses before any default.
  - **No collisions.** Those ports clash with nothing: the six servers use 8791 to 8796; the self-hosted smoke test and `second-step.spec.mjs` take ephemeral ports (`listen(0, …)`); `deploy/selfhost/config.capnp`'s 8787 is the self-hosted server's own and runs in another job.
  - **Turning the inspector off instead** was considered and not chosen. `wrangler dev` has no command-line switch for it. `dev.inspector === false` exists only as an internal option, set by Wrangler's own programmatic paths (for example cli.js 373551), and is not documented for `wrangler dev`.
- **Verified locally.** `signin.spec.mjs` on both projects: 42 passed, with no "Address already in use".
  - **Ports.** During a run, all six servers were up, and each `wrangler dev` process owned its own server port and its inspector port at plus 1000 (8791 and 9791, through 8796 and 9796); nothing listened on 9229. Read from `Get-NetTCPConnection`.
  - **Type-check.** `npm run typecheck` exits 0 after the last edit.
- **Not verified.** The race itself can only be shown absent in CI over time. A local run proves the servers start with distinct inspector ports, not that the CI runner never loses the race.

## After commit `6aace5d`: a reload that never completed (2026-11-29)

CI run 46333235563 (`6aace5d`): `browser (chromium)` had 238 passed and 1 failed. The failure was `session-in-place.spec.mjs` "After a saved name: … answering another account reloads the page", which timed out at 150 s waiting for the reload after the second name's save.

- **What the page did (the CI trace, and page logging added temporarily for local runs, then removed).**
  - After the dialog's sign-in in place, the second save's reply came (`POST account/name` 200). `nameSaved` (`MyAccount.jsx` lines 807-812) called `accountChanged` (`main.jsx` lines 563-577), which sent one session read, fulfilled by the test's route with the other account (1081562 ms).
  - Logged locally in each failing run: `accountChanged got signedIn another-account-from-the-test prev=signedIn <the real account>`. Nothing retired the read, and the page took the `location.reload()` branch as designed.
  - The CI trace shows the reload's document request, `GET /` at 1081567.6 ms, sent but never completed (no status, no time). So the old document stayed and the wait for the reload ran out.
- **Cause: the test's route.** It was registered with `{ times: 1 }`, so Playwright removes it as soon as it answers that read. The page's reload starts within the same few milliseconds. A navigation request that arrived while the route was being removed stayed paused under interception. The page and server behaved as specified. Rounds 3 and 4 did not change this path (`accountChanged`, `readConfirmed`, `nameSaved`).
- **Fix (test only).** The route answers the one read itself (an `answered` flag) and stays registered until the test ends, so no route is torn down while the reload is in flight. Assertions unchanged.
- **Also in this commit, the deferred hardening.** "Round 1, a signed-out message during the dialog's same-account read" now makes its second page before the dialog's read is held. Its creation once took 9.1 s under load, past the held read's 5-second deadline. The `deferred-work.md` entry is closed.
- **Counts so far.**
  - The original test, Chromium, alone: 1 failed of 20 at `6aace5d`, and 3 failed of 40 (also at `6aace5d`'s page code) in the run that logged the page.
  - The page's own behaviour is shown: it took the reload branch every time.
  - The cause of the stalled reload, the `{ times: 1 }` route's removal pausing the navigation request, is a hypothesis, not yet proven; a stalled test server has not been ruled out.
  - The verifying batch was still running when this was committed and pushed on Kevin's instruction: the fixed test ×40 on Chromium, the original test against `6503694`'s page code ×20, a bite check for each fixed test, and repeats on WebKit and runs of the whole file. Its counts follow in a later commit.
- **Final counts (2026-11-29, the batch finished after the push; recorded on `develop` after pull request 14 merged).**
  - The fixed test, Chromium ×40: 40 passed. WebKit ×10: 10 passed.
  - The original test against the page code of `6503694`, Chromium ×20: 1 failed, 19 passed, so the failure predates review rounds 3 and 4.
  - Bite check, the page's reload turned off: the fixed test fails on both projects.
  - Bite check, the waiting sign-out read not run: the hardened "Round 1" test fails on both projects.
  - The hardened test, both projects ×10: 20 passed. `session-in-place.spec.mjs`, both projects: 94 passed.
  - CI run 46348173069 on `63d0371` passed on all three jobs.
  - The `{ times: 1 }` route is very likely the cause; it is still not proven, since the paused request was never observed directly.
