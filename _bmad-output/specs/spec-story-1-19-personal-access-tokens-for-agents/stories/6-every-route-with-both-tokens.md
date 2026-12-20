---
title: 'Story 1.19, spec 6: Every route, with both kinds of token'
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

> **Touches access rules and secrets (tests, and fixes they call for). Build with an Opus implementer (D-1). Owns criteria 12, 13, 14, 35, 36, 41, 53.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 5.

## Intent

**Problem:** Five stories left their routes untested with tokens, and a new secret column could reach the log unnoticed.

**Approach:** Tests that walk the declared routes, so a later route cannot be forgotten, and a search that knows every column. Product code changes only for a fault they find.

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
- `token-routes.test.ts` walks `SERVED_ROUTE_LIST`. Each route has a sample input in one table, typed by route id, so a new route without one does not compile. For each gated route, both kinds of token, of an Editor, a Viewer, a non-member and an administrator: the answer its class gives. Person-only and administrator-only: `needs_a_person`, the handler never called and nothing written, seen from the object's calls and the tables' contents.
- An administrator's token on the administrator's own account, for each route of stories 1.10 and 1.11.
- `settingsEmail` is called with no password or key in its sample input.
- Every public route: the same answer with and without a token, valid or not; the two recovery routes, `passwordForgot` and `session` named. A signed-in browser's session read with a bearer header beside its cookie answers signed in.
- The reviewer-link and update-secret test routes refuse both kinds. They refuse everything today: the dated line of `deferred-intake.md` says who adds the check.
- The gate's tables of stories 1.8 and 1.9 (`gate.test.ts`, `gate-routes.test.ts`) are run again for both kinds of token.
- `activity-secrets.test.ts` classifies columns: each table's `PRAGMA table_info` is compared with an expected list, so a new column fails until it is classed. `access_tokens.token_hash` and the ticket table's secret columns are secret-bearing.
- `token-secrets.test.ts`: makes a token, uses it on both read routes and the draft-change test route, gets it refused in each way, sends it in an address, revokes it; then searches every column of every table, every log line the server wrote and the Activity export for it. A failure names the place, never the value.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Any fault whose repair changes a rule of build 5.

**Never:**
- Print a token, a hash or a reply that may hold one when a test fails.
- Except a route from the walk without its reason beside it.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Every gated route x both kinds x four owners | the sample input | as its class says |
| A route with no sample | a planted declaration | does not compile, or the walk fails |
| `projectCreate` with each kind | an owner who may create | `needs_a_person`, no project |
| A planted new column; a planted token in a log entry | the search | fails, naming table and column |
| A build without test routes | the production list | the same walk without them |

## Files in scope

New `server-tests/token-routes.test.ts`, new `server-tests/token-secrets.test.ts`, `server-tests/activity-secrets.test.ts`, shared helpers in `server-tests/`; product files only for a fault found, each named in the build record.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`.

**Done:** every row passes; each deferred row marked build 6 in `deferred-intake.md` has its test named in the record. Each change to an earlier test is listed in the build record with its reason.
