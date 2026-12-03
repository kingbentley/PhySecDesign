---
title: "Story 1.10, spec 7: Email change and sign out everywhere on the page"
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

> Builds to D-11, D-12, D-15, D-16, D-17 (outcomes, as spec 6), D-18 and D-20 (sections by state) as ruled on 2026-12-03. Needs spec 6. Owns criteria 5 (completing it) and 6 (in part); supports 10. Takes deferred rows A7, B1. **Built on Kevin's rulings of 2026-12-03 (option (a)):** D-12 (the email change sends the version) and D-17 (`administrator_only` → "Not saved: access changed.", as spec 6) on the page; D-13, D-14 and D-16 only through spec 2's server behaviour.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The detail cannot change an email or sign a person out everywhere.

**Approach:** Two more sections in `UserDetail`, with confirmations, self-warnings and the email's own outcomes. Covers CAP-4's and CAP-5's page part.

## Boundaries & Constraints

**Always:**
- Email section (both states): the field, "Change email", its confirmation (the deactivated variant for a deactivated account); before confirming, an email equal to the stored one after trim and lower case sends nothing and shows "That is already their email. Nothing was sent." Sessions section (active accounts only): "Sign out everywhere" and its confirmation.
- Self sentences (D-15) on both when the person is the signed-in account; after a self change, the session read (the session-ended dialog follows).
- Outcomes (D-18): `account_email_taken`, `account_email_invited` → "Not saved: " + the message on the Email field, entry kept; the rest as spec 6. Success: `wording.md`'s status, focus to it, the detail and the Users read read again.
- axe on both confirmations.

**Ask First:** any text not in `wording.md`.

**Never:** server files, `shared/`; `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Email | a test account signed in in a second context; change its email, confirm | "Email changed. Their sessions have ended."; the second context's next action shows the session-ended dialog; it signs in with the new email | N/A |
| Email taken | another account's email | "Not saved: Another account already uses that email. Nothing was changed."; field kept | N/A |
| Email invited | a live invitation's email | "Not saved: An invitation is waiting for that email. Nothing was changed." | N/A |
| Email unchanged | same email, other case | "That is already their email. Nothing was sent."; no request | N/A |
| Deactivated email | a deactivated account | the deactivated confirmation; "Email changed." | N/A |
| Sign out | confirm on an account signed in in a second context | "Signed out everywhere."; the second context's next action shows the session-ended dialog | N/A |
| Self | own detail: email change, sign out everywhere | the self sentence; after confirming, the session-ended dialog | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/UserDetail.jsx`, `usersClient.js` (email and sign-out calls and outcomes), `administration.css`.
- Tests: `tests/users-client.test.mjs`; `browser-tests/user-detail.spec.mjs` (extended; second browser context for the signed-in account); `test-addresses.mjs` if the file makes refused sign-ins.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first: client outcomes and the new browser rows, run failing.
- [ ] Sections, confirmations, outcomes.

**Acceptance Criteria:**
- Criterion 5: → "Sign out" (with spec 6's rows). Criterion 6 (in part): → "Email". Supporting 10: → "Email taken", "Email invited". B1: → "Self".

**Deliberate breakages:** the unchanged-email check removed; the self sentence never shown; the Sessions section shown for a deactivated account.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in both projects, alone on the machine: `user-detail.spec.mjs`, `administration.spec.mjs`.

## Done looks like

Every control of S-30's detail that story 1.10 owns works in both browsers.
