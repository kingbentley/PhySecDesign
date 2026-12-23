---
ticket: 3
title: 'Story 1.19, spec 3: Tokens in the store'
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

> **Touches secrets and access rules. Build with an Opus implementer (D-1). Owns criteria 4, 37, 42, 43, 46.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 2.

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

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and `browser-tests/activity.spec.mjs` in both projects.

**Done:** every row passes; no screen changed but the Kind filter's new choice; a request with a token is still answered as signed out. Each change to an earlier test is listed in the build record with its reason.

## Build record

Building on branch `claude/story-1-19-build-3-731018`, from `story/1.19` at `8e6ef9e` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run.

How the building session reads the points the spec leaves open:

- **Routes:** `accessTokens` GET and `accessTokenCreate` POST, both at `/api/v1/account/access-tokens`; `accessTokenRevoke` POST at `/api/v1/account/access-tokens/revoke`, input `accountId` and `tokenId`, counted as use too, as every change in My account. Summaries word for word from `wording.md`. The object's operations are `accessTokens`, `createAccessToken` and `revokeAccessToken`. Creating and revoking are never retried after a bare reset; the read may be.
- **`shared/accessTokens.ts`** gains the prefix and shape, kinds `read` and `draft`, reaches `all` and `chosen`, 90 days, 10 active, 200 projects, 30 days listed, the name field, the states, the reasons, the inputs and the replies. It still imports neither `settings.ts` nor `routes.ts`.
- **A listed token** is `{ id, name, kind, reach, projects, createdAt, expiresAt, expiryLowered, lastUsedAt, state, reason }`. `state` is `active`, `expired` or `revoked`; `reason` is null unless revoked, then `owner`, `administrator`, `deactivated`, `reset_link` or `recovery_code`. `projects` is empty for `all`. `expiryLowered` says whether `shortened_at` is set. Create answers `{ token, entry }`, revoke `{ entry }`; the read answers `{ enabled, maxDays, defaultDays, apiAddress, mcpAddress, projects, tokens }`. A reply is checked after its work is committed, so no bound in it may refuse what the store can answer: names by the log's bound of 200, projects' names by one that fits 120 characters of any kind (240), no greatest length of a list.
- **Name rule:** `trimmedText(80)`, then `isShowableName`, then none of Unicode's `Bidi_Control` characters.
- **`expiresInDays`** is any finite number in the route's input, so that 0, 1.5 and too many days reach the rule and get `token_expiry` with the maximum; anything that is not a number is `invalid_input`. The message is one function of the maximum in `shared/refusal.ts`; the table's own text for `token_expiry` is that function's for 365.
- **`access_tokens`:** `id` (random UUID, made in the object), `hash` (unique; null exactly when ended, by a CHECK), `account_id`, `name`, `kind`, `reach`, `created_at`, `expires_at`, `last_used_at`, `shortened_at`, `ended_at`, `ended_reason`; index on `account_id, created_at`. No CHECK lists the reasons: a later story needs another one, and a table's CHECK cannot change without re-creating it. `access_token_projects`: `token_id`, `project_id`, both the key.
- **The end of a token past its expiry** is its expiry time, as build 4 rules, whatever the time it is recorded; every other end is the deciding time. A token is listed while its end, or for one not recorded its expiry, is less than 30 days ago. This build hides older ones; build 4 deletes them. An end that is recorded counts whatever the clock says later.
- **The ticket table** is `account_access_token_tickets`: the password change's columns and `email`, the account's email the check was counted for, so that the writing step can compare it without a second await. `deleteAccountChecks`, `prune` and `consumeTicket` name it. The purpose is `create_access_token`, its route `accessTokenCreate`; `expiresInDays` is required with that purpose and refused with any other. `TwoStepStore` gets the function that answers the three rules as a constructor argument that is called late, so `TokenStore` can be built after it.
- **The writing step, in this order:** the gate; the ticket missing, a failure or another account's, `account_password_wrong`; another session's, `not_signed_in`; another email, `not_signed_in`; another stored hash, `account_password_wrong`; agent access, ten active, the days; the projects. Then the row, its projects, the entry, and the counts cleared. The ticket is consumed in its own step before, whatever follows. Any refusal leaves the counts raised, as the other account checks do ("counts clear only when the whole action succeeds"). `tests/access-checks.test.mjs` gets one entry for the two `not_signed_in` uses, as `changePassword` has.
- **The Worker** makes the token only after the password was right, and sends the hash; a wrong password completes the ticket as a failure with no hash.
- **Membership:** "stored member" is a row of `project_members` with a role, for an administrator too. A project the person is not a member of and one that does not exist get the same `project_not_found`.
- **Activity:** `token_created` `{ name, tokenKind, projects: "all" or names, expiresAt }`, the owner acting, no subject (as a person's other own changes); `token_revoked` `{ name, reason, viaAdministration? }` and `token_expired` `{ name, expiresAt, maximumLowered?, viaAdministration? }`, the owner always the subject. All words of `wording.md` for these three are written now; this build appends only the reason `owner`, and `token_expired` without either flag. The log's writer takes the actor `installation` for `token_expired` alone. The group `access_tokens` is the Kind filter's last choice, after Settings.
- **Hash comparison** has no caller before build 5; it is tested here.

Rules for this build: nothing made up as a password, code, key, token, hash or cookie is printed, also not by a failing check. No Wrangler deploy or Cloudflare call. Commit and push nothing; do not touch `_bmad-output/`, `site-studio/README.md`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Start no subagent. Run every command in the foreground. Write the tests first, check by check: add empty or wrong stand-ins for new modules where needed so that each new test fails for its own reason and not because a module is missing, and report which were seen to fail and why, and which could not be. Run the browser file by its full path with forward slashes, with `--config browser-tests/playwright.config.mjs` and `--output` in a folder outside the repository, never the whole suite. Report a contradiction or a gap instead of filling it.

### Built 2026-12-19 and 2026-12-20

By `bmad-build` (BMAD 6.12.4). Implementation and review fixes by one subagent on `opus`; the three reviewers on `opus` at medium effort, as asked (they reported Opus 5.5 and could not see their effort). `sprint-status.yaml` and `deferred-work.md` were not changed.

- **Tests first** (the implementer's report): all 50 first tests of the new file were seen to fail against stand-ins for the two new modules, but only five for the rule itself (the four on what a token is, and the log's actor). The others failed because a route, table or function was missing. To make up for it the finished code was broken in 24 ways, one rule at a time: 23 made the expected tests fail. The 24th, a bound of 120 for a project's name, changed nothing (note 4). The tests added in the review were each seen to fail with their rule broken. The browser file's new choice was not run before the code.
- **Outside the files in scope:** no product file. Tests: `tests/access-checks.test.mjs`, `tests/activity-describe.test.mjs` and the lists below, which `brownfield.md` section 8 names only in part.
- **Earlier tests changed,** each only for the new entries:
  - the lists and sweeps of the object's operations: `account-store` (also the accepted routes and purposes), `setup-store`, `signin-store`, `invitation-store`, `two-step-store` (`createAccessToken` writes a two-step table, its ticket's), with one shared fixture in `two-step-fixtures.ts`. `signin-store` turns agent access on for its sweep, so its own settings save now changes only the days;
  - the lists and sweeps of routes: `route-classes`, `signin-declarations`, `invitation-routes`, `two-step-routes`, `two-step-everyone`;
  - `activity-secrets`: the three new tables classified, and a token made, refused and revoked in its flow;
  - `tests/access-checks.test.mjs`: one entry, for the two ticket checks that answer `not_signed_in`;
  - `tests/activity-describe.test.mjs`: the new sentences, 39 kinds, nine groups;
  - `browser-tests/activity.spec.mjs`: the Kind filter's new choice.

