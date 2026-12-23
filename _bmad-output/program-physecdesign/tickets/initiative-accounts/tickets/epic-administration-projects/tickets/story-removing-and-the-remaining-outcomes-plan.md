---
ticket: "3b"
title: "Story 1.12, spec 3b: Removing, and the remaining outcomes"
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
- [x] Browser tests first.
- [x] Remove and its step; held controls; no answer; refresh; guard.

**Acceptance Criteria:**
- Criterion 3 (remove): → "Remove". Criterion 4: → "Remove", "Remove cancelled". Criterion 5: → "Standard Editor".
- D-8: → "Stale Remove", "Row changes under the step", "Remove an administrator", "Remove deactivated"; D-12: → every "No answer" row, "Account changed; signed out", "Project gone"; D-7: → "Held"; D-1: → "Dialog closes". Deferred I7: → "Guard"; I9: → "No answer, landed".

**Deliberate breakages:** sending Remove before confirming; a Remove step that survives a read removing its row.

## Verification

`npm run typecheck`, `npm test`, `npm run build` (no server change, so no `npm run test:server`); then `project-members.spec.mjs admin-projects.spec.mjs membership.spec.mjs projects.spec.mjs administration.spec.mjs users-invite.spec.mjs` in **one** invocation per browser project, alone on the machine. The delayed reply by `page.route` with `route.fetch()` as above.

## Done looks like

The matrix passes in both projects with axe clean, and the six named files pass together.

## Review Triage Log

Review of 2026-12-07: three layers, each a subagent on Opus (`opus`) at medium effort (Kevin's explicit instruction): Blind Hunter (12 findings, floor 8 from a 55.8 kB diff), Edge Case Hunter (6), Verification Gap (2 gaps). The diff was taken from `b4bd926` (the tip of `story/1.12` this worktree was cut from) over `site-studio/`, not from the frontmatter's `baseline_commit` `8ea67c1`, which predates spec 1 and was kept as the workflow requires. Every finding has one row. B = Blind Hunter, E = Edge Case Hunter, V = Verification Gap.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1 | The step's Cancel is not held while its Remove is out; Cancel then closes the step, and the removal still lands | low | True, but the reply follows in moments and its status ("‹name› was removed…") then takes focus, so nothing is hidden; D-7 and the matrix's "Held" row list the row buttons, the step's Remove and Add only. Holding Cancel adds a guard for a case met rarely | rejected (low; not in the held list as ruled) |
| B2 | A members read that fails with the step open hides the step but keeps it set, so a later read with the same row and version draws it again, unfocused | low | True: `RemoveStep` is drawn only in the loaded branch and `removing` survived a failed read. A direct correction | patch: a members read answering anything but `members` closes the step |
| B3 | The step's question reads "Remove ‹name› from ?" while the project read is out or failed | low | True when the project's Try again sets it back to loading, or when the project read never answered; `wording.md` gives no other text (Ask First to add one) | patch: the question uses the last loaded project name, kept in a ref; the never-loaded case stays (see Build Record) |
| B4 | The `refresh` read holds no controls and can supersede a change's follow-up read, so a no-answer landed check returns silently | low | True in principle, but `refresh` rises only when the session-ended or set-up-only dialog closes as the same account, and a change out while such a dialog opens is unusual; a press during the refresh read sends the version shown, which the server refuses as stale with Read again (D-12). Queuing a refresh adds state for a rare race | rejected (low; same root cause as E3, E4, E5) |
| B5 | When a read closes the step, focus goes to an empty status line with no explanation | low | As ruled: D-8 (review E15) and the Always line say focus goes to the status line; any explaining text is not in `wording.md` (Ask First) | rejected (as specified) |
| B6 | `stepClosedByRead` is set by reads it is not for and cleared only by `readAgain` | false | `readAgain` resets it before its own read and after, so only a step closed during that Read again sends focus to the status line; no path shows a wrong focus | rejected |
| B7 | The landed check for Remove and Make after no answer is untested | medium | Same claim as V1 | patch (as V1) |
| B8 | Held during the read after a success, held while Remove or Make is out, and a read that removes the step's row are untested | low | The first two use the same `busy = sending !== null` the "Held" test pins (and 3a's tests the read after a success); the third is real: "Stale Remove" closes the step by its reply, not by a read, and it is the spec's deliberate breakage | patch: a read removing the step's row is tested; the rest rejected |
| B9 | The three no-answer tests each wait out the real 15-second limit; `page.clock` would be faster | low | True, but the spec asks for the delayed reply by `page.route` with `route.fetch()`, and `postJson`'s deadline against a fake clock is untried here | rejected (as specified) |
| B10 | The row's Remove has no `aria-expanded`/`aria-controls` for the step | low | Story 1.10's D-15 step in `UserDetail.jsx` has neither; focus goes to the step's heading and back by script, as ruled | rejected (matches the pattern D-8 names) |
| B11 | The diff leaves out the spec file and the deferred-work lines | false | The diff was cut to `site-studio/` on purpose; the records are written after review (this log, the Build Record, the dated lines) | rejected |
| B12 | The rewrapped comment in `AdministrationPage.jsx` breaks a sentence; the Standard Editor test uses `networkidle` and a `startsWith` filter on the accounts address | low | The comment: true, a direct correction. `networkidle` is how the test waits for every request the page would send before asserting none went; the `startsWith` filter is meant to catch any Administration accounts read | patch: the comment rewrapped; the rest rejected |
| E1 | Step question with an empty project name | low | Same claim as B3 | patch (as B3) |
| E2 | Step hidden by a failed members read reappears unfocused | low | Same claim as B2 | patch (as B2) |
| E3 | `refresh` during a change in flight supersedes its read | low | Same root cause as B4 | rejected (as B4) |
| E4 | A no-answer follow-up read superseded (`membersKind` null) leaves the no-answer line | low | Same root cause as B4: only a `refresh` or another read can supersede it, and every other read is held while the change is out | rejected (as B4) |
| E5 | `readAgain` superseded by a refresh asks focus for an undrawn `membersRetry` | low | Same root cause as B4; focus falls back to the heading | rejected (as B4) |
| E6 | A read that closes the step with no status line focuses an empty region | low | Same claim as B5; focusing Members instead contradicts D-8's ruling | rejected (as B5) |
| V1 | No test makes a Remove (or Make) go unanswered and land | medium | Gap, pre-verified. Make's role comparison is the branch Add's landed test exercises (`member.role === newRole`); Remove's `!member` branch and its name from the step are not | patch: a "No answer, landed (Remove)" browser test |
| V2 | Nothing tests that a deactivated administrator gets no other-administrator line | medium | Gap, pre-verified | patch: "Remove an administrator" also opens a deactivated administrator's step and finds neither added line |

