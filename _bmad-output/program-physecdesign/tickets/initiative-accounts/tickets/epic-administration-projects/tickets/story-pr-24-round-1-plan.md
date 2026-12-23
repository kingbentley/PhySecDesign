---
ticket: 5
title: 'Story 1.12, pull request 24, review round 1: fix the ruled findings'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-12-administration-projects-and-members/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/wording.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/review-whole-story.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/tickets/story-projects-in-administration-plan.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Codacy and CodeRabbit left 13 open threads on pull request 24 (story 1.12, round 1). Those ruled "fix": a `CreateProjectForm-*.css` failing twice opens the page unstyled (`main.jsx`); a create's fallback row with no earlier successful read hides the failure line, so existing projects cannot be recovered; a Try again that replaces a create's follow-up read loses the fallback row; a stale `administrator_only` answering after the session showed a promotion leaves the standard user's text on the Projects table and the members page; the no-answer landed check reads a shared list a later read may have overwritten; a GET is left running when the rules fail to load (`membersClient.js`, `projectsAdminClient.js`); the members table's caption claims access a deactivated member lacks; and `accepted-limits.md` 1.8 row 10 overstates what the screen shows.

**Approach:** As ruled in the orchestrator's brief of 2026-12-07 (Claude, accepted on Kevin's instruction): stylesheets that fail during a page's own load attempt are required on its retry, those that failed earlier stay `allSettled`; the failure line with Try again kept beside the fallback row until a read has answered the table, with existing texts only; the created project kept pending across read generations, with the `adminOnly`, `signedOut`, cap and duplicate-id guards; one more read after a stale `administrator_only` when the session already showed the promotion, never a loop; the landed check on the list its own read answered (the `null` fallback unchanged); the GET aborted when the read ends; the caption "Project members"; row 10 qualified with story 1.12's limit 9. Not changed: the tie-breaker thread (disproven), the duplication thread (declined), the D-11/D-12 thread (frozen file; clarified in the record). No server or `shared/` change; the frozen spec folder is not edited except the appended section of `review-whole-story.md`. One local commit, nothing pushed.

</frozen-after-approval>

## Implementation Notes

- `bmad-build`'s one-shot route, as the whole-story review fix took (no intent gaps, nothing irreversible, the brief names every fix). Worktree `story-1-12-pr-round-1-8d3150`, cut from `story/1.12` at `5ea1a68`. No sprint-status change: a review fix inside story 1.12.
- Every thread was read through `gh api graphql` (read only) and checked against the code first; every "fix" ruling held. The tie-breaker thread is disproven: `sortProjects` (`server/installation/projectStore.ts`) orders by name, then `created_at` ascending, then id, and `withCreatedProject` inserts before the first row whose name compares greater, so after every row of the same name, where the newest project sorts; the unit test "goes in the table's order: … after rows of the same name" pins it. Only a project created in the same millisecond with a smaller id would differ, until the next read.
- Fix 2 against spec 2's frozen block: the block says "on success the table is read again (the row from the reply if the read fails)". Keeping the failure line beside the row does not contradict it (the row is still shown); B1's rejection is in spec 2's triage log, outside the frozen block.
- Tests first: the seven new browser tests were run in Chromium on a build of the source with only the client changes (caption, abort) applied, and each failed at its own assertion (the stylesheet test: no load-failure heading; first read failed: no failure line; read replaced: no row; the two Projects promotion tests: no table, and no second read; the members promotion test: no members; landed, list replaced: the no-answer line stayed). With the fixes, all seven passed. The two unit tests for the abort failed before the client change; the caption asserts were changed with the caption.
- Fix 1: `main.jsx`'s `loadPage` notes the stylesheets that had failed before a page's import; `retryPage` requires the page's own and every one that failed since, and settles only the earlier ones.
- Fix 2 and 3: `ProjectsAdmin.jsx` keeps `pendingCreated` (set by `created`, consumed by the next read that answers in its generation: a table read drops it, `administrator_only` and a lost session drop it, anything else shows it) and `readOnce` (until a read has answered the table, the fallback keeps `TEXT.loadFailed` with Try again above the table). `read` no longer takes `added`.
- Fix 4: both pages keep `promotedUnseen`, set when the session shows a rise while the page is not the standard user's text; when a read then answers `administrator_only`, the rise effect reads again and clears it, so a second refusal stays. Chosen over re-reading whenever the session shows an administrator, which would add a read to every ordinary demotion whose session read has not yet run. Cleared also by a read that answers the table (Projects) or the members (members page).
- Fix 5: `readMembersPart` takes `onMembers`, given the list that read answered; the no-answer path passes it through `readLists` and checks that list. The shared `membersNow` ref is removed (it had no other use).
- Fix 6: `getJson` in both clients aborts its controller in `finally`. `usersClient.js` has the same gap (its `finally` only clears the timer); not changed, as ruled.
- Fix 7: `MEMBERS_MESSAGES.caption` is "Project members"; `wording.md` is not edited (frozen); the new wording ruling is recorded in `review-whole-story.md`.
- Fix 8: `accepted-limits.md` 1.8 row 10 now says the screen shows what had landed when the read answered, and that a later landing is story 1.12's limit 9.
- D-11 against D-12, as the code behaves: after a success the page reads the members and the people again at once; after a stale refusal (`member_exists`, `membership_changed`, `account_deactivated`, `account_not_found`) it reads nothing by itself and shows "Not saved: ‹message›" with Read again, which reads both; after no answer it reads again at once and checks whether the change landed. D-11's "or a refusal that shows the page is stale" is met through D-12's Read again, not an automatic read.
- Files: `site-studio/src/main.jsx`, `src/admin/ProjectsAdmin.jsx`, `src/admin/ProjectMembers.jsx`, `src/admin/membersClient.js`, `src/admin/projectsAdminClient.js`; tests `browser-tests/projects.spec.mjs`, `admin-projects.spec.mjs`, `project-members.spec.mjs`, `tests/members-client.test.mjs`, `tests/projects-admin-client.test.mjs`; records `accepted-limits.md`, this file, and the section appended to `review-whole-story.md`.
- After the review: `promotedUnseen` is also cleared when the session shows a demotion (both pages); a Try again focus request with no Try again drawn goes to the heading (`ProjectsAdmin.jsx`); the `table` state and `read` comments updated; row 10's limit 9 is cited as a pointer ("recorded there and not counted here"), as `decisions.md` keeps post-proof-of-concept limits out of `accepted-limits.md`.

