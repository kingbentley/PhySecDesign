---
title: 'Story 1.19, spec 2: The agent-access setting'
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

> **Touches access rules (who may let agents in). Build with an Opus implementer (D-1). Owns criteria none; supports 1, 24, 25, 36, 42.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: none.

## Intent

**Problem:** There is nowhere to say whether agents may connect, or for how long a token may live.

**Approach:** A fifth settings group with its own one-row table and store, after the pattern of `EmailStore`. Server only. Builds to D-15, D-17 (the values), D-20.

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
- `shared/accessTokens.ts` (new) holds the story's shared values and rules: prefix, kinds, default 90 and highest 365 days, 10 active, name rule, states. This build adds what it uses.
- `AgentAccessStore`: table `agent_access` (`id = 1`, `version`, `enabled` 0 or 1, `max_days` 1 to 365, each with a CHECK). No row reads as version 1, off, 365.
- Route `settingsAgentAccess`, POST `/api/v1/settings/agent-access`, administrator only, bound to the page's account, counted as use; input `accountId`, `version`, `enabled`, `maxDays`. Order: version (`settings_changed`), whether anything changed (none: no entry, same version), write, raise the version, one `setting_changed` for each change, the switch first.
- The settings read gains `agentAccess`: version, enabled, maxDays, `apiAddress`, `mcpAddress`. The API address is the stored public address and `/api/v1/`, never a request header. `mcpAddress` is null unless a served route is declared at `/mcp` (D-20), worked out in one shared function that takes the list of routes.
- `setting_changed` gains `agent_access` and `agent_access_max_days`; their words are in `wording.md`.
- The reply has `changes`, and `shortened` and `expired`, both 0 until build 4.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Any other group's version, order or wording.

**Never:**
- Show the group on the page before build 11; the page ignores the new part of the read.
- Cache the setting.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| New installation | the read | off, 365, version 1, the API address, no MCP address |
| On; then 30 days; then both at once | each save | version raised once each; one or two entries in the order above |
| Nothing changed | the same values | no entry, the same version |
| A stale version | any values | `settings_changed`, nothing written |
| 0, 366, 1.5, a text | `maxDays` | `invalid_input` naming it |
| A route declared at `/mcp` | a made-up route list | the MCP address on the public address |
| Access | a standard user, signed out, another account's page, another origin | the refusals of story 1.15's saves |
| An installation from before this build | no table | created on start; everything else unchanged |

## Files in scope

New `shared/accessTokens.ts`, new `server/installation/agentAccessStore.ts`; `shared/settings.ts`, `shared/activity.ts`, `shared/routes.ts`; `server/installation/Installation.ts`, `server/api/handlers.ts`; new `server-tests/agent-access-settings.test.ts`; the exact lists in `brownfield.md` section 8.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and `browser-tests/settings.spec.mjs` in both projects (the page must not change).

**Done:** every row passes; the Settings page looks and works as before. Each change to an earlier test is listed in the build record with its reason.
