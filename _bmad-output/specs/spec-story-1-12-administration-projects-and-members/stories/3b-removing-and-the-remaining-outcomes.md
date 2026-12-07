---
title: "Story 1.12, spec 3b: Removing, and the remaining outcomes"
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

> Builds to D-8, D-12 (no answer, held controls, the mocked outcomes), D-14, D-1 (the members view's refresh) and D-9 (Remove's lines) as ruled. Needs spec 3a, in the same files. Owns criteria 4 and 5. Takes deferred rows I7 (its page) and I9 (its no-answer part). **Frozen 2026-12-06 on the rulings (all option (a)); ready for `bmad-build`.** Kevin's decision built here: D-9.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After spec 3a a member can be added and their role changed, but not removed; an unanswered change, a dialog closing over the page and the held controls are not handled; criterion 5 has no test.

**Approach:** Remove with its confirmation step (D-8), the no-answer path with its landed check (D-12), held controls (D-7), the members view's refresh after a dialog (D-1), the focus guard, and the standard Editor test (D-14). Covers CAP-3 (remove), CAP-4 and CAP-5.

## Boundaries & Constraints

**Always:**
- `ProjectMembers.jsx` (spec 3a's): each row gains Remove (accessible name "Remove: ‹name› (‹email›)"); Remove's step as D-8 (focus to its heading; Cancel returns focus to that row's Remove by script; the step closes on every reply, and on a read that changes or removes its row, focus to the status line; it sends the version the row had when it opened). The oneself line shows only while the session's role is administrator, the other-administrator line only for an active administrator held by the people read; otherwise the plain text.
- While a change is out the row buttons (Make, Remove), the step's Remove and Add are held (`aria-disabled`); a second press sends nothing.
- No answer (D-12): the line, the members and people read again, and the success status if that read shows the change landed (an add also clears the form; otherwise the choice is kept); if that read does not answer, the second no-answer line with Read again.
- The members view takes the page's `refresh` prop and reads the project, members and people again when it rises (D-1).
- The focus layout effect does nothing while `[aria-modal="true"]` is open.
- `membersClient.js` changes only if spec 3a left Remove's send untested; its mappings are spec 3a's.

**Ask First:** a warning on removing the last Editor.

**Never:** server files; `UserDetail.jsx`; `usersClient.js` and `administrationAddress.js` beyond importing.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Remove | Remove, step shown, Remove | step text (criterion 4) before any request; then "‹name› was removed from this project. Their earlier entries stay."; row gone; focus on the status line | N/A |
| Remove cancelled | Remove, then Cancel | nothing sent; focus back on that Remove (WebKit included) | N/A |
| Remove an administrator (D-9) | a fresh administrator member; oneself | the step adds the other-administrator line; for oneself the oneself line | N/A |
| Remove deactivated (D-13) | a deactivated member | Remove works | N/A |
| Stale Remove | Remove step open, the row removed through the API, then Remove | "Not saved: ‹membership_changed›" with Read again; the step closed, focus on the status line | N/A |
| Row changes under the step | Remove step open; Read again shows the row's new version | the step closes, focus on the status line | N/A |
| Held | an Add held in flight | row buttons, an open step's Remove and Add `aria-disabled`; a press sends nothing | N/A |
| No answer, landed | Add whose reply is held past the limit, the add landing | no-answer line, the read, then the success status; form cleared | N/A |
| No answer, not landed | Add whose reply is held past the limit, the request never reaching the server | no-answer line, the read, the line stays, the choice kept | N/A |
| No answer, read fails | as above, the read after it failing | the second no-answer line with Read again | N/A |
| Account changed; signed out (mocked) | a change answered `account_changed`; `not_signed_in` | its "Not saved:" line and the session read; story 1.6's dialog | N/A |
| Project gone (mocked) | a change answered `project_not_found` | Project not found | N/A |
| Dialog closes | the session ends under the page; the same account signs in again in the dialog | the project, members and people read again | N/A |
| Guard (I7) | a change's reply arrives while My account is open | no focus moves under the dialog | N/A |
| Standard Editor (criterion 5) | standard user, Editor of the project, at `/administration/projects` and the members address; then `/projects` and the project's page | standard user's text and Go to Projects; no request to `/api/v1/projects/all`, `/api/v1/project/members` or `/api/v1/accounts`; no members control on `/projects` or the project page | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/ProjectMembers.jsx` (spec 3a's); `UserDetail.jsx` `Step` 110 (the confirmation pattern, read only); `AdministrationPage.jsx` `cancelLink` 245–290 (held controls, no-answer check, read only) and its `refresh` wiring (`detailRefresh` 213–222: the members view gets the same signal; this spec's only change to that file).
- Tests: `browser-tests/project-members.spec.mjs` (spec 3a's file, rows added). A held reply: `postJson` aborts at its deadline, so a `page.route` that holds and then continues never reaches the server; for "No answer, landed" the handler calls `route.fetch()` first (the add lands) and fulfils the response only after the limit; for "not landed" it holds without fetching. `administration.css` if the step needs it.

## Tasks & Acceptance

**Execution:**
- [ ] Browser tests first.
- [ ] Remove and its step; held controls; no answer; refresh; guard.

**Acceptance Criteria:**
- Criterion 3 (remove): → "Remove". Criterion 4: → "Remove", "Remove cancelled". Criterion 5: → "Standard Editor".
- D-8: → "Stale Remove", "Row changes under the step", "Remove an administrator", "Remove deactivated"; D-12: → every "No answer" row, "Account changed; signed out", "Project gone"; D-7: → "Held"; D-1: → "Dialog closes". Deferred I7: → "Guard"; I9: → "No answer, landed".

**Deliberate breakages:** sending Remove before confirming; a Remove step that survives a read removing its row.

## Verification

`npm run typecheck`, `npm test`, `npm run build` (no server change, so no `npm run test:server`); then `project-members.spec.mjs admin-projects.spec.mjs membership.spec.mjs projects.spec.mjs administration.spec.mjs users-invite.spec.mjs` in **one** invocation per browser project, alone on the machine. The delayed reply by `page.route` with `route.fetch()` as above.

## Done looks like

The matrix passes in both projects with axe clean, and the six named files pass together.
