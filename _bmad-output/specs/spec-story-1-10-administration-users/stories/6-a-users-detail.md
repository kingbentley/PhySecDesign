---
title: "Story 1.10, spec 6: A user's detail"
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

> Builds to D-1 (the detail address), D-5 (the detail's memberships), D-10, D-15, D-17 to D-20 as ruled on 2026-12-03. Needs spec 5. Owns criteria 7, 11, 12 and 13; supports 5. Takes deferred rows A2, A7, B1 (in part), B2. **Built on Kevin's ruling of 2026-12-03 (option (a)) D-17** (rows marked ‡). Email change and sign out everywhere are spec 7's.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An administrator has no screen to act on one person.

**Approach:** A detail at `/administration/users/‹id›` with name, role and state controls, their confirmations, the last administrator's disabled controls, and "Not saved:" lines that keep the entry. Covers CAP-4 and CAP-6.

## Boundaries & Constraints

**Always:**
- The detail reads `accountDetail` (an id beyond the table's cap opens too): heading the name, "Back to Users", the memberships (D-5); an unknown id shows `account_not_found`'s message and "Back to Users"; a failed read `wording.md`'s line and Try again; `administrator_only` the standard-user text.
- Controls by state (D-20) in this spec: Name (Save name), Installation role (Change role), Account (Deactivate / Reactivate). Spec 7 adds Email and Sessions.
- Confirmations (D-15) for a role change and Deactivate, inline, with `wording.md`'s text and the self sentence when the person is the signed-in account; focus to the step's heading as it appears (layout effect); Cancel returns focus to its control by script (WebKit does not focus a clicked button). Rename and Reactivate act at once. After a success, focus moves by script to the status line.
- Each change sends the current `version` through `usersClient.js` (`postJson`); on success the detail updates from the reply and shows `wording.md`'s status; a success whose target is the signed-in account brings the session read.
- Last administrator (D-19): when the person is an active administrator and the Users read's `activeAdministrators` is 1 (the detail has the read's count; it reads the Users read if it has none), the role control and Deactivate are `aria-disabled` with the reason beside them (`aria-describedby`).
- Outcomes (D-18): ‡ `administrator_only` → "Not saved: access changed.", entry kept, nothing sent again, the session read; `user_changed` → "Not saved: " + its message and "Read again" (re-reads; the typed value stays); `last_administrator`, `account_not_found` → "Not saved: " + its message; `account_changed` → the session read; `not_signed_in`, `access_changed` → story 1.9's D-10; no answer → `wording.md`'s line and a re-read before another send; failure or `updating` → their line.
- axe on the detail, each confirmation and the disabled state.

**Ask First:** any text not in `wording.md`; a separate dialog instead of inline steps.

**Never:** server files, `shared/`; `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Open | a row's name | the detail at its address; Back to Users returns | N/A |
| Rename | new name, Save name | "Name saved."; focus on the status; the table shows it | N/A |
| Role | Change role → confirm | role chip changes | N/A |
| Deactivate | confirm (records keep the name) | chip Deactivated; Reactivate shown; focus on the status | N/A |
| Reactivate | press | chip Active; status text | N/A |
| Self demotion | own detail, another administrator exists | the self sentence; after confirming, the menu loses Administration; the page stays | N/A |
| Last administrator | read intercepted with `activeAdministrators: 1` | role and Deactivate disabled with the reason; unintercepted, enabled | N/A |
| ‡ Demoted mid-edit | B types a name; demoted through the routes; Save name | "Not saved: access changed."; the name kept; exactly one rename request; no Administration item after | N/A |
| Stale | the person renamed themselves after the read; Save | "Not saved: …" with Read again; typed name kept | N/A |
| No answer | the rename answer intercepted to hang up | the no-answer line; the detail reads again before a second send | N/A |
| Unknown id | `/administration/users/nobody` | `account_not_found`'s message, Back to Users | N/A |
| Deactivated detail | a deactivated person | no Deactivate; Reactivate | N/A |

</frozen-after-approval>

## Code Map

- New `src/admin/UserDetail.jsx`; `AdministrationPage.jsx` (the detail address); `usersClient.js` (detail read, rename, role, deactivate, reactivate and their outcomes); `administration.css`; `src/admin/postJson.js` (reused).
- Tests: `tests/users-client.test.mjs`; new `browser-tests/user-detail.spec.mjs` on `signInServers(project)[1]` (accounts through `accountThroughApi`; changes "underneath" through the routes as SECOND; requests counted with `page.on('request')`; `watchFocusOnAppear` for confirmation headings); `test-addresses.mjs`. Never demote the second server's other administrators to reach the last-administrator state (D-19).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: client outcomes and `user-detail.spec.mjs`, run failing.
- [ ] Detail, controls, confirmations, disabled state, outcome lines.

**Acceptance Criteria:**
- Criterion 7: → "Deactivate". Criterion 11: → "Last administrator". Criteria 12, 13: → "Demoted mid-edit". Supporting 5: → "Rename", "Role", "Deactivate", "Reactivate". B1 (in part): → "Self demotion".

**Deliberate breakages:** the disabled state from the rows instead of the count; the entry cleared on `administrator_only`; a retry on refusal; no re-read after no answer.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in both projects, alone on the machine: `user-detail.spec.mjs`, `administration.spec.mjs`, `users-invite.spec.mjs`, `account-state.spec.mjs`.

## Done looks like

Name, role and state controls of a user's detail work in both browsers with their confirmations; a refused save keeps what was typed.
