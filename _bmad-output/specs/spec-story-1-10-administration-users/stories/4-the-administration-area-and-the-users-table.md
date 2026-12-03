---
title: "Story 1.10, spec 4: The Administration area and the Users table"
type: 'feature'
created: '2026-12-03'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: 'ad15532'
story_key: '1-10-administration-users'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/deferred-intake.md'
---

> Builds to D-1, D-2 to D-5 (display), D-17 (the latch), D-18 (the read's outcomes) and D-20 (rows) as ruled on 2026-12-03. Needs specs 1 to 3. Owns criteria 1, 2 and 8. Takes deferred row A7 for its screens. **Built on Kevin's ruling of 2026-12-03 (option (a)) D-17** (the latch; rows marked ‡).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** There is no Administration area; every address other than a project's shows the projects list.

**Approach:** An "Administration" menu item, an `AdministrationPage` at `/administration/users` with a left-hand list and the Users table, a page client for the reads, and the standard user's page. Covers CAP-1, CAP-2.

## Boundaries & Constraints

**Always:**
- `src/main.jsx` `Signed` only: an address under `/administration` shows `AdministrationPage` (lazy) for a signed-in or ended session. `src/admin/administrationAddress.js` parses it: `/administration/users` the table; `/administration/users/‹id›` (decoded once) a detail, passed on for spec 6 (until then the table); any other address under `/administration`, an empty or multi-segment id included, replaced by `/administration/users`. Other addresses unchanged; signed out, the sign-in page then this page; `none` unchanged.
- `AdministrationPage`: the app header with the account menu (as `ProjectsPage` draws it, same props), "Administration", a `nav` with "Users" (`aria-current="page"`), the Users section. ‡ It decides administrator or not when it mounts (from `account.role`) and keeps that decision while mounted (D-17's latch); a promotion seen on a session read shows the table at once; a role drop leaves the page as it is; a move to another Administration address remounts it. Mounted for a standard user it shows only `wording.md`'s standard-user text and link and sends no Administration request.
- `src/AccountMenu.jsx`: "Administration" (a link) for administrators, above "My account", current inside Administration, following the role; the focus return of 117–132 covers it. "Invite a person" stays until spec 5.
- `src/admin/usersClient.js` `readUsers()` (GET, no header), schema-checked (lazy zod, as `projectsClient.js`): `not_signed_in`, `access_changed` → `signedOut` with their messages; `administrator_only` → `adminOnly` (the standard-user text in place of the table, and the session read); `account_changed` → the session read; else `refused`, `failed`, `noAnswer`.
- `UsersTable`: a `table` with `wording.md`'s caption and seven columns, account rows (sorted as the reply) then Invited rows; values and chips as `wording.md` and D-20 (label and shape, not colour alone); account names link to their detail address; Invited rows are not links; the cap line per truncated list; on failure `wording.md`'s text and "Try again".
- Focus moves after a reply are layout effects; axe on the table, the standard-user page and the failure state.

**Ask First:** any text not in `wording.md`; any change to `ProjectsPage` or `ProjectPage`.

**Never:** server files, `shared/`; `playwright.config.mjs`, `serve.mjs`; the whole browser suite locally.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Open | administrator chooses Administration | `/administration/users`, heading, list with Users current, table | N/A |
| Reload; odd address | reload; `/administration`, `/administration/x`, `/administration/users/` | same page; each replaced by `/administration/users` | N/A |
| Columns | accounts made through the routes: two-step on; deactivated; standard member of two projects; an administrator; live invitations, standard with one project and administrator | each cell as `wording.md` (Invited chip with date; "2 projects"; "All projects" for both administrators; "Never" for invitees and anyone not yet signed in) | N/A |
| Standard user | standard user's menu; then `/administration/users` and a detail address | no item; standard-user page with the link; no request to `/api/v1/accounts*` | N/A |
| Signed out | signed-out visit | sign-in page; after sign-in, Administration | N/A |
| Read fails | read aborted (route intercepted) | failure text; Try again reads again | N/A |
| ‡ Demoted, page open | B on the table; demoted through the routes; re-read | page stays; menu loses Administration; then Back/a detail address shows the standard-user page | N/A |
| Promoted | standard user at the address; promoted; re-read | menu gains Administration; the page shows the table | N/A |
| Deactivated self | administrator deactivated through the routes, then Try again | session-ended dialog | N/A |

</frozen-after-approval>

## Code Map

- `src/main.jsx` `Signed` (380–436); `src/projects/projectAddress.js` (`replaceAddress`, `observeAddress`); new `src/admin/administrationAddress.js`.
- `src/AccountMenu.jsx` (112–132, 286–296).
- New `src/admin/AdministrationPage.jsx`, `UsersTable.jsx`, `usersClient.js`, `administration.css`.
- Tests: new `tests/users-client.test.mjs`, `tests/administration-address.test.mjs`; new `browser-tests/administration.spec.mjs` on `signInServers(project)[1]` with `SECOND`, accounts through `accountThroughApi`, role and state changes through the routes; `test-addresses.mjs` if it makes refused sign-ins.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: the unit files and `administration.spec.mjs`, run failing against a build of the unchanged page.
- [ ] Address, page, latch, menu item, client, table.

**Acceptance Criteria:**
- Criterion 1: → "Open", "Reload; odd address". Criterion 2: → "Columns". Criterion 8: → "Standard user", "Demoted, page open" (server parts by specs 1–3).

**Deliberate breakages:** the menu item for a standard user; the standard-user page sending the read; a column reading the wrong field; the latch removed.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in `chromium` and `webkit-iphone`, alone on the machine: `administration.spec.mjs`, `account-state.spec.mjs`, `projects.spec.mjs`, `signin.spec.mjs`. Tests that sign SECOND in at `/` depend on that server not holding exactly one project.

## Done looks like

An administrator reaches Users and reads every column; a standard user cannot.
