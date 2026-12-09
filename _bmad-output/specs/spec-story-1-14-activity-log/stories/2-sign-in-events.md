---
title: "Story 1.14, spec 2: Sign-in events"
type: 'feature'
created: '2026-12-09'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/deferred-intake.md'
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
- [ ] Tests first, run failing.
- [ ] First step, completion, second step; sign-out and sign out everywhere else.

**Acceptance Criteria:**
- Criterion 2: → "Sign-in", "Two-step sign-in", "Wrong password", "Wait", "Wrong code into a wait", "Sign-out", "Elsewhere" (the administrator's sign out everywhere: spec 3b). Criterion 7: → "Wrong password", "Deactivated", "IPv6". Criterion 8: → "Unknown email". Criterion 14: → "Grouping", "Minute boundary".
- Supporting 1: entries for the page. 12: → "Minute boundary".
- Deferred I6: → "Sign-out". I7: → "Unknown email", "Deactivated". I9: → "Sign-in", "Wrong password". I11 (sign-in part): → "Two-step sign-in", "Wrong code into a wait". I12 (sign-outs): → "Sign-out", "Elsewhere". I13: → "Unknown network address".

**Deliberate breakages:** storing the entered email for an unknown address; writing the wait failure inside the refused transaction; logging the attempt again at `complete` for an unknown email; an entry on a repeated sign-out.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; every existing sign-in and session test passes, changed only where it counts rows an entry now adds.
