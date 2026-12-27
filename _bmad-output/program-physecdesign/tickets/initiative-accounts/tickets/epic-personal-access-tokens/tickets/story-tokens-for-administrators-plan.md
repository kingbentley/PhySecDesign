---
ticket: "4b"
title: 'Story 1.19, spec 4b: Tokens for administrators, on the server'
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

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and `browser-tests/administration.spec.mjs` and `user-detail.spec.mjs` in both projects (their reads gained fields).

**Done:** every row passes; no screen changed. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-20)

From build 4, see `decisions.md`, "Rulings made during the builds". In scope for this build, with tests first:

- The name rule (`REFUSED_IN_NAME` and `accessTokenNameField` in `shared/accessTokens.ts`) also refuses:
  - a mark that looks like a double quote, at least: U+201E, U+201F, U+2033, U+2036, U+02BA, U+02DD, U+02EE, U+05F4, U+3003, U+301D, U+301E, U+301F, U+FF02. An apostrophe, straight or curly, and single quotes still pass;
  - a blank character outside category Cf: every character with Unicode's property `Default_Ignorable_Code_Point` except U+FE0F (U+3164, U+115F, U+1160, U+034F, U+FFA0 and the other variation selectors are among them); U+2800; and any white space other than U+0020 inside the name.
- Tests, with the name rule's of build 4: each kind refused at the start, in the middle and at the end where trimming does not take it off first; an emoji with U+FE0F, an apostrophe, accents and scripts other than Latin still pass.
- The sentence in `wording.md` is unchanged. A name already stored is not changed or refused later.
- If the installed runtime or the browsers' targets do not know a property used in the pattern, write the ranges out, and say so in the build record.

## Build record

Building on branch `claude/story-1-19-build-4b-538713`, from `story/1.19` at `0d3443b` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run. Read build 4's record and the orchestrator's verdicts at the end of `4-what-ends-a-token.md` first.

How the building session reads the points the spec leaves open:

- **`accountTokenRevoke`**: POST, class `administratorOnly`, `bindsAccount`, `countsAsUse`; input `{ accountId, userId, tokenId }`, strict; the reply is build 3's `accessTokenRevokeReply`, the token's entry as it is now. Summary as in `wording.md`. The operation is `revokeAccountToken` in `ACCOUNT_ADMIN_ROUTES`; never retried after a bare reset; wrapped in `settingTokenJob`.
- **The step:** the gate; `account_not_found`; `access_token_not_found` for an unknown id and another person's token alike, and for a row the list no longer knows only when the row is gone; then `end({ tokenId }, "administrator", actor, at)`. One with a recorded end: success, nothing written, its end and reason as they were. One past its own expiry and not recorded: recorded as expired by `end`, success. `revoke` and this share one private way to find, end and answer; the signatures that earlier tests call stay. Only `accountAdminStore.ts` asks whether the account exists.
- **`activeTokens`** (whole number, 0 or more) joins `usersReadEntry`, so the detail has it too. One SQL fragment of `tokenStore.ts` says what an active token is (no recorded end, expiry later than the deciding time) and is used by the count for the limit of ten and by both reads. It stands in the outer select, beside the project count, so the cap cuts accounts and never tokens. A deactivated account's count is what the rule gives (0 after a deactivation).
- **The detail** gains `accessTokens`, the person's tokens in the shape, order and 30 days of build 3's list, made by the one function that makes that list; and `agentAccessEnabled`. No lifetime, address or project choices: those are for making a token. The two changes that answer the detail entry gain both with it.
- **The import cycle:** `accounts.ts` now needs `accessTokens.ts`, which imports `accountIdField` from it. `accessTokens.ts` keeps a private copy of that field, as `projects.ts` does for the same reason, and no longer imports `accounts.ts`.
- **Route summaries** of `accounts` and `accountDetail` do not mention tokens, and `wording.md` has no new text for them: they are left as they are, and raised.
- **The name rule:** "at least" in the list of marks is used for the others that are drawn as a double quote: U+02F5, U+02F6, U+275D, U+275E, U+2760, U+2E42, U+1F676, U+1F677, U+1F678 and, from the review, the triple and quadruple primes U+2034, U+2037, U+2057. Combining marks (U+030B, U+030E) are not: accents must pass. Nor are guillemets, letters (U+05F2) or two apostrophes in a row. White space other than U+0020 at either end is taken off by the trimming before the rule is asked, as U+FEFF is.

