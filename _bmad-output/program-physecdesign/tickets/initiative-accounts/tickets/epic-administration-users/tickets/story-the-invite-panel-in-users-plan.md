---
ticket: 5
title: "Story 1.10, spec 5: The invite panel in Users"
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

> Builds to D-6, D-8, D-9, D-17 (the panel) and D-18 (the panel's outcomes) as ruled on 2026-12-03. Needs spec 4. Owns criterion 3; supports 4, 9, 12 and 13. Takes deferred rows A2 (the panel), A6 (the panel), A7, B2 (the panel), B4. **Built on Kevin's ruling of 2026-12-03 (option (a)) D-17** (rows marked ‡).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Inviting is an account-menu action without projects; criterion 3 moves it into Users.

**Approach:** Users' "Invite a person" opens the existing `InvitePanel` with a projects section; the menu item goes; the browser files that reached the panel through the menu reach it through Users. Covers CAP-3's page part.

## Boundaries & Constraints

**Always:**
- `AdministrationPage` shows "Invite a person" above the table; it lazy-loads and opens `InvitePanel` as the menu did (same dialog name, fields, focus, Escape, Tab trap, load-failure text); focus returns to that button on close (by script).
- The projects section (`wording.md`): each project of the projects read (an administrator's list) with Not added (default), Editor, Viewer; "There are no projects yet." when none; on a failed read, `wording.md`'s line, inviting without projects still allowed. The chosen ones are sent as `projects`.
- `inviteOutcome` (every refusal keeps the fields, D-18): `invitation_account_deactivated` a field error on Email with its message, in the form story 1.4 gives `invitation_email_taken` (no "Not saved:" prefix: a field error on a new invitation, not a change refused underneath); `project_not_found` on `projects`: `wording.md`'s "a chosen project is gone" line, focus to the section, the projects read again; `invalid_input` on `projects`: "Not saved: " + its message (`wording.md`'s "other reasons" row); `account_changed`: the session read (D-18); ‡ `administrator_only`: "Not saved: access changed.", every field kept, nothing sent again, the session read; others as today.
- ‡ On a role drop seen by a session read, a panel with unsaved fields stays; a panel showing a just-made link closes (the demotion cancelled it), focus to Users' "Invite a person" (D-17 (a)).
- After a successful invite the Users read runs again.
- `src/AccountMenu.jsx`: the invite item, its lazy load and its role-drop effect go; the focus return stays for "Administration".
- The six browser files (`brownfield.md`) reach the panel through one helper `openInvitePanel(page)` (go to `/administration/users`, press "Invite a person"). What each test checks is unchanged, except tests of the menu item itself or of the role drop, which change to this spec's behaviour, each named in the record; `account-state.spec.mjs` "Demoted with link shown" keeps its assertions (the panel closes; the link then answers story 1.4's message).
- One browser test of the unchecked session read in the panel: `access_changed` while the session read fails shows `access_changed`'s message (row A6).

**Ask First:** any other change to an existing test's assertions; any text not in `wording.md`.

**Never:** server files, `shared/`; `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Menu | administrator opens the account menu | no "Invite a person" | N/A |
| Open | Users' Invite a person | panel, focus on Email; axe | N/A |
| Projects | P1 Editor; invite; accept as the invitee | link shown; an Invited row with "1 project"; the invitee's projects list has P1 as Editor | N/A |
| No projects; projects fail | none; the read intercepted to fail | the matching line; invite works | N/A |
| Project gone | the invite answer intercepted as `project_not_found` (field `projects`) | the line; list read again; fields kept | N/A |
| Deactivated email | a deactivated account's email | field error with its text, focus on Email | N/A |
| ‡ Demoted, sends | B's panel filled; demoted through the routes; Create invitation | "Not saved: access changed."; fields kept; one invite request; menu lacks Administration | N/A |
| ‡ Demoted, link shown | B's panel shows a link; demoted; re-read | panel closes, focus on Invite a person; the link answers story 1.4's message | N/A |
| Unchecked read | B deactivated; session read intercepted to fail; Create invitation | `access_changed`'s message | N/A |
| Escape | Escape | panel closes, focus on Invite a person | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/InvitePanel.jsx`, `src/admin/invitationClient.js` (`inviteOutcome` 54), `src/AccountMenu.jsx` (134–161, 292–306), `src/admin/AdministrationPage.jsx`, `src/projects/projectsClient.js` (list read, reused).
- Browser: new `browser-tests/users-invite.spec.mjs`; `account-state.spec.mjs`, `invitation.spec.mjs`, `session-in-place.spec.mjs`, `two-step.spec.mjs`, `pending-input.spec.mjs`, `session-use.spec.mjs`; `test-addresses.mjs`. Unit: `tests/invitation-client.test.mjs`.

