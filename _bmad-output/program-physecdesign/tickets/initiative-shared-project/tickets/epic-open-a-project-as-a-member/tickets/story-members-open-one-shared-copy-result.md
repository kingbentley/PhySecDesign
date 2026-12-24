---
title: "Members open one shared copy"
ticket: "SCRUM-415"
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "3b2a5f2f37931d308e427a898055ca7b3905306b"
---

# Members open one shared copy: result

Paths are under `site-studio/`. This story must not reach `develop` without story 3: the page's notice says buildings and floors are saved, which is true only once story 3 is built on the same branch.

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-09 | `server/api/handlers.ts:1198`, `server/project-room/projectItems.ts:121`, `src/projects/sharedProject.js`, `src/App.jsx:89` | `server-tests/project-room.test.ts:85` (Editor, Viewer, administrator, read-only token); `tests/shared-project.test.mjs`; `browser-tests/shared-project.spec.mjs:96` (two members, two browsers, one set of identifiers) | Pass |
| E01-REQ-10 | `server/project-room/projectItems.ts:82`, `server/project-room/ProjectRoom.ts:46` | `server-tests/project-room.test.ts:103`, `:117`, `:133` (two first openings at once), `:141` (restart), `:148` (no log entry, last activity unchanged), `:251` (every operation) | Pass |
| E01-REQ-11 | `server/installation/projectStore.ts:310`, `server/api/handlers.ts:136` | `server-tests/project-room.test.ts:181` (every store route; no store made), `:216`; `browser-tests/shared-project.spec.mjs:119` | Pass |
| E01-REQ-12 | The same; the gate gives an administrator's session `editor` | `server-tests/project-room.test.ts:85`, `:103`; `browser-tests/shared-project.spec.mjs:130`. Reading is shown; the change itself is story 3's | Pass |
| E01-REQ-24 | `src/App.jsx:698`, `src/projects/projectsClient.js` (`PROJECTS_MESSAGES.notice`) | `browser-tests/shared-project.spec.mjs:145`, `:174` (no window or panel says anything was saved); `projects.spec.mjs` (the list's notice) | Pass |
| E01-REQ-25 | `src/App.jsx:46`, `:873` | `browser-tests/shared-project.spec.mjs:207` | Pass |
| E01-REQ-26 | `src/App.jsx:89` (memory only), `src/projectStorage.js` (`useProjectHistory`) | `browser-tests/shared-project.spec.mjs:145` (stored draft neither shown nor changed); `project-data.spec.mjs` (still cleared for another account) | Pass |
| E01-REQ-28 | By construction: no such operation | `server-tests/project-room.test.ts:291` | Pass |
| E01-REQ-33 | `src/App.jsx:714`, `src/FloorManager.jsx` | `browser-tests/shared-project.spec.mjs:207` | Pass |
| INV-1 | `server/api/handlers.ts:1198`, `server/project-room/admission.ts` | `server-tests/project-room.test.ts:181`, `:264` | Pass |
| INV-2 | `server/api/handlers.ts:136` (the one place a room is found) | `server-tests/project-room.test.ts:181`, `:223`, `:275`; `invitation-routes.test.ts:938` (calls every route and pins the ones that reach a store) | Pass |
| Sites package unchanged | `src/App.jsx:83` | `npm run test:sites`; `browser-tests/shared-project.spec.mjs:254` (no server: draft, rename, floor removal, revisions, review, opening a file); `window-messages.spec.mjs` with no server | Pass |

Commands, run in `site-studio/`:

| Command | Result |
| --- | --- |
| `npm run typecheck`, `npm run build` | exit 0 each |
| `npm test` | 1699 pass, 0 fail |
| `npm run test:sites` | 4 pass, 0 fail |
| `npx vitest run --config server-tests/vitest.config.mjs` | Last run: 2473 passed, 6 skipped, 0 failed. Two runs before it on the same server code failed in email tests only (4, then 2 different ones): each waited on the email stand-in. The first ran beside the unit suite, the second alone. The three files passed when run by themselves (103) |
| Playwright, chromium: `project-page`, `project-members`, `projects`, `admin-projects`, `projects-standard-create`, `signin`, `session-in-place`, `pending-input`, `window-messages`, `project-data` | 228 passed, 1 failed, 2 did not run, before the review fixes. The failure was a test set-up fault in `project-data`, corrected |
| Playwright, chromium, after the review fixes: `project-data`, `shared-project` | 19 passed |
| Playwright, webkit-iphone, after the review fixes: the first chromium list without `project-members`, with `shared-project` | 171 passed, 1 failed, 2 did not run. The failure was a test fault in `shared-project` on a phone, corrected |
| Playwright, chromium and webkit-iphone: `shared-project`, final | 14 passed |

NOT VERIFIED: the whole browser suite (it runs in CI); the first chromium list, `project-data` aside, on the build after the review fixes (webkit-iphone ran it); `project-members.spec.mjs` in webkit-iphone; the self-hosted smoke run in Docker; a deployed Cloudflare installation; a real phone; the style capture.

### Tests shown able to fail

| Deliberate fault | Result |
| --- | --- |
| The room called before the gate decides | 2 of `project-room.test.ts` failed |
| The room fills itself on every request | 6 failed |
| A decision about another project accepted | 1 failed |
| The scope given another identifier | 4 failed |
| The reply's role always Viewer | 2 failed |
| An operation that restores a scope | 2 failed |
| A shared project reads the browser's stored draft | `shared-project.spec.mjs`, "Earlier draft", failed |
| Floor removal offered in a shared project | "Not available yet" failed |
| The empty floor's card shown over the open panel | "One shared copy" failed in webkit-iphone, after the check was made stricter; the first form of the check passed with the fault |

### Existing assertions changed

| File | Change and reason |
| --- | --- |
| `server-tests/account-store`, `setup-store`, `membership-store`, `project-store` | The room's operation list is `["readProject"]`, not empty |
| `server-tests/project-store.test.ts` | `projectRecord` answers the gate's decision, so the project is read from its `project` |
| `server-tests/project-routes.test.ts` (three), `token-gate.test.ts` (one) | The project read answers more than `id` and `name`; the whole reply is checked exactly in `project-room.test.ts` |
| `server-tests/invitation-routes.test.ts` | Addition only |
| `browser-tests/projects.spec.mjs` | The notice's text |
| `browser-tests/project-page.spec.mjs` | Three tests. "Open from list": each address shows its own name. "Data in browser": an edit is stored nowhere. "Restore" is now "Name": nothing to rename or restore |
| `browser-tests/signin.spec.mjs` | V-13 opens and closes Revisions instead of restoring one. Restoring is covered in the no-server test |
| `browser-tests/project-data.spec.mjs` | The draft is stored as an earlier build left it, not made by renaming. A shared project never writes it, so the tests expect no draft after a claim for another account, and no save status or save error. The claim, the clearing and the review keys are checked as before |
| `browser-tests/window-messages.spec.mjs` | Assertions unchanged; opened with no server, where the project-file windows still are |
| `browser-tests/session-in-place.spec.mjs` | The Review window has only Close in a shared project |

## Rulings

- Ruling: the existing route `GET /api/v1/project` carries the contents - one read, no unused route - its reply changes for access tokens too.
- Ruling: the reply holds the scope's identifier and the caller's role - story 4 needs the role and later stories the scope - two more fields to keep.
- Ruling: the first building's and floor's names have source `member` and the creator's account id as reference - AD-22 needs a source, and the creator started the project - members can see that identifier in the reply.
- Ruling: no session or token reaches a room - the room needs only the decision - story 3 must add the log's session reference to the decision.
- Ruling: Revisions, Review and the open-file controls stay and open a window saying "Not available yet in a shared project." - the app must say so, not only hide them - none known.
- Ruling: finished drawings are "applied", not "saved", in a shared project, and no save status shows - nothing is saved - wording only.
- Ruling: the work scope is a line above the building list - no place is named in the ticket - on a phone it is inside "Project & layers".
- Ruling: the approved notice is used although it is untrue until story 3 - the ticket and epic say so - see the top of this file.
- Ruling: a first opening still waits for the claim of the browser's data, so another account's draft is cleared before a project opens - "must not change" covers the clearing - a browser that refuses storage cannot open a project.
- Ruling: once open, a shared project stays open however a later claim ends, with no message - it needs nothing from that data, and unmounting it would lose the page's work - the owed clearing is finished at the next opening.
- Ruling: the empty floor's card is hidden while a side panel is open on a narrow page, in a shared project only - every new project opens on an empty floor, and the card covered the building list - the same fault stays where there is no server.

## Review

Level medium: one fresh reviewer, asked for on `opus` at medium effort. It reported Opus 5.6; the effort it ran at is not confirmed. It ran no tests. Verdict: no fault in access control, the first filling, the contracts or the no-server build.

| Finding | Severity | Outcome |
| --- | --- | --- |
| A claim that failed after signing in again in the dialog took the open project away, and its unsaved work with it | Medium | Fixed in `src/projects/ProjectPage.jsx`. The changed test in `project-data.spec.mjs` ("Sweep fails") was seen failing on the build before the fix |
| The coverage panel said "Saved boundary" in a shared project | Low | Fixed: `src/CombinedCoveragePanel.jsx` |
| No test covered the "applied" wording | Low | Test added: `browser-tests/shared-project.spec.mjs:174`. It does not open the coverage panel |

No finding was rejected. The reviewer also repeated the merge constraint at the top of this file.

### Second review

An independent review of commit `cb1610d`, run by the orchestrator. It found nothing high or medium; the three low findings are fixed.

| Finding | Severity | Outcome |
| --- | --- | --- |
| A room not yet filled accepted a decision about another project | Low | Fixed in `server/project-room/ProjectRoom.ts`: the room refuses with `internal_error` unless its own id is the one found for that project, filled or not. The new case in `server-tests/project-room.test.ts:275` was seen failing before the fix. The test that lists where a room is found (`:223`) names this check too |
| The Overview window advised exporting a project file, which a shared project cannot open yet | Low | Fixed in `src/App.jsx`: the sentence is left out of a shared project. `browser-tests/shared-project.spec.mjs:207` checks it is absent, `:254` that it stays where there is no server |
| The Administrator browser test did not check the role in the reply | Low | Assertion added: `browser-tests/shared-project.spec.mjs:130` |

Checks after these fixes: typecheck and build exit 0; `project-room.test.ts` 16 passed; the unit test files that touch these files 112 passed, 0 failed; `shared-project.spec.mjs` 14 passed in chromium and webkit-iphone. No whole suite was run again.

## Leftover notes

- The email server tests fail now and then in a full local run while waiting for the stand-in. This story changes no email code.
- The notice, the README sentence about it and the closing text of `accepted-limits.md` story 1.7 row 2 rely on story 3.
- Adding or renaming a building or floor still changes only the page (story 3), and undo still covers it (E01-REQ-31, story 3).
- A Viewer still sees every editing control (story 4).
- A shared project shows the copy read when the page opened; a colleague's change needs a reload.
- `useProjectStore`'s `accountId` option and its write after a claim no longer have a signed-in user. They were left in place, with their unit tests.
- An earlier build's draft can no longer be opened or exported on an installation. It stays in the browser until another account signs in (epic Notes).
- "Export" still downloads a project file that a shared project cannot open yet.
- The room's tables are made before the data-format check, as in every store (`accepted-limits.md`, item 2 of the ten).
- The gate's decision and the room's work are one request apart (`accepted-limits.md`, story 1.8 row 8, still open).
- On a phone the map's scale bar still lies over the bottom of the open project panel. This is older than the story.
- "1 floors" in the sidebar is older than the story.
- Most browser tests that open the workspace load live map tiles. The new file and `window-messages.spec.mjs` refuse them.
- Story 4.2 must test that restoring a revision leaves the scopes unchanged.

## Orchestrator's check and verdicts (2026-12-23)

Both commits were read in full for the server, shared and page code, with the new server tests' changes. The browser files left out above were run on `cb1610d`: `project-members` in webkit-iphone, 40 passed; `project-members`, `projects-overview`, `project-page`, `projects`, `signin`, `session-in-place`, `window-messages`, `admin-projects`, `projects-standard-create` and `pending-input` in chromium, 219 passed. A separate `bmad-code-review` found nothing high or medium. Story done; the whole browser suite runs in CI on the pull request.

| Leftover note | Verdict |
| --- | --- |
| The creator's account id is in each first name's reference, seen by everyone who can open the project | Accepted: AD-22 asks for a source and a reference. Ruling added to the epic's Notes |
| The notice is untrue until story 3 | Story 3, in the same pull request. This branch does not go to `develop` without it |
| Adds and renames change only the page; undo covers them | Story 3 (E01-REQ-13, 29, 31) |
| A Viewer sees editing controls | Story 4 |
| A colleague's change needs a reload | Accepted: version 6 story 2.4, as the epic's Boundaries say |
| A browser that refuses storage cannot open a project | Accepted: the clearing of another account's draft must come first |
| An earlier draft cannot be opened or exported on an installation | Accepted: the epic's Notes rule it |
| Export downloads a project file a shared project cannot open | Accepted: the epic's Notes rule it; version 6 story 2.20 imports it |
| `useProjectStore`'s `accountId` option has no signed-in user | Deferred: entry in `deferred-work.md` |
| Email server tests fail now and then in a full local run | Deferred: entry in `deferred-work.md` |
| Phone map scale bar over the project panel; "1 floors" in the sidebar | Deferred: one entry in `deferred-work.md`. Older than this story |
| Tables made before the data-format check; gate and room one request apart | Already in `accepted-limits.md` |
| Most workspace browser tests load live map tiles | No action: the new file refuses them, and no failure has come from it |
| Version 6 story 4.2 must test restore against scopes, and bring back the account menu's restore check (V-13) | Recorded in the epic's Notes |
| Docker smoke run, deployed Cloudflare, a real phone, style capture | Not verified |
