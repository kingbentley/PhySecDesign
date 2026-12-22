---
title: 'Story 1.19, spec 14: Evidence'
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

> **Touches no product code, secret or access rule. Build with an Opus implementer (D-1). Owns criteria 52, 56.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: all.

## Intent

**Problem:** The story's proof is spread over fourteen builds.

**Approach:** `evidence.md` in this folder, as story 1.18's, and the documents. Reads and runs; changes no code.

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
- One row for each of the 57 criteria: the test as it is named today, the command, the result; criteria 40 and 49 say why they have none here. What is not shown is said.
- Each row marked Taken in `deferred-intake.md`, with its test. Each "dated line", as it was written to `deferred-work.md` at the freeze, checked against what was built.
- The README's section (`wording.md`).
- The proposed text for `accepted-limits.md`, in `evidence.md`, for the orchestrator.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- A missing test: it goes back to its build's owner, not into this one.

**Never:**
- Mark a criterion shown by a test that was not run on this commit or the one named.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Each criterion | its test or record | named, run, result |
| Criterion 52 | the object's operations | none is on a restore path, as 1.15's D-16 |

## Files in scope

New `evidence.md` here; `acceptance-trace.md` (a Result column); `site-studio/README.md`.

## Tasks & Acceptance

- [ ] Tests first, from the matrix, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`, and the browser files of builds 9 to 12 in both projects. The whole browser suite's result is CI's.

**Done:** 57 rows with results; nothing unexplained. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-19)

From build 1, see decisions.md, "Rulings made during the builds". In scope for this build:

- The README's `TRUSTED_PROXIES` text warns against listing whole networks (D-11).
- Correct the out-of-date comments on the client's address in `deploy/selfhost/smoke.mjs` and `server-tests/account-routes.test.ts`.

## Added by rulings during the builds (2026-12-20)

From build 4, see `decisions.md`, "Rulings made during the builds". In scope for this build:

- The summaries in `shared/routes.ts` of the routes for deactivation, the use of a reset link, the use of a recovery code and removal from a project say what happens to access tokens. Ask First: the four texts are proposed in the report and written only after the product owner approves them.
- From build 4b, the same for the summaries of `accounts` (each account's number of active tokens) and `accountDetail` (the person's tokens and whether agent access is on): six texts in all, proposed together.
- From build 5: `deploy/selfhost/smoke.mjs` sends one request with an access token it made itself to the self-hosted server and checks the answer; the token is never printed.
- From build 7: the README's text on `TRUSTED_PROXIES` says what the log line `trusted_proxies_missing` means and what to add to the configuration.
- From build 9: the summary of the `activity` route in `shared/routes.ts` becomes "filtered by person, kind, agent actions and time" where it now says "filtered by person, kind and time", approved by the product owner on 2026-12-21, with the test that pins it. A seventh text, already approved.

## Added after build 11 (2026-12-22)

- `site-studio/AGENTS.md`, "Known exceptions": the Settings confirmation dialog is named there only for removing the key and turning email off. It now also asks before turning agent access off and before shortening the longest lifetime. Correct the line.

## Added by the ruling on the route summaries (2026-12-22)

- The six texts are approved and stand in `wording.md`, "Route summaries", with the seventh (`activity`). They replace "proposed in the report" above: write them, with the tests that pin them. They were drafted from the spec, so check each against what its route does first; one that is not true is raised in the report, not reworded.

## Added after build 12 (2026-12-22)

- `tests/outgoing-requests.test.mjs` reads every file under `browser-tests/`, `.local/` included, while `tests/browser-serve.test.mjs` makes and removes `browser-tests/.local/chromium/.dev.vars`; `npm test` can stop with ENOENT (seen once by build 12 on the untouched tree). Leave `.local/` out of the reading, with a test.
- Run `browser-tests/style-capture.spec.mjs` once: build 12 changed a sentence it waits for and did not run it.

## Added after build 12b (2026-12-22)

- The README's recovery section and the header comment of `scripts/recover-administrator.mjs` do not say that using a recovery code revokes the account's access tokens. Correct the comment; propose the README's sentence in the report (Ask First: the product owner approves it before it is written).

## Added by the ruling on build 12b's question (2026-12-22)

- The reset page (the page a reset link opens, `src/admin/resetLinkClient.js` and the page that draws it) says, after its introduction and before the link is used: "Using it revokes the account's access tokens." Approved by the product owner on 2026-12-22. Tests first: `tests/reset-link-client.test.mjs` and `browser-tests/reset-page.spec.mjs` in both projects; add the line to `wording.md`. This is the one change to product code in this build; nothing else on that page changes.
