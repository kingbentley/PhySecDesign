# Story 1.12: whole-story review before the pull request

Date: 2026-12-07. Workflow: `bmad-code-review` (BMAD 6.12.4, read from the main checkout `E:\dev\PhySecDesign`), mode `full`. Review and report only: no code, test or frozen spec block was changed.

- **Diff:** `git diff develop...story/1.12 -- site-studio`, with `story/1.12` at `88b7d63` and `develop` at `8ea67c1`. 18 commits. Under `site-studio/`, 39 files: 4,961 lines added and 203 removed. The diff is 5,834 lines (333 kB).
- **Spec:** the frozen folder `_bmad-output/specs/spec-story-1-12-administration-projects-and-members/`:
  - `SPEC.md`, `decisions.md` (D-1 to D-18; D-9 and D-10 Kevin's), `acceptance-trace.md`, `wording.md`, `brownfield.md` and `deferred-intake.md`;
  - the five build specs in `stories/` (1, 2, 3a, 3b, 4), with their Review Triage Logs and Build Records;
  - the story's criteria in `epics.md` (story 1.12).

Paths below are relative to `site-studio/` unless they start with `_bmad-output/`. Line numbers are at `88b7d63`.

## Review layers and their models

Each layer ran as a subagent on **model `opus` (Opus 5.5, `claude-opus-5-5`) at effort `medium`**, as Kevin instructed. The model and effort were set at launch: a subagent cannot report its own effort.

| Layer | Content reviewed | Model / effort |
|---|---|---|
| Blind Hunter | the whole diff, no context (finding floor 10) | opus / medium |
| Edge Case Hunter | the whole diff, with the source tree; the commit messages as its claims file | opus / medium |
| Verification Gap | the whole diff, with the tests | opus / medium |
| Acceptance Auditor 1 | the diff against `SPEC.md`, `decisions.md`, `acceptance-trace.md`, the build specs and the criteria: a coverage table for every criterion and ruling, the seams between specs, and low findings that add up across the triage logs | opus / medium |
| Acceptance Auditor 2 | every user-facing text against `wording.md`, word for word; `deferred-work.md`, `accepted-limits.md` and the limits | opus / medium |

The Acceptance Auditor layer was split in two because of the size of the task's extra checks. No layer failed. I checked every finding below against the code or the files myself, and I checked the four carried items myself.

## Checks run

In `site-studio/`, after `npm ci`, one at a time:

| Check | Result |
|---|---|
| `npm run typecheck` | passed |
| `npm test` | 665 of 665 passed |
| `npm run test:server` | 1,164 of 1,164 passed (69 files) |
| `vite build` (to read the chunks for carried item 1) | passed. It wrote the gitignored `dist/`, which I removed afterwards |
| `users-invite.spec.mjs` -g "Menu, Open, Escape", Chromium | passed once (53 s) |
| `user-detail-security.spec.mjs` -g "The panel goes with its link", Chromium | passed once (60 s) |

## Summary

- High: **0**
- Medium: **1** (#1, the stylesheet retry: carried item 1)
- Low: **16**
- Doubts: **6**
- Dropped after checking: **12**

What holds:
- All 5 criteria and all 18 rulings are built.
- Every criterion and every testable ruling has a test that would fail without it.
- The seams between the specs match: addresses, inputs, reply fields, refusal codes and the page wiring.
- Every user-facing string matches `wording.md` character for character, and no string lacks a wording entry.
- Every `deferred-work.md` entry the specs claimed to close has its dated built line, with the right commit.

Before the pull request, I recommend fixing these:
- **#1:** a medium regression. Spec 2's stylesheet split escapes the page retry.
- **#2:** a missing text, which needs a wording ruling.
- **#3 and #4:** two cheap test gaps.
- **#5:** a two-line fix for a rare stuck line.
- **#10 to #13:** dead constants, exact-wording asserts and bookkeeping.

The rest can be deferred or recorded as post-proof-of-concept limits.

## Findings

Severity: **high**, **medium** or **low**. "When" says whether the finding must be fixed before the pull request (**before PR**), can be deferred to a named later story (**defer**), or is a post-proof-of-concept limit (**post-PoC**, for Jira's Epic 12 at story close).

### Confirmed

| # | Sev | File and line | What is wrong | How to see it | Recommended fix (files) | When |
|---|---|---|---|---|---|---|
| 1 | medium | `src/main.jsx:106-112`, `:129-138` (`retryPage`); `src/projects/CreateProjectForm.jsx:6`; `src/projects/ProjectsPage.jsx:6,10`; `src/admin/ProjectsAdmin.jsx:3` | **Carried item 1.** Spec 2 moved the form into `CreateProjectForm.jsx`, which both the projects list and Administration import, so the build now puts its stylesheet in a chunk of its own: `assets/CreateProjectForm-*.css`, seen in this review's build. `retryPage` asks again only for stylesheets whose address contains the page's name (`ProjectsPage`, `AdministrationPage`). Vite's preload helper remembers each dependency once per document (`if (dep in seen) return`, in the built `index-*.js`), so a failed `CreateProjectForm-*.css` is never asked for again. The retry's `importer()` then resolves, and the page opens with the create form unstyled. Before spec 2 that stylesheet was inside `ProjectsPage-*.css`, which the retry reloads. Story 1.7's ruled retry (orchestrator ruling of 2026-11-30) no longer covers the whole page. | In a browser test, abort `**/assets/CreateProjectForm-*.css` once, then open `/projects` or `/administration/projects` and press Create project: the form has no styles. A sibling pattern is `setup.spec.mjs`, which aborts a page chunk. "Styled on load" (`admin-projects.spec.mjs`) and `projects.spec.mjs` check the styles only on a clean load. | Give `retryPage` the names of the page's shared chunks as well: `retryPage(importer, ["ProjectsPage", "CreateProjectForm"])`, and the same for `AdministrationPage`. Better, reload every `link[rel=stylesheet]` whose `sheet` is null, so a later split cannot escape again. Add a browser test that aborts `CreateProjectForm-*.css` once on each page and checks the form's computed style. Files: `src/main.jsx`, `browser-tests/projects.spec.mjs` and `browser-tests/admin-projects.spec.mjs`. | before PR |
| 2 | low | `src/admin/ProjectMembers.jsx:91`, `:166`, `:512`; `src/admin/membersClient.js:69` | **Carried item 3** (also Acceptance Auditors 1 and 2). The Remove step's question is `removeQuestion(removing.name, projectName.current)`. `projectName` starts as `''` and is set only when the project read answers `found`. The members table, and so Remove, shows as soon as the members read answers. If the project read has failed from the start, the step's heading, which is also the group's accessible name, reads "Remove Ann from ?". This is criterion 4's own step. `wording.md` row 66 has no form without a project name. Spec 3b's Build Record (decision on review B3) left it empty for that reason. | `page.route` the project read (`/api/v1/project?id=…`) to answer 500 and let the members read answer. Press a row's Remove: the heading is "Remove ‹name› from ?". | Needs a wording ruling, since the frozen `wording.md` is not edited. Recommended: "Remove ‹name› from this project?" when no name has been read, recorded with the story's wording rulings. Alternatively, hold Remove (`aria-disabled`) until the project read has answered. Files: `src/admin/membersClient.js`, `src/admin/ProjectMembers.jsx` and one case in `browser-tests/project-members.spec.mjs`. | before PR (with the ruling) |
| 3 | low | `tests/members-client.test.mjs:190`, `:297-300`; `tests/projects-admin-client.test.mjs:105`; missing `server-tests/` counterpart | **Carried item 2.** `MEMBERS_URL`, `MEMBER_CHANGE_URLS` (add, role, remove) and `ALL_PROJECTS_URL` are pinned only to literal strings. No server test checks them against `shared/routes.ts`, as `server-tests/users-client-routes.test.ts` does for the Users client. That test was story 1.10's whole-story review, ruling 11. Today all five match: `projectMembers` GET and `projectMemberAdd` POST on `/api/v1/project/members`, `projectMemberRole`, `projectMemberRemove`, and `allProjects` GET `/api/v1/projects/all`. A moved route would be caught only by the browser suite. | Change `ROUTES.projectMemberRole.path` in `shared/routes.ts`: `npm test` and `npm run test:server` still pass. | Add `server-tests/admin-clients-routes.test.ts`, modelled on `users-client-routes.test.ts`. It imports `MEMBERS_URL`, `MEMBER_CHANGE_URLS` and `ALL_PROJECTS_URL`, and checks each path and method against `ROUTES.projectMembers`, `projectMemberAdd`, `projectMemberRole`, `projectMemberRemove` and `allProjects`. | before PR |
| 4 | low | `src/admin/AdministrationPage.jsx` (`readsUsers`, the first-read, promotion and dialog-close effects); `browser-tests/admin-projects.spec.mjs` "List" and "Dialog closes"; `browser-tests/project-members.spec.mjs:1162-1173` | Verification Gap. D-1 limits the page's own Users read (`GET /api/v1/accounts`) to the Users and detail views. Nothing asserts that it is not sent at `/administration/projects`, either on load or when a dialog closes. Nothing asserts that the members page sends exactly one accounts read per refresh either: "Dialog closes" compares `[...new Set(reads)]`, so a duplicate read disappears. | Revert the gate to the old `!replacing` condition: the page reads Users at every Projects view, and the members page reads them twice. Every test still passes, because nothing visible changes. | In `admin-projects.spec.mjs` "List" and "Dialog closes", `watchRequests(page, "/api/v1/accounts", "GET")` and assert that it stays empty. In `project-members.spec.mjs` "Dialog closes", count `ACCOUNTS_API` entries exactly (1) rather than through a `Set`. Tests only. | before PR |
| 5 | low | `src/admin/ProjectMembers.jsx:349-364` (`membersKind === null` returns), `:256-262` (`refresh` effect outside `inFlight`) | Edge Case Hunter E3 and Acceptance Auditor 1. These are spec 3b's B4, E3, E4 and E5, rejected there as low, and they add up once all five specs are merged. A `refresh`, raised when a dialog closes over the page, supersedes a no-answer change's follow-up read. `readLists` then answers `null`, and `sendChange` returns at once. No landed check runs, the first no-answer line ("…The members were read again: check them…") stays, and Read again is not offered, while the table shows the refresh's read. If the change landed, a second press gets a stale refusal. | Mock a change with no answer. While its follow-up read is held, open and close the session-ended dialog as the same account. Release the read: the first no-answer line stays and no success status shows. | When `membersKind === null`, wait for the read that replaced it and run the landed check against `membersNow.current`. Or, simplest, show `TEXT.noAnswerUnread` with Read again, which needs no new text. File: `src/admin/ProjectMembers.jsx`, plus one mocked case in `project-members.spec.mjs`. | before PR (cheap); otherwise fold into post-PoC limit 9 |
| 6 | low | `src/admin/ProjectMembers.jsx:469-471`, `:583` | Blind Hunter B1 and Edge Case Hunter E1. When the project read answers `project_not_found` and the members read fails (no answer or 500), the not-found branch is skipped, because it waits for the members read. The project read is neither loading nor failed, so the page shows an empty heading and nothing about the project: no loading line, failure line or "Project not found". The members failure with Try again is the only text. Try again recovers, since the members read then answers `project_not_found`. | Open the members address of a project that does not exist, with `page.route` answering the members read 500. | Once the members read has failed with anything other than `administrator_only`, show the project read's not-found answer. Or show the project failure line in that state. File: `src/admin/ProjectMembers.jsx`. | post-PoC (rare, and recoverable with Try again) |
| 7 | low | `src/admin/ProjectsAdmin.jsx:93-104`, `:190` | Blind Hunter B4 and Edge Case Hunter E7. When a create's follow-up read fails, the new row, taken from the reply, is appended at the end of the table rather than in story 1.7's order. Its Created date is the browser's clock, since `projectCreateReply` has no `createdAt`. When the table is already cut at 2,000, the row is added beyond the cap. | `page.route` `/api/v1/projects/all` to fail after a create: the row is last, whatever its name. | Insert the row with `sortProjects`' order, and skip it (focusing the status line, as for a project beyond the cap) when `projectsTruncated` holds. File: `src/admin/ProjectsAdmin.jsx`. The date stays the browser's unless the reply gains `createdAt`. | post-PoC |
| 8 | low | `src/admin/projectsAdminClient.js:82`; `src/admin/membersClient.js:153`; `src/admin/ProjectMembers.jsx:151-157`; `src/admin/ProjectsAdmin.jsx:105` | Acceptance Auditor 1, adding up spec 2's B3/E4 and spec 3a's B3. While another administrator requires two-step set-up, a confined session's reads are refused `two_step_setup_required`. They map to `refused`, and so to the fixed "…could not be loaded. Check the connection and try again." line. On the members page that is three `role="alert"` blocks at once, under the set-up-only dialog. The page reads again when the dialog closes, so this is temporary. It follows `wording.md`, which gives one failure line per read. | Require two-step for an administrator with the members page open, then let any read run. | Treat a `refused` read that is `two_step_setup_required` as held (keep the loading line), since the dialog's close reads again. Files: the two clients' outcome functions, `ProjectMembers.jsx` and `ProjectsAdmin.jsx`. | post-PoC |
| 9 | low | `src/admin/ProjectMembers.jsx:280`; `src/admin/ProjectsAdmin.jsx:148-151`; `src/admin/UserDetail.jsx` (focus guard) | Acceptance Auditor 1. Under story 1.12's I7 ruling, a reply that arrives while a dialog is open moves no focus. Its status line sits under the dialog, hidden from assistive technology. Now that the guard is on every Administration view, a screen-reader user who closes My account is not told of "Not saved: access changed." or a stale refusal needing Read again. The tests record this as intended (`project-members.spec.mjs:1200`, `user-detail.spec.mjs:2095`). | As ruled; see those tests. | Record as a post-proof-of-concept limit. A later fix would announce the last status once the dialog closes. | post-PoC |
| 10 | low | `src/admin/membersClient.js:50` (`notFound`), `:56` (`roles`); `src/admin/projectsAdminClient.js:35` (`backToProjects`) | Blind Hunter B7 and Acceptance Auditor 2. Three message constants are never read under `src/`. `MEMBERS_MESSAGES.backToProjects` is the one in use, and the Projects copy is a leftover from spec 2's branch (`wording.md` row 33). | `grep -rn "TEXT.notFound\|\.roles\b\|PROJECTS_ADMIN_MESSAGES.backToProjects" src` finds no reader. | Remove the three, and their unit asserts if any. Files: `src/admin/membersClient.js`, `src/admin/projectsAdminClient.js`, `tests/*-client.test.mjs`. | before PR |
| 11 | low | `browser-tests/admin-projects.spec.mjs:243`, `:680`; `browser-tests/project-members.spec.mjs:211`, `:579`, `:1218` | Acceptance Auditor 2. Some wording is checked only weakly or only as absent. "Back to Projects" has no `exact`. "Loading projects…", "Loading people…" and "Add a member" are asserted only absent. No browser test asserts these in their shown state: "Loading the project…", "Loading projects…", "Loading people…", the "Add a member" heading, the members table's headers (Name, Email, Role, State, Added, and the hidden Actions), or the first option "Choose a person". They are pinned only as constants in unit tests. | Read the cited lines. | Add exact asserts for the shown loading lines (hold a read with `page.route`), the "Add a member" heading, the members column headers and the first option. Add `exact: true` to "Back to Projects". Tests only. | before PR |
| 12 | low | `_bmad-output/implementation-artifacts/accepted-limits.md:400` (1.8 row 15), `:425` (1.9 row 9), `:359` (1.7 row 6) | Acceptance Auditor 2. The rows story 1.12 closed still read as open and owned by "Story 1.12". The file's convention (lines 33-37) is to mark them **Closed** in place, and its open counts are now wrong. Row 1.7/6 still says "Story 1.12 or 2.1 'if needed'", although D-3 handed it to story 2.1. `deferred-work.md` records each closure: entry 861 at line 865, and the section entry at 1043, lines 1046-1047. | Read the cited lines. | Mark 1.8/15 and 1.9/9 **Closed** (2026-12-06 and 2026-12-07, commits `da7a823` and `b46a8d4`), and 1.8/10 **Partly closed** (its page part, per `deferred-intake.md` I9). Repoint 1.7/6 to story 2.1. The auditor also named 1.8/23; I could not find that row in the 1.8 table, so the fix session should check it. File: `accepted-limits.md`. | before PR |
| 13 | low | `_bmad-output/specs/.../decisions.md:172` (limit 4); `_bmad-output/implementation-artifacts/deferred-work.md` | Acceptance Auditor 2. Limit 4 says "Story 2.1 onward" fixes it: "Everything they entered stays" is true by construction only until then. But it has no dated line in `deferred-work.md`, unlike limits 3, 5, 6 and 7, and story 2.1's criteria (`epics.md` 835-861) do not mention it. The limits' preamble (line 165) says each limit a later story fixes has its dated line. | `grep -n -i "entered stays\|earlier entries" deferred-work.md` finds nothing. | Add a dated `deferred-work.md` entry, owned by story 2.1, saying the first story whose records a removed member keeps should test "a removed member's entries stay with their name". `decisions.md` is frozen and is not edited. File: `deferred-work.md`. | before PR (bookkeeping) |
| 14 | low | `src/admin/ProjectMembers.jsx:484-498`; `wording.md` rows 60 and 68 | Acceptance Auditor 2. The Administrator chip, and the Remove step's line "They are an administrator, so they can still open this project as an Editor.", come only from the people (Users) read. If that read fails, an administrator member shows no chip, and removing them shows no such line, with nothing to say why. `wording.md` has no fallback. | Make the people read answer 500 on a project with an administrator member, then press Remove on them. | Record as a post-proof-of-concept limit. Alternatively, have the members reply carry the account's installation role; that is a server change and a ruling. | post-PoC |
| 15 | low | `src/admin/usersClient.js:265-270`; `wording.md` row 92 | Acceptance Auditor 2. Row 92 gives the "more than ten" case as an instruction ("the first ten, then 'and ‹n› more'"), not as a sentence. The code writes "They will keep: A (Editor), …, J (Viewer) and 2 more.", with no comma before "and" and a closing full stop. That is a fair reading, pinned only by `tests/users-client.test.mjs:310-313`. | Read the cited lines. | No code change: have the sentence confirmed with the story's wording rulings. | before PR (a ruling only) |
| 16 | low | `src/admin/ProjectMembers.jsx:510-515` | Acceptance Auditor 1. D-8 ruled that Remove "opens a confirmation step in place (story 1.10's D-15 pattern)". The build draws the step under the members table, not in the row. Spec 3b's Build Record notes this as Claude's choice, made so the scrolled table does not widen on a phone. Focus goes to the step and back as D-8 requires. | Read the cited lines. | No change, unless whoever ruled D-8 wants the step in the row. Record the reading with the rulings. | before PR (a ruling only) |
| 17 | low | `_bmad-output/implementation-artifacts/deferred-work.md:865`, `:917`; `stories/1-the-projects-read.md` Build Record | Acceptance Auditor 2. Two closures end "Status: closed." with no date, where the others end "Status: closed (2026-12-07)". Spec 1's Build Record says entry 907 (I2) gets no built line "from this build", but the line was added later, at `deferred-work.md:917`. | Read the cited lines. | Add "(2026-12-06)" to lines 865 and 917. The frozen build record is not edited. File: `deferred-work.md`. | before PR (nit) |

### Doubts (not confirmed; for the orchestrator to weigh)

- **D1, from Edge Case Hunter E2.** At `src/admin/ProjectMembers.jsx:140-145` and `:240-251`, after a read answers `administrator_only`, only a rise of the session's role clears the standard user's text. Suppose an administrator was demoted and promoted again before the session read ran. The session read then still shows "administrator", no rise is seen, and the page keeps the standard text until a reload. This is the same latch as story 1.10's Users table, and very narrow. I did not reproduce it.
- **D2, from Edge Case Hunter E6.** At `src/admin/ProjectsAdmin.jsx:164-197`, pressing Try again while a create's follow-up read is out supersedes that read. If Try again's own read then fails, the fallback row is not added, and focus goes to the status line, then to Try again. This needs the table already failed with the form open. Spec 2's triage (V3, B6, E1, E2) rejected the parts as low. Possible, rare, and harmless to data.
- **D3, from Blind Hunter B13.** At `src/admin/ProjectsAdmin.jsx:154`, the focus selector `a[href="…"]` is built without `CSS.escape`. Project ids are lower-case UUIDs (`PROJECT_ID_PATTERN`), so it cannot break today.
- **D4, from Acceptance Auditor 2.** `deferred-work.md` entry 866-875 (intake row I6, from story 1.9) keeps open parts with the owner "a later story touching those forms": My account's other forms and load, the projects list read and the project read. It is not this story's work, and story 1.12 closed its own part. But under Kevin's rule it is neither with a named story nor in Epic 12. That is for the orchestrator to place.
- **D5, from Acceptance Auditor 2.** Limit 3 (the projects list is unpaged) is handed to story 2.1 by a dated line only, and story 2.1's criteria in `epics.md` do not mention paging. The bookkeeping is consistent. It needs story 2.1's intake to pick the line up.
- **D6, process.** The post-proof-of-concept items go to Jira's Epic 12 at story close: limits 1, 2, 8, 9 and 10, the server half of `deferred-intake.md` I9 (accepted limit 1.8 row 10), and #6 to #9 and #14 above if accepted as limits. Nothing records them as filed yet, which is expected before the story closes. I did not look at Jira.

### Dropped after checking

| From | Claim | Why dropped |
|---|---|---|
| Blind Hunter B2 | The members page's heading is empty while the project read is out | `wording.md` row 50: "‹project name› (empty until the project read answers)". It is as ruled. Its failed-read case is part of #2 and #6. |
| Blind Hunter B3; Edge Case Hunter E8 | A `refused` read's own message is discarded | `wording.md` rows 32, 54 and 64 give one fixed failure line per read, as story 1.10 does. The one real case is #8. |
| Blind Hunter B5 | `/administration/projects/` (a trailing slash) goes to Users | This is the rule written in `administrationAddress.js`'s header and spec 2 (D-1): only a single non-UUID segment goes to Projects. |
| Blind Hunter B6 | The read helpers are copied in three clients | Each copy is pinned by its own unit tests, and sharing them is a refactor with no defect. Optional clean-up later. |
| Blind Hunter B8 | `allProjects` has no index for its per-project count | The primary key `(project_id, account_id)` (`membershipStore.ts:51`) serves `m.project_id = p.id`. The full read is needed because the sort uses the collator before the cut, by D-2. |
| Blind Hunter B9 | The "2,000" lines are not tied to the limits | `projects-overview.test.ts:164` pins `PROJECTS_READ_LIMIT` to 2000, so changing the limit fails a test and forces a look at the text. Story 1.10 uses the same pattern. |
| Blind Hunter B10 | No test of the members page coming back after a promotion | `project-members.spec.mjs` "Demoted, Try again" covers the promotion effect (Acceptance Auditor 1's table). The stale `gone` state is E4, below. |
| Blind Hunter B11 | `keptText` is ambiguous with commas in names, and could be truncated | Its form is `wording.md` row 92 (see #15). The detail read returns every membership, so there is nothing to cut. |
| Blind Hunter B12 | `user-detail-kept` has no CSS rule | It is a plain paragraph, and needs none. |
| Edge Case Hunter E4 | `gone` is never cleared on a later read | A project answered `project_not_found` by a change is gone, and nothing restores a project. |
| Edge Case Hunter E5 | Add a member shows only its heading when the members read failed | Ruled in spec 3a (triage E2, and the Build Record's decision): the form is held until the members read answers, and `wording.md` has no line for it. |
| Edge Case Hunter E9 | The commit says that every change is followed by a read | D-11 and the code's comment both say "after every change that answers with success". The claim's wording is loose, but the code matches the ruling. |

## The four carried items

1. **The page retry and `CreateProjectForm-*.css`: confirmed, finding #1 (medium, before PR).** The build emits `CreateProjectForm-*.css` separately. Vite's preload never asks twice for the same stylesheet, and `retryPage` matches only `ProjectsPage` and `AdministrationPage`. So after one failed load of that stylesheet, the retry opens the page with the create form unstyled, on both the projects list and Administration's Projects.
2. **No server test of `membersClient.js`'s addresses: confirmed, finding #3 (low, before PR).** The same gap exists for `projectsAdminClient.js`'s `ALL_PROJECTS_URL`. All five addresses match `shared/routes.ts` today.
3. **The Remove question's empty project name: confirmed, finding #2 (low, before PR with a wording ruling).** It shows only when the project read never answered `found` while the members read did. A project Try again keeps the last name read, as spec 3b intended.
4. **The two flakes: not caused by the story; they look like machine load.**
   - At `/administration/users` and at a person's detail, the story adds no request and no read. `readsUsers` keeps the Users read where it was, and spec 4 changed only how the detail draws memberships and the demotion step.
   - On the server, the Users read's `project_count` gained one `EXISTS` per membership. That is negligible.
   - What the story did add to those views is bytes: `AdministrationPage-*.js` now statically includes the projects and members views, and the page preloads one more stylesheet, `CreateProjectForm-*.css`. That means one more asset request and a larger chunk from the local test server, but no extra API call at page load.
   - "The administration page could not be loaded" is the page boundary after the chunk import failed twice. "No answer from the local server" is an API deadline. Both mean the local server (`browser-tests/serve.mjs`) did not answer in time, which fits a loaded machine.
   - Both tests passed when I ran them once each in Chromium (53 s and 60 s).
   - Watch item: if "could not be loaded" recurs, carried item 1's fix (#1) also makes the retry more robust, and the larger Administration chunk is the only change of this story on that path.

## Acceptance criteria and rulings confirmed

Each was confirmed by Acceptance Auditor 1's coverage table, which I spot-checked against the code and tests.

| Item | Built in | Test that would fail without it |
|---|---|---|
| Criterion 1: the left-hand list gains Projects | `AdministrationPage.jsx` nav; `administrationAddress.js` | `admin-projects.spec.mjs` "List"; `administration.spec.mjs` "Open"; `administration-address.test.mjs` |
| Criterion 2: the table and Create project | `ProjectsAdmin.jsx`, `projectsAdminClient.js`, `projectStore.ts` `allProjects`, `handlers.ts`, `CreateProjectForm.jsx` | `admin-projects.spec.mjs` "Table", "Empty and Cap", "Create…"; `projects-overview.test.ts` |
| Criterion 3: open members, add, change role, remove | `ProjectMembers.jsx`, `membersClient.js` | `project-members.spec.mjs` "Open, Empty, Add…", "Role change", "Remove" |
| Criterion 4: removing explains that entries stay | `RemoveStep`, `removeDetail`, `status.removed` | `project-members.spec.mjs` "Remove", "Remove cancelled". The text is right; #2 covers its empty-name case. |
| Criterion 5: no members controls for a standard Editor | story 1.10's latch at the new addresses; `allProjects` is `administratorOnly` | `project-members.spec.mjs` "Standard Editor"; `admin-projects.spec.mjs` "Standard user"; `projects-overview.test.ts` |
| D-1 | addresses, nav, view reads, `refresh` | address unit tests; "Not a UUID", "Odd address", "Demoted, Try again", "Dialog closes". The Users read being off at the Projects views is untested (#4). |
| D-2 | `allProjects`, sort, then cut | `projects-overview.test.ts` (10 tests); "Table", "Empty and Cap", "Read fails" |
| D-3 | not built, by ruling | dated line for story 2.1 |
| D-4 | shared form, focus on the new row | "Create…" (8 tests), "Styled on load". The retry gap is #1. |
| D-5 | members page | "Open…", "Unknown project", "Read fails", "Project read fails" |
| D-6 | `offeredPeople`, form held, cap line | "No person", "People read fails", "Members read pending", "Cap and no one left", "Stale add, Choice gone" |
| D-7 | Make buttons, held controls | "Role change" (version pinned), "Same names", "Held" |
| D-8 | Remove step | "Remove…" (6 tests). Its placement is #16. |
| D-9 (Kevin's) | chip, option suffix, line about administrators | "Administrator…", "Remove an administrator"; the counts test |
| D-10 (Kevin's) | detail memberships, the "They will keep" paragraph | `user-detail.spec.mjs` "Administrator with/without memberships"; `users-client.test.mjs` |
| D-11 | read again after each success | "Open…" and "Role change" poll for the members and people reads |
| D-12 | outcome mapping, landed check | `members-client.test.mjs` (35 tests); "Stale…", "No answer…" (4 tests), "Project gone", "Account changed; signed out", "Demoted". A gap in the superseded case is #5. |
| D-13 | deactivated members listed and not offered | "Deactivated…", "Remove deactivated" |
| D-14 | no members control anywhere for a standard user | "Standard Editor" (checks `/projects`, the project page, and that no request is sent) |
| D-15 | no new record; the read writes nothing | `projects-overview.test.ts` "writes nothing". This is a statement, not a test target. |
| D-16 | dated lines for stories 1.14, 1.19 and 2.1 | `deferred-work.md` 1025-1040, all present and open with their owners |
| D-17 | `project_count` counts only existing projects | `account-users-read.test.ts` |
| D-18 | member name links to the detail; membership links to the members page | `project-members.spec.mjs` (href at line 279); `user-detail.spec.mjs` |

Wording: every user-facing string in the nine changed UI files matches `wording.md` character for character, including ellipses, dashes, apostrophes, the "Not saved: " prefix and the buttons' accessible names. No string lacks a wording entry. The exceptions are the obsolete row 33 (#10), the inferred "and ‹n› more" (#15), and the missing fallbacks (#2, #14).

## `deferred-work.md`

- Every entry the story's specs claimed to close has its dated built line, with a commit and date that match `git log`:
  - I1, entry 861, closed at line 865 (`da7a823`);
  - I2, entry 914, closed at 917 (`31f14a7`);
  - I5, entry 943, closed at 944 (`acf6796`);
  - I7, entry 1015, closed at 1018 (`891d767`, `b46a8d4`, `acf6796`);
  - I4, I8 and I9's page part, the entry at 1043, closed at 1047 (`da7a823`, `b46a8d4`);
  - I6, entry 866: its Create-project part is built at 875 (`891d767`), and its other parts stay open with their earlier owner (D4).
- The hand-offs of D-16 stay open with named owners: lines 1027-1030 to story 2.1, 1032-1035 to story 1.14, 1037-1040 to story 1.19. Stories 1.14 and 1.19 in `epics.md` do cover them.
- Nothing due in this story is left open.
- Bookkeeping left to do: `accepted-limits.md` (#12), the missing dated line for limit 4 (#13), and two undated closures (#17).
- Limits 1, 2, 8, 9 and 10 are correctly marked post-proof-of-concept (nothing later fixes them). Limit 5's editing half is by design, not a limit. Limits 3, 6 and 7 have their dated lines, and limit 4 lacks one (#13). Post-proof-of-concept items are to be filed in Epic 12 at story close (D6).

## What I did not run or verify

- I did not run the whole browser suite, `smoke:selfhost`, Wrangler or any Cloudflare call.
- Of the browser tests, I ran only the two carried flakes, once each in Chromium. None ran in WebKit.
- I reproduced none of the browser cases in "How to see it" (#1, #2, #4 to #9, #14). #1 rests on the built chunk list and the preload helper's code; the others rest on reading the code.
- I did not check Jira or GitHub.
- I did not verify that `accepted-limits.md` 1.8 row 23 exists (#12).
- I did not verify D1 to D3 beyond reading the code.
- The review layers' effort (`medium`) was set at launch and cannot be self-reported by the subagents.

## Orchestrator rulings (2026-12-07)

Every ruling below is Claude's, accepted on Kevin's instruction, 2026-12-07. The fixes are in commit `d2c3cc1a2854444ad2c200423150857719ffc6d7` ("Story 1.12 whole-story review, round 1: fix the ruled findings"), built through `bmad-build`'s one-shot route; its record is `_bmad-output/implementation-artifacts/spec-1-12-whole-story-review-1.md`. Each covering test below failed on a build of the unfixed source, except where it says otherwise.

| # | Ruling | What changed | Covering test |
|---|---|---|---|
| 1 | Fix: reload every stylesheet that failed to load, keeping the page's own chunks' behaviour | `src/main.jsx`: failed stylesheet links are recorded as they fail, and `retryPage` reloads them with the page's own (another chunk's failing again does not stop the retry) | `projects.spec.mjs` and `admin-projects.spec.mjs` "Shared stylesheet retry: …" |
| 2 | Fix, with new text: "Remove ‹name› from this project?" when no project name has been read (`wording.md` has none) | `membersClient.js` `removeQuestionThisProject`; `ProjectMembers.jsx` uses it while no name is read | `project-members.spec.mjs` "Remove, project unread: …"; `members-client.test.mjs` "is wording.md's, word for word" |
| 3 | Fix | new `server-tests/admin-clients-routes.test.ts` (path and method of `MEMBERS_URL`, `MEMBER_CHANGE_URLS`, `ALL_PROJECTS_URL`) | that file; it passed first (the addresses match) and failed with a changed address |
| 4 | Tests only | no code | `admin-projects.spec.mjs` "List" and "Dialog closes" (no Users read); `project-members.spec.mjs` "Dialog closes" (one read each). They failed with the gate reverted to `!replacing` |
| 5 | Fix: `TEXT.noAnswerUnread` with Read again when the follow-up read was replaced | `ProjectMembers.jsx` `sendChange` | `project-members.spec.mjs` "No answer, read replaced (mocked): …" |
| 6 | Fix: the project's not-found answer once the members read failed with anything but `administrator_only` | `ProjectMembers.jsx` `notFoundMessage` | `project-members.spec.mjs` "Unknown project, members read fails: …" |
| 7 | Fix: the fallback row in the table's order; none added to a table cut at the cap | `projectsAdminClient.js` `withCreatedProject` (also none past a full table), used by `ProjectsAdmin.jsx` | `admin-projects.spec.mjs` "Create, read fails: …" (extended) and "Create, read fails, capped (mocked): …"; `projects-admin-client.test.mjs`; the order and cap pinned to the server in `admin-clients-routes.test.ts` |
| 8 | No code change: post-proof-of-concept limit; the orchestrator files it in Jira | — | — |
| 9 | No code change: post-proof-of-concept limit; the orchestrator files it in Jira | — | — |
| 10 | Fix: remove only `PROJECTS_ADMIN_MESSAGES.backToProjects`; `notFound` and `roles` stay in `membersClient.js`, as the frozen spec has that client hold every text | `projectsAdminClient.js` | `projects-admin-client.test.mjs` "is wording.md's, word for word" (asserts it is gone) |
| 11 | Tests only | no code | `admin-projects.spec.mjs` "Read fails" (Loading projects…) and "List" (`exact: true`); `project-members.spec.mjs` "Loading lines: …" and "Open, Empty, …" (Add a member, column headers, Choose a person). Passed on the unfixed build, as the code was right |
| 12 | Fix | `accepted-limits.md`: 1.8 rows 15 and 23 and 1.9 row 9 closed (built 2026-12-06, `da7a823`); 1.8 row 10 partly closed (`da7a823`, `b46a8d4`); 1.7 row 6 owned by story 2.1; open counts corrected. Row 1.8/23 exists ("A role change on the list is not browser-tested", intake row I8) | records only |
| 13 | Fix | `deferred-work.md`: a dated entry owned by story 2.1 for the test that a removed member's entries stay | records only |
| 14 | No code change: post-proof-of-concept limit; the orchestrator files it in Jira | — | — |
| 15 | No code change: "They will keep: … and 2 more." accepted as built | — | — |
| 16 | No code change: the Remove step under the table accepted as built | — | — |
| 17 | Fix | `deferred-work.md`: "(2026-12-06)" added to the two undated closures | records only |

Doubts D1 to D3: no action. D4 to D6: the orchestrator's.

## Pull request 24, round 1 (2026-12-07)

Codacy and CodeRabbit left 13 open threads on pull request 24 (`story/1.12` into `develop`) at `5ea1a68`. Every ruling below is "Claude, accepted on Kevin's instruction, 2026-12-07". Each thread was checked against the code before any change. The fixes were built through `bmad-build`'s one-shot route; the record is `_bmad-output/implementation-artifacts/spec-1-12-pr-24-round-1.md`. Each new browser test failed on a build without the fixes, at its own assertion, and passed with them (Chromium).

| Thread | Reviewer, file, line | Ruling | What changed | Covering test |
|---|---|---|---|---|
| `PRRT_kwDOVyOxgc7AvVN1`, `PRRT_kwDOVyOxgc7Avvnq` | Codacy and CodeRabbit, `src/main.jsx` 145 | Fix: a stylesheet that fails during a page's own load attempt is required on its retry; one that failed earlier, for another page, stays `allSettled` | `main.jsx` `loadPage` notes the stylesheets failed before the page's import; `retryPage` requires the page's own and those failed since | `projects.spec.mjs` "Shared stylesheet fails twice: …" (the projects page's load failure shows) |
| `PRRT_kwDOVyOxgc7AvVNq` | Codacy, `src/admin/ProjectsAdmin.jsx` 106 | Fix: until a read has answered the table, a row shown from a create's reply keeps the failure line with Try again (existing texts). Spec 2's frozen block ("the row from the reply if the read fails") is not contradicted: the row is still shown | `ProjectsAdmin.jsx` `readOnce`; the failure line drawn above the table | `admin-projects.spec.mjs` "Create, first read failed: …" |
| `PRRT_kwDOVyOxgc7Avvnj` | CodeRabbit, `src/admin/ProjectsAdmin.jsx` 81 | Fix: the created project kept pending across read generations, applied when the read that answers fails; the `adminOnly`, `signedOut`, cap and duplicate-id guards kept | `ProjectsAdmin.jsx` `pendingCreated` | `admin-projects.spec.mjs` "Create, read replaced: …" |
| `PRRT_kwDOVyOxgc7Avvnm` | CodeRabbit, `src/admin/ProjectsAdmin.jsx` 144 | Fix: a promotion the session showed before a stale `administrator_only` answered reads the table again, once | `ProjectsAdmin.jsx` `promotedUnseen` in the role-rise effect | `admin-projects.spec.mjs` "Promoted before a stale refusal: …" and, for no loop, "Promoted before a refusal, refused again (mocked): …" |
| `PRRT_kwDOVyOxgc7AvvnS` | CodeRabbit, `src/admin/ProjectMembers.jsx` 245 | Fix: as the thread above, on the members page (the project, the members and the people read again, once) | `ProjectMembers.jsx` `promotedUnseen` in the role-rise effect | `project-members.spec.mjs` "Promoted before a stale refusal: …" |
| `PRRT_kwDOVyOxgc7Avvnd` | CodeRabbit, `src/admin/ProjectMembers.jsx` 366 | Fix: the no-answer landed check uses the list its own read answered; the `null` fallback (the second line with Read again) unchanged | `readMembersPart`'s `onMembers`, passed through `readLists`; the shared `membersNow` ref removed | `project-members.spec.mjs` "No answer, landed, list replaced: …" |
| `PRRT_kwDOVyOxgc7AvvnP` | CodeRabbit, `src/admin/membersClient.js` 251 (and the same code in `projectsAdminClient.js`) | Fix: the GET is aborted when the read ends, so rules that fail to load leave no request running | `getJson` in both clients aborts in `finally`. `usersClient.js` has the same gap; not changed (story 1.10's file, outside this round) | `members-client.test.mjs` and `projects-admin-client.test.mjs` "rules that cannot be loaded abandon the request still out, …" |
| `PRRT_kwDOVyOxgc7AvvnF` | CodeRabbit, `wording.md` 57 | Fix, new wording ruling: the members table's caption is "Project members" (a deactivated member is listed but cannot open the project). `wording.md` is frozen and not edited; this ruling supersedes its caption line | `membersClient.js` `MEMBERS_MESSAGES.caption` | `members-client.test.mjs` "is wording.md's, word for word" (caption assert); every `project-members.spec.mjs` test finds the table by "Project members" |
| `PRRT_kwDOVyOxgc7Avvmw` | CodeRabbit, `accepted-limits.md` 395 | Fix: 1.8 row 10 says the screen shows what had landed when the read answered, and names story 1.12's limit 9 for a change that lands later | `accepted-limits.md` | records only |
| `PRRT_kwDOVyOxgc7AvVN9` | Codacy, `src/admin/projectsAdminClient.js` 54 | No change, disproven: the server orders by name, then creation time, then id (`sortProjects`); a new project is the newest, and `withCreatedProject` inserts it after every row of the same name | — | `projects-admin-client.test.mjs` "goes in the table's order: … after rows of the same name" (existing) |
| `PRRT_kwDOVyOxgc7AvVOF` | Codacy, `src/admin/membersClient.js` 253 | No change, declined: each copy of the request code is pinned by its own client's tests | — | — |
| `PRRT_kwDOVyOxgc7Avvm6` | CodeRabbit, `decisions.md` 113 | No change: the file is frozen. Clarification below | — | existing `project-members.spec.mjs` "Stale role: …", "Stale add, Choice gone: …", "No answer, landed: …" |

**D-11 against D-12, as the code behaves.** After a change that succeeds, the members page reads the members and the people again at once and shows that read (D-11). After a stale refusal (`member_exists`, `membership_changed`, `account_deactivated`, `account_not_found`) it reads nothing by itself: it shows "Not saved: ‹message›" with Read again, which reads the members and the people again; the add form's choice is kept (D-12). After no answer it reads again at once and checks whether the change landed (D-12). So D-11's "or a refusal that shows the page is stale" is carried out through D-12's Read again, not an automatic read; D-12 governs stale refusals.

## Pull request 24, round 2 (2026-12-07)

CodeRabbit left three new open threads on pull request 24 at `63b8ee5`, after round 1. Every ruling below is "Claude, accepted on Kevin's instruction, 2026-12-07". Each thread was checked against the code before any change, and each held. The fixes were built through `bmad-build`'s one-shot route; the record is `_bmad-output/implementation-artifacts/spec-1-12-pr-24-round-2.md`.

| Thread | File, line | Ruling | What changed | Covering test |
|---|---|---|---|---|
| `PRRT_kwDOVyOxgc7A0Ye-` | `browser-tests/project-members.spec.mjs` 1334 | Fix, test only: before the held people read is released, the status must still be the no-answer line, so a run whose check ran early (the people read's 10-second deadline) fails instead of passing | one assertion added | `project-members.spec.mjs` "No answer, landed, list replaced: …". With round 1's fix reverted (the shared `membersNow` ref), it fails in Chromium at the success status (the no-answer line stays); with the fix, it passes |
| `PRRT_kwDOVyOxgc7A0Yfc` | filed on `src/admin/membersClient.js` 256; the code is `src/projects/projectsClient.js` | Fix: `readProjects` and `readProject` abort their request in `finally`; so does `usersClient.js`'s `getJson` (used by `readUsers` and `readDetail`), the gap round 1 noted. No other read in those files has the shape: `createProject` is kept running on purpose (D-9), and the changes in `usersClient.js` wait for their reply | `projectsClient.js`, `usersClient.js` | `projects-client.test.mjs`, `project-page-client.test.mjs` and `users-client.test.mjs` (`readUsers` and `readDetail`) "rules that cannot be loaded abandon the request still out, …". All four failed before the change |
| `PRRT_kwDOVyOxgc7A0Yfk` | `src/admin/ProjectMembers.jsx` 192 | Fix: the promotion seen is kept per list, members and people, each cleared when that list's current read answers anything but `administrator_only` (no older read of that list can answer after that); a stale refusal reads the page again while either is kept, once, and never loops. `ProjectsAdmin.jsx` has no such gap: it has one read, and any read that answers is its only current one | `ProjectMembers.jsx` `promotedUnseen` | `project-members.spec.mjs` "Promoted before a stale people refusal: …", following the thread's trace. It fails on round 1's code (the standard user's text stays) and passes with the fix |
