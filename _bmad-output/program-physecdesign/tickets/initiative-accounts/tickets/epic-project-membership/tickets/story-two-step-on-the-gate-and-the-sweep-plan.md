---
ticket: 6
title: "Story 1.8, spec 6: Two-step verification on the gate, and the source sweep"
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
- [x] `tests/access-checks.test.mjs` first, failing on the code as spec 5 left it.
- [x] `twoStepStore.ts`, `Installation.ts`, handlers; tests' operation inputs.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 2: no route of stories 1.1–1.7 keeps an access check of its own. → Test: `tests/access-checks.test.mjs` "finds no access check outside the gate but the allowed ones, each named with its reason and its exact number of uses", with "catches a planted administrator_only refusal in a store", "catches a planted liveSessionAccount( call in a handler", "catches a planted role === "administrator" test, and one written the other way round", "catches a refusal kept in a variable, refused(…) and refusalResponse(…), and a new folder's file", "catches one more check inside an allowed function, and an allowed use that is gone", "does not read comments, but reads code after a block comment on its line…" and "catches a gate code read as a property…".
- Supporting 1: every two-step route decided by the gate (their refusal tests pass through it). → Test: `two-step-store.test.ts` "each operation accepts only its own route, and refuses another route's gate input, none, or the old cookies input, writing nothing" and "a completion given another route's gate input is refused internal_error before its ticket is consumed (review of spec 6)"; story 1.5's refusal tests, unchanged but for inputs: `two-step-store.test.ts` "refuses not_signed_in, reading nothing, without a cookie or with a dead one, in every operation", `two-step-routes.test.ts` "refuse each account route without a session with 401 not_signed_in and change nothing (No session)".
- Deferred rows: 21 (no two-step route answers without a live session), 72 (the source sweep shows no store keeps an access check). → Test: 21 `two-step-store.test.ts` "each operation is refused not_signed_in by the gate without a cookie or with an ended session, the completions still consuming their tickets and writing nothing else" and "confirm is refused not_signed_in when the session ended between start and confirm…"; `deciding-clock.test.ts` "twoStepState is not_signed_in when the session ends between the request's time and the deciding clock…", "confirmTwoStep is not_signed_in in the deciding step when the session is ended during its decryption…" and story 1.6's four "… is not_signed_in when the session ends between the request's time and the deciding clock…" (unchanged but for inputs). 72: the sweep above.

**Deliberate breakages:** a store's `not_signed_in` left in (the sweep fails); `decide` only before the await in `confirmTwoStep`.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file; the replies the page reads are unchanged. The whole browser suite is not run locally: it runs in CI on the story's pull request, and the build record says so.

## Done looks like

Criterion 2 proven; the allow-list names each remaining check with its reason; every story 1.5 route test passes.

## Build Record

Built 2026-12-02 on the worktree branch `claude/story-1-8-spec-6-d14133`, cut from `story/1.8` at `7a4adc2` (specs 1 to 5 merged). The frontmatter's `baseline_commit` is kept as written (`f2817cc`, the story's code baseline); the review diff was taken from `7a4adc2`, so the reviewers read this spec's changes only. As in specs 2 to 5, the frozen spec was taken as approved (step 2's checkpoint not held), and the code and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced (spec builds do not change it).

