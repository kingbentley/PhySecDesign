---
tracker_id: "SCRUM-69"
type: epic
title: "Story 1.8: Project membership and the access gate"
parent: "initiative-accounts"
covers: ["R3", "R4", "R12"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-8-project-membership-and-the-access-gate/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/wording.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-4-invite-a-person/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.8: Project membership and the access gate

## Description

As an administrator, I want access decided by role and project membership on the server, so that people see and change only what they should.

FR-68 gives a standard user a project only as its Editor or Viewer and lets only administrators set members; FR-69 records the signed-in account and its name at the time as the actor of every action; NFR-5 enforces accounts, roles and membership on the server. AD-12 puts one gate in front of every request and AD-22 gives every route a class so that tokens (story 1.19) and the MCP endpoint (Epic 11) reuse the same gate. Today each store decides access for itself, with stop-gaps from stories 1.4 and 1.7, and a standard user sees no project at all. Story 1.9 (installation roles, deactivation), story 1.12 (members screens), story 2.1 (project rooms) and story 1.19 (tokens) build on this gate.

## Outcome

People see and change only what they should.

## Requirements

- R1 (CAP-1): One access gate identifies the caller of every request and decides from installation role and project membership. Success: As D-2 and D-3: the router refuses an unclassified route and applies the origin rule by class; every gated operation decides in the installation object, in the same synchronous step as its read or write, from the live session's account, the page binding, the project and the membership row read at that moment. Server tests on the test routes show: an administrator reads and changes any project; an Editor reads and changes their project; a Viewer reads it and is refused a change `access_changed`; a non-member is refused (`project_not_found` on a read, `access_changed` on a change); an ended session is `not_signed_in` (criterion 5). An Editor is accepted on the person-only test route; a Viewer or non-member is refused there as on any change (criterion 13). A role change and a removal decide the very next request (criterion 6). `access_changed` differs from `not_signed_in` in code and status (criterion 16).
- R2 (CAP-2): Every route declares one class and is decided by the gate alone. Success: As D-3, D-4, D-5 and D-13: every declaration carries one of the seven classes (criterion 10); `npm run build` fails, and the Worker cannot start, when one does not (criterion 11); the routes of stories 1.1–1.7 hold no access check of their own: the stop-gaps of stories 1.4 and 1.7 and the account checks of stories 1.5 and 1.6 are gone, shown by their route tests passing through the gate and by a source sweep test (criterion 2). The declaration sweep keeps story 1.3's guarantee: every non-GET request authenticated by a session cookie is origin-checked.
- R3 (CAP-3): An administrator adds a user to a project as Editor or Viewer, changes that role and removes the user. Success: As D-10: four administrator-only routes (members read, add, change role, remove), changes carrying a base version; a standard user, an Editor of that project included, is refused `administrator_only` and nothing changes (criteria 3, 14). Members live only in the installation object, so a revision restore leaves members and roles unchanged (criterion 18, D-12).
- R4 (CAP-4): A standard user sees and opens only the projects they belong to. Success: As D-11: a standard user's list holds only their projects, each with "Editor" or "Viewer"; an administrator's holds every project, each "Editor" (criterion 4). A standard user's request for the record of a project they do not belong to is refused `project_not_found`, and its address shows "Project not found" (criterion 15). A standard user with exactly one project goes straight to it (CA-22, unchanged).
- R5 (CAP-5): The actor of every action is the signed-in account, as named at the time, supplied by the gate. Success: As D-8: the gate supplies `{ accountId, name, via: null }`; the project's creator, a member's adder and an invitation's sender are recorded from it (criteria 7, 8); after a rename, a project's creator and an invitation's sender still show the earlier name (criterion 9; overrides story 1.4's D-10); a request naming another actor in its body is recorded under the signed-in account (criterion 17).
- R6 (CAP-6): The gate's own test routes exist only in the test build. Success: As D-6: six routes under `/api/v1/test/` exist when `__SITE_STUDIO_TEST_ROUTES__` is true (server tests) and nowhere in the production bundle; the production build answers each `not_found` (404) and its bundle holds no test path, shown by a browser test against the build (criterion 12; D-6 reads "deployed" this way, as ruled 2026-12-01).
- R7 (CAP-7): The deferred items that bind this story are met. Success: Every row of `deferred-intake.md` marked Taken has its verdict met by the spec it names.

## Constraints

