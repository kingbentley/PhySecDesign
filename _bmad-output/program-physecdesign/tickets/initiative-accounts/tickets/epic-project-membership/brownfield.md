# Brownfield notes: the code story 1.8 changes

What stories 1.1 to 1.7 left in `site-studio/`, read on 2026-12-01 at `f2817cc` (`develop`, branch `story/1.8`). Paths are under `site-studio/`; line numbers as read that day. Nothing here is built for story 1.8.

## How a request is decided today

`server/index.ts` sends `/api/v1/`, `/mcp` and `/.well-known/` to `handleApi` (`server/api/router.ts`): find the declaration by path, then by method (`not_found`, `method_not_allowed`); `appOriginOnly` → `isFromAppOrigin` (`origin_refused`); input against the schema (`invalid_input`); for a non-GET `readsSessionCookie` route with `countsAsUse: true`, `recordRouteUse`; then `HANDLERS[route.id]`; the reply against its schema. `requestContext` gives session-prefixed cookies only to `readsSessionCookie` routes. There is no class. Every handler calls the one installation object (`callObject`), passing the cookies; each store operation finds the session itself (`signInStore.presentedSession`, 1373, the one `await`) and decides with `liveSessionAccount` (1387: live under both limits, account active) in its deciding step. `ObjectBase` (`server/objects/ObjectBase.ts`) holds `ops: Map<string, ObjectOp>`; a thrown `OperationRefusal(code)` becomes the refusal reply.

## Every route and every access check today

Class is D-3's recommendation. "Check" lists every refusal decided from the session, role or page account, which the gate replaces ("→ gate") or which stays as the route's own function ("stays", with why).

