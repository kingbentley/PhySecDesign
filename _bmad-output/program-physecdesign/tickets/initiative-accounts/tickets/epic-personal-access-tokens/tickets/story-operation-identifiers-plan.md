---
ticket: 8
title: 'Story 1.19, spec 8: Operation identifiers'
type: 'feature'
created: '2026-12-19'
status: 'done'
route: 'dispatch'
baseline_revision: '2eb16e5'
story_key: '1-19-personal-access-tokens-for-agents'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/wording.md'
---

> **Touches what an agent's change does. Build with an Opus implementer (D-1). Owns criteria 15, 16, 17, 18.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 5 (7 before it in order).

## Intent

**Problem:** An agent that gets no answer and tries again would make its change twice.

**Approach:** A declared field on every draft-change route, one shared rule for its form and age, and one small class that keeps results beside the change. Builds to D-13 and D-14.

## Boundaries & Constraints

**Rules of the story (every build):**
- No token, token secret, password, key or cookie value in any file, log, test name, failure output, commit or message. Tests generate their values and compare them with `includes`, never with a matcher that prints them.
- A token is stored only as its SHA-256 hash, never in clear, and never sent to the installation object.
- Any screen: theme tokens and shared classes and components (standing rules 16 and 17, `site-studio/AGENTS.md`). Shared components carry generic mechanics only and hold no business state; the page owns content, values, errors, busy and focus.
- No Wrangler or Cloudflare call without the product owner's go-ahead.
- Targeted local checks only, never the whole browser suite.
- An `opus` implementer; review subagents on `opus` at medium effort (the product owner's explicit instruction, D-1). The report says which model and effort each review ran on.
- Commit hooks are never skipped. In repository files write "the product owner", never a name.

**Always:**
- `shared/accessTokens.ts`: the form `‹YYYY-MM-DDTHH:MM:SS›Z.‹8 to 64 letters, digits, - or _›`, a real date, and its age against a clock: more than 5 minutes ahead, more than 24 hours old. Exactly 5 minutes and exactly 24 hours are accepted.
- `declareRoute` refuses, when the module loads and by type, a `draftChange` route whose input has no `operationId`. The test route gains it, optional in its schema; a token request without it, and a session request with it, is `invalid_input` naming `operationId`, checked in one place for every draft-change route, not in handlers.
- `TokenOperations` (in `server/objects/`, for either kind of object): table `access_token_operations` (token id, identifier, request hash, result as JSON, until), one row for each pair. `run(token, identifier, requestHash, now, work)` inside the caller's `transactionSync`, after the gate has decided. **Age, lookup and deletion use the same `now`, the step's deciding clock, in this order:** the age (`operation_from_future`, `operation_expired`); the lookup; then the deletion of old rows. An earlier check in the Worker may only be an extra. The gate's project refusals come after the age, so `run`'s age check is a function of its own that the operation calls first. Then: the same pair and hash answers the stored result and does not call `work`; the same pair with another hash is `operation_reused`; otherwise it calls `work`, stores its result and answers it.
- The request hash is SHA-256 of the route's id and the checked input without the identifier, its keys sorted, made in the operation's one await.
- Kept until 24 hours after the identifier's time. A row is deleted, by the next `run` or by build 4's job, only when the deciding time is **later** than that, never at it: every identifier still accepted finds its result.
- A refusal inside `work` rolls everything back and stores nothing.
- The test route leaves `admit`, which is a read that may be repeated, and gets an operation of its own in the test build: the gate, then `run`, in one `transactionSync`, not marked idempotent. Its change writes one row in a table of the test build only, so that changes can be counted. Story 2.1 will copy this shape.
- A session's request without the field works as before and stores nothing.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Requiring the field from sessions (story 2.1 rules on it).

**Never:**
- Store a result apart from its change.
- Answer a stored result before the gate has decided this request.
- Put an entered value in a refusal.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| The same request twice; ten times at once | one identifier | one change, equal replies |
| The first reply lost, the object restarted, then again | the same | one change |
| The same identifier, another body; another route (on the class itself, since only one test route changes anything); another token | each | `operation_reused`; the same; a new operation |
| A session with the field; a session whose call is cut off by a restart | the test route | `invalid_input`; not repeated by the server |
| Keys in another order | the same values | the stored result |
| 5 minutes ahead, and a second more; 24 hours old, and a second more | the time in the identifier | accepted; `operation_from_future`; accepted; `operation_expired` |
| A retry at exactly 24 h; one millisecond later | a change made when the identifier was fresh | the stored result; `operation_expired`, and the row may go |
| Admitted just before 24 h, the step just after | an injected clock | `operation_expired`, no second change |
| An identifier dated 4 minutes ahead | its row | kept until 24 hours after that time |
| The identifier's age and an unreachable project both wrong | one request | the age's refusal |
| Refused work, then the same again when allowed | a Viewer made Editor between | the change is made |
| Revoked, or removed from the project, then a repeat | a stored result | refused; the result is not shown |
| 30 February, no `Z`, 7 and 65 characters, missing | the field | `invalid_input`, `operationId` |
| A draft-change route declared without the field | a planted one | refused at load, and by the type checker |

## Files in scope

New `server/objects/tokenOperations.ts`; `shared/accessTokens.ts`, `shared/routes.ts`, `shared/testRoutes.ts`, `shared/refusal.ts`; `server/api/router.ts`, `server/api/testHandlers.ts`, `server/installation/Installation.ts`, `tokenJob.ts`; new `server-tests/token-operations.test.ts`, `server-tests/route-classes.test.ts`, `server-tests/gate-routes.test.ts` (the moved route), `server-tests/activity-secrets.test.ts` (two tables and their columns), `tests/route-class-build.test.mjs` and `tests/fixtures/`.

## Tasks & Acceptance

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Done:** every row passes; build 6's walk sends an identifier where its class needs one; a production build holds no test table. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-20)

- From build 6: this build adds its new refusals to the flow of `server-tests/token-secrets.test.ts` and the samples of any new route to `server-tests/token-routes.test.ts`, which does not compile without them. If it touches `shared/testRoutes.ts`, its header also mentions the server tests' production-routes project.

## Build record

Building on branch `claude/story-1-19-build-8-460bd1`, from `story/1.19` at `3621f19` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run. Read first the build records and the orchestrator's verdicts at the end of `4-what-ends-a-token.md` (the alarm job), `5-the-gate-accepts-a-token.md`, `6-every-route-with-both-tokens.md` and `7-the-limits.md`; D-7, D-13, D-14 and D-15 in `decisions.md`; the three `operation_*` rows of `wording.md`; and both `AGENTS.md` files.

How the building session reads the points the spec leaves open:

- **The shared rule** (`shared/accessTokens.ts`): one exported name for the field, `operationId`; one optional Zod field for its form, used by every draft-change route's input; one function that reads the time of a well-formed identifier; one function that judges its age at a given `now` in milliseconds and answers `ok`, `operation_from_future` or `operation_expired`. The time is a real calendar date and time (30 February, hour 24, minute 60 are refused), to the second, with the `Z`. Ahead: refused when `time - now > 300000`; old: refused when `now - time > 86400000`. A form that fails is `invalid_input` naming `operationId`, through the route's input check, with no entered value in the reply.
- **`declareRoute`**: the type refuses a `draftChange` declaration whose input has no key `operationId`, and the module-load check refuses it too, also when the key holds a schema other than the shared field (so the form cannot differ between routes). Every other class is unchanged and may not be required to carry it. The type case is a new fixture in `tests/fixtures/` with its own tsconfig, run by `tests/route-class-build.test.mjs` as the unclassified fixture is, with the error on the planted line alone.
- **The one place** for the field's presence is `handleApi`, after the input check and before the handler, for every `draftChange` route: a token's request without `operationId`, and a session's request with it, are `invalid_input` with `field: "operationId"`. This is D-7's step 10. No handler checks it. No age check is made in the Worker.
- **The test route's operation.** `testProjectChange` leaves `ADMIT_ROUTES`. Its handler calls a new operation of the test build only, with the gate input and the checked input, not marked idempotent. The operation: one await (the caller's identification and the request hash together); one reading of the deciding clock; then one `transactionSync` in which, for a request with an identifier, the age is judged first (step 11), then the gate decides (steps up to 13), then `TokenOperations.run` (step 14 and the stored result); for a session's request, the gate decides and the change is made, nothing stored in `access_token_operations`. The change writes one row of a table that exists only in the test build (created only when `TEST_ROUTES_ON`), holding the actor, so that changes can be counted after a restart; the reply is `{ actor }` as today. `testActors`, which three earlier test files read, becomes a reader of that table in order, so those files need not change for it. A token with no identifier, or a session with one, reaching the operation is `internal_error` (the router has refused it).
- **Order inside the step:** the age comes before the gate's second decision, as the spec says ("the operation calls first"). So a token that became unaccepted between `admitToken` and the step, with an identifier also too old, gets the age's refusal: a choice to check, reported.
- **`TokenOperations`** (`server/objects/tokenOperations.ts`) takes the object's SQL storage, creates `access_token_operations` (token id, operation id, request hash, result as JSON text, until in milliseconds; primary key the pair) with `CREATE TABLE IF NOT EXISTS`, and is the table's one writer. `checkAge(identifier, now)` throws the refusal; `run(tokenId, identifier, requestHash, now, work)`, inside the caller's `transactionSync`: the lookup; then deletion of rows whose `until` is earlier than `now` (never equal); then a stored row with the same hash answers its result and does not call `work`; another hash is `operation_reused`; else `work`, store, answer. `until` is the identifier's time plus 24 hours. A refusal thrown by `work` rolls back the step and nothing is stored. `prune(now)` deletes the same rows and is called by `TokenJob` at each run; the job's due time does not change for them (rows are bounded by a day of use and also go at the next `run`).
- **The request hash:** SHA-256, hex, of a canonical JSON of `[routeId, input]`, `operationId` taken out of the input, object keys sorted at every depth, arrays in their order. A function of its own, so that the class's tests can use it.
- **The token's id** for `run` is `Admitted.via.tokenId`.
- **Refusals:** `operation_from_future` (400), `operation_expired` (400), `operation_reused` (409) in `shared/refusal.ts`, with `wording.md`'s sentences exactly, and in any list or sweep of the codes that an earlier test keeps, each change reported.
- **Build 6's tests:** `token-routes.test.ts`'s sample for `testProjectChange` sends a fresh identifier for each request where a token sends it; a session's sample (if any) sends none. Its comparisons of "nothing written" and of what an accepted change writes take the two tables into account. `token-secrets.test.ts`'s flow gains the three new refusals (each with its own identifier), a repeat answered from the stored result, and searches their replies, headers included, the new table's every column and the console, as for the others. `activity-secrets.test.ts` classes the columns of `access_token_operations` and of the test table: none secret-bearing (no token, hash of a token, password, key or code is in them), a choice to check.
- **A production build holds no test table:** shown by a test in the production-routes project (an installation there has no such table in `sqlite_master`) and, if the build's output is already checked for test routes somewhere, by the same check.
- **`shared/testRoutes.ts`'s header** also mentions the production-routes project of `server-tests/vitest.config.mjs` (build 6's note 2).

