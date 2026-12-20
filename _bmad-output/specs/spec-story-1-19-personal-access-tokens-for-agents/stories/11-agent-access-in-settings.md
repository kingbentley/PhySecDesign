---
title: 'Story 1.19, spec 11: Agent access in Settings'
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

> **Touches an access setting; no secret. Build with an Opus implementer (D-1). Owns criteria 1; supports 38.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 10.

## Intent

**Problem:** An administrator cannot turn agent access on.

**Approach:** A fifth group on the page, with the save, stale and no-answer behaviour of the others. Builds to D-17 and D-20.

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
- After Maps, in the same pattern: version, errors, status, Reload, unsaved input kept.
- The switch is a pair of radio buttons, as the page's other choices. Days are a whole number in a text field.
- Turning off, and a lower maximum, each ask first with the page's `ConfirmDialog`; both at once ask once, the turning-off question with the second text under it. Raising, or turning on, saves at once.
- The saved line lists the changes and the counts of build 4.
- The addresses are read-only fields with Copy, using the shared field and `copyText`; the MCP one only when the read gives it.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- A new dialog or switch component.

**Never:**
- Show a person's tokens here.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Turn on (1) | a new installation | saved; My account offers Create |
| Turn off | on, then Keep it on; then yes | nothing sent; saved, with the sentence |
| 365 to 30 with tokens | yes | the counts in the saved line |
| 30 to 365 | save | no question |
| Off and lower together | save | one question with both texts |
| 0, 366, "ten", empty | days | the field's line; nothing sent |
| Stale; no answer; demoted meanwhile | save | as the other groups |
| A stand-in reply with an MCP address | the group | both addresses |

## Files in scope

`src/admin/SettingsPage.jsx`, `settingsClient.js`, `settings.css`; new `browser-tests/settings-agent-access.spec.mjs`; `tests/settings-client.test.mjs`, `tests/settings-rules.test.mjs`.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run build`, and `browser-tests/settings.spec.mjs` and the new file in both projects.

**Done:** every row passes; axe and `expectSharedClasses` on the page. Each change to an earlier test is listed in the build record with its reason.
