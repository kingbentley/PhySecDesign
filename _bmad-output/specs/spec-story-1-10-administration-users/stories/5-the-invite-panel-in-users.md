---
title: "Story 1.10, spec 5: The invite panel in Users"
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
  - '{project-root}/_bmad-output/specs/spec-story-1-10-administration-users/deferred-intake.md'
---

> Builds to D-6, D-7, D-8 and D-15 (the panel) as ruled. Needs spec 4. Owns criterion 3; supports 4, 9, 12 and 13. Takes deferred rows A6 (the panel), B4. **Draft.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Inviting is an account-menu action without projects; criterion 3 moves it into Users.

**Approach:** Users' "Invite a person" opens the existing `InvitePanel` with a projects section; the menu item goes; the browser files that reached the panel through the menu reach it through Users. Covers CAP-3's page part.

## Boundaries & Constraints

**Always:**
- `AdministrationPage` shows "Invite a person" above the table for an administrator; it lazy-loads and opens `InvitePanel` as the menu did (same dialog name, fields, focus and Escape rules, Tab trap, load-failure text), focus returning to the button on close.
- The panel gains `wording.md`'s Projects section: each project of the projects read (`/api/v1/projects`, an administrator's list) with a choice Not added (default), Editor, Viewer; "There are no projects yet." when none; the chosen ones sent as `projects`. A failed projects read leaves the section with the load-failure pattern of the panel and still allows inviting without projects.
- `inviteOutcome`: `invitation_account_deactivated` is a field error on Email with its message; `administrator_only` shows "Not saved: access changed." in the panel, keeps every field, sends nothing again, and brings the session read (D-15); the panel does not close on a role drop. Other refusals as today.
- After a successful invite the Users read runs again.
- `src/AccountMenu.jsx`: "Invite a person", its lazy load, its role-drop effect and focus return are removed; the menu's other items unchanged.
- The six browser files (`brownfield.md`) reach the panel through one new helper `openInvitePanel(page)` (in `two-step-helpers.mjs` or a new `administration-helpers.mjs`): go to `/administration/users`, press "Invite a person". What each test checks is unchanged, except tests of the menu item itself or of the panel closing on a role drop, which change to this spec's behaviour; each is named in the record.
- One browser test of the unchecked session read in the panel: `access_changed` while the session read fails shows `access_changed`'s message (row A6).

**Ask First:** any other change to an existing test's assertions; any text not in `wording.md`.

**Never:** server files, `shared/`; `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Menu | administrator opens the account menu | no "Invite a person" | N/A |
| Open | Users' Invite a person | panel, focus on Email; axe | N/A |
| Projects | two projects; P1 Editor; invite; accept as the invitee | link shown; Users shows an Invited row with "1 project"; after accept, the invitee's projects list has P1 as Editor | N/A |
| No projects | second server with none (or intercepted) | "There are no projects yet."; invite works | N/A |
| Deactivated email | email of a deactivated account | field error with `invitation_account_deactivated`'s text, focus on Email | N/A |
| Demoted, saves | B's panel filled; B demoted through the routes; B presses Create invitation | "Not saved: access changed."; fields kept; one invite request; menu lacks Administration after | N/A |
| Unchecked read | B deactivated; session read intercepted to fail; Create invitation | `access_changed`'s message in the panel | N/A |
| Escape | Escape | panel closes, focus on Users' Invite a person | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/InvitePanel.jsx`, `src/admin/invitationClient.js` (`inviteOutcome` 54), `src/AccountMenu.jsx` (134–161, 292–306), `src/admin/AdministrationPage.jsx`, `src/projects/projectsClient.js` (the list read, reused).
- Browser: new `browser-tests/users-invite.spec.mjs`; `account-state.spec.mjs`, `invitation.spec.mjs`, `session-in-place.spec.mjs`, `two-step.spec.mjs`, `pending-input.spec.mjs`, `session-use.spec.mjs`; `test-addresses.mjs`.
- Unit: `tests/invitation-client.test.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `users-invite.spec.mjs`, `invitation-client.test.mjs` additions, run failing.
- [ ] The button and panel in Users, the projects section, the outcomes, the menu item removed, the helper and the six files.

**Acceptance Criteria:**
- Criterion 3: → "Menu", "Open", the six files passing.
- Supporting 4, 9, 12, 13: → "Projects", "Deactivated email", "Demoted, saves".
- A6: → "Unchecked read".

**Deliberate breakages:** the menu item left in; `projects` not sent; the panel clearing fields on `administrator_only`.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in both projects, alone on the machine: `users-invite.spec.mjs`, `administration.spec.mjs` and the six moved files. The whole suite runs in CI.

## Done looks like

Inviting lives in Users with projects; the menu has no invite; every moved test passes in both browsers.