Rules for this build: nothing made up as a password, code, key, token, hash or cookie is printed, also not by a failing check: compare with `includes` or a boolean, never with a matcher that prints the value, and never print a reply that may hold one. `refusalOf` is not used with a token. No Wrangler or Cloudflare call; no real email service. Commit and push nothing; in `_bmad-output/` change nothing; do not touch `site-studio/README.md`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`, nor any file of the main checkout, `sprint-status.yaml` or `deferred-work.md`. Start no subagent. Run every command in the foreground; if the tool moves one to the background, wait for it before the next step, and never run two test commands at once.

**Tests first, truly** (the product owner's explicit instruction): write the tests from the matrix and from the readings above, and run them BEFORE writing any product code of this build. A missing module may be stood in for by an empty one (for example a `TokenOperations` whose `run` always calls `work` and stores nothing, an age check that accepts everything, refusal codes with no use) so that the files load and type-check, but no finished rule may be in place at that first run. Record, for each new test, that it failed at the first run and why (its own rule, or only a missing function). Then write the product code and run them again. Where a test could fail only for a missing function rather than its own rule, afterwards break the finished rule, one at a time, see the test fail for that reason, restore it, and record it. Each matrix row has a test that names it. The order of refusals is tested pair by pair where this build adds a step: `invalid_input` (the field) before the age; the age before `project_not_found`; `access_changed` before `operation_reused`; the gate's refusals of a revoked or removed token before any stored result. Every earlier gate, session and origin test must pass, unchanged unless this file says otherwise; each change to an earlier test is reported with its reason. Correct every comment and file header the change makes untrue. A file outside "Files in scope" is changed only if it must be, and is reported with the reason. Report a contradiction or a gap instead of filling it; a question of security, access or visible wording that this file does not settle is not decided: build the rest and report the question. Keep the tests short and in the manner of `token-gate.test.ts`; comments in plain English, no names of real people. The implementer runs `npm run typecheck`, `npm test`, `npm run test:server` and `npm run build` and reports the exact counts; `smoke:selfhost` is the building session's.

### The stop and the hand-over (2026-12-21)

The first implementer subagent (Opus 5.5) was cut off by a usage limit before it ran any test, as its transcript shows. It left, uncommitted: `server-tests/token-operations.test.ts`, the additions to `route-classes.test.ts`, `token-helpers.ts` (`operationIdAt`) and `tests/route-class-build.test.mjs` with its fixture; and STAND-INS with no finished rule in `server/objects/tokenOperations.ts`, `shared/accessTokens.ts` and `Installation.ts` (marked STAND-IN), the refusals' texts in `shared/refusal.ts`, and the field in the test route's input. So no test has been seen to fail yet. A second implementer (Opus 5.6) goes on from there, in this order:

1. Read that work critically; correct or shorten it where it does not match this file. The names it chose stand: the operation `testChange`, `testChangeClock`, `TEST_CHANGES_TABLE`.
2. Write the tests still missing: `token-routes.test.ts`, `token-secrets.test.ts`, `activity-secrets.test.ts`, the production-routes project's check that there is no test table, and any matrix row or reading not yet covered.
3. Only then the first run, against the stand-ins, and its record for each new test. Then the product code; every STAND-IN mark goes. Then the breaks.

While working, run the files concerned only; `npm run test:server` whole once, at the end.

### Built 2026-12-21

By `bmad-build` (BMAD 6.12.4). `sprint-status.yaml` and `deferred-work.md` were not changed. No screen changed.

- **Who wrote what**, as each subagent's transcript records it: the first implementer (Opus 5.5, medium effort) wrote most of `token-operations.test.ts`, the first tests of `declareRoute`, the fixture, the refusals' texts and stand-ins, and was cut off. The second (Opus 5.6, xhigh) wrote all the product code, the access rules among it, and the other tests. The review fixes were made by a third (Sonnet 5.6, xhigh, with one turn recorded as Opus 5.6): one small change in `TokenOperations.run`, comments and tests. The three reviewers (Blind Hunter, Edge Case Hunter, Verification Gap) each ran on Opus 5.6 at xhigh, by the product owner's instruction of 2026-12-21, which replaces "medium". They read the code before the fixes, so no reviewer has read what Sonnet wrote; the building session read it.
- **Tests first** (the second implementer's record): no product rule was in place at the first run; the stand-ins had the names, the refusals' texts, an empty table, `testChange` wrongly marked idempotent and the test table in every build. For their own rule failed 24 of the 30 tests then in `token-operations.test.ts`, `declareRoute`'s test with its type case, the fixture's typecheck, the production-routes check, and the changed cases of `token-secrets`, `token-routes` and `gate.test.ts`.
- **Passed at the first run, shown by a break of the finished rule:** a refusal inside work (answered, not thrown); refused work, then allowed (the identifier marked used before the gate); revoked or removed, then a repeat (the stored result before the gate); no age check in the Worker (one added); step 9 before 10 (the field asked before admission); the refusals' texts; the field on draft changes alone; the column classes; the lists of operations. "A result that cannot be stored" was written after the code and fails without `transactionSync`.
- **Further breaks, each caught and restored:** form and both bounds of the age; deletion at the time itself, or none; kept from now; the token left out of the lookup; keys unsorted, the identifier in the hash, the route out of it; the age after the gate; a second clock reading; a token without the field let through; the job deleting nothing, not isolated, not trying again; another schema accepted. Unsorted keys are caught by the class's own test alone: at the route the schema already orders them.
- **From the review:** the test of equal first and repeated answers failed before the fix; the two type cases, the use of a session and the second clock reading were each shown by a break.
- **Matrix:** each row has a test of its name in `token-operations.test.ts`; the planted declaration in `route-classes.test.ts` and `tests/route-class-build.test.mjs`. Criteria 15 to 18: the same file. No test table in a production build: `token-routes.test.ts`, "The list walked", in the production-routes project; the built Worker holds no `test_changes` either (searched by hand).
- **Outside the files in scope:** `token-routes.test.ts`, `token-secrets.test.ts` and `token-helpers.ts`, as asked; `token-gate.test.ts`, whose token changes now need an identifier; `gate.test.ts`, which pinned the old `ADMIT_ROUTES`; `account-store`, `setup-store` and `signin-store` tests and `two-step-fixtures.ts`, which list or run every operation of the object.
- **Earlier tests changed:** `token-gate`, `token-routes`: a fresh identifier with each token's change, `testChange` counted in place of `admit`, a stored result beside each change; `token-gate` also gained the use check. `gate-routes`: two call counts name `testChange`. `gate.test.ts`: the change goes through `testChange`. `route-classes`: a draft change carries the field, in the accepted case and the two about the project field. `token-secrets`: the three refusals, a repeat, a bare token as the identifier. `activity-secrets`: the two tables. The store sweeps: the new operation.
- **Choices to check:** the age is judged before the step's own decision, as the spec says, so a token revoked between the two decisions, with an identifier also too old, gets `operation_expired`; an index on `until`, not in the spec; the three codes are not in the sweep of gate codes, since the gate raises none of them; the first answer is the stored form, as a repeat is; a failed deletion of results logs the job's existing event; the columns of `access_token_operations` are classed as not secret-bearing, subject to question 1.

**Checks** in `site-studio/`, run by the building session on the final code (Windows): `npm run typecheck` clean; `npm test` 1,504 passed; `npm run build` passed; `npm run smoke:selfhost` passed. The server tests, whole, with six workers (`--maxWorkers=6`): 112 files, 2,424 passed, 6 skipped (the gate-table tests in the production-routes project); no token-shaped value in any log. With the default workers they were **not** green on the final code: four tests failed in a run beside the build and the smoke test, one in a run alone, and one in a run in two halves, each time others, and all in setting up or waiting for the tests' local email stand-in (`email-invitation-and-notice`, `email-job`, `email-smtp-send`, `email-forgot`, `two-step-store`). Those five files passed twice on their own, and this build changes none of them. The second implementer's default run, before the review fixes, was green.

**Not shown:** Linux and CI; Cloudflare; the browser files, since no page changed; an agent's change on a self-hosted server; a restart beyond `evictDurableObject`. The fixes after the review had no second review.

## Review Triage Log

B: Blind Hunter (B1 to B14), E: Edge Case Hunter (E1 to E7), V: Verification Gap (V1, V2, and its other finding V3), each in its own order. All 24 findings.

| Finding | Verdict | What was done |
|---|---|---|
| B1, V3: the characters after the dot may be a whole access token, which would then stand in clear in `operation_id` for a day or longer | medium | Not changed: the form is ruled (D-13) and the remedy is a question of security the spec does not settle. Question 1. The comments that said it could not be were corrected |
| B2, E7: `operation_expired` says "Nothing was changed", though an earlier request with that identifier may have made the change; an agent may then make it again | medium | Not changed: the sentence is `wording.md`'s, approved. Question 2 |
| B3, E3, E4: a release that changes a route's input or reply schema between a change and its repeat makes the repeat `operation_reused` or an internal error | low | Not reachable today: no real route changes a draft. A comment says it. Note 1, for story 2.1 |
| B4: results are kept longer than a day where no change follows; a project's store will have no job | low | Fixed as to the comments, which claimed less. The spec rules when a row goes. Note 1 |
| B5, E6: no limit on the number or size of results; old ones deleted in one statement in the next change's step | low | Rejected: 300 requests a minute for a token bound it, and the statement uses an index. Note 1 |
| B6: the first answer is the live result, a repeat its JSON form | low | Fixed: both are the stored form, with a test |
| B7: a failed deletion of results is logged as `access_token_row_failed` | low | Rejected: the line is one an operator reads beside the job's other one; a name of its own adds a parameter for a fault only a failing storage makes |
| B8: a test's comment has the time wrong, and the step's clock is set before the request, not during it | low | Fixed: the comment. The test holds: the first decision uses the real clock, at which the identifier is under 24 hours old, the step the injected one |
| B9: `testChangeClock` exists in a production build | low | Fixed: the comment. Nothing reads it there |
| B10: the test of one await and one clock reading reads the source, and would pass a second `Date.now()` | low | Fixed: `Date.now(` is refused there too. The rest stays, as earlier builds test the same rule |
| B11: a copied test of the fixtures adds nothing | low | Fixed: deleted |
| B12: the age's refusals carry no field and no server time | low | Rejected: the approved sentences name `operationId`; a time in the reply would be new wording |
| B13: the type's message names the shared field, though the type asks for the key alone | low | Rejected: the message says what to write; the check at load refuses any other schema, tested |
| B14: a header line not rewrapped | low | Fixed |
| E1: after a failed deletion of results, an operation that sets the job's time moves the retry | low | Not changed but for the comment: the next change with a token deletes them, and no accepted identifier loses its result |
| E2: a clock ahead deletes results, then is set back: an identifier is accepted again without its result | low | Rejected: accepted limit 5, the machine's clock |
| E5: a `Date` or `Map` in the checked input would hash as an empty object | low | Not reachable today. A comment says it. Note 1 |
| V1: two type checks of a draft change's project field now pass for want of `operationId` instead | medium | Fixed: both carry the field, so that the project field is their only fault |
| V2: no test that a session's change refused for the field is no use of the session | low | Fixed: a check in `token-gate.test.ts` |

**Questions for the product owner:**

1. **Security.** An agent could write its own access token as the random part of an identifier: the form allows it, and a language model may write this field. The token would then stand in clear in the installation's storage for a day or longer. Should such an identifier be refused as `invalid_input`? Recommended: yes, whenever the part after the dot contains `ssat_`. It adds no text and no value. The other way, storing a hash of the identifier, would also hide it, but accept it.
2. **Wording.** `operation_expired` ends "Nothing was changed." If the agent's first request made the change and only its answer was lost, a retry a day later reads as if the change never happened, and the agent may make it again. Recommended: end it, for this code alone, with "This request changed nothing, but an earlier one with the same operationId may have been applied."

**Notes for the orchestrator:**

1. Story 2.1, with its line in `deferred-intake.md`: a project's store has no tokens' job, so its last results stay until the next change with a token; a release that changes a draft route's input or reply schema breaks repeats across it; inputs and results must be values JSON carries; results have no size limit and old ones are deleted in one statement.
2. The email tests' stand-in does not answer in time on this machine under the default number of workers. It is not this build's, but later builds will meet it.
3. If question 1 is answered yes, `token-secrets.test.ts` needs the case of a time followed by a token, and the two comments that call it open change (`tokenOperations.ts`, `activity-secrets.test.ts`).

## The orchestrator's verdicts (2026-12-21)

Merged into `story/1.19` from `cdf78cd`; the merged tree equals the session's. Read: the report, `tokenOperations.ts` in full, and the changes to `Installation.ts`, `tokenJob.ts`, `router.ts`, `testHandlers.ts` and the four shared files. The tests were taken from the report, not read line by line.

- **Models.** The first tests were written on Opus 5.5 at medium effort and the product code on Opus 5.6 at extra high, not on Sonnet 5.6: the product owner's change of models arrived while the build ran. Accepted. The review fixes (Sonnet 5.6) had no second review; the whole-story review reads them.
- **Tests first.** Kept, by the implementers' records. Accepted.
- **Choices to check.** All accepted: the age judged before the step's decision (a token revoked between the router's decision and the step, with an identifier also too old, gets `operation_expired`: both refuse and neither tells more than the token's holder knows); the index on `until`; the three codes outside the sweep of gate codes; the first answer in the stored form; a failed deletion of results logged as the job's existing event.
- **Question 1 (a token written into the identifier).** Open with the product owner: security.
- **Question 2 (the last sentence of `operation_expired`).** Open with the product owner: approved wording.
- **Note 1.** For story 2.1, to be entered in `deferred-work.md` when story 1.19 is done: a project's store has no tokens' job, so its last results wait for the next change with a token; a release that changes a draft route's input or reply schema breaks a repeat across it; inputs and results must be values JSON carries; results have no size limit.
- **Note 2 (the email tests under the default number of workers).** See the line added below.
- **Note 3.** Follows question 1.
- **Notes 4 and 5.** Accepted. Jira is the orchestrator's.
- **Findings rejected or not changed (B5, B7, B12, B13, E1, E2).** Accepted as the session answered them.
- **Note 2, checked by the orchestrator (2026-12-21).** One whole run of `npm run test:server` on `cdf78cd` with the default number of workers, while other sessions' processes were running on the machine: 2,419 passed, 5 failed, 6 skipped. The five were time-outs and one refused test message, in `email-forgot`, `email-job`, `invitation-page-text` and `two-step-page-text`, none of them changed by this build. Those four files then passed on their own (126 tests). Taken as the machine's load, not shown to be: the whole suite at the default number has not passed locally on this build's code. CI's run on the pull request decides it. Later builds run the whole server tests at the default number first and say which number passed.