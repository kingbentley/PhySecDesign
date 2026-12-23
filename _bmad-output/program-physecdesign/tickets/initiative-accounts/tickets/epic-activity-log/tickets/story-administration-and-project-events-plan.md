---
ticket: "3b"
title: "Story 1.14, spec 3b: Administration and project events"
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
- [x] Tests first, run failing.
- [x] Actor and clock pass-through; accounts and two-step control; invitations and links; projects and members.

**Acceptance Criteria:**
- Criterion 3: → "Two-step reset", "Required" (own changes and a link's use: spec 3). Criterion 4: → "Invitation issued", "Invitation cancelled", "Reset link issued, cancelled" (accepted: spec 2b). Criterion 5: → "Email", "Role", "Members", "Deactivate, reactivate", "Project" (set-up: spec 2b).
- Supporting 1: entries for the page. 2: → "Signed out everywhere". 9: the flag in every row.
- Deferred I1: → "Rename", "Email", "Invitation issued", "Signed out everywhere". I2: → its rows. I3: → "Project", "Members". I10 (issue, cancel), I12 (roles, deactivation): their rows.

**Deliberate breakages:** appending before a refusal check; reading the old role after the write; dropping the actor pass-through; an entry for the same role.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; every existing store and route test passes, changed only where it counts rows an entry now adds.

## Build Record

Built 2026-12-09 with `bmad-build` on branch `claude/story-1-14-build-3b-acd657` (cut from `story/1.14` at `1a69be9`, spec 3 merged). Implementation by a subagent on `opus` (the session's model); the three review layers on `opus` at medium effort (Kevin's instruction). The sprint-status sync was skipped: SPEC.md forbids a spec build to change `sprint-status.yaml`. `baseline_commit` (`f51009d`) predates the spec's own commits, so the reviewed diff was taken against `1a69be9` and holds `site-studio/` only.

- **What was built.**
  - `AccountAdminStore`: `changeRole`, `deactivate`, `reactivate`, `rename`, `changeEmail` and `signOut` take the gate's actor and the deciding time. A private `record` appends each entry after the step's checks and writes. It names the gate's actor, with the name the gate read and the email from the actor's row. When administrators act on their own account, the email comes from the subject instead, so a change of their own email names them by the email they had. It names the account acted on as it was before the change, and sets `viaAdministration`. Entries: `role_changed`, `account_deactivated`, `account_reactivated`, `name_changed` (through Administration, always with a subject; spec 3's own rename in `accountStore.ts` is unchanged), `email_changed`, `signed_out_everywhere`, `reset_link_issued` (written in `issueResetLink`, which holds the account's row, after `ResetLinkStore.issue`), `two_step_reset`, `two_step_required`, `two_step_not_required`.
  - `changeRole` checks the same role explicitly and returns before any write. The old role is read before the write. Its detail's flags come from counts read in the step: for a demotion, `cancelSentBy` (live invitations only, since marking an expired one cancels nothing usable) plus `cancelIssuedBy`; for a promotion, `cancelForAccount`. `deactivate` and `changeEmail` count live sessions before ending them. So does `signOut`, so a deactivated account, or one with none, reads "No session was live."
  - `InvitationStore`: `createInvitation` appends `invitation_issued` (email, role, each project by its name and role in the order given, expiry, and `replaced` when line 303's delete removed an earlier invitation to the email); `cancelOne(linkId, actor, now)` appends `invitation_cancelled` with the email. `cancelSentBy` answers a count.
  - `ResetLinkStore`: `cancel(linkId, actor, now)` appends `reset_link_cancelled`, naming the link's account; `cancelIssuedBy` answers a count.
  - `MembershipStore`: `addMember`, `changeRole(actor, …, decideAt)` and `removeMember(actor, …, decideAt)` append `member_added`, `member_role_changed` (only for a new role) and `member_removed` (with the role held, read before the write), each with the project's id and name at the time.
  - `ProjectStore.createProject` appends `project_created`, marked `viaAdministration` when the route the gate admitted is administrator only (the flag follows the route, D-7).
  - `Installation.ts` passes `admitted.actor` and `decideAt` to every call that lacked them. `shared/activity.ts`, `activityLog.ts` and `server/api/handlers.ts` were not changed; no operation input gained a field.
- **Checks after the review's patches** (in `site-studio/`, one at a time, after `npm ci`): `npm run typecheck` passed; `npm test` 885 of 885; `npm run test:server` 1,348 of 1,348 in 79 files (`activity-administration.test.ts` 27); `npm run build` passed (the usual chunk-size warning). No browser test: nothing under `src/` changed.
- **Matrix rows and their tests** (`activity-administration.test.ts`):
  - Two-step reset: "Two-step reset (I2)".
  - Required: "Required (I2)"; it also shows that the requirement already held is refused `user_changed` with no entry.
  - Required refused: "Required refused".
  - Invitation issued: "Invitation issued (I1)"; also "Invitation refused".
  - Invitation cancelled: "Invitation cancelled (I2)".
  - Reset link issued, cancelled: "Reset link issued, cancelled (I2)".
  - Rename: "Rename (I1)".
  - Email: "Email (I1)", "Email, own account (D-6)".
  - Email taken: "Email taken".
  - Role: "Role", "Sent links alone", "Sent links expired".
  - Last administrator: "Last administrator".
  - Deactivate, reactivate: "Deactivate, reactivate (I12)", "Deactivate with nothing live".
  - Version: "Version".
  - Signed out everywhere: "Signed out everywhere (I1; supports criterion 2)", "Signed out everywhere, own account (D-6, D-7)".
  - Project: "Project (I3)".
  - Members: "Members (I3)".
  - Member conflict: "Member conflict".
  - Actor: "Actor", and every entry test, whose `expectAdministrative` asserts the gate's actor, the `viaAdministration` flag and `marksOf` giving Administrative change.
  - D-1 rollbacks, at least one for each store whose step gained an append, in three "Rollback (D-1)" tests: role change, deactivation, invitation and member; reset link cancel and project; email change and sign out everywhere.
  - No secret, its hash or a link id in any stored column of either log table: "Invitation issued (I1)", "Invitation cancelled (I2)", "Reset link issued, cancelled (I2)".
- **Tests first.** The implementing subagent wrote the tests after the code, then ran them against the base, and 15 of 21 failed. This session repeated the run with the 23 tests then present and the six server files put back to `1a69be9`: 17 failed. The 6 that passed check only refusals and no-ops. The files were restored and their checksums compared.
- **Deliberate breakages,** each planted by this session, run against `activity-administration.test.ts`, then restored and checksums compared:
  - Appending before a check:
    - `name_changed` appended before the same-name return (a return that commits): "Rename (I1)" and "Actor" failed.
    - `email_changed` appended before the `account_email_taken` throw: "Email (I1)" failed on the extra entry. "Email taken" still passed, because the refusal's throw rolls the planted append back with the step (D-1), so that form of the breakage cannot be reached.
  - Reading the old role after the write: "Role" failed.
  - Dropping the actor pass-through (the account acted on put in its place in `renameAccount`): "Rename (I1)" and "Actor" failed.
  - An entry for the same role: "Role" failed.
  - After the review, reading the actor's email from the row after the write: "Email, own account (D-6)" failed.
- **Older tests:** none counts the rows these entries add, so no count changed. Three changed only for the new store signatures: `link-cancel.test.ts` (`cancelOne`), `reset-links.test.ts` (`cancel`), `project-store.test.ts` (its `removeMember` helper).

## Review Triage Log

Layers: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V), each on `opus` at medium effort. None was skipped.

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| B1, E1 | Blind, Edge | An administrator changing their own email is logged with the new email as actor and the old as subject | medium | `record` read the actor's row after `changeEmail`'s update; `changeEmail` has no own-account refusal | patch: when actor and subject are the same account, the actor's email comes from the subject (read before the change); test "Email, own account (D-6)" |
| B4, E3 | Blind, Edge | `project_created`'s flag came from every route in `accepts`, not the route admitted | low | It is vacuously true for an empty list, and would drop for every creation once story 1.15 adds a standard-user route | patch: the class of `servedRoute(caller.gate.route)`, as `gate.ts` reads it |
| V1, B10 (part) | Gap, Blind | No test makes `sentLinksCancelled` true through reset links the account issued alone | low (pre-verified) | Every such test has an invitation from the account | patch: "Sent links alone" (demoted on one installation, deactivated on another) |
| V2, B10 (part) | Gap, Blind | `cancelSentBy`'s live filter is never exercised | low (pre-verified) | No test has an expired, uncancelled invitation from the account | patch: "Sent links expired" |
| B5 | Blind | No rollback test for the email change or sign out everywhere, which end sessions before the append | low | The other stores' rollbacks show the step undone; these two delete sessions | patch: a third "Rollback (D-1)" test; the email, version and session survive |
| B8 | Blind | The unknown-account sign-out check accepts two codes | low | `toMatch(/account_not_found\|invalid_input/)` | patch: an id the route accepts, with `account_not_found` asserted |
| B9 (part) | Blind | The `ResetLinkStore.issue` doc comment's first line is far over the file's width | low | `resetLinkStore.ts` | patch: reflowed |
| B2, E2 | Blind, Edge | `invitation_issued.replaced` is true when the earlier invitation was already cancelled or expired | false | The frozen spec gives the replacement sentence "when an earlier invitation to the email was deleted (`invitationStore.ts` 303)". That delete removes cancelled and expired rows too, so the sentence states what the step did | rejected |
| B3 | Blind | `reset_link_issued` omits the earlier link it replaced | false | `wording.md` has no such variant, and the spec says to ask before adding any text not in it; the replaced link's cancellation is the issue's implicit consequence (D-2) | rejected |
| B6 | Blind | The actor's resolution is written in five stores | low | The reads are small and local. A shared helper across stores is more than a direct correction, and the implementer avoided one for import-cycle risk. The one fragile case (B1) is fixed | rejected |
| B7 | Blind | The new `actor` parameter sits in a different position in each store | false | No named harm: every call site is in `Installation.ts` and type-checked, and a route test asserts each entry's actor | rejected |
| B9 (part) | Blind | "Nothing here logs." in the store headers now misleads | false | The phrase means no console or diagnostic logging, as `activityLog.ts` itself uses it; each header gains a story 1.14 line saying the store appends entries | rejected |
| B10 (part) | Blind | No test of a deactivated administrator demoted (`demotesAny` without `demotes`) | low | This is existing story 1.9 and 1.11 behaviour, and the entry's flags use the same counts that "Sent links alone" tests | rejected |

Patched 7 entries (B1 with E1, B4 with E3, V1, V2, B5, B8, B9's line width). Nothing deferred. No intent gap or bad spec, so no loopback.

**Later ruling, 2026-12-10 (note added in pull request 26's review round 1; the frozen section above is unchanged):** the `invitation_issued` replacement sentence ("It replaces the earlier invitation to this email.") is now written only when a *live* earlier invitation to the email existed (not cancelled, not expired at the deciding time); every earlier row is still deleted. This overturns the triage ruling B2/E2 above and the frozen text's "when an earlier invitation to the email was deleted". See ruling #1 of story 1.14's whole-story review, `_bmad-output/implementation-artifacts/spec-1-14-whole-story-review-1.md` (Claude's, accepted on Kevin's instruction, 2026-12-10).
