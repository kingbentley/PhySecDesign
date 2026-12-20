---
title: 'Story 1.19, spec 10: Access tokens in My account'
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

> **Touches a secret in the page: the new token, and the password as it is typed. Build with an Opus implementer (D-1). Owns criteria 2, 3, 20, 39, 57.**
> **Draft: not ready for `bmad-build` until D-2, D-3, D-5, D-16, D-20, D-25, D-27 are ruled.** After: build 9.

## Intent

**Problem:** A person cannot make a token.

**Approach:** A fifth section of My account and a panel above it, after the pattern of the invite panel. Builds to D-2, D-5, D-16, D-20.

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
- First: a second `PanelDialog` above My account works with the dialog stack (Escape, Tab, focus back). If it does not, the panel becomes a view inside My account, as two-step set-up is; that choice goes in the record.
- The section comes after "Where you're signed in". It reads `accessTokens` when My account opens and after each change; a failed read shows its own line and leaves the rest of My account usable.
- The list is a table in its own scrolling region, as Users; ended rows are greyed by a token for muted text that still meets 4.5:1. Chips: the shared chip with a shape and a label. "Expires soon" from 7 days before.
- Create: fields with the shared `Field` and radio buttons; chosen projects as checkboxes in a labelled group with its own scroll. All input is kept after a refusal. `token_limit`, `agent_access_off` and `token_expiry` also read the section again.
- The token: in a read-only field, held only in the panel's state, `spellCheck` off, `autoComplete` off, no name a browser would keep. Copy uses `copyText`. Done, Close and Escape ask first until it was copied with the button, or selected and copied by keyboard.
- If the session ends while the token is on the screen and the same person signs in in place, the panel stays; another account or a sign-out removes it.
- No answer to Create: the line of `wording.md`, and the list is read again. Never sent twice by the page.
- Revoke asks in an inline step, as a user's detail does. Focus goes to the status line after it.
- "Sign out everywhere else" and the password change each gain their sentence.
- A token's name is drawn with its direction isolated (`<bdi>`), here and in builds 9 and 12.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- A place for the token anywhere else (a file, a QR code, a link).

**Never:**
- Put the token in the address, storage, a title, a log or an error report.
- Show Create while agent access is off.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Create, read only, all projects (2) | on; the right password | the token once, the API address, the notice; the list has it as Active |
| Chosen projects; none chosen; an administrator | the panel | by the rules; the administrator's line |
| The maximum at 30 (39) | the panel opens | 30 offered, "At most 30 days" |
| A wrong password; 10 active; turned off meanwhile | Create | its line; what was typed stays, but the password |
| Close before copying (3); after copying | Escape, Close, Done | asks; closes |
| Copy refused by the browser | Copy | the token selected, the line |
| The MCP address (D-20) | a stand-in reply with one | a second address |
| Off (20) | tokens exist | the line, no Create, Revoke works |
| Expiring in 8 and 6 days; expired; revoked by each reason | the list | chips, reasons, greyed |
| Revoke, Keep it; twice in two tabs; no answer | a row | by `wording.md` |
| The token used for real after Create | `GET /api/v1/projects` from the test | works; after Revoke, refused |
| A phone; keyboard only | all of it | reachable, 44 px targets, nothing wider than the screen |

## Files in scope

New `src/account/AccessTokens.jsx`, new `src/account/CreateTokenPanel.jsx`, new `src/account/accessTokensClient.js`; `src/account/MyAccount.jsx`, `account.css`, `accountClient.js`; new `browser-tests/access-tokens.spec.mjs`, `browser-tests/test-addresses.mjs` (the new file's number), new `tests/access-tokens-client.test.mjs`.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run build`, and `browser-tests/account.spec.mjs`, `session-in-place.spec.mjs` and the new file in both projects.

**Done:** every row passes; axe and `expectSharedClasses` on the section and both states of the panel; screenshots for the orchestrator with made-up tokens covered. Each change to an earlier test is listed in the build record with its reason.
