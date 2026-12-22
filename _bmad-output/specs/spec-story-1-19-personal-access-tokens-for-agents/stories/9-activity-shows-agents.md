---
title: 'Story 1.19, spec 9: Activity shows agents'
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

> **Touches no secret or access rule; the log's reader and a screen. Build with an Opus implementer (D-1). Owns criteria 23; supports 19, 22.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 8.

## Intent

**Problem:** The log keeps how an actor acted and shows it nowhere; the export would show raw JSON.

**Approach:** The read answers the token's name, the shared words use it, and the read and the page gain one filter. Builds to D-18 and D-19.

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
- `activityActor.via` becomes null or `{ tokenId, tokenName }`, read from the stored text. Text this version cannot read is answered as null and the entry is still shown.
- `describeEntry`'s Who adds " via agent ‹name›"; the page draws the robot icon (`aria-hidden`) beside it. The export's Who has the words and its Via column the token's name, made safe against spreadsheet formulas as the other cells are.
- The four kinds of D-18 and the actor kind `installation` are worded as `wording.md` says. Build 3 and 4 have their details; this build checks all words together.
- The read takes `agents=true`; with it only entries with a `via`. Combined with the other filters, the cursor and the export. A partial index on those entries, made if absent.
- The page: a checkbox with the shared field classes after Kind, in the form's state, Apply and Clear as the others.
- Browser tests: entries made by a token cannot come from a real route in Epic 1, so the read's reply is given by the test for those, and the server test stores real ones through `ActivityLog.append`. The token's own entries (created, revoked) are made for real.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Any change to an entry already stored.

**Never:**
- Filter in the page what the server did not.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Entries by a person and by a token; filter on, off | the read | only the token's; all |
| The filter with a person, a kind, dates, a second page, an export | each | both hold |
| A token's name with `=`, a quote, a comma, right-to-left text | the export and the page | safe in the file; as typed on the page |
| A stored `via` this version cannot read | one entry | shown without it |
| Each new kind | every reason and actor | `wording.md`'s words |
| The page (23) | checkbox by mouse and keyboard; Clear; a phone | filtered; reset; nothing wider than the screen |

## Files in scope

`shared/activity.ts`, `server/installation/activityLog.ts`, `server/api/handlers.ts`; `src/admin/ActivityPage.jsx`, `activityClient.js`, `activityRules.js`, `activityExport.js`, `activity.css`; new `server-tests/activity-agents.test.ts`, new `browser-tests/activity-agents.spec.mjs`; `tests/activity-describe.test.mjs`, `activity-export.test.mjs`, `activity-page-rules.test.mjs`.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and `browser-tests/activity.spec.mjs` and the new file in both projects.

**Done:** every row passes; axe and `expectSharedClasses` on the page. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-21)

These come from build 8's questions (`decisions.md`, "Rulings made during the builds") and are part of this build, each with tests first.

- **A token in an operation identifier.** The shared `operationIdField` (`shared/accessTokens.ts`) refuses an identifier whose part after the dot contains `ssat_`: `invalid_input` with the field `operationId`, nothing stored, no new text. Tests: the shared field; the route (`server-tests/token-operations.test.ts`); and in `server-tests/token-secrets.test.ts` a time followed by a whole token, which is refused and stands in no table and no log. The two comments that call the case open (`server/objects/tokenOperations.ts`, `server-tests/activity-secrets.test.ts`) are corrected.
- **The sentence of `operation_expired`** (`shared/refusal.ts`) becomes "Operation identifier expired: the time in operationId is more than 24 hours old. This request changed nothing, but an earlier one with the same operationId may have been applied." as `wording.md` now has it. The tests that pin the sentence change with it.
- **Files added to the scope for these two:** `shared/accessTokens.ts`, `shared/refusal.ts`, `server/objects/tokenOperations.ts`, `server-tests/token-operations.test.ts`, `server-tests/token-secrets.test.ts`, `server-tests/activity-secrets.test.ts`.
- **Models.** The implementer and the review subagents run on Opus 5.6 at extra high effort (the product owner, 2026-12-21). This replaces the line on models above.
- **The server tests.** Run the whole of `npm run test:server` at the default number of workers first. If it does not pass, say which tests failed, run them on their own, then run the whole with `--maxWorkers=6`, and report each result.