---
title: 'Story 1.19, spec 4b: Tokens for administrators, on the server'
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

> **Touches access rules (an administrator ends another person's token). Build with an Opus implementer (D-1). Owns criteria none; supports 21, 36.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 4.

## Intent

**Problem:** An administrator can see tokens end in Activity and can do nothing about a live one but deactivate its owner.

**Approach:** One administrator-only route and two reads extended. Server only. Builds to D-18.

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
- `accountTokenRevoke`, POST `/api/v1/accounts/tokens/revoke`, administrator only, bound to the page's account, counted as use; input `accountId`, `userId`, the token's id. `account_not_found`, then `access_token_not_found` for a token that is not that person's; then build 4's `end` with the reason "administrator". One recorded as ended: success, nothing written. Works with agent access off, and on the administrator's own tokens.
- `accountsReply`: `activeTokens` for each account, counted in SQL outside the cap's join as project counts are, at the deciding time.
- `accountDetailReply`: the person's tokens in the shape of build 3's list, and whether agent access is on.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Any other administrator's action on a token.

**Never:**
- Give an administrator a token's hash, or a way to make one for somebody.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Revoke a user's; their own; a deactivated person's ended one | an administrator | ended, marked as administrative; the same; success without an entry |
| A token of another person than the one named; unknown; a standard user calls | the route | `access_token_not_found` for both; `administrator_only` |
| 2 active, 1 expired but not recorded, 1 revoked | both reads | 2; four rows with their states |
| 2,000 accounts at the cap | the Users read | counts right, the cap as before |
| Agent access off | both reads, the route | the same, and off; works |

## Files in scope

`shared/accounts.ts`, `shared/routes.ts`; `server/installation/accountAdminStore.ts`, `tokenStore.ts`, `Installation.ts`, `server/api/handlers.ts`; new `server-tests/access-tokens-administration.test.ts`, `server-tests/account-users-read.test.ts`; the exact lists in `brownfield.md` section 8.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and `browser-tests/administration.spec.mjs` and `user-detail.spec.mjs` in both projects (their reads gained fields).

**Done:** every row passes; no screen changed. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-20)

From build 4, see `decisions.md`, "Rulings made during the builds". In scope for this build, with tests first:

- The name rule (`REFUSED_IN_NAME` and `accessTokenNameField` in `shared/accessTokens.ts`) also refuses:
  - a mark that looks like a double quote, at least: U+201E, U+201F, U+2033, U+2036, U+02BA, U+02DD, U+02EE, U+05F4, U+3003, U+301D, U+301E, U+301F, U+FF02. An apostrophe, straight or curly, and single quotes still pass;
  - a blank character outside category Cf: every character with Unicode's property `Default_Ignorable_Code_Point` except U+FE0F (U+3164, U+115F, U+1160, U+034F, U+FFA0 and the other variation selectors are among them); U+2800; and any white space other than U+0020 inside the name.
- Tests, with the name rule's of build 4: each kind refused at the start, in the middle and at the end where trimming does not take it off first; an emoji with U+FE0F, an apostrophe, accents and scripts other than Latin still pass.
- The sentence in `wording.md` is unchanged. A name already stored is not changed or refused later.
- If the installed runtime or the browsers' targets do not know a property used in the pattern, write the ranges out, and say so in the build record.
