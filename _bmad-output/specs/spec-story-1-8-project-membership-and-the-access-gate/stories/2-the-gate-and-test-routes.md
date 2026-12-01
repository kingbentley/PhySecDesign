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

> Builds to D-1, D-2, D-3, D-6, D-7, D-8 (the actor) and D-9 once ruled. Needs spec 1. Takes deferred-intake rows 1, 6, 11, 21, 29, 52, 62 and 71 (`deferred-intake.md` routing table).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing decides access from role and membership; there is no membership, no actor and no way to show the decisions.

**Approach:** The gate's two halves (D-2) deciding by D-3's table, the `project_members` table (D-1) in a new `MembershipStore` with the read the gate uses, the actor with `via` (D-8), the page binding (D-9), `access_changed` (D-7), and the six test routes (D-6). Existing routes keep their own checks until specs 4–6. Covers CAP-1, CAP-5 (actor), CAP-6.

## Boundaries & Constraints

**Always:**
- `shared/actor.ts`: `actorSchema` `{ accountId, name, via: null }` (strict) and `Actor`.
- `server/installation/membershipStore.ts` (new): the `project_members` schema of D-1 (null `role` = removed; versions never reused), created in its constructor beside `projects`, and a synchronous read of one row. Spec 3 adds the writes. No production operation writes a row in this spec.
- `server/installation/gate.ts`: `gateInput` `{ route, cookies, project: projectIdField | null, account: accountIdField | null }`; class `Gate` with `identify(gate)` (async: the cookie's hash; the only await) and `decide(caller, decideAt, accepts)` (synchronous, throws `OperationRefusal`): `internal_error` when the route is not in `accepts`, is not gated, or the gate input's `project`/`account` presence disagrees with the declaration; then D-3's order: the session (its own read under `liveSessionAccount`'s conditions, telling an inactive account apart, both `not_signed_in` today), binding `account_changed`, administratorOnly role before project, project `project_not_found`, class rule. Answers `Admitted` `{ actor, role, membership, membershipRow, seesAllProjects, session }` (D-2) with `actor.name` read from `users` in the same step.
- `server/api/gate.ts` (Worker half), called by `router.ts` after the method: class missing or not one of seven → log `{ event: "route_without_class", route }`, `internal_error`, handler not run; reviewerLink → `not_available`; updateSecret → `not_found`; gated class → `context.gate` built by the router from the cookies and the checked input's declared fields. `RequestContext` gains `gate: GateInput | null`.
- Operation `admit` `{ gate }` → `Admitted`, deciding in one step, accepting the test routes (read-only; retried once after a bare reset). Story 2.1's room routes will call it.
- `access_changed` in `shared/refusal.ts` with `wording.md`'s text; the stop-gap comment on `not_signed_in`/`administrator_only` replaced (`wording.md`).
- Test routes as D-6's table in `shared/testRoutes.ts` and `server/api/testHandlers.ts`, merged into the router's lookup and handler table only when `TEST_ROUTES_ON`; `testUnclassified` typed with an explicit test-only type. `testProjectChange` appends its actor to an in-memory list on the installation object, readable by the test.
- `server-tests/route-classes.test.ts` gains a separate sweep of the test routes, excepting `testUnclassified` and `testProjectChange`'s `actor` by name. `api.test.ts`'s handler/declaration parity covers the test routes only under the constant; the route sweeps (`invitation-routes`, `two-step-routes`) exclude them (they are covered by `gate-routes.test.ts`).
- Test helper in `server-tests/signin-helpers.ts`: `gateInputFor(routeId, cookies, { project, account })`, plus signing in an administrator and standard accounts on an `installationFor(name)`, creating a project through the route, and inserting a membership row through `runInDurableObject`. Specs 3–6 use it.

**Ask First:** a change to `liveSessionAccount`; any held state in the Worker.

**Never:** move an existing route's check (specs 4–6); `src/`, `browser-tests/`; an `await` inside `decide`.

## I/O & Edge-Case Matrix

