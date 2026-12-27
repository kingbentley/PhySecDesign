---
tracker_id: "SCRUM-432"
id: 2
type: story
title: "A common password is refused when it is changed, reset or recovered"
parent: epic-common-passwords-are-refused
covers: [E02-REQ-01, E02-REQ-10, E02-REQ-11, E02-REQ-12, E02-REQ-13, E02-REQ-14, E02-REQ-15, E02-REQ-16, E02-REQ-18, E02-REQ-20]
invariants: [INV-1, INV-2]
context: [_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md]
after: [1]
refined: true
hitl: false
risk: medium
---

# A common password is refused when it is changed, reset or recovered

## Description

A person who changes their password in My account, uses a reset link or uses an administrator recovery code can no longer choose a password that attackers try first.

**The same check.** The three places use story 1's check and refusal. A refusal ends no session, counts no attempt and leaves the link or code usable.

**Passwords in use.** Someone who already has a common password still signs in with it, and it still works wherever the present password is asked for.

**The manual.** Its chapters on set-up, invitations, My account, reset links and recovery tell of the refusal.

## Requirements

- **E02-REQ-01 — In the list (parent R3):** WHEN a new password sent at one of the five places equals an entry of the list, the server shall refuse it.
- **E02-REQ-10 — Password change (parent R1):** WHEN a password change is refused for the new password, the server shall count no sign-in attempt, end no session and leave the old password in force.
- **E02-REQ-11 — Reset link (parent R1):** WHEN the use of a reset link is refused for its password, the server shall leave the link usable, the old password in force, and every session and access token as it was.
- **E02-REQ-12 — Administrator recovery (parent R1):** WHEN the use of a live, correct recovery code is refused for its password, the server shall count no attempt and leave the code usable, and the old password, two-step verification, every session and every access token as they were.
- **E02-REQ-13 — What no longer works is told first (parent R1):** IF set-up is already complete, or the session, invitation, reset link or recovery code no longer works, THEN the server shall answer that instead of the refusal of the password.
- **E02-REQ-14 — The refusal (parent R1):** WHEN a new password is refused by E02-REQ-01 to 03, the page shall show "This password is too easy to guess. Choose another." at the field of the new password.
- **E02-REQ-15 — Ready to correct (parent R1):** WHEN that refusal is shown, the page shall keep everything typed and put the focus in the field of the new password.
- **E02-REQ-16 — Announced (parent R1):** WHEN that refusal is shown, the page shall announce it to a screen reader, also when the focus was already in that field.
- **E02-REQ-18 — Passwords in use (parent R1):** The server shall accept a password already in use, whether or not it is in the list, wherever a present password is asked for.
- **E02-REQ-20 — Manual (parent R1):** The user manual shall say, for each of the five places, that a password that is easy to guess is refused and what to do then.

"The five places" are named in the epic. Story 1 did set-up and accepting an invitation; this story does the others.

## Invariants & Boundaries

