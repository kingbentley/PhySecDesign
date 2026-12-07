---
title: "Story 1.12, spec 3: A project's members"
type: 'feature'
created: '2026-12-06'
status: 'draft'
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

> Builds to D-5 to D-9, D-11 to D-14 and D-18 (member names) **as recommended; draft, awaiting rulings: do not build until the orchestrator marks it ready-for-dev.** Needs spec 2. Owns criteria 3, 4 and 5. Takes deferred rows I1, I4 (if D-9 is ruled (a)), I7 (its new page), I8 and I9. Kevin's decision built here: D-9 (build as ruled; if ruled other than (a), the rows marked D-9 change with it).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.8's membership routes have no screen: no one can see a project's members, add a person, change a role or remove one.

**Approach:** The members page at `/administration/projects/<id>` (D-5), built on story 1.8's routes unchanged (D-11): the members table, Add a member from the Users read (D-6), Make Editor / Make Viewer (D-7), Remove with its explanation (D-8), every outcome (D-12), administrators among members (D-9), deactivated members (D-13). Covers CAP-3, CAP-4, CAP-5 and CAP-6's page part.

## Boundaries & Constraints

**Always:**
- New `src/admin/ProjectMembers.jsx`, rendered by `AdministrationPage.jsx` at `{ view: 'members' }` in place of spec 2's branch (`key` by the project id). Reads on mount, side by side: the project (`projectsClient.js` `readProject`), the members (`projectMembers`), the people (`usersClient.js` `readUsers`); each shows its loading line while out and its failure line with Try again; `project_not_found` shows Project not found, unless the members read answered `administrator_only`, which shows the standard user's text with the session read (D-1). It takes the page's `refresh` prop and reads all three again when it rises. The add form is held until the members read has answered (D-6).
- New `src/admin/membersClient.js`: the members read and the three changes, each sent once with the app's header through `postJson`, never again; mappings as D-12, on story 1.10's `changeOutcome` lines (stale kinds with Read again, `adminOnly`, `accountChanged`, `signedOut`, `projectGone`, `noAnswer` only for no reply, a cut-off body or unloadable rules, `refused` for the rest); reads 10 seconds, changes 15; `noteTwoStepSetupRequired` on every reply; texts from `wording.md`, word for word.
- The table as D-5 and D-9 (Administrator chip beside an administrator's name; the line about administrators always shown); the person list as D-6 (active non-members, administrators marked, Viewer by default); Make Editor / Make Viewer as D-7; Remove's step as D-8 (focus to its heading; Cancel returns focus to that row's Remove by script; the step closes on every reply, and on a read that changes or removes its row; it sends the version the row had when it opened). While a change is out the row buttons, the step's Remove and Add are held (`aria-disabled`); a second press sends nothing. The administrator chip and D-8's lines come from the people read by `accountId` (no chip and the plain text for a member it does not hold); the oneself line only while the session's role is administrator, the other-administrator line only for an active one. Accessible names begin with the visible label and carry name and email (D-7). After any read a chosen person no longer offered resets the choice; with the Users read truncated and no one left, the cap line shows instead.
- After every answered change and every stale refusal's Read again, the members and people are read again (D-11). No answer: the line, the read, and the success status if the read shows the change landed (D-12).
- One status line `role="status"`, class `project-members-status`, always rendered; focus after a reply in a layout effect, never behind an open dialog.
- Names link to `userPath(accountId)` (D-18).

**Ask First:** any reply shape change of story 1.8's routes; a confirmation for role changes.

**Never:** server files; `UserDetail.jsx`; `usersClient.js` and `administrationAddress.js` beyond importing.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Open | the Projects table's row link | `/administration/projects/<id>`: name heading, Open project, the line about administrators, the table; axe | N/A |
| Empty | project with no member | "No one is a member of this project yet. Administrators can still open it." | N/A |
| Add Editor; add Viewer | two standard accounts chosen, roles Editor and Viewer | each status; rows with role, Active chip, Added date; the person list no longer offers them; form cleared, Viewer chosen | N/A |
| No person | Add with "Choose a person" | "Choose a person.", nothing sent | N/A |
| Role change | Make Viewer on the Editor | "‹name› is now a Viewer."; row read again; that member signed in elsewhere then sees "Viewer" on their projects list | N/A |
| Remove | Remove, step shown, Remove | step text (criterion 4) before any request; then "‹name› was removed from this project. Their earlier entries stay."; row gone | N/A |
| Remove cancelled | Remove, then Cancel | nothing sent; focus back on that Remove | N/A |
| Administrator (D-9) | an administrator added as Viewer; oneself added | listed with the Administrator chip and role; Remove step adds the D-8 line for oneself and for another administrator | N/A |
| Deactivated (D-13) | a member deactivated through the routes | Deactivated chip; Make Editor and Remove work; not in the person list | N/A |
| Stale role | role changed through the API after the page read | "Not saved: ‹membership_changed›" with Read again; Read again shows the new state | N/A |
| Stale add | person added through the API after the page read | "Not saved: ‹member_exists›" with Read again; the choice kept | N/A |
| Deactivated meanwhile | person deactivated through the API, then Add | "Not saved: ‹account_deactivated›" with Read again | N/A |
| Demoted | page's administrator demoted through the API, then a change | "Not saved: access changed."; session read; page stays | N/A |
| No answer, landed | Add whose reply is held past the limit, the add landing | no-answer line, the read, then the success status | N/A |
| No answer, not landed | Add whose reply is held past the limit, the request never reaching the server | no-answer line, the read, the line stays, the choice kept | N/A |
| No answer, read fails | as above, the read after it failing | the second no-answer line with Read again | N/A |
| Stale Remove | Remove step open, the row removed through the API, then Remove | "Not saved: ‹membership_changed›" with Read again; the step closed, focus on the status line | N/A |
| Row changes under the step | Remove step open; Read again shows the row's new version | the step closes, focus on the status line | N/A |
| Choice gone | Add refused `member_exists`, then Read again | the choice reset to "Choose a person", the role kept; the stale line cleared, focus on the Members heading | N/A |
| Held | an Add held in flight | row buttons, Remove and Add `aria-disabled`; a press sends nothing | N/A |
| People read fails | `/api/v1/accounts` answers 500 | its line and Try again; the members table works; members show no chip | N/A |
| Members read pending | members read held, people answered | the add form held until the members read answers | N/A |
| Account changed; signed out (mocked) | a change answered `account_changed`; `not_signed_in` | its "Not saved:" line and the session read; story 1.6's dialog | N/A |
| Project gone (mocked) | a change answered `project_not_found` | Project not found | N/A |
| Same names | two members both named alike | the row buttons' accessible names differ by email | N/A |
| Demoted, Try again | the page's administrator demoted, then Try again on the members read | the standard user's text, not "Project not found" | N/A |
| Dialog closes | the session ends under the page; same account signs in again | the project, members and people read again | N/A |
| Guard (I7) | a change's reply arrives while My account is open | no focus moves under the dialog | N/A |
| Unknown project | address with an id no project has | "Project not found", `project_not_found`'s message, Back to Projects | N/A |
| Read fails | members read 500, then success | its line and Try again; then the table | N/A |
| Standard Editor (criterion 5) | standard user, Editor of the project, at `/administration/projects` and the members address; then `/projects` and the project's page | standard user's text and Go to Projects; no request to `/api/v1/projects/all`, `/api/v1/project/members` or `/api/v1/accounts`; no members control on `/projects` or the project page | N/A |

</frozen-after-approval>

## Code Map

- `AdministrationPage.jsx` (spec 2's `members` branch); `src/projects/projectsClient.js` `readProject` 233, `recordOutcome` 222; `src/admin/usersClient.js` `readUsers` 207, `changeOutcome` 365 (the pattern), `notSaved` 256, `USERS_MESSAGES`; `UsersTable.jsx` `RoleChip`, `StateChip`; `UserDetail.jsx` `Step` 110 (the confirmation pattern); `AdministrationPage.jsx` `cancelLink` 245–290 (held controls, no-answer check); `postJson.js`.
- Tests: new `tests/members-client.test.mjs`; new `browser-tests/project-members.spec.mjs` (accounts and projects only on `signInServers(project)[1]`, names with the file's label, browser project and repeat; administrators for the D-9 rows are fresh accounts made by the test, never the second server's own administrator; changes "meanwhile" are made through the API between the page's read and the press. A held reply: `postJson` aborts at its deadline, so a `page.route` that holds and then continues never reaches the server; for "No answer, landed" the handler calls `route.fetch()` first (the add lands) and fulfils the response only after the limit; for "not landed" it holds without fetching); `administration.css` for the page.

## Tasks & Acceptance

**Execution:**
- [ ] Unit tests and browser tests first.
- [ ] The client; the page; the outcomes.

**Acceptance Criteria:**
- Criterion 3: → "Open", "Add Editor; add Viewer", "Role change", "Remove". Criterion 4: → "Remove", "Remove cancelled". Criterion 5: → "Standard Editor".
- D-9 (Kevin's): → "Administrator". D-12: → every "No answer", "Stale", "Account changed", "Project gone" and "Choice gone" row; D-8's step: → "Stale Remove", "Row changes under the step"; D-6: → "People read fails", "Members read pending"; D-7: → "Held", "Same names"; D-1: → "Demoted, Try again", "Dialog closes". Deferred I7: → "Guard". Deferred I1, I4: every change followed by a read (the member's `active` and version from it); I8: → "Role change" (the member's list); I9: → "Stale add", "No answer, landed".

**Deliberate breakages:** sending Remove before confirming; a role change without the version read; reading the reply's member instead of reading again.

## Verification

`npm run typecheck`, `npm test`, `npm run build` (no server change, so no `npm run test:server`); then `project-members.spec.mjs admin-projects.spec.mjs membership.spec.mjs projects.spec.mjs administration.spec.mjs users-invite.spec.mjs` in **one** invocation per browser project, alone on the machine. Races between tabs are made by API calls between the page's read and the press, not by two pages; the delayed reply by `page.route` with `route.fetch()` as above.

## Done looks like

The matrix passes in both projects with axe clean, and the six named files pass together.
