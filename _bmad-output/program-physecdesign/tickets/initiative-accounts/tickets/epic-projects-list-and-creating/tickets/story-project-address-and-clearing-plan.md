---
ticket: 4
title: "Story 1.7, spec 4: A project's address and clearing browser data"
type: 'feature'
created: '2026-11-30'
status: 'done'
route: 'dispatch'
baseline_revision: '4ed7f3a74194d9113417933a3e478688d16f8d9b'
story_key: '1-7-projects-list-and-creating-a-project'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
---

> Builds to D-4 (page side), D-6, D-8 and D-10 once ruled. Needs specs 2 and 3. Built alone on the machine. Takes the rows `deferred-intake.md` routes to spec 4 (page side).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A project's address opens the prototype with whatever any earlier account left in the browser, and nothing refuses an unknown or foreign project.

**Approach:** A project page (`src/projects/ProjectPage.jsx`) that reads the record and waits for the claim before mounting `<App>`; the claim run whenever the page learns it is signed in as an account. Covers CAP-3, CAP-4, CAP-5 (browser).

## Boundaries & Constraints

**Always:**
- `main.jsx` runs `claimProjectData` for the signed-in account each time a session read answers signed in as an account for which no claim has succeeded on this page (load, full-page sign-in, an in-place sign-in as another account); a failed or unanswered session read claims nothing and clears nothing. The claim is held as `{ accountId, status }` and the project page mounts `<App>` only when it succeeded for the account the session shows now. The project page waits for that claim and for the record read, showing "Opening the project…"; a claim failure shows its line (blocked, or other) with Try again, which retries the claim; `<App>` is never mounted before both succeed.
- Every project page state shows the header with the brand, `AccountMenu` and `PendingNotice`, under the session-ended dialog's scope; the page re-reads when story 1.6's dialog returns the same account. An upper-case id or one trailing slash is replaced by the canonical address; anything else under `/projects/` and a malformed id → "Project not found" with no request; `project_not_found` → "Project not found" with the link; other failure → the load-failure line with Try again; `not_signed_in` → `onSessionLost` (E1); document title from `wording.md`. `<App>` is mounted with the same props as on the list page plus nothing new (its account id reaches the store through spec 2's argument).
- Story 1.6's reloads for another account stay; after the reload the claim runs for the new account before any project shows.
- Browser tests: `browser-tests/project-page.spec.mjs` and `browser-tests/project-data.spec.mjs` (new). Real projects only on `signInServers(project)[1]`; the two-installation test uses both servers and is named for what it proves (two installations of one build share no project), not cookie isolation. IndexedDB and `localStorage` inspected with `page.evaluate`. A claim failure is caused by an init script that makes `indexedDB.open` fail. The write-back test blocks tab 1's reload (init script stubbing `BroadcastChannel` and `location.reload`, tab kept visible) so only the owner check can stop the write, and its deliberate breakage is seen failing in both projects. Criterion 8's test answers the record read by `page.route` too, or uses a real project on the second server. Criterion 13's browser test restores a revision inside the prototype.

**Ask First:** any change to `SignInPage.jsx`, `playwright.config.mjs` or `serve.mjs`; any change to spec 2's module beyond a bug fix reported to the orchestrator.

**Never:** server files; separating data per project (CA-49).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Open from list | click a project | `/projects/<id>`, the prototype, title names the project; axe clean on the frame | N/A |
| Two addresses | two projects | different addresses, same browser draft | N/A |
| Data in browser | edit at a project address | autosaved to IndexedDB; no request body carries it | N/A |
| Other account | A edits, signs out; B signs in | before any project shows, no A draft, no `physec-review-owner:` key; B sees the demo project | N/A |
| Same account | A edits, signs out, signs in again | A's draft kept | N/A |
| Write-back | tab 1 shows A's project; tab 2 signs in as B | tab 1's next autosave writes nothing (IndexedDB still B-owned, no A draft); tab 1 reloads as B on the message or visibility | N/A |
| Session read fails | the session read answers 500 at load | nothing cleared; "Sign-in cannot be checked" as today | N/A |
| Claim fails | `indexedDB.open` fails | the claim failure line; Try again; the prototype not mounted | N/A |
| Unknown / malformed | random UUID; `/projects/not-an-id` | "Project not found" and the link | `project_not_found` |
| Other installation | made on server b, opened on server a | "Project not found"; a's list lacks it | `project_not_found` |
| Load fails | record read 500 | the load-failure line; Try again recovers | N/A |
| Reach the list | sent to a project (mocked one-project list) | menu Projects → `/projects` list; typing `/projects` → list | N/A |
| Signed out at address | load `/projects/<id>` signed out, sign in | that project opens | N/A |
| In-place other account | A signs out at a project address, B signs in without a reload | the prototype mounts only after B's claim; no A draft | N/A |
| Address forms | upper-case id; trailing slash; `/projects/<id>/x` | canonical address; canonical address; "Project not found" | N/A |
| States keep the menu | not found; claim failure | account menu with Projects and Sign out | N/A |
| Restore | save a revision, rename the draft, restore | title and list keep the catalogue name (criterion 13) | N/A |
| Claim blocked | another tab blocks the version upgrade | the blocked line | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/main.jsx` (`Signed`, `signedInFromPage`, `applySession`), `src/projects/*` (spec 3), `src/projectStorage.js` (spec 2), `src/App.jsx`.
- `site-studio/browser-tests/session-in-place.spec.mjs`, `pending-input.spec.mjs` (two-tab patterns), `signin.spec.mjs` (two servers).
- Built (2026-11-30): `src/projects/ProjectPage.jsx` and `src/projects/project-page.css` (new); the record read and the page's wording in `src/projects/projectsClient.js` (`PROJECT_MESSAGES`, `recordOutcome`, `readProject`); `canonicalProjectPath` in `src/projects/projectAddress.js`; in `src/main.jsx` the claim (`claim`, `runClaim`, `claimFor` in `Start`, called from `applySession`), the page choice in `Signed`, and `retryPage` (spec 3's list-page retry made general and given to the lazy project page); `tests/project-page-client.test.mjs` (new); the helpers in `browser-tests/project-test-helpers.mjs`.

## Tasks & Acceptance

**Execution:**
- [x] `browser-tests/project-page.spec.mjs` and `browser-tests/project-data.spec.mjs` (new) — written first and seen failing (Build Record).
- [x] `src/projects/ProjectPage.jsx` (new), `src/projects/projectsClient.js` (the record read), `src/main.jsx` (the claim and the page choice).

**Acceptance Criteria** (titles recorded after the arrow, chromium and webkit-iphone):
- Criterion 3 → Test: `project-page.spec.mjs` "Open from list, two addresses: two projects have different addresses; opening one from the list loads its address, the prototype and a title naming it, and both addresses show the same browser draft (criterion 3; axe)"
- Criterion 4 → Test: `project-page.spec.mjs` "Data in browser: an edit at a project's address is autosaved to IndexedDB and no request carries it (criterion 4)"
- Criterion 6 (with spec 2's unit tests) → Tests: `project-data.spec.mjs` "Other account: …" (axe), "Same account: …", "Write-back: …", "Session read fails: …", "Claim fails: …" (axe), with "In-place other account: …" (A10) and "Claim blocked: …" (axe)
- Criterion 8 → Test: `project-page.spec.mjs` "Reach the list: sent straight to the one project (mocked), the account menu's Projects, not marked current there, opens the list, and so does typing /projects (criterion 8; spec 3's V3)"
- Criterion 10 (with spec 1's server test) → Test: `project-page.spec.mjs` "Two installations of one build share no project: …" and "Unknown and malformed: …" (axe)
- Criterion 13 (with spec 1's server test) → Test: `project-page.spec.mjs` "Restore: at a project's address, a revision saved, the draft renamed and the revision restored leave the title and the list showing the catalogue name (criterion 13)"
- Other matrix rows: "Signed out at the address: …", "Address forms: …", "Load fails: …" (axe), "Opening: …" (axe), in `project-page.spec.mjs`.

**Deliberate breakages** (each seen failing; Build Record): `<App>` mounted before the claim; the claim not keyed by account; the claim run on a failed session read; the owner not passed to the store; the record read skipped; and the write-back test's, in both projects.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`, then `npx playwright test --config browser-tests/playwright.config.mjs` with `project-page.spec.mjs`, `project-data.spec.mjs`, every other file this spec changes and every file `brownfield.md` names as affected by the landing change, in both projects. Not `npm run test:browser`: the whole suite runs in CI on the pull request, and the build record says it was not run locally.

## Done looks like

Criteria 3, 4, 6, 8, 10 and 13 proven in both projects with axe; the targeted browser files pass in both projects; the record states that the whole suite was not run locally.

## Build Record

Built 2026-11-30 on the worktree branch `claude/story-1-7-spec-4-4152bc`, cut from `story/1.7` at the baseline commit (specs 1, 2 and 3 merged). Implemented directly in this session, not by a `bmad-build` implementation subagent (a deviation from step 3's dispatch, as spec 3 did: the investigation was already in this session); review fixes applied here too. Checkpoint 1 was taken as approved by the orchestrator's brief ("Build story 1.7 spec 4 with the `bmad-build` workflow"; the frozen block was already ruled). `sprint-status.yaml` was not synced (spec builds leave it to the orchestrator; `SPEC.md` Never).

- **Base checks before any change** (at `4ed7f3a`): `npm run typecheck` clean; `npm test` 451 passed; `npm run test:server` 48 files, 788 passed; `npm run build` passed.
- **Decisions within the spec (no frozen-block change):**
  - The claim is held in `Start` as `{ accountId, status }` (status `pending`, `done`, `blocked` or `failed`) and run from `applySession` whenever a signed-in session is applied for an account whose last claim is not pending or done. "An account for which no claim has succeeded on this page" is read as the last claim only, so A, then B, then A again in place claims for A again (otherwise A's prototype would read nothing and every save would be refused). Claims are chained one after another, so an earlier account's claim can never complete after a later one's. After review B1, leaving the signed-in page (signed out, or a read that cannot be checked) forgets the last claim without clearing anything, so every sign-in claims again, the same account included (another tab may have claimed meanwhile).
  - The claim runs at every signed-in page, the list and /invite included; the list does not wait for it (D-4).
  - `Signed` gives the project page the claim's status for the account the session shows; a claim of another account counts as pending.
  - The project page is lazy-loaded with spec 3's single retry (the background's ruling): `retryProjectsPage` became `retryPage(importer, name)`, used by both pages. Its chunk-load failure shows the existing boundary text with the page named "project" ("The project page could not be loaded"), as the sign-in and list pages do; no new wording.
  - The page is keyed by account and address, so a canonical replacement (upper-case identifier, one trailing slash) starts it afresh and only the canonical page reads the record. Parsing is `canonicalProjectPath(pathname, PROJECT_ID_PATTERN)` in `projectAddress.js` (the pattern passed in, so the module keeps no imports).
  - Not found shows a heading (`wording.md` gives "Project not found" as a heading); the other states show their line only, with no heading and no title of their own, as `wording.md` gives none. The title is set only once the record is read, and the page keeps the document's title until then.
  - Order of the page's states: not found, then a record read that failed, then a claim that failed or was blocked, then "Opening the project…". A record read that succeeds after the dialog closes as the same account updates the title; one that fails then leaves an open project open (`keepFound`).
  - Its own states use `src/projects/project-page.css` (a few rules modelled on `projects.css`), not `projects.css`, which belongs to the list page's chunk.
  - The prototype in the Sites package (`none`) is now `<App key="none" account={null}/>`, the same element as before with the props that were all undefined there written out of it.
  - Record read: `GET /api/v1/project?id=…`, 10 s like the list read; a reply naming another project counts as a failure.
- **Test order:** both browser files were written before the page and run on the base build in Chromium: "Other account: …" failed (the draft never autosaved: the base's "Local save failed") and "Open from list, two addresses: …" failed (title "PhySec · Site Survey Design"); the files are serial, so their other tests did not run on the base. `tests/project-page-client.test.mjs` was written with the client.
- **Deliberate breakages**, each made, built, run and reverted (the script restored each file from a copy; `App.jsx` and `src/projectStorage.js` end unchanged):

| Breakage | Failing test |
|---|---|
| `<App>` mounted before the claim (`open` ignoring the claim) | chromium, "Claim fails: …" (the claim failure line not shown: the prototype mounted) |
| The claim not keyed by account (`claimFor` skipping any pending or done claim) | chromium, "In-place other account: …" (the prototype never mounted for the other account) |
| The claim run on a failed session read (a claim for no account on `unknown`) | chromium, "Session read fails: …" (the draft and the review key gone) |
| The owner not passed to the store (`useProjectStore(undefined)` in `App.jsx`) | chromium, "Data in browser: …" (no draft stored) |
| The record read skipped (a found record with no name, no request) | chromium, "Open from list, two addresses: …" (title "· Site Survey Design") |
| The write's owner check removed (`src/projectStorage.js`) | chromium and webkit-iphone, "Write-back: …" (no "Local save failed": the write went through). A first WebKit attempt failed earlier, at the test's own rename on the phone layout; the helper was fixed and the breakage run again |
| Review B1: the claim not forgotten on leaving the signed-in page | chromium, "Back again in place: …" (no draft stored after coming back) |

- **Existing tests changed:** none. `browser-tests/project-test-helpers.mjs` (shared) gained helpers only; `answerPrototypeProject` already answered the record read, so the four files that open `PROTOTYPE_PATH` pass unchanged with the claim in front of the prototype.
- **Checks on the final tree:**
  - `npm run typecheck`: clean. `npm test`: 460 passed (451 before, plus 9 in `tests/project-page-client.test.mjs`). `npm run test:server`: 48 files, 788 passed. `npm run build`: passed. `npm run smoke:selfhost`: passed.
  - Browser, after the build, in one run per project: `project-page` 12, `project-data` 8, `projects` 23, `invitation` 29, `pending-input` 21, `session-in-place` 47, `signin` 21, `two-step` 18: 179 passed in `chromium` and 179 in `webkit-iphone`, none failed or flaky.
- **Unsteady:** "Write-back: …" in WebKit failed once in 4 WebKit runs (not counting the breakage runs), at its last step: the poll for tab 1's reload called `page.evaluate` while that reload was under way ("Execution context was destroyed"); every assertion about the refused write had passed. The poll now counts such a failure as "not reloaded yet"; it passed in the 2 runs since. Nothing else failed except as described above.
- **Not run:** the whole browser suite (it runs in CI on the story's pull request, five shards per project); the other browser files (`account`, `second-step`, `session-use`, `setup` and the rest), which do not open a project's address; `npm run test:sites`. No Wrangler or Cloudflare call was made.
- **Leftover notes:**
  - The prototype's own header has three colour-contrast failures (pre-existing, `App.jsx`); the tests run axe on the account menu inside it. Dated entry in `deferred-work.md`.
  - Review E1 (rejected): pressing Try again on the blocked line while the other tab still holds the database shows "Opening the project…" until that tab lets go, then the project opens by itself; the blocked line is not shown again meanwhile.
  - `projects.spec.mjs` keeps its own copies of the sign-in and create helpers that `project-test-helpers.mjs` now also has (`signInThroughApi`, `secondServerProjects`); not merged, as this spec changes `projects.spec.mjs` only where it breaks.
  - The write-back test cannot replace `location.reload` (a Location member is unforgeable); it stubs `BroadcastChannel` and changes no visibility, so nothing triggers a reload before its write, and it checks the tab was not reloaded.

## Review Triage Log

Three layers, each a fresh subagent on `opus` (each reported Claude Opus 5.5, `claude-opus-5-5`) at medium effort (the session default; no effort override), launched together on one diff snapshot (72 kB, `site-studio/` only; the spec went to the Edge Case Hunter as its claims file): Blind Hunter (12 findings), Edge Case Hunter (3), Verification Gap (2 gaps, no other finding). One round. There was no implementation subagent to re-engage (the build was done in this session), so the accepted patches were applied here.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | blind | A sign-out keeps the last claim (`{ A, done }`), so after another tab claims for B, A signing in again in place is not claimed again: A's prototype reads nothing and every save is refused | medium | Patch: `applySession` forgets the last claim (`forgetClaim`) when the page leaves the signed-in state (signed out or cannot be checked), clearing nothing; new test "Back again in place: …", its breakage (the forget removed) seen failing |
| B2 | blind | The wording unit test leaves out the two claim-failure lines and Try again | low | Patch: the three asserted against `wording.md` |
| B3 | blind | The Restore test checks only that the draft name is not the renamed one | low | Patch: it now equals the name read when the revision was saved |
| B4 | blind | The write-back test's fixed 700 ms wait | low | Patch: removed; the awaited "Local save failed" alert already shows the write was refused |
| B5 | blind | `project-data.spec.mjs` repeats the database name and `APP` | low | Patch for the name (`PROJECT_DATABASE` imported); `APP` kept, as the helper module does not export it |
| B6 | blind | The page's opening and failure states have no heading or title of their own | false | `wording.md` gives none and forbids adding text; "Project not found" has its heading |
| B7 | blind | The title effect restores the title it found, which may be stale | low | Rejected: the title is set only once a record is read, and every way off a project page (a sign-out, a reload, a link) sets its own title; not met in use |
| B8 | blind | `body.project-page-open` is set when the project is not open | low | Patch: renamed `project-page-shell` |
| B9 | blind | The identifier is parsed twice; a `g` flag on the pattern would make `.test` stateful | low | Rejected: `PROJECT_ID_PATTERN` has no flag; the slice is one line |
| B10 | blind | No browser test of a record read refused `not_signed_in` and the re-read; none of a pending claim with the record already read | low | Patch for the first (with V2); the second rejected: "Claim fails" shows the prototype waits for the claim (its breakage, the prototype mounted before the claim, failed it) |
| B11 | blind | No unit test of the claim's sequencing; `readProject` not tested for 404, 401 or the abort | low | Patch for the abort (`signal.aborted` asserted); 404 and 401 are `recordOutcome`'s, tested; the sequencing lives in `main.jsx`, which no unit test loads (the browser tests cover it) |
| B12 | blind | The spec file is not in the reviewed diff | false | By design: the spec is the Edge Case Hunter's claims file and holds the build record |
| E1 | edge | Try again on a blocked claim while the other tab still holds the database: the new open queues behind the blocked upgrade and gets no blocked event, so the page shows "Opening the project…" until that tab lets go, then opens | low | Rejected: the page opens by itself once the other tab closes, which the blocked line asked for; telling the person again needs a second outstanding-request path. Leftover note |
| E2 | edge | A claim whose open never fires any event stays pending and holds the queue | low | Rejected: an IndexedDB open always ends in success, error or blocked (the only wait is E1's); a timer adds a path not met in use |
| E3 | edge | "Other account"'s title says "before the project shows" but reads the data after it shows | low | Patch: title changed (new test, no record of an old title needed) to say "once the project shows" and point to "Claim fails", which proves the ordering |
| V1 | gap | The project page's single chunk retry is untested | gap | Patch: "Chunk retry: the project page's code or stylesheet failing once …" |
| V2 | gap | A record read refused `not_signed_in`, the dialog, and the re-read after a same-account sign-in are untested | gap | Patch: "Session ends, Dialog return: a record read refused not_signed_in …" |
