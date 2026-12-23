---
ticket: 2
title: "Story 1.14, spec 2: Sign-in events"
type: 'feature'
created: '2026-12-09'
status: 'done'
route: 'dispatch'
baseline_revision: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/deferred-intake.md'
---

> Builds to D-2, D-3, D-4, D-5, D-6. Needs spec 1. Owns criteria 2, 7, 8 and 14; supports 1 and 12. Takes deferred rows I6, I7, I9, I13, and the sign-in parts of I11 and I12. Kevin's decisions built here: D-3, D-4, D-5. **Frozen 2026-12-09 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing records sign-ins, failed sign-ins or sign-outs.

**Approach:** `SignInStore` writes `wording.md`'s entries through `activityLog.ts` in the step that decides each; failures go through `recordFailure` (D-4) with D-3's reasons.

## Boundaries & Constraints

**Always:**
- While set-up is open (no account), nothing here writes an entry (D-2).
- `SignInStore.attempt`: in its `transactionSync`, after counting, an unknown email → failure `unknown_address`, no account; a deactivated account → `deactivated`, the account. A wait: `countAttempt` throws `signin_wait` inside the transaction, rolling it back; `attempt` catches exactly that refusal, writes failure `wait` (the account when the email matched an active or deactivated one) in a new `transactionSync`, and throws it again (D-3).
- `complete`: the handler adds `address` (`clientAddressKey`, the same request's) to `completeSignIn`'s input. A wrong outcome on an active account whose ticket is live → failure `wrong_password`, the account, in a `transactionSync` before `signin_failed` is thrown; an account changed between the calls, an expired ticket and a stand-in ticket write nothing here. A session written → `signed_in` (method password) with the address, in the session's step. A pending row written (two-step) → nothing.
- `secondStep`: in its step, a wait found first → `wait`; a wrong code → `wrong_code`, a wrong recovery code → `wrong_recovery_code`, also when that failure starts a wait; success → `signed_in` with method code or recovery code and the address.
- `endSession` → `signed_out` only when a live session was ended (a repeat or an unknown cookie writes none); `endOtherSessions` → `signed_out_elsewhere` with "No other session was live." when it ended none.
- Each `append` uses the step's deciding clock (D-1).

**Ask First:** logging `signin_busy`, `second_step_expired` or a key mismatch; any new await.

**Never:** storing the entered email when it matches no account, or its hash or key, or any password or code; a second entry for one attempt; changing what any refusal answers or counts.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Sign-in | right password, no two-step | `signed_in` "With a password." with the network address | N/A |
| Two-step sign-in | right password, then a right code; another with a recovery code | one `signed_in` each, method code / recovery code; nothing at the first step | N/A |
| Wrong password | active account | failure entry, Who the network address, the account in its rows, reason wrong password | `signin_failed` |
| Unknown email (I7) | email matching no account | reason unknown address; no account row; the entered text, its hash and its key in no stored column | `signin_failed` |
| Deactivated (I7) | deactivated account's email, right password | reason deactivated account, the account named | `signin_failed` |
| Grouping (criterion 14) | six failures from one network address in 40 s, on three accounts and two reasons | one entry, count 6, three account rows, both reasons counted | N/A |
| Minute boundary | a failure 61 s after the first | a second entry; the first unchanged | N/A |
| Two addresses | the same account from two IPv4 addresses | two entries | N/A |
| IPv6 | two addresses in one /64 | one entry, shown as the /64 | N/A |
| Unknown network address (I13) | no `CF-Connecting-IP` header (stand-in env) | grouped under `unknown`; Who "Network address not known" | N/A |
| Wait | an attempt refused by a wait | failure reason refused while waiting, persisted after the rollback | `signin_wait` |
| Wrong code into a wait | the fifth wrong code starts a wait | reason wrong two-step code | `signin_wait` |
| Not failures | `signin_busy`; `invalid_input`; `origin_refused`; `second_step_expired` | no entry | as today |
| Account changed | password changed between attempt and complete | no failure entry | `signin_failed` |
| Expired ticket | complete after the ticket expired | no entry (limit 1) | `signin_failed` |
| Set-up open | a sign-in before set-up | no entry | `signin_failed` |
| Sign-out (I6) | live session; then again | one `signed_out` | N/A |
| Elsewhere | sign out everywhere else, with and without other sessions | `signed_out_elsewhere` with each detail | N/A |
| Rollback | an append made to throw inside `complete`'s session step (test stub) | no session written, no entry | `internal_error` |

</frozen-after-approval>

## Code Map

- `server/installation/signInStore.ts` 801 (`countAttempt`), 886 (`attempt`), 968 (`complete`), 1114 (`secondStep`), 1510 (`endOtherSessions`), 1707 (`endSession`); `Installation.ts` the `completeSignIn` input.
- `server/api/handlers.ts` 519 (`signIn`), 574 (`secondStep`), 625 (`signOut`); `server/api/clientAddress.ts` `clientAddressKey`.
- Tests: new `server-tests/activity-signin.test.ts`; existing sign-in, second-step and session tests whose row counts change (`brownfield.md`, "Older tests at risk").

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] First step, completion, second step; sign-out and sign out everywhere else.