- **What was built.**
  - `tests/access-checks.test.mjs` (new, run by `npm test`; D-13). It reads every source file under `server/` (`.ts`, `.mts`, `.mjs`, `.js`) except `server/installation/gate.ts` and `server/api/gate.ts`, leaving comments out. It fails on a gate code (`not_signed_in`, `administrator_only`, `account_changed`, `access_changed`) written as a string or read as a property, on a test of an installation role against `"administrator"` or `"standard"`, and on a `liveSessionAccount(` call. `ALLOWED` names each remaining use by file, function and rule, with its reason and its exact count, so a new check inside a listed function fails too, and a listed use that is gone fails. It was written first: on spec 5's code it failed with three unlisted uses (`twoStepStore.ts`: `sessionAccount`'s `liveSessionAccount(`, and `checkedAccount`'s and `twoStepState`'s `not_signed_in`) and with `confirmTwoStep` counted twice. The allow-list has nine entries: `handlers.ts` `sessionUse` (the ping's record found the session dead, D-7) and `account` (two-read consistency); `accountStore.ts` `changePassword` ×2 (the ticket's session, the email unchanged); `twoStepStore.ts` `accountCheck` (the email unchanged), `confirmTwoStep` (the account unchanged across the decryption) and `earlyAdmitted` (recognises the gate's `not_signed_in` and refuses nothing; added in the review); `signInStore.ts` `liveSessionAccount`'s own definition, `sessionInfo` and `recordUse` (the session's own functions, D-7, D-13). Its header states its limits: it reads text, not a parse tree.
  - `server/installation/twoStepStore.ts`. `twoStepState`, `startTwoStep`, `confirmTwoStep`, `turnOffTwoStep` and `renewRecoveryCodes` take the gate input (`gate` replaces `cookies` in their input schemas) and the routes they accept. Each identifies the caller and decides through `gate.decide` in its deciding step, with the clock read after its last await (`twoStepState` gains a deciding clock). `sessionAccount` is gone. `checkedAccount` takes the gate's `Admitted` and keeps only the ticket's integrity checks (`two_step_password_wrong`); a missing account row after admission is `internal_error`. Early decisions: `confirmTwoStep` decides before its cryptography and fails early, as before. `startTwoStep`, `renewRecoveryCodes` and `turnOffTwoStep` call `earlyAdmitted`, which answers null on `not_signed_in` (the completion skips its cryptography, still consumes its ticket, and is refused in its deciding step, as before the gate) and raises any other refusal (a wiring fault) before the ticket is consumed. `confirmTwoStep`'s account-unchanged check keeps `not_signed_in` (the spec's integrity check, its line 651). `ACCOUNT_CHECK_ROUTE_OF_PURPOSE` is typed by `RouteId`.
  - `server/installation/Installation.ts`: `TWO_STEP_ROUTES` (`twoStepState: ["twoStepState"]`, `startTwoStep: ["twoStepStart"]`, `confirmTwoStep: ["twoStepConfirm"]`, `turnOffTwoStep: ["twoStepTurnOff"]`, `renewRecoveryCodes: ["twoStepRecoveryCodes"]`), passed at registration with the real clock. Every route list is typed `satisfies Record<string, readonly RouteId[]>`, `ADMIT_ROUTES` by `TestRouteId` and `ADMIT_PRODUCTION_ROUTES` by `RouteId`.
  - `server/api/handlers.ts`: the five two-step handlers pass `context.gate` instead of `context.cookies`; the replies are unchanged.
  - `shared/routes.ts`: `RouteId` (the keys of `ROUTES`). `shared/testRoutes.ts`: `TestRouteId` (the classified test routes; `testUnclassified` is left out). This closes spec 5's deferred-work entry on plain-string route lists: a misspelt id fails `tsc` with `TS2820` (checked by hand).
- **Choices the spec left to the build.**
  - The early decision of `startTwoStep` and `renewRecoveryCodes` does not refuse. A signed-out completion still consumes its ticket and is refused in the deciding step, as in story 1.5; refusing before consumption would change which rows a signed-out request leaves behind. `confirmTwoStep` keeps its throwing early decision, as story 1.5 refused it before any work.
  - The stores' `accepts` parameters and `Gate.decide`'s stay `readonly string[]`; the lists passed to them are typed (review finding B1, rejected below).
  - The handler context's `cookies` for gated routes is now unused by the two-step handlers; it is left as spec 1 made it (leftover note 2).
- **Where the frozen spec did not fit the code (contradictions, for the orchestrator).** None that needed a ruling. One entry was added to the allow-list beyond those the spec and the spec 5 ruling name: `earlyAdmitted`'s comparison with `not_signed_in`, which recognises the gate's refusal and refuses nothing. The Code Map's line numbers were from before spec 5 (the file had moved); the functions it names are the ones changed.
- **Existing tests changed, with reasons.** Operation inputs rebuilt with `gateInputFor(<route>, cookies)`, with the operation's `TWO_STEP_ROUTES` entry passed, and nothing else: `two-step-store.test.ts` (helpers `state`, `start`, `confirm`, `turnOff`, `renew`; the invalid-input sweep's three bodies; two direct calls), `two-step-fixtures.ts` (the operation sweep's fixtures for the five operations), `deciding-clock.test.ts` (helpers `start`, `confirm`, `turnOff`, `renew`; two `throughWrapped` inputs), `account-store.test.ts`, `second-step-store.test.ts`, `second-step-round1.test.ts`, `session-list-store.test.ts`, `session-store.test.ts` (set-up, turn-off and state calls). Changed beyond its inputs: `deciding-clock.test.ts` "one deciding reading per operation" also counts `twoStepState` now (its title says eight operations, not seven; review finding V1). New: the describe "the two-step operations on the gate (story 1.8, D-2, spec 6)" in `two-step-store.test.ts` (four tests); the state read's and the confirm-decryption tests in `deciding-clock.test.ts`; "are keyed by their own ids…" in `route-classes.test.ts`; `tests/access-checks.test.mjs` (10 tests).
- **Deliberate breakages.** Each was made by a script and restored from a copy, checked byte for byte with `cmp`:

| Breakage | Seen failing |
|---|---|
| Spec 5's code (before the move) | `access-checks` "finds no access check outside the gate…" (three unlisted uses; `confirmTwoStep` counted twice) |
| A store's `not_signed_in` left in (`twoStepState`'s missing-row refusal coded `not_signed_in`) | `access-checks` "finds no access check outside the gate…" (`twoStepStore.ts` `twoStepState`, unlisted) |
| `decide` only before the await in `confirmTwoStep` (the deciding step reuses the early decision) | `deciding-clock` "confirmTwoStep is not_signed_in when the session ends between the request's time and the deciding clock…" and "confirmTwoStep is not_signed_in in the deciding step when the session is ended during its decryption…" |
| After the review, in one run: `turnOffTwoStep` without its early wiring check, and `twoStepState` deciding at `now` | `two-step-store` "a completion given another route's gate input is refused internal_error before its ticket is consumed…"; `deciding-clock` "twoStepState is not_signed_in when the session ends between…" |
| A misspelt id in `TWO_STEP_ROUTES` (`twoStepTurnof`) | `tsc -p tsconfig.build.json`: `TS2820` |

