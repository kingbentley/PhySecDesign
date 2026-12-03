---
title: "Story 1.10, spec 3: Inviting with projects"
type: 'feature'
created: '2026-12-03'
status: 'draft'
route: 'dispatch'
baseline_commit: 'ad15532'
story_key: '1-10-administration-users'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/wording.md'
---

> Builds to D-6 and D-8 as ruled. Needs spec 2 (by order: shared files). Owns criteria 4 and 9; supports 8. Takes deferred rows B3, B5, B6. **Draft.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An invitation cannot name projects, `invite` lacks the page binding, and a deactivated account's email is refused with the same words as an active one.

**Approach:** `invite` gains `accountId` and optional `projects`; a new `invitation_projects` table; memberships inserted in the accepting step; a new refusal. Covers CAP-3's server part.

## Boundaries & Constraints

**Always:**
- `inviteInput` (`shared/invitation.ts` 85) = `{ accountId, email, name, role, projects? }`, `projects` an array of `{ projectId, role: "editor" | "viewer" }`; `invite` gains `bindsAccount: true`; its summary as `wording.md`.
- `createInvitation`, in its step after the gate: an inactive account's email → `invitation_account_deactivated` (field `email`); an active one → `invitation_email_taken`; a repeated `projectId` → `invalid_input` (field `projects`) (checked by the input schema); an unknown project → `project_not_found` (field `projects`); nothing written on any refusal. Then the earlier row for the email is deleted with its project rows, the invitation written, and one `invitation_projects` row per project.
- `invitation_projects(invitation_hash TEXT, project_id TEXT, role TEXT CHECK (role IN ('editor','viewer')), PRIMARY KEY (invitation_hash, project_id))`, created beside `invitations` under data format 1; deleted with the invitation by every path that deletes one (replace, accept, prune); kept with a cancelled one.
- `acceptInvitation`, in its step after inserting the account: for each project row a membership (version 1, `added_by` the invitation's `inviter_id`, `added_by_name` that account's current name in `users`, falling back to the invitation's `inviter_name`, `added_via` the invitation's `inviter_via`, `added_at` the deciding time), through a synchronous `MembershipStore` method given to `InvitationStore`; then the project rows deleted. Acceptance refusals unchanged.
- The live-invitations list of spec 1 fills `projects` from the table.
- `src/admin/invitationClient.js` sends `accountId` (the panel passes it); nothing else on the page changes here.
- Tests posting `invite` send `accountId` (list in `brownfield.md`); each change named in the record.

**Ask First:** recording the inviter's name at invite time instead of at acceptance.

**Never:** the invitation page's read (`invitationRead`) or its text; story 1.11's cancelling.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| With projects | P1 Editor, P2 Viewer; accepted | memberships with those roles, `added_by` the inviter, `added_by_name` the inviter's name at acceptance | N/A |
| Inviter renamed | inviter renamed between invite and accept | the new name | N/A |
| Without projects | none | no membership; as story 1.4 | N/A |
| Administrator role | role administrator with P1 | the membership is written | N/A |
| Replaced | re-invite same email with P3 only | accept gives P3 only | N/A |
| Repeated project | P1 twice | nothing written | `invalid_input` (projects) |
| Unknown project | an id that does not exist | nothing written | `project_not_found` (projects) |
| Deactivated email | a deactivated account's email | nothing written | `invitation_account_deactivated` (email) |
| Active email | an active account's email | nothing written | `invitation_email_taken` (email) |
| Cancelled | sender demoted, link opened | `invitation_unusable`; no membership | 410 |
| Binding | another page's `accountId`; none | refused / `invalid_input` | `account_changed` |
| Standard user | invite with projects | nothing written | `administrator_only` |

</frozen-after-approval>

## Code Map

- `shared/invitation.ts` (85), `shared/routes.ts` `invite` (509), `shared/refusal.ts`.
- `server/installation/invitationStore.ts`: `createInvitation` (202–239), `emailHasAccount` (168), `acceptInvitation` (273–299), `cancelSentBy` (246), prune (161).
- `server/installation/membershipStore.ts` `addMember` (128) or a smaller synchronous insert; `Installation.ts` wiring.
- Tests: new `server-tests/invitation-projects.test.ts`; `invitation-routes.test.ts`, `invitation-retry.test.ts`, `invitation-rules.test.ts`, `gate-routes.test.ts`, `route-classes.test.ts`, `signin-declarations.test.ts`, browser helpers that post `invite` through the API (`two-step-helpers.mjs` `accountThroughApi`, `account-state.spec.mjs`) only to add `accountId`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `invitation-projects.test.ts`, run failing.
- [ ] Input, refusal, table, create, accept, list.

**Acceptance Criteria:**
- Criterion 4: → "With projects", "Replaced", "Repeated project", "Unknown project".
- Criterion 9: → "Deactivated email", "Active email".
- Supporting 8: → "Standard user".
- B5: → "Binding".

**Deliberate breakages:** acceptance not inserting memberships; the deactivated check after the active one's; project rows left behind on replace.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; because browser helpers change, `invitation.spec.mjs` and `account-state.spec.mjs` in both projects, alone on the machine. Re-create the local installation afterwards.

## Done looks like

An accepted invitation's account holds its chosen projects; the deactivated email has its own refusal.
