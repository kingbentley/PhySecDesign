---
ticket: 7
title: "Story 1.8, spec 7: Roles on the projects list, and the browser checks"
type: 'feature'
created: '2026-12-01'
status: 'done'
route: 'dispatch'
baseline_revision: 'f2817ccb55f1130192d8ee547862b6d18c14c4b0'
story_key: '1-8-project-membership-and-the-access-gate'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-8-project-membership-and-the-access-gate/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/brownfield.md'
---

> Builds to D-6 (the browser proof) and D-11 once ruled. Needs spec 6. Takes deferred-intake rows 18 and 44 (`deferred-intake.md` routing table).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The list does not show a person's role, and nothing shows a standard member's experience or that the production build has no test routes.

**Approach:** `role` added to the list reply and shown after each project's name; browser tests for a standard user's list, landing and a non-member's address; a request-only browser file against the built Worker for the test routes and the bundle. Covers CAP-4, CAP-6.

## Boundaries & Constraints

**Always:**
- `shared/projects.ts`: `projectListItem` gains `role: memberRole` (required); `handlers.ts`'s list mapping passes the role spec 4 computes. `src/projects/ProjectsPage.jsx`: each row shows the role text after the link, with `wording.md`'s hidden prefix; styles in the list's existing stylesheet (UX section 10).
- Every mocked list reply in existing browser tests gains `role` (`brownfield.md` names the files); no other assertion changes.
- `browser-tests/membership.spec.mjs` (new), on `signInServers(project)[1]` only: an administrator makes projects and memberships through the API (app header, same origin); a standard user (invited through the API) with an Editor and a Viewer membership sees exactly those two with "Editor" and "Viewer", axe clean; after one membership is removed, signing in lands in the other project (CA-22); a non-member opening another project's address sees "Project not found"; the administrator sees the projects this test made, each with "Editor" (no exact count: other files make projects on that server in parallel shards, review finding A16).
- `browser-tests/test-routes.spec.mjs` (new, `request` fixture only, no page): each of D-6's six paths, with its method, answers 404 with code `not_found`; and the built bundle under `dist/worker/` contains no `/api/v1/test/` string (read from disk in the test).
- Real projects and memberships only on the second sign-in server (story 1.7's D-11); the first server's list stays empty (story 1.7's check stays green).
- If the browser servers fail to start from the worktree's path, run from a short path rather than change `serve.mjs`; the build record names the path used.

**Ask First:** any change to `playwright.config.mjs` or `serve.mjs`; a new browser-test helper module (reuse `project-test-helpers.mjs`).

**Never:** a server rule change; `main.jsx` routing changes.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Standard user, two memberships | Editor of A, Viewer of B | list A "Editor", B "Viewer"; no Create project | N/A |
| Standard user, one membership | sign in at `/` | `/projects/<id>` of that project | N/A |
| Non-member's address | `/projects/<other id>` | "Project not found" | `project_not_found` |
| Administrator | | the test's projects present, each "Editor" | N/A |
| Built Worker | each test path | 404 | `not_found` |
| Built bundle | `dist/worker/` files | no `/api/v1/test/` | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/shared/projects.ts`, `server/api/handlers.ts` (list mapping), `src/projects/ProjectsPage.jsx` and its stylesheet, `browser-tests/projects.spec.mjs`, `project-page.spec.mjs`, `project-data.spec.mjs`, `project-test-helpers.mjs`, `signin.spec.mjs` (the second server's set-up helper).

## Tasks & Acceptance

**Execution:**
- [x] Browser tests first; `shared/projects.ts`, the handler mapping, the page.
- [x] Mocked replies in existing files.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 4: a standard user's list shows only their projects with their role; an administrator's every project. → Test: `membership.spec.mjs` "Standard member, two: a standard user who is an Editor of one project and a Viewer of another sees exactly those two, each with its role, and no Create project (criterion 4; axe)", "Administrator: the projects this test made are listed, each with the role Editor (criterion 4, D-11)" and "Administrator, created from the reply: …"; server: `project-routes.test.ts` "lists a member's projects only, sorted, each with the member's role and no create, …" and "creates for an administrator and answers the id and the trimmed name; …" (each `editor`); `project-store.test.ts` "requires each item's role, editor or viewer, and refuses an item with none or another value".
- Criterion 12: the built Worker answers every test route not found, and its bundle holds none. → Test: `test-routes.spec.mjs` "the built Worker answers ‹method› ‹path› 404 not_found (criterion 12)" (six tests, one per D-6 route) and "the built Worker's bundle under dist/worker/ holds no /api/v1/test/ path, and does hold the production routes (criterion 12)".
- Supporting 15: a non-member's project address shows "Project not found". → Test: `membership.spec.mjs` "Non-member's address: a standard user opening the address of a project they are not a member of sees Project not found (supporting 15)"; CA-22: "Standard member, one: after one of two memberships is removed, signing in at / lands in the other project (CA-22)".
- Deferred rows: 18 (short path if needed), 44 (no harness file changed; run alone). → Test: 18: the servers started from the worktree's own path (`E:\dev\PhySecDesign\.claude\worktrees\story-1-8-spec-7-0dfa62\site-studio`), so no short path was needed; 44: `playwright.config.mjs` and `serve.mjs` unchanged (the diff), every browser run made alone on the machine.

**Deliberate breakages:** role text removed (criterion 4 fails); a test route left outside the constant (criterion 12 fails).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, then in both projects (`--project chromium` and `--project webkit-iphone`): `membership.spec.mjs`, `test-routes.spec.mjs`, `projects.spec.mjs`, `project-page.spec.mjs`, `project-data.spec.mjs`. Built alone on the machine. The whole suite runs in CI; the build record says it was not run locally.

## Done looks like

Criteria 4 and 12 proven in both projects; axe clean on the list; existing browser files changed only in their mocks.

## Build Record

Built 2026-12-02 on the worktree branch `claude/story-1-8-spec-7-0dfa62`, cut from `story/1.8` at `6773559` (specs 1 to 6 merged). The frontmatter's `baseline_commit` is kept as written (`f2817cc`, the story's code baseline). The review diff was taken from `6773559`, so the reviewers read only this spec's changes. As in specs 2 to 6, the frozen spec was taken as approved and step 2's checkpoint was not held. The code and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced, because spec builds do not change it.

- **What was built.**
  - `shared/projects.ts`: `projectListItem` gains `role: memberRole` (required, strict).
  - `server/installation/projectStore.ts`: `ListedProject` is now the reply's item (spec 4 already answered the role). The comment saying the reply keeps story 1.7's shape is gone.
  - `server/api/handlers.ts`: the `projects` handler's mapping passes `role`.
  - `src/projects/ProjectsPage.jsx`: each row is the link, then `<span class="projects-role"><span class="sr-only">Your role:</span> Editor</span>` (or Viewer), then the creation line as before. The link stays a direct child of the row (see "Existing tests changed" below).
    - A row shown from a create's reply, when the list read after the create fails (story 1.7's D-9), carries `role: 'editor'`. Only an administrator creates (D-3), and an administrator is an Editor of every project (D-11).
    - The visually hidden prefix uses the existing global `.sr-only` from `src/styles.css`.
  - `src/projects/projectsClient.js`: `rolePrefix` and `roles` are added to the page's wording.
  - `src/projects/projects.css`: `.projects-role` is plain text at 14 px, `#36413d`, weight 600, with no status shape. `margin-right:auto` keeps it beside the name, with the date at the row's end.
  - `browser-tests/membership.spec.mjs` (new): five tests, listed under the criteria above. They run on the second sign-in server only. The administrator SECOND makes the projects, invites a standard user, and adds and removes memberships, all through the API with the app's header from the same origin. The file reuses `project-test-helpers.mjs` and `two-step-helpers.mjs` and adds no helper module; its invitation and membership helpers stay inside the file.
  - `browser-tests/test-routes.spec.mjs` (new): uses the `request` fixture only, with no page, on the browser project's own server.
    - D-6's six routes, each with its method, answer 404 `not_found`.
    - No file under `dist/worker/` other than source maps holds `/api/v1/test/`. As a control, the same reading must find `/api/v1/projects`.
- **Choices the spec left to the build.**
  - The role sits between the name and the creation date.
  - The test-routes file uses the project's own server (`baseURL`). A request to an unknown path leaves that server unchanged.
  - The administrator test checks only the projects it made and that every row shows "Editor". It counts nothing (review finding A16).
- **Where the frozen spec did not fit the code (contradictions, for the orchestrator).** None. `wording.md` gives the hidden text as "`Your role: `". After the review, the space is written outside the hidden span (finding E1), so the text read out is unchanged.
- **Existing tests changed, with reasons.**
  - Browser mocks only, as the spec says. In `projects.spec.mjs`, `ONE` and the second item of `TWO` gain `role: "editor"`, and so does `ONE` in `project-page.spec.mjs`. `project-data.spec.mjs` and `project-test-helpers.mjs` hold no mocked list item and are unchanged.
  - Server: `project-routes.test.ts`, which is on brownfield's list. The member test's title and key check now pin `role` (`["viewer", "editor"]` and the four keys). The administrator's lists pin `editor` on every project.
  - Unit: the sample list item in `tests/projects-client.test.mjs` gains `role`. That file uses a stand-in schema, and no assertion changed.
  - New: one test in `project-store.test.ts`, "the list reply's role", added after the review.
  - A first build wrapped the link and the role in a span. `projects.spec.mjs` "Land, admin, two" then failed, because it finds the creation line as a sibling of the link. The markup was changed back to keep the link a direct child of the row; the test was not changed.
- **Deliberate breakages.** Both were made by a script in one build. The files were then restored from copies, checked byte for byte with `cmp`, and rebuilt.

| Breakage | Seen failing (Chromium) |
|---|---|
| Role text removed (`{TEXT.roles[project.role]}` deleted) | `membership.spec.mjs` "Standard member, two: …" failed with `unexpected value "Your role: "`. The next three tests did not run, because the file is serial. |
| Test routes left outside the constant (`TEST_ROUTES_ON = true` in `shared/testRoutes.ts`) | `test-routes.spec.mjs`: five of the six 404 tests failed, and so did the bundle check, because `dist/worker/index.js` held a test path. `update-secret` still answered 404 `not_found`, as D-6 says it would even when present; that is why the bundle check exists. |

- **Checks, each run in `site-studio/`, alone on the machine.**
  - Before the review: `npm run typecheck` clean; `npm test` 490 passed; `npm run test:server` 906 passed in 53 files; `npm run build` passed.
  - After the review fixes: `npm run typecheck` clean; `npm test` 490 passed, 0 failed (490 before this spec); `npm run test:server` 907 passed in 53 files (906 before; 1 new); `npm run build` passed.
- **Browser files run.** The files were `membership.spec.mjs`, `test-routes.spec.mjs`, `projects.spec.mjs`, `project-page.spec.mjs` and `project-data.spec.mjs`, in `chromium` and `webkit-iphone`. Traces and reports went with `--output` to the session's scratch folder, outside the repository.
  - Chromium, after the review fixes: 62 passed across the five files.
  - WebKit iPhone, before the review fixes: all five files ran, 61 passed.
  - WebKit iPhone, after the review fixes: 57 passed. `membership.spec.mjs` failed on a layout-text assertion that the review had added (see E1 below), and its four later tests did not run. That assertion was removed. `membership.spec.mjs` was then run again in both projects; the result is in the Review Triage Log's closing paragraph.
  - The servers started from the worktree's own path, so no short path was needed (deferred row 18).
- **Not run:** the whole browser suite (it runs in CI on the story's pull request), `npm run smoke:selfhost` and `npm run test:sites`. No Wrangler or Cloudflare call was made. The worktree had no `node_modules`, so `npm ci --ignore-scripts` installed them from the lockfile; no dependency changed.
- **Leftover notes for the orchestrator:**
  1. Spec 6's leftover note 2 says no gated handler reads `context.cookies`, which is not quite right. The `sessionUse` handler and the router's `recordRouteUse` both read it through `recordUse`, for the use recording that D-7 keeps ungated. The `deferred-work.md` entry for story 1.8 spec 7 says so and gives the clean-up to story 1.19. Spec 6's record is left as written.
  2. In WebKit the role's layout text reads "Your role:Editor" (`innerText`). The hidden span is taken out of the normal flow, so the space after it falls at the start of the line and is dropped. A screen reader gets the hidden text and the role as separate pieces of text, so the missing space is not expected to be heard. This was not checked with a screen reader.
  3. A page opened before a release that adds a field to a strict reply (here `role`) cannot read the new reply until it is reloaded (review finding E2). This holds for every strict reply schema, not only this one, and is left to the update stories (Epic 9).

## Review Triage Log

Three layers ran, each in a fresh subagent on `opus` at medium effort (Kevin's instruction):

- Blind Hunter: 12 findings. Its floor was 6, from a 32 kB diff.
- Edge Case Hunter: 2 findings.
- Verification Gap: 1 gap and no other findings.

There was one round, and the accepted patches were applied in this session. No breakage was in place while the layers read the code.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | blind | No test refuses a list item without a role or with an unknown one | low | Patch: `project-store.test.ts` "requires each item's role, editor or viewer, and refuses an item with none or another value", run against the real `projectsReply`. |
| B2 | blind | `test-routes.spec.mjs` lists the six routes by hand | low | Rejected. The test-build declarations exist only when the constant is true, so a test of the production build cannot read the list from `shared/testRoutes.ts`. A seventh route under the prefix would be caught by the bundle check. |
| B3 | blind | The bundle check looks only for the literal `/api/v1/test/` | low | Rejected. Every route path is a literal in its declaration (AD-22), and the breakage shows the check finds a leaked route. |
| B4 | blind | `origin: baseURL` may carry a trailing slash or be undefined | false | `playwright.config.mjs` sets `baseURL` to `https://127.0.0.1:<port>` in both projects, and the 404 tests pass and fail as intended. |
| B5 | blind | The CA-22 test would pass even if the removal had no effect | false | With two memberships, signing in lands on `/projects`, not on a project (story 1.7's D-5). The URL check therefore depends on the removal. |
| B6 | blind | Nothing tests a role change on the list | low | Rejected. The list reads the membership row on every request (spec 4 holds no state). Spec 3's criterion 6 test shows a role change deciding the next request. |
| B7, V1 | blind, gap | The row shown from a create's reply sets `role: 'editor'`, and no test reaches it | medium | Patch: `membership.spec.mjs` "Administrator, created from the reply: …". The list read after the create answers 500, and the new row shows "Editor". The test is in the new file, because existing files may change only in their mocks. |
| B8 | blind | `TEXT.roles[project.role]` has no fallback | low | Rejected. Every server reply is checked against the strict schema, and the only row built on the page is the create's, which is now tested. |
| B9 | blind | Nothing checks the role's layout at phone width | low | Rejected. `projects.spec.mjs`'s 320 px sideways-scroll checks and the membership tests ran in WebKit iPhone and passed, and no defect was shown. |
| B10 | blind | The membership test does not check the order | low | Patch: "Standard member, two" now checks that the two links are in name order. |
| B11 | blind | The spec record is not filled in and not in the diff | false | The workflow arranges this: the spec goes only to the edge-case layer, and the record is written after the review. |
| B12 | blind | Spec 6's note is left uncorrected | low | Rejected. A finished build record is not rewritten; the deferred-work entry and leftover note 1 record the correction. |
| E1 | edge | The trailing space inside the hidden, absolutely placed span may be dropped | maybe-false | Patch: the space is now written outside the hidden span. A layout-text check added with the patch still failed in WebKit, where the space falls at the start of the line, so it was removed: layout text is not what a screen reader gets. See leftover note 2. |
| E2 | edge | A page opened before the release fails on the stricter reply until it is reloaded | low | Rejected as out of this spec. It is true of every strict reply; see leftover note 3 (Epic 9). |

After the last fix (the layout-text assertion removed), `membership.spec.mjs` was run again alone: `chromium` 5 passed, `webkit-iphone` 5 passed.
