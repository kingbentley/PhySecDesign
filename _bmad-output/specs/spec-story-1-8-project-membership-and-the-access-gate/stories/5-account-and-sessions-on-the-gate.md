---
title: "Story 1.8, spec 5: The use ping, My account and sessions on the gate"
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

> Builds to D-2, D-7 (the recorded use stays ungated) and D-9 once ruled. Needs spec 4. Takes deferred-intake rows 21, 25, 52 and 62 for these routes (`deferred-intake.md` routing table). Split from the two-step routes (spec 6) on review finding A17.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The use ping and the My account routes of story 1.6 still find the session and compare the page's account themselves.

**Approach:** The `sessionUse` handler calls `admit` (personOnly) and then the ungated `recordUse`; `accountProfile`, `accountSessions`, `changeName`, `endOtherSessions`, and the account-password path (`accountProfile`, `accountCheck` for purpose `change_password`, `changePassword`) take the gate input, register the routes they accept and decide through `gate.decide` in their deciding step; their own `not_signed_in` and `account_changed` checks go. Covers CAP-2 (part).

## Boundaries & Constraints

**Always:**
- `recordUse` stays a session function, not gated, used by the router's counted use for every `countsAsUse: true` route, so a request the gate then refuses still counts (story 1.6's D-1; D-7). Only the `sessionUse` handler adds `admit` before it; the reply is unchanged.
- `accountCheck` takes the gate input; its `accountId` input is removed (the route's binding is in the gate input); it accepts `accountPassword` and the four two-step routes. `checkAccountPassword` in `handlers.ts` passes `context.gate` for every caller, so the two-step handlers' password checks go through the gate in this spec while their completions still pass `cookies` until spec 6 (the context keeps both for gated routes, spec 1).
- An operation that awaits cryptography (`changePassword` after the hash) may call `decide` before the await to fail early and calls it again in the deciding step, with the clock read after the last await; the second decision binds. Integrity checks stay with their codes: the ticket bound to its session (`accountStore.ts` 165), the account's email unchanged across the await (167), the `account` handler's two reads naming one account (`handlers.ts` 555), and the handler's early `account_changed` (`handlers.ts` 599) goes (the gated `accountProfile` call carries the binding).
- Public session functions (`sessionInfo`, `endSession`, sign-in, second step, invitation acceptance) are untouched.
- Existing route tests of story 1.6 pass; changes to them are only operation inputs rebuilt with `gateInputFor`, each named in the build record.

**Ask First:** changing any refusal code an existing test pins.

**Never:** the two-step routes' handlers and stores other than `accountCheck` (spec 6); the public routes; `src/`, `browser-tests/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Each route signed out | | as today | `not_signed_in` |
| Name, password, sign-out-others from another page's account | | nothing changed | `account_changed` |
| Session ended during a password change's hash | | nothing changed | `not_signed_in` (the deciding step) |
| Use ping, dead session | | as today | `not_signed_in` |
| Use ping, live | | `{ signedIn: true }`, use recorded | N/A |
| Counted use on a refused request | a standard user's `invite` | use recorded, then refused | `administrator_only` |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/accountStore.ts` (`accountProfile` 104, `changeName` 120, `changePassword` 160), `signInStore.ts` (`accountSessions` 1283, `endOtherSessions` 1325, `recordUse` 1454), `twoStepStore.ts` (`accountCheck` 501), `gate.ts`, `Installation.ts`, `server/api/handlers.ts`; tests `account-*`, `session-list-store`, `session-use-routes`, `deciding-clock`, `two-step-store` (`accountCheck` inputs only).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first for the counted use on a refused request and the session ending during the hash.
- [ ] Stores, `Installation.ts`, handlers; tests' operation inputs.

**Acceptance Criteria** (proving test titles after the arrow):
- Supporting 2: the use ping and My account routes decided by the gate, their own checks gone (their refusal tests pass through it). → Test:
- Deferred rows: 21 (no route here answers without a live session), 25 (a refused gated request still counts), 52 and 62 (the page binding decided by the gate). → Test:

**Deliberate breakages:** `recordUse` gated with the request's route (the refused-use test fails); `decide` called only before the await in `changePassword`.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file; the replies the page reads are unchanged. The whole browser suite is not run locally: it runs in CI on the story's pull request, and the build record says so.

## Done looks like

Every story 1.6 route test passes through the gate; no `account_changed` comparison left in `accountStore.ts` or `signInStore.ts`.
