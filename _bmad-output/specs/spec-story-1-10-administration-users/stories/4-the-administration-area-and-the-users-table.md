---
title: "Story 1.10, spec 4: The Administration area and the Users table"
type: 'feature'
created: '2026-12-03'
status: 'draft'
route: 'dispatch'
baseline_commit: 'ad15532'
story_key: '1-10-administration-users'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/wording.md'
---

> Builds to D-1 and D-2 to D-5 (display) as ruled. Needs specs 1 to 3. Owns criteria 1, 2 and 8. Takes deferred row A7 for its screens. **Draft.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** There is no Administration area; every address other than a project's shows the projects list.

**Approach:** An "Administration" menu item, an `AdministrationPage` at `/administration/users` with a left-hand list and the Users table, a page client for the read, and a standard user's page. Covers CAP-1, CAP-2.

## Boundaries & Constraints

**Always:**
- `src/main.jsx` `Signed` only: an address under `/administration` shows `AdministrationPage` (lazy) for a signed-in or ended session; `/administration` is replaced by `/administration/users`; `/administration/users/‹id›` is passed on for spec 6 (until then it shows the table). Every other address unchanged. A signed-out person at the address sees the sign-in page and then this page. `none`: unchanged.
- `AdministrationPage`: the app header with the account menu (as `ProjectsPage` draws it, with the same menu props), heading "Administration", a `nav` left-hand list with "Users" (`aria-current="page"`), the Users section. For a standard user (from `account.role`) it shows only `wording.md`'s standard-user text and link, and sends no Administration request; it follows the role on a session read (D-15 governs an open page in spec 6).
- `src/AccountMenu.jsx`: "Administration" (a link to `/administration/users`) for administrators, above "My account", current inside Administration; it follows the role as "Invite a person" does. "Invite a person" stays until spec 5.
- `src/admin/usersClient.js`: `readUsers()` (GET, no header), checking the reply against the schema (lazy zod as `projectsClient.js`), mapping `not_signed_in` and `access_changed` to `signedOut` with their own messages, `administrator_only` to `adminOnly` (brings the session read), else `refused`, `failed`, `noAnswer`.
- `UsersTable`: a `table` with caption and the seven columns, rows for accounts then Invited rows, values and chips exactly as `wording.md` (status language: label and shape, not colour alone); account rows are links to their detail address (spec 6 fills it); Invited rows are not links; the cap line when `truncated`. Read failure: `wording.md`'s text and "Try again".
- Focus moves after a reply are layout effects; axe on the page, the standard user's page and the failure state.

**Ask First:** any text not in `wording.md`; any change to `ProjectsPage` or `ProjectPage`.

**Never:** server files, `shared/`; `playwright.config.mjs`, `serve.mjs`; the whole browser suite locally.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Open | administrator chooses Administration | `/administration/users`, heading, list with Users current, table | N/A |
| Reload | reload at the address | same page | N/A |
| Columns | accounts made through the routes: two-step on; deactivated; standard member of two projects; an administrator; a live invitation with one project; a never-signed-in invitee | each value as `wording.md` (Invited chip with date; "2 projects"; "All projects"; "Never" only where none) | N/A |
| Standard user | standard user's menu; then types `/administration/users` and a detail address | no item; standard-user page, link to Projects; no request to `/api/v1/accounts` | N/A |
| Signed out | signed-out visit to the address | sign-in page; after sign-in, Administration | N/A |
| Read fails | read aborted (route intercepted) | failure text; Try again reads again | N/A |
| Deactivated self | administrator deactivated through the routes, then opens the page | session-ended dialog | N/A |
| Promoted | standard user's page at the address; promoted; re-read | Administration item appears; the page shows the table | N/A |

</frozen-after-approval>

## Code Map

- `src/main.jsx` `Signed` (380–436); `src/projects/projectAddress.js` (`replaceAddress`, `observeAddress`) for the address helpers, with a new `src/admin/administrationAddress.js`.
- `src/AccountMenu.jsx` (286–296, 112–132).
- New `src/admin/AdministrationPage.jsx`, `UsersTable.jsx`, `usersClient.js`, `administration.css`.
- Tests: new `tests/users-client.test.mjs`; new `browser-tests/administration.spec.mjs` on `signInServers(project)[1]` with `SECOND`, accounts through `accountThroughApi`, deactivation and role changes through the routes; add the file to `test-addresses.mjs` if it makes refused sign-ins.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `users-client.test.mjs` and `administration.spec.mjs`, run failing against a build of the unchanged page.
- [ ] Address, page, menu item, client, table.

**Acceptance Criteria:**
- Criterion 1: → "Open", "Reload".
- Criterion 2: → "Columns".
- Criterion 8: → "Standard user"; the server parts by specs 1–3.

**Deliberate breakages:** the menu item shown to a standard user; the standard-user page sending the read; a column reading the wrong field.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in `chromium` and `webkit-iphone`: `administration.spec.mjs`, `account-state.spec.mjs`, `projects.spec.mjs`, `signin.spec.mjs`, alone on the machine. Tests that sign SECOND in at `/` depend on that server not holding exactly one project (story 1.9 spec 4's note).

## Done looks like

An administrator reaches Users and reads every column; a standard user cannot.
