---
ticket: 5
title: "Story 1.11, spec 5: Password and two-step in a user's detail"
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

> Builds to D-2 (page), D-3 (the version sent), D-10, D-11 (the detail's link), D-12, D-13, D-15, D-19, D-20 and D-28 (page) as ruled, with story 1.10's D-17 and D-18 for every outcome. Needs spec 4. Owns criteria 1, 10 and 12; supports 8 and 20. Takes deferred rows R12, R13, R14. **Frozen 2026-12-04 on the rulings (all option (a)); ready for `bmad-build`.** Kevin's decision built here: D-3.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A user's detail has no way to issue a reset link or change two-step, and the table shows two-step as plain text without the third state.

**Approach:** Two sections in `UserDetail.jsx` (D-19) using its `Step` and `Line` patterns; the link panel after the invite panel's `InviteResult`; a status chip in `UsersTable.jsx`. Covers CAP-1's page part, CAP-4's and CAP-5's controls.

## Boundaries & Constraints

**Always:**
- **Password** section (active account): Issue a reset link (with its hint; on one's own account the My account line instead, D-28); after success the link panel (read-only field selecting on focus, Copy link with `navigator.clipboard.writeText`, Copied / the copy-failed line, the expiry) and the status line; while a live link is known (`resetLink` from the detail read) "A reset link is waiting, expires ‹date›." with Cancel (`accountResetLinkCancel`). Leaving the page drops the link. Deactivated: the reactivate line only.
- **Two-step verification** section: the chip; "Required by an administrator." when required; Reset two-step verification (when On) and Require two-step verification / Remove the requirement, each through `sendAccountChange`-style outcomes. Reset and Require confirm with inline steps (`confirm` gains `'twoStepReset'` and `'require'`), Reset's text with its required variant; on one's own account Reset is replaced by the My account line; Issue, Remove and Cancel act at once; the issuing status keys off the reply's `replaced`. Focus: Issue → the link field; Reset, Require, Remove, Cancel → the section's status line (layout effects). On `link_gone` the detail reads the person and Users again.
- The header shows the two-step chip beside role and state.
- `UsersTable.jsx`: the two-step cell is a status chip (label always shown, shape: filled check On, empty circle Off, warning triangle Required but not set up); Invited rows Off.
- `usersClient.js`: URLs and inputs for `accountResetLink`, `accountResetLinkCancel`, `accountTwoStepReset`, `accountTwoStepRequire`; outcomes mapped as story 1.10's (`administrator_only` → "Not saved: access changed.", others "Not saved: ‹message›", `user_changed` with Read again, no answer line); after any success the Users read and the person are read again (held so they cannot overwrite a later change, as story 1.10's sends).
- Deferred R12: the no-answer line clears once a read answers after it. R13: a browser test of a refused Sign out everywhere (`account_not_found`, intercepted). R14: when the detail installs a person whose role or active state differs from the Users read's entry, the Users read runs again before the last-administrator check is shown.
- axe on the detail with both new sections, each step open, and the table with each chip.

**Ask First:** showing a link again after leaving the page.

**Never:** server files; the Unused links list (spec 6); the set-up-only dialog (spec 7).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Issue | active account | link panel with the link and expiry; Copy copies it; status "Reset link issued." | N/A |
| Issue again | a live link shown | the earlier link stops working; status names it | N/A |
| Cancel waiting | live link | "Cancelled. The link no longer works."; the waiting line gone | N/A |
| Deactivated | inactive account | no Issue; the reactivate line | N/A |
| Reset two-step | account with two-step on | step; Confirm; chip Off; status | N/A |
| Require | not set up | step; Confirm; chip Required but not set up; table shows it | N/A |
| Remove | required, not set up; required, set up | acts at once; chip Off; chip On | N/A |
| Stale require | version changed under the page (intercepted) | "Not saved: ‹user_changed›" with Read again; entry kept | N/A |
| Role removed | administrator demoted before Confirm | "Not saved: access changed." | N/A |
| Self | own account | Password and Reset show the My account line; Require offered only with two-step on | N/A |
| R12 | no answer, then a read | the no-answer line cleared | N/A |
| R13 | sign out everywhere refused | its "Not saved:" line under Sessions | N/A |
| R14 | person made administrator elsewhere | controls enabled after the Users read runs again | N/A |
| Reset, required | required account with two-step on | the step's required variant | N/A |
| Gone on Cancel | link used meanwhile | "Not saved: ‹link_gone›"; person and Users read again | N/A |
| Focus | after Issue; after Reset | link field; status line | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/UserDetail.jsx` `Line` 54, `Step` 65, `confirm` 110, `STEP_SECTIONS` 47, header 525–535, sections 539–601; `usersClient.js` 27, 45, 195–392; `UsersTable.jsx` 18–81; `InvitePanel.jsx` `InviteResult` 256–297.
- Tests: `tests/users-client.test.mjs`; new `browser-tests/user-detail-security.spec.mjs`; `user-detail.spec.mjs` (R12–R14 only); `test-addresses.mjs` if needed.

## Tasks & Acceptance

**Execution:**
- [ ] Unit and browser tests first.
- [ ] Client, sections, steps, chip, R12–R14.

**Acceptance Criteria:**
- Criterion 1: → "Issue". Criterion 10: → "Require", "Remove". Criterion 12: → "Require" (table).
- Supporting 8: → "Reset two-step". Supporting 20: → "Issue" (24 h shown).
- Deferred R12, R13, R14: → their rows.

**Deliberate breakages:** Reset acting without its step; the chip without a shape; the R14 re-read removed.

## Verification

`npm run typecheck`, `npm test`, `npm run build`, and `user-detail-security.spec.mjs`, `user-detail.spec.mjs`, `administration.spec.mjs` in Chromium and WebKit iPhone, alone on the machine.

## Done looks like

The matrix passes in both projects with axe clean; story 1.10's browser tests pass unchanged except the R12–R14 additions.
