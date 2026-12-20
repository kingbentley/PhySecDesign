---
title: 'Story 1.19, spec 13: The run on Cloudflare'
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

> **Touches a deployed installation, a token and an administrator's password, all made up for the run. Build with an Opus implementer (D-1). Owns criteria 54; supports 32.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`. The run needs the product owner's go-ahead on the day.** After: builds 1 to 12.

## Intent

**Problem:** That a count in one object's memory holds for requests over several connections is shown only on this machine.

**Approach:** A script tried against fakes first, then run once with the product owner. Builds to D-24 as ruled. **The run needs the product owner's go-ahead on the day, and their presence. The script and its tests need neither.**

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
- `deploy/acceptance/tokens.mjs`, on the parts of `sessions.mjs` and `two-step.mjs`: checks the account and that `site-studio-test-19a` does not exist; deploys; sets up; turns agent access on; makes one read-only token; sends 360 reads of `GET /api/v1/projects` at once over at least six connections, all started within 20 seconds; counts the answers; sends one request with a made-up value, never the real token, starting `ssat_` in its address, made so that Cloudflare's own guess would not hide it (fewer than two digits).
- Passes when exactly 300 answered 200 and 60 answered 429, each with a `Retry-After` from 1 to 60, and nothing else came back. If the requests took longer than 60 seconds, the run shows nothing: it waits a minute and tries once more.
- The product owner looks in Cloudflare's log for the request with the made-up value and answers "hidden" or "shown".
- The Worker is deleted in a `finally`, also after a failure or a first Ctrl+C, and its absence checked. The script prints the Worker's name at the start, for deletion by hand.
- The password and the token live in memory. The record holds counts, the spread of the waits, times and versions only.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- The go-ahead, on the day.
- A second run, another account, another name.

**Never:**
- Run against anything but the test account.
- Put the token, the password or a cookie in the output, the record or a command line.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| The fakes: all well | 300 and 60 | pass; the Worker deleted |
| 301 accepted; a 500 among them; a 429 without `Retry-After` | each | fail, with the reason |
| Slower than a minute | once; twice | again after a minute; "shows nothing" |
| Failure at each step; Ctrl+C | each | the Worker deleted, or its name printed |
| The output and the record searched for the made values | all of the above | none |

## Files in scope

New `deploy/acceptance/tokens.mjs`, new `deploy/acceptance/tokens-record.mjs`, the record in `deploy/acceptance/runs/`; new `tests/acceptance-tokens.test.mjs`.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`.

**Done:** the script passes against fakes; after the go-ahead, the run's record is committed and its result ruled. Without a go-ahead the build stops there and says so. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-20)

From build 5, see `decisions.md`, "Rulings made during the builds". In scope for this build:

- Check that Wrangler accepts `"redact_query_string": true` under `observability` in `deploy/cloudflare/wrangler.jsonc` (build 5 wrote it without a Wrangler call), and that Cloudflare's log of a request with a query string shows none. If the setting is not known or does not do this, say so in the report and propose the right one; do not guess.
