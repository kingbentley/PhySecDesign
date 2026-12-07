---
title: "Story 1.12, spec 3a: The members page, adding and roles"
type: 'feature'
created: '2026-12-06'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '8ea67c1'
story_key: '1-12-administration-projects-and-members'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/deferred-intake.md'
---

> Builds to D-5, D-6, D-7, D-9, D-11, D-12 (the client's whole mapping; the page's stale, demoted and read outcomes), D-13, D-1 (the members view's read rules) and D-18 (member names) as ruled. Needs spec 2. Owns criterion 3. Takes deferred rows I1, I4, I8 and I9 (its stale part). **Frozen 2026-12-06 on the rulings (all option (a)); ready for `bmad-build`.** Kevin's decision built here: D-9. Spec 3b follows it in the same files (split from the former spec 3 on 2026-12-06 for size).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.8's membership routes have no screen: no one can see a project's members, add a person or change a role.

**Approach:** The members page at `/administration/projects/<id>` (D-5), built on story 1.8's routes unchanged (D-11): the members table, Add a member from the Users read (D-6), Make Editor / Make Viewer (D-7), administrators among members (D-9), deactivated members (D-13), and the client's whole outcome mapping (D-12). Remove, no answer, held controls and the remaining page rows are spec 3b's. Covers CAP-3 (add, change) and CAP-6's page part.

## Boundaries & Constraints

**Always:**
- New `src/admin/ProjectMembers.jsx`, rendered by `AdministrationPage.jsx` at `{ view: 'members' }` in place of spec 2's branch (`key` by the project id). Reads on mount, side by side: the project (`projectsClient.js` `readProject`), the members (`projectMembers`), the people (`usersClient.js` `readUsers`); each shows its loading line while out and its failure line with Try again; `project_not_found` shows Project not found, unless the members read answered `administrator_only`, which shows the standard user's text with the session read (D-1). The add form is held until the members read has answered (D-6).
- New `src/admin/membersClient.js`, complete in this spec: the members read and all three changes (read, add, role, remove), each change sent once with the app's header through `postJson`, never again; mappings as D-12, on story 1.10's `changeOutcome` lines (stale kinds with Read again, `adminOnly`, `accountChanged`, `signedOut`, `projectGone`, `noAnswer` only for no reply, a cut-off body or unloadable rules, `refused` for the rest); reads 10 seconds, changes 15; `noteTwoStepSetupRequired` on every reply; texts from `wording.md`, word for word. Its unit tests cover every kind for every change, Remove's included.
- The table as D-5 and D-9 (Administrator chip beside an administrator's name, from the people read by `accountId`, none for a member it does not hold; the line about administrators always shown); the person list as D-6 (active non-members, administrators marked, Viewer by default for everyone); Make Editor / Make Viewer as D-7, accessible names beginning with the visible label and carrying name and email. After any read a chosen person no longer offered resets the choice; with the Users read truncated and no one left, the cap line shows instead.
- After every answered change and every stale refusal's Read again, the members and people are read again (D-11); after Read again the stale line clears and focus goes to the Members heading; a field check focuses Person.
- One status line `role="status"`, class `project-members-status`, always rendered; focus after a reply in a layout effect, never behind an open dialog.
- Names link to `userPath(accountId)` (D-18). Each row's Remove button is not rendered in this spec (spec 3b adds it).

**Ask First:** any reply shape change of story 1.8's routes; a confirmation for role changes.

**Never:** server files; `UserDetail.jsx`; `usersClient.js` and `administrationAddress.js` beyond importing; the Remove step (spec 3b).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Open | the Projects table's row link | `/administration/projects/<id>`: name heading, Open project, the line about administrators, the table; axe | N/A |
| Empty | project with no member | "No one is a member of this project yet. Administrators can still open it." | N/A |
| Add Editor; add Viewer | two standard accounts chosen, roles Editor and Viewer | each status; rows with role, Active chip, Added date; the person list no longer offers them; form cleared, Viewer chosen | N/A |
| No person | Add with "Choose a person" | "Choose a person.", nothing sent; focus on Person | N/A |
| Role change | Make Viewer on the Editor | "‹name› is now a Viewer."; row read again; that member signed in elsewhere then sees "Viewer" on their projects list | N/A |
| Administrator (D-9) | a fresh administrator account added as Viewer; oneself added | listed with the Administrator chip and role; Make Editor works on them | N/A |
| Deactivated (D-13) | a member deactivated through the routes | Deactivated chip; Make Editor works; not in the person list | N/A |
| Stale role | role changed through the API after the page read | "Not saved: ‹membership_changed›" with Read again; Read again shows the new state | N/A |
| Stale add | person added through the API after the page read | "Not saved: ‹member_exists›" with Read again; the choice kept | N/A |
| Deactivated meanwhile | person deactivated through the API, then Add | "Not saved: ‹account_deactivated›" with Read again | N/A |
| Choice gone | Add refused `member_exists`, then Read again | the choice reset to "Choose a person", the role kept; the stale line cleared, focus on the Members heading | N/A |
| Demoted | page's administrator demoted through the API, then a change | "Not saved: access changed."; session read; page stays | N/A |
| Demoted, Try again | the page's administrator demoted, then Try again on the members read | the standard user's text, not "Project not found" | N/A |
| People read fails | `/api/v1/accounts` answers 500 | its line and Try again; the members table works; members show no chip | N/A |
| Members read pending | members read held, people answered | the add form held until the members read answers | N/A |
| Same names | two members both named alike | the row buttons' accessible names differ by email | N/A |
| Unknown project | address with an id no project has | "Project not found", `project_not_found`'s message, Back to Projects | N/A |
| Read fails | members read 500, then success | its line and Try again; then the table | N/A |

</frozen-after-approval>

## Code Map

- `AdministrationPage.jsx` (spec 2's `members` branch); `src/projects/projectsClient.js` `readProject` 233, `recordOutcome` 222; `src/admin/usersClient.js` `readUsers` 207, `changeOutcome` 365 (the pattern), `notSaved` 256, `USERS_MESSAGES`; `UsersTable.jsx` `RoleChip`, `StateChip`; `postJson.js`.
- Tests: new `tests/members-client.test.mjs` (every mapping, Remove's included); new `browser-tests/project-members.spec.mjs` (accounts and projects only on `signInServers(project)[1]`, names with the file's label, browser project and repeat; administrators for the D-9 rows are fresh accounts made by the test, never the second server's own administrator; changes "meanwhile" are made through the API between the page's read and the press); `administration.css` for the page.

## Tasks & Acceptance

**Execution:**
- [ ] Unit tests and browser tests first.
- [ ] The client (complete); the page; add and role change.

**Acceptance Criteria:**
- Criterion 3 (add, change): → "Open", "Add Editor; add Viewer", "Role change". (Its remove part is spec 3b's "Remove".)
- D-9 (Kevin's): → "Administrator". D-12: → "Stale role", "Stale add", "Deactivated meanwhile", "Choice gone", "Demoted"; D-6: → "People read fails", "Members read pending", "No person"; D-7: → "Same names"; D-1: → "Demoted, Try again". Deferred I1, I4: every change followed by a read (the member's `active` and version from it); I8: → "Role change" (the member's list); I9: → "Stale add".

**Deliberate breakages:** a role change without the version read; reading the reply's member instead of reading again.

## Verification

`npm run typecheck`, `npm test`, `npm run build` (no server change, so no `npm run test:server`); then `project-members.spec.mjs admin-projects.spec.mjs membership.spec.mjs projects.spec.mjs administration.spec.mjs users-invite.spec.mjs` in **one** invocation per browser project, alone on the machine. Races between tabs are made by API calls between the page's read and the press, not by two pages.

## Done looks like

The matrix passes in both projects with axe clean, and the six named files pass together.
