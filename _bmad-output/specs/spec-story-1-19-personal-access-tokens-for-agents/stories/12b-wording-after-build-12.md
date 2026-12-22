---
title: 'Story 1.19, spec 12b: wording after build 12'
type: 'feature'
created: '2026-12-22'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '7ee6254'
story_key: '1-19-personal-access-tokens-for-agents'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-19-personal-access-tokens-for-agents/stories/12-tokens-in-administration.md'
---

> **Touches visible text and one style; no secret, no access rule. Written by the orchestrator on the product owner's rulings of 2026-12-22 on build 12's questions (`decisions.md`, "Rulings made during the builds").** After: build 12. Beside: build 13, which touches other files.

## Intent

**Problem:** Build 12's review found six places where the approved texts did not fit, and a cut edge in the list.

**Approach:** The six small changes below, tests first. No new behaviour beyond them.

## Boundaries & Constraints

**Rules of the story (every build):** as in `stories/12-tokens-in-administration.md`, with the implementer and the review subagents on Opus 5.6 at high effort (the product owner, 2026-12-21).

**Always:**
1. **One's own detail** (the administrator looks at their own account in Administration): Revoke's text is "It stops working at once and cannot be turned on again." without "They are not told."; an empty list says "You have no access tokens."; the list is named "Your access tokens" for assistive technology, as in My account. Everything else there stays as for another person.
2. **Revoke's question, in My account and in a user's detail:** under the question, before the text, the line "Created ‹date and time›.", the date written as the list writes it.
3. **The email change step in a user's detail,** where it says that every session ends: the sentence "Their access tokens keep working; revoke them under Access tokens." is added at the end. An account that is told nothing about sessions (not active) is told nothing about tokens either.
4. **Before a reset or a recovery (approved 2026-12-22, sent to the build session by message).** The hint under "Issue a reset link": "The current password keeps working until the link is used. The link works once, for 24 hours. Using it revokes their access tokens." The recovery page's introduction: "This code resets the password and two-step verification of ‹name› (‹email›) on ‹installation›, and revokes the account's access tokens. It works until ‹time›."
5. **The list in another person's detail** is named "Their access tokens" for assistive technology, in place of the section's heading.
6. **The Name column** that stays in place has a thin line in the border colour (a theme token) on its inner edge, in both lists, in both colour schemes.

**Ask First:** any other text.

**Never:** change what a change does, or the shared part's props beyond what items 1, 2 and 5 need. The shared list stays stateless: the page passes the texts in.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| One's own detail, no tokens | the section | "You have no access tokens." |
| One's own detail, Revoke | the step | the text without "They are not told."; the list named "Your access tokens" |
| Another person's detail | the list; Revoke | named "Their access tokens"; "They are not told." stays |
| Two tokens of one name | Revoke on each, in both pages | each question shows its own "Created ‹date and time›." |
| Email step, active person | the step | the added sentence |
| Email step, deactivated person | the step | no sentence on sessions or tokens |
| The list scrolled sideways | a phone's width, light and dark | the line beside Name; axe passes |

## Files in scope

`src/admin/UserDetail.jsx`, `src/admin/usersClient.js`, `src/account/AccessTokenList.jsx`, `src/account/AccessTokens.jsx`, `src/account/access-token-list.css`; `tests/users-client.test.mjs`, `tests/access-tokens-client.test.mjs`; `browser-tests/user-tokens.spec.mjs`, `access-tokens.spec.mjs`, `user-detail.spec.mjs`, `token-list-helpers.mjs`. For item 4, once its texts come: `src/admin/adminRecoveryClient.js`, `tests/admin-recovery-client.test.mjs`, `browser-tests/recover.spec.mjs`.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run build`, and `browser-tests/user-tokens.spec.mjs`, `access-tokens.spec.mjs`, `user-detail.spec.mjs`, `account.spec.mjs` (and `recover.spec.mjs` if item 4 was built) in both projects.

**Done:** every row passes; axe and `expectSharedClasses` on both screens; `wording.md` holds each new line. Each change to an earlier test is listed in the build record with its reason.
