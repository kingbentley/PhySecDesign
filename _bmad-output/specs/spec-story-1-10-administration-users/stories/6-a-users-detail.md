---
title: "Story 1.10, spec 6: A user's detail"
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

> Builds to D-9, D-10, D-13 to D-17 as ruled. Needs specs 2 and 5. Owns criteria 5, 7, 11, 12 and 13; supports 6 and 10. Takes deferred rows A2, B1, B2. **Draft.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An administrator has no screen to act on one person.

**Approach:** A detail at `/administration/users/‹id›` with each control, its confirmation, the last administrator's disabled controls, and "Not saved:" lines that keep the entry. Covers CAP-4, CAP-6 and CAP-5's page part.

## Boundaries & Constraints

**Always:**
- The detail draws from the Users read (the row with that id; an unknown id shows `account_not_found`'s message and "Back to Users"); heading the person's name; "Back to Users"; memberships listed (D-5).
- Controls by state (D-17): active — Name (Save name), Email (Change email), Installation role (Change role), Sessions (Sign out everywhere), Account (Deactivate); deactivated — Name, Email, role, Reactivate.
- Confirmation steps (D-13) inline in the detail, with `wording.md`'s heading, text and buttons, the self sentence when the person is the signed-in account; focus to the step's heading as it appears (layout effect); Cancel returns focus to the control (by script, not by assuming a click focused it: WebKit does not focus a clicked button). Rename and Reactivate act at once.
- Each change sends the person's current `version` (rename, email, role, deactivate, reactivate) or none (sign out), through `usersClient.js` (`postJson`, the app header); on success the row is updated from the reply, the Users read runs again after an email change or sign out, and the status line from `wording.md` shows.
- Last administrator (D-16): the role control and Deactivate are `aria-disabled` with the reason beside them, linked by `aria-describedby`, when the person is an active administrator and the read holds no other.
- Refusals (D-15): `administrator_only` → "Not saved: access changed.", entry kept, nothing sent again, session read brought (the menu loses Administration; the page stays); `user_changed` → "Not saved: " + its message and "Read again" (re-reads; the typed value stays); `last_administrator`, `account_email_taken`, `account_email_invited`, `account_not_found` → "Not saved: " + its message, entry kept; field errors on their field; `not_signed_in`/`access_changed` → the session read of story 1.9's D-10 (session-ended dialog for a deactivated or signed-out administrator).
- After acting on oneself: a self-demotion leaves the page as D-15 says; a self sign-out, self email change or self-deactivation brings the session-ended dialog on the next request.
- axe on the detail, each confirmation and the disabled state.

**Ask First:** any text not in `wording.md`; a separate dialog instead of inline steps.

**Never:** server files, `shared/`; `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Rename | new name, Save name | "Name saved."; table shows it | N/A |
| Role | Change role → confirm | role chip changes; the person's next request decided by it | N/A |
| Sign out | confirm on an account signed in elsewhere | "Signed out everywhere."; that browser's next action shows the session-ended dialog | N/A |
| Deactivate | confirm (text says records keep the name) | chip Deactivated; Reactivate shown | N/A |
| Reactivate | press | chip Active; status text | N/A |
| Email | change, confirm | "Email changed. Their sessions have ended."; the person signs in with the new email | N/A |
| Email taken | another account's email | "Not saved: Another account already uses that email. Nothing was changed."; field kept | N/A |
| Self warnings | own detail: demote (another admin exists), deactivate, email, sign out | each confirmation shows its self sentence | N/A |
| Last administrator | the only active administrator's detail | role and Deactivate disabled with the reason; after another is promoted and Read again, enabled | N/A |
| Demoted mid-edit | B types a name; demoted through the routes; Save name | "Not saved: access changed."; the name kept; exactly one rename request; no Administration item after | N/A |
| Stale | the person renamed themselves after the read; Save | "Not saved: …" with Read again; typed name kept | N/A |
| Deactivated detail | a deactivated person's detail | no Sign out everywhere, no Deactivate; Reactivate | N/A |

</frozen-after-approval>

## Code Map

- New `src/admin/UserDetail.jsx`; `src/admin/AdministrationPage.jsx` (the detail address); `src/admin/usersClient.js` (the six changes and their outcomes); `src/admin/administration.css`; `src/admin/postJson.js` (reused).
- Tests: `tests/users-client.test.mjs` (outcomes); new `browser-tests/user-detail.spec.mjs` on `signInServers(project)[1]`, accounts through `accountThroughApi`, changes made "underneath" through the routes as SECOND; request counting with `page.on('request')`; `watchFocusOnAppear` for the confirmation headings; `test-addresses.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: the client outcomes and `user-detail.spec.mjs`, run failing.
- [ ] Detail, controls, confirmations, disabled state, refusal lines.

**Acceptance Criteria:**
- Criterion 5: → "Rename", "Role", "Sign out", "Deactivate", "Reactivate".
- Criterion 7: → "Deactivate".
- Criterion 11: → "Last administrator".
- Criteria 12, 13: → "Demoted mid-edit".
- Supporting 6, 10: → "Email", "Email taken".
- B1: → "Self warnings".

**Deliberate breakages:** the disabled state computed without the active filter; the entry cleared on `administrator_only`; a retry on refusal; the self sentence never shown.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in both projects, alone on the machine: `user-detail.spec.mjs`, `administration.spec.mjs`, `users-invite.spec.mjs`, `account-state.spec.mjs`.

## Done looks like

Every control of a user's detail works in both browsers with its confirmation, and a refused save keeps what was typed.
