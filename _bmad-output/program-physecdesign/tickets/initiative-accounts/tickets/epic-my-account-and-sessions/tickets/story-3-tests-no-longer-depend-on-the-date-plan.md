---
ticket: 16
title: 'Story 1.6 spec 3: tests no longer depend on the date'
type: 'bugfix'
created: '2026-11-27'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `server-tests/account-store.test.ts` "refuses account_changed when the page's account is not the session's, and not_signed_in without a live session, changing nothing" seeds its session at the fixed `T0` (2026-11-26 12:00 UTC), then calls `changeName` through `callObject`, which reads the real clock. Since 2026-11-27 12:00 UTC that session is past the 24-hour idle limit, so the object answers `not_signed_in` (401) where the test expects `account_changed` (409), and `npm run test:server` fails 712 of 713.

**Approach:** Tests only, by the orchestrator's relay of Kevin's instruction ("Send it back to spec 3 to fix"). The step that goes through the object presents a session seeded at the real clock, so no fixed date decides it. Sweep every server test file that seeds at a fixed `T0` for the same pattern, fix each one found the same way, and show that the fix holds whatever the date: run the whole server suite with every file's `T0` moved far into the past and far into the future, then restore. No server code changes.

</frozen-after-approval>

## Implementation Notes

- **Cause, confirmed** on `212f68350b915b0fc9ff347bd2c81d45bd8cda37` (tree clean apart from the untracked PDF), 2026-11-27 about 20:27 UTC: the file alone gave 28 of 29, the one failure being that test, received `{ status: 401, code: not_signed_in }`. The store-level calls in the same test pass an explicit `now` and are unaffected.
- **Sweep, by running, not only reading.** The twelve test files with a fixed `const T0 = Date.UTC(2026, …)` (found with a search for `Date.UTC(`; a search for other fixed date literals, `new Date("20…")`, epoch numbers and `Date.parse(`, found only formatting inputs and parses of replies) were each given `T0` in 2020, and then in 2040. The whole server suite was run each time, and the files were restored after each run. 2020 puts the real clock six years past every seeded time, beyond every limit (the 60-second tombstone, the 5- and 10-minute tickets and set-ups, the 24-hour idle limit, the 7-day invitation, the 30-day session, the one-year marker). 2040 puts every seeded time in the future. Before the fix: 2020 failed exactly the one test above (712 of 713); 2040 passed 713 of 713. No other test depends on the date in either direction.
- **Read as well:** every `callObject` use in the eight of those files that call through the object (account-store, invitation-store, second-step-store, session-list-store, session-store, setup-store, signin-store, two-step-store). The others either seed through the object at the real clock, refuse at input parsing before any time is read (account-store's "stores a name of 1 to 80 characters …", whose `callObject` calls are `invalid_input`), or present nothing time-bound.
- **Not checked:** files without a fixed `T0` (the route tests and the rest), which use the real clock throughout and are not affected by a fixed date; this sweep does not look for other real-clock dependence in them (for example a test that crosses midnight or a limit while running). The browser suite was not swept.
- **A tooling slip, corrected:** the first shift script wrote LF endings into `second-step-round1.test.ts` and `second-step-store.test.ts`, which git holds with CRLF. Their content was identical to `HEAD` (`git diff --quiet`), so they were restored with `git restore`; the script was then made to keep each file's bytes as read.
- **The fix** (`site-studio/server-tests/account-store.test.ts` only):
  - "refuses account_changed when the page's account is not the session's, and not_signed_in without a live session, changing nothing": its through-the-object step now presents a session seeded at `Date.now()`, and asserts every account, sign-in and two-step table unchanged across the call (review row 2).
  - "refuses its input with a password in it, …" and the `changeName` loop in "stores a name of 1 to 80 characters …": their through-the-object calls now present a session seeded at `Date.now()`. Both are refused at input parsing, so neither depended on the date, but both would have once a session check came first (review row 3).
  - A comment beside `T0` says only explicit-time store calls may use it, pointing at the same rule in `invitation-store.test.ts`'s `withAdministrator` (review row 4).
- **Shown to hold for any date**, after the fix, with the same shift (each file's `const T0 = Date.UTC(2026, …)` rewritten to the year given, the suite run, each file restored byte for byte and checked equal): the whole server suite with every `T0` in 2020, 713 of 713; in 2040, 713 of 713. After the review patches, `account-store.test.ts` alone with `T0` in 2020, 29 of 29, and in 2040, 29 of 29.
- **Verification** in `site-studio/`, one at a time, after the review patches: `npm run typecheck` exit 0; `npm test` 355 passed, 0 failed; `npm run test:server` 45 files, 713 passed, 0 failed. Before the review patches `npm test` gave 355 passed, 0 failed.

## Review Triage Log

One layer, as the one-shot route runs it: the Blind Hunter, a fresh subagent launched with model `opus` and effort `high` (Kevin's instruction). It reported its model as Opus 5.5 (`claude-opus-5-5`) and could not see its effort level. 9 findings.

| # | Finding | Verdict | Route |
|---|---|---|---|
| 1 | The spec records no run after the fix | low: true when reviewed | patch (the notes above) |
| 2 | The object step no longer checks that nothing changed, only the name | low: a write to B or a session row would have passed | patch (the whole-table snapshot) |
| 3 | Two more tests in the file send `T0` sessions through `callObject` | low: not date-dependent today (refused at parsing), but would be if the order changed | patch (sessions at `Date.now()`) |
| 4 | Nothing prevents a repeat; `invitation-store.test.ts` already states the rule | low | patch (a comment beside `T0`) |
| 5 | The new comment records history and says "24 hours" by hand | low | patch (reworded with `IDLE_LIMIT_MS`) |
| 6 | The title reuses "spec 3" | false: the orchestrator's relay of Kevin's instruction sends the fix back to spec 3 and names the subject | reject |
| 7 | The front matter is stale and lists no context | low: the status is set at finalising, as the step says; nothing else in it changes what was built | reject |
| 8 | The date-shift sweep cannot be repeated from the spec | low: the method is stated exactly above; the script was a scratch tool, and this fix may change only server test files and spec files | reject (method recorded) |
| 9 | The admitted gaps have no follow-up; `account-store.test.ts` shows an LF warning | low: the follow-up is the orchestrator's call (reported to it; `deferred-work.md` is outside this fix's files). The warning is `core.autocrlf` for an LF file, as for every file spec 3 committed | reject (reported) |

Tally: 9 findings; 5 fixed, 4 declined, none deferred.
