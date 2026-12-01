---
title: "Story 1.8, spec 3: The membership functions"
type: 'feature'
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

> Builds to D-10 and D-12 once ruled. Needs spec 2. Takes the rows `deferred-intake.md` routes to spec 3.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nobody can add a standard user to a project, so the gate's membership has no source.

**Approach:** A `MembershipStore` with four operations on the gate, four administrator-only routes, versioned changes (standing rule 1) and their refusals. Covers CAP-3.

## Boundaries & Constraints

**Always:**
- Routes as D-10: `projectMembers` (GET), `projectMemberAdd`, `projectMemberRole`, `projectMemberRemove` (POST), class administratorOnly, `projectField: "projectId"`, `bindsAccount: true`; POSTs `countsAsUse: true`. Inputs and replies as D-10 in `shared/projects.ts` (a `memberRole` enum `editor | viewer`, shared with spec 6).
- Each operation calls `gate.decide` in its deciding step in the same `transactionSync` as its read or write, works for `admitted.actor`, records `added_by`, `added_by_name`, `added_via`, `added_at` from the actor and the deciding time. Add: `member_exists` if a row exists, `account_not_found` if `memberId` names no account; version 1. Role: `membership_changed` when no row or the version differs; same role keeps the version, a new role adds 1. Remove: `membership_changed` likewise; deletes the row. Members read sorted with story 1.7's collator by current name, then account id.
- `callObject`: the read idempotent; the three changes never retried after a bare reset (deferred rows 1, 11).
- Refusals `member_exists`, `account_not_found`, `membership_changed` with `wording.md`'s text.
- Operation and route sweeps updated (`brownfield.md`); the restore statement as D-12.

**Ask First:** allowing a role other than Editor or Viewer; any effect on installation roles (story 1.9).

**Never:** Administration screens (story 1.12); deactivation rules (story 1.9); `src/`, `browser-tests/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Add | administrator adds a standard account as Viewer | row, version 1, adder's id and name, `via` null | N/A |
| Add twice | same member | nothing changed | `member_exists` |
| Unknown member | random `memberId` | nothing written | `account_not_found` |
| Change | Viewer → Editor with version 1 | version 2 | N/A |
| Stale change | version 1 after it became 2 | nothing changed | `membership_changed` |
| Same role | Editor → Editor, version 2 | success, version 2 | N/A |
| Remove | with current version | row gone; the member's next read of P `project_not_found` | N/A |
| Remove twice | | | `membership_changed` |
| Standard user, Editor of P | each of the four routes | nothing written | `administrator_only` |
| Signed out | each route | | `not_signed_in` |
| Other page's account | add with another `accountId` | nothing written | `account_changed` |
| Unknown project | administrator | | `project_not_found` |
| Next request | Editor changes via `testProjectChange` (200); role set to Viewer; the very next `testProjectChange` | `access_changed`; set back to Editor: 200 | N/A |
| Bare reset | during add, role, remove | not retried; one row state | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/gate.ts`, `projectStore.ts` (pattern, collator), `Installation.ts`, `server/api/handlers.ts`, `shared/routes.ts`, `shared/projects.ts`, `shared/refusal.ts`, `server-tests/gate-routes.test.ts`, the sweeps.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `server-tests/membership-store.test.ts`, `membership-routes.test.ts`.
- [ ] `server/installation/membershipStore.ts` (new), `Installation.ts`, `handlers.ts`, `shared/routes.ts`, `shared/projects.ts`, `shared/refusal.ts`.
- [ ] Route sweeps (`invitation-routes`, `two-step-routes`) and operation sweeps.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 3: add as Editor or Viewer, change, remove. → Test:
- Criterion 6: the very next request decided by the new role and after removal. → Test:
- Criterion 14: each function refused to a standard user, an Editor of the project included. → Test:
- Criterion 18: members only in the installation object; no operation on the restore path. → Test:
- Supporting 7: the adder recorded from the gate's actor with the name at the time. → Test:
- Deferred rows 1, 11, 55: changes not retried after a bare reset; a base version on every change. → Test:

**Deliberate breakages:** the version compare removed; the change marked idempotent; the adder taken from `accountId` in the body.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file.

## Done looks like

Criteria 3, 6, 14, 18 proven; sweeps updated; no existing route behaviour changed.
