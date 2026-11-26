---
title: 'Story 1.6, spec 1: The deciding clock in the stores'
type: 'refactor'
created: '2026-11-26'
status: 'ready-for-dev'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/brownfield.md'
---

> Builds to D-15 as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; extended for review finding 22). Needs nothing before it. Takes `deferred-intake.md` row 30.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.5's round 1 gave `secondStep` a clock read inside its deciding transaction, but `SignInStore.attempt()`, `SignInStore.complete` (which awaits before its step, `signInStore.ts` 655–680), `TwoStepStore.accountCheck`, `startTwoStep`, `confirmTwoStep`, `turnOffTwoStep` and `renewRecoveryCodes` still decide with the time taken on entry (the last three consume their ticket in one transaction with the entry `now`, `twoStepStore.ts` 335–349, then decide in a second with that same `now`, 472–474, 553–555, 584–586), before their cryptography; and `raiseCount` writes `last_failure_at = now` with no `MAX`, so two requests deciding out of order can move a failure's time backward and end a wait early.

**Approach:** Each of those operations takes `decidingClock: () => number` (default `() => now`) and takes one deciding reading, `Math.max(now, decidingClock())`, after its last await and before `consumeTicket` where it has one; that one reading is used for the ticket's consumption and the deciding step alike, for every row it decides on, every count it raises and every expiry it writes, as `secondStep` does; the installation object passes `() => Date.now()` to each, tested at operation level. `raiseCount` writes `MAX(last_failure_at, ?)` and computes `clears_at` from the kept time. Story 1.6's later operations follow this pattern.

## Boundaries & Constraints

**Always:** rules unchanged (counts, waits, ticket lifetimes, the 10-minute set-up); story 1.3's and 1.5's store and route tests pass unchanged; new server tests inject a deciding clock that runs ahead of `now` and show the later time is used; operation-level tests through `instance.ops` show the installation object passes the real clock to each operation, as `second-step-round1.test.ts` 298–330 does for `secondStep` (a store default left in place would pass every store-level row).

**Ask First:** any change to a reply or an operation's input schema.

**Never:** routes, pages, `shared/` rules; any other store's behaviour.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Out-of-order failures | two raises for one email, the second with an earlier `now` | `last_failure_at` keeps the later time; the wait ends at the later time plus its length | N/A |
| Ticket expiring during cryptography | attempt's deciding clock 5 min + 1 ms after the ticket check's `now` | `complete` (already re-reading) refuses; attempt writes the ticket's expiry from the deciding time | `signin_failed` |
| Set-up expiring during confirm's cryptography | confirm with the deciding clock past the set-up's expiry | refused | `two_step_setup_expired` |
| Wait starting during an account check | a wait begins between `now` and the deciding clock | refused before counting | `signin_wait` |
| Sign-in completion | `complete` with a deciding clock past the ticket's expiry | refused | `signin_failed` |
| Start two-step | `startTwoStep` with a deciding clock past its ticket's expiry | the ticket not consumed as live; refused | `two_step_password_wrong` |
| Turn off | `turnOffTwoStep`, the same | refused | `two_step_password_wrong` |
| Fresh codes | `renewRecoveryCodes`, the same | refused | `two_step_password_wrong` |
| One reading | an operation whose ticket check and deciding step would see different clocks | both use the one reading (a clock stub returning a later value on its second call is never read twice) | N/A |
| Real clock wired | each listed operation called through `instance.ops` with a ticket that expires between entry and decision (time stubbed at operation level) | refused, proving `() => Date.now()` reached it | as above |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/signInStore.ts` -- `raiseCount` (459–470), `attempt` (586–640), `secondStep`'s pattern (765–871).
- `site-studio/server/installation/signInStore.ts` -- `complete` (655–712).
- `site-studio/server/installation/twoStepStore.ts` -- `consumeTicket` (335–349), `accountCheck` (404), `startTwoStep` (460), `confirmTwoStep` (507), `turnOffTwoStep` (551), `renewRecoveryCodes` (571).
- `site-studio/server/installation/Installation.ts` -- the operations pass `() => Date.now()` (as `secondStep`, 139–147).

## Tasks & Acceptance

**Execution:**
- [ ] `site-studio/server/installation/signInStore.ts`, `twoStepStore.ts`, `Installation.ts` -- the deciding clock and `MAX` in `raiseCount`.
- [ ] `site-studio/server-tests/deciding-clock.test.ts` (new) -- the matrix rows, written first and seen failing.

**Acceptance Criteria** (no story criterion; the builder records each proving test's title after the arrow):
- Given two failures decided out of order, `last_failure_at` never moves backward (row 30, `raiseCount`). → Test:
- Given a deciding clock ahead of `now`, each of the seven listed operations (`attempt`, `complete`, `accountCheck`, `startTwoStep`, `confirmTwoStep`, `turnOffTwoStep`, `renewRecoveryCodes`) decides with it, from one reading (row 30). → Test:
- Given the installation object, each listed operation receives the real clock (operation-level test). → Test:

**Deliberate breakages** (each fails the suite; record the failing test): `raiseCount` without `MAX`; `confirmTwoStep` deciding with the entry `now`; `Installation.ts` not passing the clock to `turnOffTwoStep`.

## Verification

In `site-studio/`, one at a time: `npm run typecheck`, `npm test`, `npm run test:server`. No browser run needed (no page changes).

## Done looks like

The new test file passes with its rows; every existing server test passes unchanged; the three breakages were seen failing; row 30 of `deferred-intake.md` is met.
