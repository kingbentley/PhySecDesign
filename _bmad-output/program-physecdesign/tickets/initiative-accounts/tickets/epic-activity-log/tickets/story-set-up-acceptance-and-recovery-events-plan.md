---
ticket: "2b"
title: "Story 1.14, spec 2b: Set-up, acceptance and recovery events"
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

> Builds to D-2, D-4, D-5, D-6, D-12. Needs spec 2. Owns criterion 6; supports 1, 4 (accepted) and 5 (set-up). Takes deferred rows I4, I5, I8, and the acceptance parts of I1 and I10. Kevin's decisions built here: D-4, D-5, D-12. **Frozen 2026-12-09 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Set-up, an accepted invitation and the administrator recovery code leave no record.

**Approach:** Each writes `wording.md`'s entry in its existing step; the recovery code's wrong attempts and waits go through `recordFailure` (event `admin_recovery`).

## Boundaries & Constraints

**Always:**
- The handlers `setup`, `acceptInvite` and `adminRecoveryUse` add `address: clientAddressKey(request)` to their object inputs (`createFirstAdministrator`, `acceptInvitation`, `adminRecoveryUse`); `adminRecoveryAttempt`'s input already carries it.
- `createFirstAdministrator` → `setup_completed` (actor the new administrator, the installation's name, the address).
- `acceptInvitation` → `invitation_accepted` with the role, the inviter's stored name, the number of memberships `addFromInvitation` wrote, and the address; it uses its `now` (D-1).
- `AdminRecoveryStore.attempt`: in the new-code `transactionSync`, `admin_recovery_issued` (actor host; subject the active administrator with the secret's email, or the email alone; the expiry). After the code is live: an unmatched attempt that is counted → failure `wrong_code`; an attempt refused `admin_recovery_wait` → failure `wait`, written in its own `transactionSync` after the refusal is decided and before it is thrown. Refusals before counting (not issued, clock, replaced, shape, account unusable, set-up open) write nothing.
- `use` → `admin_recovery_used` in its step (actor code holder, subject, address; "Two-step verification reset." only when two-step was on before `resetForAccount`).

**Ask First:** an issue entry for a code recorded as replaced; any new await.

**Never:** a code, fingerprint or password in any entry; changing what any refusal answers or counts.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Set-up (I8) | set-up completed | `setup_completed` with installation name, administrator, address | N/A |
| Accepted (I1, I10) | an invitation with two projects accepted; one with none | `invitation_accepted` "Added to 2 projects."; "Added to no project." with the inviter and address | N/A |
| Recovery issue (I4) | first attempt with a new secret | `admin_recovery_issued`, actor host, subject the administrator, expiry | N/A |
| Issue, no account | secret naming an email with no active administrator, right code | issue entry "For ‹email›, which is not an active administrator." | `admin_recovery_account_unusable` |
| Replaced code | an old copy's earlier code | no issue entry | `admin_recovery_replaced` |
| Recovery use (I5) | right code, new password, two-step on; again for an account with two-step off | `admin_recovery_used` with each detail and the address | N/A |
| Wrong recovery codes | three wrong codes in a minute from one address | one `admin_recovery_failed`, count 3, no account | `admin_recovery_code_wrong` |
| Recovery wait | an unmatched attempt refused by the wait | failure reason refused while waiting, persisted | `admin_recovery_wait` |
| Refused, uncounted | not issued; clock; shape | no entry | as today |

</frozen-after-approval>

## Code Map

- `server/installation/setupStore.ts` 435; `invitationStore.ts` 419; `adminRecoveryStore.ts` 209, 272; `membershipStore.ts` 166 (`addFromInvitation`).
- `server/api/handlers.ts` 427 (`setup`), 674 (`acceptInvite`), 774 (`adminRecoveryUse`).
- Tests: new `server-tests/activity-recovery.test.ts`, `server-tests/activity-setup-and-acceptance.test.ts`; existing set-up, invitation and administrator recovery tests whose row counts change.

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] Set-up and acceptance; the recovery code's issue, failures and use.

**Acceptance Criteria:**
- Criterion 6: → "Recovery issue", "Recovery use".
- Supporting 1: entries for the page. 4: → "Accepted". 5: → "Set-up".
- Deferred I1 (acceptance memberships), I10 (acceptance): → "Accepted". I4, I5: → "Recovery issue", "Recovery use", "Wrong recovery codes", "Recovery wait". I8: → "Set-up".

**Deliberate breakages:** an issue entry for a replaced code; writing the recovery wait inside a step that rolls back; "Two-step verification reset." when it was off.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; every existing set-up, invitation and recovery test passes, changed only where it counts rows an entry now adds.

## Build Record

Built 2026-12-09 with `bmad-build` on branch `claude/story-1-14-build-2b-061052` (cut from `story/1.14` at `22584f8`, spec 2 merged). Implementation by a subagent on `opus` (the session's model); the three review layers on `opus` at medium effort (Kevin's instruction). The sprint-status sync was skipped: SPEC.md forbids a spec build to change `sprint-status.yaml`. `baseline_commit` (`f51009d`) predates the spec's own commits, so the reviewed diff was taken against `22584f8` and holds `site-studio/` only.

- **What was built.**
  - `createFirstAdministrator` writes `setup_completed` in its step: the new administrator acts, with the installation's name and the network address.
  - `acceptInvitation` writes `invitation_accepted` in its step, at its `now`: the role, the inviter's stored name, the memberships `addFromInvitation` wrote and the network address. `addFromInvitation` now answers that number: the account's membership rows after the insert, all of which it wrote, because the account is new.
  - `AdminRecoveryStore.attempt`:
    - It writes `admin_recovery_issued` in the new-code `transactionSync`: actor the host; subject the active administrator the email names, or that email alone in the detail; the expiry.
    - Counting now runs in a `transactionSync`, which writes an unmatched counted attempt's `wrong_code` failure with no account.
    - An `admin_recovery_wait` refusal is caught. Its `wait` failure is written in a `transactionSync` of its own, and the refusal is thrown again.
  - `use` reads whether a confirmed two-step row existed before `resetForAccount`, then writes `admin_recovery_used` in its step (actor the code holder, the account, the network address).
  - The handlers `setup`, `acceptInvite` and `adminRecoveryUse` send `address: clientAddressKey(request)`. The three object inputs take `address` as optional, defaulting to `unknown`, as spec 2 did for `completeSignIn`. `Installation.ts` passes the inputs whole and needed no change. `shared/activity.ts` and `activityLog.ts` were not changed.
- **Checks after the review's patches** (in `site-studio/`, one at a time, after `npm ci`): `npm run typecheck` passed; `npm test` 885 of 885; `npm run test:server` 1,305 of 1,305 in 77 files (`activity-recovery.test.ts` 13, `activity-setup-and-acceptance.test.ts` 8); `npm run build` passed (the usual chunk-size warning). No browser test: nothing under `src/` changed. Every matrix row is covered by a named test that ran and passed.
- **Matrix rows and their tests** (`activity-setup-and-acceptance.test.ts` (SA), `activity-recovery.test.ts` (R)):
  - Set-up (I8): SA "Set-up", "Set-up without a client address".
  - Accepted (I1, I10): SA "Accepted with two projects", "Accepted with none, and with one".
  - Recovery issue (I4): R "Recovery issue"; through the routes, R "Recovery use (I5)" (the issue entry's actor, subject, address and detail).
  - Issue, no account: R "Issue, no account".
  - Replaced code: R "Replaced code".
  - Recovery use (I5): R "Recovery use (I5)" (routes, two-step on, then off), "Recovery use in the store".
  - Wrong recovery codes: R "Wrong recovery codes" (routes), "Wrong codes" (store).
  - Recovery wait: R "Recovery wait".
  - Refused, uncounted: R "Refused, uncounted" (store, and routes: not issued, shape); also R "Refused use", SA "Refused set-up", "Refused acceptance".
  - D-1 rollbacks: four "Rollback (D-1)" tests (set-up, acceptance, issue, use).
  - No code, fingerprint, password, stored password hash, set-up code or invitation secret in any stored column of either log table: R "Recovery issue", "Recovery use (I5)", "Wrong recovery codes"; SA "Set-up", "Set-up without a client address", "Accepted with two projects", "Refused acceptance".
- **Tests first.** The orchestrating session ran the 17 new tests against the five server files as they were at `22584f8`: 15 failed. The 2 that passed check only that refusals write nothing. The files were restored and their checksums compared.
- **Deliberate breakages,** each planted by the orchestrating session in `adminRecoveryStore.ts`, run against `activity-recovery.test.ts`, then restored and its checksum compared:
  - An issue entry for a replaced code: "Replaced code" failed.
  - The wait written only inside the rolled-back counting step: "Recovery wait" failed.
  - "Two-step verification reset." written when two-step was off: "Recovery use in the store" and the route's "Recovery use (I5)" both failed.
- **Older tests:** none changed. No existing set-up, invitation or recovery test counts the rows these entries add, and none of their "writes nothing" checks covers a refusal that now writes. They all pass.
- **Counting runs in a step.** A recovery wait refusal now also rolls back `countAttempt`'s time-based clean-up of expired tickets and counts. That clean-up runs again at the next attempt. What the refusal answers and counts is unchanged ("Recovery wait" compares the counts).

## Review Triage Log

Layers: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V), each on `opus` at medium effort. None was skipped.

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| V1 | Gap | No test shows that a throwing append rolls back set-up, acceptance or the recovery use | low (pre-verified) | Only the sign-in rollback tests swap `append` | patch: Rollback (D-1) tests for set-up, acceptance, the code's issue and its use |
| B3 | Blind | The D-1 rollback is claimed in comments, not tested | low | Same as V1 | patch (with V1) |
| V2, B1, E3 | Gap, Blind, Edge | A throwing wait entry replaces `admin_recovery_wait` with an internal error | false | D-1's ruled fail-closed write (limit 17), as spec 2's E3 | rejected |
| B2 | Blind | Every wait refusal now writes to storage | false | D-12 rules that the wait is recorded; grouping bounds the rows (D-4) | rejected |
| B4 | Blind | `addFromInvitation` counts the account's rows, not the rows it wrote | false | Its only caller passes a just-inserted account, so the two are equal | rejected |
| B5 | Blind | No test for a project deleted between invite and acceptance | false | No code deletes a project | rejected |
| B6 | Blind | The breakages leave no record | false | Recorded in the Build Record above | rejected |
| B7 | Blind | No existing test was changed | false | None counts the rows these entries add; recorded above | rejected |
| B8 | Blind | Two tests search only `activity_log` for secrets | low | "Set-up without a client address" and "Refused acceptance" | patch: both use `storedSecretsFound` over both tables |
| B9 | Blind | The route issue entry is only counted | low | "Recovery use (I5)" | patch: actor, subject, address and detail asserted |
| B10 | Blind | Log-reading helpers are copied between test files | low | Small helpers, test-only; moving them is more than a direct correction | rejected |
| B11 | Blind | The set-up and acceptance actors take name and email from the input | false | `insertUser` stores exactly those values | rejected |
| B12 | Blind | A pending two-step enrolment could read as "on" | false | `secretRow` reads `two_step`, which holds only confirmed set-ups; pending ones are in `two_step_setups` | rejected |
| E1, E2 | Edge | An address of 65 to 100 characters, or `many`, fails the log write | false | Every caller passes `clientAddressKey`: an IPv4 address, an IPv6 /64 or `unknown`, never over 64 characters, never `many` (spec 2's E2) | rejected |

Patched 4 (V1 and B3 as one entry, B8, B9). Nothing deferred.