**Checks** in `site-studio/`, run by the building session on the final code (Windows): `npm run typecheck` clean; `npm test` 1,500 passed; `npm run test:server` 104 files, 2,161 passed; `npm run build` passed; `browser-tests/activity.spec.mjs` 76 passed and 2 skipped (the existing skips of date fields on the iPhone) in `chromium` and `webkit-iphone` together. The `smoke:selfhost*` scripts were not run: nothing they exercise changed. The implementer's first `npm run build` ended with a Node crash on Windows after Vite had finished; it did not come back.

**Not shown:** Linux and CI; Cloudflare. The fixes after the review had no second review.

## Review Triage Log

B: Blind Hunter, E: Edge Case Hunter, V: Verification Gap. All 24 findings.

| Finding | Verdict | What was done |
|---|---|---|
| B1, E4: a token's name may hold `"`, so a name can end its own quotation in Activity and imitate a sentence of the entry | medium | Not changed: D-16 rules which characters are refused, and the wording is approved. Question 1 |
| B1, E5: a project's name may hold a comma or a direction-changing character, so a created token's list of projects can mislead | low | Not changed: so for invitations since story 1.14; project names are story 1.7's rule. Note 1 |
| B2: invisible characters inside a name pass, so two names can look the same | low | Not changed: D-16 takes a project name's rules and allows equal names; the list also shows kind, projects and times. Part of question 1 |
| B3: a right password leaves its count raised when the project is refused | low | Not changed: the spec puts the projects in the writing step, and counts clear only when the whole action succeeds. Shown by "removed from the project" |
| B4: no test that the sign-in wait applies | medium | Fixed: a test |
| B5, E3: ended tokens, and so the list, have no limit within the 30 days | low | Not changed: no limit is ruled, and each costs the person's own password check. Question 2 |
| B6: one query for each token with chosen projects | low | Rejected: an index read within the object, for few rows |
| B7: an entry can name 200 projects | low | Rejected: as an invitation's entry; the wording lists the names |
| B8: the index test explained a statement of its own | medium | Fixed: it explains the statements the store runs |
| B9: an overload of `accountCheck` promises a ticket where an expiry refusal is possible | low | Not changed: the two callers in the product use the full type, and the alternative edits about eight earlier test files |
| B10: a check without its days read as wrong days | low | Fixed: `internal_error` |
| B11: 10 and 365 written again in `refusal.ts` | low | Rejected: tests pin both to the constants |
| B12: whether a regained project comes back to an old token is not tested | false for this build | Build 4 rules and tests it (CG-28): a removal deletes the project from the list |
| B13: no test of a hash already stored | low | Fixed: a test |
| B14: two functions without a caller are not marked as such | low | Fixed: a comment |
| B15: the default column of `consumeTicket` fits one table of three | low | Fixed: no default |
| E1: an end's reason that a later release wrote makes the list fail after a rollback | maybe-false, medium if true | Not changed: no such reason exists. It matters once a story adds one. Note 2 |
| E2: an expired token that is not recorded lives again when the clock steps back | low | Not changed: accepted limit 5 of `decisions.md`; build 4's alarm records expiries |
| V1: clearing the marker's and the address's counts is not tested | medium | Fixed: a test. An address keeps earlier failures after a success, as at sign-in |
| V2: the rule on retries after a bare reset is not tested | medium | Fixed: three tests |
| V3: nothing watches the console while a token is made | medium | Fixed: a test, the failed write included |
| V4: the deciding clock of `create` is not tested | medium | Fixed: a test |

