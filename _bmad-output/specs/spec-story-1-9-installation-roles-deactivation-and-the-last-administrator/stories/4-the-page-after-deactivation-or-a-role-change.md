---
title: "Story 1.9, spec 4: The page after deactivation or a role change"
type: 'feature'
created: '2026-12-02'
status: 'draft'
route: 'dispatch'
baseline_commit: '3e7614b'
story_key: '1-9-installation-roles-deactivation-and-the-last-administrator'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/deferred-intake.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/brownfield.md'
---

> Builds to D-10 once ruled. Needs spec 3. Takes deferred row A1.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A deactivated person's open page shows a generic refusal instead of the session-ended dialog, and a demoted administrator's invite panel is left in a broken state (story 1.4's deferred entry).

**Approach:** Map `access_changed` like `not_signed_in` in the five clients whose requests name no project; close the invite panel cleanly when the role drops; browser tests. Covers CAP-6.

## Boundaries & Constraints

**Always:**
- In `src/sessionUse.js`, `src/account/accountClient.js`, `src/account/twoStepClient.js`, `src/admin/invitationClient.js`, `src/projects/projectsClient.js`: `access_changed` (403) maps to the same result as `not_signed_in` (the signed-out kind), so `readAfterRefusal` decides; nothing else changes.
- `src/AccountMenu.jsx`: when `isAdministrator` turns false with the invite panel open, the panel closes, focus returns to the account menu button and the panel's loaded state is dropped; when it turns true, "Invite a person" appears without a reload.
- No new text (`wording.md`). Browser tests in Chromium and WebKit iPhone; axe on any dialog shown; real accounts only on `signInServers(project)[1]`; deactivation and role changes made through spec 1 and 2's routes from the test, as an administrator.

**Ask First:** any new text; changing `readAfterRefusal`.

**Never:** server files; `browser-tests/playwright.config.mjs`, `serve.mjs`; the whole browser suite locally.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Deactivated, acts | E's page open; administrator deactivates E; E opens My account or saves a name | session-ended dialog | N/A |
| Deactivated, signs in again | from the dialog, right password | sign-in page shows `signin_failed`'s message | N/A |
| Demoted, re-read | administrator B's page open; A demotes B; B's tab hidden and shown | "Invite a person" gone, no reload | N/A |
| Demoted with panel open | B's invite panel open; demoted; re-read | panel closed, focus on the account menu button; promoted again, panel opens empty | N/A |
| Promoted | standard S's page; promoted; re-read | "Invite a person" shown | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/main.jsx` (`readAfterRefusal`, `applySession`; read only), the five clients, `src/AccountMenu.jsx`, `browser-tests/account.spec.mjs`, `invitation.spec.mjs`, `project-test-helpers.mjs`, `session-in-place.spec.mjs` (patterns).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `browser-tests/account-state.spec.mjs`; unit tests of the client mappings beside the clients' existing tests (`tests/session-use.test.mjs`, `tests/projects-client.test.mjs`, `tests/invitation-client.test.mjs` and the account clients' tests where they exist).
- [ ] The five clients, `AccountMenu.jsx`.

**Acceptance Criteria** (proving test titles after the arrow):
- Supporting 3: a deactivated person's next action shows the session-ended dialog. → Test:
- Deferred row A1: the menu follows a role change on a re-read; the panel closes with focus returned. → Test:

**Deliberate breakages:** one client's mapping removed; the focus return removed.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`; in both projects (`chromium`, `webkit-iphone`) `account-state.spec.mjs`, `account.spec.mjs`, `invitation.spec.mjs`, run alone on the machine. The whole suite runs in CI on the pull request; the build record says so.

## Done looks like

The deactivated and demoted flows proven in both browsers; deferred row A1 closed.
