---
ticket: 8
title: 'Story 1.12 whole-story review: fix the ruled findings'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-12-administration-projects-and-members/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/wording.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/review-whole-story.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.12's whole-story review (2026-12-07, 17 findings, 6 doubts) left these ruled "fix" by the orchestrator: #1 a failed `CreateProjectForm-*.css` escapes the page retry, so the create form opens unstyled; #2 the Remove step asks "Remove ‹name› from ?" when no project name was read; #3 no server test pins the Projects and members clients' addresses to `shared/routes.ts`; #4 nothing asserts the Users read stays off at the Projects views, nor counts the members page's accounts reads exactly; #5 a no-answer change whose follow-up read was replaced leaves the first line with no Read again; #6 a not-found project whose members read failed shows an empty heading; #7 the row shown from a create's reply goes last, and past the cap; #10 the unused `PROJECTS_ADMIN_MESSAGES.backToProjects`; #11 wording asserted only weakly or as absent; #12, #13, #17 bookkeeping in `accepted-limits.md` and `deferred-work.md`.

**Approach:** As ruled in the orchestrator's brief of 2026-12-07 (Claude, accepted on Kevin's instruction): `retryPage` also reloads every stylesheet link that failed to load; the new text "Remove ‹name› from this project?" when no project name has been read; a new `server-tests/admin-clients-routes.test.ts`; tests only for #4 and #11; `TEXT.noAnswerUnread` with Read again when the follow-up read was replaced; the project read's not-found answer once the members read has failed; the fallback row inserted in the table's order and not added to a capped table; `backToProjects` removed from the Projects client only (`notFound` and `roles` stay); the records as the report says. Not fixed: #8, #9, #14 (post-PoC, filed by the orchestrator), #15, #16 (accepted as built). No server or `shared/` change; the frozen spec folder is not edited except the report's appended rulings section. One local commit round, nothing pushed.

</frozen-after-approval>

## Implementation Notes

- `bmad-quick-dev` is not in this install's catalog (`_bmad/_config/bmad-help.csv`); `bmad-build` took its one-shot route (no intent gaps, nothing irreversible, the brief names every fix), as stories 1.10's and 1.11's review fixes did. Worktree `story-1-12-review-fix-1-9d3826`, cut from `story/1.12` at `827508e`. No sprint-status change: a review fix inside story 1.12.
- Every finding was checked against the code first; all held as the report describes them. 1.8 row 23 does exist in `accepted-limits.md` (the report could not find it): it is "A role change on the list is not browser-tested", taken by story 1.12's intake row I8 and built by spec 3a, so it is closed with the others.
- Tests first: every new or changed browser test was run on a build of the unfixed source (with #4's Users-read gate reverted to the old `!replacing` condition for the same build) in Chromium, and each failed at its own assertion: #1 both "Shared stylesheet retry" (form unstyled), #2 "Remove, project unread" (no group named "… from this project?"), #4 admin "List" and "Dialog closes" (a Users read seen) and members "Dialog closes" ("one accounts read"), #5 "No answer, read replaced" (the first no-answer line stayed), #6 "Unknown project, members read fails" (no "Project not found"), #7 "Create, read fails" (row appended last) and "Create, read fails, capped" (status line not focused, a row added). The unit cases for #2, #7 and #10 failed before the code. #3's server test passed first (the addresses match today) and failed when `MEMBER_CHANGE_URLS.role` was changed. #11's asserts are tests only and passed on the unfixed build, as the code was right.
- #1: `main.jsx` records each stylesheet link whose load fails (a capture-phase `error` listener on the document, since the event does not bubble) and `retryPage` reloads those as well as the page's own. Chosen over "every link whose `sheet` is null" because a link still loading also has a null `sheet`, and replacing it would leave another import's preload waiting on a removed link. After the review, a failed link of another chunk is reloaded with `allSettled`, so only the page's own stylesheets decide the retry.
- #2: new text `removeQuestionThisProject` in `membersClient.js` ("Remove ‹name› from this project?"), used while no project name has been read.
- #5: the replaced follow-up read shows `TEXT.noAnswerUnread` with Read again, as ruled (the simplest option); the landed check is not run against the replacing read.
- #6: the project read's `notFound` shows once the members read is anything but loading (its `administrator_only` answer replaces the page before this test).
- #7: `withCreatedProject` in `projectsAdminClient.js` (pure, unit-tested) inserts by the server's collator; it adds nothing to a truncated table or, after the review, to one already at the cap (`PROJECTS_TABLE_CAP`, pinned to `PROJECTS_READ_LIMIT` by the server test, which also checks the order against `sortProjects`).
- #10: `PROJECTS_ADMIN_MESSAGES.backToProjects` removed; its unit assert now checks it is absent.
- Records: `accepted-limits.md` (1.8/15, 1.8/23, 1.9/9 closed; 1.8/10 partly closed; 1.7/6 to story 2.1; counts 1.8 25→23, 1.9 19→18; after the review, the "Ten most" item 7 and the overall count); `deferred-work.md` (#17 dates; #13's entry for story 2.1).
- Files: `site-studio/src/main.jsx`, `src/admin/ProjectMembers.jsx`, `src/admin/membersClient.js`, `src/admin/ProjectsAdmin.jsx`, `src/admin/projectsAdminClient.js`; tests `browser-tests/projects.spec.mjs`, `admin-projects.spec.mjs`, `project-members.spec.mjs`, `tests/members-client.test.mjs`, `tests/projects-admin-client.test.mjs`, new `server-tests/admin-clients-routes.test.ts`; records as above and the rulings section appended to `review-whole-story.md`.

## Review Triage Log

One Blind Hunter layer (the one-shot route's review), a subagent started on model `opus` at effort `medium`, Kevin's instruction; the effort was set at launch. 11 findings on the uncommitted diff (floor 9).

1. `retryPage`'s `Promise.all` lets another chunk's failing stylesheet stop a page's retry — **medium, patched**: others reloaded with `allSettled`.
2. #1 tests cover only one failure then success — **low, rejected**: a second failure of the page's own stylesheet is the existing ruled behaviour (story 1.7's retry), and the regression in 1 is fixed by construction.
3. `waitForLoadState("networkidle")` returns at once after in-page navigation, so the #4 asserts could pass early — **false for the regression named**: on the unfixed build with the gate reverted, all three #4 asserts failed. Timing could weaken them in theory; not changed.
4. `withCreatedProject` adds a row to a table of exactly 2,000 rows not marked truncated — **low, patched** (`PROJECTS_TABLE_CAP`, pinned by a server test).
5. The client's collator copies the server's with nothing checking them — **low, patched**: server test against `sortProjects`.
6. #5 says "Not saved" even when the replacing read shows the change landed — **low, rejected**: the orchestrator ruled the `noAnswerUnread` option; Read again then shows the truth.
7. Rulings not recorded — **false**: written after the review, with the commit.
8. Spec record a stub — **false**: completed after the review.
9. Two summary passages of `accepted-limits.md` stale, and a date mismatch — **low, patched**.
10. #6's test covers only a 500, not no answer — **low, rejected**: both leave the members read in the same `failed` state, one code path.
11. The new story 2.1 entry may be missed, as story 2.1's criteria omit it — **low, patched**: the entry says its intake must pick it up.
