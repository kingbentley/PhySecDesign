---
title: "Story 1.14, spec 3b: Administration and project events"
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

> Builds to D-2, D-6, D-7. Needs spec 3. Owns criteria 3, 4 and 5; supports 1, 2 (the administrator's sign out everywhere) and 9 (the `viaAdministration` flag). Takes deferred rows I1, I2, I3, and the administration parts of I10 and I12. **Frozen 2026-12-09 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Administrators' changes to accounts, links, invitations, projects and members leave no record.

**Approach:** Every operation behind an administrator-only route appends `wording.md`'s entry in its existing step, with the gate's actor, the account acted on always named, and the `viaAdministration` flag.

## Boundaries & Constraints

**Always:**
- `Installation.ts` passes `admitted.actor` and the step's `decideAt` to every call below that lacks them today (`changeRole`, `deactivate`, `reactivate`, `rename`, `changeEmail`, `signOut`, `cancelOne`, `ResetLinkStore.cancel`, `MembershipStore.addMember` keeps its actor, `changeRole`, `removeMember`); `ProjectStore.createProject` and `InvitationStore.createInvitation` use the actor their own `decide` answers.
- Each entry is appended after the store's checks and writes, in the same step; a refusal throws before it (or rolls it back). No-ops write nothing: `changeRole` gains an explicit same-role check that returns before any write; the others already return early.
- Details from what the step did: `role_changed`'s line only when the demotion or promotion cancelled something (counts read in the step); `account_deactivated`'s and `email_changed`'s sentences only for what happened (sessions live for an active account, a link cancelled); `invitation_issued`'s replacement sentence when an earlier invitation to the email was deleted (`invitationStore.ts` 303); `signed_out_everywhere` "No session was live." for a deactivated account or one with none.
- Every entry here names its subject, even the administrator's own account, and sets `viaAdministration` (D-6, D-7). Project and membership entries carry the project's id and name at the time.

**Ask First:** an entry for an implicit consequence (D-2's one entry per action).

**Never:** a link, secret or code in a detail; an entry from a refused or no-op call; changing what any operation answers.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Two-step reset (I2) | administrator resets another's | `two_step_reset`, subject, Administrative change | N/A |
| Required (I2) | required; then removed | `two_step_required`; `two_step_not_required` | N/A |
| Required refused | `two_step_self_required` | no entry | as today |
| Invitation issued (I1) | with two projects; again to the same email | `invitation_issued` with email, role, both projects, expiry; the second with the replacement sentence | N/A |
| Invitation cancelled (I2) | cancelled by its link id | `invitation_cancelled` with its email | N/A |
| Reset link issued, cancelled (I2) | issued; then cancelled | `reset_link_issued` with expiry; `reset_link_cancelled` | N/A |
| Rename (I1) | administrator renames A; renames themselves through Administration; the same name | marked entries naming A, then the administrator; none for the same name | N/A |
| Email (I1) | an active account; a deactivated one | `email_changed` with both emails and "Every session ended." only for the active one | N/A |
| Email taken | refused | no entry | `account_email_taken` |
| Role | promote one with a live reset link; demote one who sent an invitation; the same role | each line as it happened; no entry for the same role | N/A |
| Last administrator | demotion refused | no entry | `last_administrator` |
| Deactivate, reactivate | each | `account_deactivated` with what happened; `account_reactivated` | N/A |
| Version | stale version | no entry | `user_changed` |
| Signed out everywhere | A with sessions; a deactivated B | `signed_out_everywhere` "Every session ended."; "No session was live." | N/A |
| Project (I3) | created | `project_created` with its name | N/A |
| Members (I3) | added as Viewer; changed to Editor; removed | `member_added`; `member_role_changed` Viewer → Editor; `member_removed` who was Editor | N/A |
| Member conflict | stale version | no entry | `membership_changed` |
| Actor | every entry above | the gate's actor, never the request body | N/A |

</frozen-after-approval>

## Code Map

- `server/installation/accountAdminStore.ts` 227–447; `invitationStore.ts` 277, 303, 350; `resetLinkStore.ts` 175, 200; `membershipStore.ts` 133, 187, 204; `projectStore.ts` 165; `Installation.ts` 590–760 (the calls).
- Tests: new `server-tests/activity-administration.test.ts`; existing account-admin, invitation, reset-link, membership and project tests whose row counts change.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] Actor and clock pass-through; accounts and two-step control; invitations and links; projects and members.

**Acceptance Criteria:**
- Criterion 3: → "Two-step reset", "Required" (own changes and a link's use: spec 3). Criterion 4: → "Invitation issued", "Invitation cancelled", "Reset link issued, cancelled" (accepted: spec 2b). Criterion 5: → "Email", "Role", "Members", "Deactivate, reactivate", "Project" (set-up: spec 2b).
- Supporting 1: entries for the page. 2: → "Signed out everywhere". 9: the flag in every row.
- Deferred I1: → "Rename", "Email", "Invitation issued", "Signed out everywhere". I2: → its rows. I3: → "Project", "Members". I10 (issue, cancel), I12 (roles, deactivation): their rows.

**Deliberate breakages:** appending before a refusal check; reading the old role after the write; dropping the actor pass-through; an entry for the same role.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; every existing store and route test passes, changed only where it counts rows an entry now adds.
