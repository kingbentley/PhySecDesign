---
ticket: "12b"
title: 'Story 1.19, spec 12b: wording after build 12'
type: 'feature'
created: '2026-12-22'
status: 'done'
route: 'dispatch'
baseline_revision: '7ee6254'
story_key: '1-19-personal-access-tokens-for-agents'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/tickets/story-tokens-in-administration-plan.md'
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
4. **Before a reset or a recovery** (texts approved by the product owner, 2026-12-22, sent by the orchestrator during the build). The hint under "Issue a reset link" reads "The current password keeps working until the link is used. The link works once, for 24 hours. Using it revokes their access tokens." The recovery page's introduction reads "This code resets the password and two-step verification of ‹name› (‹email›) on ‹installation›, and revokes the account's access tokens. It works until ‹time›.", its values filled in as the page fills them now.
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
| Before a reset link is used | the hint under "Issue a reset link" | the new hint |
| Before a recovery code is used | the recovery page's second step | the new introduction |
| The list scrolled sideways | a phone's width, light and dark | the line beside Name; axe passes |

## Files in scope

`src/admin/UserDetail.jsx`, `src/admin/usersClient.js`, `src/account/AccessTokenList.jsx`, `src/account/AccessTokens.jsx`, `src/account/access-token-list.css`; `tests/users-client.test.mjs`, `tests/access-tokens-client.test.mjs`; `browser-tests/user-tokens.spec.mjs`, `access-tokens.spec.mjs`, `user-detail.spec.mjs`, `token-list-helpers.mjs`. For item 4: `src/admin/adminRecoveryClient.js`, `tests/admin-recovery-client.test.mjs`, `browser-tests/recover.spec.mjs`, and `browser-tests/user-detail-security.spec.mjs`, which pins the hint.

