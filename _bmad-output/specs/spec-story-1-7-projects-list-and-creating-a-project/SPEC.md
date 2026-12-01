---
id: SPEC-story-1-7-projects-list-and-creating-a-project
status: done (built in specs 1 to 4, merged into develop by pull request 18 on 2026-12-01; frozen 2026-11-30, on the orchestrator's rulings of D-1 to D-14, Claude, accepted on Kevin's instruction, 2026-11-30)
companions:
  - acceptance-trace.md
  - brownfield.md
  - decisions.md
  - wording.md
  - deferred-intake.md
  - review-spec.md
  - ../spec-story-1-6-my-account-and-sessions/SPEC.md
  - ../spec-story-1-6-my-account-and-sessions/decisions.md
  - ../spec-story-1-4-invite-a-person/SPEC.md
  - ../spec-story-1-3-sign-in-and-sign-out/SPEC.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../../site-studio/AGENTS.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test, and validate. Source documents are for traceability only.

# Story 1.7: Projects list and creating a project

The acceptance contract is story 1.7 of epics draft 0.7 (`epics.md`, "### Story 1.7: Projects list and creating a project"), read with standing rules 1–15 and the definition of done. Where this spec summarises a criterion, the story's wording governs. `acceptance-trace.md` numbers its 13 criteria and maps each to a capability and the one spec that owns it. CA-21, CA-22 and CA-49 carry rulings ("Claude, accepted on Kevin's instruction, 2026-11-19") and are not reopened. The decisions of stories 1.2 to 1.6 still hold; "story 1.n's D-n" names one of them, a bare "D-n" one of this story's.

**Status: frozen 2026-11-30.** Every D-n in `decisions.md` (D-1 to D-14) was ruled by the orchestrator session as its option (a) with the review's amendments (Claude, accepted on Kevin's instruction, 2026-11-30); Kevin may overrule any. Eight are listed first there because they touch a ruled value, a standing rule or another story. Build sessions run targeted local checks; the whole browser suite runs in CI on the pull request (amendment with the rulings). `wording.md` holds every text. The review (`review-spec.md`, 54 findings over three lenses) is applied as its verdicts say. Nothing is built. Jira: SCRUM-57; the pull request will be titled "SCRUM-57 Story 1.7: Projects list and creating a project". `deferred-intake.md` gives every open deferred entry a verdict.

## Why

