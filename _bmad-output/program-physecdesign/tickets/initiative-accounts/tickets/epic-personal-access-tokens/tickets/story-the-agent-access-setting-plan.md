---
ticket: 2
title: 'Story 1.19, spec 2: The agent-access setting'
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

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and `browser-tests/settings.spec.mjs` in both projects (the page must not change).

**Done:** every row passes; the Settings page looks and works as before. Each change to an earlier test is listed in the build record with its reason.

## Build record

Building on branch `claude/story-1-19-build-2-020605`, from `story/1.19` at `c614ce5` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run.

How the building session reads the points the spec leaves open:

- **`shared/accessTokens.ts`** gets only what this build uses: the lowest and highest maximum (1 and 365 days), the values with no row (off, 365) and the field for the days. The prefix, kinds, default lifetime, limit of 10, name rule and states come with the builds that use them. It imports neither `settings.ts` nor `routes.ts`, so that both may import it.
- **The group and the save's input and reply** are in `shared/settings.ts` beside the other groups' (`agentAccessGroupReply`, `settingsAgentAccessInput`, `settingsAgentAccessReply`). The save answers `{ agentAccess, changes, shortened, expired }`; `agentAccess` is the whole group as the read gives it, its addresses included, as the other saves do. `changes` has at most 2. `shortened` and `expired` are whole numbers from 0, with no upper bound that a later build could break, since a reply is checked after its work is committed. The two addresses' schemas must likewise take every stored public address, the longest too, also one that set-up stored with `http://`.
- **The one function for the addresses** is in `shared/routes.ts`, beside `API_PREFIX` and `MCP_PATH`: it takes the public address and a list of routes and answers `apiAddress` and `mcpAddress`. The product passes `SERVED_ROUTE_LIST` (`shared/testRoutes.ts`), the list the router answers from. Its list parameter has no default, so that a test gives a made-up one. A route counts when its path is exactly `MCP_PATH`.
- **`AgentAccessStore`** gets the storage, `SettingsStore` (the public address, `recordChanges`) and nothing else. The group is worked out at each call; nothing is kept in memory.
- **The words:** label "Agent access" with values On and Off, label "Longest token lifetime" with the existing words for days ("1 day", "30 days"). These are the "Activity, Detail" sentences of `wording.md`. The page's own sentences come with build 11.
- **The route's summary** is `wording.md`'s, word for word, the part about shortening included, which build 4 makes true. The settings read's summary stays as it is: "each group's values and version" covers the new group, and no other text is approved.
- **The page:** no file in `src/` changes. If the page's check of the read makes one necessary, report it.
- **Tests with exact lists** (route classes, declarations, operations, the settings' labels, reply shapes, the columns of `activity-secrets.test.ts`) gain the new entries and nothing else changes in them. `tests/access-checks.test.mjs` credits a use to the declaration above it: place the new code so that its list need not change, if that is natural.
- **"An installation from before this build"** is tested by dropping the table from an installation with data in the other settings tables and starting the object again.
- **Access** is tested on the real route through the Worker: signed out, a standard user, another account's page, another origin, and that the save counts as use.

Rules for this build: nothing made up as a password, code, key, token or cookie is printed, also not by a failing check. No Wrangler deploy or Cloudflare call. Commit and push nothing; do not touch `_bmad-output/`, `site-studio/README.md`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Start no subagent. Run every command in the foreground. Write the new tests first and see them fail. Browser files by full path with forward slashes, `--output` in a folder outside the repository, never the whole suite. Report a contradiction or a gap instead of filling it.

### Built 2026-12-19

By `bmad-build` (BMAD 6.12.4). Implementation and review fixes by one subagent on `opus` (it reported Opus 5.5; no effort named); the three reviewers on `opus` at medium effort, as asked. `sprint-status.yaml` and `deferred-work.md` were not changed.

- **Tests first:** the new file was run before the code and failed as a whole, because the store's module was missing; no single check was seen to fail on its own (the implementer's report). The four tests added in the review passed on their first run.
- **Outside the files in scope:** `server/installation/settingsStore.ts`, the type `read()` answers and three comments, since the settings read has a new part. No file in `src/` changed.
- **Earlier tests changed,** each only by the new entry:
  - the lists of routes, classes, page binding, cookies, origin and use: `route-classes`, `signin-declarations`;
  - the lists and sweeps of the object's operations: `account-store`, `setup-store`, `signin-store`, `invitation-store`, `two-step-store`;
  - the sweeps over every route: `invitation-routes`, `two-step-routes`, `two-step-everyone`;
  - the table list: `activity-secrets` (the new table holds no secret);
  - the read's shape: `settings-store`, `email-settings`, `tests/settings-rules.test.mjs`, which also has the names, labels and words, and "thirteen values" in a title that said eleven;
  - two sentences and the detail's bounds: `tests/activity-describe.test.mjs`.

