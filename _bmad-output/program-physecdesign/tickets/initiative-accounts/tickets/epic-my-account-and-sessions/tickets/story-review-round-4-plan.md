---
ticket: 14
title: 'Pull request 14, CodeRabbit review round 4: story 1.6 (my account and sessions)'
type: 'bugfix'
created: '2026-11-29'
status: 'done'
route: 'oneshot'
baseline_revision: '9f7eeb7cbc5292bc4ca60d9ec235d849873c6375'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/tickets/story-ci-unsteady-tests-2026-11-29-plan.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit left one Minor comment on `site-studio/src/main.jsx:615` (thread PRRT_kwDOVyOxgc69Rt5M, comment 4732940863) about the overlapping-reads fix of `d13dc94`. When another tab's `signed-out` message starts its read before a refused save starts its own, that read is running, not waiting, so `afterRefusalRead` is empty. If the refusal's read answers signed out first, the page opens the session-ended dialog and posts `session-changed`, and the earlier read then shows the full sign-in page. Kevin approved checking it and fixing it if it holds.

**Approach:** Reproduce the reverse order deterministically on both projects, and report what the page does. If it holds, fix it in the session-read logic of `main.jsx` only, with a reverse-order test seen failing before the fix and an ordinary-refusal control.

</frozen-after-approval>

## Implementation Notes

