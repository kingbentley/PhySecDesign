---
title: 'Story 1.19, spec 8: Operation identifiers'
type: 'feature'
created: '2026-12-19'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2eb16e5'
story_key: '1-19-personal-access-tokens-for-agents'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/wording.md'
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

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Done:** every row passes; build 6's walk sends an identifier where its class needs one; a production build holds no test table. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-20)

- From build 6: this build adds its new refusals to the flow of `server-tests/token-secrets.test.ts` and the samples of any new route to `server-tests/token-routes.test.ts`, which does not compile without them. If it touches `shared/testRoutes.ts`, its header also mentions the server tests' production-routes project.
