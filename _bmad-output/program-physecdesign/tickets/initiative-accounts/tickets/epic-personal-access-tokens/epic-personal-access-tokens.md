---
tracker_id: "SCRUM-170"
type: epic
title: "Story 1.19: Personal access tokens for agents"
parent: "initiative-accounts"
covers: ["R7", "R8", "R9", "R10", "R12"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/evidence.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/pr-39-round-1.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/pr-39-round-2.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/review-fixes.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.19: Personal access tokens for agents

## Description

As a designer, I want to give an AI agent its own token that acts for me, so that it can prepare work in my projects while I keep the decisions and can cut it off at any time.

A designer wants an AI agent to prepare work in their projects while they keep the decisions and can cut it off at any time. FR-73 to FR-76 make that possible for outside agents. Access is settled now, before any project route exists, so that every later route is built and tested with tokens from its first day. In Epic 1 a token can only list projects and read one project's name.

## Outcome

It can prepare work in my projects while I keep the decisions and can cut it off at any time.

## Requirements

- R1 (CAP-1): A person makes a token for an agent, sees all their tokens and ends any of them at once. Success: A token made in My account is shown once with the API address, works on the next request, and is refused on the request after Revoke (criteria 2–4, 20, 26, 37, 39, 42, 43, 46, 51, 57).
- R2 (CAP-2): An agent reaches exactly what its owner could reach at that moment, within the token's kind and projects. Success: For each role, kind, reach and route class the answer is the one in build 5's table, and a change of role or membership shows on the next request (criteria 5–11, 24, 25, 27, 28, 31–34, 53, 55).
- R3 (CAP-3): What people decide, and administration, stays with people. Success: Every person-only and administrator-only route of the product refuses both kinds of token, an administrator's included (criteria 12–14, 35, 36).
- R4 (CAP-4): An administrator decides whether agents may connect and for how long, and can end anyone's token. Success: Off refuses every token at once, on restores the live ones; a lower maximum shortens existing tokens; Users shows counts and each person's tokens with Revoke (criteria 1, 21, 22, 29, 30, 38).
- R5 (CAP-5): An agent's change is applied once and can always be told from a person's. Success: A repeated identifier returns the first result; the record and Activity name the owner and the token (criteria 15–19, 23).
- R6 (CAP-6): Guessing and flooding are slowed without holding up valid tokens. Success: The limits of CG-04, CG-13 and CG-14 hold here and on Cloudflare, counted by an address nobody can forge (criteria 44, 45, 47–50, 54).
- R7 (CAP-7): Nothing about a token leaks, and deferred items that bind this story are met. Success: A search of every stored column, log line and export after making and using a token finds none; each row marked Taken in `deferred-intake.md` is met (criteria 41, 52, 56).

## Constraints

- One server build for both hosts (standing rule 7). No new dependency and no new platform feature. `TRUSTED_PROXIES` is a plain self-hosted value (D-11).
- New tables only; no installation is re-created (D-15). One writer for each table.
- Access decisions are in the two gate files and nowhere else (`tests/access-checks.test.mjs`).
- The gate's decision stays synchronous, in the same step as the work, after one await.
- Rules the page and the server share are in `shared/accessTokens.ts` (standing rule 6).
- Counters live in the installation object's memory (CA-43); last use is written at most once a minute.
- Sessions behave exactly as before: every existing test passes unchanged except those named in `brownfield.md` section 8.
- A dated line asks later stories for what this one cannot show (`deferred-intake.md`).

### Always
- Build to the decisions as ruled; record a changed ruling in `.memlog.md` first.
- One `bmad-build` session for each build spec, in the order of `stories.yaml`; D-26 says which may move.
- An `opus` implementer for every build; review subagents on `opus` at medium effort (D-1, the product owner's explicit instruction). The build report says which model and effort each review ran on.
- No token, token secret, password, key or cookie value in any file, log, test name, failure output, commit or message. Tests generate their values and compare them with `includes`, never with a matcher that prints them.
- Standing rules 16 and 17 for every screen: theme tokens, shared classes and components, `expectSharedClasses`, axe, in `chromium` and `webkit-iphone`. Shared components carry generic mechanics only and hold no business state.
- Targeted local checks only: `npm run typecheck`, `npm test`, the server tests (`npm run test:server`, for builds that change the server), `npm run build`, and the affected browser files. The whole browser suite runs in CI, never locally.
- Commit hooks are never skipped. In repository files, "the product owner", never a name.

### Ask First
- Any Wrangler or Cloudflare call: the product owner, each time.
- Any visible text not in `wording.md`; any route, class or code not named here.
- Anything that lets a token reach a person-only or administrator-only route.

### Never
- Accept a token anywhere but the `Authorization` header.
- Decide access in a handler, a store or a page.
- Show, log or store part of a token, not even its last characters.
- Edit planning documents, `sprint-status.yaml` or another story's spec folder from a build.

### The server's rules first

- **What a token is.** `ssat_` and 43 characters of base64url: 32 random bytes. Made in the Worker, answered once, forgotten.
- **What is stored.** The SHA-256 of the whole token, deleted when the token ends. The installation object never receives the token itself.
- **What it may do.** The least of: its kind, its projects, its owner's stored membership and account now. An administrator's token has no more than a member's.
- **What it may never do.** Any person-only or administrator-only route, whatever its owner's role.
- **When.** Every request is decided anew, twice: `admitToken`, then the gate in the step that does the work (D-6). Nothing is remembered in between.
- **Order of refusals.** D-7's table.
- **Fail closed.** No row for the setting means off. A chosen list with nothing left means no project. A gate input with both cookies and a token is `internal_error`, and a token on a route that is not `read` or `draftChange` is `needs_a_person`, in the gate too.

**Never logged, returned, stored in clear or put in an error:**

| Value | Rule |
|---|---|
| A token | In the reply to Create, once. In the page's memory until the panel closes. Nowhere else. |
| A token's hash | In `access_tokens` and in calls to the object. Never in a reply, a log line or an entry. |
| The password typed to create one | As My account's other password checks. |
| A token's name | Shown to its owner and to administrators, in Activity and in the records it signs. Not in runtime log lines. |

## Done when

- A designer turns a token over to an agent, which lists their projects with it. The designer presses Revoke, and the agent's next request is refused. The administrator sees in Activity who made the token and when it ended, and no search of the installation finds the token itself.

## Boundaries

- `/mcp`, the API description, OAuth sign-in, CORS for token requests, jobs (Epic 11).
- Any route that changes a project's contents (from story 2.1).
- Tokens for an installation or a project rather than a person; permissions for single actions (CG-01).
- Renaming a token (D-5). Telling a person by message that a token was made or ended (D-27).
- Reviewer-link and update-secret checks (stories 4.10, 4.11, Epic 9).

### Access and restore

Tokens, their projects and the agent-access setting are installation records. A revision restore leaves them unchanged (standing rule 9); they are part of the installation's backup, as hashes.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R7, R8, R9, R10, R12
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.19: Personal access tokens for agents"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/evidence.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/pr-39-round-1.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/pr-39-round-2.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/review-fixes.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/decisions.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — _bmad-output/program-physecdesign/accepted-limits.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: No installation in real use exists (1.16's assumption).
- Assumption: The expiry field takes days, so no time zone is involved (D-16).
- Assumption: A second panel above My account works with the dialog stack as built. Build 10 tries this first.