No intent_gap, bad_spec or defer entry, so no loopback.

## Build Record

Built 2026-12-06 to 2026-12-07 with `bmad-build` (story 1.12 build spec 3b, Jira subtask SCRUM-326). The implementation was done by an Opus subagent from this spec, and the patch findings above were applied by the same subagent. `membersClient.js` is unchanged: spec 3a's unit tests already cover Remove's send.

- **Matrix:** every row is covered in `browser-tests/project-members.spec.mjs` (16 new tests, 33 in the file): "Remove", "Remove cancelled", "Remove an administrator" (also a deactivated administrator, who gets neither added line, V2), "Remove deactivated", "Stale Remove", "Row changes under the step" (a new version, then the row removed, B8), "Held", "No answer, landed", "No answer, landed (Remove)" (V1), "No answer, not landed", "No answer, read fails", "Account changed; signed out (mocked)", "Project gone (mocked)", "Dialog closes", "Guard", "Standard Editor". The axe check runs in "Remove" and "Standard Editor". Delayed replies use `page.route`: "landed" calls `route.fetch()` first and fulfils after the limit; "not landed" holds without fetching.
- **Decision, Claude's:** the Remove step is drawn under the members table, not inside the row, so it does not widen the horizontally scrolled table on a phone; focus goes to its heading and back to the row's Remove by script, as D-8 says.
- **Decision, Claude's:** a members read that fails after no answer counts as "that read does not answer", so the second no-answer line with Read again shows for a failure as for no reply (the client folds both into a failed read).
- **Decision, Claude's:** the no-answer line shows as soon as the change goes unanswered, before the read again (the order the Always line and the matrix give: "the line, the members and people read again, and the success status"); the success status replaces it when that read shows the change landed. Spec 3a's builder had suggested showing it only after the read; the frozen order was followed instead.
- **Decision, Claude's (review B2):** a members read that answers anything but the members closes an open Remove step, so it cannot come back unfocused after a later read.
- **Decision, Claude's (review B3):** the step's question uses the last project name the project read answered, so a project Try again does not empty it. If the project read has never answered (failed from the start while the members loaded), the name is still empty; `wording.md` gives no other text, so none was added.
- **Held:** while a change is out, and during the read after it, every row's Make and Remove, the step's Remove and Add are `aria-disabled` and send nothing (`inFlight`); Cancel is not held (review B1, rejected). Playwright counts an `aria-disabled` button as not enabled, so the test presses the held buttons with `force: true` and checks no request went.
- **Checks on the final tree (in `site-studio/`, one at a time):** `npm run typecheck` clean; `npm test` 660 of 660 passed; `npm run test:server` 69 files and 1,164 tests passed; `npm run build` succeeded (the existing chunk-size warning only). The six files (`project-members`, `admin-projects`, `membership`, `projects`, `administration`, `users-invite`) in one invocation per browser project after the patches: Chromium 102 passed (11.6 min), WebKit iPhone 102 passed (10.3 min), no flaky or retried test. Playwright output went to the session scratchpad, outside the repository.
- **Earlier runs:** before review, the implementation subagent's first Chromium run of the six files had one failure, `users-invite.spec.mjs` "Menu, Open, Escape" ("The administration page could not be loaded"), which passed on the rerun of the six files (101 passed); WebKit iPhone passed 101 on its first run. The failing test is outside this spec's change; it is reported as a possible flake.
- **Deliberate breakages:** not tried by hand. "Sending Remove before confirming" fails "Remove" (no request before the step's Remove). "A Remove step that survives a read removing its row" fails "Row changes under the step" (the row removed through the API, then Read again).
- **Deferred rows:** I7 for this page (the guard, "Guard") and I9's no-answer part (accepted limit 1.8 row 10; the three Add no-answer tests and "No answer, landed (Remove)") are done; dated "built" lines are in `deferred-work.md` (separate commit). The I7 entry stays open for `UserDetail.jsx` (spec 4).
- **Not done here, by the orchestrator's brief:** `sprint-status.yaml` was not synced (the workflow's in-progress and review syncs were skipped). No warning on removing the last Editor (Ask First; none was added).
