---
ticket: 6
title: 'Pull request 18, review round 1: story 1.7 (projects list and creating a project)'
type: 'bugfix'
created: '2026-11-30'
status: 'done'
route: 'oneshot'
baseline_revision: '0b3ca54c56fbae8e9963530ae3860a8710cadb91'
story_key: '1-7-projects-list-and-creating-a-project'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/wording.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit and Codacy reviewed pull request 18 (branch `story/1.7` into `develop`, at `0b3ca54c56fbae8e9963530ae3860a8710cadb91`) on 2026-11-30 and left 17 inline comments: 12 from CodeRabbit (2 Major, 10 Minor) and 5 from Codacy (1 high, 4 medium). The orchestrator gave each a verdict (Claude, accepted on Kevin's instruction, 2026-11-30): 11 findings to fix, covering 14 comments (three Codacy comments repeat CodeRabbit ones), and 3 to decline.

**Approach:** Check every finding against the code and the rulings before changing anything. Fix the accepted ones together, each with a test where a test can show it (the two Major ones with the fix undone and the test seen failing); correct the two record contradictions with a dated note and no change of ruling; record the declines with their reasons and a drafted reply. One commit on this round's branch, cut from `story/1.7`; nothing pushed, nothing posted on GitHub.

</frozen-after-approval>

## Implementation Notes

- **Workflow.** `bmad-build`, one-shot route, as the orchestrator directed; story 1.6's `review-round-1.md` is the pattern. This file is the round's spec, build record and triage log. `sprint-status.yaml` is not touched (the story stays in review; the orchestrator integrates).
- **Collection.** `gh api repos/kingbentley/PhySecDesign/pulls/18/comments --paginate`, read-only, on 2026-11-30 against `0b3ca54`. Line numbers below are the comments' own.
- **Branch.** `claude/story-1-7-review-1-4da2e1`, cut from `story/1.7` at `0b3ca54`. `story/1.7` was not moved or checked out.
- **Files changed.** `site-studio/src/main.jsx`, `src/projectStorage.js`, `src/projects/ProjectPage.jsx`, `src/projects/ProjectsPage.jsx`, `src/projects/project-page.css` (the focus outline for the not-found heading, which now takes focus: the page's own stylesheet, the same two rules `projects.css` has for its heading), `tests/project-data-owner.test.mjs`, `browser-tests/project-data.spec.mjs`, `browser-tests/project-page.spec.mjs`, `browser-tests/projects.spec.mjs`, `decisions.md`, `deferred-intake.md`, `_bmad-output/implementation-artifacts/deferred-work.md` and this file. No server or shared file; `App.jsx`, `SignInPage.jsx`, `playwright.config.mjs` and `serve.mjs` unchanged.
- **Finding 1, the design point.** Re-claiming after `ended` raised a question the comment left open: while the new claim runs, does the project page take the prototype away ("Opening the project…") and mount a fresh one? That would throw away the undo history and every view state each time someone signs in again in the session-ended dialog, which D-5 and D-8 say leaves "the page under it" as it is, and story 1.6's dialog text promises ("What you were doing is kept on this page"). So the project page keeps a prototype that is already mounted while a claim for the same account is pending, and takes it away only if that claim then fails or is blocked (D-4: a failed claim opens no project). The store's adapter is already bound to that account, so once the claim completes its writes are accepted again; a write in the claim's few milliseconds is refused by the owner check and shows the save error, as any refused write does. This reads D-4's "the project page mounts `<App>` only when the claim succeeded for the account the session shows now" as governing the mount, which did follow a successful claim; no ruling changed.
- **Finding 7, how small.** A browser queues a second open of the same database behind an open that is still waiting for another tab, without reporting it blocked. The fix keeps, per IndexedDB factory and database name, whether a claim's open was reported blocked and is still waiting; while it waits, a claim is refused as blocked at once, without opening. When the other tab lets go, the waiting open finishes (and is closed unused, as before), and the next Try again opens and completes. About fifteen lines in `claimDraftStore`; nothing in `main.jsx` or the page changed for it.
- **Finding 6, StrictMode.** The adapter's `close` only lets go of the current connection; a later read or write opens a new one. So React's development double mount (main.jsx renders under `StrictMode`) cannot leave a closed adapter in use. The persistence's `close` waits for the saves already queued, so unmounting never cuts off a save whose timer had fired; a save still inside its 350 ms wait is cancelled on unmount, as before (D-4's accepted limit).

## Findings

"Holds?" is this round's check against the code at `0b3ca54`. "Seen failing" means the test was run with the fix undone and failed on its claim.

| # | Comment id(s) and file | Source, severity | Finding | Holds? Evidence | Verdict | What changed, or why not | Proving test |
|---|---|---|---|---|---|---|---|
| 1 | 4747915207 (`src/main.jsx:579`), 4747744423 (`src/main.jsx:580`) | CodeRabbit Major; Codacy medium | A session that becomes `ended` keeps its last claim; after another tab claims for another account, signing in again as the same account runs no claim, and every save fails until a reload | Yes. `claimFor` returned early for a `done` claim of the same account; the adapter's owner check then refused every write ("Local save failed"). | fix | `claimFor(accountId, { again })`; `applySession` passes `again` when the page leaves `ended` signed in, so it claims again even as the same account. Going into `ended` still keeps the claim and clears nothing. `ProjectPage` keeps a prototype already mounted while a claim is pending (`wasOpen`, recorded in a layout effect), so the page under the dialog stays; see Implementation Notes. | `project-data.spec.mjs` "Back again from the dialog: …" (seen failing: the owner stayed the other account's) |
| 2 | 4747915227 (`ProjectsPage.jsx:79`), 4747744441 | CodeRabbit Major; Codacy medium | `inFlight` and `sending` clear before `onCreated`'s list read finishes, so a second press creates a duplicate | Yes. `finally` ran before `onCreated` was called; the server allows duplicate names. | fix | `submit` awaits `onCreated` inside the guarded `try`, so the form stays "Creating…" and disabled until the list is read and the form closes. Refused and failed submissions clean up as before. | `projects.spec.mjs` "Create, list read held: …" (seen failing: Create enabled while the read was held) |
| 3 | 4747915233 (`ProjectsPage.jsx:192`), 4747744434 | CodeRabbit Minor; Codacy medium | A project created while the list is already failed is announced but not shown | Yes. The `added` updater returned a failed list unchanged; no link, focus lost. | fix | The page keeps the last list read that answered (`lastProjects`); a create whose read fails adds the project to the list shown, or, when none is shown, to that last list, so the link exists and takes focus. The list kept includes projects shown from earlier replies (Blind Hunter finding, applied). | `projects.spec.mjs` "Create, list already failed: …" (seen failing once on the old page, but passed once too: see Checks) |
| 4 | 4747915213 (`ProjectPage.jsx:116`) | CodeRabbit Minor | When Try again's retry answers `project_not_found`, focus is lost | Yes. The focus effect needed `retryButton`, which the not-found state does not draw. | fix | The effect focuses Try again, or else the "Project not found" heading (now `tabIndex={-1}`, with the list page's focus outline rules in `project-page.css`). | `project-page.spec.mjs` "Retry finds none: …" |
| 5 | 4747915251 (`projectStorage.js:128`, about 131–134) | CodeRabbit Minor | An adapter connection that opens after `onblocked` rejected is cached and never closed | Yes. `onsuccess` resolved an already rejected promise and set `onversionchange`, keeping the handle alive. | fix | A rejected open closes its late handle (as `claimDraftStore` does); the cache is cleared only if it still holds that open. | `project-data-owner.test.mjs` "an adapter open rejected as blocked …" (seen failing) |
| 6 | 4747915257 (`projectStorage.js:216`) | CodeRabbit Minor | The adapter's connection is never released when the workspace unmounts | Yes. One connection per mount stayed open. | fix | `adapter.close()` lets go of the connection (started transactions finish; an open still running is closed as it completes; a later use reopens). `persistence.close()` waits for queued saves first; `useProjectStore` calls it on unmount. | `project-data-owner.test.mjs` "closing the adapter …" and "closing the persistence …" (both seen failing) |
| 7 | 4747915240 (`projectStorage.js:54`) | CodeRabbit Minor | After Try again on a blocked claim while the other tab still holds the database, the page shows "Opening the project…" with no way on | Yes. A browser queues the new open behind the waiting one without reporting it blocked. | fix | While a claim's open waits after being reported blocked (per factory and database name), a claim is refused as blocked at once, without opening; once the holder lets go, the waiting open finishes and the next claim completes. See Implementation Notes. | `project-data-owner.test.mjs` "a claim asked again while an earlier open still waits …" (seen failing: a second open was queued); `project-data.spec.mjs` "Claim blocked: …" now presses Try again before the holder lets go |
| 8 | 4747915196 (`project-page.spec.mjs:93`) | CodeRabbit Minor | The local-only assertion misses URL-encoded draft data | Yes. `?name=Drawings+kept+in+this+browser` would pass. | fix (test) | `carries()` checks the path, the decoded query parameters and the body as sent and decoded. Not "no request at all": the edit's openings may send story 1.6's use ping. | `project-page.spec.mjs` "Data in browser: …" |
| 9 | 4747915183 (`decisions.md:53`) | CodeRabbit Minor | D-4 lists missing IndexedDB as a claim failure, against its own sub-point that it opens | Yes. | fix (record) | Dated note under the line: "corrected 2026-11-30, review round 1: contradicted D-4; D-4 governs". No ruling changed. | None needed (a record) |
| 10 | 4747915191 (`deferred-intake.md:42`) | CodeRabbit Minor | Row 21 says the same account signing in keeps the review owner keys, though D-4 sweeps them at every claim | Yes. | fix (record) | Dated note in row 21, as for row 9; the test that already asserts the sweep is named. | None needed (a record) |
| 11 | 4747744417 (`src/main.jsx:54`) | Codacy high ("RegExp constructor called with a non-literal value") | `chunkAddress` builds a pattern from `name` | Not a weakness: `name` is always one of three fixed page names. | fix | A fixed lookup of literal patterns (`CHUNK_PATTERNS`); same patterns, behaviour unchanged. | None new; the existing "Chunk retry: …" tests in `projects.spec.mjs` and `project-page.spec.mjs` pass |
| 12 | 4747915202 (`src/App.jsx:68`) | CodeRabbit Minor | An edit within 350 ms before leaving by the Projects link is lost | Yes, as described. | decline | Already an accepted limit (`SPEC.md`; D-4, D-6); the data is test-only until story 2.1; `App.jsx` is out of the story's scope. | — |
| 13 | 4747915219 (`ProjectPage.jsx:121`) | CodeRabbit Minor | An account dialog opened while the project loads closes when the workspace mounts | Yes. Two different `AccountMenu`s. | decline (deferred) | A sub-second window and a heavy change; `deferred-work.md` entry, owner none named. | — |
| 14 | 4747744450 (`projectsClient.js:231`) | Codacy medium (duplication) | Extract a shared GET helper | Style only. | decline | No behaviour at stake; the two reads differ in timeout and reply mapping. | — |

