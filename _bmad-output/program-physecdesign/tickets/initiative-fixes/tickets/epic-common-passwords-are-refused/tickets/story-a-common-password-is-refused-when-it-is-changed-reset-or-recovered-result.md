---
title: "A common password is refused when it is changed, reset or recovered"
ticket: 2
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "06485a786b67abe548bc722e0095f71634be0ec1"
---

# A common password is refused when it is changed, reset or recovered: result

Paths are under `site-studio/` unless they start with `docs/`. Jira: SCRUM-432.

## What was built

- `server/api/handlers.ts`: `accountPassword` asks `isTooEasyToGuess` after the comparison with the email, before the counted check. `resetLinkUse` asks after the password's rules, before the hash. `adminRecoveryMatched` sends the installation object the same `passwordRefused` as before, and turns its refusal into `password_too_common` when the password was too easy to guess. The object is unchanged.
- My account: the line at New password, announced; all three fields read-only while sending; focus moved after the line is drawn. After a change with no answer, the line "The change may have been made. If your current password no longer works, sign in with the new one." stays, or comes back, beside a later refusal of a field, until a change succeeds.
- Reset and recovery pages (`NewPasswordForm.jsx`): the line at New password, announced. Their memory of a use with no answer already holds across a refused password.
- `accountClient.js`: a 5xx with no code the page knows, and a success that does not say what it did, count as "may have been made".
- `deploy/acceptance/two-step.mjs`: the prompt says that a common password is refused.
- `docs/user-manual/`: chapters 1, 2, 3 and 6, the section "Passwords that are easy to guess", a new picture of set-up, edition 27 December 2026, the PDF built again, `COVERAGE.md`. Chapter 6 now quotes the reset page's success line as the page words it.

The line at all five places: "This password is too easy to guess. Choose another."

## Verification & AC Proof

| ID | Implementation | Executed test | Observed |
| --- | --- | --- | --- |
| E02-REQ-01 | `server/api/handlers.ts` (`accountPassword`, `resetLinkUse`, `adminRecoveryMatched`) | `server-tests/common-password-change.test.ts`: the three routes, an issued and an emailed link | Pass |
| E02-REQ-10 | `accountPassword` | the same file, "changing a password in My account": 12 refusals, 7 with a wrong current password, then a change | Pass |
| E02-REQ-11 | `resetLinkUse` | the same file, "using a reset link"; `browser-tests/reset-page.spec.mjs` "Too easy to guess" | Pass |
| E02-REQ-12 | `adminRecoveryMatched` | the same file, "using an administrator recovery code" (11 and 129 characters, the email, a wrong code); `browser-tests/recover.spec.mjs` "one real recovery" | Pass |
| E02-REQ-10 to 12, no hash | the three handlers | the same file: the hash is counted | Pass |
| E02-REQ-13 | handler order | the same file: ended session, another account, used, expired, cancelled and unknown link, used and expired code, a live code whose account is no administrator | Pass |
| E02-REQ-14, E02-REQ-15 | `MyAccount.jsx`, `NewPasswordForm.jsx`, the three clients | `account.spec.mjs` "Password, too easy to guess", `reset-page.spec.mjs`, `recover.spec.mjs`; `account-page-text.test.ts`, `tests/reset-link-client.test.mjs`, `tests/admin-recovery-client.test.mjs` | Pass |
| E02-REQ-16 | `AnnouncedLine` | `expectRefusedByEnter` in `browser-tests/common-password-helpers.mjs`, on each page: two sends with Enter, the region takes the line each time | Pass |
| E02-REQ-14, after no answer | `ResetPasswordPage.jsx`, `RecoverPage.jsx` | "After a use with no answer, a refused password settles nothing" (reset), "No answer, then a password too easy to guess" (recovery); My account: "Password, no answer and then a refused password" | Pass |
| E02-REQ-18 | no check of a present password | `common-password-change.test.ts` "a password already in use" | Pass |
| E02-REQ-20 | `docs/user-manual/` | Read; the PDF's text searched (pages 3, 4, 12 to 16, 35 to 42) | Present |
| INV-1 | `passwordTooCommon` | `common-password-change.test.ts` "a refused password" (replies, log lines, every table) | Pass |
| INV-2 | `isTooEasyToGuess` | the same test: `fetch` not called | Pass |

Faults put in and seen to fail: the handlers' checks off (before they were written); the live regions off; the My account memory off; a refused password clearing the memory on the reset and recovery pages; My account's fields not read-only; focus moved before the line was drawn.

Fixed passwords in the tests were compared with the check: none that a change, reset or recovery is to accept is refused. The build reviewer made its own comparison of the literals.

