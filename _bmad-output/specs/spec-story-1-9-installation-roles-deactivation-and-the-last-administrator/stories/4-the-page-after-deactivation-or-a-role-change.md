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

> Builds to D-10 as ruled on 2026-12-02 (and shows D-6's page). Uses specs 1 and 2's routes; built after spec 3 by order. Owns no criterion; supports criterion 3. Takes deferred rows A1 and A5.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A deactivated person's open page shows a generic refusal instead of the session-ended dialog, a demoted administrator's page keeps administrator controls until a re-read, and the invite panel is left in a broken state when the role drops (story 1.4's deferred entry, with story 1.7's addition).

**Approach:** Map `access_changed` like `not_signed_in` in the five clients; bring a session read on `administrator_only` from the invite and the project create; make the menu, the invite panel and "Create project" follow the role; browser tests. Covers CAP-6.

## Boundaries & Constraints

**Always:**
- In `src/sessionUse.js`, `src/account/accountClient.js`, `src/account/twoStepClient.js`, `src/admin/invitationClient.js`, and `src/projects/projectsClient.js` (the list read, the create, and `recordOutcome` for the project read): `access_changed` (403) maps to the signed-out kind, so `readAfterRefusal` decides. A comment beside `recordOutcome` says a project-change client must not copy this mapping (there `access_changed` means a Viewer refused; standing rule 11).
- `src/main.jsx` `readAfterRefusal`: when the session read cannot be checked, the form shows the original refusal's own message (`access_changed`'s for a deactivation), not `not_signed_in`'s. Nothing else in it changes.
- `administrator_only` from the invite or the project create brings the same session read, so the role is re-read at once.
- `src/AccountMenu.jsx`: when `isAdministrator` turns false with the invite panel open, the panel closes, focus returns to the account menu button and its state is dropped, unless it shows a just-made link, which stays until the person closes it; a reply arriving after the panel closed is ignored; when it turns true, "Invite a person" appears without a reload. The projects list's "Create project" control follows the role the same way.
- No new text (`wording.md`). Browser tests in Chromium and WebKit iPhone; axe on any dialog shown; real accounts only on `signInServers(project)[1]`; deactivation and role changes made through the routes from the test, as an administrator.

**Ask First:** any new text; any other change to `readAfterRefusal`.

**Never:** server files; `browser-tests/playwright.config.mjs`, `serve.mjs`; the whole browser suite locally.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Deactivated, acts | E's page open; administrator deactivates E; E opens My account or saves a name | session-ended dialog | N/A |
| Deactivated, signs in again | from the dialog, right password | sign-in page shows `signin_failed`'s message | N/A |
| Self-deactivated | administrator A (B active) deactivates A from a test call; A acts on the page | session-ended dialog; sign-in shows `signin_failed`'s message | N/A |
| Unchecked read | deactivated E acts while the session read fails | the form shows `access_changed`'s message | N/A |
| Demoted, re-read | administrator B's page open; demoted; tab hidden and shown | "Invite a person" and "Create project" gone, no reload | N/A |
| Demoted, acts first | B demoted; B sends an invite from the open panel | refused; session read; panel closes, focus on the menu button | N/A |
| Demoted with link shown | B's panel shows a just-made link; demoted; re-read | panel stays until B closes it; then no "Invite a person" | N/A |
| Promoted | standard S's page; promoted; re-read | "Invite a person" and "Create project" shown | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/main.jsx` (`readAfterRefusal`, `applySession`), the five clients, `src/AccountMenu.jsx`, the projects list page in `src/projects/`, `browser-tests/account.spec.mjs`, `invitation.spec.mjs`, `projects.spec.mjs`, `project-test-helpers.mjs`, `session-in-place.spec.mjs` (patterns).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: `browser-tests/account-state.spec.mjs`; unit tests of the mappings beside the clients' existing tests (`tests/session-use.test.mjs`, `tests/projects-client.test.mjs`, `tests/invitation-client.test.mjs` and the account clients' tests where they exist).
- [ ] The five clients, `main.jsx` (the unchecked path's message), `AccountMenu.jsx`, the list's control.

**Acceptance Criteria** (proving test titles after the arrow):
- Supporting 3: a deactivated person's next action shows the session-ended dialog. → Test:
- Deferred rows A1 and A5: the menu and "Create project" follow a role change on a re-read; the panel closes with focus returned. → Test:

**Deliberate breakages:** one client's mapping removed; the focus return removed; the unchecked path showing `not_signed_in`'s message.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`; in both projects (`chromium`, `webkit-iphone`) `account-state.spec.mjs`, `account.spec.mjs`, `invitation.spec.mjs`, `projects.spec.mjs`, run alone on the machine. The whole suite runs in CI on the pull request; the build record says so.

## Done looks like

The deactivated and demoted flows proven in both browsers; deferred rows A1 and A5 closed.