## Tasks & Acceptance

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run build`, and `browser-tests/user-tokens.spec.mjs`, `access-tokens.spec.mjs`, `user-detail.spec.mjs`, `account.spec.mjs`, `recover.spec.mjs` and `user-detail-security.spec.mjs` in both projects.

**Done:** every row passes; axe and `expectSharedClasses` on both screens; `wording.md` holds each new line. Each change to an earlier test is listed in the build record with its reason.

## Build record

Building on branch `claude/story-1-19-build-12b-89875e`, from `story/1.19` at `e53477f` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run. Read first: `site-studio/AGENTS.md`; the build record of `stories/12-tokens-in-administration.md`.

**Models:** the implementer and every review subagent run on Opus 5.6 at high effort (the product owner).

### Code Map (2026-12-22)

- `src/admin/UserDetail.jsx`: `Step` (question, detail, `kept`, `self`), `askRevoke` and `askedToken` (`{ id, name }`), `isSelf`, `tokensSection`. `src/admin/usersClient.js`: `SECURITY_MESSAGES.tokens`, `DETAIL_MESSAGES.confirmEmail` and `confirmSignOut`, whose last sentence is the one item 3 adds.
- `src/account/AccessTokens.jsx`: `RevokeStep`, `ask` and `asked`. `src/account/AccessTokenList.jsx`: the shared list, its `label` and `labelledBy`, `RevokedText`; it writes dates with `expiryWording` (`src/admin/invitationRules.js`). `src/account/access-token-list.css`: the Name column is `.access-tokens-table tr>th:first-child`; `--color-border` is the theme's border colour.
- Tests that hold what changes: `tests/users-client.test.mjs` (the email step's text; the section's text); `browser-tests/user-tokens.spec.mjs` (`NONE` on the administrator's own detail in "Agent access off"; "the section, and the list in it" counts two regions of one name; "One's own detail"); `browser-tests/user-detail.spec.mjs` (the email step, active and deactivated); `browser-tests/access-tokens.spec.mjs` (Revoke's question; the phone); `browser-tests/token-list-helpers.mjs` (`expectNameStaysInPlace`, used by both lists).

### How the building session reads the points the spec leaves open

- **Item 4** was held at first and joined while the implementer was at work. The hint is drawn in one place, for an active person who is not the administrator themself (`UserDetail.jsx`, the Password section), so it is never shown where it would be untrue.
- **One's own detail** is the page's `isSelf`. Only the three texts of item 1 differ there: "All of their projects", the line while agent access is off and the email step's added sentence stay as for another person.
- **The Created line** is a paragraph of its own between the question's heading and the text, drawn like that text. The date is written by the list's own function, from the token as it was listed when Revoke was pressed. The step's heading stays the question alone, and focus stays on it.
- **The list's name** comes by the existing `label`. `labelledBy` then has no use and goes: a shared part has an option only for a use that exists.
- **The line beside Name** is 1 px in `var(--color-border)` on the side of the other columns, on the head and every row, always there (also before the list is scrolled), and moves with the cell. The other cells get none.
- **"Light and dark":** the app has one theme and no dark one (`src/theme/tokens.css`; story 1.20 leaves a dark theme out). The test asks for both colour schemes from the browser, and expects the line in the theme's border colour, and axe to pass, in each.

### Rules for this build

As "Rules for this build" in `stories/12-tokens-in-administration.md`, all of them, with these differences: change nothing in `site-studio/deploy/` either, where another session is working; the implementer's checks are `npm run typecheck`, `npm test`, `npm run build`, and after that build the browser files `user-tokens`, `access-tokens`, `user-detail`, `account`, `recover` and `user-detail-security` in `chromium` and `webkit-iphone`. The machine is shared and can be slow: run what does not depend on each other at the same time, in the background when it can take longer than two minutes, and never a browser run beside a build. Tests first, truly: see each new or changed test fail for the right reason before the product code, and record it; one that passes at once is shown by a break, restored afterwards.

### What was built (2026-12-22)

- **One's own detail:** `SECURITY_MESSAGES.tokens` has `ownNone`, `ownList` and `ownRevokeDetail`, chosen by `isSelf`. The rest is as for another person.
- **"Created ‹date and time›.":** a small export of the shared list, `CreatedText`, used by My account's `RevokeStep` and by the detail's `Step` (its new, optional `text.created`). The focused heading names it by `aria-describedby`, so that it is read with the question (review, B3 and E2).
- **The email step** has the added sentence for an active person only.
- **The reset link's hint and the recovery page's introduction** have the approved texts.
- **The list's name** comes by `label` alone; `labelledBy` is gone.
- **The line beside Name** is one declaration in `access-token-list.css`.

### Tests first, and what was broken to show the rest

As the implementer reported it: 4 unit tests and 11 browser tests (`chromium`) failed on the missing text, name or line before the product code reached the build. "Deactivated email" and "Agent access off" passed at once, since what they check did not change; each was shown by a break. Eight breaks were made in two groups, chosen so that no test met two of them, and all were noticed: the tokens sentence for a deactivated person; one's own Revoke text; one's own empty text shown to others; the wrong token's date, in each page; the line on every column; the two list names swapped; a wrong border colour. The source was restored after them (the same diff by hash).

### Earlier tests changed

| Test | Change | Reason |
|---|---|---|
| `tests/users-client.test.mjs`, `tests/admin-recovery-client.test.mjs`, `browser-tests/recover.spec.mjs`, `user-detail-security.spec.mjs` | the new texts | items 3 and 4 |
| `browser-tests/user-detail.spec.mjs`, "Email", "Self", "Deactivated email" | the whole email step's text; on one's own detail too; a deactivated person's names no tokens | item 3 |
| `browser-tests/user-tokens.spec.mjs`, "A person with 2 active and 1 expired" | one region is named "Access tokens" where there were two, and the list has its own name; Revoke's question is compared paragraph by paragraph | items 2 and 5 |
| the same, "One's own detail" | also the empty list, the list's name and Revoke's text | item 1 |
| the same, "Agent access off" | the person without tokens is a third one: on one's own detail the empty list now has another text | item 1 |
| `browser-tests/access-tokens.spec.mjs`, "Revoke, Keep it" | the question is compared paragraph by paragraph | item 2 |
| `browser-tests/token-list-helpers.mjs`, `expectNameStaysInPlace` | also the line, and axe, with either colour scheme asked for | item 6 |
| `browser-tests/access-tokens.spec.mjs`, `answerTokens` | the read behind the stand-in list may be cut off while its body is read, not only before it | not of this build's items: "A phone; keyboard only" of build 10 failed so once in each project ("Response has been disposed"), as the test ended. A wrong list cannot be hidden by it: without its account id the page refuses one |

The review's two patches: the heading's description (B3, E2) was first seen missing by `expectCreatedLines` on both screens; the token sent in Administration (B6) was shown by a break that sent the other token's id.

### Known limits

- Two tokens of one name made in the same minute have the same Created line: the date is written as the list writes it, to the minute (item 2).
- "Light and dark" shows only that the look holds when a browser asks for dark: the app has one theme.

### Not shown

A real screen reader, a real phone, the whole browser suite (CI's).

### Models

From the session's own records of each subagent: the implementer, the Blind Hunter, the Edge Case Hunter and the Verification Gap Reviewer each ran on `claude-opus-5-6` at effort `high`. The building session itself ran on `claude-opus-5-6`.

### Checks (2026-12-22, by the building session, on the final code)

| Check | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test` | 1,563 passed, 0 failed |
| `npm run build` | exit 0 |
| `user-tokens`, `access-tokens`, `user-detail`, `account`, `recover` and `user-detail-security`, in `chromium` and `webkit-iphone`, in one run | 302 passed, 0 failed, none flaky or skipped |

