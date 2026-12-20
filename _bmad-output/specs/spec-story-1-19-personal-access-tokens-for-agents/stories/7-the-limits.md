---
title: 'Story 1.19, spec 7: The limits'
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

> **Touches the gate. Build with an Opus implementer (D-1). Owns criteria 44, 45, 47, 48.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: builds 1 and 6.

## Intent

**Problem:** A token can be used, or guessed at, without limit.

**Approach:** One small class of sliding minutes, asked by `admitToken`. Builds to D-7 (steps 5 and 6) and D-10.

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
- `TokenRates` keeps times in memory only: for each token, and for each address. A person's sum is over their tokens, ended ones of the last minute included. The clock is injected.
- In `admitToken`: an unknown token counts for its address, and the twenty-first within a minute is `too_many_requests` in place of `token_not_accepted`. A valid token is found first and never looks at the address. Then the token's 300 and the person's 600; a request over either is not added.
- `retryAfterSeconds` is the whole seconds, rounded up and at least 1, until the count falls below the limit that refused.
- A request refused later (a person is needed, wrong input) has been counted. One refused before step 6 of D-7 has not.
- At most 10,000 addresses; the one seen longest ago goes. An empty list is removed. Times ahead of the clock are dropped.
- Nothing is written to storage. A function with a number of calls is left for Epic 11's tool calls only if it costs nothing now; otherwise nothing is prepared.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Any other value than the ruled ones.

**Never:**
- Keep a count in the Worker and rely on it.
- Log an address, a token's id or a count.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| 300 in a minute, then one | one token | 200s, then 429 with `Retry-After`; after that wait it works |
| 150 in the last second of one minute and 151 in the first of the next | one token | the last is refused |
| 600 over three tokens, then one on each | one person | 429 for each; another person's token works |
| Revoke a busy token and go on with another | one person | its requests still count for the person |
| Requests answered `needs_a_person`, `two_step_setup_required` and `invalid_input` | 300, then a good one | 429 |
| 20 unknown from one address; the 21st; a valid token from there; an unknown from elsewhere | a minute | 401; 429; works; 401 |
| The address not known | the same | one shared count; valid tokens work |
| 10,001 addresses | one refused each | the oldest is forgotten; memory stays bounded |
| Agent access off | 25 unknown | 403 each; none counted |
| The object restarts; the clock steps back | counts near the limit | start again; no request is held for longer than a minute |
| A session beside all this | any number | never counted |

## Files in scope

New `server/installation/tokenRates.ts`, `server/installation/gate.ts`, `Installation.ts`, `shared/refusal.ts`; new `server-tests/token-rates.test.ts`.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Done:** every row passes; build 6's walk still passes, with its requests spread over enough tokens and people rather than a raised limit. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-19)

From build 1, see decisions.md, "Rulings made during the builds". In scope for this build, each with a test first:

- One log line when the server runs self-hosted without the `TRUSTED_PROXIES` line; no address in it. Self-hosting is known there by the runtime's `clientIp`.
- An IPv4-mapped address is stored and shown as plain IPv4 (`canonicalAddress` in `server/api/clientAddress.ts`).
- `clientAddressKey`'s `env` becomes required; the earlier test's three lines change with it.

## Added by rulings during the builds (2026-12-20)

From build 5, see `decisions.md`, "Rulings made during the builds". In scope for this build, with tests first:

- `hasTokenInQuery` in `server/index.ts` (D-12) also refuses `token_in_address` when a query name or value, decoded once, starts as a token after leading white space, or after `Bearer` in any letter case and white space. Tests beside the matrix row's in `server-tests/token-gate.test.ts`.
- From build 5's note 5: `admitToken` in the object already gets the address key; the gate's method does not take it yet. The limits for a token and a person go between `token_not_accepted` and `two_step_setup_required`, in `admitToken` alone, though both decisions share `tokenDecision`.
- From build 6: this build adds its new refusals to the flow of `server-tests/token-secrets.test.ts` and the samples of any new route to `server-tests/token-routes.test.ts`, which does not compile without them. If it touches `shared/testRoutes.ts`, its header also mentions the server tests' production-routes project.
