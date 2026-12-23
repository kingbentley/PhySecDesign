---
ticket: 4
title: "Story 1.10, spec 4: The Administration area and the Users table"
type: 'feature'
created: '2026-12-03'
status: 'done'
route: 'dispatch'
baseline_revision: 'ad15532'
story_key: '1-10-administration-users'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-10-administration-users/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/deferred-intake.md'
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
- [x] Tests first: the unit files and `administration.spec.mjs`, run failing against a build of the unchanged page.
- [x] Address, page, latch, menu item, client, table.

**Acceptance Criteria:**
- Criterion 1: → "Open", "Reload; odd address". Criterion 2: → "Columns". Criterion 8: → "Standard user", "Demoted, page open" (server parts by specs 1–3).

**Deliberate breakages:** the menu item for a standard user; the standard-user page sending the read; a column reading the wrong field; the latch removed.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in `chromium` and `webkit-iphone`, alone on the machine: `administration.spec.mjs`, `account-state.spec.mjs`, `projects.spec.mjs`, `signin.spec.mjs`. Tests that sign SECOND in at `/` depend on that server not holding exactly one project.

## Done looks like

An administrator reaches Users and reads every column; a standard user cannot.

## Build Record

Built 2026-12-03 on the worktree branch `claude/story-1-10-spec-4`, cut from `story/1.10` at `10f0493831d1c165d4e088ee64f739c746e8e571` (specs 1 to 3). The `baseline_commit` in the frontmatter is left as written (`ad15532`, the story's code baseline); the review diff was taken from `10f0493`, so the reviewers read only this spec's changes. The orchestrator froze the spec with the rulings, so it was taken as approved and step 2's checkpoint was not held. As in specs 1 to 3, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced (spec builds do not change it). BMAD is not installed in the worktree, so `bmad-build` was rendered with the main checkout as its project root and every output was written in the worktree.

- **What was built.**
  - `src/admin/administrationAddress.js` (no imports): `ADMINISTRATION_PATH`, `USERS_PATH`, `isAdministrationPath`, `administrationView` (`users`; `detail` with the one segment decoded once; `replace` for every other address under `/administration`, an empty, multi-segment or undecodable id included) and `userPath`.
  - `src/admin/usersClient.js`: `readUsers()` (GET `/api/v1/accounts`, `accept` only, no app header, 10 s deadline, shared/accounts.ts's `accountsReply` loaded lazily); `usersOutcome` maps `users`, `signedOut` (`not_signed_in`, `access_changed`, each with its message), `adminOnly`, `accountChanged`, `refused` (other known codes), `failed` (bad reply, 5xx, `internal_error`, `updating`, unknown code) and `noAnswer`; `wording.md`'s page text and the cell wording (`roleText`, `twoStepText`, `projectsText`, `invitedText`, `lastSignInText`; dates in en-GB in the viewer's time zone, as My account's session list).
  - `src/admin/UsersTable.jsx`: caption, seven column headers, account rows in the reply's order (the name a row header linking to `userPath(id)`), then Invited rows (not links; Off, Never, D-5's projects); the role a text chip, the state a chip with a label and an icon; the cap line per truncated list; the failure text with Try again. The table scrolls sideways in its own focusable region named by the caption.
  - `src/admin/AdministrationPage.jsx`, `administration.css`: the app header with the account menu (the projects list's props, plus `administrationCurrent`) and the pending-input notice; "Administration", a `nav` with "Users" (`aria-current="page"`), the Users section. The latch (D-17) is state set at mount from `account.role`, raised on a promotion, never lowered; mounted for a standard user, only the standard-user text and "Go to Projects", and no request. An odd address is replaced in a layout effect before anything is read. `adminOnly` shows the standard-user text in place of the table and reads the session; `accountChanged` reads the session; `signedOut` goes through `onSessionLost`; the rest show the failure text. Focus after Try again (a layout effect): the Users heading, or the new Try again. The table is read again when the session-ended dialog closes as the same account, and when the role rises again after an `administrator_only` read.
  - `src/AccountMenu.jsx`: "Administration" (a link to `/administration/users`, icon `ShieldCheck`) for administrators between Projects and My account, `aria-current="page"` inside Administration; the focus return when a role item disappears is shared by Administration and Invite a person (`useRoleItemRef`). Invite a person stays until spec 5.
  - `src/main.jsx`: `Signed` shows `AdministrationPage` (lazy, keyed by account and address) for a signed-in or ended session at any address under `/administration`.
- **Beyond the spec's file list.**
  - `src/main.jsx` outside `Signed`: the `isAdministrationPath` import, the lazy declaration with the projects pages' one retry, and its `CHUNK_PATTERNS` entry, which a lazily loaded page needs at module level.
  - `browser-tests/projects.spec.mjs` "Menu": it pinned an administrator's menu as Projects then My account; D-1 puts Administration between them, so it now expects Projects, Administration, My account (title updated). No other assertion changed.
  - `test-addresses.mjs` unchanged: `administration.spec.mjs` makes no refused sign-in.
- **Tests first.** The two unit files failed to load (modules missing), and `administration.spec.mjs` (10 tests then) failed 10 of 10 in `chromium` against a build of the unchanged page, each at a page assertion after its accounts, invitations and memberships were made through the routes. After the code, the 23 unit tests passed and the 10 browser tests passed in both projects. The review added 3 browser tests (13).
- **Deliberate breakages.** A script made each one alone, rebuilt, ran the matching tests of `administration.spec.mjs` in `chromium`, and restored the file (checked by hash).

| Breakage | Seen failing |
|---|---|
| The Administration menu item shown for a standard user | Standard user; Demoted, page open |
| The standard user's page sending the Users read | Standard user; Demoted, page open |
| The Two-step column reading `active` instead of `twoStep` | Columns |
| The latch removed (`asAdministrator` = the current role) | Demoted, page open |

- **Matrix.** Open → "Open"; Reload; odd address → "Open" (reload), "Odd address"; Columns → "Columns", "Columns, edge" (Never for an account with no sign-in, and the cap lines, by an altered reply); Standard user → "Standard user"; Signed out → "Signed out"; Read fails → "Read fails"; Demoted, page open → "Demoted, page open"; Promoted → "Promoted"; Deactivated self → "Deactivated self". Each ran and passed in both projects.
- **Checks after the review fixes, each run alone (targeted local checks; the whole browser suite runs in CI on the story's pull request):**
  - `npm run typecheck`: clean.
  - `npm test`: 519 passed, 0 failed (496 before; +23 in the two new files). The source sweep passes with no new `ALLOWED` entry (D-22).
  - `npm run test:server`: 63 files, 1,058 tests passed (unchanged).
  - `npm run build`: passed.
  - `administration.spec.mjs`, `account-state.spec.mjs`, `projects.spec.mjs`, `signin.spec.mjs`: `chromium` 72 passed (7.1 min), `webkit-iphone` 72 passed (5.6 min). The first run of the set, before the `projects.spec.mjs` change, failed that file's "Menu" test in both projects (the menu order), and the 16 tests after it in that serial file did not run.
- **Not run:** the rest of the browser suite (it runs in CI), `npm run test:sites`, `npm run smoke:selfhost`. No Wrangler, Cloudflare, GitHub or Jira call was made. `npm ci --ignore-scripts` installed `node_modules` from the lockfile; no dependency changed.
- **Leftover notes for the orchestrator:**
  1. The page sets no `document.title`, so the tab keeps the title it had (the projects list's, after the menu's link). `wording.md` has no title text, so none was invented (Ask First).
  2. The standard user's page has no heading: the frozen intent says it shows only the text and its link. axe reports no serious or critical violation; a heading would need wording or a ruling.
  3. While the Users read runs, nothing is shown (there is no loading text in `wording.md`); after Try again, focus is on the page body until the reply, then moves (as the projects list's Try again does).
  4. A `refused` read (for example `origin_refused`, which the page's own GET cannot meet) shows the failure text, not the refusal's message, as the frozen intent says.
  5. The page's state keeps each account's full read entry, keyed by `id`; `activeAdministrators` is kept for spec 6 (D-19). Specs 6 and 7 must merge a change route's bare entry into the row, or read again.

## Review Triage Log

Three review layers ran, each a fresh subagent on the model `opus` at **medium** effort (Kevin's instruction): Blind Hunter (12 findings), Edge Case Hunter (5), Verification Gap (3 gap findings, no others). One round; the patches were applied in this session.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1, E4 | Blind, Edge | A `refused` read shows the connection text, dropping the refusal's message | low | rejected: the frozen intent gives the failure `wording.md`'s text; the page's GET, which has no input, cannot meet `origin_refused` or `invalid_input`. Leftover note 4 |
| B2, E1 | Blind, Edge | Promoted again after an `administrator_only` read, the page stays on the standard-user text | medium | patch: the table is read again when the role rises while the view is `adminOnly`; tested ("Demoted, then Try again") |
| B3 | Blind | `account_changed` shows the connection text | low | rejected: the read binds no account, so the gate never answers it `account_changed`; the session read the spec asks for runs |
| B4 | Blind | No `document.title` | low | rejected as a patch: it needs text not in `wording.md` (Ask First). Leftover note 1 |
| B5 | Blind | The standard user's page has no heading | low | rejected: the frozen intent says only the text and link; axe passes. Leftover note 2 |
| B6, E3 | Blind, Edge | No loading text; focus on the body while Try again's read runs | low | rejected: there is no loading wording; focus moves when the reply comes, as on the projects list. Leftover note 3 |
| B7 | Blind | "2000 projects" is not formatted like the cap lines | low | patch: `toLocaleString('en-GB')`; the unit test now expects "2,000 projects" |
| B8 | Blind | The account order is not tested | false | the page keeps the reply's order (the intent's "sorted as the reply"); spec 1's server tests test the order |
| B9 | Blind | The phone layout is untested | low | patch: "Open" asserts no sideways scroll of the page, in both projects (webkit-iphone is a phone) |
| B10 | Blind | The `ended` re-read, no answer, `accountChanged` and `refused` are untested at page level | low | covered by V1's and V2's tests; the rest are the client's mappings, unit-tested |
| B11 | Blind | `activeAdministrators` is stored but unused | false | kept for spec 6's last-administrator controls (D-19); leftover note 5 |
| B12 | Blind | The `adminOnly` view keeps the Administration layout | false | the intent says "the standard-user text in place of the table" |
| E2 | Edge | `onSessionLost` rejecting would leave the section loading | false | `sessionLost` in `main.jsx` resolves to a line or null; the projects list relies on the same |
| E5 | Edge | An empty name gives an empty link | false | every writer of a name uses `personNameField`, at least one character |
| V1 | Verification | `administrator_only` and `account_changed` at page level never run | gap | patch: "Demoted, then Try again" (the standard-user text in the Users section, the session read, the menu losing Administration, then a promotion reading the table) |
| V2 | Verification | The same-account sign-in re-read never runs | gap | patch: "Signed in again" (sign out everywhere through the routes, Try again, the dialog's sign-in, the table read again) |
| V3 | Verification | The Administration chunk's retry is untested | gap | patch: "Chunk retry" for the page's JS and CSS, styled |
