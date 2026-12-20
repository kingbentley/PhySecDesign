---
title: 'Story 1.19, spec 5: The gate accepts a token'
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

> **Touches the access gate and secrets: the story's most sensitive build. Build with an Opus implementer (D-1). Owns criteria 5, 6, 7, 8, 9, 10, 11, 19, 24, 25, 26, 27, 28, 31, 32, 33, 34, 55.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 4b.

## Intent

**Problem:** Tokens exist but open nothing.

**Approach:** The router recognises a token request, asks the object's new `admitToken`, then runs the route with the token's hash in the gate input; the gate decides again in the work's own step. Builds to D-4, D-6 to D-9, D-12.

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
- Router, in D-7's order. The check of the query string is in `server/index.ts`, before anything under `/api`, `/mcp` or `/.well-known` is answered, on decoded names and values. Then route, method and class as today. A public route goes on as today and nothing reads its token.
- A gated route with `Authorization: Bearer` (D-8): a session-named cookie beside a value that starts with `ssat_` is `session_and_token`; beside any other value the header is ignored and the request is a session's, origin rule and all. Otherwise the Worker checks the shape, hashes, and calls `admitToken` with the hash (null when malformed), the route's id and the address key. After it the origin check and the use recording are skipped, the input is checked, and the handler runs with no cookies and the gate input `{ route, cookies: {}, token: hash, project, account }`.
- `admitToken` is decided in `gate.ts`: access off (`agent_access_off`); no live token with that hash, compared in constant time, or its owner not active (`token_not_accepted` for both); (build 7's limits); `twoStepOwedSql`; person-only or administrator-only; read-only on a draft change. It writes last use when the stored one is at least a minute old. It is never retried after a bare reset.
- `decide` for a token repeats all of that but the counting, then the project: for reading and changing, `project_not_found` unless the project exists, is in the token's reach and the owner's stored row has a role; `access_changed` for a Viewer on a draft change. A gate input with both a token and cookies is `internal_error`, as the gate's other wiring faults; a token on another class is `needs_a_person`; neither does any work.
- `Admitted` for a token: the actor with `via: { tokenId, tokenName }`; `seesAllProjects` false and `membership` the stored role, for an administrator too; `session` null; the token's projects. One helper of the gate answers the session or throws `internal_error`; all six uses go through it.
- `listProjects` filters by the token's projects; `canCreate` is false.
- `actorSchema.via` is null or `{ tokenId, tokenName }`; `viaText` writes it.
- `token_not_accepted` carries `WWW-Authenticate: Bearer`. Its reply is the same, byte for byte, for unknown, malformed, expired and revoked.
- `wrangler.jsonc`: `redact_query_string` true beside `enabled` (D-12). No deployment.
- The comments in `routes.ts` that say the gate is not built yet are corrected.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Any change to what a session may do, or to the order of a session's refusals.
- Any other use of the `Authorization` header.

**Never:**
- Let a token request reach a handler before `admitToken` admitted it.
- Remember a decision between two requests or between the two calls.
- Log the header, the hash, the query string or the cookie.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Kind x owner x class | read-only and read-and-draft; owner Editor, Viewer, no member, administrator as Editor, as Viewer, as no member; read, draft change, person only, administrator only | read: with a stored role; draft change: read-and-draft and Editor only; the rest `needs_a_person` |
| Reach | all; chosen with and without the project; chosen with nothing left; an unknown project | `project_not_found` for all but the first two, reading and changing alike |
| The list | all; chosen; an administrator | only the reachable projects with their stored roles; `canCreate` false |
| Administrator added as a member, then removed | an "all" token | reached, then not found, on the next request |
| Joined later; left; Editor to Viewer; demoted; deactivated | the next request | decided by the new state |
| Changed between `admitToken` and the work | revoked, removed, turned off, in a test seam | refused by the second decision; nothing written |
| Agent access off, on | valid and unknown tokens | 403 for both; then the valid one works |
| Expiry | one millisecond before and at the time | works; refused |
| Malformed | 42 and 44 characters, another prefix, a space, two headers, an empty value | as unknown |
| Other ways | the token in a cookie, a body, `Basic`, a lower-case `bearer` | signed out; signed out; ignored; works |
| A session cookie and a token of ours | live, dead, another installation's; a marker or pending cookie alone | refused for the first three; the token works for the others |
| Origin | a token request with another `Origin` and no app header; a session request the same | works; `origin_refused` |
| A made-up bearer on a session's change from another origin | a cookie, with a value like ours and with another | `session_and_token`; `origin_refused`: the header cannot switch the origin rule off |
| A proxy's own bearer beside a live session; without a session cookie | a read and a change from the app's page | both work as without it; `agent_access_off` or `token_not_accepted` (D-8's con) |
| An owner not active | a live row, in a test seam | the same reply as an unknown token |
| Query string | `?x=ssat_…`, `?ssat_…=1`, percent-encoded, on a gated, a public and an unknown address, `/api/reviews` and `/mcp/x`; `?x=my-ssat_` | `token_in_address` for all but the last |
| Two-step owed, by the account's flag, by the setting | any route | `two_step_setup_required`; works after set-up |
| Actor (19) | a draft change on the test route; the owner renamed afterwards | the owner's name then, `via` the token; a store writes the same `via` as text |
| Last use | three requests within a minute, one after | written twice |
| A session | every row of the gate's existing tests | unchanged |

## Files in scope

`server/index.ts`, `server/api/router.ts`, `server/api/gate.ts`, `server/api/handlers.ts` (context type), `server/http.ts`; `server/installation/gate.ts`, `tokenStore.ts`, `projectStore.ts`, `signInStore.ts`, `twoStepStore.ts`, `accountStore.ts`, `Installation.ts`; `shared/actor.ts`, `shared/refusal.ts`, `shared/routes.ts` (comments), `shared/activity.ts` (the `via` it answers stays text until build 9); `deploy/cloudflare/wrangler.jsonc`; new `server-tests/token-gate.test.ts`, `gate-input-and-via.test.ts`, `host-config.test.ts`; `tests/access-checks.test.mjs` only if its lists of the two gate files need it.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and `browser-tests/signin.spec.mjs` and `projects.spec.mjs` in both projects.

**Done:** every row passes; every existing gate, session and origin test passes unchanged. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-19)

From build 2, see `decisions.md`, "Rulings made during the builds". In scope for this build, with tests first:

- The agent-access save (`server/installation/agentAccessStore.ts`, `shared/refusal.ts`) refuses the change from off to on with `agent_access_needs_https` (409, the text in `wording.md`) unless the stored public address passes `isStrictPublicAddress`. Saving the lifetime while already on, and turning off, are not refused. Tests in `server-tests/agent-access-settings.test.ts`.

## Added by rulings during the builds (2026-12-20)

From build 4b, see `decisions.md`, "Rulings made during the builds". In scope for this build, with tests first; the file is `shared/accessTokens.ts` (`accessTokenNameField` and its patterns), the tests beside the name rule's in `server-tests/access-tokens-store.test.ts` or the shared unit tests:

- U+FE0F passes only directly after an emoji (`\p{Extended_Pictographic}` or `\p{Emoji_Presentation}`) or after a keycap's character (a digit, `#` or `*`); anywhere else, and a second one in a row, it is refused.
- A combining mark (`\p{M}`) directly after a space is refused. Combining marks on letters still pass.
- U+1D159, U+13441 and U+13442 are refused.
- Two or more spaces in a row are made one, after the trimming and before the length is counted and the name stored; the name is not refused for them. The list, Activity and every reply then carry the name with single spaces.
- This closes the rule: no further look-alike is added in this story. Letters of other scripts that look like Latin ones pass (accepted limit 16).
- The sentence in `wording.md` is unchanged. A name already stored is not changed or refused later.