## Deliberate breakages

Each made in the working copy, built, run in chromium, and reverted (the fixed files restored from a copy and checked with `git diff`), then built again.

- **Finding 1:** `applySession` back to `claimFor(next.accountId)` (no `again`). "Back again from the dialog: …" failed at "claimed back for SECOND": the owner stayed the other account's id.
- **Findings 2 and 3:** `ProjectsPage.jsx` replaced by its version at `0b3ca54`. "Create, list read held: …" failed: the submit button was enabled while the list read was held. "Create, list already failed: …" passed in that run and failed in a second run on the same old file (the page showed "Project created." with the failure line and no link); see Checks.
- **Findings 5, 6 and 7 (unit):** `projectStorage.js` replaced by its version at `0b3ca54`: the four new tests in `project-data-owner.test.mjs` failed (16 passed, 4 failed); with the fix, 20 pass.

## Checks

Run on 2026-11-30 in `site-studio/`, on the final change (Blind Hunter's patches included).

- `npm run typecheck`: passed. `npm run build`: passed.
- `npm test`: 467 passed, 0 failed (`project-data-owner.test.mjs` 20, four of them new).
- `npm run test:server`: 786 passed, 2 failed, both 5-second timeouts in files this round does not touch (`api.test.ts` "GET /api/v1/status …" and `two-step-page-text.test.ts` "reads the state with GET …"), with the machine loaded; run again alone, both files passed (29 tests). No server file changed.
- Browser, chromium: `project-page.spec.mjs` 13, `project-data.spec.mjs` 9, `projects.spec.mjs` 25, `session-in-place.spec.mjs` 47; 94 passed, none failed or retried.
- Browser, webkit-iphone: the same files, 13, 9, 25 and 47; 94 passed, none failed or retried.
- Unsteady: "Create, list already failed: …" passed once on the old `ProjectsPage.jsx` (the first breakage run) and failed on it in a second run; the cause was not found. On the fixed code it passed in all three runs (a first chromium run, then chromium and webkit-iphone above). The first chromium run also failed "Back again from the dialog: …" on the test's own wrong assumption (the other account's tab autosaves the demo project, so its draft is not empty); the assertion was corrected and the test passed after.
- Not run: the whole browser suite (CI runs it); Playwright traces and reports went to a folder outside the repository.

