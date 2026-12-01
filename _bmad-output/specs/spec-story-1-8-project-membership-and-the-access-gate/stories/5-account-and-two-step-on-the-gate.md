---
title: "Story 1.8, spec 5: My account, sessions and two-step verification on the gate"
type: 'refactor'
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

> Builds to D-2, D-9 and D-13 once ruled. Needs spec 4. Takes the rows `deferred-intake.md` routes to spec 5.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The person-only routes of stories 1.5 and 1.6 still find the session and compare the page's account themselves.

**Approach:** Every remaining gated operation (`recordUse` for the ping, `accountProfile`, `accountSessions`, `changeName`, `accountCheck`, `changePassword`, `endOtherSessions`, `twoStepState`, `startTwoStep`, `confirmTwoStep`, `turnOffTwoStep`, `renewRecoveryCodes`) takes the gate input and decides through `gate.decide` in its deciding step; their own `not_signed_in` and `account_changed` checks go; a source sweep test shows no access check is left outside the gate. Covers CAP-2.

## Boundaries & Constraints

**Always:**
- Handlers pass `context.gate`; `checkAccountPassword` passes it to `accountCheck`, whose `accountId` input is removed (the route's binding is in the gate input).
- An operation that awaits cryptography (the password check's completion, two-step confirm and fresh codes, decryption with the deployment key) may call `decide` before the await to fail early, and calls it again in the deciding step; the second decision binds. Their existing integrity checks stay: a ticket bound to its session (`accountStore.ts` 165, `twoStepStore.ts` `checkedAccount`), the account's email and hash identity unchanged across the await (`twoStepStore.ts` 516, `accountStore.ts` 167), the `account` handler's two reads naming one account (`handlers.ts` 555). Each keeps its current refusal code and is listed in the sweep's allow-list with its reason.
- `sessionUse`: the gate decides the live session; `recordUse` records; the reply is unchanged. Public session functions (`sessionInfo`, `endSession`, sign-in, second step, invitation acceptance) are untouched.
- `tests/access-checks.test.mjs` as D-13, with its allow-list, shown catching a planted `OperationRefusal("administrator_only")` in a store and a planted `liveSessionAccount(` call in a handler.
- Every existing route test of stories 1.5 and 1.6 passes; changes to them are only operation inputs rebuilt with the gate-input helper, each named in the build record.

**Ask First:** changing any refusal code an existing test pins.

**Never:** the public routes; `src/`, `browser-tests/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Each person-only route signed out | | as today | `not_signed_in` |
| Name, password, sign-out-others from another page's account | | nothing changed | `account_changed` |
| Session ended during a password change's hash | | nothing changed | `not_signed_in` (the deciding step) |
| Session rotated by sign-out-others between two-step start and confirm | | as today | today's code |
| Use ping, dead session | | as today | `not_signed_in` |
| Use ping, live | | `{ signedIn: true }`, use recorded | N/A |
| Sweep | a planted check | test fails | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/accountStore.ts`, `signInStore.ts` (`accountSessions` 1283, `endOtherSessions` 1325, `recordUse` 1454), `twoStepStore.ts` (`sessionAccount` 306, `checkedAccount` 441, `twoStepState` 471, `accountCheck` 501, `confirmTwoStep` 631), `gate.ts`, `Installation.ts`, `server/api/handlers.ts`; their tests (`account-*`, `session-*`, `two-step-*`, `deciding-clock`, `second-step-round1`).

## Tasks & Acceptance

**Execution:**
- [ ] `tests/access-checks.test.mjs` first, failing on today's code.
- [ ] Stores, `Installation.ts`, handlers; tests' operation inputs.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 2: no route of stories 1.1–1.7 keeps an access check of its own. → Test:
- Supporting 1: every person-only route decided by the gate (their refusal tests pass through it). → Test:
- Deferred rows 21, 52, 62: no gated route answers without a live session; the page binding decided by the gate. → Test:

**Deliberate breakages:** a store's `account_changed` comparison left in (the sweep fails); `decide` called only before the await in `changePassword` (a session ended during the hash is not refused: the deciding-clock test fails).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file is changed; the replies the page reads are unchanged.

## Done looks like

Criterion 2 proven; the allow-list names each remaining check with its reason; every story 1.5 and 1.6 route test passes.
