---
ticket: "4a"
title: 'Story 1.6, spec 4a: Use recording and the account read'
type: 'feature'
created: '2026-11-26'
status: 'done'
baseline_revision: '55239344f178cce859a5e097bab1accf43467cdc'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/brownfield.md'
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
- [x] `site-studio/server-tests/session-use-routes.test.ts` (new) and `server-tests/account-routes.test.ts` (new) -- the matrix, written first and seen failing.
- [x] `site-studio/server-tests/signin-declarations.test.ts` -- the pinned list, the new routes' flags, the `countsAsUse` sweep.
- [x] `site-studio/shared/routes.ts`, `server/api/router.ts`, `server/api/handlers.ts` -- `countsAsUse`, the router's use call, the two routes, `client`.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given `request.cf` with a valid city and country, the list shows them; without, none (criterion 6). → Test: `account-routes.test.ts` "the place: request.cf with a valid city and country shows both; none shows nothing; an unknown country (XX) shows nothing"; the details on each route: "details on every route: a password sign-in, a second step and an accepted invitation each list the exact label, canonical address and place" and "details on use: a counted request from another address and place updates both on that session, and keeps its device"
- Given the listed requests, only deliberate ones record use (criterion 10). → Test: `session-use-routes.test.ts` "records use of a live session and answers signed in", "a counted route records use: a two-step start, even when it is refused for a wrong password", "a GET route records no use: the session read, the account read and the two-step read", "the routes declared countsAsUse: false record no use: sign-in and sign-out", "a counted route records nothing when the origin check or the input check refuses it"; `signin-declarations.test.ts` "state countsAsUse on every non-GET route that reads the session cookie, and on no other"
- Given `POST /session/use` without the app's origin and header, it is refused (standing rule 13). → Test: `session-use-routes.test.ts` "is refused without the app's origin or header, and records nothing (standing rule 13)"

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

## Notes on the frozen block (dated; the block itself is unchanged)