## Tasks & Acceptance

**Execution:**
- [x] Tests first: `users-invite.spec.mjs` and the client tests, run failing.
- [x] Button and panel in Users, projects section, outcomes, menu item removed, helper and the six files.

**Acceptance Criteria:**
- Criterion 3: → "Menu", "Open", the six files passing. Supporting 4, 9, 12, 13: → "Projects", "Deactivated email", "Demoted, sends". A6: → "Unchecked read".

**Deliberate breakages:** the menu item left in; `projects` not sent; fields cleared on `administrator_only`; the link panel kept open on a role drop.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in both projects, alone on the machine: `users-invite.spec.mjs`, `administration.spec.mjs` and the six moved files. The whole suite runs in CI.

## Done looks like

Inviting lives in Users with projects; the menu has no invite; every moved test passes in both browsers.

## Build Record

Built 2026-12-03 on the worktree branch `claude/story-1-10-spec-5-4cb67d`, cut from `story/1.10` at `c513fafc` (specs 1 to 4). The `baseline_commit` in the frontmatter is left as written (`ad15532`, the story's code baseline); the review diff was taken from `c513faf`, so the reviewers read only this spec's changes. The orchestrator froze the spec with the rulings, so it was taken as approved. As in specs 1 to 4, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced (spec builds do not change it). BMAD is not installed in the worktree, so `bmad-build` was rendered with the main checkout as its project root and every output was written in the worktree.

- **What was built.**
  - `src/admin/invitationClient.js`: `inviteOutcome` maps `invitation_account_deactivated` to a field error on Email with its message (no prefix); `project_not_found` to `projectGone` (`wording.md`'s line); `invalid_input` naming `projects` or a `projects.…` path to `projects` ("Not saved: " + the refusal's message); `account_changed` to `accountChanged`; `administrator_only` to "Not saved: access changed.". New `INVITATION_MESSAGES` entries hold `wording.md`'s section text; `INVITATION_PROJECT_ROLES` the three choices.
  - `src/admin/invitationRules.js`: `checkInviteFields` checks against `inviteInput.pick({ email, name, role })`, without `accountId` (spec 3's note 3).
  - `src/admin/InvitePanel.jsx`: the projects section (a fieldset "Projects (optional)" described by its hint; each project a fieldset named by the project with Not added, Editor, Viewer), read with `readProjects` when the form mounts; "There are no projects yet." or the not-loaded line (inviting stays possible). The chosen projects go as `projects`, in the list's order (an empty array when none or when the list was not read). `projectGone`: the section's line, focus to the section (layout effect), the list read again, every choice kept; a failed read again keeps the list shown (review fix). `projects`: the section's line and focus. `adminOnly` and `accountChanged` bring the session read whether or not the panel is open, and show their line; every field is kept and nothing is sent again. Each invitation made calls `onInviteCreated`. A new `administrator` prop: when it drops with a link shown, the panel closes (D-17 (a)); a form with unsaved fields stays.
  - `src/admin/AdministrationPage.jsx`: "Invite a person" above the table (hidden only in the `adminOnly` view), lazy-loading the panel as the menu did, with the menu's load-failure text beside it; the use ping on opening; focus back to the button on close, by script; Users read again after an invitation. A panel whose code arrives while another modal dialog is open (`[aria-modal="true"]`: My account, the session-ended dialog) is not opened, so the last dialog chosen wins.
  - `src/AccountMenu.jsx`: the invite item, its lazy load, `INVITE_NOT_LOADED`, the `administratorNow` ref and the role-drop effect removed; the focus return now serves "Administration" alone.
  - `browser-tests/invite-helpers.mjs` (new): `openInvitePanel(page)` (goes to `/administration/users` on the page's origin unless already there, presses "Invite a person", waits for the panel), `invitePanel`, `inviteButton`, `USERS_PATH`. The six files reach the panel only through it.
- **Beyond the spec's file list.**
  - `browser-tests/invite-helpers.mjs`: the one helper had to live outside a `*.spec.mjs` file.
  - `src/admin/invitation.css` (the section's styles) and `src/admin/administration.css` (`.users-actions`, `.users-invite-error`).
  - `browser-tests/administration.spec.mjs` "Open": it pinned the menu as Projects, Administration, My account, Invite a person ("until spec 5"); now Projects, Administration, My account. No other change.
  - `src/projects/projectsClient.js` and `test-addresses.mjs` unchanged: the list read is reused as it is, and `users-invite.spec.mjs` makes no refused sign-in.
- **Tests changed to this spec's behaviour (menu item or role drop), each named.**
  - `tests/invitation-client.test.mjs`: the two assertions pinning `administrator_only`'s message as the refusal's own now expect "Not saved: access changed." (D-17); the first test's title was trimmed to `access_changed`.
  - `account-state.spec.mjs`: "Demoted, re-read" (the projects list drops Administration and Create project; on Users a panel with typed fields stays, D-17 (a)); "…focus on Administration" (was on Invite a person); "…while the invite panel's code is loading" (Users stays as opened, so the panel opens once loaded; was: not opened); "Demoted, sends" (was "Demoted, acts first: … the panel closes"; now "Not saved: access changed.", fields kept, one invite request, Administration gone); "…panel closed before the reply" (focus to Users' button; the menu checked for Administration; the Create project check, meaningless on Users, dropped); "Demoted with link shown" (same assertions, focus to Users' button, the Create project check replaced by the menu's); "Promoted" (Administration in place of Invite a person). The "Create project form" test's menu check now looks for Administration.
  - `invitation.spec.mjs`: the first test now opens from Users and returns focus there; the four menu checks used as "is an administrator" look for Administration, two titles following.
  - `two-step.spec.mjs` "of two dialogs chosen while the first is loading": Users' button, then the menu's My account.
  - `pending-input.spec.mjs` "Header stacking": the invite part moved to the end, opened from Users (whose header is the same `.app-header`), with the same assertions.
  - `session-use.spec.mjs` "Deliberate opening, the invite panel": the page opened at `/administration/users` so the helper does not load it again; the same counts.
  - `session-in-place.spec.mjs`: the two invite tests open through the helper; assertions unchanged.
- **Tests first.** The new unit tests failed (the missing export stopped the file loading); `users-invite.spec.mjs` (6 tests then) failed 6 of 6 in `chromium` against a build of the unchanged page, each at the missing Users button. After the code the unit tests passed and the browser file passed 5 of 6; the sixth failed on the test's own assertion (an empty, hidden alert is not in the accessibility tree) and was corrected to "no 'Not saved:' text in the panel". The review added 2 tests and widened one (9).
- **Deliberate breakages.** A script made each one alone, rebuilt, ran the matching test in `chromium`, restored the file (checked by hash) and rebuilt the restored code.

| Breakage | Seen failing |
|---|---|
| The menu item left in | users-invite "Menu, Open, Escape" (the menu's items) |
| `projects` not sent | users-invite "Projects" ("the chosen project is sent") |
| Fields cleared on `administrator_only` | account-state "Demoted, sends" (Email empty) |
| The link panel kept open on a role drop | account-state "Demoted with link shown" (panel still there) |

- **Matrix.** Menu, Open, Escape → users-invite "Menu, Open, Escape"; Projects → "Projects"; No projects; projects fail → "No projects; projects fail"; Project gone → "Project gone"; Deactivated email → "Deactivated email"; ‡ Demoted, sends → account-state "Demoted, sends"; ‡ Demoted, link shown → account-state "Demoted with link shown"; Unchecked read → users-invite "Unchecked read". Each ran and passed in both projects.
- **Checks after the review fixes, each run alone:**
  - `npm run typecheck`: clean. `npm test`: 526 passed (519 before; +7). `npm run test:server`: 63 files, 1,058 tests passed (unchanged). `npm run build`: passed.
  - Browser, the nine files (`users-invite`, `administration`, `projects` and the six): `webkit-iphone` 199 passed (18.7 min). `chromium` 174 passed with 1 failure and 24 not run (18.9 min): `projects.spec.mjs` "Land, one (mocked)", unchanged by this spec, failed because the sign-in page's own chunk did not load ("The sign-in page could not be loaded"), and the rest of that serial file did not run; `projects.spec.mjs` run again alone: 25 passed (2.8 min). An earlier chromium run of the nine files (before the review fixes) failed once the same way in `invitation.spec.mjs` ("The invitation page could not be loaded"); that file then passed whole (28) with `users-invite.spec.mjs` (9) after the fixes. Both are lazy chunks this spec does not touch, failing under the machine's load.
- **Not run:** the rest of the browser suite (it runs in CI), `npm run test:sites`, `npm run smoke:selfhost`. No Wrangler, Cloudflare, GitHub or Jira call was made. `npm ci --ignore-scripts` installed `node_modules` from the lockfile; no dependency changed.
- **Leftover notes for the orchestrator:**
  1. Under the latch, a demoted person can still press Users' "Invite a person"; the panel opens (also when its code arrives after the drop) and its projects read, now made as a standard user, lists only their own projects; any send is refused "Not saved: access changed.". Built as D-17's "the page and its entries stay"; the old menu instead did not open a panel whose code arrived after a role drop.
  2. A panel whose code arrives while another dialog is open is not opened (checked by `[aria-modal="true"]`). Not covered: the account menu opened (not a dialog) while the code loads, after which the panel opens over the open menu; and choosing My account while the invite's code is loading, with the invite's code arriving first, which can mount both. Both need two loads in flight at once; a shared dialog token across the menu and the page would close them.
  3. A projects read refused `not_signed_in` or `access_changed` shows only the not-loaded line; the session read comes with the next send.
  4. After an invitation, a Users read again that fails replaces the table with the failure view behind the open panel, as any failed read does.
  5. In an aborted first run, a check script of mine started the breakage script by mistake while the chromium run was going; it rebuilt `dist/` under that run. The run was stopped and discarded, the source restored and checked, and every result reported here comes from later runs on a clean build.

## Review Triage Log

Three review layers ran, each a fresh subagent on the model `opus` at **medium** effort (Kevin's instruction): Blind Hunter (13 findings), Edge Case Hunter (7), Verification Gap (3 gap findings, no others). One round; the patches were applied in this session.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | Blind | The spec file is not in the review diff | false | left out on purpose: the workflow gives the spec to the edge-case layer alone |
| B2, E7 | Blind, Edge | A demoted person can still open the panel; its projects list is then theirs only | low | rejected: D-17's latch keeps the page and its controls; any send is refused "Not saved: access changed.". Leftover note 1 |
| B3, E1 | Blind, Edge | A failed read again after `project_not_found` drops the list, so the next send has no projects | medium | patch: a failed read again keeps the list shown; "Project gone" now chooses two projects, has the read again leave one out, and checks the other choice stays and one request was sent |
| B4, E3, E4 | Blind, Edge | The `[aria-modal]` check misses an open account menu, and the menu's My account and the invite's code can both arrive | low | rejected: needs two loads in flight at once; the fix is a dialog token shared by the menu and the page. Leftover note 2 (the Export modal is on the project page, not Users) |
| B5 | Blind | `administrator` defaults to `true` | false | the page, the only caller, always passes it |
| B6, V1 | Blind, Verification | No page test of `account_changed` from the panel | gap | patch: "Other refusals" (line, session read, fields kept) |
| B6, V2 | Blind, Verification | No page test of `invalid_input` naming a project path | gap | patch: "Other refusals" (section line, focus, general alert empty) |
| B6, V3 | Blind, Verification | No test of the load-failure text on Users | gap | patch: "Load fails" |
| B6 | Blind | No unit test of `choose` or of `checkInviteFields` with `.pick` | false | the browser tests choose and clear projects and check the body sent; `server-tests/invitation-page-text.test.ts` 78–79 tests `checkInviteFields` |
| B7 | Blind | "Project gone" does not count requests or keep a second choice | low | patch (with B3) |
| B8 | Blind | The project list has no height limit | false | the backdrop scrolls (`overflow-y:auto`), as for a long name; a nested scroll was tried and removed |
| B9 | Blind | The section's line has no `role="alert"` | low | rejected: focus moves to the section, which the line describes, as the Email field's errors work; an alert inside the focused group would be read twice |
| B10 | Blind | A duplicate unit assertion; "Not saved: The request…" capital | low | patch: the duplicate removed; the capital is the refusal's own message after `wording.md`'s "Not saved: ‹the refusal's message›" |
| B11 | Blind | `networkidle` to settle before counting requests | low | rejected: the repository's `settlePage` does the same in other files |
| B12 | Blind | `nth(4)` for the Projects cell; the helper navigates | low | rejected: the column order is fixed by `wording.md`; the helper's comment says it navigates unless on Users |
| B13 | Blind | A stale comment in `two-step.spec.mjs` | false | that comment is in the other test, whose administrator does have Administration |
| E2 | Edge | A projects read refused as signed out shows only the not-loaded line | low | rejected: the next send brings the session read. Leftover note 3 |
| E5 | Edge | A failed Users read after an invitation replaces the table | low | rejected: the page's usual failure view with Try again. Leftover note 4 |
| E6 | Edge | More than 200 projects chosen gets the generic line | false | `wording.md` words it as "Not saved: " and `invalid_input`'s message, which is what shows |
