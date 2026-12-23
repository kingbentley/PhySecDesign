---
tracker_id: "SCRUM-57"
type: epic
title: "Story 1.7: Projects list and creating a project"
parent: "initiative-accounts"
covers: ["R1", "R3"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/wording.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-4-invite-a-person/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.7: Projects list and creating a project

## Description

As a designer, I want to land on my projects after signing in, so that I can open the property I work on.

FR-68 has administrators create projects and every user land on the projects they may open; FR-66 keeps each installation's projects to itself; UX D11 makes the projects list the page after signing in, skipped for a user with one project. Today a signed-in person lands straight in the prototype, whose one project lives only in the browser, so any account signing in on a shared browser sees the last person's data. Story 1.8 (membership and the gate), story 1.12 (Administration's Projects), story 1.15 (creation by standard users) and story 2.1 (project data on the server) build on the catalogue, the addresses and the list made here.

## Outcome

I can open the property I work on.

## Requirements

- R1 (CAP-1): Signed in, a person lands on the projects of their installation; an administrator sees every project by name and Create project. Success: As D-5 and D-6: a signed-in load of `/`, and a sign-in on the full page at `/` or `/projects`, show the list at `/projects` (criterion 1), unless the list holds exactly one project, when the page opens it at `/projects/<id>` with the address replaced (criterion 7, CA-22, administrators included). An administrator's list holds every project of the installation, sorted by name; a standard user's is empty with the story's message and no Create project (criteria 9, 12; D-3); an administrator with none sees "There are no projects yet." (D-7). The list page carries the account menu (with a new "Projects" link) and story 1.6's pending-input notice. axe clean.
- R2 (CAP-2): An administrator creates a project by giving its name. Success: As D-9 and D-14: the inline form sends `{ accountId, name }`; the name is 1–120 characters after trimming and may repeat another's (criterion 11, CA-21); the project appears in the list without a reload and focus moves to it (criterion 2); the record holds a random id, the name, the creator's id, the creator's name at the time and the time (criterion 2, D-1). A standard user's request is `administrator_only`, a signed-out one `not_signed_in`, one from a page showing another account `account_changed`, a bad name `invalid_input` naming `name`; none writes anything (criterion 9).
- R3 (CAP-3): Each project has its own address, which opens the existing app. Success: As D-1 and D-8: opening a project from the list goes to `/projects/<id>` (criterion 3), which reads the record, waits for CAP-4's claim, then mounts the prototype unchanged, its data still only in the browser (criterion 4). An unknown, malformed or other installation's id shows "Project not found" (criterion 10, D-10). The list is reachable from the account menu's "Projects" and by typing `/projects`, including after being sent straight to a project (criterion 8).
- R4 (CAP-4): Project data held in the browser never passes from one account to another. Success: As D-4: before any project is shown to a signed-in account, the browser's project data is claimed for that account in one transaction; data of another account, or of none recorded, is cleared first (the IndexedDB draft and the `physec-review-owner:` keys), and a tab of the earlier account can no longer write its draft back (criterion 6, CA-49). The same account signing in again keeps its draft. A claim that fails opens no project. While project data is held only in the browser, the list says the build is for testing only (criterion 5, D-12).
- R5 (CAP-5): Installations share no project, and projects stay out of revision restores. Success: Two installations of one build (D-10): a project made on one is absent from the other's list, and its id is `project_not_found` there, in server tests and in a browser test on two local servers (criterion 10). Project records live only in the installation object, whose operations include none on the restore path, so a revision restore leaves a project's name and creator unchanged (criterion 13, standing rule 9).
- R6 (CAP-6): The deferred items that bind this story are met. Success: Every row of `deferred-intake.md` marked Taken has its verdict met by the spec it names.

## Constraints

- One server build, exactly two Durable Object classes, no project room created (AD-16, standing rule 7; D-1). The `projects` table is created if absent under data format 1, in the same place and way as the existing tables (standing rule 8; intake row on tables before the format check). No new dependency, runtime or dev.
- Every new route under `/api/v1/`, declared in `shared/routes.ts` with input and reply schemas; the create route `appOriginOnly`, `readsSessionCookie`, `countsAsUse: true`, with an origin refusal test and a place in the declaration sweep's pinned list (standing rule 13; story 1.6's D-1); the two reads `readsSessionCookie` GETs that record no use. Each commented with its story 1.8 class (read, person only, read). A refusal names at most a field (AD-22).
- The access checks are the store's, in the deciding step, marked "stop-gap until story 1.8's gate" (D-3). The actor is the presented session's account, never a body field (architecture section 10); the body's `accountId` only binds the request to the page (D-14).
- `callObject`: the two reads retried once after a bare reset; the create never retried (a retry could make a duplicate, deferred intake row 1).
- The project name rule is written once in `shared/` (standing rule 6) and used by the route schema and the page's field.
- Project records live only in the installation object; a revision restore leaves them unchanged (standing rule 9); the operation sweeps pin the new operations.
- Browser storage: project data is claimed and cleared only as D-4 rules; nothing about another account is ever read into the page before the claim; no password, code, token or cookie value in storage; pending-input entries untouched.
- Every signed-in page keeps story 1.6's session handling: the state table, the session-ended dialog over the mounted page (the list page included), the use ping on deliberate openings, the cross-tab message and pending input. A well-formed `#review=` link still skips sign-in at any address, also by a hash change (story 1.3's D-14). `/invite` and `/setup` behave as today. The Sites package (no server) opens the prototype at every address.
- New screens meet UX section 10 in the white and teal direction; "Testing only" uses a label and a shape (standing rules 3, 5). Focus moved after an `await` is moved in a layout effect and checked with `watchFocusOnAppear`.
- Browser tests in Chromium and WebKit iPhone cover the flows and at least one refusal per screen, with axe; rules, limits and concurrency are server tests (standing rule 15). Real projects are created only on `signInServers(project)[1]` (D-11). No spec changes `browser-tests/playwright.config.mjs` or `serve.mjs`. Browser-test runs are one at a time on the machine (fixed ports).
- Earlier stories' tests change only where `brownfield.md` lists them or the build record names each change with its reason.