**Checks** in `site-studio/`, run by the building session on the final code (Windows): `npm run typecheck` clean; `npm test` 1,490 passed; `npm run test:server` 103 files, 2,102 passed; `npm run build` passed; `browser-tests/settings.spec.mjs` 44 passed, in `chromium` and `webkit-iphone` together. The `smoke:selfhost*` scripts were not run: nothing they exercise changed.

**Not shown:** Linux and CI; Cloudflare; the MCP address through the real read, since no route is at `/mcp` (only the shared function was given a made-up list). The fixes after the review had no second review.

## Review Triage Log

B: Blind Hunter, E: Edge Case Hunter, V: Verification Gap. All 14 findings.

| Finding | Verdict | What was done |
|---|---|---|
| B1: the route's summary says that existing tokens are shortened, which is not so until build 4; nothing ties the two zeros to build 4 | low | Not changed: the summary is the approved wording for builds 2 and 4, no token exists before build 3, and build 4's matrix tests the counts |
| B2, E1: a Settings page left open across the update refuses the new read until it is reloaded | low | Not changed: the read is strict on purpose, stories 1.17 and 1.18 added to it in the same way, and no installation in real use exists. Note 1 |
| B3: the page client's unit test has no `agentAccess` in its made-up read | low | Rejected: that test uses a stand-in schema, so it would show nothing. The page with the real read is shown by `settings.spec.mjs` |
| B4: the settings read's summary does not name agent access or the addresses | low | Not changed: no such text is approved. Question 1 |
| B5: the schema of the two addresses takes any path and has no greatest length | low | Rejected: the server alone makes both values, and a tighter bound could refuse a reply after its work is committed |
| B6: a change of the public address was tested through SQL or with a restart only | medium | Fixed: a test through the Installation save |
| B7: no test that a save and its entries are one step | medium | Fixed: a test with the first, and the second, entry failing. The behaviour was right (`transactionSync`) |
| B8: no test of two saves at once | medium | Fixed: a test |
| B9: the input tests left out `version` and unknown keys | low | Fixed: cases added |
| B10: `INSERT OR REPLACE` would reset a column that a later build adds | low | Fixed: `ON CONFLICT DO UPDATE`, as the other settings |
| B11: `invitationDaysWords` now words a token's lifetime too | low | Rejected: the words are the same, its comment says so, and a new name would change `src/` |
| E2: an Activity page left open across the update refuses a page of entries that holds one of the new settings | low | Not changed: so for every setting added before. Note 1 |
| V1: no test would notice if the store gave the function another list than the served routes | medium | Cannot be shown before a route exists at `/mcp`. Note 2 |

**Questions for the product owner:**

1. Should the settings read's summary name agent access and its addresses? It says "each group's values and version" today and is not shown anywhere before Epic 11 describes the API.
2. Should agent access be allowed to be turned on while the stored public address begins with `http://` (set-up allows such an address)? The spec sets no rule, so the save accepts it and the API address shown begins with `http://`: an agent that uses it sends its token unencrypted. On Cloudflare the server refuses such a request, after the token was sent; self-hosted, the server does not refuse it and leaves HTTPS to the web server in front. Email refuses to be turned on in this case (`email_needs_https`). No token is accepted before build 5, so this can be settled in build 5 or 11.

**Notes for the orchestrator:**

1. A Settings or Activity page that was loaded before an update and is still open can say that it could not load, until it is reloaded. Every story that adds to these replies does this. For `accepted-limits.md` or `deferred-work.md`, if wanted.
2. The Epic 11 story that declares `/mcp` should check the MCP address through `GET /api/v1/settings` in `agent-access-settings.test.ts`. The tests that expect no address there will fail then, if the wiring is right. For `deferred-work.md`.

## The orchestrator's verdicts (2026-12-19)

Checked: the report, and the diff of the product code (`server/`, `shared/`) read in full; the tests by the report's summary. The checks were the building session's, on the tree that was merged; they were not run again. Accepted. The change to `server/installation/settingsStore.ts`, outside the files in scope, is a type and comments that the new part of the read needs: accepted.

- **Question 2** (agent access turned on while the public address begins with `http://`): put to the product owner, since it is a matter of security; recommended that the save refuse it as the Email save does, settled before build 5 accepts any token.
- **Question 1** (the settings read's summary): left as it is. The Epic 11 story that describes the API words the summaries it publishes. Claude, accepted on the product owner's instruction.
- **Note 1** (a Settings or Activity page left open across an update cannot read the new reply until it is reloaded): a limit of this story, as of stories 1.17 and 1.18; entered in `accepted-limits.md` when the story is done.
- **Note 2** (the MCP address through the real settings read): for the Epic 11 story that declares `/mcp`; entered in `deferred-work.md` when the story is done.
- B1 (the route's summary speaks of shortening before build 4 does it): accepted; build 4 makes it true and no token exists before build 3.
- Not shown, carried to the evidence build: Linux and CI, Cloudflare. The fixes after the review had no second review. Tests first: the new file failed as a whole, not check by check.
