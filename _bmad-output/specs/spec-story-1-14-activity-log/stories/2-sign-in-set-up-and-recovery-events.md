---
title: "Story 1.14, spec 2: Sign-in, set-up and recovery events"
type: 'feature'
created: '2026-12-09'
status: 'proposed'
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

> Builds to D-2, D-3, D-4, D-5, D-6, D-12. Needs spec 1. Owns criteria 2, 6, 7, 8 and 14; supports 4 (accepted) and 5 (set-up). Takes deferred rows I4, I5, I6, I7, I8, I9, I13 and the sign-in parts of I1, I10, I11, I12. Kevin's decisions built here: D-3, D-4, D-5, D-12. **Proposed: awaiting rulings; build only after the freeze.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing records sign-ins, failures, sign-outs, set-up, accepted invitations or the administrator recovery code.

**Approach:** Each of these operations writes its `wording.md` entry through `activityLog.ts` in the step that decides it; failures go through `recordFailure` (D-4) keyed by network address, account and reason.

## Boundaries & Constraints

**Always:**
- `SignInStore.attempt`: in its `transactionSync`, an unknown email → `recordFailure` reason `unknown_address`, no subject; a deactivated account → reason `deactivated`, subject the account; a wait refusal → reason `wait` (subject the account when the email matched one). The ticket and counts are unchanged. Both the stand-in and real paths still write exactly one new row besides the ticket at most (D-3).
- `complete`: a failure on an active account (wrong outcome; account changed between the calls writes nothing, D-3) → `recordFailure` reason `wrong_password` in a `transactionSync` before `signin_failed` is thrown; a session written → `signed_in` (method `password`) with the network address. The handler adds `address` (`clientAddressKey`, the same request's) to `completeSignIn`'s input, as `secondStep`'s input already has; the ticket's shape is unchanged.
- `secondStep`: in its step, a wrong code → `recordFailure` `wrong_code`, a wrong recovery code → `wrong_recovery_code`, a wait → `wait`; success → `signed_in` with method `code` or `recovery_code` and the address.
- `endSession` → `signed_out` only when a live session was ended (a repeat writes none); `endOtherSessions` → `signed_out_elsewhere`.
- `createFirstAdministrator` → `setup_completed` (actor the new administrator).
- `acceptInvitation` → `invitation_accepted` with the role, the inviter's stored name, the number of projects added, and `address` (the handler adds `clientAddressKey`).
- `AdminRecoveryStore.attempt`: in the new-code `transactionSync`, `admin_recovery_issued` (actor host; subject the active administrator with the secret's email, or the email alone); an unmatched attempt that is counted → `recordFailure` reason `wrong_admin_recovery_code` (actor network, no subject) in the counting step. `use` → `admin_recovery_used` (actor code holder, subject, address: the handler adds it).
- Failure keys: `‹network address key›|‹account id or "unknown"›|‹reason›`.

**Ask First:** logging `signin_busy`, `second_step_expired` or a key mismatch; any new await.

**Never:** storing the entered email when it matches no account, or any password or code; a second entry for one failure; changing what any refusal answers or counts.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Sign-in | right password, no two-step | `signed_in` "With a password." with the network address | N/A |
| Two-step sign-in | right password, right code; another with a recovery code | one `signed_in` each, method code / recovery code; nothing at the first step | N/A |
| Wrong password | active account | `signin_failed` "Wrong password.", subject the account, address | `signin_failed` |
| Unknown email (I7) | email matching no account | "Unknown address"; the entered text in no stored column | `signin_failed` |
| Deactivated (I7) | deactivated account's email, right password | "Account deactivated.", subject the account | `signin_failed` |
| Grouping (criterion 14) | six wrong passwords from one address in 40 s | one entry, count 6, first and last times | N/A |
| Minute boundary | a failure 61 s after the first | a second entry; the first's count unchanged | N/A |
| Reasons apart | wrong password then wrong code, one address and account | two entries | N/A |
| Two addresses | the same account from two IPv4 addresses | two entries | N/A |
| IPv6 | two addresses in one /64 | one entry, shown as the /64 | N/A |
| Unknown network address (I13) | no `CF-Connecting-IP` header in a stand-in env | entries grouped under "unknown"; shown "Network address not known" | N/A |
| Wait | an attempt refused by a wait | `signin_failed` reason wait, grouped | `signin_wait` |
| Second-step failures | wrong code; wrong recovery code; a wait | each reason's entry | as today |
| Not failures | `signin_busy`; `invalid_input`; `origin_refused`; `second_step_expired` | no entry | as today |
| Account changed | password changed between attempt and complete | no entry | `signin_failed` |
| Sign-out (I6) | live session; then again | one `signed_out` | N/A |
| Elsewhere | sign out everywhere else | `signed_out_elsewhere` | N/A |
| Set-up | set-up completed | `setup_completed` with installation name and administrator | N/A |
| Accepted | invitation with two projects accepted | `invitation_accepted`, 2 projects, the inviter, the address | N/A |
| Recovery issue (I4) | first attempt with a new secret | `admin_recovery_issued`, actor host, subject the administrator, expiry | N/A |
| Issue, no account | secret naming an email with no active administrator | `admin_recovery_issued` "For ‹email›, which is not an active administrator." | `admin_recovery_account_unusable` (after a correct code) |
| Replaced code | an old copy's earlier code | no issue entry | `admin_recovery_replaced` |
| Recovery use (I5) | right code, new password | `admin_recovery_used`, actor code holder, address | N/A |
| Wrong recovery codes | three wrong codes in a minute | one `admin_recovery_failed`, count 3, no subject | `admin_recovery_code_wrong` |
| Refused, uncounted | not issued; clock; shape | no entry | as today |
| Rollback | an append made to throw inside `complete`'s session step (test stub) | no session written, no entry | `internal_error` |

</frozen-after-approval>

## Code Map

- `server/installation/signInStore.ts` 886 (`attempt`), 968 (`complete`), 1114 (`secondStep`), 1510 (`endOtherSessions`), 1707 (`endSession`); `setupStore.ts` 435; `invitationStore.ts` 419; `adminRecoveryStore.ts` 209, 272.
- `server/api/handlers.ts` 519 (`signIn`: add `address` to `completeSignIn`), 674 (`acceptInvite`), 774 (`adminRecoveryUse`); `server/api/clientAddress.ts` `clientAddressKey`.
- Tests: new `server-tests/activity-signin.test.ts`, `server-tests/activity-recovery.test.ts`; existing sign-in, second-step, setup, invitation and admin-recovery tests whose row counts change (`brownfield.md`, "Older tests at risk").

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] Sign-in, second step and sign-out; set-up and acceptance; the recovery code.

**Acceptance Criteria:**
- Criterion 2: → "Sign-in", "Two-step sign-in", "Wrong password", "Second-step failures", "Sign-out", "Elsewhere" (the administrator's sign out everywhere: spec 3). Criterion 6: → "Recovery issue", "Recovery use". Criterion 7: → "Wrong password", "Deactivated", "IPv6". Criterion 8: → "Unknown email". Criterion 14: → "Grouping", "Minute boundary".
- Supporting 4: → "Accepted". 5: → "Set-up".
- Deferred I4, I5: → "Recovery issue", "Recovery use", "Wrong recovery codes". I6: → "Sign-out". I7: → "Unknown email", "Deactivated". I8: → "Set-up". I9: → "Sign-in", "Wrong password". I13: → "Unknown network address".

**Deliberate breakages:** storing the entered email for an unknown address; logging the attempt again at `complete` for an unknown email; an entry on a repeated sign-out; grouping without the reason; an issue entry for a replaced code.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; every existing sign-in, set-up, invitation and recovery test passes, changed only where it counts rows an entry now adds.
