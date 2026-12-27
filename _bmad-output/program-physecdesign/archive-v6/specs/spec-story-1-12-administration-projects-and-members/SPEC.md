---
id: SPEC-story-1-12-administration-projects-and-members
status: done (built in specs 1, 2, 3a, 3b and 4, merged into develop by pull request 24 on 2026-12-07 after a whole-story review and four pull request rounds; frozen 2026-12-06, on the rulings of D-1 to D-18 (all option (a)): D-9 and D-10 Kevin's ("Accept both", 2026-12-06), the rest Claude, accepted on Kevin's instruction, 2026-12-06)
companions:
  - acceptance-trace.md
  - brownfield.md
  - decisions.md
  - wording.md
  - deferred-intake.md
  - review-spec.md
  - ../spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md
  - ../spec-story-1-11-administration-reset-links-and-two-step-control/wording.md
  - ../spec-story-1-10-administration-users/SPEC.md
  - ../spec-story-1-10-administration-users/decisions.md
  - ../spec-story-1-10-administration-users/wording.md
  - ../spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/decisions.md
  - ../spec-story-1-8-project-membership-and-the-access-gate/decisions.md
  - ../spec-story-1-7-projects-list-and-creating-a-project/decisions.md
  - ../spec-story-1-6-my-account-and-sessions/decisions.md
  - ../../planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md
  - ../../planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md
  - ../../planning-artifacts/architecture/architecture-PhySecDesign-2026-11-18/architecture.md
  - ../../implementation-artifacts/deferred-work.md
  - ../../implementation-artifacts/accepted-limits.md
  - ../../../site-studio/AGENTS.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build, test, and validate. Source documents are for traceability only.

# Story 1.12: Administration: projects and members

The acceptance contract is story 1.12 of epics draft 0.7 (`epics.md`, "### Story 1.12: Administration: projects and members"), read with standing rules 1–15, the definition of done, FR-68, FR-69, FR-70 (Projects), CG-10 and story 1.19's "An administrator becomes a member of a project as anyone else does, through the project's members", and UX sections 17.4 (S-31) and 17.5. Where this spec summarises a criterion, the story's wording governs. `acceptance-trace.md` numbers its 5 criteria and maps each to a capability and the one build spec that owns it. The decisions of stories 1.2 to 1.11 hold; "story 1.n's D-n" names one of them, a bare "D-n" one of this story's. Jira: SCRUM-108 (label `1-12-administration-projects-and-members`).