- Binding invariants: INV-1 (never repeated), INV-2 (never sent out).
- Must not change: the list and the rules of story 1; that a wrong recovery code is counted whatever the password; the limits on sign-in attempts, looks at a reset link and recovery codes; the recovery command; what the installation object takes for a recovery attempt.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-01 | A list entry, one repeated character and a run, at each of the three places, and with an emailed reset link | Refused with `password_too_common` and the name of the field | Server test through each route |
| E02-REQ-10 | More refused changes in a row than wrong passwords are allowed, then a change to another password | No wait, no session ended, the old password signs in; then changed | Server test |
| E02-REQ-10 | A common new password with a wrong current password | The refusal of the new password; nothing counted | Server test |
| E02-REQ-11 | A refused password, then another one, with the same reset link | After the first: the old password, sessions and access tokens still work. After the second: changed | Server test and browser test |
| E02-REQ-12 | More refused passwords in a row with a live, correct code than attempts are allowed, then another password | Each refused, no wait; two-step verification, sessions and access tokens as they were; then changed | Server test and browser test |
| E02-REQ-12 | 11 and 129 times one character, and the email, with a live, correct code | The present refusal (`invalid_input` for `password`), nothing counted | Server test |
| E02-REQ-12 | A wrong code with a common password | The same counted refusal as with any password | Server test |
| E02-REQ-10 to 12 | A refused new password | No hash of it was made | Server test that counts hashes |
| E02-REQ-13 | A common password with an ended session, another account's page, a used, expired or cancelled reset link, and a used or expired recovery code | The refusal of the session, account, link or code. A live code whose account is no longer an active administrator is told of the password first (the epic's Notes) | Server test |
| E02-REQ-14, 15 | `PASSWORDPASSWORD` in My account, on the reset page and on the recovery page | "This password is too easy to guess. Choose another." at New password and tied to it; every field as typed; focus in New password; the line goes when typing there | Browser test on each page, and client tests |
| E02-REQ-16 | The form sent with Enter from New password, then sent again and refused again | A live region that was on the page before the reply takes the line anew each time | Browser test on each page |
| E02-REQ-14, after no answer | A use of a reset link, and of a recovery code, with no answer; then a refused password; then an answer that the link or code no longer works | At the end, that the password may have been changed, not that the link or code never worked | Browser test |
| E02-REQ-18 | An account whose stored password is in the list | It signs in, turns two-step verification on and off, makes fresh recovery codes and an access token, and changes to another password | Server test |
| INV-1 | A refused password that appears nowhere else, such as a run of 20 letters from q, at each of the three places | Found in no reply, runtime log line or activity entry, in any letter case | Server test, with the present ones that look for secrets |
| INV-2 | The server while it refuses | No outgoing request | Server test |
| E02-REQ-20 | Chapters 1, 2, 3 and 6 of the user manual, and its PDF | The refusal's line, what it means and what to do, for each of the five places | Read; the PDF is built again |

Verify: In My account, with a reset link and with an administrator recovery code, PASSWORDPASSWORD is refused with the fixed line, and another password then works with the same session, link or code.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-fixes/tickets/epic-common-passwords-are-refused/epic-common-passwords-are-refused.md, sections Requirements, Boundaries and Notes (the rulings)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-12)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md (S-25, S-27 and My account)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. A fault here could keep a locked-out person out, or use up a link or code; no stored data changes.
- Where a password is set, for this story: the handlers `accountPassword`, `resetLinkUse` and `adminRecoveryUse` (with `adminRecoveryMatched`) in `site-studio/server/api/handlers.ts`; `MyAccount.jsx` with `accountClient.js`; `NewPasswordForm.jsx`, which `ResetPasswordPage.jsx` and `RecoverPage.jsx` share, with `resetLinkClient.js` and `adminRecoveryClient.js`.
- The field is `newPassword` for the change and `password` for the other two.
- Recovery: the handler already tells the installation object that a password is refused (`passwordRefused`), and the object answers `invalid_input` for `password` once it has found the code live. The handler can turn that answer into the new refusal when the reason was a common password. The object and what it takes then stay as they are, also while two releases run.
- The reset and recovery clients read an unknown code as "may have been changed". My account reads one as "The server could not be reached". All need the new code.
- My account moves the focus before its error line is drawn; `NewPasswordForm.jsx` waits for it.
- E02-REQ-18: a common password can no longer be set through a route, so the test stores its hash directly.
- Recovery on both hosts: the route is the same build. A self-hosted installation has no code until story 2.23, so for that host nothing is tested beyond the server tests, with a code given to the server.
- `site-studio/deploy/acceptance/two-step.mjs` asks a person to make up a password of at least 12 characters; add that a common one is refused. Its run on Cloudflare is not part of this story.
- The manual is changed here for all five places, so that it is edited and its PDF built once. Its edition date changes with it. No picture shows the refusal; the picture of the set-up page shows the hint that story 1 rewords, so that one is taken again.