## Drafted replies

For the orchestrator to post; plain, with no names or email addresses. Each names the comment id it answers.

- **4747915207, 4747744423 (finding 1):** Fixed: leaving the session-ended state signed in now claims the browser's project data again, even as the same account; going into it still clears nothing, and the project page keeps the open project mounted while that claim runs.
- **4747915227, 4747744441 (finding 2):** Fixed: the form stays "Creating…" and disabled until the success handling, list read included, has finished, so a second press sends nothing.
- **4747915233, 4747744434 (finding 3):** Fixed: a create whose list read fails shows the new project in the list shown, or in the last list read that answered when the list is in its failed state, so its link exists and takes focus.
- **4747915213 (finding 4):** Fixed: when Try again finds no project, focus moves to the "Project not found" heading.
- **4747915251 (finding 5):** Fixed: an adapter open that completes after being reported blocked is closed, not cached.
- **4747915257 (finding 6):** Fixed: the adapter has a `close()`, called when the workspace unmounts after its queued saves finish; started transactions complete and a later use reopens.
- **4747915240 (finding 7):** Fixed: while a claim's open still waits for another tab, Try again is refused as blocked at once, so the blocked line and its button stay; once the tab lets go, Try again completes the claim.
- **4747915196 (finding 8):** Fixed: the test now checks decoded query parameters and bodies, so an encoded draft name would be caught.
- **4747915183 (finding 9):** Corrected with a dated note: missing IndexedDB lets the claim succeed, as D-4 says elsewhere; no ruling changed.
- **4747915191 (finding 10):** Corrected with a dated note: the same account keeps the draft and its claim removes the review owner keys, as D-4 says.
- **4747744417 (finding 11):** Changed to fixed literal patterns per page; the name was always one of three fixed page names, so there was no injection path, but no pattern is built at run time now.
- **4747915202 (declined):** Not changed in this pull request. Losing an edit made in the last 350 ms before leaving the page is a limit already accepted in the specification (as a reload loses it today); the project data is test-only until story 2.1, which replaces this storage, and `App.jsx` is outside this story's scope.
- **4747915219 (declined, deferred):** Not changed here. The window is the record read plus the claim, normally under a second, and keeping one account menu mounted across the change is a heavier change than this round allows. Recorded as deferred work.
- **4747744450 (declined):** Not changed. The two reads differ in their time limit and how their replies are read; a shared helper would be style only, with no behaviour at stake.

