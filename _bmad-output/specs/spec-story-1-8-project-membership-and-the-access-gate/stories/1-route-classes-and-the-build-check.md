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

> Builds to D-3, D-4, D-5 and D-6 (the constant only) once ruled. First spec. Takes the rows `deferred-intake.md` routes to spec 1.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Routes carry no class; the origin rule and cookie reading are per-route flags a new route can forget; nothing stops a route without a class from shipping.

**Approach:** A required `class` on every declaration with the classification of D-3, the origin rule and cookie passing derived from the class for gated routes (D-4), a build that fails without a class (D-5), and the test-build constant (D-6). No request is decided differently yet. Covers CAP-2 (declarations), CAP-6 (constant).

## Boundaries & Constraints

**Always:**
- `shared/routes.ts`: `RouteClass` = `"public" | "reviewerLink" | "read" | "draftChange" | "personOnly" | "administratorOnly" | "updateSecret"`; `GATED_CLASSES` = read, draftChange, personOnly, administratorOnly; `class` required; `projectField?` and `bindsAccount?: true` as D-4 allows, the named field checked to exist in the input schema's shape at module load. `declareRoute` throws at module load for a missing or unknown class or a misplaced `projectField`/`bindsAccount`. Every existing route classed exactly as D-3's table, with `project` declaring `projectField: "id"` and `accountName`, `accountPassword`, `signOutOthers`, `projectCreate` declaring `bindsAccount: true`. The comments "Route class (story 1.8): …" replaced by the declaration (the `secondStep` comment's "person only" goes; it is public).
- `appOriginOnly` and `readsSessionCookie` removed from gated routes and kept only on public ones, as they are today. Helpers `getsSessionCookie(route)` (flag or gated class) and `isOriginChecked(route)` (flag, or gated class and not GET) exported and used by `router.ts` (origin check, `requestContext`, use recording). `UseFlag` rewritten so `countsAsUse` is required on every non-GET route that gets the cookie and absent elsewhere; every existing route keeps its value.
- Declaration sweep (`server-tests/signin-declarations.test.ts`, or a new `route-classes.test.ts` beside it): each declaration has one of seven classes, pinned per route; every non-GET route that gets the cookie is origin-checked; flags only on public routes; `projectField`/`bindsAccount` only where D-4 allows and naming an input key; `countsAsUse` as story 1.6's D-1; no declared input has a key named `actor`, `createdBy`, `addedBy`, `inviterId` or `via` (D-8); each rule shown to catch a broken declaration.
- `package.json` `build`: `tsc -p tsconfig.json --noEmit && vite build && node scripts/prepare-sites-build.mjs`.
- `__SITE_STUDIO_TEST_ROUTES__`: declared for TypeScript beside `__SITE_STUDIO_RELEASE__`; `true` in `server-tests/vitest.config.mjs`'s `define`, `false` in `vite.config.mjs`'s. Nothing reads it yet except a unit test.

**Ask First:** changing any route's path, method, input or reply; any dependency.

**Never:** files under `src/` or `browser-tests/`; a behaviour change for any existing route (all existing route tests pass unchanged except the declaration pins); `playwright.config.mjs` or `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Declaration without class | a test-only call of `declareRoute` | throws at module load | N/A |
| Unknown class | `class: "admin"` | throws | N/A |
| `projectField` on public | | throws | N/A |
| Build | a fixture declaration without `class` typechecked | `tsc` fails | N/A |
| Gated POST without app header | `accountName` from another origin | refused before input, as today | `origin_refused` |
| Gated GET | `account`, `projects` | not origin-checked, gets cookies, records no use | N/A |
| Public route | `signIn`, `signOut`, `acceptInvite` | unchanged flags and behaviour | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/shared/routes.ts`, `shared/release.ts` (constant declaration), `server/api/router.ts`, `server/api/handlers.ts` (`RequestContext` unchanged), `package.json`, `vite.config.mjs`, `server-tests/vitest.config.mjs`, `server-tests/signin-declarations.test.ts`, `server-tests/api.test.ts`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: the declaration sweep rewritten and the new rules failing; `tests/route-class-build.test.mjs` (Node: runs `tsc --noEmit` on a fixture kept outside `tsconfig.json`'s `include` (for example `tests/fixtures/unclassified-route.ts`, checked with a small `tsconfig` of its own, so the project's typecheck never sees it) that imports `declareRoute` without `class`, expects a non-zero exit, and reads `package.json`'s `build` to start with the typecheck; reads `vite.config.mjs` for the `false` constant).
- [ ] `shared/routes.ts`, `router.ts`, `package.json`, the two configs.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Criterion 11: the build fails without a class. → Test:
- Supporting 10: every declaration's class is one of seven, pinned per route. → Test:
- Supporting 2: every existing route classed as D-3; existing route tests pass unchanged. → Test:
- Deferred rows 25, 28, 29, 33: `countsAsUse` unchanged per route; sign-out, the session read and the pre-session routes public; the reviewer-link class declared; story 1.3's origin guarantee kept for every class. → Test:

**Deliberate breakages** (each seen failing): a gated POST with the origin derivation removed; `class` deleted from one route (type and throw); `countsAsUse` dropped from a gated POST.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file (nothing a page loads changes); the whole browser suite runs in CI on the pull request.

## Done looks like

Criterion 11 proven; every route classed; the sweep's guarantee kept; no existing route test changed beyond the declaration pins; build record lists the time `npm run build` took before and after the typecheck prefix.
