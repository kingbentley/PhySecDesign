---
title: "Story 1.8, spec 6: Two-step verification on the gate, and the source sweep"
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

> Builds to D-2 and D-13 once ruled. Needs spec 5. Takes deferred-intake rows 21 and 72 (the source sweep) (`deferred-intake.md` routing table). The last server spec.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The two-step routes of story 1.5 still find the session themselves, and nothing shows that no access check is left outside the gate.

**Approach:** `twoStepState`, `startTwoStep`, `confirmTwoStep`, `turnOffTwoStep` and `renewRecoveryCodes` take the gate input and decide through `gate.decide` in their deciding step; their handlers pass `context.gate`; `sessionAccount`'s and `checkedAccount`'s `not_signed_in` go; then `tests/access-checks.test.mjs` (D-13) shows no access check is left anywhere under `server/`. Covers CAP-2.

## Boundaries & Constraints

**Always:**
- Operations that await cryptography (decryption with the deployment key, code checks) may decide before the await and decide again in the deciding step with the clock read after the last await; the second decision binds. Integrity checks stay with their codes: the ticket's purpose, session, account and hash identity (`checkedAccount`, `two_step_password_wrong`), the account and email unchanged across the await (`accountCheck` 516, `confirmTwoStep` 651), and are allow-listed with reasons.
- `tests/access-checks.test.mjs` as D-13: every `server/**/*.ts` except the two gate files; the allow-list names each remaining use with its reason; shown catching a planted `new OperationRefusal("administrator_only")` in a store, a planted `liveSessionAccount(` call in a handler and a planted `role === "administrator"`.
- Every existing route test of story 1.5 passes; changes to them are only operation inputs rebuilt with `gateInputFor`, each named in the build record.

**Ask First:** changing any refusal code an existing test pins.

**Never:** the public routes; `src/`, `browser-tests/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Each two-step route signed out | | as today | `not_signed_in` |
| Session ended between start and confirm | | as today | `not_signed_in` |
| Session ended during confirm's decryption | | nothing changed | `not_signed_in` (the deciding step) |
| Sweep, today's code | | fails (before the move) | N/A |
| Sweep, a planted check | | fails | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/twoStepStore.ts` (`sessionAccount` 306, `checkedAccount` 441, `twoStepState` 471, `startTwoStep` 580, `confirmTwoStep` 631, `turnOffTwoStep` 677, `renewRecoveryCodes` 701), `gate.ts`, `Installation.ts`, `server/api/handlers.ts`; tests `two-step-*`, `second-step-round1`, `deciding-clock`.

## Tasks & Acceptance

**Execution:**
- [ ] `tests/access-checks.test.mjs` first, failing on the code as spec 5 left it.
- [ ] `twoStepStore.ts`, `Installation.ts`, handlers; tests' operation inputs.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 2: no route of stories 1.1–1.7 keeps an access check of its own. → Test:
- Supporting 1: every two-step route decided by the gate (their refusal tests pass through it). → Test:
- Deferred rows: 21 (no two-step route answers without a live session), 72 (the source sweep shows no store keeps an access check). → Test:

**Deliberate breakages:** a store's `not_signed_in` left in (the sweep fails); `decide` only before the await in `confirmTwoStep`.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file; the replies the page reads are unchanged. The whole browser suite is not run locally: it runs in CI on the story's pull request, and the build record says so.

## Done looks like

Criterion 2 proven; the allow-list names each remaining check with its reason; every story 1.5 route test passes.
