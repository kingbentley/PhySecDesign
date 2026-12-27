---
id: SPEC-story-1-19-personal-access-tokens-for-agents
status: frozen 2026-12-19 on the rulings of D-1 to D-27 (all option (a)); D-4, D-6, D-13, D-15, D-23 and D-26 Claude, accepted on the product owner's instruction, 2026-12-19, the rest the product owner's; spec review and check review applied, the last nine corrections not reviewed again (review-spec.md). The run of build 13 still needs the product owner's go-ahead on the day
companions:
  - acceptance-trace.md
  - brownfield.md
  - decisions.md
  - wording.md
  - deferred-intake.md
  - review-spec.md
  - ../spec-story-1-16-require-two-step-verification-for-everyone/decisions.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../implementation-artifacts/accepted-limits.md
  - ../../../site-studio/AGENTS.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test and validate. Source documents are for traceability only.

# Story 1.19: Personal access tokens for agents

The acceptance contract is story 1.19 of epics draft 0.7 (`epics.md`, "### Story 1.19"), read with standing rules 1–17, the definition of done, FR-73 to FR-76, NFR-5, AD-5, AD-12, AD-17, AD-22, UX section 18 and the CG choices with their rulings. Where this spec summarises a criterion, the story's wording governs, except where a ruled decision says otherwise. `acceptance-trace.md` numbers the criteria. Jira: SCRUM-170 (label `1-19-personal-access-tokens-for-agents`).

**Status: frozen 2026-12-19.** Every decision, D-1 to D-27, is ruled as its option (a); `decisions.md` says whose each ruling is, what they amend, and what stays the product owner's: the go-ahead for the run on Cloudflare, and its result. The last nine corrections of the spec review were not reviewed again. The dated lines of `deferred-intake.md` are in `deferred-work.md`.

Code references are to `site-studio/` at `2eb16e5`. Experiments R17 and R18 belong to Epic 11, not to this story.

## Why

A designer wants an AI agent to prepare work in their projects while they keep the decisions and can cut it off at any time. FR-73 to FR-76 make that possible for outside agents. Access is settled now, before any project route exists, so that every later route is built and tested with tokens from its first day. In Epic 1 a token can only list projects and read one project's name.

## The server's rules first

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

## Capabilities

- **CAP-1**
  - **intent:** A person makes a token for an agent, sees all their tokens and ends any of them at once.
  - **success:** A token made in My account is shown once with the API address, works on the next request, and is refused on the request after Revoke (criteria 2–4, 20, 26, 37, 39, 42, 43, 46, 51, 57).
- **CAP-2**
  - **intent:** An agent reaches exactly what its owner could reach at that moment, within the token's kind and projects.
  - **success:** For each role, kind, reach and route class the answer is the one in build 5's table, and a change of role or membership shows on the next request (criteria 5–11, 24, 25, 27, 28, 31–34, 53, 55).
- **CAP-3**
  - **intent:** What people decide, and administration, stays with people.
  - **success:** Every person-only and administrator-only route of the product refuses both kinds of token, an administrator's included (criteria 12–14, 35, 36).
- **CAP-4**
  - **intent:** An administrator decides whether agents may connect and for how long, and can end anyone's token.
  - **success:** Off refuses every token at once, on restores the live ones; a lower maximum shortens existing tokens; Users shows counts and each person's tokens with Revoke (criteria 1, 21, 22, 29, 30, 38).
- **CAP-5**
  - **intent:** An agent's change is applied once and can always be told from a person's.
  - **success:** A repeated identifier returns the first result; the record and Activity name the owner and the token (criteria 15–19, 23).
- **CAP-6**
  - **intent:** Guessing and flooding are slowed without holding up valid tokens.
  - **success:** The limits of CG-04, CG-13 and CG-14 hold here and on Cloudflare, counted by an address nobody can forge (criteria 44, 45, 47–50, 54).
- **CAP-7**
  - **intent:** Nothing about a token leaks, and deferred items that bind this story are met.
  - **success:** A search of every stored column, log line and export after making and using a token finds none; each row marked Taken in `deferred-intake.md` is met (criteria 41, 52, 56).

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

## Non-goals

- `/mcp`, the API description, OAuth sign-in, CORS for token requests, jobs (Epic 11).
- Any route that changes a project's contents (from story 2.1).
- Tokens for an installation or a project rather than a person; permissions for single actions (CG-01).
- Renaming a token (D-5). Telling a person by message that a token was made or ended (D-27).
- Reviewer-link and update-secret checks (stories 4.10, 4.11, Epic 9).

## Access and restore

Tokens, their projects and the agent-access setting are installation records. A revision restore leaves them unchanged (standing rule 9); they are part of the installation's backup, as hashes.

## Code Map (detail in `brownfield.md`)

| Area | Files | Builds |
|---|---|---|
| The client's address | `server/api/clientAddress.ts`, `handlers.ts` (`requestPlace`), `server/env.ts`, `deploy/selfhost/config.capnp` | 1 |
| The setting | new `shared/accessTokens.ts`, new `server/installation/agentAccessStore.ts`; `shared/settings.ts`, `shared/activity.ts`, `shared/routes.ts`; `Installation.ts`, `handlers.ts` | 2 |
| Tokens | new `server/installation/tokenStore.ts`, new `server/auth/accessToken.ts`; `twoStepStore.ts`; `shared/accounts.ts`, `accountAdminStore.ts`; `shared/refusal.ts` | 3, 4, 4b |
| What ends them | `membershipStore.ts`, `resetLinkStore.ts`, `adminRecoveryStore.ts`, `accountAdminStore.ts`; the object's alarm | 4 |
| The gate | `server/api/router.ts`, `server/api/gate.ts`, `server/installation/gate.ts`, `shared/actor.ts`, `projectStore.ts`, `server/http.ts` | 5, 6 |
| Limits | new `server/installation/tokenRates.ts`, `gate.ts` | 7 |
| Operation identifiers | new `server/objects/tokenOperations.ts`, `shared/accessTokens.ts`, `shared/routes.ts`, `shared/testRoutes.ts` | 8 |
| Activity | `shared/activity.ts`, `activityLog.ts`, `src/admin/Activity*`, `activityExport.js`, `activityRules.js` | 9 |
| Screens | `src/account/`, `src/admin/` | 10, 11, 12 |
| The run | new `deploy/acceptance/tokens.mjs`, `deploy/cloudflare/wrangler.jsonc` (build 5) | 13 |

## Success signal

A designer turns a token over to an agent, which lists their projects with it. The designer presses Revoke, and the agent's next request is refused. The administrator sees in Activity who made the token and when it ended, and no search of the installation finds the token itself.

## Assumptions

- No installation in real use exists (1.16's assumption).
- The expiry field takes days, so no time zone is involved (D-16).
- A second panel above My account works with the dialog stack as built. Build 10 tries this first.
