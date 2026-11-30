---
title: "Story 1.7, spec 3: The projects list page"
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
  - '{project-root}/_bmad-output/planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md'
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
- [ ] `browser-tests/projects.spec.mjs` (new) and a unit test of the client's outcome functions (`tests/projects-client.test.mjs`, new) — written first and seen failing.
- [ ] `src/projects/ProjectsPage.jsx`, `projectsClient.js`, `projects.css` (new).
- [ ] `src/main.jsx` (page choice by path, redirect), `src/AccountMenu.jsx` (Projects link).
- [ ] The shared second-server helper (new) and `signin.spec.mjs`'s use of it; existing browser tests only as the landing page requires, each listed.

**Acceptance Criteria** (titles recorded after the arrow, `browser-tests/projects.spec.mjs`, chromium and webkit-iphone):
- Criterion 1 → Test:
- Criterion 2 (page; the store part is spec 1's) → Test:
- Criterion 5 → Test:
- Criterion 7 → Test:
- Criterion 9 (page; the refusal is spec 1's) → Test:
- Criterion 12 → Test:
- Supporting 11: the field refuses empty and 121 characters → Test:
- axe on the list, the form, the empty states and the failure → Tests:

**Deliberate breakages** (each seen failing): redirect on `/projects`; `pushState` instead of `replaceState`; Create shown to a standard user; the list not re-read after create; the notice removed.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, then, after `npm run build`, `npx playwright test --config browser-tests/playwright.config.mjs` with `projects.spec.mjs`, `signin.spec.mjs` (alone too), every other file this spec changes and every file `brownfield.md` names as affected by the landing change, in both projects. Not `npm run test:browser`: the whole suite runs in CI on the pull request, and the build record says it was not run locally.

## Done looks like

Criteria 1, 2, 5, 7, 9 and 12 proven in both projects with axe; the targeted browser files pass in both projects; every changed existing test listed; the record states that the whole suite was not run locally.
