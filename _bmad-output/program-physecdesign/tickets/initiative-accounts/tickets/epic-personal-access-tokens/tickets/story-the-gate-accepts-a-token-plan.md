---
ticket: 5
title: 'Story 1.19, spec 5: The gate accepts a token'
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

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and `browser-tests/signin.spec.mjs` and `projects.spec.mjs` in both projects.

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

## Build record

Building on branch `claude/story-1-19-build-5-b3551a`, from `story/1.19` at `62e242d` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run. Read first the build records and the orchestrator's verdicts at the end of `3-tokens-in-the-store.md`, `4-what-ends-a-token.md` and `4b-tokens-for-administrators.md`, and both `AGENTS.md` files.

How the building session reads the points the spec leaves open:

- **The address check** runs first of all in `handleRequest`, before the redirect to HTTPS, on every path that is or lies under `/api`, `/mcp` or `/.well-known`; the app's pages are not checked. It looks at each name and value as `URLSearchParams` decodes them, once. The reply still passes through the HTTPS header's function like any other.
- **Recognising a token request** is one function of `server/api/gate.ts`, asked only for a gated route, after the class check. The header's scheme is `Bearer` in any letter case, followed by its end, a space, a tab or a comma, so that two joined headers of which the first is empty are still a token request. The value is what follows, without leading spaces; "starts with `ssat_`" is asked of it exactly. "Beside a session cookie" is asked of the cookies' names in the raw `Cookie` header: the session cookie's form for any installation, whatever the value's length or number of cookies; the marker's and the pending cookie's names do not count.
- **`admitToken`'s input**: the hash or null, the route's id, the address key (`clientAddressKey`). The address has no use before build 7: it is checked for its form only. It is called before the body is read. Only its admission is followed by anything; every refusal goes out as the object answered it.
- **One private function of the gate** decides what both calls share, in D-7's order: agent access, the token and its owner, two-step set-up, the class, read-only. `decide` first keeps its wiring checks (`internal_error`), then calls it, then decides the project. A token on a route `decide` would accept but whose class is neither `read` nor `draftChange` is `needs_a_person`, after the steps before it. A gate input with a token and any cookie is `internal_error`. `admitToken` for a route that is unknown or not gated is `internal_error`.
- **The lookup** is by the unique hash, then the stored and the presented hash are compared with `accessTokenHashesEqual`. A token is live while it has no recorded end and its expiry is later than the deciding time. Nothing is written for one found expired: the job does that.
- **Last use** is written by `TokenStore`, the table's one writer, only when `admitToken` admits the request, and when there is none yet or the stored one is 60 seconds old or more. A refused request is no use. The gate is built before the token store, so it gets what it needs of it as an argument that is called late, as earlier builds do.
- **The gate input's `token`** is left out for a session, so that every earlier test's gate input stays as it is; its form is the hash's. So is whatever `Admitted` gains for a token's projects, if an earlier test compares the whole of it; a reader must then take "absent" for a session only. `Admitted.seesAllProjects` false and `membership` equal to `membershipRow` for a token.
- **The helper for `Admitted.session`** is also used by `TokenStore.create`, the seventh use, which build 3 added after this spec was written.
- **The list for a token**: the projects with a stored role, cut to the chosen ones in the same read; `canCreate` false, whatever the owner and the setting.
- **The refusals' texts** are those of `wording.md`. This build adds `token_in_address`, `session_and_token`, `agent_access_needs_https`, `token_not_accepted`, `needs_a_person` and `token_read_only`; not build 7's or 8's.
- **The https rule**: after the version check and before anything is written; a save that also changes the lifetime is refused as a whole.
- **The name rule**: a run of U+0020 becomes one before the count. The end of "directly after an emoji" is one look behind. Nothing else is added to the rule.
- `server/auth/accessToken.ts` is outside the list of files: its comment that two functions have no caller becomes untrue.