An earlier run of the six files by the implementer had 301 passed and 1 failed, and an old flake showed; both are test matters. The flake is the last row of "Earlier tests changed". The failure: once, in `webkit-iphone`, the list had not scrolled when Revoke took focus. The first form of the line's check put an element in the page to read the colour; without it the failure has not come back, in 20 repeats by the implementer nor in the run above. It did not come back in 20 repeats of the helper as it was before this build either, so the cause is likely, not proven.

## Review Triage Log

Round 1, 2026-12-22, on the diff from `e53477f` without this file. B: Blind Hunter; E: Edge Case Hunter; V: Verification Gap, which found no gap (V1 is its "Other finding"). Nothing was sent back to the spec or the intent.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| B1 | Whoever opens a reset link is not told beforehand that using it revokes their access tokens: neither the reset page, the reset email nor the notice says so | medium | question in the report | Real: `ResetPasswordPage.jsx`'s lead and `resetMessage` and `resetNoticeMessage` do not name tokens; the page says it after the reset. True since build 4, not caused here; its cure is a text, which this spec keeps for the product owner. |
| B2 | The README's list of what a recovery code does leaves out the tokens | low | deferred to build 14 | Real (`README.md`, the recovery section), since build 4. Build 14 writes the README and names it in its files. |
| B3 | Nothing ties the Created line to the question that takes focus | medium | patch | Real: the group is named by the heading alone, so with two tokens of one name a screen reader says the same words for both. |
| B4 | Outside the question two tokens of one name are still alike: the rows' buttons, and the line after a revoke | low | rejected | Real, but each button is in its own row with its dates, and after a revoke the row itself says Revoked. The cure is more text, and the ruling was for the question. |
| B5 | Two tokens of one name made in the same minute have one Created line | low | rejected | Real and rare. The spec has the date written as the list writes it; a second detail would be another text. Under "Known limits". |
| B6 | In Administration no test shows that the one confirmed of two tokens of one name is the one sent | medium | patch | Real: the test ended with Keep it, and the page keeps the asked token in a state and in a ref. |
| B7 | The check in both colour schemes cannot fail for a reason of the scheme | low | rejected | True today, and written in this record and in the helper; the matrix asks for both, and the check guards a later dark theme. |
| B8 | `expectNameStaysInPlace` leaves the colour scheme emulated | false | rejected | It ends with `light`, which is what the tests run with: neither the Playwright configuration nor its devices set another. |
| B9 | The border check needs the token written as `#rrggbb` | false | rejected | It is written so (`tokens.css`); written otherwise the check fails loudly on `edge`. Reading the colour from an element put in the page was tried, and may have disturbed the scroll. |
| B10 | The test stand-in's wider `catch` hides a reply that is not JSON | false | rejected | It hides none: the list then has no account id, the page refuses it, and the test fails. A failed fetch was already treated so. Its reason is under "Earlier tests changed". |
| B11 | "You have no access tokens." and "Your access tokens" are written in two places | low | rejected | Each is held to `wording.md` by its own page's tests, so neither drifts unnoticed. Texts are the pages' own; only the list is shared. |
| E1 | As B5 | low | rejected | With B5. |
| E2 | As B3 | medium | patch | With B3. |
| V1 | As B2; also the header comment of `scripts/recover-administrator.mjs` | low | deferred to build 14 | With B2. The comment has the same gap. |

## The orchestrator's verdicts (2026-12-22)

Read: the report and the whole product diff (`src/`, the style included). Not read: the tests line by line. Merged with one conflict, in this file's item 4, where both sides had written the same approved texts; the build's version was taken.

- **Models:** the implementer and the three reviewers on Opus 5.6 at high effort, as instructed. Accepted.
- **Review:** 14 findings; 3 fixed (two problems), 8 rejected, 3 passed on. The rejections are accepted. The fixes were read by the building session only.
- **The shared list's `labelledBy` prop removed,** as nothing uses it: accepted.
- **The old flake of build 10** ("Response has been disposed") fixed in a test's stand-in, outside this build's items: accepted.
- **One earlier `webkit-iphone` failure** (the list did not scroll when Revoke took focus) with a likely cause that is gone, not proven: noted for the whole-story review and CI.
- **Two tokens of one name made in the same minute** have one Created line: a known limit, to `accepted-limits.md`.
- **Passed on to build 14:** the README's recovery section and the header comment of `scripts/recover-administrator.mjs` say nothing of access tokens.
- **Not shown:** the whole browser suite (CI); server tests (no server code changed); a real screen reader; a real phone; the line beside Name looked at by a person. The tree of builds 12b and 13 together was tested by neither session.
- **Put to the product owner:** whether the reset page says beforehand that using the link revokes the account's access tokens.
