---
ticket: 6
title: "Story 1.11, spec 6: Unused links in Users"
type: 'feature'
created: '2026-12-04'
status: 'done'
route: 'dispatch'
baseline_revision: 'ab71555'
story_key: '1-11-administration-reset-links-and-two-step-control'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/deferred-intake.md'
---

> Builds to D-10, D-11 and D-12 as ruled (D-8's page mapping came with spec 1), with story 1.10's D-17 and D-18 for outcomes. Needs spec 5. Owns criteria 13 and 16; supports 4. Takes deferred rows R1 (cancel), R4 (page check), R9, R10. **Frozen 2026-12-04 on the rulings (all option (a)); ready for `bmad-build`.** Kevin's decision built here: D-9.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Users lists invitations but no reset links, and nothing can be cancelled; a cancelled link's page is checked only by spec 1's mapping.

**Approach:** An "Unused links" section under the people table (D-11) from the Users read's `invitations` and `resetLinks`, with Cancel by link id (D-10); each cancelled link's page is then checked in the browser. Covers CAP-6's page part.

## Boundaries & Constraints

**Always:**
- New `src/admin/UnusedLinks.jsx`, rendered by `AdministrationPage.jsx` below `UsersTable`: caption, columns Link, For, Issued by, Expires, an actions column with a visually hidden header; rows of both kinds merged and sorted by expiry on the page; Cancel per row with its accessible name; "No unused links." when empty; each truncation line when its flag is set (`resetLinksTruncated`, `invitationsTruncated`). Invited rows in the people table unchanged.
- Cancel sends `invitationCancel` or `accountResetLinkCancel` once; success shows the status and reads Users again; `link_gone` shows its "Not saved:" line and reads Users again; other outcomes as story 1.10's. Focus after Cancel goes to the status line (a layout effect), since the row is gone.
- axe on Users with the section (empty and filled) and on the cancelled invitation page.

**Ask First:** a confirmation before Cancel.

**Never:** server files; the detail (spec 5).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| List | one invitation, one reset link (made through the routes) | two rows with kind, name and email, issuer, expiry | N/A |
| Cancel invitation | Cancel on its row | status; row gone; the Invited row gone; its link's page shows `invitation_cancelled`'s text | N/A |
| Cancel reset | Cancel on its row | status; row gone; its link's page shows `reset_link_cancelled`'s | N/A |
| Gone | link used in another tab before Cancel | "Not saved: ‹link_gone›"; list read again | N/A |
| Empty | no links | "No unused links." | N/A |
| Role removed | demoted before Cancel | "Not saved: access changed." | N/A |
| Email then | cancel the invitation, then change an account's email to that address | email changed (story 1.10's detail) | N/A |
| Deactivated sender | story 1.9's cancelled invitation | its page shows `invitation_cancelled`'s text | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/AdministrationPage.jsx` 112–284; `UsersTable.jsx` 71–81; `usersClient.js` `readUsers` 179, outcome helpers 228–392; `InvitationPage.jsx` `Unusable` 70 (read only).
- Tests: `tests/users-client.test.mjs`; new `browser-tests/users-links.spec.mjs`; `test-addresses.mjs` if needed. `administration.css` for the section.

## Tasks & Acceptance

**Execution:**
- [ ] Unit and browser tests first.
- [ ] Section and Cancel.

**Acceptance Criteria:**
- Criterion 13: → "List", "Cancel *". Criterion 16: → "Cancel invitation", "Cancel reset", "Deactivated sender".
- Supporting 4: one reset row per account after issuing twice.
- Deferred R1: → "Email then". R4: → "Deactivated sender". R9, R10: → "List" (no link shown, cancellable).

**Deliberate breakages:** Cancel by email; the merged list not sorted by expiry.

## Verification

`npm run typecheck`, `npm test`, `npm run build`, and `users-links.spec.mjs`, `administration.spec.mjs` in Chromium and WebKit iPhone, alone on the machine.

## Done looks like

The matrix passes in both projects with axe clean.
