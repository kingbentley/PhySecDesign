---
title: "Story 1.8, spec 1: Route classes on every declaration, and the build check"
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
  - '{project-root}/_bmad-output/specs/spec-story-1-8-project-membership-and-the-access-gate/brownfield.md'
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
- [ ] Tests first: `route-classes.test.ts`; the rewritten `signin-declarations.test.ts`; `tests/route-class-build.test.mjs` (Node: `tsc --noEmit` on `tests/fixtures/unclassified-route.ts` with its own small tsconfig, outside every project tsconfig's `include`, expecting failure; `package.json`'s `build` starts with the production typecheck; `vite.config.mjs` defines the constant `false`; `TEST_ROUTES_ON` is false without a define).
- [ ] `shared/routes.ts`, `shared/testRoutes.ts`, `router.ts`, `tsconfig.build.json`, `package.json`, the two configs.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Criterion 11: the build fails without a class. → Test:
- Supporting 10: every production declaration's class is one of seven, pinned per route. → Test:
- Supporting 2: every existing route classed as D-3; existing route tests pass unchanged. → Test:
- Supporting 17: no production input has an actor-named key. → Test:
- Deferred rows: 25 (`countsAsUse` unchanged per route), 28 (sign-out, the session read and the pre-session routes stay public), 29 (the reviewer-link class declared), 33 (story 1.3's origin guarantee kept for every class), 44 (no harness file changed). → Test:

**Deliberate breakages** (each seen failing): a gated POST with the origin derivation removed; `class` deleted from one route (type and throw); `countsAsUse` dropped from a gated POST.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file (nothing a page loads changes); the whole browser suite runs in CI on the pull request.

## Done looks like

Criterion 11 proven; every route classed; the sweep's guarantee kept; no existing route test changed beyond the declaration pins; the build record gives the time `npm run build` took before and after the typecheck prefix.