Runs: type check; `npm test` 1,901 pass; the named server tests; Chromium: `account`, `reset-page`, `recover` and `setup`, `invitation`, `session-in-place`, `session-use`, `may-have-been-saved`, `email`; WebKit: the same without `email`, 265 pass; `npm run smoke:selfhost`; the whole server suite, 3,054 pass and 6 skipped.

## Decisions

Claude, accepted on the product owner's instruction.

- Ruling: the handler rewords the object's refusal - the object and what it takes stay as they are while two releases run - none of note.
- Ruling: My account remembers a change with no answer across a refusal of the current password too, not only of the new one - a refused current password is when the line matters most - a line that stays until a change succeeds or the window is closed.
- Ruling: on My account a 5xx with no known code, or an unreadable success, is "may have been made"; `internal_error` stays a refusal - the server answers an unsettled change as `may_have_been_saved` - a person may try a new password that was not set.
- Ruling: the reset and recovery pages do not show the no-answer line again beside the refusal - they refuse the password only while the link or code still works, and they keep the memory for the refusal that follows - none of note.
- Ruling: one section of the manual explains the refusal and each place links to it.

## Review

One reviewer (`opus`, asked for high effort; it reported Opus 5.6 and could not see its effort setting), both passes, over `06485a7..2b618b0`: no high or medium; one low (story 1's result file contradicted itself) and one older fault of the manual (the reset success line). Both fixed. The same reviewer checked the fixes (`5398ff1`): fixed, no new fault. The separate review is the orchestrator's.

## The findings of the later reviews

Two further reviews by fresh Opus 5.6 agents: one of this part (1 low) and one of the whole story (1 medium, 3 low). The session that fixed them was given the findings as one list, without which review raised which. All on 2026-12-27.

| Finding | What became of it |
| --- | --- |
| The end of the list is the start of the source's last, least frequent group, cut off in the middle, where many entries look like private people's names | Fixed: the list stops before that group and leaves out the name-like shape (first part's result file, "The list"; the epic's Notes) |
| `npm run build` fails at times on Windows | Not fixed. The cause named with the finding, the server bundle's step, is not the one that fails: see the first part's result file, "The build on Windows", and `deferred-work.md` |
| The set-up and invitation browser tests repeated `expectRefusedByEnter` | Fixed: both call the helper |
| Comments that list the rules of a new password left this one out | Fixed: `shared/adminRecovery.ts`, `shared/resetLink.ts`, `shared/invitation.ts`, `adminRecoveryUse` |
| The manual said "your password has not changed", which may be untrue after an earlier change with no answer | Fixed: it says what this attempt did, and names the line "The change may have been made"; the PDF built again |

Ruling (Claude, accepted on the product owner's instruction): the manual's general section now says "This attempt changes nothing" for the same reason.

Runs after the fixes: type check; `npm test` 1,901 pass; the whole server suite, 3,054 pass and 6 skipped; `npm run smoke:selfhost`; `setup` and `invitation` in Chromium and in WebKit, 61 pass each. The builds were made with the temporary folder set in the shell (first part's result file, "The build on Windows").

## Pull request review, round 1

CodeRabbit, five points, by the orchestrator on 2026-12-27. Fixed: the form of sigma at the end of a word counts as sigma; the manual no longer says that the set-up code "still works", as the refusal comes before the code is judged; the retrospective tells ticket numbers from story numbers; the acceptance script asks again, twice at most, after a password too easy to guess. Declined: `internal_error` at set-up as "may have been set", because the server answers a save with an unknown outcome as `may_have_been_saved`, and a test holds this on purpose.

## Walkthrough of the running app

By the orchestrator on 2026-12-27, on the built server in Chromium, at 1280 and 375 wide; the UX document's S-25, S-27 and My account.

- Set-up: a common password, a run up and one down, one repeated character, full-width letters and a list entry, each refused; the same with a wrong set-up code; "Use 12 to 128 characters." as before. The real request's answer was then dropped: "The server could not be reached…"; a common password sent after it led to "Set-up is already complete" with the line on an earlier request, and signing in with the password sent first worked.
- Invitation: refused, then the email as the password (its own line), then joined with the same link.
- My account, as a standard user: refused; six refusals with a wrong current password brought no wait; after a change with no answer, both lines stand together; then "Password changed."
- Reset link: refused, the old password still signed in, then changed with the same link.
- Administrator recovery, with a real code: eight refusals brought no wait and the old session stayed; then changed with the same code.
- Each time the focus was in the new password's field and in view, everything typed was kept, and nothing scrolled sideways. No fault found.

## Not verified

- No screen reader and no real phone. A line may be heard twice when focus also moves to the field.
- Nothing was deployed, and `deploy/acceptance/two-step.mjs` was not run.
- The other browser spec files run in CI.
- The manual was not followed again on a fresh installation; only the set-up picture was taken again.
