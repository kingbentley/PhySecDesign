---
ticket: 1
title: "Story 1.8, spec 1: Route classes on every declaration, and the build check"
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
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/brownfield.md'
---

> Builds to D-3, D-4, D-5, D-6 (the constant only), D-8 (the actor-key sweep) and D-9 (the `bindsAccount` declarations) once ruled. First spec. Takes deferred-intake rows 25, 28, 29, 33 and 44 (`deferred-intake.md` routing table).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Routes carry no class; the origin rule and cookie reading are per-route flags a new route can forget; nothing stops a route without a class from shipping.

**Approach:** A required `class` on every declaration with the classification of D-3, the origin rule and cookie passing derived from the class for gated routes (D-4), a build that fails without a class (D-5), and the guarded test-build constant (D-6). No request is decided differently yet. Covers CAP-2 (declarations), CAP-6 (constant).

## Boundaries & Constraints

**Always:**
- `shared/routes.ts`: `RouteClass` = `"public" | "reviewerLink" | "read" | "draftChange" | "personOnly" | "administratorOnly" | "updateSecret"`; `ROUTE_CLASSES`; `GATED_CLASSES` = read, draftChange, personOnly, administratorOnly; `class` required; `projectField?` and `bindsAccount?: true` as D-4 allows (draftChange requires `projectField`), the named field checked to exist in the input schema's shape at module load. `declareRoute` exported, and throws at module load for a missing or unknown class or a misplaced or missing `projectField`/`bindsAccount`. Every existing route classed exactly as D-3's table, `project` with `projectField: "id"`, `accountName`, `accountPassword`, `signOutOthers`, `projectCreate` with `bindsAccount: true`. The comments "Route class (story 1.8): …" replaced by the declaration (`secondStep`'s "person only" at 312 goes; it is public).
- `appOriginOnly` and `readsSessionCookie` removed from gated routes, kept only on public ones as today. `getsSessionCookie(route)` (flag or gated class) and `isOriginChecked(route)` (flag, or gated class and not GET) exported and used by `router.ts` for the origin check, `requestContext` and the recorded use. `UseFlag` rewritten so `countsAsUse` is required on every non-GET route that gets the cookie and absent elsewhere; every existing route keeps its value.
- `server-tests/route-classes.test.ts` (new), over the production `ROUTE_LIST`: each declaration's class pinned per route; only `shared/routes.ts` and `shared/testRoutes.ts` call `declareRoute` (a source read); `/api/reviews` named as the one address answered outside the declarations; `projectField`/`bindsAccount` only where D-4 allows; no declared input has a key named `actor`, `createdBy`, `addedBy`, `inviterId` or `via`. `server-tests/signin-declarations.test.ts` keeps its rules for the derived flags: every non-GET route that gets the cookie is origin-checked, whatever its class; `countsAsUse` as story 1.6's D-1; flags only on public routes. Each rule shown to catch a broken declaration.
- `tsconfig.build.json` (extends `tsconfig.json`, includes `shared/` and `server/` only); `package.json` `build`: `tsc -p tsconfig.build.json --noEmit && vite build && node scripts/prepare-sites-build.mjs`.
- `__SITE_STUDIO_TEST_ROUTES__`: declared for TypeScript beside `__SITE_STUDIO_RELEASE__`; `true` in `server-tests/vitest.config.mjs`'s `define`, `false` in `vite.config.mjs`'s; read only through `TEST_ROUTES_ON = typeof __SITE_STUDIO_TEST_ROUTES__ === "boolean" && __SITE_STUDIO_TEST_ROUTES__` in a new `shared/testRoutes.ts` that holds no route yet.

**Ask First:** changing any route's path, method, input or reply; any dependency.

**Never:** files under `src/` or `browser-tests/`; a behaviour change for any existing route (all existing route tests pass unchanged except the declaration pins); `playwright.config.mjs` or `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Declaration without class | a test call of `declareRoute` | throws at module load | N/A |
| Unknown class | `class: "admin"` | throws | N/A |
| `projectField` on public; draftChange without one | | throws | N/A |
| Build | fixture declaration without `class`, typechecked | `tsc` fails | N/A |
| Test file type error | a type slip only in `server-tests/` | `npm run build` still succeeds; `npm run typecheck` fails | N/A |
| Gated POST without app header | `accountName` from another origin | refused before input, as today | `origin_refused` |
| Gated GET | `account`, `projects` | not origin-checked, gets cookies, records no use | N/A |
| Public route | `signIn`, `signOut`, `acceptInvite` | unchanged flags and behaviour | N/A |
| Constant absent | `shared/testRoutes.ts` loaded in Node without a define | `TEST_ROUTES_ON` false, no error | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/shared/routes.ts`, `shared/release.ts` (the constant's declaration pattern), `server/api/router.ts`, `package.json`, `tsconfig.json`, `vite.config.mjs`, `server-tests/vitest.config.mjs`, `server-tests/signin-declarations.test.ts`.

## Tasks & Acceptance

**Execution:**
- [x] Tests first: `route-classes.test.ts`; the rewritten `signin-declarations.test.ts`; `tests/route-class-build.test.mjs` (Node: `tsc --noEmit` on `tests/fixtures/unclassified-route.ts` with its own small tsconfig, outside every project tsconfig's `include`, expecting failure; `package.json`'s `build` starts with the production typecheck; `vite.config.mjs` defines the constant `false`; `TEST_ROUTES_ON` is false without a define).
- [x] `shared/routes.ts`, `shared/testRoutes.ts`, `router.ts`, `tsconfig.build.json`, `package.json`, the two configs.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Criterion 11: the build fails without a class. → Test: `tests/route-class-build.test.mjs` "fails the typecheck on that declaration alone, naming the class" and "starts with the production typecheck, before Vite builds anything"; `route-classes.test.ts` "throws for a declaration without a class, and the type checker refuses it"
- Supporting 10: every production declaration's class is one of seven, pinned per route. → Test: `route-classes.test.ts` "give every production declaration exactly one of the seven, pinned per route as D-3 rules" and "are exactly the seven of AD-22, four of them gated"
- Supporting 2: every existing route classed as D-3; existing route tests pass unchanged. → Test: the per-route pin above; `route-classes.test.ts` "name the project field and the page binding exactly where D-3 does"; every existing server route test passes (only the declaration pins listed in the Build Record changed)
- Supporting 17: no production input has an actor-named key. → Test: `route-classes.test.ts` "have no key that names an actor" and "would catch an actor-named key, at the top level or nested"
- Deferred rows: 25 (`countsAsUse` unchanged per route), 28 (sign-out, the session read and the pre-session routes stay public), 29 (the reviewer-link class declared), 33 (story 1.3's origin guarantee kept for every class), 44 (no harness file changed). → Test: 25 `signin-declarations.test.ts` "state countsAsUse on every non-GET route that gets the session cookie, and on no other" (counted and not-counted lists unchanged); 28 `route-classes.test.ts` "keep sign-out, the session read, the pre-session routes and the second step public (deferred-intake row 28)"; 29 "accepts a reviewer-link and an update-secret declaration with no flags (deferred-intake row 29)"; 33 `signin-declarations.test.ts` "make every non-GET route that gets the session cookie origin-checked, whatever its class" and `route-classes.test.ts` "refuse a gated POST from another site, or from the same origin without the app's header, before its input is read (origin_refused; standing rule 13)"; 44 `route-class-build.test.mjs` "is in no browser-test harness file (deferred-intake row 44)"

**Deliberate breakages** (each seen failing): a gated POST with the origin derivation removed; `class` deleted from one route (type and throw); `countsAsUse` dropped from a gated POST.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file (nothing a page loads changes); the whole browser suite runs in CI on the pull request.

## Done looks like

Criterion 11 proven; every route classed; the sweep's guarantee kept; no existing route test changed beyond the declaration pins; the build record gives the time `npm run build` took before and after the typecheck prefix.

## Build Record

Built 2026-12-01 on the worktree branch `claude/story-1-8-spec-1-639034`, cut from `story/1.8` at `d6aea823ea5126c974443ce2034d03670c2f2a3c`. The frontmatter's `baseline_commit` is kept as written: `f2817cc` is the code baseline, and `d6aea82` adds only the story's spec files. One `bmad-build` subagent (`opus`) did the implementation, and the review fixes went back to it.

- **Declarations:** every route is classed as D-3's table gives it. `project` has `projectField: "id"`. `accountName`, `accountPassword`, `signOutOthers` and `projectCreate` have `bindsAccount: true`.
  - `appOriginOnly` and `readsSessionCookie` are gone from the gated routes and stay on the public ones as before.
  - The "Route class (story 1.8)" comments are replaced. `secondStep`'s comment now says it is public.
  - `getsSessionCookie` and `isOriginChecked` drive the router's origin check, `requestContext` and the recorded use.
  - `UseFlag` requires `countsAsUse` on every non-GET route that gets the cookie: a gated class, or a public route with `readsSessionCookie`.
- **One rule beyond the spec's words:** `declareRoute` also throws when an input has `accountId` but the declaration has no `bindsAccount`. This is the builder's reading of "missing `bindsAccount`".
  - The rule has no type-level counterpart. Such a declaration passes `tsc` and fails at module load, so no server test file loads.
  - Spec 3's membership routes name the member `memberId` (D-10), so they do not trip the rule.
- **The constant:** `__SITE_STUDIO_TEST_ROUTES__` is declared in `shared/release.ts` with `declare global`, because a module-local `declare const` there is not visible to `shared/testRoutes.ts`. `shared/testRoutes.ts` exports only `TEST_ROUTES_ON`.
- **Existing tests changed (declaration pins only):**
  - `signin-declarations.test.ts` is rewritten for the derived flags. Each rule keeps its would-catch test, and the cookie list and the counted and not-counted lists are unchanged. It adds two checks: flags appear only on public routes, and the gated routes get the request context.
  - The declaration tests in `account-change-routes.test.ts`, `invitation-routes.test.ts` (`invite`) and `two-step-routes.test.ts` now pin `class` plus `isOriginChecked`/`getsSessionCookie`, in place of the removed flags. The `two-step-routes.test.ts` title is updated to match.
  - `invitation-routes.test.ts`'s route sweep now passes cookies by `getsSessionCookie(route)` instead of `route.readsSessionCookie`. Without this, the gated routes would get no cookies.
- **Test order:** the builder did not report writing the tests before the code. Instead, each rule was seen failing through the deliberate breakages, each made, run and reverted:

| Breakage | Seen failing |
|---|---|
| Origin derivation removed (`isOriginChecked` returns only `appOriginOnly`) | 7 tests: `signin-declarations` "make every non-GET route that gets the session cookie origin-checked, whatever its class", its would-catch test, and the cookie-list test; `route-classes` "derive the cookies and the origin rule from a gated class…" and the gated-POST origin refusal (`sessionUse`: 400, not 403); `account-change-routes` declaration test and "refuse each without Origin or without the app's header with origin_refused…" (200, not 403) |
| `class` deleted from `accountName` | `npm run build` stopped at the production typecheck: TS2345 "Property 'class' is missing", exit 2; the server test files then failed to load with "Route accountName declares no class." |
| `countsAsUse` dropped from `invite` | the production typecheck failed with TS2345 "Property 'countsAsUse' is missing", and so did `signin-declarations` "state countsAsUse on every non-GET route that gets the session cookie, and on no other" and its would-catch test. No route test covers `invite`'s counted use, so no route test failed. |

- **Matrix row "type slip only in a test file":** shown by hand. A temporary `server-tests/` file with a type error passed `tsc -p tsconfig.build.json` and failed `npm run typecheck` (TS2322); the file was then deleted. The test "typechecks the production sources only: shared/ and server/, not the tests" pins the configuration. No automated test makes the slip.
- **Build time (D-5), three runs each on this machine:**
  - Before: 27.9, 23.6 and 22.0 s (median 23.6 s).
  - After: 23.9, 23.5 and 27.5 s (median 23.9 s), and 26.7 s on the final run.
  - The production typecheck alone takes 6.9 to 8.5 s through `npx`. The builder measured 4 to 5 s for it, and 16.7 s against 18.3 s for the whole build.
  - Run-to-run noise on this machine is larger than the added step, so the honest figure is about 5 to 8 seconds more per build, not a measured difference of medians.
- **Checks (after the review fixes):** `npm run typecheck` clean; `npm test` 481 passed, 0 failed; `npm run test:server` 49 files, 812 tests passed; `npm run build` passed.
  - The builder's first full server run had four 5-second timeouts while another command ran beside it: three in `alarm.test.ts`, which this spec does not touch, and one in the new origin loop.
  - The two network `describe` blocks in `route-classes.test.ts` were then given a 60-second timeout, and every later run passed.
- **Not run:** the browser suite (this spec changes nothing a page loads, and the whole suite runs in CI on the pull request), `npm run smoke:selfhost` and `npm run test:sites`. No Wrangler or Cloudflare call was made. `sprint-status.yaml` was not synced, because spec builds do not change it.
- **For spec 2:** the router does not yet refuse a route without a class, or the reviewer-link and update-secret classes. No route declares those two classes, so nothing is served under them.

## Review Triage Log

Three layers ran, each a fresh subagent on `opus` at medium effort (the session default, with no effort override): Blind Hunter (13 findings), Edge Case Hunter (8) and Verification Gap (no gaps). There was one round, and the implementation subagent applied the accepted patches.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | blind | `reviewerLink`/`updateSecret` routes would be served, not refused | false | Rejected: no route declares either class; the refusal is spec 2's Worker half (D-2, D-3), and this spec decides no request differently |
| B2 | blind | Comments read as if the gate already decides and binds | low | Patch: the comments on the classes, `class`, `projectField`, `bindsAccount` and `isGatedClass` now say the fields are declared here and enforced by the gate from spec 2 |
| B3 | blind | `checkDeclaration` does not enforce `countsAsUse`, or `appOriginOnly` on a public route with `readsSessionCookie` | false | Rejected: its comment does not claim those; the type (`UseFlag`) and the declaration sweeps enforce them, as D-4 and deferred row 25 ask |
| B4 | blind | `inputKeys` sees only a top-level `ZodObject` | low | Rejected: every input today is a plain object; a wrapped input with a project field fails loudly at load; the guard adds complexity for no case that can happen today |
| B5 | blind | `sessionUse` as personOnly changes its reply to a dead session | false | Rejected: nothing reads the class yet; brownfield moves the handler onto the gate in spec 5 |
| B6 | blind | The fixture-isolation test only rejects include patterns starting with `tests` | low | Rejected: a broader include would pull the fixture into `npm run typecheck` and the build, which would then fail loudly |
| B7 | blind | `tsconfig.build.json` inherits the test-only ambient types | low | Rejected: D-5 rules that it extends `tsconfig.json`; a production import of `cloudflare:test` still fails the Vite build |
| B8 | blind | The constant sweep misses `src/` and `scripts/`; the constant is declared in `release.ts`, not `testRoutes.ts` | false | Rejected: the spec places the declaration beside `__SITE_STUDIO_RELEASE__`; in a page or script the constant is not defined, so `TEST_ROUTES_ON` stays false and no test route is switched on |
| B9 | blind | Class strings repeated by hand in types and arrays | low | Patch: arrays `as const`, types derived |
| B10 | blind | Stale title "every non-GET one appOriginOnly" in `two-step-routes.test.ts` | low | Patch: now reads "origin-checked by its class" |
| B11 | blind | The origin test hard-codes the app header and skips same origin without it | low | Patch: `APP_HEADER`/`APP_HEADER_VALUE`, and every gated POST also refused from the same origin without the header |
| B12 | blind | `misplacedFields` re-implements `checkDeclaration` | false | Rejected: it is the independent declaration sweep D-4 asks for; the `declareRoute` throw tests test the production checks directly |
| B13 | blind | `EXPECTED_CLASSES` typed `Record<string, string>` | low | Patch: `Record<keyof typeof ROUTES, RouteClass>` |
| E1 | edge | Same as B4 | low | Rejected as B4 |
| E2 | edge | `InputKey` uses `z.infer` while the runtime reads input-shape keys | low | Patch: `z.input` |
| E3 | edge | `accountId` without `bindsAccount` passes `tsc` and throws at load | low | Rejected: the failure is loud (no server test file loads), and a conditional type adds complexity; recorded in the Build Record |
| E4 | edge | `schemaKeys` misses record, tuple, lazy and catchall schemas | low | Rejected: no input uses them; a record's keys are not declared names |
| E5 | edge | Actor-key variants (`actorId`, `created_by`) slip the sweep | false | Rejected: D-8 names the exact keys the sweep checks |
| E6 | edge | The source read globs only `.ts`; `server/` also holds `.mjs` | low | Patch: `.ts`, `.mts`, `.js`, `.mjs`, with `server/reviewApi.mjs` shown read |
| E7 | edge | Same as B6 | low | Rejected as B6 |
| E8 | edge | "Existing route tests pass unchanged" while declaration assertions were rewritten | false | Rejected: the spec excepts the declaration pins; the Build Record lists each with its reason |