| Route (`shared/routes.ts`) | Method, path | Flags today | Class (as D-3; D-3 governs) | Checks today (file:line → refusal) | Proving tests today | Fate |
|---|---|---|---|---|---|---|
| `status` | GET `/api/v1/status` | none | public | none | `api.test.ts` | unchanged |
| `setupState` | GET `/setup/state` | none | public | none | `setup-routes.test.ts` | unchanged |
| `setup` | POST `/setup` | appOriginOnly | public | set-up code, counts (setup's function) | `setup-routes.test.ts` | stays |
| `session` | GET `/session` | readsSessionCookie | public | none (answers signed out) | `signin-routes.test.ts` | stays |
| `signIn` | POST `/session/sign-in` | origin, cookie, use false | public | password, waits (its function) | `signin-routes.test.ts` | stays |
| `secondStep` | POST `/session/second-step` | origin, cookie, use false | public (comment at 312 "person only" superseded) | pending cookie (its function) | `second-step-routes.test.ts` | stays |
| `signOut` | POST `/session/sign-out` | origin, cookie, use false | public | none (always succeeds) | `signin-routes.test.ts` | stays |
| `sessionUse` | POST `/session/use` | origin, cookie, use false | personOnly | `handlers.ts` 456 `not_signed_in` when `recordUse` finds no live session | `session-use-routes.test.ts` | → gate: the handler calls `admit` (personOnly), then `recordUse`, which stays ungated for the router's counted use of every route (D-7; spec 5) |
| `invite` | POST `/invitations` | origin, cookie, use true | administratorOnly | `invitationStore.ts` 187–189 `not_signed_in`, `administrator_only` | `invitation-routes.test.ts`, `invitation-store.test.ts`, `invitation-rules.test.ts` | → gate (spec 4) |
| `invitationRead` | POST `/invitations/read` | origin | public | secret (its function) | `invitation-routes.test.ts` | stays |
| `acceptInvite` | POST `/invitations/accept` | origin, cookie, use false | public | secret (its function) | `invitation-routes.test.ts` | stays |
| `account` | GET `/account` | cookie | personOnly | `accountStore.ts` 104–106 `not_signed_in`; `signInStore.ts` 1286–1287 (`accountSessions`) `not_signed_in`; `handlers.ts` 555 `not_signed_in` when the two reads name different accounts | `account-routes.test.ts`, `account-store.test.ts`, `session-list-store.test.ts` | → gate (spec 5); 555 stays as a consistency check between two reads (allow-listed, D-13) |
| `accountName` | POST `/account/name` | origin, cookie, use true | personOnly, binds | `accountStore.ts` 120–122 `not_signed_in`, `account_changed` | `account-change-routes.test.ts`, `account-store.test.ts` | → gate (spec 5) |
| `accountPassword` | POST `/account/password` | origin, cookie, use true | personOnly, binds | `handlers.ts` 597–599 profile read then `account_changed`; `twoStepStore.ts` 503 `not_signed_in`, 516 `not_signed_in` (account or email changed across the await), 518 `account_changed`; `accountStore.ts` 160–167 `not_signed_in` (session, ticket's session 165, email 167), `account_changed` 166 | `account-change-routes.test.ts`, `account-store.test.ts`, `two-step-store.test.ts` | → gate for session and binding (spec 5); ticket binding (165) and the email/identity re-checks (516, 167) stay as integrity checks, allow-listed, re-coded only if D-13's sweep needs it |
| `signOutOthers` | POST `/account/sessions/sign-out-others` | origin, cookie, use true | personOnly, binds | `signInStore.ts` 1330–1332 `not_signed_in`, `account_changed` | `account-change-routes.test.ts`, `session-list-store.test.ts` | → gate (spec 5) |
| `twoStepState` | GET `/account/two-step` | cookie | personOnly | `twoStepStore.ts` 472 (`twoStepState`) `not_signed_in` via `sessionAccount` (306–308) | `two-step-routes.test.ts`, `two-step-store.test.ts` | → gate (spec 6) |
| `twoStepStart` | POST `/account/two-step/start` | origin, cookie, use true | personOnly | `accountCheck` 503–518; `checkedAccount` 449 `not_signed_in` | `two-step-routes.test.ts`, `two-step-store.test.ts` | → gate (spec 5 for `accountCheck`, spec 6 for the completion); ticket checks stay |
| `twoStepConfirm` | POST `/account/two-step/confirm` | origin, cookie, use true | personOnly | `confirmTwoStep` 633 and 651 `not_signed_in` (before and after the await) | as above | → gate (spec 6) |
| `twoStepTurnOff` | POST `/account/two-step/turn-off` | origin, cookie, use true | personOnly | `accountCheck`; `checkedAccount` 449 | as above | → gate (spec 6) |
| `twoStepRecoveryCodes` | POST `/account/two-step/recovery-codes` | origin, cookie, use true | personOnly | `accountCheck`; `checkedAccount` 449 | as above | → gate (spec 6) |
| `projects` | GET `/projects` | cookie | read | `projectStore.ts` 89–93 `not_signed_in`; standard account answered empty (stop-gap) | `project-routes.test.ts`, `project-store.test.ts` | → gate; list filtered by membership (spec 4) |
| `projectCreate` | POST `/projects` | origin, cookie, use true | administratorOnly, binds | `projectStore.ts` 114–121 `not_signed_in` (stop-gap), `account_changed` (binding), `administrator_only` (stop-gap) | as above | → gate (spec 4) |
| `project` | GET `/project?id=` | cookie | read, project `id` | `projectStore.ts` 143–149 `not_signed_in` (stop-gap), standard account `project_not_found` (stop-gap), unknown id `project_not_found` | as above | → gate (spec 4) |
| `deploymentKeyState` | GET `/deployment-key/state` | none | public | none | `deployment-key.test.ts` | unchanged |

Outside the declarations: `/api/reviews` answers `not_available` in `server/index.ts` (named as the one exclusion in the class sweep, D-3) (review links stay in the Vite development middleware); unknown `/api/…` paths answer `not_found`. `liveSessionAccount` is also used by `sessionInfo` (1418), `recordUse` (1454) and `endSession`'s family: these are the session's own functions and stay (D-13 allow-list).

## Where the plan meets the code

| Plan says | Code has | Consequence |
|---|---|---|
| Classes on declarations (D-3, D-4) | `RouteDeclaration` (`shared/routes.ts` 19–48) with `appOriginOnly`, `readsSessionCookie`, `countsAsUse`; `UseFlag` (63–68) types `countsAsUse`; `declareRoute` (70–75) checks only the address space | Spec 1 adds `class`, `projectField`, `bindsAccount`, rewrites `UseFlag` for derived cookie reading, throws on a missing class |
| Origin rule by class (D-4) | `router.ts` 26: `route.appOriginOnly && !isFromAppOrigin` | Spec 1: origin-checked when `appOriginOnly` or (gated class and not GET) |
| Cookies to the gate (D-2) | `requestContext` (65–67) by `readsSessionCookie` | Spec 1: cookies when `readsSessionCookie` or gated class; spec 2 adds `context.gate` |
| Use recording (story 1.6's D-1) | `router.ts` 40–42 by `readsSessionCookie && countsAsUse` | Spec 1: by "gets the cookie" (derived) `&& countsAsUse`; unchanged behaviour for every existing route |
| The gate in the object (D-2) | No gate; `Installation.ts` builds stores in order (keyGuard, setup, signIn, invitations, twoStep, account, projects) and registers 29 operations | Spec 2 adds `Gate` after `signIn`, the `project_members` table and the `admit` operation; specs 4 and 5 move operations onto `decide` |
| Name at the time for the invitation sender (D-8) | `invitations` has `inviter_id` only (`invitationStore.ts` 41–50); `invitationInfo` reads the current name (214–219), per story 1.4's D-10 | Spec 4 adds `inviter_name`, `inviter_via` and answers the stored name |
| Compile-time constants | `__SITE_STUDIO_RELEASE__` defined in the `define` blocks of `vite.config.mjs` (17–20) and `server-tests/vitest.config.mjs` (18–20), declared for TypeScript in `shared/release.ts` | Spec 1 adds `__SITE_STUDIO_TEST_ROUTES__` the same way |
| Build command | `package.json`: `"build": "vite build && node scripts/prepare-sites-build.mjs"`, `prebuild` copies PDF assets; `tsconfig.json` includes `shared/`, `server/`, `server-tests/` | Spec 1 prefixes a production-only typecheck through a new `tsconfig.build.json` (D-5) |
| CI | `.github/workflows/test.yml`: `npm test`, typecheck, `test:server`, build, `test:sites`, `smoke:selfhost`; browser job in five shards per project | No CI change; the new browser file is sharded with the rest |

## Tests that pin today's behaviour and change

| Test | Pins | Changes in |
|---|---|---|
| `server-tests/signin-declarations.test.ts` (whole file) | `readsSessionCookie` list, `appOriginOnly` per route, `countsAsUse` lists | spec 1: rewritten for the derived flags, keeping each guarantee and its "would catch" test; the class sweeps go in a new `route-classes.test.ts` |
| `server-tests/api.test.ts` 178–197 | handler and declaration parity, unique method and path | spec 2: parity includes the test routes only under the constant |
| Route sweeps: `invitation-routes.test.ts` 574–610 (every route answers 200 with `inputs[id]`), `two-step-routes.test.ts` 683–694 (`calls[id]` per route) | every declared route | spec 2: the test routes excluded (covered by `gate-routes.test.ts`); spec 3: entries for the four membership routes |
| Operation sweeps: `setup-store.test.ts` 606–639, `account-store.test.ts` (list), `signin-store.test.ts` (list and fixture sweep), `invitation-store.test.ts` 749–773, `two-step-store.test.ts` 1031–1052 (fixtures and changed tables) | the exact operation list; which tables each changes | spec 2 (`admit`, the new table), spec 3 (four membership operations), specs 4, 5, 6 (inputs change from `cookies` to `gate`) |
| Store tests calling operations with `{ cookies }`: `project-store`, `invitation-store`, `account-store`, `session-list-store`, `two-step-store`, `deciding-clock` | operation inputs | specs 4, 5 and 6 rebuild the inputs with `gateInputFor(routeId, cookies, …)`, which spec 2 adds to `signin-helpers.ts` |
| `project-store.test.ts`, `project-routes.test.ts`: standard account sees none, record `project_not_found` for any id | the stop-gap | spec 4: standard member sees their projects; non-member as before |
| `invitation-routes.test.ts`, `invitation-store.test.ts`: invitation read answers the inviter's current name (story 1.4's D-10) | current name | spec 4: name at the time (D-8) |
| Browser: every `page.route` mock of `/api/v1/projects` replies in `projects.spec.mjs`, `project-page.spec.mjs`, `project-data.spec.mjs`, `project-test-helpers.mjs` (items `{ id, name, createdAt }`) | the reply shape | spec 7: items gain `role` |

## Shared files and their order

- `shared/routes.ts`, `server/api/router.ts`, `server/api/handlers.ts`, `server/installation/Installation.ts`, `shared/refusal.ts` and the declaration, route and operation sweeps are touched by specs 1–6, so those specs run **strictly one after another**: 1 → 2 → 3 → 4 → 5 → 6. None can run beside another.
- All seven build specs are built strictly in order, 1 → 7, one `bmad-build` session at a time; a spec starts only after the one before it is done.
- Spec 7 touches `shared/projects.ts`, `server/api/handlers.ts` (the list handler's mapping), `src/projects/ProjectsPage.jsx` and its stylesheet, and browser tests; it runs after 6.
- Specs 1–6 change nothing a page loads except reply contents already pinned by server tests, so they run no browser file locally; spec 7 runs `membership.spec.mjs`, `test-routes.spec.mjs` (new) and `projects.spec.mjs`, `project-page.spec.mjs`, `project-data.spec.mjs` (changed mocks) in both projects, built alone on the machine (fixed ports). The whole suite runs in CI on the pull request.
- Spec 1 changes `package.json` (`build`), adds `tsconfig.build.json` and changes `vite.config.mjs` (`define`); no spec changes `browser-tests/playwright.config.mjs` or `serve.mjs`.