**Acceptance Criteria:**
- Criterion 2: → "Sign-in", "Two-step sign-in", "Wrong password", "Wait", "Wrong code into a wait", "Sign-out", "Elsewhere" (the administrator's sign out everywhere: spec 3b). Criterion 7: → "Wrong password", "Deactivated", "IPv6". Criterion 8: → "Unknown email". Criterion 14: → "Grouping", "Minute boundary".
- Supporting 1: entries for the page. 12: → "Minute boundary".
- Deferred I6: → "Sign-out". I7: → "Unknown email", "Deactivated". I9: → "Sign-in", "Wrong password". I11 (sign-in part): → "Two-step sign-in", "Wrong code into a wait". I12 (sign-outs): → "Sign-out", "Elsewhere". I13: → "Unknown network address".

**Deliberate breakages:** storing the entered email for an unknown address; writing the wait failure inside the refused transaction; logging the attempt again at `complete` for an unknown email; an entry on a repeated sign-out.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; every existing sign-in and session test passes, changed only where it counts rows an entry now adds.

## Build Record

Built 2026-12-09 with `bmad-build` on branch `claude/story-1-14-build-2-552ce7` (cut from `story/1.14` at `3261637`, spec 1 merged). Implementation by a subagent on `opus` (the session's model); the three review layers on `opus` at medium effort (Kevin's instruction). The sprint-status sync was skipped: SPEC.md forbids a spec build to change `sprint-status.yaml`. `baseline_commit` (`f51009d`) predates the spec's own commits, so the reviewed diff was taken against `3261637` and holds `site-studio/` only.

- **Checks after the review's patches** (in `site-studio/`, one at a time, after `npm ci`): `npm run typecheck` passed; `npm test` 885 of 885; `npm run test:server` 1,284 of 1,284 in 75 files; `npm run build` passed (the usual chunk-size warning). No browser test: nothing under `src/` changed. Every matrix row is covered by a named test in `server-tests/activity-signin.test.ts` that ran and passed.
- **Tests first.** The new tests were written first and run failing before the store was changed (the implementation subagent's report; the orchestrating session did not see that red run itself). The plural test was shown red against the old wording.
- **Deliberate breakages,** each planted in the working copy, run against `activity-signin.test.ts`, and restored (checksum compared): an unknown address's entered email stored as an account (3 failures: "Unknown email", "Wait on an unknown email", the pairing test); the wait failure written inside the refused transaction (2: "Wait", "Wait on an unknown email"); the attempt logged again at `complete` for a stand-in ticket (4: "Unknown email", "Deactivated", "Grouping", "Set-up open"); an entry on a repeated sign-out (1: "Sign-out"). After the review, dropping the liveness check and reverting the rotation walk's `end(...)` each failed one of the two new sign-out tests.
- **The pairing `recordFailure` is given.** `recordFailure` enforces nothing about it, so a test spies on its arguments: `unknown_address` and an unknown email's wait pass `account: null`; `wrong_password`, `deactivated` and a matched email's wait (active or deactivated) pass the matched account. The second step's failures name the pending sign-in's account, shown by their stored account rows.
- **Plural (outside the spec; the orchestrator's ruling, Claude, accepted on Kevin's standing instruction, 2026-12-09).** A failed sign-in's Detail reads "and 1 other account" when the count of others is exactly 1, "and ‹n› other accounts" otherwise (`describeEntry` in `shared/activity.ts`; a new row in `tests/activity-describe.test.mjs`). `wording.md` is frozen and unchanged; it gives only the plural.
- **`completeSignIn`'s `address` is optional** in the object's input, defaulting to `unknown`, because many existing tests call the operation without it. The handler always sends the same key the attempt counted.
- **Older tests changed:** `server-tests/activity-routes.test.ts` (its helpers sign in through the route, which now writes `signed_in`: the tests leave those set-up entries out of their comparisons, and the paging test's base time is an hour before the real clock); `tests/access-checks.test.mjs` (one allowed `live session read` in `endSession`, which refuses nothing: it only decides whether a live session was ended). No sign-in, second-step or session test needed a change.
- **Not logged, as the spec's Ask First says:** `signin_busy`, `second_step_expired`, a key mismatch. No new await.

## Review Triage Log

Layers: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V), each on `opus` at medium effort. None skipped.

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| V1 | Gap | `endSession`'s liveness rule and its walk over rotated cookies are untested | low (pre-verified) | Dropping `live` or reverting the walk's `end(...)` failed no test | patch (two route tests: a stale session's sign-out writes none; a pre-rotation cookie's sign-out writes one; both breakages planted and caught) |
| B1 | Blind | `setUpOpen` and `accountNamed` read through `this.sql.exec`, outside the store's work counts | low | Every other read goes through `this.exec` | patch |
| B2 | Blind | The six reasons and three methods are copied as inline unions | low | `FailureReason<"signin">` and the `signed_in` schema already declare them | patch (types derived) |
| B3 | Blind | `complete`'s comment says an account changed between the calls has "its own change logged"; nothing logs it yet | low | Password-change and deactivation entries are specs 3 and 3b | patch (comment) |
| B4 | Blind | The ticket is consumed before the `wrong_password` entry; a throwing `recordFailure` answers `internal_error` | false | The spec places the entry "in a `transactionSync` before `signin_failed` is thrown"; a failed write failing the request is D-1's ruled fail-closed write (limit 17) | rejected |
| B5 | Blind | The paging test depends on a clock after 2026-12-09 09:02 UTC | low | The new set-up `signed_in` entries use the real clock | patch (with E4: base an hour before the real clock) |
| B6 | Blind | A queue filling after the attempt is untested | low | The behaviour is D-3 as ruled (review-spec E5; limits 1 and 21); a test needs the queue filled mid-request, more than a direct correction, for a case rarely met | rejected |
| B7 | Blind | Unknown email and deactivated account are tested only in the store | low | The handler's address to `attempt` is the line already counted before this change, and the route tests show the same key reaching failure entries ("Wrong password", "IPv6", "Unknown network address") | rejected |
| B8 | Blind | The pairing test omits the second step's reasons | false | The second-step route tests assert each failure's account rows (`accounts: [{ id, … }]`) | rejected |
| B9 | Blind | Sign-outs carry no network address | false | D-5 lists the entries that keep it; sign-outs are not among them | rejected |
| B10 | Blind | An IPv6 `signed_in` keeps only the /64 | false | D-5 as ruled: the counting key, an IPv6 address by its /64 (limit 4) | rejected |
| B11 | Blind | The route rollback test's swap of `append` is fragile across an object reset | low | No reset occurs in the test pool and the test passed in every run; a sturdier test adds structure for a case not met | rejected |
| B12 | Blind | `endSession` reads liveness for every hash the walk reaches | low | Read even after `signedOut` was set | patch (read only while `signedOut === null`) |
| B13 | Blind | The spec file's change is missing from the diff | false | The diff was taken of `site-studio/` on purpose | rejected |
| E1 | Edge | During a deploy, a new Worker's `address` is refused by an object still running the old strict input | medium (unverified on a deployed installation) | Real by reading (R11's window), but every operation input added since story 1.2 shares it (story 1.6's `client` on the same input); a cross-version rule for operation inputs belongs to the update stories (Epic 9, AD-20) | defer (`deferred-work.md`, 2026-12-09) |
| E2 | Edge | An `address` of 65 to 100 characters, or `many`, passes the input and fails the log | false | The only caller passes `clientAddressKey`, which answers an IPv4 address, an IPv6 /64 or `unknown`: never over 64 characters, never `many` | rejected |
| E3 | Edge | A throwing wait entry replaces `signin_wait` with `internal_error` | false | D-1's ruled fail-closed write (limit 17) | rejected |
| E4 | Edge | The paging test's clock dependence | low | Same as B5 | patch (with B5) |

One deferred: E1.
