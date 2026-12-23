---
ticket: 3
title: "Story 1.13, spec 3: The recovery routes"
type: 'feature'
created: '2026-12-07'
status: 'done'
route: 'dispatch'
baseline_revision: 'b86911a'
story_key: '1-13-recovery-when-the-only-administrator-is-locked-out'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/deferred-intake.md'
---

> Builds to D-8, D-10, D-11, D-12, D-18 as ruled. Needs spec 2. Owns criteria 7, 8, 10 and 11; supports 3, 4, 5, 9, 12. Takes deferred rows I1, I4. Kevin's decisions built here: D-8, D-19 (the compare before the attempt), and D-5's checks before counting. **Frozen 2026-12-07 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing outside the installation object can read or use a code.

**Approach:** Two public, app-origin-only routes whose handlers read `ADMIN_RECOVERY`, count, compare in constant time and call spec 2's operations, in set-up's order (D-11).

## Boundaries & Constraints

**Always:**
- `server/env.ts`: `ADMIN_RECOVERY?: string`, documented as never logged and read by the Worker only.
- `shared/adminRecovery.ts` adds `adminRecoveryReadInput { code }` (string ≤ 256), `adminRecoveryUseInput { code, password }` (password as `resetLinkUseInput`'s), replies `{ name, email, installationName, expiresAt (ISO 8601) }` and `{}`. `shared/routes.ts`: `adminRecoveryRead` POST `/api/v1/admin-recovery/read`, `adminRecoveryUse` POST `/api/v1/admin-recovery/use`, class `public`, `appOriginOnly`, summaries as `wording.md`; in `route-classes.test.ts`'s public list and `signin-declarations.test.ts`.
- Handler order, both (D-5, D-8, D-19): parse `ADMIN_RECOVERY` (null, including an unknown `v` → `admin_recovery_not_issued`, the object not asked); the entered code normalised, 24 symbols of the alphabet, else `invalid_input` field `code`, uncounted; use only: hash-queue room (`signin_busy`) and `passwordRules` with the secret's email (`invalid_input`, field `password`, uncounted); constant-time compare of SHA-256(normalised code) with `codeHash`, giving `matched`; `adminRecoveryAttempt` with `clientAddressKey`, the secret's `codeHash`, `email`, `expiresAt` and `matched` (never retried after a bare reset; refusals pass through); unmatched → `admin_recovery_code_wrong`; `adminRecoveryInfo` (refusals pass through); the read answers it. The use continues: `hashPassword` (`HashQueueBusy` / aborted → `busyOrGone`); `adminRecoveryUse` (not retried); `{}`. Sets no cookie. A read's ticket left unused expires in 5 minutes.
- New refusals in `shared/refusal.ts` with `wording.md`'s statuses and messages; `admin_recovery_wait` with `Retry-After`.
- `server/index.ts`: `/recover` and `/recover/` added to the no-referrer paths.
- D-12 sweeps: `server-tests/admin-recovery-routes.test.ts` "No issuing route" over `ROUTES`; `tests/admin-recovery-sweep.test.mjs` over `server/`, `shared/`, `src/` sources.

**Ask First:** creating a session on use; retrying either call.

**Never:** `src/` (spec 4); a code or hash in any reply or log; a GET form.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Read | secret set, account an active administrator, right code | name, email, installation, expiry | N/A |
| Use | right code, valid password; the account signed in with two-step on | `{}`; old cookie `not_signed_in`; new password signs in without a second step; offer flag answered | N/A |
| Signed-in administrator (I1) | the account holds a live session when using | as Use | N/A |
| Twice | use, then read and use, secret unchanged | nothing written, not counted | `admin_recovery_not_issued` ×2 |
| Wrong | wrong code | counted | `admin_recovery_code_wrong` |
| Expired | clock past `expiresAt` (a code already seen); a millisecond before | nothing written; accepted | `admin_recovery_expired` (first) |
| Expires during hash | read live, past expiry inside the step | nothing written | `admin_recovery_expired` |
| Not issued | no binding; empty; not JSON; `v` 2 | object not asked | `admin_recovery_not_issued` |
| Spent | read of a used code | not counted | `admin_recovery_not_issued` |
| Shape | code of 23 symbols; "----"; 257 characters | not counted | `invalid_input` (field `code`) |
| Older code after a rerun | the earlier printed code, secret now the newer | counted | `admin_recovery_code_wrong` |
| Rollout | an old copy's secret (stand-in env) presenting the previous, live current code; the new code entered | counted | `admin_recovery_code_wrong` |
| Clock | `expiresAt` 2 h ahead | nothing written | `admin_recovery_clock` |
| Wait | sixth wrong attempt from one address | `Retry-After` set | `admin_recovery_wait` |
| Correct during a wait (D-19) | address in a wait; right code | read answers; use succeeds | N/A |
| Busy, uncounted | queue full on use | not counted | `signin_busy` |
| Account | secret names a standard user | counted, nothing else written | `admin_recovery_account_unusable` |
| Weak password | breaks a rule, or equals the email | not counted, nothing written | `invalid_input` (field `password`) |
| Origin | read and use without the header; from another origin | nothing counted | `origin_refused` ×4 |
| Bare reset | attempt and use through `callObject` on a reset | not retried | N/A |
| Referrer | GET `/recover` | `Referrer-Policy: no-referrer` | N/A |
| No issuing route | `ROUTES` sweep; source sweep | only the two routes; no code field in replies; no generator outside `scripts/` | N/A |
| No secret in logs | every scenario | the code absent from the runtime log | N/A |

</frozen-after-approval>

## Code Map

- `server/api/handlers.ts` 347–394 (`setup`), 649–672 (`resetLinkUse`); `server/auth/setupCode.ts`; `server/api/clientAddress.ts`; `shared/routes.ts` 603–624; `shared/refusal.ts` 24–37; `server/index.ts` 21–45; `server/env.ts`.
- `server/objects/call.ts` `callObject`; `server-tests/call-retry.test.ts` 62, 79 (the bare-reset pattern).
- Tests: new `server-tests/admin-recovery-routes.test.ts` (env per test as `setup-routes.test.ts` 33–49), `tests/admin-recovery-sweep.test.mjs`; existing `route-classes.test.ts`, `signin-declarations.test.ts`.

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] Env, schemas, routes, handlers, refusals, referrer path, sweeps.

