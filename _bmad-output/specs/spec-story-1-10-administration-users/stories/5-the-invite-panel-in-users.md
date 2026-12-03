---
title: "Story 1.10, spec 5: The invite panel in Users"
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
- [ ] Tests first: `users-invite.spec.mjs` and the client tests, run failing.
- [ ] Button and panel in Users, projects section, outcomes, menu item removed, helper and the six files.

**Acceptance Criteria:**
- Criterion 3: → "Menu", "Open", the six files passing. Supporting 4, 9, 12, 13: → "Projects", "Deactivated email", "Demoted, sends". A6: → "Unchecked read".

**Deliberate breakages:** the menu item left in; `projects` not sent; fields cleared on `administrator_only`; the link panel kept open on a role drop.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in both projects, alone on the machine: `users-invite.spec.mjs`, `administration.spec.mjs` and the six moved files. The whole suite runs in CI.

## Done looks like

Inviting lives in Users with projects; the menu has no invite; every moved test passes in both browsers.