Rules for this build: nothing made up as a password, code, key, token, hash or cookie is printed, also not by a failing check. No Wrangler deploy or Cloudflare call. Commit and push nothing; in `_bmad-output/` change nothing; do not touch `site-studio/README.md`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Start no subagent. Run every command in the foreground; if the tool moves one to the background, wait for it before the next step, and never run two test commands at once. Write the tests first, check by check: add empty or wrong stand-ins for new methods, routes and fields where needed so that each new test fails for its own rule and not because something is missing. Where that is not possible, break the finished rule afterwards, one at a time, see the test fail, and restore it. Report for each new test which of these it was, or that it was neither. Correct every comment and file header the change makes untrue. A file outside "Files in scope" is changed only if it must be, and is reported with the reason; so is each change to an earlier test. The two browser files are run by their full path with forward slashes, as `npx playwright test --config browser-tests/playwright.config.mjs --project=chromium <file> --output <a folder outside the repository>`, then with `--project=webkit-iphone`; never the whole suite. Report a contradiction or a gap instead of filling it.

### Built 2026-12-20

By `bmad-build` (BMAD 6.12.4). Implementation and review fixes by one subagent on `opus`; the three reviewers each started on `opus` at medium effort, as asked. `sprint-status.yaml` and `deferred-work.md` were not changed. No screen changed.

