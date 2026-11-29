---
title: 'Story 1.6: three unsteady browser tests (CI on 1110f9c, and a local whole-suite run)'
type: 'bugfix'
created: '2026-11-29'
status: 'done'
route: 'oneshot'
baseline_commit: '1110f9c4116859b2e1c91985452bbc5d91cd2511'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/decisions.md'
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
