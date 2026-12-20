---
title: 'Story 1.19, spec 3: Tokens in the store'
type: 'feature'
created: '2026-12-19'
status: 'draft'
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

> **Touches secrets and access rules. Build with an Opus implementer (D-1). Owns criteria 4, 37, 42, 43, 46.**
> **Draft: not ready for `bmad-build` until D-2, D-5, D-15, D-16, D-18, D-25 are ruled.** After: build 2.

## Intent

**Problem:** No token can be made.

**Approach:** The token is made in the Worker, its hash stored in the object; three routes. No request is accepted with a token yet. Builds to D-2, D-5, D-15, D-16, D-18.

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
- `server/auth/accessToken.ts` (new): makes a token (`ssat_` and 32 bytes from `crypto.getRandomValues`, base64url), checks its shape (`ssat_` and 43 characters), hashes the whole text with SHA-256, compares two hashes in constant time with `crypto.subtle.timingSafeEqual`, as `password.ts` does.
- `TokenStore` owns `access_tokens` and `access_token_projects` (D-15). State is worked out from the times at the deciding clock: ended, else expired when `expires_at` is not later than now, else active.
- `accessTokens`, GET, person only: `enabled`, `maxDays`, `defaultDays` (90, or the maximum if lower), the addresses, the projects the person is a stored member of (an administrator too), and their tokens, newest first, ended ones for 30 days. Each: id, name, kind, reach, projects (id and name, only those they are still a member of), created, expires, whether a lower maximum moved the expiry, last used, state, reason. Never a hash.
- `accessTokenCreate`, POST, person only, bound to the account, counted as use. Input: `accountId`, name, kind, `projects` (`"all"` or 1 to 200 different ids), `expiresInDays`, `currentPassword`. Order: agent access off (`agent_access_off`), ten active (`token_limit`), days (`token_expiry`, its message made in the handler from the maximum the operation answers), then the counted password check, then the same three again in the writing step with the projects (`project_not_found` for one they are not a member of).
- How: the first three run inside `accountCheck`, before it counts. Its input gains `expiresInDays` for this purpose only, and the two-step store is given one synchronous function of the token store that answers them. An expiry refusal is answered as a value, `{ refused: "token_expiry", maxDays }`, by both operations, since a refusal carries no text; the handler makes the reply with its message. Expiry is the deciding time plus days of 24 hours. The reply holds the token once and its list entry.
- The password check is `accountCheck`'s way with a ticket table of its own, as story 1.6's password change, its own route in the purpose list, and its own line where tickets are deleted and pruned. The writing step makes the password change's checks of the ticket (outcome, account, session, email, stored hash; `brownfield.md` section 4).
- `accessTokenRevoke`, POST, person only, bound: ends one of the caller's tokens, also with agent access off. Another account's or an unknown id: `access_token_not_found`. One recorded as ended: success, nothing written. One past its expiry but not recorded yet is recorded as expired, so that its hash goes too.
- Ending writes when and why, deletes the hash, and appends `token_revoked`. Creating appends `token_created`. One past its expiry appends `token_expired` with the new actor kind `installation`, which the log's writer (`activityLog.ts`, its own list of actors) must accept too. Kinds, details and words as `wording.md`; `token_shortened` comes with build 4.
- Names: the rule of D-16 in `shared/accessTokens.ts`, counted in characters as `trimmedText` does. The log's detail and the replies use the log's wider bound for names, so that 80 characters of any kind fit.
- These kinds bring the group "Access tokens", which the Activity page's Kind filter shows at once.
- The person's tokens are read by owner with an index; the hash column is unique.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- A rename, a second way to see a token, a longer lifetime.

**Never:**
- Send the token to the object, or keep it in the Worker after the reply.
- Answer whether a project exists to someone who is not a member of it.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Create, each kind and reach | agent access on, right password | 200; the token has the right shape; the row holds only the hash; one entry |
| Two tokens made at once with nine active | two requests | one is refused `token_limit` |
| Wrong password | any | `account_password_wrong`; counted; no token |
| Off, ten active, wrong days | with a wrong password too | their own refusal; the password not counted |
| Turned off between the check and the write | any | `agent_access_off`, no token |
| 0, 1.5, the maximum plus 1, and the maximum | `expiresInDays` | refused with the maximum stated; the last accepted |
| Not a member of one chosen project; the same id twice; none; 201 | `projects` | `project_not_found`; `invalid_input` for the rest |
| An administrator who is no member of a project | chooses it | `project_not_found` |
| A name of 0, 80 and 81 characters, with a line break | name | by the rule |
| A name of 80 emoji; of zero-width characters only; with a direction override | name | made, and logged; refused; refused |
| The password changed, or the account signed out, between the check and the write | any | refused, no token |
| Revoke own, twice; another person's; unknown | `accessTokenRevoke` | success, success without an entry; not found for both others |
| Revoke one past its expiry, not recorded; the clock then set back | `accessTokenRevoke` | recorded as expired, the hash gone; it stays ended |
| The list with agent access off | the read | the tokens, and off |
| Every column of both tables after all this | search for the tokens made | none found |

## Files in scope

New `server/auth/accessToken.ts`, new `server/installation/tokenStore.ts`; `shared/accessTokens.ts`, `shared/activity.ts`, `shared/refusal.ts`, `shared/routes.ts`; `server/installation/twoStepStore.ts` (the check), `activityLog.ts` (the actor), `Installation.ts`, `server/api/handlers.ts`; new `server-tests/access-tokens-store.test.ts`; `browser-tests/activity.spec.mjs` (its list of kinds); the exact lists in `brownfield.md` section 8.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and `browser-tests/activity.spec.mjs` in both projects.

**Done:** every row passes; no screen changed but the Kind filter's new choice; a request with a token is still answered as signed out. Each change to an earlier test is listed in the build record with its reason.
