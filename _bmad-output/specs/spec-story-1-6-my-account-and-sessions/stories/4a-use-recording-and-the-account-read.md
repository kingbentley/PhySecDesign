---
title: 'Story 1.6, spec 4a: Use recording and the account read'
type: 'feature'
created: '2026-11-26'
status: 'ready-for-dev'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/brownfield.md'
---

> Builds to D-1, D-4 and D-8 (the account read) as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 3, 7, 12, 20, 40). Spec 4 was split into 4a and 4b by the orchestrator's ruling of 2026-11-26. Needs spec 3. Takes `deferred-intake.md` row 4 (routes).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The store can record use and list sessions, but no request records use, the Worker passes no session details, and no route reads the account.

**Approach:**
- Make `countsAsUse` a required field of every non-GET session-reading declaration.
- Record use in the router, before the handler, with its failure path (D-1).
- Declare and handle `POST /api/v1/session/use` and `GET /api/v1/account` (D-8).
- Pass `client` (device label, canonical address, place from `request.cf`) on every session-making call and on use (D-4).
- Make the session read honour spec 2b's tombstone.

Covers CAP-3, CAP-6.

## Boundaries & Constraints

**Always:**
- Each new route is `readsSessionCookie` and commented "Route class (story 1.8): person only"; `session/use` is `appOriginOnly`.
- `countsAsUse` is required, with no default, on every non-GET `readsSessionCookie` declaration, and forbidden on a GET; the declarations test fails on either.
  - False: `session/sign-in`, `session/second-step`, `session/sign-out`, `invitations/accept` and `session/use`.
  - True: `invitations`, `account/two-step/start`, `/confirm`, `/turn-off` and `/recovery-codes`.
  - Spec 4b's three routes are true.
- The router calls `recordUse` for a `countsAsUse: true` route only after the origin check and the input check pass, before the handler.
  - It is retried once after a bare reset.
  - Its failure is logged once, with no cookie, address or `User-Agent` in the line, and the handler still runs.
  - A request the handler then refuses still counts as use.
- `session/use` is declared `countsAsUse: false`. Its handler calls `recordUse` once and answers `{ signedIn: true }` only when it found the session live, else `not_signed_in`.
- The account read answers `{ accountId, name, email, sessions }` from specs 2b and 3's operations, retried once, with nothing else in it.
- `client` is `deviceLabel(User-Agent)`, `canonicalAddress(CF-Connecting-IP)`, and `cf.city` and `cf.country` by spec 2a's place rule. It is passed to `completeSignIn`, `secondStep`, `acceptInvitation` and `recordUse`.
- The session read: for a presented hash in `session_rotations` within its 60 seconds, the store answers `clearSession: false`, and the handler sends no clearing `Set-Cookie`. `handlers.ts` 278–283 keeps its shape: it already sends the line only when `clearSession` is true.
- **Clock (ruling 7):** every "records no use" assertion first ages `last_used_at` by at least one second through `runInDurableObject`, then compares it after the request. No test waits for the real clock.

**Ask First:** any other reply shape change.

**Never:** pages; `browser-tests/playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Origin | `POST /session/use` without `Origin` or the header; `last_used_at` aged first | nothing recorded (`last_used_at` still the aged value) | `origin_refused` |
| No session | each new route | — | `not_signed_in` |
| Account read | two sessions | `{ accountId, name, email, sessions }`, current first; no hash, token or raw UA in the body | N/A |
| Details on every route | a known `User-Agent`, address and `cf` on a password sign-in, a second step and an accepted invitation | each listed with the exact label, canonical address and place | N/A |
| Details on use | then a counted request from another address and place | both updated on that session | N/A |
| Place | a sign-in with `cf: { city: "Leeds", country: "GB" }`; another with none; one with `country: "XX"` | city and country; nulls; nulls | N/A |
| Use | `last_used_at` aged; `POST /session/use`, a two-step start | `last_used_at` moves to the request's time | N/A |
| Not use | `last_used_at` aged; session read, account read, two-step read, sign-out | `last_used_at` still the aged value | N/A |
| Use failure | `recordUse` made to throw (`installationFor(name, wrap)`, `signin-helpers.ts` 40–60) | the handler answers normally; one log line without cookie, address or UA; after a bare reset exactly one retry | N/A |
| Tombstone through the read | `GET /api/v1/session` with the old cookie within 60 s after a sign-in that replaced a presented session | `{ signedIn: false }` and no `Set-Cookie` clearing the session cookie; after 60 s the clearing line again | N/A |
| Tombstone elsewhere | the old cookie on `POST /session/use` and `GET /api/v1/account` within 60 s | each `not_signed_in`; no use recorded | `not_signed_in` |

</frozen-after-approval>

## Code Map

- `site-studio/shared/routes.ts` -- declarations (170–350), `RouteDeclaration` (gains `countsAsUse`, 32–38).
- `site-studio/server/api/router.ts` -- origin check (23), `requestContext` (51).
- `site-studio/server/api/handlers.ts` -- `session` (261–284), `signIn` (298), `secondStep` (351), `acceptInvite` (426).
- `site-studio/server/api/clientAddress.ts`, `server/auth/device.ts` (spec 2a).
- `site-studio/server-tests/signin-helpers.ts` -- `installationFor` (40–60).

## Tasks & Acceptance

**Execution:**
- [ ] `site-studio/server-tests/session-use-routes.test.ts` (new) and `server-tests/account-routes.test.ts` (new) -- the matrix, written first and seen failing.
- [ ] `site-studio/server-tests/signin-declarations.test.ts` -- the pinned list, the new routes' flags, the `countsAsUse` sweep.
- [ ] `site-studio/shared/routes.ts`, `server/api/router.ts`, `server/api/handlers.ts` -- `countsAsUse`, the router's use call, the two routes, `client`.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given `request.cf` with a valid city and country, the list shows them; without, none (criterion 6). → Test:
- Given the listed requests, only deliberate ones record use (criterion 10). → Test:
- Given `POST /session/use` without the app's origin and header, it is refused (standing rule 13). → Test:

**Deliberate breakages** (each with the test that catches it):
- `countsAsUse` ignored for GETs, so a GET records: caught by `session-use-routes.test.ts`, "a GET route records no use", against the aged `last_used_at`.
- `countsAsUse` given a default of true: caught by `signin-declarations.test.ts`'s sweep.
- The client details left out of the second step: caught by the "details on every route" row.

## Verification

In `site-studio/`, one at a time: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`, `npm run test:browser` (the existing suites must still pass).

## Done looks like

- Criteria 6 and 10 are proven.
- Standing rule 13 is shown for `session/use`.
- The tombstone read rows pass (C1 test 2, sign-in part).
- The existing browser suite passes.