- One server build, exactly two Durable Object classes; no project room (story 2.1). The `project_members` table and the invitations' new columns are created as the other installation tables are, under data format 1; before the first release a changed shape re-creates development and test installations (standing rule 8), so no conversion is written (D-8). No new dependency.
- The gate decides in the installation object's deciding step, with one reading of the deciding clock after the cookie's hash (story 1.6's D-15), in the same `transactionSync` as the work (D-2). No lookup is held between requests (D-1).
- The actor is never read from a request body (architecture section 10); no production input has an actor field (D-8).
- Refusal codes kept: `not_signed_in`, `administrator_only`, `account_changed`, `project_not_found`; new: `access_changed`, `member_exists`, `account_not_found`, `membership_changed` (`wording.md`). A refusal names at most a field (AD-22).
- `callObject`: membership changes are never retried after a bare reset; reads are retried once (deferred intake rows 1, 11).
- Every gated operation names the routes it accepts; the router's counted use stays ungated, so a refused gated request still counts (D-2, D-7).
- Every route, the test routes included, is under `/api/v1/` and declared in `shared/` with input, reply and class (AD-22). The test routes exist only under the compile-time constant (D-6).
- Membership rows live only in the installation object; a revision restore leaves them unchanged; the operation sweeps pin every new operation (standing rule 9, D-12).
- `countsAsUse` keeps story 1.6's D-1 rule for every route; a refused gated request still counts.
- Page: no client branch changes for the move (D-7); spec 7 changes only the list's reply shape, the role text and mocked replies. Browser tests in Chromium and WebKit iPhone with axe on the changed list; real projects and memberships only on `signInServers(project)[1]` (story 1.7's D-11). No spec changes `browser-tests/playwright.config.mjs` or `serve.mjs`. Browser runs one at a time on the machine.
- Earlier stories' tests change only where `brownfield.md` lists them or the build record names each change with its reason.

### Always
- Build to the decisions in `decisions.md` once ruled; a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, strictly in the order of `stories.yaml` (1 → 7): specs 1–6 share `shared/routes.ts`, `server/api/*` and `server/installation/Installation.ts`.
- Run the verification commands each spec file names, in `site-studio/`. Local checks are targeted (the product owner's standing rule, 2026-11-29): `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, plus, only in a spec that adds or changes browser files or changes what a page loads, those files and the files `brownfield.md` names as affected, in both projects (`chromium`, `webkit-iphone`). The whole browser suite is not run locally; it runs in CI on the story's pull request. Each build record says so.

### Ask First
- Any use of a Cloudflare account (none is planned).
- Any dependency, or changing a pinned version.
- Changing a reply shape an earlier story's tests pin, other than `brownfield.md`'s list.

### Never
- Write a password, code, recovery code, secret, deployment key, set-up code, cookie value, invitation secret or token into any file, log or message.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Done when

- Server tests: the gate's matrix on the test routes (administrator, Editor, Viewer, non-member, ended session; read, change, person only; unclassified, reviewer link, update secret); a role change and a removal deciding the next request; membership functions with their refusals and versions; every existing route's tests passing through the gate; names at the time after a rename; the actor from the session despite a body naming another.
- Unit tests: the source sweep finds no access check outside the gate anywhere under `server/`; the build refuses an unclassified declaration.
- Browser tests in Chromium and WebKit iPhone: a standard user with two memberships sees both with their roles, one with one lands in it, a non-member's project address shows "Project not found"; the built Worker answers every test route `not_found` and its bundle holds none; axe clean on the list.

## Boundaries

- Installation roles, deactivation and the last administrator (story 1.9), including `access_changed` for a deactivated account's session.
- The members screens and Administration's Projects (story 1.12); Users and inviting with projects (story 1.10).
- Tokens and the "needs a person" refusal (story 1.19); reviewer links (stories 4.10, 4.11); the update secret (Epic 9). Their classes exist and fail closed.
- A Viewer opening a project and being refused a save (story 2.1); "not saved: access changed" on pending edits (story 2.3); the approval-assignee Viewer (story 4.8); downloads and exports under the gate (the stories that add them).
- Project creation by standard users (story 1.15).

### Limits recorded

Accepted with the rulings (`decisions.md`, "Limits recorded"): one SQL read per gated request; a non-member's change reveals that an id exists; reviewer-link and update-secret routes refuse everyone; a local development installation made before spec 4 is re-created.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R3, R4, R12
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.8: Project membership and the access gate"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-8-project-membership-and-the-access-gate/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/wording.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-4-invite-a-person/SPEC.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: The Worker under `@cloudflare/vitest-plugin` is transformed with `server-tests/vitest.config.mjs`'s `define`, as `__SITE_STUDIO_RELEASE__` is today, and Vite's production build drops code behind a `false` constant (spec 7's bundle check would show it if not).
- Assumption: Cloudflare's upload validation runs the Worker's module scope, so a throw in `declareRoute` fails a deploy (D-5's second layer; the first and third layers do not depend on it).
- Assumption: No page reaches a route that can answer `access_changed` before Epic 2 (D-7).
