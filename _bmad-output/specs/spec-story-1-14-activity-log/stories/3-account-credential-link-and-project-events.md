---
title: "Story 1.14, spec 3: Account, credential, link and project events"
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

> Builds to D-2, D-6, D-15. Needs spec 2 (the secrets test runs its flows). Owns criteria 3, 4, 5 and 11; supports 2 (the administrator's sign out everywhere). Takes deferred rows I1, I2, I3, and the rest of I10, I11, I12. **Proposed: awaiting rulings; build only after the freeze.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Changes to passwords, two-step verification, invitations, reset links, accounts, roles, projects and memberships leave no record.

**Approach:** Each operation in `wording.md`'s catalogue marked spec 3 appends its entry in its own step, with the gate's actor; then one test runs every flow and searches the stored log for every secret.

## Boundaries & Constraints

**Always:**
- `Installation.ts` passes `admitted.actor` to every store call below that does not take it today (`changeRole`, `deactivate`, `reactivate`, `rename`, `changeEmail`, `signOut`, `cancelOne`, `ResetLinkStore.cancel`, `MembershipStore.changeRole`, `removeMember`); the stores that decide through the gate themselves (`AccountStore`, `TwoStepStore`, `ProjectStore`, `InvitationStore.createInvitation`) use the actor their own `decide` answers.
- Each entry is appended after the store's own checks and writes, in the same step; a refusal throws before the append (or the rollback removes it); a no-op that writes nothing writes no entry.
- Detail values as `wording.md`: the role, name and email before and after read in the step before the write; a project's name and a member's role read in the step; an invitation's projects as name and role pairs (at most the 200 an invitation allows); `role_changed`'s demotion or promotion line from `changeRole`'s `demotesAny` and `promotes`; `password_reset`'s issuer name from the link row.
- `server-tests/activity-secrets.test.ts` (D-15): every flow of D-15 through the routes; collects every secret and its SHA-256 hex; reads every column of every `activity_log` row through `runInDurableObject`; fails on any match, or on a password's first 12 characters.

**Ask First:** an entry for an implicit consequence (D-2's one entry per action); logging account-check failures.

**Never:** a secret, link, code or password in a detail; an entry from a refused call; changing what any operation answers.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Password change | own, right current password | `password_changed`, actor = the person, no subject | N/A |
| Wrong current password | own change refused | no entry | as today |
| Reset link used (I2) | a live link used | `password_reset`, issuer's name | N/A |
| Recovery codes | renewed | `recovery_codes_renewed` | N/A |
| Two-step on / off | confirmed; turned off | `two_step_on`; `two_step_off` | N/A |
| Two-step reset (I2) | administrator resets another's | `two_step_reset`, subject | N/A |
| Required (I2) | required; then removed | `two_step_required`; `two_step_not_required` | N/A |
| Required refused | `two_step_self_required` | no entry | as today |
| Invitation issued (I1) | with two projects | `invitation_issued`: email, role, both projects and roles, expiry | N/A |
| Invitation cancelled (I2) | cancelled by its link id | `invitation_cancelled` with its email | N/A |
| Reset link issued, cancelled (I2) | issued; then cancelled | `reset_link_issued` with expiry; `reset_link_cancelled` | N/A |
| Rename (I1) | administrator renames A; A renames themselves | `name_changed` with subject (A mark); without subject (no mark); old and new names | N/A |
| Same name | rename to the name held | no entry | N/A |
| Email (I1) | changed | `email_changed`, earlier and new email | N/A |
| Email taken | refused | no entry | `account_email_taken` |
| Role | promote; demote one who sent an invitation | `role_changed` with the promotion line; with the demotion line | N/A |
| Last administrator | demotion refused | no entry | `last_administrator` |
| Deactivate, reactivate | each | `account_deactivated`; `account_reactivated` | N/A |
| Version | stale version | no entry | `user_changed` |
| Signed out everywhere | administrator signs A out everywhere | `signed_out_everywhere`, subject A | N/A |
| Project (I3) | created | `project_created` with its name | N/A |
| Members (I3) | added as Viewer; changed to Editor; removed | `member_added`; `member_role_changed` Viewer → Editor; `member_removed` who was Editor | N/A |
| Member conflict | stale version | no entry | `membership_changed` |
| Secrets (criterion 11) | every flow of D-15 | no stored column holds any secret, hash or 12-character prefix | N/A |
| Actor | every entry above | actor id and name are the gate's, never from the request body | N/A |

</frozen-after-approval>

## Code Map

- `server/installation/accountStore.ts` 145, 189; `twoStepStore.ts` 745, 807, 843; `resetLinkStore.ts` 175, 200, 313; `accountAdminStore.ts` 227–447; `invitationStore.ts` 277, 350; `membershipStore.ts` 133, 187, 204; `projectStore.ts` 165; `Installation.ts` 590–760 (the calls).
- Tests: new `server-tests/activity-changes.test.ts`, `server-tests/activity-secrets.test.ts`; existing account-admin, two-step, reset-link, invitation, membership and project tests whose row counts change.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] Own account and two-step; administration and links; projects and members; the secrets test.

**Acceptance Criteria:**
- Criterion 3: → "Password change", "Reset link used", "Recovery codes", "Two-step on / off", "Two-step reset", "Required". Criterion 4: → "Invitation issued", "Invitation cancelled", "Reset link issued, cancelled" (accepted: spec 2). Criterion 5: → "Email", "Role", "Members", "Deactivate, reactivate", "Project" (set-up: spec 2). Criterion 11: → "Secrets".
- Supporting 2: → "Signed out everywhere". Deferred I1: → "Rename", "Email", "Invitation issued", "Signed out everywhere". I2: → its rows. I3: → "Project", "Members".

**Deliberate breakages:** appending before a refusal check; reading the old role after the write; dropping the actor pass-through (the entry names nobody); putting the reset link's secret hash in its detail.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; every existing store and route test passes, changed only where it counts rows an entry now adds.