Rules for this build: nothing made up as a password, code, key, token, hash or cookie is printed, also not by a failing check: compare with `includes` or a boolean, never with a matcher that prints the value. No Wrangler or Cloudflare call; `wrangler.jsonc` is edited as a file only. Commit and push nothing; in `_bmad-output/` change nothing; do not touch `site-studio/README.md`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`, nor any file of the main checkout. Start no subagent. Run every command in the foreground; if the tool moves one to the background, wait for it before the next step, and never run two test commands at once. Write the tests first, check by check: add empty or wrong stand-ins where needed so that each new test fails for its own rule and not because something is missing. Where that is not possible, break the finished rule afterwards, one at a time, see the test fail, and restore it. Report for each new test which of these it was, or that it was neither. Each matrix row has a test that names it. The order of refusals is tested pair by pair: a request to which two neighbouring steps of D-7 that this build has both apply gets the earlier one. Every earlier gate, session and origin test must pass unchanged. Correct every comment and file header the change makes untrue. A file outside "Files in scope" is changed only if it must be, and is reported with the reason; so is each change to an earlier test. Report a contradiction or a gap instead of filling it. The implementer runs typecheck, `npm test`, `npm run test:server` and the build; the browser files and `smoke:selfhost` are the building session's.

### Built 2026-12-20

By `bmad-build` (BMAD 6.12.4). Implementation and review fixes by one subagent on `opus`; the three reviewers each started on `opus` at medium effort, as asked. `sprint-status.yaml` and `deferred-work.md` were not changed. No screen changed.

- **Tests first, only in part** (the implementer's report). The new tests were written before the code, but the finished rules were in place before the tests were first run. That first run was against a stand-in with 38 rules switched off at once: 55 of the 158 tests in those files failed, many because the stand-in did not recognise `Bearer` at all and not for their own rule. The finished code was then broken in 69 ways, one at a time: 68 made tests fail. The 69th showed a missing check, an inactive owner who also owes set-up; it was added and then caught. One of the 69 was first written wrongly (the raw query string in place of the decoded one), corrected, and caught. Shown by neither: "The refusals are wording.md's", and the rewritten test from Create to Revoke in `access-tokens-store.test.ts`. No test can tell the constant-time comparison from a plain one, since the row is found by its hash. From the review: the planted refusals failed first; the last use of a request refused later passed at once, since the code did so already; the list's filter by the session has no test of its own, since the type rules out the other case.
- **Choices not in the spec:** `Admitted` is a union of a session's and a token's, so the type checker refuses a session's use where there may be none. The helper is a method, `gate.sessionOf(admitted)`, since a function would make `signInStore.ts` and `gate.ts` load in a cycle. The router lets a token's request go on only on an explicit `{ admitted: true }`.
- **The order:** a route has one class, so steps 8 and 9 never both apply; 7 with 8, 7 with 9, 8 with 10 and 9 with 10 are tested in their place.
- **The use of a session:** no route a token can reach counts as use today, so its test turns `countsAsUse` on for the test route while it runs.
- **Outside the files in scope:** `server/auth/accessToken.ts` and `server/installation/twoStepRule.ts`, one comment each that had become untrue. `tests/access-checks.test.mjs`, from the review: the sweep knows the three new codes (V1).
- **Earlier tests changed.** Every earlier gate, session and origin test passes unchanged.
  - `access-tokens-store.test.ts`: "A request with a token and no session is still answered as signed out" stated what this build ends; it now follows a token made by Create through the list of projects, `needs_a_person` and Revoke. The test of the emoji name gained the single spaces.
  - `agent-access-settings.test.ts`: the test of the stored address turned agent access on with an `http:` address, which the ruling refuses; it now saves with it off.
  - `account-store`, `setup-store`, `signin-store` and `two-step-fixtures.ts`: the new operation `admitToken` in their lists and sweeps.

**Checks** in `site-studio/`, run by the building session on the final code (Windows): `npm run typecheck` clean; `npm test` 1,502 passed; `npm run test:server` 107 files, 2,280 passed; `npm run build` passed; `npm run smoke:selfhost` passed; in `chromium` and in `webkit-iphone` each, `signin.spec.mjs` 30 passed, `projects.spec.mjs` 27, `settings.spec.mjs` 22.

**Not shown:** Linux and CI; Cloudflare, so also whether its log leaves query strings out; a token on a self-hosted server (the smoke test sends none). The browser files show that signed-in pages work as before; no page uses a token. The fixes after the review had no second review.

## Review Triage Log

B: Blind Hunter, E: Edge Case Hunter, V: Verification Gap. All 21 findings.

| Finding | Verdict | What was done |
|---|---|---|
| V1: the sweep for access decisions outside the gate does not know the new codes | medium | Fixed: `token_not_accepted`, `needs_a_person` and `token_read_only` added, with one allowed use (`server/http.ts`) and a planted-refusal test. `agent_access_off` is left out: making a token refuses with it too |
| B1, E2: of two `Authorization` headers, a token of ours that is not first is not seen: beside a session cookie the request stays the session's, after `Basic` it is signed out | low | Not changed: D-8 asks what the value starts with, and ignores every other scheme. It opens nothing: the session keeps its own rights and origin rule. Note 1 |
| B2, E5: a combining mark at the start of a name passes | low | Not changed: the ruling names a mark after a space, and closes the rule |
| B3, E6: U+FE0F passes after a digit, `#` or `*` with no keycap sign after it | low | Not changed: so the ruling has it, and it closes the rule |
| B4, E3: a query value `Bearer ssat_…`, or one with a space in front, is not refused as a token in the address | low | Not changed: D-12 and the matrix say "starts with". It is refused as any unknown field, and Cloudflare's log leaves it out all the same. Note 2 |
| B5: agent access already on with an `http:` address stays on | false | The ruling refuses the change from off to on alone, and a changed address must pass the strict rule. Nothing of the story is released, so only a developer's own installation can be so |
| B6: no protection of a self-hosted proxy's log | low | Rejected: accepted in D-12; story 2.21 |
| B7: a reset during `admitToken` is an error, though a repeat would be harmless now | low | Rejected: the spec rules it; from build 7 on the call counts |
| B8: last use is written also for a request refused later, against a test's title | low | Fixed: the title, a check, and the comment of `admitToken`. Choice to check |
| B9: no limit on requests before build 7 | false | D-26 accepts it and rules that nothing is deployed in between |
| B10: the list's filter took a missing limit as none | low | Fixed: only a session's list goes unfiltered |
| B11: nothing tests a token under the self-hosted runtime | low | Not changed: the smoke test is out of scope. Note 3 |
| B12: two refusals an agent gets are worded for a signed-in person | low | Rejected: D-4 and `wording.md` approve the first; the second is the existing text of D-7's table |
| B13: a test restores a fixed value | low | Fixed |
| E1: behind a proxy that adds its own bearer, an open page does not see that its session ended | low | Rejected: accepted limit 14 |
| E4: a token in the path is not recognised | low | Rejected: accepted limit 11 |
| E7: after the clock steps back, last use stays ahead until the clock passes it | low | Rejected: accepted limit 5 |

