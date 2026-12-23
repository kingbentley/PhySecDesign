---
ticket: "3a"
title: "Story 1.12, spec 3a: The members page, adding and roles"
type: 'feature'
created: '2026-12-06'
status: 'done'
route: 'dispatch'
baseline_revision: '8ea67c1'
story_key: '1-12-administration-projects-and-members'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-12-administration-projects-and-members/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/deferred-intake.md'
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
- [x] Unit tests and browser tests first.
- [x] The client (complete); the page; add and role change.

**Acceptance Criteria:**
- Criterion 3 (add, change): → "Open", "Add Editor; add Viewer", "Role change". (Its remove part is spec 3b's "Remove".)
- D-9 (Kevin's): → "Administrator". D-12: → "Stale role", "Stale add", "Deactivated meanwhile", "Choice gone", "Demoted"; D-6: → "People read fails", "Members read pending", "No person"; D-7: → "Same names"; D-1: → "Demoted, Try again". Deferred I1, I4: every change followed by a read (the member's `active` and version from it); I8: → "Role change" (the member's list); I9: → "Stale add".

**Deliberate breakages:** a role change without the version read; reading the reply's member instead of reading again.

## Verification

`npm run typecheck`, `npm test`, `npm run build` (no server change, so no `npm run test:server`); then `project-members.spec.mjs admin-projects.spec.mjs membership.spec.mjs projects.spec.mjs administration.spec.mjs users-invite.spec.mjs` in **one** invocation per browser project, alone on the machine. Races between tabs are made by API calls between the page's read and the press, not by two pages.

## Done looks like

The matrix passes in both projects with axe clean, and the six named files pass together.

## Review Triage Log

Review of 2026-12-06: three layers, each a subagent on Opus (`opus`) at medium effort (Kevin's explicit instruction): Blind Hunter (15 findings, floor 10), Edge Case Hunter (4), Verification Gap (3 gaps, 1 other finding). The diff was taken from `ba88b9d` (the tip of `story/1.12` this worktree was cut from), untracked files included, not from the frontmatter's `baseline_commit` `8ea67c1`, which predates spec 1 and was kept as the workflow requires. Every finding has one row. B = Blind Hunter, E = Edge Case Hunter, V = Verification Gap.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1 | With the members read failed and the project read answered `project_not_found`, the page shows "Project not found" with no Try again | medium | True: `notFoundMessage` took the project read's answer once the members read was not loading, a failure included; a transient members failure (or a demoted non-member whose members read did not answer) was a dead end | patch: the project read's answer also waits while the members read is `failed`, so its failure line and Try again show |
| B2 | The `h2` is empty while the project read is out and after it fails | low | True, and as ruled: D-5 and `wording.md` ("empty until the project read answers"); any other text would be text `wording.md` does not give (Ask First). The failure line and Try again sit under it | rejected (as specified) |
| B3 | A read answered with another known refusal (`refused`) shows the connection line, not its own message | low | True, and the same as story 1.10's Users read and spec 2's Projects read (spec 2's B3): such refusals meet a GET only in misuse | rejected (matches the reads the page copies) |
| B4 | The no-answer line ("The members were read again…") shows before the read runs; `noAnswerUnread` is unused | low | True, but the no-answer path (the landed check and the second line) is spec 3b's by the frozen intent ("Remove, no answer … are spec 3b's"); 3a only reads again | rejected (spec 3b's; noted for its builder) |
| B5 | A change answered `not_signed_in` whose session read resolves null shows no line | false | `onSessionLost` resolves null when story 1.6's dialog opened and the refusal's message when the read cannot be checked; `UserDetail.jsx` (`case 'signedOut'`, line 511) does exactly this | rejected |
| B6 | Read again clears the line and focuses Members even when its members read failed | low | True: focus landed on a heading above the failure alert. A direct correction | patch: focus the members Try again when that read did not answer |
| B7 | No browser test of a failed project read, a change answered `project_not_found`, or a no-answer change | low | The first is V2 (patched). `project_not_found` on a change is reachable only by a direct write (SPEC Assumptions) and no answer is spec 3b's; both mappings are unit-tested in `members-client.test.mjs` | patch (as V2); the rest rejected |
| B8 | The cap line and "Everyone who can be added is already a member." are never browser-tested | medium | Same claim as V1 | patch (as V1) |
| B9 | The tests do not show that a change reads the people again | low | True: only the members GET was counted. A direct addition | patch: the add test also polls a `GET /api/v1/accounts` after the add |
| B10 | The set-up-only unit test does not assert the members read's outcome | low | True; a direct addition | patch: assert `refused` with the code's message |
| B11 | `getJson` and `readJson` are copied from `usersClient.js` | false | `usersClient.js` may only be imported in this spec (Never list) and spec 2 copied the same shape for the same reason (spec 2's B5); sharing it means changing that file, spec 4's | rejected |
| B12 | `notFound`, `roles` and spec 3b's Remove texts are unused | low | The Always rule makes the client complete with every text of `wording.md` (Remove's included, unit-tested); `notFound` equals the message the page shows | rejected (as specified) |
| B13 | The demoted view keeps an earlier status line beside the standard user's text | low | True: a change answered "Not saved: access changed.", then a read answered `administrator_only`, kept the line, also after a promotion. One line | patch: `demoted` clears the status line |
| B14 | The diff has no spec record, `wording.md` or `deferred-work.md` changes | false | The record and the deferred lines are written after review (this log, the Build Record, the dated lines); `wording.md` is frozen and unchanged by design | rejected |
| B15 | A rewritten comment in `AdministrationPage.jsx` is not rewrapped | low | True; a direct correction | patch |
| E1 | After a promotion an earlier status line stays over the freshly read page | low | Same root cause as B13 (the line set before the page turned to the standard user's text) | patch (as B13) |
| E2 | With the members read failed and the people loaded, Add a member shows only its heading | low | True, and as ruled: the form is held until the members read answers (D-6); a line there would be text `wording.md` does not give; the members failure line with Try again is just above | rejected (as specified) |
| E3 | After a successful add the button keeps saying "Adding…" while the read again runs | low | True; a direct correction (the controls stay held, as the code's comment wants) | patch: `sending` becomes `'read'` before the read again |
| E4 | A project `notFound` while the members read failed shows "Project not found", not the standard user's text, to a demoted non-member | medium | Same root cause as B1 | patch (as B1) |
| V1 | Cap line and "no one left" line untested | medium | Gap, pre-verified | patch: a "People capped, no one left" browser test with the accounts reply modified |
| V2 | The project read's failure line and Try again untested | medium | Gap, pre-verified | patch: a "Project read fails" browser test |
| V3 | The promotion re-read effect untested | medium | Gap, pre-verified; the sibling pages test theirs | patch: "Demoted, Try again" continues with a promotion |
| V4 | Empty `h2` while loading or failed (other finding) | low | Same claim as B2 | rejected (as B2) |

No intent_gap, bad_spec or defer entry, so no loopback.

## Build Record

Built 2026-12-06 with `bmad-build` (story 1.12 build spec 3a, Jira subtask SCRUM-325). The implementation was done by an Opus subagent from this spec, and the patch findings above were applied by the same subagent. The orchestrating session corrected one locator in the "Role change" test: its projects-list row filter used a locator rooted at `.projects-list`, which never matches inside a row (the first Chromium run's only failure, reproduced alone, not a flake).

- **Matrix:** every row is covered in `browser-tests/project-members.spec.mjs` (17 tests): "Open", "Empty" and "Add Editor; add Viewer" share one test, as do "Stale add" and "Choice gone"; the others have one each, plus "Project read fails" (V2) and "Cap and no one left" (V1, the Always rule's cap line); "Demoted, Try again" continues with a promotion (V3). The "Role change" test checks the POST carries the version read, that a members read follows, and that the member, signed in in another browser context, sees "Your role: Viewer" on their projects list (I8). Unit tests: the new `tests/members-client.test.mjs` (35 tests: every kind of every change, Remove's included, the inputs each sends, sending once, no answer, the deadlines, the set-up-only event and the wording).
- **Decision, Claude's:** "the add form is held until the members read has answered" is built as not drawing the form (Person absent) until then, the people read's own loading and failure lines still showing.
- **Decision, Claude's:** after a successful change every member control stays held (`aria-disabled`) until the read again has answered, so a second press cannot send a version that read is about to replace. This anticipates part of spec 3b's held controls; 3b still owns holding them while a change is out in full, with its tests.
- **Decision, Claude's:** the no-answer path in 3a shows the first no-answer line and reads again (so a landed change shows in the table); the landed check, the second line ("…Read the members again before trying once more.") and their tests are spec 3b's, as the intent says. `MEMBERS_MESSAGES.noAnswerUnread` and the Remove texts exist in the client already (it is complete in this spec) but the page does not use them yet.
- **Checks on the final tree (in `site-studio/`, one at a time):** `npm run typecheck` clean; `npm test` 660 of 660 passed; `npm run test:server` 69 files and 1,164 tests passed (run before the review patches, which touched no server or shared file); `npm run build` succeeded (the existing chunk-size warning only). The six files (`project-members`, `admin-projects`, `membership`, `projects`, `administration`, `users-invite`) in one invocation per browser project after the patches: Chromium 86 passed (8.9 min), WebKit iPhone 86 passed (6.9 min), no flaky or retried test. Playwright output went to the session scratchpad, outside the repository.
- **Deliberate breakages:** not tried by hand. "A role change without the version read" fails "Role change" (it pins the POST body with the stored version). "Reading the reply's member instead of reading again" fails "Role change" and "Open, Empty, Add…" (each polls for a members read after the change, and the add test for a people read).
- **Deferred rows:** I1 (entry 860, accepted limit 1.9 row 9) and I4 (accepted limit 1.8 row 15) closed; I8 (accepted limit 1.8 row 23) closed; I9 (accepted limit 1.8 row 10) closed for its stale part, the no-answer part being spec 3b's. Dated "built" lines are in `deferred-work.md` (separate commit).
- **Not done here, by the orchestrator's brief:** `sprint-status.yaml` was not synced (the workflow's in-progress and review syncs were skipped). No server test checks the client's addresses against `shared/routes.ts` (as `users-client-routes.test.ts` does for Users), since that would add a file outside this spec's list; the browser tests reach the real routes.
