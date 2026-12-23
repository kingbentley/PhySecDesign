---
ticket: 5
title: "Story 1.8, spec 5: The use ping, My account and sessions on the gate"
type: 'refactor'
created: '2026-12-01'
status: 'done'
route: 'dispatch'
baseline_revision: 'f2817ccb55f1130192d8ee547862b6d18c14c4b0'
story_key: '1-8-project-membership-and-the-access-gate'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-8-project-membership-and-the-access-gate/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/brownfield.md'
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
- [x] Tests first for the counted use on a refused request and the session ending during the hash.
- [x] Stores, `Installation.ts`, handlers; tests' operation inputs.

**Acceptance Criteria** (proving test titles after the arrow):
- Supporting 2: the use ping and My account routes decided by the gate, their own checks gone (their refusal tests pass through it). → Test: `session-use-routes.test.ts` "is decided by the gate first: a live session is admitted, then its use recorded once; without a live session nothing is recorded (story 1.8, spec 5; D-7)", "answers not_signed_in without a session, with a dead session and with another installation's cookie" (unchanged); `gate.test.ts` "also accepts the use ping, a person-only production route, and no other production route (story 1.8, spec 5)"; `account-store.test.ts` "each operation accepts only its own routes, and refuses another route's gate input, none, or the old cookies input, writing nothing" ("the account operations on the gate" describe), "reads the presented account's identifier, name and email, writing nothing; not_signed_in without a live session" and "refuses account_changed when the page's account is not the session's, and not_signed_in without a live session, changing nothing" (unchanged but for inputs); `session-list-store.test.ts`, `account-routes.test.ts`, `account-change-routes.test.ts` (story 1.6's refusal tests, unchanged, now through the gate). No `account_changed` comparison is left in `accountStore.ts` or `signInStore.ts` (searched: `account_changed` is refused only in `gate.ts` under `server/`).
- Deferred rows: 21 (no route here answers without a live session), 25 (a refused gated request still counts), 52 and 62 (the page binding decided by the gate). → Test: 21 `session-use-routes.test.ts` "answers not_signed_in when the session ends between the gate's decision and the record, recording nothing…", `account-store.test.ts` "refuses not_signed_in in the deciding step when the session ends while the new session token is made…", and every story 1.6 signed-out route test; 25 `session-use-routes.test.ts` "a counted request the gate refuses still records its use: a standard user's invite is recorded, then refused administrator_only (story 1.8, D-7; deferred-intake row 25)"; 52 and 62 `account-store.test.ts` "refuses account_changed when the page's account is not the session's, before anything is counted", the ticket-faults test's added binding-before-ticket row, `account-change-routes.test.ts` (unchanged: name, password, sign-out-others from another page's account answer `account_changed`).

**Deliberate breakages:** `recordUse` gated with the request's route (the refused-use test fails); `decide` called only before the await in `changePassword`.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file; the replies the page reads are unchanged. The whole browser suite is not run locally: it runs in CI on the story's pull request, and the build record says so.

## Done looks like

Every story 1.6 route test passes through the gate; no `account_changed` comparison left in `accountStore.ts` or `signInStore.ts`.

## Build Record

Built 2026-12-02 on the worktree branch `claude/story-1-8-spec-5-551cbb`, cut from `story/1.8` at `7e77ad2` (specs 1 to 4 merged). The frontmatter's `baseline_commit` is kept as written (`f2817cc`, the story's code baseline); the review diff was taken from `7e77ad2`, so the reviewers read this spec's changes only. The frozen spec was taken as approved (the orchestrator froze it with the rulings), so step 2's checkpoint was not held; as in specs 2 to 4, the code and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced (spec builds do not change it).