**Questions for the product owner:** none.

**Notes for the orchestrator:**

1. Two joined headers (B1, E2): the cases tested are two `Bearer` headers and an empty one before ours. If any `ssat_` value in a joined header should count, D-8 needs the change.
2. A pasted `Bearer ssat_…` in a query string (B4, E3) is a likely slip. Catching it would add one case to D-12.
3. The evidence build could send one token to the self-hosted server; `smoke.mjs` has no such step.
4. The address spaces `/api`, `/mcp` and `/.well-known` stand in `server/index.ts` and in `server/httpsRedirect.ts`, which was out of scope.
5. Build 7: `admitToken` in the object already gets the address key; the gate's method does not take it yet. The limits for a token and a person go between `token_not_accepted` and `two_step_setup_required`, in `admitToken` alone, though both decisions share `tokenDecision`.
6. Build 9: `Actor.via` is `{ tokenId, tokenName }`, stored as its JSON text.

## The orchestrator's verdicts (2026-12-20)

Checked: the report; the diffs of `server/api/gate.ts`, `server/api/router.ts`, `server/index.ts`, `server/installation/gate.ts`, `agentAccessStore.ts`, `shared/accessTokens.ts` and `deploy/cloudflare/wrangler.jsonc` read in full; the other product files and the tests by the report. The checks were the building session's, on the tree that was merged; they were not run again. Accepted. No question for the product owner.

- The choices the report asks to check: last use is written when `admitToken` admits a request, also one refused later; the check for a token in the address comes before the redirect to HTTPS; "beside a session cookie" goes by the cookie's name; the https rule comes after the version check and refuses the save as a whole; `tests/access-checks.test.mjs` extended for the new codes, which `SPEC.md` names as the guard. Accepted.
- Tests first, only in part: the first run was against a stand-in with 38 rules off at once; the 69 breaks of the finished code, one at a time, are accepted in its place, and found one missing check (an inactive owner who also owes set-up). Later builds are told again to run the tests before the code.
- `"redact_query_string": true` in `wrangler.jsonc` was written without a Wrangler call and is not checked against Wrangler's own schema or Cloudflare's log. Build 13, the run on Cloudflare, checks both.
- Note 1 (of two `Authorization` headers a token of ours that is not first is not seen): left; it opens nothing, as the review found.
- Note 2 (a pasted `Bearer ssat_…` or a value with a space in front in a query string is not refused as a token in the address): build 7 adds the case (Claude, accepted on the product owner's instruction; in `decisions.md`).
- Note 3 (no token is sent to the self-hosted server): build 14 adds one step to `deploy/selfhost/smoke.mjs`.
- Note 4 (the address spaces stand in `server/index.ts` and in `server/httpsRedirect.ts`): entered in `deferred-work.md` when the story is done, for story 2.24.
- Notes 5 and 6: for builds 7 and 9, which read this file.
- Review findings rejected or left (B1 to B7, B9, B11, B12, E1, E4, E7): accepted as answered. B2 and B3 fall under the closed name rule.
- Not shown, carried to the evidence build and build 13: Linux and CI; Cloudflare; a token on a self-hosted server. The fixes after the review had no second review. As D-26 rules, nothing is deployed before build 7 adds the limits.