- **Workflow.** `bmad-build`, one-shot route, as for `d13dc94`. This file is the round's spec, build record and triage log.
- **Remote check.** `origin/story/1.6` was `6503694` before the first edit and before the commit, and local HEAD `9f7eeb7` (the orchestrator's record-only note) was built on.

## Finding

| # | File and line | Finding | Holds? Evidence | Verdict | What changed | Proving tests |
|---|---|---|---|---|---|---|
| 1 | `src/main.jsx:615` | A `signed-out` read already running when a refusal's read answers signed out: the dialog flashes and `session-changed` is posted | Yes, on both projects. Reproduced with the message's read held in flight (`watchSessionReads`'s new `holdNext`), the session ended on the server, and Save name refused. With the read still held, the session-ended dialog had appeared and this tab had posted `session-changed` once. After the held read answered, the page ended on the full sign-in page with the dialog gone: a flash and a needless broadcast, as described. | fix | `readAfterRefusal`: when it finds the session signed out, it shows the full sign-in page with no dialog and nothing posted. This now applies if a `signed-out` read is waiting for it (`afterRefusalRead`, as before), or if the running visibility or message read (`checkRun`) has `signed-out` as its source or its pending source. `checkRun`'s declaration moved up beside `lostRead` and `afterRefusalRead`. A dated round 4 note is in `decisions.md`. | `session-use.spec.mjs`: "Overlapping reads, signed out, reverse order" (the finding's order); "…, pending" (a visibility read held in flight, the `signed-out` message received as its pending source); "Overlapping reads, control" (a running `session-changed` read: the dialog still opens and `session-changed` is posted once). The first two assert, softly so that every failure is reported: no dialog at any point (a `MutationObserver` on the document, `watchEndedDialog`), nothing posted, and the sign-in page shown both while the read is held and after it answers. |

## Bite check

- **Unpatched page (HEAD `9f7eeb7`):** the reverse-order and pending tests fail on both projects, on every soft assertion (dialog seen, `session-changed` posted, no sign-in page while held), and the control passes: 4 failed, 2 passed.
- **The fix without its `pending` clause:** the pending test fails on both projects on every assertion.

## Neighbours checked

| Case | Result |
|---|---|
| A running `session-changed` or visibility read with no `signed-out` behind it | An ordinary refusal still opens the dialog and posts once (the control test). |
| A visibility read that took over a message run | It keeps the stronger source (`strongerSource`), so a `signed-out` source still counts. |
| The running `signed-out` read, after the refusal has shown the sign-in page | It is retired (the kind changed), and its `leftOver` reads `signed-out` again in `signedOut`: signed out changes nothing; signed in as the same account opens the app; signed in as another account is applied; cannot be checked leaves the sign-in page (a known limit, `decisions.md`). |
| A run retired but not yet ended | `checkRun` is cleared in `checkSession`'s `finally`, in the same task as the answer, so no finished run is consulted. |
| The dialog's own reads in `ended`; E5's `dropPending` | Untouched: `readAfterRefusal` runs only signed in, and the drop happens when the message arrives. |

## Review Triage Log

Two layers ran on the diff, each started on `opus` at medium effort on Kevin's instruction:
- **Blind Hunter** (diff only): reported "Claude Opus 5.5 (`claude-opus-5-5`). I can't see my reasoning effort directly… this run felt like a fairly light budget, at or below medium."
- **Edge Case Hunter** (diff and project): reported "Opus 5.5 (`claude-opus-5-5`). I can't see my reasoning-effort setting directly; this run felt low to medium."

| # | Finding (layer) | Verdict | Route |
|---|---|---|---|
| F1 | The control can snapshot before the dialog opens: its refusal makes a confirming read (ECH 1) | true | patch: the helper waits for both refusal reads (`refusalReads`) |
| F2 | The `pending` clause is untested (ECH 2, BH 3) | true | patch: the pending test, seen failing without the clause on both projects |
| F3 | A retired `signed-out` run from before a sign-in in this tab still counts (ECH 3) | true, same outcome | record: the page that run's re-read would show; `decisions.md`'s round 4 limits |
| F4 | A re-read that cannot be checked leaves the sign-in page, not "Sign-in cannot be checked" (ECH 4) | true, low | record: `decisions.md`'s round 4 limits |
| F5 | The check ignores which source is strongest: `session-changed` with `signed-out` pending, or a waiting `session-changed` with a running `signed-out` (BH 1) | false as a defect | reject: in both a `signed-out` read is coming and will show the sign-in page (a run reads its pending source next, by `strongerSource`), so showing it at once is what E5 asks |
| F6 | A finished run might still be in `checkRun` (BH 2) | false | reject: cleared in `checkSession`'s `finally` |
| F7 | `checkRun` is declared after its use in `readAfterRefusal`, and the old comment now sits apart (BH 4) | partly | patch: a comment on the new declaration. The rest is rejected: the use is inside a callback, run after render. |
| F8 | `holdNext` may hold a read other than the message's (BH 5) | true | patch: the helper waits until the page has received the message (the test's own channel, made after the app's) and asserts that exactly one read was started |
| F9 | `holdNext` overwrites a held resolver (BH 6) | false here | reject: `overlap` and `holdNext` are never combined |
| F10 | The sign-in page is not checked while the read is held (BH 7) | true | patch: `whileHeld.signInShown`, waited for as a state (the page loads its form's code) |
| F11 | The final wait reads the call count once (BH 8) | false | reject: the re-read starts in the microtasks after the held read is handled, before the handled counter's task, so the count includes it |
| F12 | `watchEndedDialog` could pass without matching (BH 9) | false | reject: the control asserts the watcher saw the dialog |
| F13 | Review history in code and test titles (BH 10) | style | reject: the project's tests and comments cite their rounds throughout |

Tally: 13 (F2 merges one finding from each layer). Patched 5 (F1, F2, F7 in part, F8, F10). Recorded 2 (F3, F4). Rejected 6 (F5, F6, F9, F11, F12, F13). No HALT.

## Build record (2026-11-29)

Files changed:
- `site-studio/src/main.jsx` (the session-read logic only);
- `site-studio/browser-tests/session-use.spec.mjs`;
- `decisions.md`;
- `deferred-work.md`;
- this file.

All runs below are after the last code edit. Playwright output went to the scratchpad (`--output`).

| Check | Result |
|---|---|
| The three round 4 tests, `chromium` and `webkit-iphone`, `--repeat-each=10` | 60 passed (13.8 min) |
| `session-use`, `session-in-place`, `pending-input`, `signin`, `two-step` specs, both projects | 263 passed, 1 failed (37.6 min); see below |
| The failed test alone, `chromium`, `--repeat-each=5` | 5 passed |
| `npm run typecheck` (`tsc`), after the last edit | exit 0 |
| `npm test` | 422 passed |
| `npm run build` | passes |

The one failure was Chromium's "Round 1, a signed-out message during the dialog's same-account read" (`session-in-place.spec.mjs`). Its trace shows the cause. `context.newPage()` took 9.1 s while the test held the dialog's session read. The held read therefore passed its 5-second deadline and gave up as "cannot be checked", and the sign-in-in-place ping the test waits for never came. That path (the dialog's own read and `deferCheck`) is not touched by this change, and the test passed 5 of 5 alone. It is deferred in `deferred-work.md` with a likely hardening.

Not run:
- the rest of the browser suite (the orchestrator runs it next);
- `npm run test:server` (nothing under `server/` or `shared/` changed);
- anything on Cloudflare.

## After commit `f8bb35e`: the orchestrator's check (2026-11-29)

The orchestrator held `f8bb35e`: `session-use.spec.mjs`'s "Refused deliberate ping, and E1's post" failed on WebKit at "the ping is refused" (received 200), 2 of 6 runs alone.

- **Not new.** The test is identical on `6503694` and `f8bb35e`, and `f8bb35e` changed none of the helpers or set-up it uses (`watchChannel`, `watchRequests`, `openApp`, `moveClock`, `endSessionThroughApi`); it only added helpers and tests elsewhere in the file. Repeated alone on WebKit, `--repeat-each=20`: on `6503694`'s two changed files (written into the checkout for the run, then restored from git), 2 failed and 18 passed; on `f8bb35e`, 1 failed and 19 passed. Every failure was the same assertion.
- **Cause: the test.** The failing trace's only `session/use` request is the page-open ping. It started at 33189.9 ms and took 82 ms. The test armed `waitForResponse` for the ping's reply at 33262.9 ms, before that reply arrived. So it caught the page-open ping's 200, not the opening's ping, which never reached the trace. The test had waited for the page-open ping's request (`expect.poll(requests.uses).toBe(1)`), not its reply. The page and server behaved as intended. Shown deterministically: with the page-open ping's reply delayed 400 ms, the original test failed on WebKit with the same "received 200".
- **Fix (test only).** The test now waits for the page-open ping's reply (asserted 200) before it moves the clock and arms the wait for the opening's ping. The assertions are unchanged. With the 400 ms delay, the fixed test passed 6 of 6 (3 runs on each project).
- **Bite check.** With the refused opening ping no longer starting E1's read (`deliberateOpening`'s `sessionLost()` call disabled), the fixed test fails on both projects: no session-ended dialog.
- **Counts, after the last edit.**
  - The fixed test, WebKit, `--repeat-each=20`: 20 passed.
  - The fixed test, Chromium, `--repeat-each=10`: 10 passed.
  - `session-use.spec.mjs`, both projects: 50 passed.
  - `npm run typecheck`: exit 0.
- **The drafted thread reply** stands unchanged: this test is not part of the finding.