## Review Triage Log

One Blind Hunter layer (the one-shot route's review), a subagent started on model `opus` at effort `medium`, Kevin's instruction; the effort was set at launch. 13 findings on the uncommitted diff (floor 8).

1. The landed check reports success from the first read while a newer read's table lacks the row — **rejected, as ruled**: the ruling (CodeRabbit thread on line 366) is that the check uses the list its own read answered; finding 5's `null` path covers a members read replaced before it answered, which is unchanged. The table then shows the newer read, as every read does.
2. `promotedUnseen` survives a demotion, so a current refusal costs one extra read — **low, patched**: cleared when the session shows a standard user.
3. After a table has been read once, a failed Try again that shows a created row shows no failure line, and its focus request finds no Try again — **low**: the missing failure line is as ruled (fix 2 is limited to a table never read; spec 2's "the row from the reply if the read fails"); the focus half **patched** (falls back to the heading).
4. `loadPage`'s time window counts another chunk's stylesheet failing at the same time as required — **low, rejected**: the ruling chose this snapshot; it needs two lazy loads overlapping and failing twice, and matching Vite's dependency list would add more than a simple correction.
5. The `review-whole-story.md` section is missing — **false at commit**: written after the review.
6. Row 10 writes limit 9 into `accepted-limits.md` against `decisions.md`'s convention — **low, patched**: cited as a pointer, not counted.
7. `usersClient.js`'s same gap is untracked — **defer, not written here**: `deferred-work.md` is outside this round's files; reported to the orchestrator to place.
8. The `table` state and `read` comments are stale — **low, patched**.
9. The members page has no "refused again" test — **low, rejected**: the rise effect's guard is the same shape on both pages; the Projects test pins it; a members test needs fresh accounts and a 15-second-class run.
10. The stylesheet failure is tested on one page only — **rejected, as ruled** ("on one of the two pages").
11. The "refused again" test waits a fixed 1.5 seconds — **low, rejected**: proving no further request needs a window; the count is also checked by `expect.poll` first.
12. Test gaps: focus after "Create, read replaced", and a successful read after the `finally` abort — **rejected**: focus there is not part of the ruling; every existing successful-read unit test still passes with the abort, as the body is read before `finally`.
13. Spec metadata not final — **false at commit**: updated.