- **Checks, each run in `site-studio/`.** Before the review fixes: `npm run typecheck` clean; `npm test` 489 passed (481 before this spec); `npm run test:server` 53 files, 902 tests passed (899 before); `npm run build` passed. After the review fixes: `npm run typecheck` clean; `npm test` 490 passed, 0 failed (481 before this spec; 9 new); `npm run test:server` 53 files, 906 tests passed (899 before; 7 new). A first server run after the fixes had three 5-second timeouts in files this spec does not touch (`api.test.ts` status, `two-step-page-text.test.ts` client requests) while a second vitest ran beside it; the suite run alone passed in full. `npm run build` passed.
- **Not run:** the browser suite (nothing under `src/` or `browser-tests/` changed and the replies the page reads are unchanged; the whole suite runs in CI on the story's pull request), `npm run smoke:selfhost`, `npm run test:sites`. No Wrangler or Cloudflare call was made. The worktree had no `node_modules`; `npm ci --ignore-scripts` installed them from the lockfile (no dependency changed).
- **Leftover notes for the orchestrator:**
  1. The sweep reads text: a code built by concatenation, or taken from a constant with another name, is not seen (stated in its header). During the review fixes, a first attempt at `earlyAdmitted` split the code's string in a way that would have kept it off the sweep. The session's permission check refused that command and nothing was written; the literal is in the code and allow-listed with its reason instead.
  2. The handler context still carries `cookies` for gated routes, and after this spec no gated handler reads it (the public handlers do). Removing it for gated routes is a later clean-up of spec 1's choice to keep both.
  3. `confirmTwoStep`'s account-unchanged `not_signed_in` cannot be reached today (one session hash names one account). It is kept because the frozen spec keeps it as an integrity check (review findings B6, E5).

## Review Triage Log

Three layers ran, each a fresh subagent on `opus` at medium effort (Kevin's instruction): Blind Hunter (13 findings; its floor was 10, from an 83 kB diff), Edge Case Hunter (5) and Verification Gap (1 gap, no other findings). There was one round; the accepted patches were applied in this session. No breakage was in place while they read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | blind | The stores' and `decide`'s `accepts` are still `readonly string[]`, so the `RouteId` doc overstates | low | Rejected: every call site passes one of the typed lists, so a misspelt id cannot reach a store; retyping 18 parameters across specs 3 to 6's stores adds churn for no case met in use; the doc says the lists are typed |
| B2 | blind | `RouteId` is the keys of `ROUTES`, but the gate compares declaration ids; nothing checks they agree | low | Patch: `route-classes.test.ts` "are keyed by their own ids…" (production and test routes) |
| B3 | blind | `TestRouteId` includes `testUnclassified` | low | Patch: the type covers the classified test routes only |
| B4 | blind | `earlyAdmitted` swallows every refusal but `internal_error`, not only `not_signed_in` | low | Patch: it answers null only for `not_signed_in` (allow-listed, as it refuses nothing) |
| B5, E1 | blind, edge | A wiring fault in `turnOffTwoStep` consumes the ticket, while start and fresh codes keep theirs | low | Patch: `turnOffTwoStep` calls `earlyAdmitted` before consuming; a test with a real ticket for all three, seen failing without the call |
| B6, E5 | blind, edge | `confirmTwoStep`'s account-unchanged `not_signed_in` is unreachable and could be `internal_error` | low | Rejected: the frozen spec keeps it with its code (Always, "`confirmTwoStep` 651"); leftover note 3 |
| B7 | blind | The "past its 30 days" test also passes the idle limit, so it does not isolate the 30-day limit | low | Patch: the title now says "an ended session"; the test is about the gate refusing, and the limits are pinned by the gate's own tests |
| B8 | blind | The positive path is checked for three of the five operations | low | Patch: turn-off and fresh codes on their own routes reach `two_step_password_wrong` |
| B9 | blind | The decryption test finds the session cookie by position and never checks that the delete removed a row | low | Patch: the cookie is found by its name; the session count is asserted 0 |
| B10, V1 | blind, gap | `twoStepState`'s new deciding clock is untested | medium | Patch: "twoStepState is not_signed_in when the session ends between…", and the one-reading table counts it; seen failing with the decision at `now` |
| B11, E2, E3 | blind, edge | The sweep's function finder takes a two-space call for a method; a line starting with a block comment is skipped, hiding code after it; same-named functions share an entry | medium | Patch: comments are blanked by span (also across lines); the method pattern needs a line ending in `(` or `{`; planted cases for both; the shared-name limit stated in the header |
| B12, E4 | blind, edge | The sweep sees only quoted codes, not a property read or a constant; `shared/` is not read | low | Patch: a code read as a property (`REFUSALS.not_signed_in`) is caught, with a planted case; the remaining limits, and D-13's `server/`-only scope, stated in the header |
| B13 | blind | The spec file is changed but not in the reviewed diff | false | As the workflow sets it: the spec goes to the edge-case layer alone, as its claims file |
