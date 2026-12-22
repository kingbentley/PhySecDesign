---
title: 'Story 1.19, spec 12: Tokens in Administration'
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

> **Touches access (an administrator ends another person's token); no secret. Build with an Opus implementer (D-1). Owns criteria 21; supports 8, 29.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 11.

## Intent

**Problem:** An administrator cannot see or end a person's tokens.

**Approach:** A section in the user's detail and one column in Users, from the reads of build 4b. Builds to D-3's sentence and D-21.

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
- The section sits between Sessions and Password, or before Account where Sessions is not shown. The list, chips, reasons and words come from one part shared with My account if the two are the same; it stays outside `src/ui/`, since it knows about tokens.
- Revoke asks in an inline step and behaves as the detail's other changes: the read again after it, "Read again" after no answer, one change at a time.
- A deactivated person's ended tokens are shown. Agent access off has its line.
- Users: the column "Active tokens" after Projects; an Invited row shows nothing there but a dash read as "None".
- The texts of Deactivate and Sign out everywhere, the members page's line, and the last line of the reset and the recovery page change as `wording.md` says.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Any other text of these pages.

**Never:**
- Offer an administrator a way to make a token for someone else.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| A person with 2 active and 1 expired (21) | Users; the detail | 2; three rows |
| Revoke, then Keep it; then yes | a row | nothing sent; ended, the count follows |
| One's own detail | Revoke | works; the entry says by an administrator |
| Ended meanwhile by its owner | Revoke | success; the list shows why it ended |
| Deactivate | the step; afterwards | the new sentence; all shown as Revoked |
| Agent access off | the detail | its line; Revoke works |
| A phone | the table | scrolls in its region |

## Files in scope

`src/admin/UserDetail.jsx`, `UsersTable.jsx`, `usersClient.js`, `membersClient.js`, `resetLinkClient.js`, `adminRecoveryClient.js`, `administration.css`, the part shared with `src/account/AccessTokens.jsx`; new `browser-tests/user-tokens.spec.mjs`; `tests/users-client.test.mjs`, `tests/members-client.test.mjs`, `tests/reset-link-client.test.mjs`, `tests/admin-recovery-client.test.mjs`.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run build`, and `browser-tests/administration.spec.mjs`, `user-detail.spec.mjs`, `project-members.spec.mjs`, `reset-page.spec.mjs`, `recover.spec.mjs` and the new file in both projects.

**Done:** every row passes; axe and `expectSharedClasses` on both screens. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-21)

From build 9's question 1 (`decisions.md`, "Rulings made during the builds"), part of this build, tests first:

- A token's name that contains `ssat_` is refused by the shared name rule in `shared/accessTokens.ts`, on the server and in the Create panel alike. Tests: the shared rule, the route, and the panel in `browser-tests/access-tokens.spec.mjs`.
- Ask First: the sentence for a name that is not valid (`wording.md`, "Name not valid") must say it. Approved on 2026-12-21: "Enter a name of 1 to 80 characters, without double quotes, hidden characters or an access token." as `wording.md` now has it. Build 10 was built with the earlier sentence; this build changes it wherever it stands, with the tests that pin it.
- Files added to the scope for this: `shared/accessTokens.ts`, its tests, `src/account/CreateTokenPanel.jsx` and `accessTokensClient.js` where they hold the sentence, `browser-tests/access-tokens.spec.mjs`.
- Models: the implementer and the review subagents run on Opus 5.6 at high effort (the product owner, 2026-12-21), replacing the line on models above.

## Added after build 11 (2026-12-22)

- With builds 10 and 11 both here, show in the browser what build 11 could not: after an administrator turns agent access on in Settings, My account offers Create; after it is turned off, it does not. One test in `browser-tests/access-tokens.spec.mjs` or `browser-tests/settings-agent-access.spec.mjs`.
- Any browser file that makes or sends tokens carries `test.use({ trace: "off" })`: a failed test keeps its trace and CI uploads it, and a trace holds request headers and replies.

## Added by rulings after builds 10 and 11 (2026-12-22)

The product owner's rulings of 2026-12-22 (`decisions.md`, "Rulings made during the builds"; the texts are in `wording.md`), part of this build, tests first:

- **An address that cannot be copied.** Beside a new token, the Create panel says "Could not copy. Select the address and copy it yourself." when an address cannot be copied; it says nothing now. Settings already says it.
- **The list of tokens.** The Name column stays in place while the list scrolls sideways, and the column that holds Revoke has the heading "Revoke" for screen readers only. Both belong to the part My account and the user's detail share, so both lists have them. Check it on a phone's width and with axe.
- **Revoking a token that had already expired.** The page says `"‹name›" had already expired.`, announced as the line for a revoked token is. In the user's detail too if the shared part carries the line.
- **A longest lifetime of 1 day.** The hint reads "At most 1 day."
- **Whose list it is.** The reply that lists a person's own tokens (`shared/accessTokens.ts` and the route that answers it) carries the account's id, and My account shows a list only when it belongs to the account signed in on that page; a list of another account is never shown, and the page then does what it already does when the account changed. No new text. Tests: the shared reply, the route, the client, and one browser test with a stand-in reply.
- "Enter your current password." and "Choose at least one project." stay as build 10 uses them; nothing to do.
- Files added to the scope for these: `src/account/AccessTokens.jsx`, `CreateTokenPanel.jsx`, `accessTokensClient.js`, `MyAccount.jsx` where the list is read, `account.css`, `shared/accessTokens.ts` and the server route that answers the list, with their tests (`tests/access-tokens-client.test.mjs`, the route's server tests, `browser-tests/access-tokens.spec.mjs`).
- Known from build 10, not part of this build unless it falls out of the work: the copy logic is written out in several places (to be shared in story 2.24).
