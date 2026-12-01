---
title: "Story 1.8, spec 4: Projects and invitations on the gate"
type: 'refactor'
created: '2026-12-01'
status: 'draft'
route: 'dispatch'
baseline_commit: 'f2817ccb55f1130192d8ee547862b6d18c14c4b0'
story_key: '1-8-project-membership-and-the-access-gate'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/deferred-intake.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/brownfield.md'
---

> Builds to D-2, D-3, D-8, D-9 and D-11 (server side) once ruled. Needs spec 3. Takes deferred-intake rows 21, 25, 52, 62, 71 and 72 for the project and invitation routes (`deferred-intake.md` routing table).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The project routes and the invite still decide access in their stores with story 1.4's and 1.7's stop-gaps; a standard member sees nothing; an invitation shows its sender's current name.

**Approach:** `listProjects`, `createProject`, `projectRecord` and `createInvitation` take the gate input, register the routes they accept, call `gate.decide` in their deciding step and work for the actor; the stop-gaps and the store's binding check go; the list is scoped by `seesAllProjects` and membership; invitations store the sender's name at the time. Covers CAP-2 (part), CAP-4 (server), CAP-5.

## Boundaries & Constraints

**Always:**
- Handlers `projects`, `projectCreate`, `project`, `invite` pass `context.gate` (never `cookies`); operation inputs replace `cookies` with `gate`.
- `projectStore.ts`: every "stop-gap until story 1.8's gate" check and the `accountId` comparison removed (the gate refuses `not_signed_in`, `account_changed`, `administrator_only`, `project_not_found`). `listProjects`: with `admitted.seesAllProjects` every project and `canCreate: true`; otherwise the projects whose membership row has a role, `canCreate: false`; each item computed with its role (`editor` when `seesAllProjects`, the row's role otherwise), but the handler keeps today's reply shape (spec 7 adds `role`). No test of the role string in the store. `projectRecord`: the gate decides; the store reads the row. `createProject`: creator from `admitted.actor`.
- `invitationStore.ts`: `createInvitation` decides through the gate; `inviter_name` TEXT NOT NULL and `inviter_via` TEXT added to `invitations` and written from the actor; `invitationInfo` answers `inviter_name` (D-8, overriding story 1.4's D-10; the file's header comment updated).
- Before the first release a changed table shape re-creates development and test installations (standing rule 8); no conversion and no runtime shape check. The build record tells the developer to clear the local Worker state (`.wrangler`) once.
- Existing tests changed only as `brownfield.md` lists, rebuilt with `gateInputFor`, each change named with its reason in the build record.

**Ask First:** keeping story 1.4's D-10 if the orchestrator rules D-8 (b).

**Never:** the reply shape of `projects` (spec 7); account or two-step routes (specs 5, 6); `src/`, `browser-tests/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Standard member's list | Viewer of P, Editor of Q, removed from R, nothing in S | P and Q only, sorted; `canCreate: false` | N/A |
| Administrator's list | | every project | N/A |
| Non-member's record | standard, not of S (or removed from R) | | `project_not_found` |
| Member's record | Viewer of P | `{ id, name }` | N/A |
| Create | administrator, page's account | created, creator from the actor | N/A |
| Create, standard | | nothing written | `administrator_only` |
| Create, other page | another `accountId` | | `account_changed` |
| Invite, standard | | | `administrator_only` |
| Sender renamed | invite, then the sender renames via `accountName`, then the invitation read | the earlier name | N/A |
| Signed out | each route | | `not_signed_in` |
| Refused create still counts | standard user's create | the use recorded (story 1.6's D-1) | `administrator_only` |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/projectStore.ts`, `invitationStore.ts`, `gate.ts`, `membershipStore.ts`, `Installation.ts`, `server/api/handlers.ts`, `server-tests/project-*.test.ts`, `invitation-*.test.ts`, `deciding-clock.test.ts`, the sweeps, `signin-helpers.ts`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first for the changed rules (member's list, non-member's record, sender's name at the time).
- [ ] Stores, `Installation.ts`, handlers; tests' operation inputs rebuilt with `gateInputFor`.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 7: creator and sender recorded from the gate's actor with the name at the time. → Test:
- Criterion 9: after a rename, the project's creator and the invitation's sender show the earlier name. → Test:
- Criterion 15: a non-member's record read refused; a member's answered. → Test:
- Supporting 4: the list by membership. → Test:
- Supporting 2: no stop-gap left in `projectStore.ts` or `invitationStore.ts` (the existing refusal tests pass through the gate). → Test:
- Deferred rows: 21 (no project or invitation route answers without a live session), 25 (`countsAsUse` unchanged; a refused create still counts), 52, 62 and 71 (the create's binding decided by the gate), 72 (the three stop-gaps removed). → Test:

**Deliberate breakages:** membership filter removed (a standard user sees all); `inviter_name` read from `users`; the binding dropped from `projectCreate`'s declaration.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file is changed; the reply shapes the page reads are unchanged. The whole browser suite is not run locally: it runs in CI on the story's pull request, and the build record says so.

## Done looks like

Criteria 7, 9, 15 proven; no "stop-gap until story 1.8's gate" comment left in the code; the build record names every changed existing test.