Caller by test route:

| Caller | `testProjectRead` | `testProjectChange` | `testPersonOnly` |
|---|---|---|---|
| Administrator, not a member | 200, membership `editor`, membershipRow null | 200 | 200 |
| Administrator, Viewer member | 200, membership `editor`, membershipRow `viewer` | 200 | 200 |
| Editor of P | 200, membership `editor` | 200 | 200 |
| Viewer of P | 200, membership `viewer` | `access_changed` 403 | `access_changed` |
| Non-member (Editor of Q) | `project_not_found` 404 | `access_changed` | `access_changed` |
| Ended or absent session | `not_signed_in` 401 | `not_signed_in` | `not_signed_in` |
| Administrator, unknown project id | `project_not_found` | `project_not_found` | `project_not_found` |

Other cases:

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Body names another actor | Editor, `testProjectChange` with `actor` of another account | answered and stored actor = the session's account, stored name, `via: null` | N/A |
| Page binding | `testPersonOnly` with another account's `accountId` | refused before project and role | `account_changed` |
| Unclassified test route | any caller | one log line, handler not run | `internal_error` |
| Reviewer-link, update-secret test routes | administrator | refused | `not_available`, `not_found` |
| Change POST from another origin | Editor | refused before input | `origin_refused` |
| Operation called with another route's gate | `admit` given a production route id | refused | `internal_error` |
| Gate input missing its project | a declared project route, `project: null` | refused | `internal_error` |
| Renamed between requests | Editor renames, then a change | the next actor shows the new name | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/api/router.ts`, `handlers.ts` (`RequestContext`), `server/installation/Installation.ts`, `signInStore.ts` (`presentedSession` 1373, `liveSessionAccount` 1387, `liveSessionCondition`), `projectStore.ts` (table pattern), `server/objects/ObjectBase.ts`, `shared/routes.ts`, `shared/refusal.ts`, `server-tests/signin-helpers.ts`, `api.test.ts`, `invitation-routes.test.ts`, `two-step-routes.test.ts`, the operation sweeps.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `server-tests/gate.test.ts` (the object half on its own: D-3's table, the order, `accepts`, presence checks) and `server-tests/gate-routes.test.ts` (through the router).
- [ ] `shared/actor.ts`, `shared/testRoutes.ts`, `shared/refusal.ts`; `server/installation/membershipStore.ts`, `gate.ts`, `Installation.ts` (`admit`); `server/api/gate.ts`, `router.ts`, `testHandlers.ts`; `signin-helpers.ts`.
- [ ] Operation sweeps: `admit` added; `project_members` changed by no operation yet. `api.test.ts` and the route sweeps as above.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 1: one gate identifies and decides from role and membership. → Test:
- Criterion 5: the matrix above on the read and change test routes. → Test:
- Criterion 8: the actor's `via` is null for a signed-in person. → Test:
- Criterion 10: the unclassified test route refused. → Test:
- Criterion 13: Editor accepted on the person-only route, Viewer and non-member refused. → Test:
- Criterion 16: `access_changed` 403 differs from `not_signed_in` 401. → Test:
- Criterion 17: a body naming another actor is stored and answered under the session's account. → Test:
- Deferred rows: 1 and 11 (`admit` retried once, nothing written), 6 (the table created beside `projects`), 21 (no gated test route answers without a live session), 29 (the reviewer-link class fails closed), 52, 62 and 71 (the page binding decided by the gate, on `testPersonOnly`). → Test:

**Deliberate breakages** (each seen failing): the membership read removed (Viewer allowed to change); the route id taken from the handler instead of the router; the name taken from the body; an `await` added between the session lookup and the decision; `accepts` ignored.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file; the browser proof of D-6 is spec 7's. The whole browser suite is not run locally: it runs in CI on the story's pull request, and the build record says so.

## Done looks like

Criteria 1, 5, 8, 10, 13, 16, 17 proven; existing route tests unchanged and passing; `admit` pinned in the operation sweeps.
