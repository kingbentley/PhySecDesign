---
ticket: 2
title: "Story 1.8, spec 2: The gate in the installation object, and the test routes"
type: 'feature'
created: '2026-12-01'
status: 'done'
route: 'dispatch'
baseline_revision: 'f2817ccb55f1130192d8ee547862b6d18c14c4b0'
story_key: '1-8-project-membership-and-the-access-gate'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-8-project-membership-and-the-access-gate/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/brownfield.md'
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
- [x] Tests first: `server-tests/gate.test.ts` (the object half on its own: D-3's table, the order, `accepts`, presence checks) and `server-tests/gate-routes.test.ts` (through the router).
- [x] `shared/actor.ts`, `shared/testRoutes.ts`, `shared/refusal.ts`; `server/installation/membershipStore.ts`, `gate.ts`, `Installation.ts` (`admit`); `server/api/gate.ts`, `router.ts`, `testHandlers.ts`; `signin-helpers.ts`.
- [x] Operation sweeps: `admit` added; `project_members` changed by no operation yet. `api.test.ts` and the route sweeps as above.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 1: one gate identifies and decides from role and membership. → Test: `gate.test.ts` "the gate's object half: D-3's table (story 1.8, criterion 1)" (a read of a project; a read without a project; a draft change; person only; administrator only; an unknown project), "decides the session before the page binding, and the page binding before the project and the role"; `gate-routes.test.ts` "names the route the router found, the session-prefixed cookies, and the declared project and binding values"
- Criterion 5: the matrix above on the read and change test routes. → Test: `gate-routes.test.ts` "the gate's matrix on the test routes (story 1.8, criteria 5, 13 and 16)", one test per caller row; the `membershipRow` column through `decide` and the `admit` operation in `gate.test.ts` "answers the decision, and refuses as the gate refuses, writing nothing", "a read of a project: an administrator and each member admitted with the effective membership…" and "an administrator who is also a Viewer member reads as an Editor, with the stored row's role kept apart"
- Criterion 8: the actor's `via` is null for a signed-in person. → Test: `gate-routes.test.ts` "records and answers the session's account when the body names another actor, with the stored name and via null"; `gate.test.ts` "answers the actor as the session's account, its name read at the deciding step, and via null (D-8, criterion 8)"
- Criterion 10: the unclassified test route refused. → Test: `gate-routes.test.ts` "refuses the unclassified test route internal_error, logs one line naming it, and does not run its handler" and "refuses it before the origin rule and the input: from another site, with a malformed body"
- Criterion 13: Editor accepted on the person-only route, Viewer and non-member refused. → Test: `gate-routes.test.ts` "an Editor of P: read as Editor, change and person only admitted", "a Viewer of P: …", "a non-member (an Editor of Q): …"; `gate.test.ts` "person only: without a project any live account; with one, as a draft change; with the page binding"
- Criterion 16: `access_changed` 403 differs from `not_signed_in` 401. → Test: `gate-routes.test.ts` "answers access_changed and not_signed_in with different codes, statuses and wording (criterion 16)"
- Criterion 17: a body naming another actor is stored and answered under the session's account. → Test: `gate-routes.test.ts` "records and answers the session's account when the body names another actor, with the stored name and via null" (the object's `testActors`, read back) and "records nothing for a refused change"; `route-classes.test.ts` "have no actor-named key but testProjectChange's actor, excepted by name (criterion 17)"
- Deferred rows: 1 and 11 (`admit` retried once, nothing written), 6 (the table created beside `projects`), 21 (no gated test route answers without a live session), 29 (the reviewer-link class fails closed), 52, 62 and 71 (the page binding decided by the gate, on `testPersonOnly`). → Test: 1 and 11 `gate.test.ts` "is retried once after a bare reset, and writes nothing (rows 1 and 11)"; 6 "creates the membership table beside the projects table, with D-1's columns and the account index (row 6)"; 21 `gate.test.ts` "refuses not_signed_in on every gated class without a session cookie, with an ended session and with an idle one" and `gate-routes.test.ts` "an absent or ended session: not_signed_in 401 on each (deferred-intake row 21)"; 29 `gate-routes.test.ts` "refuses the reviewer-link route not_available and the update-secret route not_found, for an administrator, without running either handler"; 52, 62, 71 `gate-routes.test.ts` "refuses account_changed when the page shows another account, before the project and the role"

**Deliberate breakages** (each seen failing): the membership read removed (Viewer allowed to change); the route id taken from the handler instead of the router; the name taken from the body; an `await` added between the session lookup and the decision; `accepts` ignored.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file; the browser proof of D-6 is spec 7's. The whole browser suite is not run locally: it runs in CI on the story's pull request, and the build record says so.

## Done looks like

Criteria 1, 5, 8, 10, 13, 16, 17 proven; existing route tests unchanged and passing; `admit` pinned in the operation sweeps.

## Build Record

Built 2026-12-01 on the worktree branch `claude/story-1-8-spec-2-5dee92`, cut from `story/1.8` at `e330ac1` (spec 1 merged). The frontmatter's `baseline_commit` is kept as written (`f2817cc`, the story's code baseline); the review diff was taken from `e330ac1`, so the reviewers read this spec's changes only. The workflow's step 3 asks for an implementation subagent; this build was implemented directly in the `bmad-build` session instead, and the review fixes were applied there too.