FR-68 has administrators create projects and every user land on the projects they may open; FR-66 keeps each installation's projects to itself; UX D11 makes the projects list the page after signing in, skipped for a user with one project. Today a signed-in person lands straight in the prototype, whose one project lives only in the browser, so any account signing in on a shared browser sees the last person's data. Story 1.8 (membership and the gate), story 1.12 (Administration's Projects), story 1.15 (creation by standard users) and story 2.1 (project data on the server) build on the catalogue, the addresses and the list made here.

## Capabilities

- **CAP-1**
  - **intent:** Signed in, a person lands on the projects of their installation; an administrator sees every project by name and Create project.
  - **success:** As D-5 and D-6: a signed-in load of `/`, and a sign-in on the full page at `/` or `/projects`, show the list at `/projects` (criterion 1), unless the list holds exactly one project, when the page opens it at `/projects/<id>` with the address replaced (criterion 7, CA-22, administrators included). An administrator's list holds every project of the installation, sorted by name; a standard user's is empty with the story's message and no Create project (criteria 9, 12; D-3); an administrator with none sees "There are no projects yet." (D-7). The list page carries the account menu (with a new "Projects" link) and story 1.6's pending-input notice. axe clean.
- **CAP-2**
  - **intent:** An administrator creates a project by giving its name.
  - **success:** As D-9 and D-14: the inline form sends `{ accountId, name }`; the name is 1–120 characters after trimming and may repeat another's (criterion 11, CA-21); the project appears in the list without a reload and focus moves to it (criterion 2); the record holds a random id, the name, the creator's id, the creator's name at the time and the time (criterion 2, D-1). A standard user's request is `administrator_only`, a signed-out one `not_signed_in`, one from a page showing another account `account_changed`, a bad name `invalid_input` naming `name`; none writes anything (criterion 9).
- **CAP-3**
  - **intent:** Each project has its own address, which opens the existing app.
  - **success:** As D-1 and D-8: opening a project from the list goes to `/projects/<id>` (criterion 3), which reads the record, waits for CAP-4's claim, then mounts the prototype unchanged, its data still only in the browser (criterion 4). An unknown, malformed or other installation's id shows "Project not found" (criterion 10, D-10). The list is reachable from the account menu's "Projects" and by typing `/projects`, including after being sent straight to a project (criterion 8).
- **CAP-4**
  - **intent:** Project data held in the browser never passes from one account to another.
  - **success:** As D-4: before any project is shown to a signed-in account, the browser's project data is claimed for that account in one transaction; data of another account, or of none recorded, is cleared first (the IndexedDB draft and the `physec-review-owner:` keys), and a tab of the earlier account can no longer write its draft back (criterion 6, CA-49). The same account signing in again keeps its draft. A claim that fails opens no project. While project data is held only in the browser, the list says the build is for testing only (criterion 5, D-12).
- **CAP-5**
  - **intent:** Installations share no project, and projects stay out of revision restores.
  - **success:** Two installations of one build (D-10): a project made on one is absent from the other's list, and its id is `project_not_found` there, in server tests and in a browser test on two local servers (criterion 10). Project records live only in the installation object, whose operations include none on the restore path, so a revision restore leaves a project's name and creator unchanged (criterion 13, standing rule 9).
- **CAP-6**
  - **intent:** The deferred items that bind this story are met.
  - **success:** Every row of `deferred-intake.md` marked Taken has its verdict met by the spec it names.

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
- Run the verification commands each spec file names, in `site-studio/`, and record each proving test's title where the spec file asks. Local checks are targeted (standing rule agreed by Kevin on 2026-11-29): run `npm test`, `npm run typecheck`, `npm run test:server` and `npm run build`, plus, in both projects (`chromium` and `webkit-iphone`), every browser file this spec adds or changes and every existing file `brownfield.md` names as affected by the landing change. The whole browser suite is not run locally: it runs in CI on the story's pull request (five shards per project); the build record says plainly that it was not run locally.

### Ask First

- Any use of a Cloudflare account: only spec 5, which repeats criterion 10 on two Workers of the "PhySec Site Studio" test account, only with Kevin's explicit go-ahead for that run; build sessions never start it. Without it the local proof stands (D-10).
- Any dependency, or changing a pinned version.
- Changing a reply shape that an earlier story's tests pin.

### Never

- Write a password, code, recovery code, secret, deployment key, set-up code, cookie value, invitation secret or token into any file, log or message.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Non-goals

- Membership, roles on the list, the gate and route classes (story 1.8); Administration's Projects table (story 1.12); creation by standard users and its setting (story 1.15); project data on the server, the project room, scope state and last activity (story 2.1); the attention count (story 5.18); the update-available marker on S-28 (Epic 9); renaming, archiving or deleting a project; importing a portable backup as a project.
- Separating browser data by installation, account or project (rejected by CA-49).
- Showing the testing notice inside the prototype (D-8 (b), not recommended).

## Limits recorded

Accepted with D-4, D-8 and D-13 when ruled.

- **One draft for every project.** Until story 2.1 every project address shows the same browser draft, under the name last saved inside it, which can differ from the project's name in the list and the title; the notice says so (D-8, review finding A15).
- **The 350 ms autosave window.** An edit less than 350 ms old is lost when the page is left, as on a reload today (D-4).
- **First sign-in after this story clears an unowned draft** once (D-4).
- **A review owner key a stale tab writes after a claim** lives until the next claim, the next page load or sign-in; such keys serve only the local development review middleware (D-4).
  - Corrected 2026-11-30, pull request 18 review round 2 (D-4 amended by orchestrator ruling): such a key now stays until the browser's project data next changes owner, since a claim by the current owner keeps the review owner keys; the local development server only.
- **The list is unpaged; creation has no rate limit** beyond the role (D-13).

## Success signal

- In local runs: an administrator signs in and sees the list with the testing notice; creates "Head office" twice and sees both; opens one at its address and sees the prototype; signs out, another account signs in and the earlier drawings are gone; a standard user sees the empty message and no Create project; with one project the administrator lands in it and still reaches the list from the menu.
- Server tests show the stop-gap checks, the name limits, duplicates, the recorded creator, `account_changed`, two installations sharing nothing and the restore statement; unit tests show the claim's transaction and the refused write-back; the Playwright suite passes in Chromium and WebKit iPhone with axe clean; the self-hosted smoke suite passes.

## Assumptions

- IndexedDB transactions in Chromium and WebKit are atomic across tabs of one origin, so the owner check in the write transaction closes the write-back window (D-4).
- The `drafts` store can hold a second key (`projectStorage.js` reads only `current`), and a version 2 upgrade that adds nothing locks version 1 code out (D-4).
- Story 1.6's reload for another account (visibility read, cross-tab message, dialog sign-in) runs before any write of the new account's draft, and the owner check covers the case where it does not.
- A test that needs the prototype on the first sign-in server can open a project address whose reads are answered by `page.route`; the prototype loads from the browser draft (D-11).
