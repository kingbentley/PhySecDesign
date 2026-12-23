---
ticket: 3
title: "Story 1.7, spec 3: The projects list page"
type: 'feature'
created: '2026-11-30'
status: 'done'
route: 'dispatch'
baseline_revision: '665b2702a248f385ac59f3555171d49f093d165a'
story_key: '1-7-projects-list-and-creating-a-project'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md'
---

> Builds to D-5, D-6, D-7, D-9, D-11 and D-12 once ruled. Needs spec 1. Built alone on the machine. Takes the rows `deferred-intake.md` routes to spec 3.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A signed-in person lands straight in the prototype; there is no list of projects and no way to create one.

**Approach:** A lazy-loaded list page (`src/projects/ProjectsPage.jsx`, `projectsClient.js`, `projects.css`) chosen in `main.jsx`'s `Signed` for every signed-in path but a project's, `/invite` and `/setup`; the landing redirect; Create project; the account menu's Projects link. Covers CAP-1, CAP-2 (page), CAP-4 (the notice).

## Boundaries & Constraints

**Always:**
- Every text from `wording.md` word for word; refusals from the reply's message.
- The list page renders `AccountMenu` and `PendingNotice` with the same props `App` passes, so My account, Invite a person, Sign out, pending input, the use ping and the session-ended dialog (over the list, inert and `aria-hidden` behind it) work as on the prototype (story 1.6's state table). A list read refused `not_signed_in` goes to `onSessionLost` (story 1.6's E1); `account_changed` shows its line by the form, then a session read (E11).
- D-5 exactly: redirect only on a signed-in load of `/` (or `/index.html`), or after a full-page sign-in at any non-project address, with `history.replaceState`; a signed-in load of `/projects` or `/projects/` never redirects, nor does "Sign-in cannot be checked"'s Try again except at `/`; a failed landing read leaves `/projects` and its Try again never redirects; any other non-project path replaced by `/projects`; anything under `/projects/` goes to the project page. The list re-reads when story 1.6's dialog returns the same account. Until spec 4, `/projects/<id>` mounts `<App>` as today (no record read).
- Project links are `<a href="/projects/<id>">`; the menu's Projects is `<a href="/projects">` (`aria-current="page"` on the list).
- The create form as D-9 (Cancel disabled while sending; a 5xx or `internal_error` treated as no answer; a late success re-reads the list); `accountId` from the session the page shows; the field imports `projectNameField` and `PROJECT_NAME_MAX` from `shared/projects.ts`, as `src/account/accountClient.js` imports `personNameField`. Each row shows "Created ‹date›". Tests find a project link by its `href`.
- Browser tests in a new `browser-tests/projects.spec.mjs`; real projects only on `signInServers(project)[1]` (D-11), created through the page or the API; that server set up only through a new shared helper module holding `signin.spec.mjs`'s second account, which `signin.spec.mjs` then imports (shown passing after the new file and alone); the file ends by asserting the first server's list is empty; counts (zero, one, two) through `page.route` on `GET /api/v1/projects`. The standard user is invited through the API as `invitation.spec.mjs` does.
- Local checks: run `npm test`, `npm run typecheck`, `npm run test:server` and `npm run build`, plus, in both projects (`chromium` and `webkit-iphone`), every browser file this spec adds or changes and every existing file `brownfield.md` names as affected by the landing change. The whole browser suite is not run locally: it runs in CI on the story's pull request (five shards per project); the build record says plainly that it was not run locally. Change an existing test only where the landing page breaks it (`brownfield.md` names those known), list each change with its reason; a title whose claim stops being true may change, old and new recorded. A test that needs the prototype on the first server opens `/projects/<fixed uuid>` with the reads answered by `page.route`.

**Ask First:** any change to `SignInPage.jsx`, `App.jsx`, `playwright.config.mjs` or `serve.mjs`; a test title change beyond those whose claim stopped being true.