### Always
- Build to the decisions in `decisions.md` once ruled; a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, in the order `brownfield.md` ("Shared files and their order") gives, one at a time per set of files.
- Run the verification commands each spec file names, in `site-studio/`, and record each proving test's title where the spec file asks. Local checks are targeted (standing rule agreed by the product owner on 2026-11-29): run `npm test`, `npm run typecheck`, `npm run test:server` and `npm run build`, plus, in both projects (`chromium` and `webkit-iphone`), every browser file this spec adds or changes and every existing file `brownfield.md` names as affected by the landing change. The whole browser suite is not run locally: it runs in CI on the story's pull request (five shards per project); the build record says plainly that it was not run locally.

### Ask First
- Any use of a Cloudflare account: only spec 5, which repeats criterion 10 on two Workers of the "PhySec Site Studio" test account, only with the product owner's explicit go-ahead for that run; build sessions never start it. Without it the local proof stands (D-10).
- Any dependency, or changing a pinned version.
- Changing a reply shape that an earlier story's tests pin.

### Never
- Write a password, code, recovery code, secret, deployment key, set-up code, cookie value, invitation secret or token into any file, log or message.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Done when

- In local runs: an administrator signs in and sees the list with the testing notice; creates "Head office" twice and sees both; opens one at its address and sees the prototype; signs out, another account signs in and the earlier drawings are gone; a standard user sees the empty message and no Create project; with one project the administrator lands in it and still reaches the list from the menu.
- Server tests show the stop-gap checks, the name limits, duplicates, the recorded creator, `account_changed`, two installations sharing nothing and the restore statement; unit tests show the claim's transaction and the refused write-back; the Playwright suite passes in Chromium and WebKit iPhone with axe clean; the self-hosted smoke suite passes.

## Boundaries

- Membership, roles on the list, the gate and route classes (story 1.8); Administration's Projects table (story 1.12); creation by standard users and its setting (story 1.15); project data on the server, the project room, scope state and last activity (story 2.1); the attention count (story 5.18); the update-available marker on S-28 (Epic 9); renaming, archiving or deleting a project; importing a portable backup as a project.
- Separating browser data by installation, account or project (rejected by CA-49).
- Showing the testing notice inside the prototype (D-8 (b), not recommended).

### Limits recorded

Accepted with D-4, D-8 and D-13 when ruled.

- **One draft for every project.** Until story 2.1 every project address shows the same browser draft, under the name last saved inside it, which can differ from the project's name in the list and the title; the notice says so (D-8, review finding A15).
- **The 350 ms autosave window.** An edit less than 350 ms old is lost when the page is left, as on a reload today (D-4).
- **First sign-in after this story clears an unowned draft** once (D-4).
- **A review owner key a stale tab writes after a claim** lives until the next claim, the next page load or sign-in; such keys serve only the local development review middleware (D-4).
  - Corrected 2026-11-30, pull request 18 review round 2 (D-4 amended by orchestrator ruling): such a key now stays until the browser's project data next changes owner, since a claim by the current owner keeps the review owner keys; the local development server only.
- **The list is unpaged; creation has no rate limit** beyond the role (D-13).

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R1, R3
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.7: Projects list and creating a project"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/wording.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-4-invite-a-person/SPEC.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: IndexedDB transactions in Chromium and WebKit are atomic across tabs of one origin, so the owner check in the write transaction closes the write-back window (D-4).
- Assumption: The `drafts` store can hold a second key (`projectStorage.js` reads only `current`), and a version 2 upgrade that adds nothing locks version 1 code out (D-4).
- Assumption: Story 1.6's reload for another account (visibility read, cross-tab message, dialog sign-in) runs before any write of the new account's draft, and the owner check covers the case where it does not.
- Assumption: A test that needs the prototype on the first sign-in server can open a project address whose reads are answered by `page.route`; the prototype loads from the browser draft (D-11).