- **What was built.**
  - `shared/actor.ts`: `actorSchema` `{ accountId, name, via: null }` (strict) and `Actor`.
  - `server/installation/membershipStore.ts`: the `project_members` table of D-1 (null role = removed, `CHECK` on the role, primary key on project and account, an index on `account_id`) and `membershipRow`, the synchronous read the gate uses. No operation writes a row.
  - `server/installation/gate.ts`: `gateInput`, `Caller`, `Admitted` and class `Gate`: `identify` (the cookie's hash, the only await) and `decide` (synchronous; `internal_error` for a missing gate input, a route not in `accepts`, not gated, or with a project or binding whose presence disagrees with the declaration; then the session, the binding, the administrator-only role, the project, the class rule). The session read is the gate's own, under `liveSessionCondition` (both limits) without the active filter; an inactive account is refused `not_signed_in` until story 1.9. `liveSessionAccount` is unchanged; `liveSessionCondition` and `liveSessionBindings` are now exported for the gate.
  - `Installation.ts`: the membership store and the gate built right after the sign-in store; the `admit` operation (`ADMIT_ROUTES`: the three gated test routes), which records the actor of a `testProjectChange` decision in `testActors` in the test build only.
  - `server/api/gate.ts` (Worker half): `classRefusal` (class missing or not one of seven → one log line and `internal_error`; reviewer link → `not_available`; update secret → `not_found`) and `gateFor`. The router calls the class check after the method, before the origin rule, and `requestContext` puts `gate` in every handler's context (`RequestContext.gate`, null for a route that is not gated).
  - `shared/testRoutes.ts`: the six routes of D-6, declared inside functions called only when `TEST_ROUTES_ON`; `testUnclassified` has the explicit type `UnclassifiedTestRoute`, never `declareRoute`. `SERVED_ROUTE_LIST`, `servedRoutesForPath` and `servedRoute` are what the router and the gate look routes up in. `server/api/testHandlers.ts` holds their handlers (`TEST_HANDLERS`, null when off); each calls `admit` with the router's gate input.
  - `shared/refusal.ts`: `access_changed` (403) with `wording.md`'s text, and the comment on `not_signed_in`/`administrator_only` as `wording.md` gives it.
  - `signin-helpers.ts`: `gateInputFor`, `gateAdministrator`, `gateAccountOn`, `projectCreatedBy`, `insertMembership`, `GATE_PASSWORD` (a made-up value, hashed once per test file).
- **Beyond the spec's file list.** `shared/projects.ts` gains `MEMBERSHIP_ROLES` and `MembershipRole` (the test route's reply and the store need the two roles; spec 7 will use them for the list's role). `server/api/handlers.ts` exports `installation(env)` for the test handlers.
- **Where the frozen spec did not fit the code.**
  - The I/O matrix shows `membershipRow` on `testProjectRead`, but D-6's reply is `{ actor, role, membership }`. The reply was kept as D-6 rules it; `membershipRow` is shown through `decide` and through the `admit` operation in `gate.test.ts`.
  - "administratorOnly role before project" cannot be shown yet: no route, production or test, is administrator-only with a project field. Spec 3's membership routes are; their tests should show it.
  - Spec 1's Node test `tests/route-class-build.test.mjs` imported `shared/testRoutes.ts` directly, which only worked while that file imported nothing. See the changed tests below.
- **Existing tests changed, with reasons.**
  - `setup-store.test.ts`, `account-store.test.ts`, `signin-store.test.ts` (operation lists): `admit` added, as the spec asks.
  - `signin-store.test.ts`, `invitation-store.test.ts`, `two-step-store.test.ts` (fixture sweeps): an `admit` fixture (a read decision on a project made in the fixture), and a check that no operation changes `project_members`.
  - `api.test.ts`: a new test for the test routes' handler and declaration parity under the constant (the existing production parity test is unchanged).
  - `route-classes.test.ts`: a new `describe` sweeping the test routes, excepting `testUnclassified` and `testProjectChange`'s `actor` by name.
  - `tests/route-class-build.test.mjs` "leaves TEST_ROUTES_ON false, without an error, when shared/testRoutes.ts loads without a define": `shared/testRoutes.ts` now imports the other shared modules without extensions, which Node cannot resolve, so the test registers a resolve hook (`module.register`) that retries a failed relative import with `.ts`; it also now checks that `TEST_ROUTES` is null and no served route is under `/api/v1/test/`.
  - `invitation-routes.test.ts` and `two-step-routes.test.ts` route sweeps needed no change: they iterate the production `ROUTE_LIST`, which holds no test route.
- **Deliberate breakages**, each made, run against `gate.test.ts` and `gate-routes.test.ts`, and reverted (checked by a search for each breakage's text afterwards):

| Breakage | Seen failing |
|---|---|
| Membership read removed (`membershipRow = "editor"`) | 11 tests, among them "a Viewer of P: … refused access_changed 403", "a non-member (an Editor of Q): …", "a draft change: … a Viewer, a non-member and a removed member access_changed" |
| Route id from the handler (`testProjectChange` passes `route: "testProjectRead"`) | 7 tests, among them "a Viewer of P: …" and "answers access_changed and not_signed_in with different codes…" |
| Name from the body | "records and answers the session's account when the body names another actor, with the stored name and via null" |
| An `await` between the clock reading and `decide` in `admit` | "admit reads the deciding clock and decides with no await after identifying the caller" (a source check: no request can be made to interleave deterministically) |
| `accepts` ignored | "refuses internal_error for a route the operation does not accept, before the session" and "answers the decision, and refuses as the gate refuses, writing nothing" |

- **Checks (after the review fixes):** `npm run typecheck` clean; `npm test` 481 passed, 0 failed; `npm run test:server` 51 files, 864 tests passed (863 before the review fixes, 812 after spec 1); `npm run build` passed.
- **The built Worker, searched by hand (spec 7 automates it):** `dist/worker/index.js` holds no `/api/v1/test/` string, no test route path and no `testUnclassified`, `testReviewerLink`, `testUpdateSecret` or `declareTestRoutes`; the `TEST_ROUTES_ON &&` branch in `admit` was folded away. It still holds `ADMIT_ROUTES` (the three test route ids, as strings, which `admit` refuses in production because no such route is served), the always-empty `testActors` field and the doc comments that name them (the Worker build is not minified). `dist/worker/index.js.map` does hold `/api/v1/test/` (6 times): the source map carries the sources' text, `shared/testRoutes.ts` included, and `wrangler.json` has `upload_source_maps: true`, so it is uploaded with a deploy (not served). Spec 7's bundle check over `dist/worker/` will meet this; see the leftover notes.
- **Not run:** the browser suite (nothing a page loads changed; the whole suite runs in CI on the pull request), `npm run smoke:selfhost`, `npm run test:sites`. No Wrangler or Cloudflare call was made. `sprint-status.yaml` was not synced (spec builds do not change it). The worktree had no `node_modules`; `npm ci` installed them from the lockfile (no dependency changed), with npm's install scripts left unrun as npm's policy prompted.
- **Leftover notes for the orchestrator:**
  1. Spec 7's bundle check: decide whether it searches `dist/worker/index.js` only, or the source map is built without `sourcesContent` (or not uploaded); as built, `index.js.map` holds the test paths.
  2. Spec 3: show the administrator-only order (role before project, no existence signal) on its membership routes.
  3. Epic 9: a wrong method on an update-secret path answers 405 with `Allow`, which shows the path exists, because D-7 orders `method_not_allowed` before the class check. No update-secret route exists in production, so nothing is revealed today.

## Review Triage Log

Three layers ran, each a fresh subagent on `opus` with no effort override (the session's default): Blind Hunter (13 findings), Edge Case Hunter (4) and Verification Gap (no gaps; one other finding). One round; the accepted patches were applied in this session.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| E1 | edge | A wrong method on an update-secret path answers 405 with `Allow`, revealing the path | low | Rejected: D-7's ruled order puts `method_not_allowed` before the class check; no production route has the class. Leftover note 3 |
| E2 | edge | `registerHooks` is missing on Node 22.13–22.14, which `engines` allows | medium | Patch: `module.register` with a data-URL resolve hook |
| E3 | edge | An unknown `users.role` is treated as standard | false | `users.role` has `CHECK (role IN ('administrator', 'standard'))` |
| E4 | edge | The build record said `membershipRow` is shown "through admit", but those tests call `decide` | low | Patch: the `admit` operation test now asserts `membershipRow` for a Viewer and an administrator |
| B1 | blind | `refusal.ts`'s comment says the gate decides `not_signed_in` while production stores still do | low | Rejected: the comment is `wording.md`'s ruled text; specs 4–6 move the routes |
| B2 | blind | A retried `admit` after a bare reset records the actor twice | low | Patch (comment): a real reset loses the in-memory list; only a simulated reset keeps it. Test-only state |
| B3 | blind | `gate.ts` promises a `transactionSync` that `admit` does not use | low | Patch: the header says "inside the same `transactionSync` when it writes; `admit` writes nothing" |
| B4 | blind | The 30-day limit of the gate's own session read is untested | low | Patch: test "refuses not_signed_in 30 days after sign-in, however recent the last use" |
| B5 | blind | Nothing inspects the production bundle for the test routes | low | Rejected: spec 7 owns the automated check (D-6); searched by hand here (Build Record) |
| B6 | blind | Same as E2, and the hook is never removed | medium | Patch as E2; the hook acts only on a relative import that would fail, in that file's own process |
| B7 | blind | The test reply types the account role with `INVITATION_ROLES` | false | `sessionReply` in `shared/routes.ts` types the account role the same way; no second source |
| B8 | blind | A test's name does not match what it checks | low | Patch: renamed "declares the six test routes, and the record route's project field the gate reads"; the project-field sweep is `route-classes.test.ts`'s `misplacedFields` |
| B9 | blind | Route ids are not checked unique across the served list | low | Patch: `api.test.ts` asserts it |
| B10 | blind | The router-order test for the unclassified route does not show the handler was skipped | low | Patch: it now checks the log line and that `admit` was not called |
| B11 | blind | The administrator-only order (role before project) is untested | low | Rejected: no route has that shape yet; leftover note 2 (spec 3) |
| B12 | blind | `Admitted.session.tokenHash` crosses the object boundary | false | D-2 rules `Admitted.session`; the test handlers answer only the actor, role and membership |
| B13 | blind | The spec file is not in the reviewed diff | false | Intended: the spec went to the edge-case layer as the claims file |
| V1 | gap (other) | Same as E2 | medium | Patch as E2 |
