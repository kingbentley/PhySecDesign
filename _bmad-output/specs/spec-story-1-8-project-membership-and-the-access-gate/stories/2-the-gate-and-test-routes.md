---
title: "Story 1.8, spec 2: The gate in the installation object, and the test routes"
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

> Builds to D-1, D-2, D-3, D-6, D-7, D-8 (the actor) and D-9 once ruled. Needs spec 1. Takes the rows `deferred-intake.md` routes to spec 2.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing decides access from role and membership; there is no membership, no actor and no way to show the decisions.

**Approach:** The gate's two halves (D-2) deciding by D-3's table, the `project_members` table (D-1) read in the deciding step, the actor with `via` (D-8), the page binding (D-9), `access_changed` (D-7), and the six test routes (D-6) to prove it. Existing routes are not moved yet (specs 4, 5). Covers CAP-1, CAP-5 (actor), CAP-6.

## Boundaries & Constraints

**Always:**
- `shared/actor.ts`: `actorSchema` `{ accountId: string, name: string, via: null }` (strict) and `Actor`.
- `server/installation/gate.ts`: `gateInput` schema `{ route, cookies, project: projectIdField | null, account: accountIdField | null }`; class `Gate` with `identify(gate)` (async: the cookie's hash through `signIn.presentedSession`; the only await) and `decide(caller, decideAt)` (synchronous, no await, throws `OperationRefusal`): class from `ROUTES` (test routes too under the constant); refuses a public, reviewerLink or updateSecret route name as `internal_error` (the Worker never sends one); then D-3's order: live session (`liveSessionAccount`) else `not_signed_in`; binding (`gate.account` present and different) `account_changed`; project (when the route has `projectField`) unknown `project_not_found`; class rule. Answers `Admitted` `{ actor, role, membership, session: { tokenHash, identifier } }` with `actor.name` read from `users` in the same step.
- `project_members` table as D-1, created in the gate's (or a `MembershipStore`'s) constructor beside `projects`; spec 2 writes no row outside tests.
- `server/api/gate.ts` (Worker half), called by `router.ts` after the method: no class → log `{ event: "route_without_class", route }` and `internal_error`, handler not run; reviewerLink → `not_available`; updateSecret → `not_found`; gated class → `context.gate` built by the router from the cookies and the declared fields (after input validation, from the checked input). `RequestContext` gains `gate: GateInput | null`.
- Operation `admit` on the installation object: `{ gate }` → `Admitted`, deciding in one step (read-only; retried once after a bare reset). The test handlers call it; story 2.1's room routes will too.
- `access_changed` in `shared/refusal.ts` with `wording.md`'s text; the stop-gap comment on `not_signed_in`/`administrator_only` replaced (`wording.md`).
- Test routes as D-6 in `shared/testRoutes.ts` and `server/api/testHandlers.ts`, merged into the router's lookup and handler table only when `__SITE_STUDIO_TEST_ROUTES__`; `testUnclassified` built without `declareRoute`. Replies: `testProjectRead` `{ actor, role, membership }`, `testProjectChange` and `testPersonOnly` `{ actor }`.
- Server-test helper (`server-tests/gate-helpers.ts` or `signin-helpers.ts`): sign in an administrator and standard accounts on an `installationFor(name)`, create a project through the route, insert a membership row through `runInDurableObject`.

**Ask First:** a change to `liveSessionAccount`; any held state in the Worker.

**Never:** move an existing route's check (specs 4, 5); `src/`, `browser-tests/`; an `await` inside `decide`.

## I/O & Edge-Case Matrix

| Scenario | Caller | `testProjectRead` | `testProjectChange` | `testPersonOnly` |
|---|---|---|---|---|
| Administrator, not a member | live | 200, membership null, role administrator | 200 | 200 |
| Editor of P | live | 200, membership editor | 200 | 200 |
| Viewer of P | live | 200, membership viewer | `access_changed` 403 | `access_changed` |
| Non-member (Editor of Q) | live | `project_not_found` 404 | `access_changed` | `access_changed` |
| Ended or absent session | — | `not_signed_in` 401 | `not_signed_in` | `not_signed_in` |
| Unknown project id | administrator | `project_not_found` | `project_not_found` | `project_not_found` |
| Body names another actor | Editor | | reply actor = session's account, name as stored, `via: null` | |
| Unclassified test route | any | `internal_error` 500, one log line, handler not run | | |
| Reviewer-link / update-secret test routes | administrator | `not_available` / `not_found` | | |
| Change POST from another origin | Editor | `origin_refused` before input | | |
| Renamed between requests | Editor | next reply's actor shows the new name (name read at decide time) | | |

</frozen-after-approval>

## Code Map

- `site-studio/server/api/router.ts`, `handlers.ts` (`RequestContext`), `server/installation/Installation.ts`, `signInStore.ts` (`presentedSession`, `liveSessionAccount`), `projectStore.ts` (table pattern), `server/objects/ObjectBase.ts`, `shared/routes.ts`, `shared/refusal.ts`, `server-tests/signin-helpers.ts`, the operation sweeps.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `server-tests/gate.test.ts` (the object half on its own, D-3's table, the order, no await in `decide`) and `server-tests/gate-routes.test.ts` (through the router).
- [ ] `shared/actor.ts`, `shared/testRoutes.ts`, `shared/refusal.ts`; `server/installation/gate.ts`, `Installation.ts` (`admit`); `server/api/gate.ts`, `router.ts`, `testHandlers.ts`.
- [ ] Operation sweeps: `admit` added; the new table changed by no operation yet.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 1: one gate identifies and decides from role and membership. → Test:
- Criterion 5: the matrix above on the read and change test routes. → Test:
- Criterion 8: the actor's `via` is null for a signed-in person. → Test:
- Criterion 10: the unclassified test route refused. → Test:
- Criterion 13: Editor accepted on the person-only route, Viewer and non-member refused. → Test:
- Criterion 16: `access_changed` 403 differs from `not_signed_in` 401. → Test:
- Criterion 17: a body naming another actor is answered under the session's account. → Test:
- Deferred rows 21, 29, 52, 62: no gated test route answers without a live session; the reviewer-link class fails closed; the page binding refuses `account_changed` (shown on `testPersonOnly`, which declares `bindsAccount`: another account's `accountId` is refused before project and role). → Test:

**Deliberate breakages** (each seen failing): the membership read removed (Viewer allowed to change); the class read from the handler instead of the router; the name taken from the body; an `await` added between the session lookup and the decision (the deciding-clock test catches the stale reading).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file; the browser proof of D-6 is spec 6's.

## Done looks like

Criteria 1, 5, 8, 10, 13, 16, 17 proven; existing route tests unchanged and passing; `admit` pinned in the operation sweeps.