- **What was built.**
  - `server/installation/accountStore.ts`: `accountProfile`, `changeName` and `changePassword` take the gate input (`{ gate }`; the `cookies` and `accountId` inputs are gone) and the routes they accept, and take the `Gate` in the constructor. Each identifies the caller (the only await before the deciding step), reads the deciding clock once after its last await and calls `gate.decide` in the same synchronous step as its read or write (inside `transactionSync` for the two writes). Their own `not_signed_in` and `account_changed` checks are gone. `changePassword` keeps its integrity checks with their codes: the ticket bound to its session (`not_signed_in`) and the account's email unchanged across the await (`not_signed_in`).
  - `server/installation/twoStepStore.ts`: `accountCheck` takes the gate input (its `accountId` input and the refine requiring it are removed) and the routes it accepts; it makes an early decision before its cryptography and the decision that binds in the deciding step, before anything is counted; the email-unchanged integrity check stays. New `ACCOUNT_CHECK_ROUTE_OF_PURPOSE`: each purpose is accepted only on its own route, else `internal_error`, checked before any decision, so a route without the page binding can never make a password-change ticket. The marker cookie for counting comes from the gate input's cookies (the same session-prefixed cookies). The other two-step operations are untouched (spec 6).
  - `server/installation/signInStore.ts`: `accountSessions` and `endOtherSessions` decide through the gate (attached with `attachGate`, as `attachTwoStep` is: the gate is built after this store from its cookie hash, and gate.ts imports values from this module, so only a type import is possible here). Their input schemas moved to `Installation.ts`. `recordUse`, `sessionInfo` and `endSession` are unchanged and ungated (D-7).
  - `server/installation/Installation.ts`: `ACCOUNT_ROUTES` (`accountProfile: ["account", "accountPassword"]`, `accountSessions: ["account"]`, `changeName: ["accountName"]`, `changePassword: ["accountPassword"]`, `endOtherSessions: ["signOutOthers"]`, `accountCheck: ["accountPassword", "twoStepStart", "twoStepTurnOff", "twoStepRecoveryCodes"]`); `accountSessionsInput`, `endOtherSessionsInput`; `ADMIT_PRODUCTION_ROUTES = ["sessionUse"]`, which `admit` accepts beside the test routes; the two-step and account stores built with the gate, and the gate attached to the sign-in store.
  - `server/api/handlers.ts`: `sessionUse` calls `admit` (person only, retried once after a bare reset), then the ungated `recordUse`, and answers signed in only when the record found the session live; `account`, `accountName`, `accountPassword`, `signOutOthers` pass `context.gate`; `accountPassword`'s early `account_changed` comparison is gone (its gated `accountProfile` call carries the binding, so a page showing another account is still refused before any field error); `checkAccountPassword` passes `context.gate` for every caller and no longer takes `accountId`. The two-step completions still pass `cookies` (spec 6). The `account` handler's two-read comparison stays (a consistency check).
  - Comments only: `shared/routes.ts` (the page-binding field), `shared/refusal.ts` (`account_changed`).
- **Choices the spec left to the build.**
  - `changePassword` does not make the optional early decision before its await: with one, a session already ended would be refused before the ticket is consumed, which would change story 1.6's pinned behaviour ("the ticket consumed and the counts left raised"). The decision in the deciding step is the only one, and it binds.
  - `admit`'s test-only list `ADMIT_ROUTES` is unchanged (spec 2's test pins it); the production route it serves is a separate `ADMIT_PRODUCTION_ROUTES`.
  - The operation inputs for the sign-in store's two operations sit in `Installation.ts` (the load-order cycle spec 4 recorded); the account and two-step stores import `gateField` themselves, as the invitation store does.
