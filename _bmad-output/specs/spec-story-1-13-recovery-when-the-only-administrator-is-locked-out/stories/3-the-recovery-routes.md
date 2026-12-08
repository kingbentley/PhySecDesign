---
title: "Story 1.13, spec 3: The recovery routes"
type: 'feature'
created: '2026-12-07'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: 'b86911a'
story_key: '1-13-recovery-when-the-only-administrator-is-locked-out'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/deferred-intake.md'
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
- [ ] Tests first, run failing.
- [ ] Env, schemas, routes, handlers, refusals, referrer path, sweeps.

**Acceptance Criteria:**
- Criterion 7: → "Twice", "Spent". Criterion 8: → "Wrong", "Expired", "Expires during hash", "Older code after a rerun". Criterion 10: → "Origin". Criterion 11: → "No issuing route".
- Supporting 3, 4, 5: → "Use". Supporting 9: → "Wait". Supporting 12: → "Expired". Deferred I1: → "Signed-in administrator"; I4: → "Busy, uncounted".

**Deliberate breakages:** counting a weak password; letting the wait refuse a matched code; retrying the use; leaving `/recover` off the no-referrer list; answering `codeHash` in the read.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; the route-class and declaration sweeps list the two routes.
