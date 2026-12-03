---
title: "Story 1.10, spec 3: Inviting with projects"
type: 'feature'
created: '2026-12-03'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: 'ad15532'
story_key: '1-10-administration-users'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/deferred-intake.md'
---

> Builds to D-6, D-7, D-9 and D-21 (`invitation_projects`) as ruled on 2026-12-03. Needs spec 2 (by order: shared files). Owns criteria 4 and 9; supports 8. Takes deferred rows B3, B5, B6. **Built on Kevin's ruling of 2026-12-03 (option (a)) D-7** (who is recorded as adding the memberships; rows marked ‡).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An invitation cannot name projects, `invite` lacks the page binding, and a deactivated account's email is refused with the same words as an active one.

**Approach:** `invite` gains `accountId` and optional `projects`; a new `invitation_projects` table; memberships inserted in the accepting step; a new refusal. Covers CAP-3's server part.

## Boundaries & Constraints

**Always:**
- `inviteInput` (`shared/invitation.ts` 85) = `{ accountId, email, name, role, projects? }`; `projects` at most `INVITE_PROJECTS_LIMIT` (200) `{ projectId, role: "editor" | "viewer" }`, each project once (schema: `invalid_input`, field `projects`); `[]` means none. `invite` gains `bindsAccount: true`; its summary as `wording.md`.
- `createInvitation`, in its step after the gate: an inactive account's email → `invitation_account_deactivated` (field `email`); an active one → `invitation_email_taken`; an unknown project → `project_not_found` (field `projects`); nothing written on any refusal. Then the earlier row for the email and its project rows are deleted, the invitation written, and one `invitation_projects` row per project.
- `invitation_projects(invitation_hash, project_id, role CHECK editor/viewer, PRIMARY KEY (invitation_hash, project_id))`, created beside `invitations` under data format 1; deleted with the invitation on replace, accept and prune; kept with a cancelled one.
- `acceptInvitation`, in its step after inserting the account: one membership per row whose project still exists (`INSERT … SELECT … WHERE EXISTS`), version 1, `added_at` the deciding time, and ‡ `added_by` the invitation's `inviter_id`, `added_by_name` its `inviter_name`, `added_via` its `inviter_via` (D-7 (a)); then the rows deleted. Acceptance refusals unchanged.
- The live-invitations list of spec 1 counts each invitation's projects.
- Every caller of `invite` in `brownfield.md` sends `accountId` (server tests through `gateInputFor("invite", …)` given an account, unit tests, browser helpers and files, `deploy/acceptance/two-step.mjs` and its unit test). `src/admin/invitationClient.js` and `InvitePanel.jsx` send it; nothing else on the page changes. Each change is named in the build record; the deploy script is not run (no Cloudflare call) and the record says so.

**Ask First:** a different attribution than D-7 rules.

**Never:** the invitation page (`invitationRead`) or its text; story 1.11's cancelling.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| With projects | P1 Editor, P2 Viewer; accepted | two memberships with those roles; ‡ attributed to the inviter by the stored name | N/A |
| Inviter renamed | inviter renamed between invite and accept | ‡ the name stored at invite time | N/A |
| Without projects | none, or `[]` | no membership; as story 1.4 | N/A |
| Administrator role | role administrator with P1 | the membership is written | N/A |
| Replaced | re-invite the same email with P3 only | accept gives P3 only | N/A |
| Repeated / too many | P1 twice; 201 projects | nothing written | `invalid_input` (projects) |
| Unknown project | an id that does not exist | nothing written | `project_not_found` (projects) |
| Project gone at accept | a project row removed before accepting (test route or direct write) | no membership for it; acceptance succeeds | N/A |
| Deactivated email | a deactivated account's email | nothing written | `invitation_account_deactivated` (email) |
| Active email | an active account's email | nothing written | `invitation_email_taken` (email) |
| Cancelled | sender demoted, link opened | no membership | `invitation_unusable` |
| Binding | another page's `accountId`; none | refused | `account_changed`; `invalid_input` |
| Standard user | invite with projects | nothing written | `administrator_only` |

</frozen-after-approval>

## Code Map

- `shared/invitation.ts` (85), `shared/routes.ts` `invite` (509), `shared/refusal.ts`.
- `server/installation/invitationStore.ts`: `createInvitation` (202–239), `emailHasAccount` (168), `acceptInvitation` (273–299), `cancelSentBy` (246), prune (161).
- `server/installation/membershipStore.ts` (a synchronous insert), `Installation.ts` wiring.
- Tests: new `server-tests/invitation-projects.test.ts`; the callers in `brownfield.md`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `invitation-projects.test.ts`, run failing.
- [ ] Input, refusal, table, create, accept, count; then every caller.

**Acceptance Criteria:**
- Criterion 4: → "With projects", "Replaced", "Repeated / too many", "Unknown project".
- Criterion 9: → "Deactivated email", "Active email".
- Supporting 8: → "Standard user". B5: → "Binding".

**Deliberate breakages:** acceptance not inserting memberships; the deactivated check after the active one's; project rows left behind on replace.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in both projects, alone on the machine, the browser files that post `invite` (`account.spec.mjs`, `account-state.spec.mjs`, `invitation.spec.mjs`, `membership.spec.mjs`, `projects.spec.mjs`, `session-in-place.spec.mjs`, `two-step.spec.mjs`). Re-create the local installation afterwards.

## Done looks like

An accepted invitation's account holds its chosen projects; the deactivated email has its own refusal; every caller sends the page binding.
