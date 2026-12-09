---
title: "Story 1.14, spec 2b: Set-up, acceptance and recovery events"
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
- [ ] Tests first, run failing.
- [ ] Set-up and acceptance; the recovery code's issue, failures and use.

**Acceptance Criteria:**
- Criterion 6: → "Recovery issue", "Recovery use".
- Supporting 1: entries for the page. 4: → "Accepted". 5: → "Set-up".
- Deferred I1 (acceptance memberships), I10 (acceptance): → "Accepted". I4, I5: → "Recovery issue", "Recovery use", "Wrong recovery codes", "Recovery wait". I8: → "Set-up".

**Deliberate breakages:** an issue entry for a replaced code; writing the recovery wait inside a step that rolls back; "Two-step verification reset." when it was off.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; every existing set-up, invitation and recovery test passes, changed only where it counts rows an entry now adds.