- **Where the frozen spec did not fit the code (contradictions, for the orchestrator).**
  1. The spec says `accountCheck` accepts "`accountPassword` and the four two-step routes". Only three two-step routes check a password (`twoStepStart`, `twoStepTurnOff`, `twoStepRecoveryCodes`); `twoStepConfirm` never calls `accountCheck`. D-2 says an operation accepts "the routes the calling operation serves", so three were built, and `twoStepConfirm` is pinned as refused `internal_error`.
  2. "Ask First: changing any refusal code an existing test pins." Two assertions in `account-store.test.ts` pinned refusals of inputs this spec removes: a `turn_on` check carrying a page account (`account_changed`) and a `change_password` check without `accountId` (`invalid_input`, field `accountId`). Neither input exists after the spec's own "its `accountId` input is removed"; no request through a route ever sent them with these codes changed. They were replaced by the gate's answers to the new inputs (a two-step route's gate input carrying a page account is `internal_error`; an `accountId` key is `invalid_input`). This was taken as following the spec, not as changing a pinned refusal; the orchestrator may want Kevin to confirm.
  3. A consequence of D-2 and D-9 the spec does not mention: in `changePassword`, `account_changed` now comes before the ticket's checks (story 1.6 had it fourth), so a page showing another account with a bad ticket answers `account_changed` instead of `account_password_wrong`. The ticket is consumed either way. Pinned by a new row in the ticket-faults test and recorded in the method's comment.
- **Existing tests changed, with reasons** (operation inputs rebuilt with `gateInputFor` unless said).
  - `account-store.test.ts`: helpers `checkAt` (the purpose's route; the page account only on the password route), `changeAt`, `nameAt`, `profileAt`; the rotation test's session-list and sign-out-others calls; the name tests' object calls; "refuses its input…": `good` with the gate input, the `accountCheck` row as in contradiction 2; "refuses account_changed … before anything is counted": its turn-on half as in contradiction 2; "a matching accountId on a two-step purpose…" renamed "a two-step purpose's check (whose route has no page binding…)…", its `accountId` dropped (same assertions); the ticket-faults test gains the binding-before-ticket row. New: the purpose/route test, the ended-during-hash test, the accepted-routes test.
  - `session-list-store.test.ts`: `listAt`, `endOthersAt`, three `accountCheck` calls, the object-call test; "refuses an input that is not one…": the inputs rebuilt as the gate input (story 1.6's cookies input, an empty and an over-long page account, an unknown field) with the same `invalid_input` assertions.
  - `deciding-clock.test.ts`, `second-step-store.test.ts`, `second-step-round1.test.ts`, `session-store.test.ts`, `two-step-store.test.ts`, `two-step-fixtures.ts` (`accountCheck` inputs); `invitation-store.test.ts`, `project-store.test.ts` (`changeName` calls); operation sweeps `signin-store.test.ts`, `invitation-store.test.ts`, `two-step-store.test.ts` (fixtures for the six operations).
  - `session-use-routes.test.ts`, `gate.test.ts`: new tests only.
- **Deliberate breakages.** Each made alone by a script, run against the named file and restored from a copy (checked byte for byte):

| Breakage | Seen failing |
|---|---|
| `recordUse` gated with the request's route (the router's counted use decided by the gate for the request's route) | `session-use-routes` "a counted request the gate refuses still records its use…", "a counted request without a session, or with a dead one, records nothing and logs nothing (review round 1)" |
| `changePassword` decides only before the await | `account-store` "refuses not_signed_in in the deciding step when the session ends while the new session token is made…", "refuses not_signed_in when the presented session ended between the check and the completion…", "with a missing, reused or expired ticket…" |
| The ping ignores the record's live flag (after the review) | `session-use-routes` "answers not_signed_in when the session ends between the gate's decision and the record…" |

- **Checks (after the review fixes), each run in `site-studio/`:** `npm run typecheck` clean; `npm test` 481 passed, 0 failed; `npm run test:server` 53 files, 899 tests passed (890 after spec 4; 9 new); `npm run build` passed.
- **Not run:** the browser suite (nothing under `src/` or `browser-tests/` changed and the replies the page reads are unchanged; the whole suite runs in CI on the story's pull request), `npm run smoke:selfhost`, `npm run test:sites`. No Wrangler or Cloudflare call was made. The worktree had no `node_modules`; `npm ci --ignore-scripts` installed them from the lockfile (no dependency changed).
- **Leftover notes for the orchestrator:**
  1. Spec 6's source sweep (D-13) must allow-list the remaining session refusals outside the gate, each an integrity or session-function check: `handlers.ts` `sessionUse`'s `not_signed_in` when `recordUse` finds the session dead (the record is the session's own ungated function, D-7), `handlers.ts` `account`'s two-read comparison, `accountStore.ts` `changePassword`'s ticket-session and email checks, `twoStepStore.ts` `accountCheck`'s email-unchanged check.
  2. Spec 6: `twoStepStore.ts`'s `sessionAccount` and `checkedAccount` are still used by `twoStepState` and the four completions; they and `TwoStepStore`'s other cookie inputs move to the gate there.
  3. The route-id lists (`ACCOUNT_ROUTES`, `ACCOUNT_CHECK_ROUTE_OF_PURPOSE`, `ADMIT_PRODUCTION_ROUTES`, and specs 3 and 4's lists) are typed as plain strings; each is pinned by a test, but a type of the declared route ids would catch a misspelling at compile time (deferred-work entry).

## Review Triage Log

Three layers ran, each a fresh subagent on `opus` at medium effort (Kevin's instruction): Blind Hunter (12 findings), Edge Case Hunter (6) and Verification Gap (1 gap, 3 other findings). There was one round; the accepted patches were applied in this session. No breakage was in place while they read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1, E1, E6, V-o1 | all | The ping answers signed in when the session ends between `admit` and `recordUse` | medium | Patch: answers `not_signed_in` unless the record found it live; test "answers not_signed_in when the session ends between…", seen failing with the check removed |
| B2 | blind | Two object round trips for the ping; one gated operation would avoid the race | low | Rejected: the spec says the handler calls `admit` then the ungated `recordUse`; the race is closed by B1's patch |
| B3 | blind | `changePassword`'s refusal order changed (binding before ticket checks), unrecorded and unpinned | low | Patch: comment and a pinning row in the ticket-faults test; contradiction 3 in the build record |
| B4, E2 | blind, edge | The purpose/route `internal_error` is checked after the early decision, so its result depends on the session | low | Patch: checked before any decision; test row with no session |
| B5 | blind | Route ids typed as plain strings | low | Rejected for this spec (specs 3 and 4 use the same shape; each list is pinned by a test); deferred-work entry |
| B6 | blind | No store test of `accountProfile` refusing `account_changed` on the password route | false | `account-change-routes.test.ts` pins `account_changed` before the email-equals-password field error through the route, which calls `accountProfile` with the binding |
| B7 | blind | Cross-purpose test misses fresh codes and the password route without its binding | low | Patch: rows added |
| B8 | blind | The other two-step operations are not on the gate | false | Spec 6's by the frozen intent ("Never: the two-step routes' handlers and stores other than `accountCheck`") |
| B9 | blind | `attachGate` is wired differently from the constructors | false | Needed: gate.ts imports values from signInStore.ts and the gate is built after it; `decidingGate()` throws loudly if unattached |
| B10 | blind | `changePassword` and `endOtherSessions` make a session token before any decision | false | Pre-existing order (story 1.6 hashed before deciding); the early decision is skipped in `changePassword` on purpose (build record) |
| B11 | blind | New tests use literal table names and index arithmetic | low | Rejected: the existing tests in both files use the same literals; the snapshot's order is fixed by `everythingButPasswordTickets` |
| B12 | blind | `?? {}` on the gate input's cookies; a duplicate import; a stale test name | low | Patch: the import merged and the test renamed; `?? {}` kept (unreachable after `decide`, which refuses a missing gate input) |
| E3 | edge | A misrouted `changePassword` burns its ticket before `internal_error` | false | Only a wiring fault reaches it (the handler passes the router's gate input), and the ticket is consumed whatever follows by story 1.6's design |
| E4 | edge | `checkAt` silently drops `accountId` on two-step purposes | low | Patch: the one caller passing it no longer does |
| E5 | edge | Some `not_signed_in` checks remain outside the gate | false | The spec keeps the integrity checks with their codes; leftover note 1 |
| V1 | gap | The ping's `admit` retry after a bare reset is untested | medium | Patch: "after a bare reset of the gate's decision is retried once, then recorded once" and "passes on the gate's refusal…" |
| V-o2 | gap | Two pinned refusal assertions changed (Ask First) | low | Recorded as contradiction 2: the inputs they pinned are removed by the spec itself |
| V-o3 | gap | Spec says four two-step routes, code accepts three | low | Recorded as contradiction 1 |
