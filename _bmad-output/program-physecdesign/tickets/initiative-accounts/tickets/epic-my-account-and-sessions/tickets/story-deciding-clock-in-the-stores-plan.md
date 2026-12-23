---
ticket: 1
title: 'Story 1.6, spec 1: The deciding clock in the stores'
type: 'refactor'
created: '2026-11-26'
status: 'done'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
baseline_revision: '143dfcd65d8d17aa73f15bc7bc7b9add60d64a9e'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/brownfield.md'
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
- [x] `site-studio/server/installation/signInStore.ts`, `twoStepStore.ts`, `Installation.ts` -- the deciding clock and `MAX` in `raiseCount`.
- [x] `site-studio/server-tests/deciding-clock.test.ts` (new) -- the matrix rows, written first and seen failing.

**Acceptance Criteria** (no story criterion; the builder records each proving test's title after the arrow):
- Given two failures decided out of order, `last_failure_at` never moves backward (row 30, `raiseCount`). → Test: "raiseCount: failures decided out of order (row 30)" > "keeps the later failure time when the fifth failure is decided with an earlier time than the fourth, so the wait ends a minute after the later time" and "keeps the later failure time and its 24-hour clearing time below the threshold".
- Given a deciding clock ahead of `now`, each of the seven listed operations (`attempt`, `complete`, `accountCheck`, `startTwoStep`, `confirmTwoStep`, `turnOffTwoStep`, `renewRecoveryCodes`) decides with it, from one reading (row 30). → Test: the describes "SignInStore.attempt decides with the deciding clock", "SignInStore.complete decides with the deciding clock" (two tests), "TwoStepStore.accountCheck decides with the deciding clock" (two tests, the wait row among them), "TwoStepStore.startTwoStep decides with the deciding clock" (two tests), "TwoStepStore.confirmTwoStep decides with the deciding clock", "TwoStepStore.turnOffTwoStep decides with the deciding clock", "TwoStepStore.renewRecoveryCodes decides with the deciding clock"; one reading: "one deciding reading per operation" > "reads the deciding clock exactly once in each of the seven operations, though it answers a later time on every call".
- Given the installation object, each listed operation receives the real clock (operation-level test). → Test: "the deciding clock through the installation object's operations (D-15)", one test per operation: signInAttempt, completeSignIn, accountCheck, startTwoStep, confirmTwoStep, turnOffTwoStep, renewRecoveryCodes.

**Deliberate breakages** (each fails the suite; record the failing test): `raiseCount` without `MAX`; `confirmTwoStep` deciding with the entry `now`; `Installation.ts` not passing the clock to `turnOffTwoStep`.

## Verification

In `site-studio/`, one at a time: `npm run typecheck`, `npm test`, `npm run test:server`. No browser run needed (no page changes).

## Done looks like

The new test file passes with its rows; every existing server test passes unchanged; the three breakages were seen failing; row 30 of `deferred-intake.md` is met.

## Build notes (2026-11-26, the building session; outside the frozen block)

How this spec is built, from the build's brief and the reading of the code. They narrow the spec; they change none of its intent.

- **Order.** (1) Write `server-tests/deciding-clock.test.ts` in full, store-level and operation-level rows, and run it alone: every row that depends on the change must fail. (2) Change `signInStore.ts` and `twoStepStore.ts` only and run the file again: the store rows pass and every `instance.ops` row still fails, so each wiring test is shown to tell the difference, not only `turnOffTwoStep`'s. (3) Change `Installation.ts` and run it again: all pass. Record what each run showed under **Build record** below.
- **Running tests.** In `site-studio/`, iterate with `npx vitest run --config <the server config> server-tests/deciding-clock.test.ts` (see `package.json`'s `test:server` for the config). The machine is slow: run commands in the background and wait for them. Run the full suites once, at the end, one at a time: `npm run typecheck`, `npm test`, `npm run test:server`. Report exact counts.
- **The pattern** is `secondStep`'s (`signInStore.ts` 765–871). Each of the seven operations takes `decidingClock: () => number = () => now` as its last parameter and reads `const decideAt = Math.max(now, decidingClock())` exactly once, after its last await and before `consumeTicket` (where there is one), with no await between the reading and the deciding step. `now` stays where `secondStep` keeps it: matching a code (`matchingStep`), reading a marker (`readMarker`, `countingInputs`), and the reads before the cryptography (`before`, the first `liveSetup`). Everything decided or written uses `decideAt`: `prune`, `consumeTicket`, `sessionAccount`/`checkedAccount` inside the deciding step, `liveSetup` inside it, `countAttempt`, every `expires_at` written (ticket, pending row, set-up), `writeSession`, `turned_on_at`, recovery codes' `made_at`, and, in `complete`, the marker and `signedInAt` (a reply value that moves by the milliseconds the cryptography took, as `secondStep`'s does; no schema change). `Installation.ts` passes `() => Date.now()` as the new last argument to each of the seven, as it does for `secondStep` (139–147), with a comment.
- **`raiseCount`.** SQL `last_failure_at = MAX(<table>.last_failure_at, excluded.last_failure_at)`; `clears_at` computed in code from the kept time, `Math.max(current?.last_failure_at ?? now, now)`, and the new count. Do not `MAX` `clears_at`: it legitimately drops when the count reaches its threshold. Leave the address rows alone (their wait already uses `MAX(at)`).
- **Test traps.**
  - *Wait starting during an account check:* the old code refuses too, since a failure dated after `now` already makes the wait end after `now`. Assert `retryAfterSeconds` computed from the deciding time (the failure raised between the reading of `now` and the deciding clock, for example from a wrapped `signIn.countingInputs`), and that the counts are unchanged.
  - *Ticket not consumed as live:* `consumeTicket` prunes an expired ticket anyway, so the ticket table tells nothing. Assert what a refusal leaves: counts still raised, no set-up row written, two-step state unchanged, no codes replaced.
  - A refusal thrown inside `transactionSync` rolls back that transaction's prune: assert nothing about an expired row's removal after a refused deciding step.
  - *Boundaries,* as `second-step-round1.test.ts` 140–167: a deciding clock at expiry − 1 ms succeeds and at expiry is refused, where the request's `now` is before the expiry. For the rows where an expiry is written from the deciding time (`attempt`'s ticket, `accountCheck`'s ticket, `complete`'s pending row, `startTwoStep`'s set-up), assert the stored `expires_at` equals `decideAt + TTL`, and that the next step at that instant − 1 succeeds and at that instant is refused. The success half is what fails against the old code.
  - *One reading:* a counting stub that returns a later value on each call; assert exactly one call per operation, for all seven.
  - *Operation level:* seed with real `Date.now()` times, as `second-step-round1.test.ts` 298–330 does; wrap an awaited method (`signIn.presentedSession` for the five two-step operations; an awaited step of `attempt` and `complete`, such as the store's key load or `prepareSession`, reached by element access) so that, once it resolves, `Date.now` returns a time past the expiry under test; restore both in `finally`. Do not stub `Date.now` by call count.
- **Out-of-order raises** (`raiseCount`): with three failures counted, raise the fourth at a later time B and the fifth at an earlier time A (`countAttempt` directly): `lastFailureAt` stays B, `clearsAt` is `B + FIRST_WAIT_MS + CLEAR_AFTER_WAIT_MS`, and an attempt at `A + FIRST_WAIT_MS + 1` (before `B + FIRST_WAIT_MS`) is `signin_wait`. Also below the threshold: two raises out of order keep the later time and its 24-hour `clearsAt`.
- **Deliberate breakages**, each made after everything passes, run with the new file (and the suite where useful), seen failing, recorded, then restored: `raiseCount` without the SQL `MAX`; `confirmTwoStep` deciding with the entry `now` (its `decideAt` replaced with `now` in the deciding step); `Installation.ts` not passing the clock to `turnOffTwoStep`.
- **Unchanged:** story 1.3's and 1.5's tests are not edited. No routes, handlers, pages, `shared/` rules, browser tests or planning documents. Every key, secret, code and token in a test is made at run time; none is written into any file, log or message.

## Build record

2026-11-26, the building session (Opus 5.5).

- **Run 1** (the new file alone, before any change): 20 of 20 failed, each on its assertion (the old entry-time value, or a success where a refusal is expected). The two `raiseCount` rows first failed for a different reason: when no usable marker is presented, `countAttempt` refuses an out-of-order raise with `signin_wait`, because the stored failure's time plus a zero wait is still after the earlier time. (With a usable marker the email's wait is skipped and `countAttempt` does reach `raiseCount` with the earlier time; review round 1 added that row.) The two rows now raise the earlier failure as a deciding step that read its counts at that time does (`countState`, then `raiseCounts`, by element access); rerun, both failed on `lastFailureAt` (A kept, not B). This narrows the build note "`countAttempt` directly" for the fifth (earlier) raise of those two rows only.
- **Run 2** (`signInStore.ts` and `twoStepStore.ts` changed, `Installation.ts` not): 13 passed, the 7 operation-level rows failed (one per operation), so each wiring test tells the difference.
- **Run 3** (`Installation.ts` changed): 20 of 20 passed; `npm run typecheck` clean.
- **Deliberate breakages**, each restored after: `raiseCount` without the SQL `MAX` failed both `raiseCount` rows (run with `second-step-round1.test.ts`, which still passed: its out-of-order row is decided by the deciding clock, not by the `MAX`); `confirmTwoStep` deciding with the entry `now` failed "turns two-step verification on when the deciding clock reads 1 ms before the set-up's expiry ...", the one-reading row and the operation-level `confirmTwoStep` row; `Installation.ts` not passing the clock to `turnOffTwoStep` failed the operation-level `turnOffTwoStep` row only.
- **Full suites**, one at a time at the end: `npm run typecheck` exit 0; `npm test` 353 passed, 0 failed; `npm run test:server` 38 files, 536 tests passed, these 20 among them. One "Timeout terminating cloudflare-pool worker" line for `setup-store.test.ts` was printed after its tests passed; it did not fail the run.
- No existing test was edited; no route, page, `shared/` rule or schema changed. Story 1.6's later operations follow the same pattern.

### Review round 1 patches (2026-11-26)

- **Operation-level rows** now move `Date.now` at the last await each test can reach, wrapped by element access through one helper: `signIn.countingInputs` (accountCheck), the key guard's `encrypt` (startTwoStep, and confirmTwoStep's re-encryption), the key guard's `decrypt` (renewRecoveryCodes), `presentedPendingHash` (attempt, unchanged), `prepareSession` (complete: the later `sessionTokenHash` is a module function and cannot be wrapped), `presentedSession` (turnOffTwoStep, its only await). Every row asserts the clock was moved (`later > 0`), which happens only after the entry checks pass. Titles adjusted: confirm "while the secret is re-encrypted", renew "while the secret is decrypted", accountCheck "while the counting inputs are made".
- **Session at the deciding time:** four new store rows ("the session check at the deciding time (review round 1)"), one each for startTwoStep, confirmTwoStep, turnOffTwoStep and renewRecoveryCodes. In each, the session is live at the request's time and ended at the deciding clock; each expects `not_signed_in` and asserts nothing was written (no set-up or two-step row; two-step state and codes unchanged).
- **`countAttempt` out of order:** a new row raises the email count out of order through the public `countAttempt`, each raise with a usable marker of its own and an unknown address; `lastFailureAt` keeps the later time and `clearsAt` comes from it. The `raiseAt` helper's comment and the Run 1 sentence above were corrected.
- **Account-check tickets** are asserted with `ACCOUNT_CHECK_TTL_MS` (check-expiry, start-, off- and renew-expiry rows, and the op rows' advances for that ticket).
- **`refusedOr`** counts only a string `code` as a refusal and rethrows anything else, such as a DOMException's numeric code.
- **Docstrings:** accountCheck's now names "the three ticket completions (start, turn off, fresh codes) and the confirm"; startTwoStep, confirmTwoStep, turnOffTwoStep and renewRecoveryCodes each name the deciding clock; complete's and attempt's say "after the last await before the deciding step".
- **Tests run** (the new file only, as instructed, plus `npm run typecheck`): 25 of 25 passed; typecheck exit 0.
- **Deliberate failures seen**, each made, run with the new file and restored:
  - `raiseCount` without the SQL `MAX`: 3 failed (the two `raiseCount` rows and the new `countAttempt` marker row).
  - startTwoStep's `checkedAccount` given `now`: only "startTwoStep is not_signed_in when the session ends ..." failed.
  - confirmTwoStep's deciding `sessionAccount` given `now`: only "confirmTwoStep is not_signed_in when the session ends ..." failed.
  - turnOffTwoStep's `checkedAccount` given `now`: only "turnOffTwoStep is not_signed_in when the session ends ..." failed.
  - renewRecoveryCodes's `checkedAccount` given `now`: only "renewRecoveryCodes is not_signed_in when the session ends ..." failed.
  - After restoring, the file passed 25 of 25 again.

## Review Triage Log

Review round 1, 2026-11-26. Three layers, each a fresh subagent launched on model `opus` at effort `high`. Each reported its model as Opus 5.5 (`claude-opus-5-5`). None could see its own effort level: the Edge Case Hunter and the Verification Gap layer said it "appears low", and the Blind Hunter could not confirm it. Codes: BH = Blind Hunter (11 findings), ECH = Edge Case Hunter (5), VG = Verification Gap (2, filed as verified gaps). 18 findings in all.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | BH3, VG1: the operation-level rows move `Date.now` at each operation's first await (`presentedSession`, `prepareSession`), so a reading taken before the cryptography would pass every row | medium | VG's demonstration holds: the reading in `confirmTwoStep` moved above `decrypt` leaves every row passing, because the clock has already moved and the store rows use constant clocks | patch: move each clock to the last await a test can reach |
| 2 | VG2: the session check at the deciding time (`checkedAccount`/`sessionAccount` with `decideAt`) is unpinned for `startTwoStep`, `confirmTwoStep`, `turnOffTwoStep` and `renewRecoveryCodes` | medium | Verified gap: only `accountCheck` has a session-ends-between row; replacing `decideAt` with `now` in `turnOffTwoStep`'s `checkedAccount` fails no test | patch: one store-level row each |
| 3 | BH1, ECH4: the build record says `countAttempt` cannot raise out of order, but with a usable marker the email's wait is skipped, so `countAttempt` reaches `raiseCount` with an earlier time; that public path is untested | low | `countState` applies the email's wait only when `usableMarker === null`, and a marker with no recent failures stays usable, so the earlier raise reaches the `MAX` | patch: a row through `countAttempt` with a usable marker; record corrected |
| 4 | ECH3: `op-check` (session with 1 minute left) and `op-confirm` (set-up with 1 minute left) pass vacuously if setup on the slow machine takes over a minute: the refusal would come from the entry check | medium | `deciding-clock.test.ts` 635–677: the outcome asserted is the same refusal the entry check gives | patch: assert the wrapped later step was reached (it is reached only after the entry checks pass), together with finding 1 |
| 5 | BH5: the `accountCheck` docstring says "the four completions and the confirm below" (there are three ticket completions and the confirm); the other four docstrings do not mention `decidingClock`; `complete`'s says "after the last await" though `sessionMarker` is awaited after the deciding step | low | As cited, at `twoStepStore.ts` 403–416 and `signInStore.ts` 666–675 | patch: correct the wording |
| 6 | BH7: the account-check ticket's expiry is asserted with `SIGNIN_TICKET_TTL_MS`, but the code writes `ACCOUNT_CHECK_TTL_MS` (an alias today) | low | `twoStepStore.ts` 65, and the test's expiry rows | patch: use `ACCOUNT_CHECK_TTL_MS` |
| 7 | BH8: the test's `refusedOr` treats any error with a truthy `code` as a refusal, so a `DOMException` (numeric `code`) would read as a refusal | low | Helper copied from `second-step-round1.test.ts`; a numeric code would give a confusing mismatch rather than the real error | patch: count only a string `code` as a refusal |
| 8 | ECH5, BH4: in workerd, `Date.now()` advances only across I/O, so during pure `crypto.subtle` work and synchronous SQL the deciding reading may equal `now`, and the guard may rarely fire in production | maybe-false (medium if true) | It is a limitation of D-15 as ruled, shared with `secondStep`; `Math.max` keeps it harmless. Settled by an unstubbed run that measures `Date.now()` across these awaits in workerd and on Cloudflare | defer (`deferred-work.md`, owner: the orchestrator, for a ruling with Kevin) |
| 9 | ECH1, BH2: when a stored email or marker failure is later than the deciding time, `countState` refuses `signin_wait` even below the threshold | low (rejected) | Already true before this change (`countState` unchanged). With the real clock, decisions in one object are serialised and each reads a clock no earlier than the last, so a stored time later than the deciding time arises only with injected clocks. The fix would add a branch to story 1.3's rule | reject (low, unlikely, fix adds complexity); noted to the orchestrator |
| 10 | ECH2: a `decidingClock` returning `NaN` would write `NaN` times | false | The only caller passes `() => Date.now()`, which is finite; the parameter is internal | reject |
| 11 | BH6: `encrypted.commit()` writes the deployment key's `stored_at` with `Date.now()`, not `decideAt` | low (rejected) | `keyGuard.ts` 159–161: the first key storage's own record, not a time any rule decides with; changing it is another store's behaviour, which the spec excludes | reject |
| 12 | BH9: the status still says `in-progress`, and row 30 of `deferred-intake.md` is not marked met | false | The status was `in-review` when the review ran, and step 5 sets `done`; row 30 already reads "Taken by spec 1", and planning documents are outside this build | reject |
| 13 | BH10: `raiseCount` binds `now` and relies on the SQL `MAX`, while also computing `kept` in code | low (rejected) | Behaviour is the same either way; the spec names the SQL `MAX` as the mechanism, and its deliberate breakage depends on it | reject (cosmetic) |
| 14 | BH11: the one-reading row counts calls but never checks the reading is used | false | Each operation's boundary rows show the deciding value is used; a body that read once and ignored it would fail them | reject |

Tally: 18 findings in 14 rows. Fixed: 7 rows, 9 findings (rows 1–7). Deferred: 1 row, 2 findings (row 8). Declined: 6 rows, 7 findings (rows 9–14). No intent_gap or bad_spec entry, so no loopback.

After the patches, the building session reran everything itself, one command at a time, in `site-studio/`:
- `npm run typecheck`: exit 0.
- `npm test`: 353 tests, 353 passed, 0 failed.
- `npm run test:server`: 38 files, 541 tests passed. That is 536 plus the 5 rows added in round 1; the new file has 25 tests.

It also repeated one deliberate breakage itself. With `Installation.ts` not passing the clock to `turnOffTwoStep`, exactly one test failed, "turnOffTwoStep: a ticket that expires while the operation runs is two_step_password_wrong, leaving two-step verification on" (1 failed, 24 passed). The line was then restored. The workflow's `sprint-status.yaml` syncs, at steps 3 and 5, were skipped, because the build's brief excludes that file.