**Never:** server files; the project page's record read and the claim (spec 4); `src/projectStorage.js`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Land, admin, two | sign in at `/` | `/projects`, both names, Create project, the notice; axe clean | N/A |
| Land, one (mocked) | sign in at `/`; signed-in load of `/` | `/projects/<id>`, address replaced (Back does not return to `/`) | N/A |
| List address, one (mocked) | signed-in load of `/projects` | the list, no redirect | N/A |
| Other path | signed-in load of `/somewhere` | `/projects`, the list | N/A |
| Create | name, Create | "Project created.", the row, focus on its link, `window` marker survives | N/A |
| Create, bad | empty; 121 characters | not sent; field message | field |
| Create, pending | Create pressed twice | one request; button disabled | N/A |
| Create, no answer | reply held past the timeout | the no-answer line; list re-read | N/A |
| Create, refused | reply mocked `administrator_only`; `account_changed` | the message by the form; for `account_changed` a session read follows | refusal |
| Standard user | invited, signs in | empty message, the notice, no Create project; axe clean | N/A |
| Admin, none (mocked) | empty list | "There are no projects yet." and Create project | N/A |
| Load fails | list read 500 | the failure line with Try again, which recovers | N/A |
| Session ends | list read answers `not_signed_in` after a session end | the session-ended dialog over the list | N/A |
| Menu | open the account menu | Projects link first, then My account | N/A |
| Review link | `#review=` well formed, and malformed, at `/projects` | the review page, and its error, as today | N/A |
| Duplicates | two projects named alike | two rows, each with its creation date | N/A |
| Create, 5xx | create answered 500 | the no-answer line; list re-read | N/A |
| Retry read | "Sign-in cannot be checked" at `/projects`, Try again answers signed in, one project (mocked) | the list, no redirect | N/A |
| Sign-in elsewhere | sign in at `/somewhere`, one project (mocked) | the project | N/A |
| Dialog return | list read refused, dialog sign-in as the same account | the list re-read and shown | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/main.jsx` (`Signed` 304–339, `Start`, `signedInFromPage`), `src/AccountMenu.jsx`, `src/account-menu.css`, `src/App.jsx` 652–662 (header, notice).
- `site-studio/src/account/accountClient.js` and `src/admin/postJson.js` (request helpers and outcomes to follow).
- `site-studio/browser-tests/account.spec.mjs`, `invitation.spec.mjs`, `two-step-helpers.mjs`, `test-addresses.mjs`.

## Tasks & Acceptance

**Execution:**
- [x] `browser-tests/projects.spec.mjs` (new) and a unit test of the client's outcome functions (`tests/projects-client.test.mjs`, new) — the unit test written first and seen failing (module missing); the browser file written after the page, its rules seen failing through the deliberate breakages instead (Build Record).
- [x] `src/projects/ProjectsPage.jsx`, `projectsClient.js`, `projects.css` (new), and `src/projects/projectAddress.js` (new: the list's and a project's addresses and the address replacement `Signed` follows).
- [x] `src/main.jsx` (page choice by path, redirect), `src/AccountMenu.jsx` (Projects link), with two rules in `src/account-menu.css` for the link.
- [x] The shared second-server helper (new, `browser-tests/project-test-helpers.mjs`) and `signin.spec.mjs`'s use of it; existing browser tests only as the landing page requires, each listed (Build Record).

**Acceptance Criteria** (titles recorded after the arrow, `browser-tests/projects.spec.mjs`, chromium and webkit-iphone):
- Criterion 1 → Test: "Land, admin, two: an administrator signing in at / lands on /projects listing both projects by name, with Create project and the notice (criteria 1 and 5; axe)"
- Criterion 2 (page; the store part is spec 1's) → Test: "Create: a name and Create show Project created., the new row, and focus on its link, without reloading the page (criterion 2; axe)"; with "Create, pending: …", "Create, no answer: …" and "Create, 5xx: …" for D-9
- Criterion 5 → Test: "Land, admin, two: …" (an administrator) and "Standard user: an invited standard user signing in sees the empty message and the notice, with no Create project (criteria 5, 9 and 12; axe)"; also "Admin, none (mocked): …" and "Load fails: …"
- Criterion 7 → Test: "Land, one (mocked): signing in at / and a signed-in load of / open the one project, the address replaced so Back does not return to / (criterion 7)"; "Sign-in elsewhere: …"; "Other path: …" (zero and two at /); "List address, one (mocked): …" and "Retry read: …" (no redirect)
- Criterion 9 (page; the refusal is spec 1's) → Test: "Standard user: …"; "Create, refused: administrator_only and account_changed are shown by the form; account_changed then reads the session (criterion 9, E11)"
- Criterion 12 → Test: "Standard user: …"; "Admin, none (mocked): There are no projects yet., Create project and the notice (D-7, criterion 12; axe)"
- Supporting 11: the field refuses empty and 121 characters → Test: "Create, bad: an empty name and one of 121 characters are refused by the field and not sent (supporting 11; axe)"
- axe on the list, the form, the empty states and the failure → Tests: "Land, admin, two" (the list), "Create" (the form and the list after it), "Create, bad" (the form with its field message), "Admin, none (mocked)" and "Standard user" (the two empty states), "Load fails" (the failure), "Menu" (the menu), "Session ends, Dialog return" (the dialog over the list)

**Deliberate breakages** (each seen failing): redirect on `/projects`; `pushState` instead of `replaceState`; Create shown to a standard user; the list not re-read after create; the notice removed.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, then, after `npm run build`, `npx playwright test --config browser-tests/playwright.config.mjs` with `projects.spec.mjs`, `signin.spec.mjs` (alone too), every other file this spec changes and every file `brownfield.md` names as affected by the landing change, in both projects. Not `npm run test:browser`: the whole suite runs in CI on the pull request, and the build record says it was not run locally.

## Done looks like

Criteria 1, 2, 5, 7, 9 and 12 proven in both projects with axe; the targeted browser files pass in both projects; every changed existing test listed; the record states that the whole suite was not run locally.

## Build Record

Built 2026-11-30 on the worktree branch `claude/story-1-7-spec-3-690382` (cut from `story/1.7` at the baseline commit, with spec 1 and without spec 2). Implemented directly in this session, not by a `bmad-build` implementation subagent (a deviation from step 3's dispatch); review fixes applied here too.

- **Decisions within the spec (no frozen-block change):**
  - `src/projects/projectAddress.js` (new) holds the list's and a project's addresses and `replaceAddress` (`history.replaceState` plus an event `Signed` follows with `useSyncExternalStore`), so the redirect shows the project page without a reload.
  - The landing (D-5) is a mark on the applied session: set on a signed-in load of / or /index.html, on the full page's sign-in at any address that is not a project's, and on "Sign-in cannot be checked"'s Try again only at / or /index.html (`onRetry` now has its own callback). The list's first read uses it and then drops it (`onLandingUsed`, review B1/E1). Not on a landing, any address other than /projects is replaced by /projects as the page opens.
  - Time limits: the list read 10 s (as My account's read), the create 15 s (as a name change). A create past its limit shows the no-answer line, re-reads the list and keeps the request (no abort signal); a success that arrives later re-reads the list.
  - Refusals show the reply's own message, or the code's from `REFUSALS` when the reply carries none. A 5xx (other than `updating`), `internal_error`, a reply with no known code, or an undeclared success counts as no answer. `invalid_input` naming `name` shows the reply's message by the field (`wording.md`).
  - The field's check uses `projectNameField`. A name longer than 120 characters is refused with "Use at most 120 characters."; any other refusal (an empty name, or one with nothing visible) shows "Enter a project name." (`wording.md` gives only these two).
  - Whether Create project shows comes from the last list read that answered (`canCreate`), so a later failed read does not take a form in use away (review E4). A create whose re-read fails shows the project from the reply, dated by the browser's clock until the next read (the reply carries no creation time).
  - The header reuses the prototype's `.app-header` and `.brand` (brand and account menu only, D-8); `body.projects-open` lifts the prototype's 860 px minimum width.
  - `src/account-menu.css` gained two rules for the Projects link (no underline; marked when current); the Code Map names that file.
  - `browser-tests/project-test-helpers.mjs` (new) holds the second server's administrator and set-up (moved from `signin.spec.mjs`), and also the fixed prototype project (`PROTOTYPE_PATH`, `answerPrototypeProject`), which four existing files now use. It already answers `GET /api/v1/project`, so those tests are ready for spec 4's record read.
- **Test order:** `tests/projects-client.test.mjs` was written before the client and seen failing (module missing). `projects.spec.mjs` was written after the page. Its rules were seen failing through the deliberate breakages: each was made, built, run in Chromium, seen failing and reverted.

| Breakage | Failing test (chromium) |
|---|---|
| Redirect on /projects (the first read at /projects taken as a landing) | "List address, one (mocked): …" (the list's link not found: the page went to the project) |
| `pushState` instead of `replaceState` | "Land, one (mocked): …" (Back returned to /projects instead of the page before) |
| Create shown to a standard user | "Standard user: …" (Create project count 1, expected 0) |
| The list not re-read after create | "Create: a name and Create show …" (the new row not found) |
| The notice removed | "Admin, none (mocked): …" (the note not found). A first attempt with a `hidden` attribute did not hide it (the notice's `display:flex` wins) and passed; the breakage was redone by removing the element |

- **Existing tests changed** (only where the landing page broke them):
  - `invitation.spec.mjs`, "accepting with an edited name opens the app as that standard user, with no Invite a person; the used link then no longer works": the URL assertion `/` → `/projects`. Title unchanged.
  - `two-step.spec.mjs`: the URL assertion `/` → `/projects` in four tests. Three titles whose claim stopped being true changed:
    - "Offer, Skip: accepting an invitation with two-step available shows Protect your account with both buttons, and Skip for now opens the app at / (axe: the offer)" → "… opens the app at /projects (axe: the offer)"
    - "Offer, no key: with the state read answering no_key (mocked), accepting opens the app at / with no offer" → "… opens the app at /projects with no offer"
    - "Offer, no key: with the state read failing, accepting opens the app at / with no offer (finding 14)" → "… opens the app at /projects with no offer (finding 14)"
    - The fourth, "Set up from the offer, Visibility (offer): … Continue to Site Survey Design opens the app, and My account shows On", changed its URL only; its title is unchanged, as the list is the app's page.
  - `signin.spec.mjs`: `SECOND` and the second server's set-up now come from the helper (two calls). "signing in opens the app with an account menu holding the name and Sign out" and "restoring a named revision leaves the account menu showing the name (V-13)" drive the prototype, so they sign in at `PROTOTYPE_PATH` with the record read answered; `signIn` takes an address. Titles unchanged.
  - `pending-input.spec.mjs`, "Header stacking: …", opens the prototype's Export, so it now opens `PROTOTYPE_PATH`; `openApp` takes an address. Title unchanged.
  - `session-in-place.spec.mjs`, "Over the app's own pop-up: …", opens Review design, so it now signs in at `PROTOTYPE_PATH`; `signIn` takes an address. Title unchanged. This file is not named by `brownfield.md`; the search below found it.
- **Search for other dependencies on the landing:** I searched the browser files for URL assertions on /, the prototype's selectors (`.studio-label`, `.app-header`, `.breadcrumb`) and its controls (Revisions, Manage, Export, Review design, Project & layers). It found the five files above, all changed. Not run, and not changed:
  - `setup.spec.mjs` asserts only the link `href="/"` and the sign-in page.
  - `account.spec.mjs`, `second-step.spec.mjs` and `session-use.spec.mjs` use only the account menu, My account and the sign-in pages after signing in. They run in CI with the whole suite.
- **Checks on the final tree:**
  - `npm run typecheck`: clean.
  - `npm test`: 435 passed, 0 failed.
  - `npm run test:server`: 48 files, 788 tests passed.
  - `npm run build`: passed.
  - Browser, after the build, run from this worktree's path (no short path was needed): the six files `invitation`, `pending-input`, `projects`, `session-in-place`, `signin` and `two-step` together passed 158 tests in each of `chromium` and `webkit-iphone` (29, 21, 22, 47, 21 and 18 per file).
  - `signin.spec.mjs` passed 21 tests in each project, both after `projects.spec.mjs` in that run and alone.
- **Unsteady:** two tests in `session-in-place.spec.mjs`, "Another account, refused: …" and "Wrong account: Save name answered account_changed …". Each reloads the page as another account, which now lands on the list page. In Chromium they failed 3 times in 10 runs:
  - Both failed in the first six-file run, on the build before the review fixes.
  - "Another account" failed once in a 3× repeat of the two (1 in 6).
  - Both passed in the final run.

  Each time, the reloaded page's request for the list page's CSS chunk failed with `net::ERR_TOO_MANY_RETRIES`. Vite's preload rejected, and the lazy page's boundary showed "The projects page could not be loaded" with Reload. Not seen in WebKit. Not fixed; raised for the orchestrator below.
- **Not run:**
  - The whole browser suite (it runs in CI on the story's pull request, five shards per project).
  - The four browser files named above.
  - `npm run test:sites` and `npm run smoke:selfhost`.
  - No Wrangler or Cloudflare call was made. `sprint-status.yaml` was not synced (spec builds leave it to the orchestrator).
- **For the orchestrator:**
  - The chunk failure above. Options:
    - (a) Retry the list page's lazy import once, as `loadSignIn` does for the sign-in page's chunk (a fresh request with a query added).
    - (b) Leave it as the local runtime under load, and watch the CI shards.
    - (c) Put the list page in the main bundle.

    Recommended: (a). It is a few lines in `main.jsx`, and the list now loads after every sign-in and after a reload as another account.
  - Spec 4 inherits `answerPrototypeProject` (record reads at `PROTOTYPE_PATH` and at the mocked one-project id) and the deferred V3 check (the menu link at a project's address).
  - The landing mark lives on the session object in `Start`. It is dropped once the list has read; spec 4's claim (D-4) runs before the project page.

- **Chunk retry (second commit, 2026-11-30):** the orchestrator ruled option (a) for the unsteady result above: "Retry the list page's lazy import once, the same way `loadSignIn` does for the sign-in page (Claude, accepted on Kevin's instruction, 2026-11-30)".
  - `main.jsx` imports the list page through `importProjectsPage` and, if that fails, makes one retry (`retryProjectsPage`). The retry first asks again for each of the page's stylesheets, with a query added; Vite's preload asks for a stylesheet only once per document, so a failed one would otherwise stay missing. Then it asks again for the code. If that fails too, because the browser keeps a failed module as failed, it asks for the code with a query added, as `loadSignIn` does.
  - A second failure shows the existing load failure ("The projects page could not be loaded", with Reload).
  - The address lookup is now shared: `chunkAddress(importer, name)`, which `loadSignIn` uses unchanged through `signInChunkAddress`. `SignInPage.jsx` is not changed.
  - The first version only removed the stylesheet links before asking again. Because of Vite's once-per-document preload, it showed the page unstyled when the code had failed. The new test caught this ("js: styled"), and the retry was rewritten to reload the stylesheets itself.
  - New test, `projects.spec.mjs` "Chunk retry: the list page's code or stylesheet failing once to load is asked for again, and the list shows, styled (orchestrator ruling of 2026-11-30)": first the code request and then the stylesheet request fail once each. The list must still show, with the notice's border colour from `projects.css`, and with no load failure. It passed in `chromium` and `webkit-iphone`.
  - Deliberate breakage, the retry removed: the test failed in Chromium, with "The projects page could not be loaded" on the page.
  - The breakage also showed that `projectsHeading` matched that failure heading, because a role name matches any part of the text. It now matches "Projects" exactly.
  - Counts after the change:
    - `session-in-place.spec.mjs` "Another account, refused: …" and "Wrong account: Save name …": 5 runs each in Chromium, 10 of 10 passed. Traces are kept only on failure, so these runs do not show whether any chunk request failed and was retried.
    - `projects.spec.mjs`: 23 passed in each project.
    - `npm run typecheck`: clean.
    - `npm test`: 435 passed.
    - `npm run build`: passed.
    - Not rerun for this commit: `npm run test:server` (no server file changed) and the other five browser files.
  - The four failures were counted over different numbers of runs, so the rates are not directly comparable: 3 in 10 before the change, none in 10 after.
  - Nothing stays open, so `deferred-work.md` gets no line for this.

## Review Triage Log

Three layers, each a fresh subagent on `opus` (each reported Claude Opus 5.5, `claude-opus-5-5`) at medium effort (the session default; no effort override), launched together on one diff snapshot (112 kB): Blind Hunter (16 findings), Edge Case Hunter (6), Verification Gap (3 gaps, 1 other finding). One round. There was no implementation subagent to re-engage (the build was done in this session), so the accepted patches were applied here.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | blind | The landing mark stays on the session, so the list mounted again later in the page (after a reviewer link and Back) is a landing again and may jump to the one project | low | Patch (with E1): `ProjectsPage` calls `onLandingUsed` after its first read; `Start` drops `landing` from the session |
| B2 | blind | A list re-read after a create that answers `not_signed_in` takes the reply-fallback branch and never calls `onSessionLost` | medium | Patch (with E3, V-other): the fallback is skipped for `signedOut`, which goes to E1 |
| B3 | blind | A create refused `not_signed_in` shows nothing when `onSessionLost` resolves null | false | Null means the page moved to the dialog, the sign-in page or a reload (story 1.6's E1), as My account does; the new test "Create, session ended" shows the dialog |
| B4 | blind | After `administrator_only` the Create form stays | low | Rejected: no role change exists in this build; the refusal's message is shown; a fix adds behaviour for a case not met in use |
| B5 | blind | The reply-fallback row's creation date is the browser's clock | low | Rejected: the create's reply (spec 1's `projectCreateReply`) carries no `createdAt`; the row appears only when the re-read failed and is replaced at the next read |
| B6 | blind | A Try again that fails again drops focus to the body | low | Patch (with E2): focus goes to the new Try again |
| B7 | blind | In serial mode a failure skips the last test, the first server's empty-list check | low | Rejected: a run with a failure is red already; the check runs on every green run |
| B8 | blind | `setUpSecondServer` races when two files run at once | false | `playwright.config.mjs` has `workers: 1` and `fullyParallel: false` |
| B9 | blind | `answerRecord` duplicates `answerPrototypeProject` | low | Patch: the helper takes the project; `projects.spec.mjs` uses it |
| B10 | blind | The spec's build record is missing; criterion 8 has no row | false | The record is written at the end of the build (below); criterion 8 is spec 4's (`acceptance-trace.md`), the menu link here supporting |
| B11 | blind | No test of the header's stacking or the pending notice on the list | false | `pending-input.spec.mjs` opens at / and so runs its notice, Review and Discard tests on the list page; the stacking rule (`.app-header:has(.account-panel)`) is the prototype's, for its map cards, which the list has none of |
| B12 | blind | Untested: a full-page sign-in at /projects with one project; Try again at /index.html; 320 px | low | Patch for the first (the "Sign-in elsewhere" test now also signs in at /projects); the other two rejected (/index.html is the same rule as / and is covered by "Land, one"; phone width is covered by the iPhone profile) |
| B13 | blind | The page's comment and `Signed`'s disagree about /invite and /setup | false | Both hold: `Start` routes /setup and /invite before `Signed` |
| B14 | blind | A create whose header or rules chunk failed to load is told "may have been created" though nothing was sent | low | Rejected: "may" is true of it; telling the two apart adds an outcome for a chunk failure not met in use |
| B15 | blind | A refused non-empty name (control or only invisible characters) is told "Enter a project name." | low | Rejected: `wording.md` gives only two field messages and forbids others; for a name with nothing visible it is apt |
| B16 | blind | The list's header lacks the prototype's "Site Survey Design" label | false | D-8 gives the header the brand and the account menu; `wording.md` adds no other text |
| E1 | edge | As B1 | low | Patch with B1 |
| E2 | edge | As B6 | low | Patch with B6 |
| E3 | edge | As B2 | medium | Patch with B2 |
| E4 | edge | A list read that fails while a create is in flight unmounts the form (Create shown only from a loaded list), dropping the create's result | low | Patch: `canCreate` is kept from the last read that answered, so the form stays |
| E5 | edge | As B15 | low | Rejected with B15 |
| E6 | edge | A focus target whose link never appears stays pending | low | Rejected: it can only be the created project's, which the next successful read draws; focusing it then is harmless, and clearing earlier would break focus as the link appears |
| V1 | gap | No test of a create refused `not_signed_in` | gap | Patch: "Create, session ended: …" |
| V2 | gap | No test of the reply fallback when the re-read fails | gap | Patch: "Create, list read fails: …" |
| V3 | gap | Nothing checks the menu's Projects link is not current outside the list | gap | Defer to spec 4, which owns criterion 8's test from a project page (dated entry in `deferred-work.md`) |
| V4 | gap (other) | As B2 | medium | Patch with B2 |