**Questions for the product owner:**

1. Should a token's name be refused when it holds a double quote (`"`), or an invisible character between visible ones? D-16 wants no name that can disguise an entry in Activity, and refuses only characters that change the direction of text. A token named `X". Revoked by an administrator. "Y` reads as two sentences of the log. Only the token's owner chooses the name, and What and Who stay right. The refusal "Enter a name of 1 to 80 characters." would not explain it, so a new sentence would be needed, or the name shown in Activity with its quotes replaced.
2. Should there be a limit on how many tokens a person may make, the ended ones included? Ten may be active, but making and revoking in turn can fill the list and the log. Each needs the password, so it is the person's own doing.

**Notes for the orchestrator:**

1. Project names in Activity (B1, E5): for `deferred-work.md`, if wanted; it concerns story 1.14's invitation entries as much.
2. The story that adds a reason for ending tokens (8.7) should decide what an older release shows for it after a rollback. Today the whole list would fail. For `deferred-work.md`.
3. `token_expiry` names no field in its refusal; build 10 can tell it by its code.
4. The bound of 240 for a project's name is wider than needed: the installed zod counts characters as the name rules do (the implementer's finding). It does no harm.
5. A page that was left open across the update cannot read an Activity entry of the new kinds until it is reloaded, as builds 1 and 2 noted for the settings.

## The orchestrator's verdicts (2026-12-20)

Checked: the report, `server/installation/tokenStore.ts` read in full, the other product files by the diff's summary and the report; the tests by the report. The checks were the building session's, on the tree that was merged; they were not run again. Accepted. The files changed outside the scope are tests only: accepted.

- **Question 1** (a double quote or an invisible character in a token's name): put to the product owner, since it is security and visible wording; recommended that both be refused, with a changed sentence, in build 4.
- **Question 2** (no limit on tokens made, the ended ones included): put to the product owner; recommended as an accepted limit, since each token costs the person's own password check and Activity shows every one.
- The choices the report asks to check: all twelve direction controls refused in a name (stricter than D-16 names, in its sense); the ticket table holding the account's email for up to 5 minutes, as the password change's does; a right password leaving its count raised when the writing step refuses, as the spec has it. Accepted.
- Note 1 (project names in Activity can hold a comma or a direction control): for story 1.7's rule on project names, with story 1.14's invitation entries; entered in `deferred-work.md` when the story is done.
- Note 2 (a reason for an end that a later release writes makes the list fail after a rollback): for story 8.7, which adds the reason; entered in `deferred-work.md` when the story is done.
- Note 3 (`token_expiry` names no field): build 10 tells it by its code. Note 4 (the bound of 240 for a project's name): harmless, left.
- Note 5 (a page left open across an update cannot read the new Activity kinds until reloaded): the same limit as build 2's note 1.
- Tests first: only five of the first 50 tests failed for their own rule; the 24 deliberate breaks afterwards (23 caught, the 24th harmless) are accepted in their place.
- Not shown, carried to the evidence build: Linux and CI, Cloudflare. The fixes after the review had no second review. The implementer's one Node crash at the end of a build on Windows did not come back and is not explained.