## Review Triage Log

Review layer: Blind Hunter only (the one layer this workflow's one-shot step defines), run as a subagent on `opus` at medium effort (the brief allows medium), on the uncommitted change. It reported 15 findings (floor 8). Verdicts:

- Record placeholders empty; breakages not recorded; two declines not recorded — `false`: the record was being written while the review ran; all are filled in here.
- The prototype stays mounted for a pending claim of any account — `false`: `Signed` keys the project page by account id, so another account's sign-in mounts a fresh page with `wasOpen` false.
- `wasOpen` written during render — `low`, patched: recorded in a layout effect instead, so a discarded render never counts.
- A re-claim after `ended` sweeps the review owner keys — `false` as a defect: D-4 sweeps them at every claim on purpose; they serve only the local development review middleware, which a server build never reaches.
- After a re-claim that cleared the data, the in-memory draft is not written until the next edit — `medium`, deferred (`deferred-work.md`): a save on the claim's completion needs `App.jsx` or the store to hear of the claim, outside this round; before the round that draft could not be saved at all.
- The created project can drop out of the kept list — `low`, patched: the `added` path updates `lastProjects` too.
- A kept list replaces the failure line without a warning — `low`, rejected: the orchestrator's verdict chose keeping the last loaded list, and the pre-existing path (a loaded list plus the new project) already behaves so (D-9).
- A `read()` that throws inside `created()` is unhandled — `false`: `readProjects` catches every error and answers `{ kind: 'failed' }`.
- The adapter's own open can queue behind a waiting claim open, and `close()` then waits — `low`, rejected: it needs a pre-1.7 tab holding version 1 while a re-claim runs under a mounted prototype; the queued write completes when that tab lets go, so `close()` waits, not forever.
- The new blocked-retry steps prove little — `low`, rejected: the check that "Opening the project…" is gone after 500 ms fails on the old code, which shows it until the holder lets go; the unit test proves no second open is made.
- No check for a page name missing from `CHUNK_PATTERNS` — `low`, rejected: a missing name answers null, and the retry then asks as before (the documented fallback).
- `carries()` doc and hash — `low`, patched: the comment now says what is checked, and the hash (never sent) is no longer listed.
- One long comment line in `main.jsx` — `false`: that line is from the earlier build, not this change.