- **2026-11-26, orchestrator ruling (Claude, accepted on Kevin's instruction): earlier tests not listed in this spec file.** D-1 has the router record use before the handler for every `countsAsUse: true` route, refused requests included, so five story 1.5 tests in `server-tests/two-step-routes.test.ts` that pin exact object-call lists met `recordUse`. `brownfield.md` gives that file to spec 4b only. Ruled (a): `recordUse` added to the expected lists, with what each test protects kept (see Build record).
- **2026-11-26, orchestrator ruling (Claude, accepted on Kevin's instruction): `client` stays optional in the store's session-writer inputs** (review row 17). Only three stale comments in `signInStore.ts` and `invitationStore.ts` were corrected, comment-only edits outside the Code Map.
- The matrix's "Tombstone through the read" row needed no code: spec 2b's store already answers it, and the route test passed before this spec's change (as expected; recorded here so the run-0 count is not misread).

## Build record

2026-11-26, the building session (Opus 5.5), on `story/1.6` from `55239344f178cce859a5e097bab1accf43467cdc` (spec 3). As for specs 1 to 3, the workflow's implementation step was done in this session, not handed to a fresh subagent, so the brief's rules (tests first, the breakages, one command at a time) stayed with the session that runs them; the workflow's `sprint-status.yaml` syncs were skipped (the brief forbids changing that file).

**What was built** (outside the frozen block; these narrow nothing in it):
- `shared/routes.ts`: `countsAsUse` on `RouteDeclaration`, documented; set false on `signIn`, `secondStep`, `signOut`, `acceptInvite`, `sessionUse` and true on `invite` and the four two-step POSTs. `declareRoute` now also makes the type checker enforce it (a `UseFlag` type: required on a non-GET route that reads the session cookie, absent elsewhere; review row 16). New routes `sessionUse` (`POST /api/v1/session/use`, `appOriginOnly`, `readsSessionCookie`, `countsAsUse: false`, reply `{ signedIn: true }`) and `account` (`GET /api/v1/account`, `readsSessionCookie`, reply `{ accountId, name, email, sessions: [{ current, device, lastUsedAt, address, city, country }] }`), each commented "Route class (story 1.8): person only".
- `server/api/router.ts`: after the origin and input checks, before the handler, `recordRouteUse` for a non-GET `readsSessionCookie` route declared `countsAsUse: true`.
- `server/api/handlers.ts`: `requestPlace` (canonical `CF-Connecting-IP`, `sessionPlace(cf.city, cf.country)`), `sessionClient` (adds `deviceLabel(User-Agent)`), one `recordUse` helper (retried once after a bare reset), `recordRouteUse` (a thrown or refused call logs one line `{ event: "record_use_failed", route }`, with the refusal's code when refused; a dead or absent session logs nothing; the handler still runs); `client` passed to `completeSignIn`, `secondStep` and `acceptInvitation`; handlers `sessionUse` (answers from its one record; the object's refusal passed on) and `account` (`accountProfile` then `accountSessions`, each retried once, the reply built field by field).
- `server/installation/signInStore.ts`, `invitationStore.ts`: three comments only (ruling above).
- The session read (`handlers.ts` `session`) is unchanged; the tombstone is spec 2b's.

**Runs** (server tests in `site-studio/`, `npx vitest run --config server-tests/vitest.config.mjs …`):
- Run 0 (the two new files and the declarations test, before any code): 20 failed, 7 passed. The 7: the declarations file's four earlier tests, "the session read on the old cookie within 60 seconds answers signed out without clearing it; …" (store already built), and the two "records nothing" rows (nothing recorded yet).
- Run 1 (the implementation): 25 of 27; the two failures were the test's own expectation (the two-step start's wrong password is `two_step_password_wrong`, not `account_password_wrong`), corrected in the test. Then 27 of 27.
- Full server suite: 671 of 676, the five being the unlisted `two-step-routes.test.ts` pins (ruling above); after the ruling 676 of 676 in 44 files.
- After the review round 1 patches: the three touched files 32 of 32; the final full runs are under Verification.

**Earlier tests changed:**
- `server-tests/signin-declarations.test.ts` (listed): the pinned list gains `account` (GET) and `sessionUse` (POST), and the title says so; the use route is asserted `appOriginOnly`, the account read not; new "state countsAsUse on every non-GET route that reads the session cookie, and on no other" (pins the exact true and false lists) and "would catch a route without countsAsUse, and countsAsUse on a GET or on a route that does not read the cookie".
- `server-tests/signin-helpers.ts` (in the Code Map): `RequestOptions` gains optional `userAgent` and `cf`; `build` merges `cf` with the HTTPS marker (the marker wins). Additive; no earlier caller changes.
- Not listed, type-forced (accepted by the orchestrator): the per-route maps in `server-tests/invitation-routes.test.ts` (the operation sweep's `inputs`) and `server-tests/two-step-routes.test.ts` (the reply sweep's `calls`) gain `sessionUse` and `account` entries.
- Not listed, ruled (a) (`brownfield.md` gives this file to spec 4b only): `server-tests/two-step-routes.test.ts`: the three "with DEPLOYMENT_KEY unset/null/empty, start is refused 503 deployment_key_missing …" rows expect three `recordUse` calls, still asserting no call gets a `deploymentKey`; "passes the Worker's key … to no other (D-22)" expects `recordUse` in the set, its loop still asserting `recordUse` gets no key; "with a full hash queue, … before anything is counted (Full queue)" asserts the only calls are `recordUse` ×3, the sign-in counts (email, marker, address, sign-in tickets) unchanged, and `account_check_tickets` and `account_password_tickets` unchanged. Reason: D-1, the router records use before the handler for every `countsAsUse: true` route, refused requests included. Titles unchanged.
- No other earlier test changed.

**Deliberate breakages**, each made from a backup copy and restored (`cmp` or the flag count checked after each):
1. `countsAsUse` ignored for GETs (the router's condition `readsSessionCookie && countsAsUse !== false`): "a GET route records no use: the session read, the account read and the two-step read" failed against the aged `last_used_at`.
2. `countsAsUse` given a default of true (`countsAsUse ?? true`, and the flag removed from `invite`): the sweep failed ("state countsAsUse on every non-GET route …" named `invite`; the catch test too). Since review row 16 the type checker also refuses it: removing the flag from `invite`, adding one to the `session` GET and to `invitationRead` gave three `tsc` errors in `shared/routes.ts`.
3. The client details left out of the second step: "details on every route: …" failed (the second step's session listed with nulls).
Extra, from the review: r1a, logging on `live: false` ("a counted request without a session, or with a dead one, records nothing and logs nothing" failed); r1b, the use route answering `not_signed_in` on the object's refusal ("passes on the object's refusal: reset twice, or updating, it answers 503 updating, not signed out" failed). Both restored (`cmp`).

## Review Triage Log

Review round 1, 2026-11-26. Three layers, each a fresh subagent launched with model `opus` and effort `high`, as Kevin instructed. What each said of itself: Blind Hunter, Opus 5.5 (`claude-opus-5-5`), effort "I cannot tell" (its second report: neither model nor effort known); Edge Case Hunter, Opus 5.5, effort "I cannot tell" in its first report and "low, as far as I can tell" in its second; Verification Gap, Opus 5.5, "low (15 out of 100)". So two layers say they ran at low effort, not the high requested; the orchestrator ruled not to re-run them. Blind Hunter and Edge Case Hunter each delivered two different reports (a task result and a hand-back); both were triaged. Codes: BH-a/BH-b (11 + 14, floor N = 8 from a 57.5 kB diff), ECH-a/ECH-b (4 + 5), VG (2 gaps, 1 other). 37 findings in 24 rows.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | BH-a1, BH-b5, ECH-a3: the failure log line cannot tell a thrown call from a refusal | low | As cited; an operator could not tell an update from a Worker/object schema mismatch | patch (a refused call logs its refusal code, a fixed enum value) |
| 2 | BH-a2, BH-b8, ECH-b1: `recordUse` is called for a counted request with no session cookie | low (rejected) | One extra object call for a request the handler refuses `not_signed_in`; nothing observable changes, and row 12 now pins that it logs nothing. A guard would add a cookie-name rule to the router | reject |
| 3 | BH-a3: no comment on why the use call is not concurrent with the handler | false | The router's comment says it runs before the handler "so a request the handler then refuses still counts" | reject |
| 4 | BH-a4: the account read is two calls, not one atomic operation | low (rejected) | The frozen block builds it "from specs 2b and 3's operations, retried once"; a name changed between the reads is last-write-wins (D-8) and a session ended between them is `not_signed_in` from the second | reject |
| 5 | BH-a5: an `accountId` mismatch between the two reads answers `not_signed_in` silently | low (rejected) | Unreachable: both reads find the account through the same token hash, which names one user | reject |
| 6 | BH-a6: `requestPlace`/`sessionClient` belong beside the address helpers | low (rejected) | No named harm; they read the request, which `clientAddress.ts`'s helpers do not | reject |
| 7 | BH-a7: in the test helper, `cf.tlsVersion` could override `https: true` | low | As cited | patch (the HTTPS marker wins) |
| 8 | BH-a8: `errorLines` loses the lines when the work throws | low | As cited | patch (`try`/`finally`) |
| 9 | BH-a9, BH-b3, VG gap 2: the object's refusal (`updating`) is untested for the router, the use route and the account read | medium | A use route folding the refusal into `not_signed_in` passed every test (shown as extra breakage r1b) | patch (tests: "passes on the object's refusal: …", "a use refused as updating is logged once with the refusal's code only, …", "answers 503 updating, not signed out, when either read is refused updating") |
| 10 | BH-a10: no router-path row with another installation's cookie | low (rejected) | The store ignores another identifier's cookie (spec 2a's tests); the use route has the row | reject |
| 11 | BH-a11, BH-b12: ordering of three or more sessions and a pre-1.6 session not shown through the route | low (rejected) | The order and the LEFT JOIN's nulls are the store's, tested in `session-list-store.test.ts`; the handler maps the list in order | reject |
| 12 | VG gap 1, BH-b4: "a dead or absent session is not a failure" unproven | medium | Logging on `live: false` passed every test (extra breakage r1a) | patch (test "a counted request without a session, or with a dead one, records nothing and logs nothing") |
| 13 | VG other, ECH-b3, BH-b2: the raw-header storage comment claimed more than its assertion | low | It sent no `User-Agent` and counted rows | patch (new test "stores only the label: no session or details row holds the raw User-Agent after a sign-in and a use") |
| 14 | ECH-b2: the use ping does not clear a dead cookie | low (rejected) | Changing the reply is Ask First; the page's E1 read clears it, as story 1.3 rules | reject |
| 15 | ECH-b4: a same-millisecond tie could hide a missing current-first sort | low | As cited | patch (every last use aged, then the first used, so it is strictly later) |
| 16 | ECH-b5, BH-b13: `countsAsUse` "required" only by the sweep, not the type | medium | The approach says "a required field"; an optional property compiled without it | patch (`declareRoute`'s `UseFlag`; checked with three `tsc` errors) |
| 17 | BH-b1: `client` still optional in the store's session-writer inputs, with stale comments | low (rejected, ruled) | Orchestrator ruling (a): the routes are the only callers, each pinned by "details on every route"; requiring it would rewrite store fixtures across four earlier test files for no behaviour change | reject; the three comments corrected |
| 18 | BH-b6: the `recordUse` call written twice, its type restated | low | As cited | patch (one `recordUse` helper and a local `UseRecorded` type; exporting it from `signInStore.ts` would touch a store file) |
| 19 | BH-b7: `idempotent: true` on a write, against `CallOptions`' doc | low (rejected) | SPEC.md's Constraints and `Installation.ts` name `recordUse` as retried once; `call.ts` is outside this spec; doc-only | reject |
| 20 | BH-b9: the full-queue test's title "before anything is counted" | low (rejected) | Per the orchestrator's ruling the title keeps its meaning (sign-in failure counting); a comment in the test says so | reject |
| 21 | BH-b10: the `countsAsUse: false` row's timestamp check is weak | low (rejected) | The sweep pins the exact false list, and the row asserts no `recordUse` call | reject |
| 22 | BH-b11: the tombstone-elsewhere row does not check `session_details` | low | As cited | patch (no details row under the old hash asserted) |
| 23 | BH-b14: the spec's bookkeeping is not in the diff | false | The spec file was left out of the review diff on purpose; it is checked here | reject |
| 24 | ECH-a1, ECH-a2, ECH-a4: long `cf` values, odd `User-Agent`, a rotation between the account's two reads | false | Each layer said "already handled" with the guard named | reject |

Tally: 37 findings in 24 rows. Fixed: 10 rows (1, 7, 8, 9, 12, 13, 15, 16, 18, 22). Declined: 14 rows (2–6, 10, 11, 14, 17, 19–21, 23, 24). Deferred: none, so `deferred-work.md` is unchanged. No intent_gap or bad_spec entry, so no loopback. There was no implementation subagent to re-engage, so this session applied the patches.

### Verification (2026-11-26, in `site-studio/`, one at a time)

Before the review: `npm run typecheck` exit 0; `npm test` 353 passed; `npm run test:server` 44 files, 676 passed (after the ruling on `two-step-routes.test.ts`); `npm run build` exit 0; `npm run smoke:selfhost` passed; the browser suite (`npx playwright test --config browser-tests/playwright.config.mjs --output` a folder in the system temp folder, after the build) 196 passed, 1 failed, 15 did not run. The failure was Chromium's "accepting an administrator invitation gives the new account Invite a person": the invitation page showed "The invitation page could not be loaded" before any accept, so no route of this spec had been called; WebKit's run of the same test passed, and the test passed on the final run. Recorded as a one-off load failure on this slow machine, not explained further.

After the review round 1 patches (final): `npm run typecheck` exit 0; `npm test` 353 passed, 0 failed; `npm run test:server` 44 files, 681 passed, 0 failed; `npm run build` exit 0; `npm run smoke:selfhost` passed; the browser suite 212 passed, 0 failed (34.6 minutes, Chromium and WebKit iPhone). No other session ran browser tests at the time (the orchestrator said so, and ports 8791–8796 were free).

Not run: nothing deployed; no Cloudflare or Wrangler account call. `sprint-status.yaml` not changed (the brief forbids it).