**Acceptance Criteria:**
- Criterion 7: → "Twice", "Spent". Criterion 8: → "Wrong", "Expired", "Expires during hash", "Older code after a rerun". Criterion 10: → "Origin". Criterion 11: → "No issuing route".
- Supporting 3, 4, 5: → "Use". Supporting 9: → "Wait". Supporting 12: → "Expired". Deferred I1: → "Signed-in administrator"; I4: → "Busy, uncounted".

**Deliberate breakages:** counting a weak password; letting the wait refuse a matched code; retrying the use; leaving `/recover` off the no-referrer list; answering `codeHash` in the read.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; the route-class and declaration sweeps list the two routes.

## Build Record

- Built whole (2026-12-07) directly by the build session, not through an implementation subagent (a departure from step 3's handoff; the code is small and the session already held the context). The review layers (Blind Hunter, Edge Case Hunter, Verification Gap) each ran on `opus` at medium effort, as Kevin instructed.
- Review diff base: `4ca4e01` (spec 2's merge, this build's starting point), not the frontmatter's `b86911a`, so specs 1 and 2 were not reviewed again.
- Handler order on the use follows D-11 and the orchestrator's brief: hash-queue room first, then the secret, the code's shape, the password rules with the secret's email, the compare, the attempt, the info, the hash, the object's use. The frozen block's sentence lists the queue check among the use-only steps after the shape check; both orders refuse uncounted, and they differ only in which refusal a full queue gives while the secret is missing or the code malformed (`signin_busy` here).
- "Expired" row: through the routes a code already seen and past its expiry is refused at the attempt as `admin_recovery_not_issued` (D-4, wording.md); `admin_recovery_expired` is reached when the expiry passes between the attempt and the info (tested by holding the info call) or during the hash. "A millisecond before" is pinned by spec 2's store test, since the object's clock cannot be set from a route test.
- `admin_recovery_wait`'s server message omits ‹time›: the page composes the duration with `waitWording`, as for `setup_wait` (spec 4).
- The constant-time compare is `adminRecoveryCodeMatches` in `server/auth/setupCode.ts`, beside `setupCodesMatch`.
- Existing tests changed only to list the two new routes: `route-classes.test.ts` (class table and public list), `signin-declarations.test.ts` (origin-checked list and no-cookie list), and the route sweeps of `invitation-routes.test.ts` (an input and a prepared secret for each route; which routes reach the three operations) and `two-step-routes.test.ts` (a not-issued call for each route in the reply sweep).
- The five deliberate breakages, and a sixth (letting an unmatched code reach the info), were applied one at a time and each failed its test before review.
- Verification: `npm ci`, `npm run typecheck`, `npm test` (724 pass), `npm run test:server` (72 files, 1221 pass before the review patches), `npm run build`, all passing; after the review patches, typecheck passed and the server suite ran again: 72 files, 1223 pass.

## Review Triage Log

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| 1 | Verification | The info's retry after a bare reset is untested | low (gap, pre-verified) | Removing `idempotent` from the info call failed no test | patch: "Bare reset: the info..." test |
| 2 | Verification | The use's abort or queue-full path while hashing is untested | low (gap, pre-verified) | Only the up-front `hasRoom` refusal was tested | patch: "Aborted while queued" test |
| 3 | Blind | The busy check runs before the secret and shape checks, unlike the frozen sentence | low | D-11 and the brief give queue room first; both refusals are uncounted and the difference shows only with a full queue and a missing secret or malformed code | rejected (recorded in Build Record) |
| 4 | Blind | "A millisecond before" the expiry is not tested at the routes | low | Spec 2's store test pins it; the route test cannot set the object's clock | rejected |
| 5 | Blind | The info retry is untested | low | Same as 1 | patch (with 1) |
| 6 | Blind | The use's summary (sign-in wait cleared, every session) is checked only in part at the routes | low | Spec 2's "Use" store row checks the email count, marker floor and every session; the route test checks a live session ends and two-step is reset | rejected |
| 7 | Blind | `invalidField` is used only by the new code | low | Cosmetic; changing older handlers is outside this spec | rejected |
| 8 | Blind | `adminRecoveryUseInput` and `adminRecoveryUse` name two things | false | The names are the spec's (Boundaries) and spec 2's operation names, in separate modules | rejected |
| 9 | Blind | The throwaway code and secret builders are written in three test files | low | Test helpers only; a refactor, no defect | rejected |
| 10 | Blind | `sweepRecoveryCode` writes into the env and hard-codes the email | false | Each swept route has its own installation and env; the seeded administrator's email is `ADMIN_EMAIL` | rejected |
| 11 | Blind | The Origin test's count assertion cannot fail | low | It counted loop iterations | patch: deleted |
| 12 | Blind | The no-secret-in-logs check covers only the new file | low | Every matrix scenario is in that file, whose afterEach checks each test's codes and hashes | rejected |
| 13 | Blind | "short" is refused by the schema, not the handler's rule | low | True; the email cases exercise the handler's rule | patch: comment says which is which |
| 14 | Blind | The spec does not record how the build was verified | false | This Build Record records it | rejected |
| 15 | Blind | The time-based tests use the real clock | low | Adds about 8 s; the object's clock cannot be injected from a route test | rejected |
| 16 | Edge | A queue that fills after the room check gives a busy answer after the counted attempt | low | The frozen order puts the hash after the attempt; I4's "uncounted" is the up-front check, as at set-up (E-17); now tested by finding 2's test | rejected |
| 17 | Edge | Non-ASCII input expanded by `toUpperCase` (such as ß to SS) can pass the shape check | low | It is then compared and counted as any wrong code; the same normaliser as set-up; no wrong acceptance | rejected |
| 18 | Edge | I4's "busy, uncounted" holds only for the first check | low | Same root as 16 | rejected |