**Status: frozen 2026-12-06.** Every D-n in `decisions.md` (D-1 to D-18) was ruled on 2026-12-06 as its option (a): D-9 and D-10 by Kevin ("Accept both"; within D-9 the default role stays Viewer for everyone, reconsidering it handed to story 1.19), the other 16 by the orchestrator session (Claude, accepted on Kevin's instruction; Kevin may overrule any), which read the two Flags (D-3, D-14) first and noted each. The ten recorded limits are accepted with the rulings. The spec review (`review-spec.md`: three lenses, 54 findings) is applied as its verdicts say. `deferred-intake.md` gives every deferred entry found a verdict, and the dated lines it promises are in `deferred-work.md`, dated 2026-12-06. Spec 3 was split on 2026-12-06 into 3a and 3b for size; the build order is 1, 2, 3a, 3b, 4. Nothing is built.

## Why

FR-70 lists Projects in Administration and FR-68 gives membership as the only way a standard user reaches a project. Story 1.8 built the membership functions on the server and left their screens here; until now an administrator can add a person to a project only by inviting them with it (story 1.10), and nothing in the app shows who belongs to a project, changes a role or removes anyone.

## Capabilities

- **CAP-1**
  - **intent:** Administration's left-hand list gains Projects, which lists every project with its name, members and creation date.
  - **success:** As D-1, D-2: `/administration/projects` shows the table (criteria 1, 2); the list holds Users and Projects, the current one marked; a standard user there sees story 1.10's standard user's text and no request is sent.
- **CAP-2**
  - **intent:** An administrator creates a project from the Projects table.
  - **success:** As D-4: Create project there makes the project through story 1.7's route, the table shows it without a reload and focus goes to its row (criterion 2); the projects list's form behaves as before.
- **CAP-3**
  - **intent:** A project's row opens its members, where an administrator adds a user as Editor or Viewer, changes a role and removes a member.
  - **success:** As D-5 to D-8, D-11 to D-13: `/administration/projects/<id>` lists the members; Add, Make Editor / Make Viewer and Remove each send story 1.8's route once with the version read, then read the members again (criterion 3); every refusal shows "Not saved: ‹reason›" and keeps what was chosen.
- **CAP-4**
  - **intent:** Removing a member explains that the person's earlier entries stay.
  - **success:** As D-8: Remove asks to confirm with that sentence before anything is sent (criterion 4).
- **CAP-5**
  - **intent:** A standard user who is a project's Editor finds no members control anywhere.
  - **success:** As D-14: at `/administration/projects` and a project's members address they see the standard user's text and send no Administration request; the projects list and the project page offer none; the members routes refuse them (criterion 5).
- **CAP-6**
  - **intent:** Administrators' own memberships are shown and changed where everyone's are.
  - **success:** As D-9 and D-10 (both Kevin's): a project's members list administrators with their stored role, marked, and lets them be added, changed and removed; a user's detail and the demotion step show which projects an administrator would keep.
- **CAP-7**
  - **intent:** The deferred items that bind this story are met and recorded.
  - **success:** Every row of `deferred-intake.md` marked Taken or Taken in part has its verdict met by the spec it names; its dated lines were written to `deferred-work.md` with the freeze (2026-12-06), and each build spec's record adds its own.

## Constraints

- One server build, two Durable Object classes; no new dependency. No record shape changes: no table or column is added, so no installation needs re-creating (standing rule 8). The one new route is a read.
- Every access decision stays in the gate (`server/installation/gate.ts`). The new read (D-2) is declared in `shared/` with input, reply, class `administratorOnly` and summary, and added to `route-classes.test.ts` and `signin-declarations.test.ts`; its operation decides and reads in one synchronous step after the gate's only await (`gatedWithoutProject` or the project store's pattern). Stores scope by `admitted.seesAllProjects`, never by a role literal (`tests/access-checks.test.mjs`).
- The membership routes of story 1.8 are used unchanged: their inputs, replies, refusals and order (D-11). `callObject`: reads retried once; changes never retried after a bare reset.
- Standing rule 1: every role change and removal carries the version the page read; an add carries none (it creates or revives a row, story 1.8's D-1).
- Standing rule 11 and story 1.10's D-17, D-18 for every new control: a refused change shows "Not saved: ‹reason›", keeps what was chosen, is never sent again; `administrator_only` is "Not saved: access changed." with the session read, and the page stays as it is (story 1.10's D-17 latch). One exception: Create project keeps story 1.7's form and its lines in both places (D-4). No refusal repeats an entered value (AD-22); names shown are stored names.
- Page: focus moves after a reply in layout effects, never behind an open dialog (the `aria-modal` guard of `AdministrationPage.jsx`); WebKit does not focus a clicked button, so focus that must follow a press is set by script. New screens meet the visual foundation (standing rule 5), use the status language for state (standing rule 3: Active / Deactivated chips; a role is text, story 1.8's D-11) and pass axe with no serious or critical violation (standing rule 15).
- Browser tests in Chromium and WebKit iPhone. Real accounts and projects only on `signInServers(project)[1]` (story 1.7's D-11; `projects.spec.mjs` checks that the first server's list stays empty). Project names made by a test carry the file's label, the browser project and the repeat, as `membership.spec.mjs`'s `namesFor`; no test counts an administrator's whole list. No spec changes `playwright.config.mjs` or `serve.mjs`. A new browser file that makes refused sign-ins gets a number in `test-addresses.mjs` `FILES` (none is planned).
- Lesson of story 1.11: a new link, region or project name can match an older test's loose locator. Each build spec that adds page elements names the older browser files it runs with, in one invocation per browser project; known cases are in `brownfield.md` ("Older tests at risk").
- Earlier stories' tests change only where `brownfield.md` lists them, or the build record names each change with its reason.

### Always

- Build to the decisions in `decisions.md` as ruled; a change to a ruling is recorded in `.memlog.md` first.
- One `bmad-build` session per spec file, strictly in the order of `stories.yaml` (1 → 2 → 3a → 3b → 4). Files shared between specs, each spec editing only its part as its file list says: `src/admin/AdministrationPage.jsx` (2, 3a, 3b) and `src/admin/administration.css` (2, 3a, 3b); `src/admin/ProjectMembers.jsx`, `src/admin/membersClient.js` and `browser-tests/project-members.spec.mjs` (3a makes them, 3b extends them). Specs 3a, 3b and 4 import from `administrationAddress.js` (spec 2) and specs 3a and 3b from `usersClient.js` without changing them; spec 2 copies `usersClient.js`'s read pattern without changing that file; spec 4 changes `usersClient.js` and `UserDetail.jsx`. `brownfield.md`'s table lists the shared files; each spec's Code Map its own.
- Local checks are targeted (Kevin's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, plus each page spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request.

### Ask First

- Any use of a Cloudflare account (none is planned).
- Any dependency, or changing a pinned version.
- Changing a reply shape an earlier story's tests pin (none is planned: D-11).
- Any text not in `wording.md`.

### Never

- Write a password, code, recovery code, secret, deployment key, set-up code, cookie value, invitation or reset secret, or token into any file, log or message.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Non-goals

- Scope state and last activity in the Projects table (story 2.1); Archive and Un-archive (story 6.16); latest backup (story 8.3); stored size (story 8.14). The table shows no empty columns for them.
- Renaming or removing a project: no story before Epic 6 asks for either.
- Members controls anywhere but Administration (D-14); standard users creating projects or managing members (story 1.15 lets them create, not add members).
- Adding an invited person who has not accepted: invite with projects (story 1.10).
- The activity-log entries for project creation and membership changes (story 1.14, D-16); tokens (story 1.19, D-16).
- Paging the Projects table or the projects list beyond D-2's and D-3's caps.
- The deferred items `deferred-intake.md` marks "not this story's".

## Access and restore

Story 1.12 adds no kind of record: projects (story 1.7) and memberships (story 1.8) already state that a revision restore leaves them unchanged (standing rule 9, D-15).

## Limits recorded

As listed at the end of `decisions.md`; accepted with the rulings, 2026-12-06.

## Success signal

- Server tests: the Projects read (every project, sorted, member counts including deactivated members and administrators, the cap and its flag, refused for a standard user, signed out, without a session and for an account required to set up two-step); a membership of a removed project not counted in a Users-read `projectCount` (D-17).
- Unit tests: the address module's new views; the Projects and members clients' mappings; the source sweep passes.
- Browser tests in Chromium and WebKit iPhone: the left-hand list and the Projects table; Create project there; a project's members: add as Editor and Viewer, change a role, remove with its explanation, each refusal shown and kept; administrators among members (D-9 as ruled); a standard Editor at every new address; a user's detail showing an administrator's memberships (D-10 as ruled); axe on each new screen.

## Assumptions

- An installation holds far fewer than 2,000 projects and 2,000 accounts in the proof of concept (D-2, D-6).
- No project can be removed before this story ships, so a project disappearing under an open members page is reached only by a test's direct write (D-12).
