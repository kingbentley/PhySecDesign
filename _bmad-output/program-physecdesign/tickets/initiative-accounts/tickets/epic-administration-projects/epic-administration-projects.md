---
tracker_id: "SCRUM-108"
type: epic
title: "Story 1.12: Administration: projects and members"
parent: "initiative-accounts"
covers: ["R3", "R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-12-administration-projects-and-members/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/deferred-intake.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/review-spec.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/review-whole-story.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/wording.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-10-administration-users/SPEC.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.12: Administration: projects and members

## Description

As an administrator, I want to see every project and manage who belongs to each, so that the right people can open the right properties.

FR-70 lists Projects in Administration and FR-68 gives membership as the only way a standard user reaches a project. Story 1.8 built the membership functions on the server and left their screens here; until now an administrator can add a person to a project only by inviting them with it (story 1.10), and nothing in the app shows who belongs to a project, changes a role or removes anyone.

## Outcome

The right people can open the right properties.

## Requirements

- R1 (CAP-1): Administration's left-hand list gains Projects, which lists every project with its name, members and creation date. Success: As D-1, D-2: `/administration/projects` shows the table (criteria 1, 2); the list holds Users and Projects, the current one marked; a standard user there sees story 1.10's standard user's text and no request is sent.
- R2 (CAP-2): An administrator creates a project from the Projects table. Success: As D-4: Create project there makes the project through story 1.7's route, the table shows it without a reload and focus goes to its row (criterion 2); the projects list's form behaves as before.
- R3 (CAP-3): A project's row opens its members, where an administrator adds a user as Editor or Viewer, changes a role and removes a member. Success: As D-5 to D-8, D-11 to D-13: `/administration/projects/<id>` lists the members; Add, Make Editor / Make Viewer and Remove each send story 1.8's route once with the version read, then read the members again (criterion 3); every refusal shows "Not saved: ‹reason›" and keeps what was chosen.
- R4 (CAP-4): Removing a member explains that the person's earlier entries stay. Success: As D-8: Remove asks to confirm with that sentence before anything is sent (criterion 4).
- R5 (CAP-5): A standard user who is a project's Editor finds no members control anywhere. Success: As D-14: at `/administration/projects` and a project's members address they see the standard user's text and send no Administration request; the projects list and the project page offer none; the members routes refuse them (criterion 5).
- R6 (CAP-6): Administrators' own memberships are shown and changed where everyone's are. Success: As D-9 and D-10 (both the product owner's): a project's members list administrators with their stored role, marked, and lets them be added, changed and removed; a user's detail and the demotion step show which projects an administrator would keep.
- R7 (CAP-7): The deferred items that bind this story are met and recorded. Success: Every row of `deferred-intake.md` marked Taken or Taken in part has its verdict met by the spec it names; its dated lines were written to `deferred-work.md` with the freeze (2026-12-06), and each build spec's record adds its own.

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
- Local checks are targeted (the product owner's standing rule, 2026-11-29): `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, plus each page spec's browser files in both projects. The whole browser suite runs in CI on the story's pull request.

### Ask First
- Any use of a Cloudflare account (none is planned).
- Any dependency, or changing a pinned version.
- Changing a reply shape an earlier story's tests pin (none is planned: D-11).
- Any text not in `wording.md`.

### Never
- Write a password, code, recovery code, secret, deployment key, set-up code, cookie value, invitation or reset secret, or token into any file, log or message.
- Edit files by bulk search-and-replace; touch the untracked `.claude/` or `Site Studio UX screens.pdf`; change `sprint-status.yaml` or planning documents from a spec build.

## Done when

- Server tests: the Projects read (every project, sorted, member counts including deactivated members and administrators, the cap and its flag, refused for a standard user, signed out, without a session and for an account required to set up two-step); a membership of a removed project not counted in a Users-read `projectCount` (D-17).
- Unit tests: the address module's new views; the Projects and members clients' mappings; the source sweep passes.
- Browser tests in Chromium and WebKit iPhone: the left-hand list and the Projects table; Create project there; a project's members: add as Editor and Viewer, change a role, remove with its explanation, each refusal shown and kept; administrators among members (D-9 as ruled); a standard Editor at every new address; a user's detail showing an administrator's memberships (D-10 as ruled); axe on each new screen.

## Boundaries

- Scope state and last activity in the Projects table (story 2.1); Archive and Un-archive (story 6.16); latest backup (story 8.3); stored size (story 8.14). The table shows no empty columns for them.
- Renaming or removing a project: no story before Epic 6 asks for either.
- Members controls anywhere but Administration (D-14); standard users creating projects or managing members (story 1.15 lets them create, not add members).
- Adding an invited person who has not accepted: invite with projects (story 1.10).
- The activity-log entries for project creation and membership changes (story 1.14, D-16); tokens (story 1.19, D-16).
- Paging the Projects table or the projects list beyond D-2's and D-3's caps.
- The deferred items `deferred-intake.md` marks "not this story's".

### Access and restore

Story 1.12 adds no kind of record: projects (story 1.7) and memberships (story 1.8) already state that a revision restore leaves them unchanged (standing rule 9, D-15).

### Limits recorded

As listed at the end of `decisions.md`; accepted with the rulings, 2026-12-06.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R3, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.12: Administration: projects and members"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-12-administration-projects-and-members/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/deferred-intake.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/review-spec.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/review-whole-story.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/wording.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-10-administration-users/SPEC.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md
- source — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — _bmad-output/program-physecdesign/accepted-limits.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: An installation holds far fewer than 2,000 projects and 2,000 accounts in the proof of concept (D-2, D-6).
- Assumption: No project can be removed before this story ships, so a project disappearing under an open members page is reached only by a test's direct write (D-12).
