---
ticket: 7
title: "Story 1.10, spec 7: Email change and sign out everywhere on the page"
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
- [x] Tests first: client outcomes and the new browser rows, run failing.
- [x] Sections, confirmations, outcomes.

**Acceptance Criteria:**
- Criterion 5: → "Sign out" (with spec 6's rows). Criterion 6 (in part): → "Email". Supporting 10: → "Email taken", "Email invited". B1: → "Self".

**Deliberate breakages:** the unchanged-email check removed; the self sentence never shown; the Sessions section shown for a deactivated account.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in both projects, alone on the machine: `user-detail.spec.mjs`, `administration.spec.mjs`.

## Done looks like

Every control of S-30's detail that story 1.10 owns works in both browsers.

## Build Record

Built 2026-12-03 on the worktree branch `claude/story-1-10-spec-7-54bf59`, cut from `story/1.10` at `2816d6d` (specs 1 to 6). The `baseline_commit` in the frontmatter is left as written (`ad15532`, the story's code baseline); the review diff was taken from `2816d6d`, so the reviewers read only this spec's changes. As in specs 1 to 6, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced (spec builds do not change it). BMAD is not installed in the worktree, so `bmad-build` was rendered with the main checkout as its project root and every output was written in the worktree.

- **What was built.**
  - `src/admin/UserDetail.jsx`: an Email section after Name (the field, filled with the stored email, and Change email; both states) and a Sessions section after Installation role (Sign out everywhere; an active account only, D-20). Both confirm in the inline step (D-15) with `wording.md`'s text: the email step's deactivated variant says nothing about sessions; on one's own account each adds "This is your account: this browser is signed out too." An email equal to the stored one after trimming and lower case opens no step, sends nothing and says "That is already their email. Nothing was sent."; the same check runs again when the step is confirmed (the field may have been put back). Success: the status (`Email changed. Their sessions have ended.`, or `Email changed.` for a deactivated account; `Signed out everywhere.`), focus to it by script, the bare entry merged, then the person read again in place and the Users read again; that read is held like a change, so a press meanwhile waits. On one's own account neither is read again: the session read follows, finds the session ended (the server keeps the cookie until then) and brings the session-ended dialog. Refusals as spec 6, in the section's line, never sent again; `account_email_taken`, `account_email_invited` and `invalid_input` on `email` show "Not saved: " and the message on the Email field (`aria-invalid`, described by the line) while it still holds the refused email, the entry kept. No answer: as spec 6 (the person read before another send), except that on one's own account an email change or sign out everywhere only brings the session read.
  - `src/admin/usersClient.js`: `ACCOUNT_CHANGE_URLS.email` and `.signOut`; `accountChangeInput` (sign out everywhere sends no version, its input being strict; the email change sends it, D-12); `emailUnchanged`; the email refusals marked `field: 'email'` in `changeOutcome`; the new text in `DETAIL_MESSAGES`, word for word from `wording.md`.
  - `src/admin/administration.css`: an invalid field's border; the unchanged-email line in the body colour, not the refusal red.
- **Beyond the spec's file list.** None. `test-addresses.mjs` is unchanged: no test here makes a refused sign-in.
- **Tests first.** The new client tests failed against the old `usersClient.js` (missing exports) and passed after. The six new browser tests were run in chromium against a build of the old source: 6 failed.
- **Deliberate breakages** (each alone, chromium, rebuilt; the source restored by hash and rebuilt clean afterwards): the unchanged-email check removed (both places) → "Email unchanged" failed (the step opened); the self sentence never shown → "Self" failed; the Sessions section shown for a deactivated account → "Deactivated email" failed (Sessions found).
- **Checks** (final tree, after the review patches): `npm run typecheck` clean; `npm test` 553 passed; `npm run test:server` 1,058 passed in 63 files; `npm run build` passed; browser, alone on the machine, `user-detail.spec.mjs` (20 tests) and `administration.spec.mjs`: chromium 33 passed, webkit-iphone 33 passed. No chunk-load failure occurred, so no re-run was needed. The whole browser suite runs in CI.
- **Matrix audit.** Email → "Email"; Email taken and Email invited → "Email taken, Email invited"; Email unchanged → "Email unchanged"; Deactivated email → "Deactivated email"; Sign out → "Sign out"; Self → "Self" (both changes confirmed, each followed by the session-ended dialog; the new email signs in). Each passed in both projects. axe runs on both confirmations (Email, Sign out, Deactivated email, Self).
- **Leftover notes.**
  1. On one's own account the status line set before the session-ended dialog reads "Email changed. Their sessions have ended." (or "Signed out everywhere."); `wording.md` has no self variant, and the dialog covers the page.
  2. The unchanged-email line is announced as an alert (the section line's role); a second `status` role would clash with the detail's status line.
  3. Not tested in the browser: a refused or no-answer sign out everywhere, a no-answer email change, and a stale email change with Read again (focus to the Email field). Each runs the code path spec 6 tests for rename.
  4. A sign-out step left open while a read finds the person deactivated is hidden with its section, and would show again if a later read finds them active. Rare (it needs the step open across another administrator's two changes); not guarded.
  5. An empty email field opens the step and is sent; the server refuses it `invalid_input` on `email`, shown "Not saved: " on the field. No client check (`wording.md` has no text for one), as spec 6's rename.
  6. The one deferred review item (V4, note 3's last part) was not written to `deferred-work.md`, which is in the main checkout this build may not touch.
  7. The review layers were told to read the reviewed `UserDetail.jsx` from a copy in the scratchpad, because the breakage script was changing the worktree file while they ran (an operational line added to their prompts).

## Review Triage Log

Three review layers ran, each a fresh subagent on the model `opus` at **medium** effort (Kevin's instruction): Blind Hunter (11 findings), Edge Case Hunter (7), Verification Gap (4 gap findings). One round; the patches were applied in this session.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | Blind | On one's own account the status says "Their sessions have ended." | low | rejected: `wording.md` has the one status; the session-ended dialog covers it. Leftover note 1 |
| B2, E2 | Blind, Edge | No answer on one's own email change or sign out still reads Users and the person on an ended session | low | patch: on one's own account those two changes bring only the session read; the next press reads first |
| B3, E6 | Blind, Edge | The Email field stays marked invalid after it is edited | low | patch: marked only while it holds the refused email; new assertion in "Email taken, Email invited" |
| B4, E4 | Blind, Edge | Any known code naming `email` was taken as an email refusal, skipping Read again or the session read | low | patch: only the two email codes and `invalid_input` on `email`; unit assertions for `user_changed` and `not_signed_in` |
| B5 | Blind | The unchanged-email notice is an alert | low | rejected: the section line's role; a second `status` would clash with the status line. Leftover note 2 |
| B6 | Blind | "Never again" claimed but no re-press tested | low | patch: the test's wording says "not retried" (no automatic resend; a new press is the person's) |
| B7 | Blind | `assert.equal(version, 3)` checks the test's own literal | low | patch: asserts the sent body's version instead |
| B8 | Blind | No browser test for refused or no-answer sign out, no-answer email, the step's put-back check, an empty email | gap | put-back: patch (V3); the rest leftover notes 3 and 5 |
| B9, E5 | Blind, Edge | A hidden sign-out step can show again after reactivation | low | rejected: rare, and the fix adds a guard. Leftover note 4 |
| B10 | Blind | The header comment left ragged | low | patch: rewrapped |
| B11 | Blind | The self comment says "only the session read" though the status is shown | low | patch: comment corrected |
| E1 | Edge | The read after an email change or sign out runs unguarded, so its older reply can overwrite a later rename's | low | patch: held like a change (`inFlight`, `aria-busy`) |
| E3 | Edge | After one's own email change the Users read keeps the old email | false | the table is not shown at a detail; Back to Users is a full page load, which reads Users afresh |
| E7 | Edge | Enter in the Email field with the step open moves focus to the step | low | patch: the step's focus request only when it opens |
| V1 | Verification | Change email and Sign out everywhere open for the last administrator, untested | gap | patch: "Last administrator" opens both steps (not confirmed) |
| V2 | Verification | The reads after a sign out everywhere untested | gap | patch: "Sign out" checks the detail and Users read after the POST |
| V3 | Verification | The step's put-back check untested | gap | patch: second phase of "Email unchanged" (no request; the line focused) |
| V4 | Verification | A stale email change's Read again (focus, typed email kept) untested | gap | defer: rename's stale path is tested; leftover notes 3 and 6 |