- **Tests first** (the implementer's report, but for the last sentence). Before the review there were 17 new tests: 15 in `access-tokens-administration.test.ts`, one for the name rule in `access-tokens-store.test.ts`, one at the cap in `account-users-read.test.ts`. 13 failed first for their own rule, against stand-ins. Four were shown by breaking the finished rule afterwards: the route's declaration; not sent again after a reset; the refused callers (first failed on two refusal codes guessed wrongly in the test, since corrected); the deciding time (first failed on a missing list row). Of the 16 breaks, one ran no test: without the page binding the module does not load. The review added two tests and widened two. The project-limited token and the two-step reset were seen to fail with their rule broken, the three primes failed first, and the token no list shows any longer was broken by the building session: it failed alone.
- **The name rule's properties:** `Default_Ignorable_Code_Point` and `White_Space` were already in use in `shared/projects.ts` and are known to the runtime here, so no ranges are written out.
- **Outside the files in scope**, tests only, because each lists every route, operation or field, or needs an input for each:
  - exact lists: `account-admin-store`, `account-store`, `setup-store`, `signin-store` (the new operation), `route-classes`, `signin-declarations` (the new route);
  - sweeps: `two-step-routes`, `two-step-everyone`, `invitation-routes` (its preparation of a token is now a shared helper) and `two-step-fixtures.ts`;
  - reply shapes: `account-admin-routes`, and `account-users-read` (in scope): the new fields;
  - `access-tokens-ending`: one comment that said "will (build 4b)".
- **Existing tests of the changed stores** otherwise pass unchanged.

**Checks** in `site-studio/`, run by the building session on the final code (Windows): `npm run typecheck` clean; `npm test` 1,501 passed; `npm run test:server` 106 files, 2,222 passed; `npm run build` passed; `browser-tests/administration.spec.mjs` 13 passed in `chromium` and 13 in `webkit-iphone`; `browser-tests/user-detail.spec.mjs` 45 and 45.

**Not shown:** Linux and CI; Cloudflare; a self-hosted server (the `smoke:selfhost*` scripts were not run). The browser files show only that the pages still work with the new fields, which no page uses yet. The fixes after the review had no second review.

## Review Triage Log

B: Blind Hunter, E: Edge Case Hunter, V: Verification Gap. All 19 findings.

| Finding | Verdict | What was done |
|---|---|---|
| B1, E2: U+FE0F passes anywhere, so "Claude" and "Claude" with U+FE0F at its end look the same | medium | Not changed: the ruling lets U+FE0F pass without a condition. Question 1 |
| B2: a combining double acute on a space is drawn as a double quote | low | Not changed: the ruling is about marks, and accents must pass. Question 1 |
| B2, E5: the triple and quadruple primes pass | low | Fixed: U+2034, U+2037 and U+2057 refused, under the ruling's "at least" |
| E3: two spaces in a row look like one on a page | low | Not changed: the ruling lets U+0020 pass. Question 1 |
| E4: blank characters in none of the ruled categories pass (U+1D159, U+13441, U+13442) | low | Not changed: the ruling names the categories. Question 1 |
| B3: the detail's list of tokens has no bound and no flag | low | Rejected: limit 15 is accepted, rows go after 30 days, and each costs its maker a password check |
| B4: one query for each project-limited token | low | Rejected: the person's own list does the same; the queries are local to the object and by primary key |
| B5: the Users read does not say whether agent access is on | low | Not changed: the spec gives it to the detail only, and the approved wording has a line for it there only. Choice to check |
| B6: the two-step reset's reply is not tested for the new fields | low | Fixed: asserted for both changes |
| B7, V1: no test revokes a project-limited token of another person, so an answer by the administrator's projects would pass | medium | Fixed: a test |
| B8, E6: a third copy of the account identifier's rule | low | Rejected: `projects.ts` has one for the same reason; one leaf module would touch files out of scope. Note 1 |
| B9: the stand-in replies of `tests/users-client.test.mjs` lack the new fields | low | Rejected here: they use schemas of their own and no page reads the fields. Note 2, for build 12 |
| B10: the new route stands under another story's comment in `route-classes.test.ts` | low | Fixed |
| B11: the summaries of `accounts` and `accountDetail` do not mention tokens | low | Not changed: `wording.md` has no text for them. Question 2 |
| B12: comment lines not wrapped | low | Fixed |
| E1: a token that ended 31 days ago sets the job's due time in the past, so the real alarm can delete it during the test | medium | Fixed: that case is a test of its own that sets no due time |

**Questions for the product owner:**

1. Should the name rule close the last ways in which two names can look the same, or a name seem to end its quotation? They are: U+FE0F after a character that is not an emoji, or twice; two or more spaces in a row; a combining mark placed on a space; and three rare blank characters (U+1D159, U+13441, U+13442). Recommended: refuse all four, with U+FE0F accepted only directly after an emoji or a keycap's digit, `#` or `*`. The sentence would stay as it is, though it does not say why a double space is refused.
2. Should the summaries of `accounts` (now with each account's number of active tokens) and `accountDetail` (now with the person's tokens and whether agent access is on) say so? They are shown on no screen today. Recommended: yes, with the four that build 14 already proposes for approval.

**Notes for the orchestrator:**

1. `accountIdField` now has two private copies, in `projects.ts` and `accessTokens.ts`, each to avoid an import cycle. A module without imports for it would end both.
2. Build 12: the fields are `activeTokens` (each account of the Users read, and the detail), `accessTokens` and `agentAccessEnabled` (the detail); the revoke answers `{ entry }`, the token as it is now. `tests/users-client.test.mjs`'s stand-ins then need the fields.
3. An administrator who ends their own token here is recorded as "Revoked by an administrator", marked; in My account the same person is recorded as the owner.

## The orchestrator's verdicts (2026-12-20)

Checked: the report; the whole diff of the product files (`tokenStore.ts`, `accountAdminStore.ts`, `Installation.ts`, `handlers.ts`, `shared/accessTokens.ts`, `shared/routes.ts`); `shared/accounts.ts` and the tests by the report. The checks were the building session's, on the tree that was merged; they were not run again. Accepted. The files changed outside the scope are tests only: accepted.

- **Question 1** (the last ways two names can look the same or a name seem to end its quotation): put to the product owner, since it is security; recommended that U+FE0F pass only directly after an emoji or a keycap's character, that a combining mark on a space and the three rare blank characters be refused, and that two or more spaces in a row be made one, not refused, so that the sentence stays true; and that letters of other scripts that look like Latin ones be an accepted limit, which closes the rule.
- **Question 2** (the summaries of `accounts` and `accountDetail` do not mention tokens): put to the product owner; recommended yes, proposed for approval in build 14 with the other four.
- The choices the report asks to check: the revoke answers `{ entry }`; a token ended more than 30 days ago and not yet deleted is answered as ended; only the detail says whether agent access is on, as the spec's "Always" section and `wording.md` have it, and the matrix row's "and off" is read so; twelve more marks refused under the ruling's "at least"; an administrator's own token ended by this route is recorded as ended by an administrator. Accepted.
- Review findings rejected or left (B3, B4, B5, B8, B9): accepted as answered.
- Note 1 (two private copies of the account identifier's field): entered in `deferred-work.md` when the story is done, with build 1's repeated helpers, for story 2.24.
- Note 2: for build 12, which reads this file: the fields `activeTokens`, `accessTokens`, `agentAccessEnabled`, the reply `{ entry }`, and the stand-ins of `tests/users-client.test.mjs`.
- Note 3: accepted; the route is the administrator's, so its entry says so.
- Tests first: four tests were shown by breaking the finished rule; one break ran no test since the module did not load. Accepted.
- Not shown, carried to the evidence build: Linux and CI, Cloudflare, a self-hosted server. The browser files show only that the pages still work with the new fields. The fixes after the review had no second review.
