---
title: "Story 1.7, spec 4: A project's address and clearing browser data"
type: 'feature'
created: '2026-11-30'
status: 'draft'
route: 'dispatch'
story_key: '1-7-projects-list-and-creating-a-project'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/deferred-intake.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-7-projects-list-and-creating-a-project/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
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

## Tasks & Acceptance

**Execution:**
- [ ] `browser-tests/project-page.spec.mjs` and `browser-tests/project-data.spec.mjs` (new) — written first and seen failing.
- [ ] `src/projects/ProjectPage.jsx` (new), `src/projects/projectsClient.js` (the record read), `src/main.jsx` (the claim and the page choice).

**Acceptance Criteria** (titles recorded after the arrow, chromium and webkit-iphone):
- Criterion 3 → Test:
- Criterion 4 → Test:
- Criterion 6 (with spec 2's unit tests) → Tests: (other account; same account; write-back; session read fails; claim fails)
- Criterion 8 → Test:
- Criterion 10 (with spec 1's server test) → Test:
- Criterion 13 (with spec 1's server test) → Test:

**Deliberate breakages** (each seen failing): `<App>` mounted before the claim; the claim not keyed by account; the claim run on a failed session read; the owner not passed to the store; the record read skipped.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`, then `npx playwright test --config browser-tests/playwright.config.mjs` with `project-page.spec.mjs`, `project-data.spec.mjs`, every other file this spec changes and every file `brownfield.md` names as affected by the landing change, in both projects. Not `npm run test:browser`: the whole suite runs in CI on the pull request, and the build record says it was not run locally.

## Done looks like

Criteria 3, 4, 6, 8, 10 and 13 proven in both projects with axe; the targeted browser files pass in both projects; the record states that the whole suite was not run locally.
