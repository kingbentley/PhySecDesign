---
ticket: 7
title: 'Story 1.19, spec 7: The limits'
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

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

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

## Build record

Building on branch `claude/story-1-19-build-7-604873`, from `story/1.19` at `98dcd2e` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run. Read first the build records and the orchestrator's verdicts at the end of `1-the-clients-address.md`, `5-the-gate-accepts-a-token.md` and `6-every-route-with-both-tokens.md`, D-7, D-10, D-11 and D-12 in `decisions.md` with its "Rulings made during the builds", the row of `too_many_requests` in `wording.md`, and both `AGENTS.md` files.

How the building session reads the points the spec leaves open:

- **Where the limits sit.** `tokenDecision` is split in two: the steps up to and including `token_not_accepted` (agent access, then the token and its owner), and the steps after (two-step set-up, class, read-only). `admitToken` runs the first part, then asks `TokenRates`, then the second part; `decideToken` runs both parts and never asks `TokenRates`, so a request is counted once, in `admitToken`. The Installation passes the address key, which `admitTokenInput` already parses, on to the gate's `admitToken`; `server/api/gate.ts` already sends it.
- **The address count.** Only `token_not_accepted` asks it: unknown, malformed (hash null), expired, revoked, or an owner who is not active. If the address already has 20 times in the sliding minute, the refusal is `too_many_requests` and nothing is added; otherwise the time is added and the refusal stays `token_not_accepted`. `agent_access_off` is decided before and counts nowhere. A valid token never reads or writes the address count. Requests whose address is not known share the key `clientAddressKey` already gives them (`UNKNOWN_ADDRESS`).
- **The token's and the person's counts.** After the token is found: if the token has 300 times in the minute, or the person's tokens together 600, the request is `too_many_requests` and is not added; else its time is added to the token's list, and so to the person's sum. The token's limit is asked first, and its wait is the one given when it refuses. The person's sum is over every token of theirs with a time in the minute, ended ones included, so `TokenRates` keeps which person each token belongs to for as long as the token has a time there. A session's request never reaches `TokenRates`.
- **The minute.** A time counts while it is less than 60 seconds old: a time `t` counts at `now` when `now - 60000 < t <= now`. A time greater than `now` (the clock stepped back) is dropped when its list is next read. A list left empty is removed, with its token's person entry. Expired times are dropped when their list is read; the build may also sweep, but nothing grows without bound.
- **`retryAfterSeconds`** is `ceil((oldest counted time + 60000 - now) / 1000)`, at least 1, for the list that refused (the token's, the person's or the address's); it is carried by `OperationRefusal`'s third argument, so the reply has `Retry-After` and the body `retryAfterSeconds` as other waits do. The address's refusal carries it too.
- **The 10,000 addresses.** The address list is a `Map` in insertion order; a key read or written moves to the end; when a 10,001st key would be added, the first key goes. "Seen longest ago" is the address whose last request is the oldest.
- **The clock** is injected into `TokenRates` (the gate passes the same `at` it already has); `TokenRates` reads no clock of its own. Its state lives only in the object's memory: a restart starts it empty. Nothing is written to storage.
- **Epic 11's tool calls:** no function with a number of calls is prepared; one request is one time.
- **The refusal** `too_many_requests`, 429, with `wording.md`'s sentence, is added to `shared/refusal.ts` and to the sweeps that list the codes (`tests/access-checks.test.mjs` and any list an earlier test keeps), each change reported. Nothing is logged for a limit: no address, token id or count.
- **The log line self-hosted without `TRUSTED_PROXIES`.** In `clientAddress`, when `env` has no `TRUSTED_PROXIES` and the request has a string `request.cf.clientIp` (the self-hosted runtime's sign), the server logs once per isolate one JSON line, `{"event":"trusted_proxies_missing"}`, with no address and nothing of the request, and goes on as today (the line's presence still decides). A test can reset the once-flag through an exported function used only by tests, or the test shows the line once over two requests.
- **`canonicalAddress`** writes an IPv4-mapped IPv6 address (`::ffff:a.b.c.d`, in any form `ipv6Groups` reads) as plain IPv4 `a.b.c.d`. Its comment changes with it. `addressKey` already counts it as IPv4.
- **`clientAddressKey(request, env)`**: `env` is required; the three lines of `client-address.test.ts` that call it without one pass `{}`, and the source check's comment is corrected.
- **`hasTokenInQuery`** refuses a query name or value, decoded once by `URLSearchParams`, that matches `^\s*(?:bearer\s+)?ssat_` where `bearer` is in any letter case and `\s` is JavaScript's white space, and `ssat_` is exactly the prefix (as today). `Bearer` with no white space after it before `ssat_` is not refused. Tests in `server-tests/token-gate.test.ts`, beside the matrix row's.
- **Build 6's tests.** `token-routes.test.ts`'s walk must pass under the limits with its requests spread over enough tokens and people (more tokens or owners per walk, or a fresh installation where the walk already makes one), never with a raised or switched-off limit. `token-secrets.test.ts` gains in its flow the three new refusals (a token over 300, a person over 600, an address over 20 unknown) and searches their replies, headers included, and the console lines, as for the others. No new route is added, so `token-routes.test.ts` needs no new sample; if `shared/testRoutes.ts` is touched, its header also mentions the server tests' production-routes project.

Rules for this build: nothing made up as a password, code, key, token, hash or cookie is printed, also not by a failing check: compare with `includes` or a boolean, never with a matcher that prints the value, and never print a reply that may hold one. `refusalOf` is not used with a token. No address is logged, also not in a test's output beyond made-up documentation addresses (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24, 2001:db8::/32). No Wrangler or Cloudflare call; no real email service. Commit and push nothing; in `_bmad-output/` change nothing; do not touch `site-studio/README.md`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`, nor any file of the main checkout, `sprint-status.yaml` or `deferred-work.md`. Start no subagent. Run every command in the foreground; if the tool moves one to the background, wait for it before the next step, and never run two test commands at once.

**Tests first, truly** (the product owner's explicit instruction; build 5 did not do this): write the tests from the matrix and from each added ruling, and run them BEFORE writing any product code of this build. A missing module may be stood in for by an empty one (for example a `TokenRates` that counts nothing and refuses nothing, a `too_many_requests` code with no use) so that the files load and type-check, but no finished rule may be in place at that first run. Record, for each new test, that it failed at the first run and why (its own rule, or only a missing function). Then write the product code and run them again. Where a test could fail only for a missing function rather than its own rule, afterwards break the finished rule, one at a time, see the test fail for that reason, restore it, and record it. Each matrix row and each added ruling has a test that names it. The order of refusals is tested pair by pair where this build adds a step: `agent_access_off` before the address count, `token_not_accepted`'s count before anything about the route, the limits before `two_step_setup_required`, `needs_a_person` and `token_read_only`. Every earlier gate, session and origin test must pass, unchanged unless the spec says otherwise; each change to an earlier test is reported with its reason. Correct every comment and file header the change makes untrue. A file outside "Files in scope" is changed only if it must be, and is reported with the reason. Report a contradiction or a gap instead of filling it; a question of security, access or visible wording that this file does not settle is not decided: build the rest and report the question. Keep the tests short and in the manner of `token-gate.test.ts`; comments in plain English, no names of real people. The implementer runs `npm run typecheck`, `npm test`, `npm run test:server` and `npm run build` and reports the exact counts; `smoke:selfhost` and `smoke:selfhost-address` are the building session's.

### Built 2026-12-20

By `bmad-build` (BMAD 6.12.4). Tests, code and review fixes by one implementer subagent on `opus`; the three reviewers (Blind Hunter, Edge Case Hunter, Verification Gap) each started on `opus` at medium effort, as asked. `sprint-status.yaml` and `deferred-work.md` were not changed. No screen changed.

- **Tests first** (the implementer's record): the tests were written and run before any product code of this build, against stand-ins only: a `TokenRates` that counts nothing, the new code with its text, an `admitToken` that ignored the address, a reset of the log line that did nothing, and `env` still optional (the type check failed on the unused `@ts-expect-error`). 28 new or changed tests failed for their own rule: every matrix, order and counting test of `token-rates.test.ts`; the log line, the mapped address and the required `env`; the two expectations of `session-store.test.ts`; the query value after white space or `Bearer`; the flow of `token-secrets.test.ts`. Two passed at once: the wording test (the stand-in already carried the text) and the guard that `Bearer` with no white space is not refused (it can fail only if the rule over-reaches). Then the code was written, and the finished rules broken one at a time and restored, each caught: in `TokenRates` a person's sum of the token alone, a refused request added, a time a minute old still counting, times ahead of the clock kept, an address not moved to the end when read, no address pushed out, the wait rounded down; in the gate the limits after the route's class, the second decision counting too, a malformed token counted before agent access, a valid token counted by its address, no wait carried, last use written on a limit, a count logged on a limit, the token's hash in a 429 reply (found by the secret search); in `clientAddress.ts` the line written every time, written with `TRUSTED_PROXIES` present, and every IPv6 address holding an IPv4 one shown as IPv4; in `server/index.ts` `Bearer` without white space, `Bearer` in one letter case only, only spaces before the prefix; the sweep of `access-checks.test.mjs` without the new code. The break "last use written on a limit" was first not caught, since last use is written at most once a minute; the test "A request refused for a limit is no use" was added after the code (it passed at once) and then caught it. From the review: the shared count of one /64 and of the mapped form was written after the code.
- **Files:** new `server/installation/tokenRates.ts` and `server-tests/token-rates.test.ts`. Changed: `server/installation/gate.ts` (`tokenDecision` split into `foundToken` and `tokenAllowed`; the limits in `admitToken` alone), `Installation.ts` (a `TokenRates` for the gate, the address passed on), `shared/refusal.ts` (`too_many_requests`), `server/api/clientAddress.ts` (the log line, the mapped address, `env` required), `server/index.ts` (`hasTokenInQuery`), `server/api/gate.ts` (one comment). Outside the files in scope: `tests/access-checks.test.mjs`, whose sweep must know the new gate code; `server-tests/session-store.test.ts`, two expectations of the mapped form that the ruling changes.
- **Earlier tests changed:** `token-gate.test.ts`: the `admits` helper passes an address (the method takes one now), with a comment that its 20 apply; the order test's comment on step 6; two tests added beside the query row. `client-address.test.ts`: the three calls without `env` pass `{}`; the source check's comment; tests added. `session-store.test.ts`: `::ffff:c000:207` and `::ffff:c000:201` become `192.0.2.7` and `192.0.2.1`, by the ruling. `token-secrets.test.ts`: its flow gains the three new refusals, each with tokens or an address of its own, searched like the others and revoked at the end. `access-checks.test.mjs`: the new code in the pattern, header and planted-refusal loop. `token-routes.test.ts` is unchanged and passes in both projects under the limits: each walk already makes a new token and no person passes 600 in a minute, so no limit was raised or switched off.
- **Matrix:** each row has a test of its name in `token-rates.test.ts` "The matrix"; the 10,001-address row on `TokenRates` itself. The order pair by pair: "The order of refusals (D-7), where this build adds a step". Added rulings: `client-address.test.ts` (the log line, the mapped address, `env`), `token-gate.test.ts` "Query string" (the two new tests), the flow of `token-secrets.test.ts`. Criteria 44, 45, 47 and 48: `token-rates.test.ts`.
- **Choices to check:** the log line is `console.error` with `{"event":"trusted_proxies_missing"}`, once per isolate, like `trusted_proxy_unreadable`. When both the token's and the person's limit refuse, the token's wait is given. Two exports serve tests only: `TokenRates.sizes()` and `resetTrustedProxiesNotice()`.

**Checks** in `site-studio/`, run by the building session on the final tree (Windows): `npm run typecheck` clean; `npm test` 1,503 passed; `npm run test:server` 111 files, 2,388 passed and 6 skipped (the gate-table tests in the production-routes project); the log holds no token-shaped value; `npm run build` passed; `npm run smoke:selfhost` passed; `npm run smoke:selfhost-address` passed (no secret in the output of 4 processes).

**Not shown:** Linux and CI; Cloudflare (build 13, with 360 reads at once); a real self-hosted run of the new log line, since the delivered configuration has the `TRUSTED_PROXIES` line; whether Miniflare under `wrangler dev` gives `cf.clientIp` (if so, the browser tests' server logs the line once); a real restart beyond `evictDurableObject`. The fixes after the review had no second review.

## Review Triage Log

B: Blind Hunter (B1 to B13, in its order), E: Edge Case Hunter (E1 to E5), V: Verification Gap. Each reviewer ran on `opus` at medium effort. V reported no gap. All 18 findings.

| Finding | Verdict | What was done |
|---|---|---|
| B6: `admitToken`'s comment says a request "admitted here" counts when refused for two-step set-up, though that refusal is inside `admitToken` | low | Fixed: the comment says counted once past the limits, whatever is answered after; last use only when admitted |
| B2: no test that two addresses of one /64, or an IPv4 address and its mapped form, share one count through the router | low | Fixed: one test |
| B10: the 10,001-address test uses addresses outside the documentation ranges | low | Fixed |
| B4: the test that `env` is required checks an accidental `TypeError` | low | Fixed: the type is the guard; the runtime assertion dropped |
| B8: the prefix is put into a `RegExp` unescaped | low | Fixed: escaped |
| B11: `token-gate.test.ts`'s `admits` sends every decision from one address | low | Fixed: a comment names the limit |
| B13: an orphaned line in `access-checks.test.mjs`'s header | low | Fixed: rewrapped |
| B7, E1: a query value with a whole pasted header (`Authorization: Bearer ssat_…`), a quote before the token, or the token after other text is not refused as a token in the address | low | Not changed: beyond the ruling of 2026-12-20 (white space, `Bearer`), and a question of security the spec does not settle. Cloudflare's log leaves query strings out (`redact_query_string`, build 13 checks it). Question 1 |
| E2, E5: a valid token from an address at its 20 is still admitted, and a wrong guess still costs a lookup | false | D-10 (a) rules it: "A valid token is found first, so it is never held up by an address". A token holds 32 random bytes (criterion 43), so a guess cannot succeed; the address limit slows guessing in replies, not in lookups, as ruled |
| B1, E3: an attacker with 10,000 addresses (or /64s) can push a blocked address out; nothing caps tokens not accepted for the whole installation | low | Not changed: D-10 rules 10,000 addresses, the one seen longest ago going first; such an attacker already has 200,000 guesses a minute. A ceiling for the installation would be a new value (Ask First). Question 2 |
| B3: requests with no known address share one count, so one client's guesses turn another's 401 into 429 | false | D-10 (a) rules one shared count and why; valid tokens are unaffected (tested) |
| B5, E4: session rows stored before this build keep the hex mapped form, so one client can show in two forms | low | Rejected: only a self-hosted dual-stack server stored that form, and nothing of the story is released; fixing it means rewriting on read |
| B9: the self-hosted log line is tested through `clientAddress` alone, not `handleRequest`, and does not name the setting | low | Rejected: every address of the server goes through `clientAddress` (the source check); the event's name names the setting, and the README (build 14) says what to add |
| B12: criterion 46 is not claimed | false | Build 3 owns it (`acceptance-trace.md`) |

**Questions for the product owner:**

1. A query value that holds a whole pasted header (`Authorization: Bearer ssat_…`), a token in quotes, or a token after other text is not refused as a token in the address. Should it be? Recommended no: D-12 and the ruling of 2026-12-20 name the start of the value, Cloudflare's log leaves query strings out, and each wider pattern risks refusing harmless values.
2. Should there be one ceiling for tokens not accepted across the whole installation, besides the 20 per address? Recommended no for this story: guessing a token cannot succeed, and a new value is Ask First.

**Notes for the orchestrator:**

1. Build 13's run on Cloudflare is the first to show the limits on the real platform (360 reads at once over six connections: 300 accepted, 60 refused with `Retry-After`).
2. `shared/testRoutes.ts` was not touched, so build 6's note 2 (its header and the production-routes project) stays open for build 8 or `deferred-work.md`.
3. If `wrangler dev` gives `cf.clientIp`, the browser tests' server logs `trusted_proxies_missing` once; harmless, but build 14's README might mention the line.

## The orchestrator's verdicts (2026-12-20)

Checked: the report; `server/installation/tokenRates.ts` read in full; the diffs of `server/installation/gate.ts`, `server/api/gate.ts`, `server/api/clientAddress.ts`, `server/index.ts` and `shared/refusal.ts` read in full; `Installation.ts` and the tests by the report. The checks were the building session's, on the tree that was merged; they were not run again. Accepted. The two files changed outside the scope are tests: accepted.

- **Question 1** (a query value with a whole pasted header, a token in quotes, or a token after other text is not refused as a token in the address): put to the product owner, since it is security; recommended no: the start of the value is ruled, Cloudflare's log is set to leave query strings out, and a wider pattern would refuse harmless values.
- **Question 2** (no ceiling on tokens not accepted across the whole installation): put to the product owner; recommended no for this story, as an accepted limit: a guess cannot succeed against 256 random bits, and the limit for each address is what CG-14 rules.
- The choices the report asks to check: the limits in `admitToken` alone, between `foundToken` and `tokenAllowed`; a time counts while less than 60 seconds old and times ahead of the clock are dropped; the token's wait is given when both limits would refuse; the log line `trusted_proxies_missing`, once for each isolate, by `console.error`; two exports for tests only. Accepted.
- The refusal's sentence, "Too many requests with access tokens. Wait before trying again.", was checked against `wording.md` by a test of the build, by the report.
- Tests first: kept. 28 tests failed for their own rule before any product code; two passed at once, each explained; 26 breaks afterwards were each caught; two tests were written after the code.
- Note 1: build 13 is the first to show the limits on Cloudflare; its spec already asks for it. Note 2: build 6's note on `shared/testRoutes.ts` stays for build 8 or `deferred-work.md`. Note 3 (the browser tests' server may log `trusted_proxies_missing` once): build 14's README says what the line means and what to add. Note 4: no action; D-10 rules it.
- Review findings rejected or left (B1, B3, B5, B9, B12, E2 to E5): accepted as answered. B5 (session rows stored before this build keep the mapped form) can only be so on a developer's own self-hosted installation of an unreleased story.
- Not shown, carried to the evidence build and build 13: Linux and CI; Cloudflare; the new log line in a real self-hosted run; a real restart of the object. The fixes after the review had no second review.
