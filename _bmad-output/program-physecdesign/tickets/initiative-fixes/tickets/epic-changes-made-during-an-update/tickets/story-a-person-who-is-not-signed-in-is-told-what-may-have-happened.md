---
tracker_id: "SCRUM-419"
id: 2
type: story
title: "A person who is not signed in is told what may have happened"
parent: epic-changes-made-during-an-update
covers: [E01-REQ-10, E01-REQ-11, E01-REQ-12, E01-REQ-21, E01-REQ-22, E01-REQ-23]
invariants: [INV-2]
context: [_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md]
after: [1]
refined: true
hitl: false
risk: medium
---

# A person who is not signed in is told what may have happened

## Description

A person who is not signed in, or who is signing in or out or setting a password, is told what may have happened and what to do next.

**What each page says.** Sign-in and its second step, accepting an invitation, set-up, a password change, a reset link, administrator recovery, a forgotten password and sign-out each act on the reply `may_have_been_saved` from story 1.

**No false line after a retry.** When the person tries again after such a reply, a link or code that the first attempt used up is not reported as one that never worked.

## Requirements

- **E01-REQ-10 — Sign-in (parent R2):** WHEN the reply to either step of a sign-in is that it may have been completed, the page shall ask the person to sign in again and shall not say that the email, password or code is wrong. The server shall give the same reply whether the password was right or wrong.
- **E01-REQ-11 — Accepting an invitation (parent R2):** WHEN accepting an invitation may have been completed, the page shall say that the account may already exist and offer sign-in, and shall not say that the link no longer works.
- **E01-REQ-12 — A new password (parent R2):** WHEN set-up, a password change, the use of a reset link or administrator recovery may have been completed, the page shall say that the password may have been set and to try signing in with it.
- **E01-REQ-21 — Sign-out (parent R2):** WHEN the reply to a sign-out does not confirm it, the page shall say that the person may still be signed in and offer to sign out again.
- **E01-REQ-22 — Forgotten password (parent R2):** WHEN a request for a reset message may have been received, the page shall say so, in the same words whatever the email address.
- **E01-REQ-23 — "Updating" at an invitation (parent R2):** WHEN accepting an invitation is answered "updating, try again shortly", the page shall say that and keep the form.

## Invariants & Boundaries

- Binding invariants: INV-2, as the epic states them.
- Must not change: how each page treats every other reply; what a page says when no answer came, where that is already true; the server; the pages of story 3 (projects, access tokens, two-step verification in My account, Administration).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-10 | Sign-in, then the second step, each answered `may_have_been_saved` | "The server was updating. Sign in again."; after the second step the email and password are asked for again; nothing says the email, password or code is wrong; one request sent | Browser test, on the sign-in page and in the session-ended dialog; client test |
| E01-REQ-11 | Accepting an invitation answered `may_have_been_saved` | "Your account may already exist. Try signing in with the password you chose." and a way to sign in | Browser test and client test |
| E01-REQ-11 | The person then sends the form again, and the server answers that the invitation was used | The same line and the way to sign in, not that the link no longer works | Browser test |
| E01-REQ-12 | Set-up, a password change in My account, a reset link and administrator recovery, each answered `may_have_been_saved` | Each says that the password may have been set and to try signing in with it | Browser test and client test for each |
| E01-REQ-12 | A reset link sent again after that reply, now used | Still that the password may have been set, not that the link no longer works | Browser test |
| E01-REQ-21 | A sign-out answered `may_have_been_saved`, "updating", or not at all, from the account menu, the session-ended dialog and the two-step-required dialog | "You may still be signed in. Sign out again."; the control to do so stays | Browser test for each place |
| E01-REQ-22 | A request for a reset message answered `may_have_been_saved`, for an address with an account and one without | The same line for both: "Your request may have been received. If no message arrives in a few minutes, try again." | Browser test and client test |
| E01-REQ-23 | Accepting an invitation answered `updating` | The updating line; the form stays with what was typed; nothing says that the password may have been set | Browser test and client test |
| E01-REQ-09, on these pages | Every case above | No second request until the person asks | Browser tests count the requests |

Verify: In a browser, a sign-in and an accepted invitation are answered that they may have been completed: the first asks to sign in again, with nothing about a wrong password; the second says the account may already exist and offers sign-in.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-fixes/tickets/epic-changes-made-during-an-update/epic-changes-made-during-an-update.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. Only wording and what a page does after one new reply; a mistake misleads a person but changes no data.
- The wording is the epic's (Notes), approved by the product owner on 2026-12-24. A page that already has words with this meaning keeps them: `RESET_MESSAGES.noAnswer`, `ADMIN_RECOVERY_MESSAGES.noAnswerUse`, and `INVITATION_MESSAGES.acceptFailed` for no answer at all.
- Found in the code on 2026-12-24: `signInClient.js` and `setupClient.js` answer an unknown code with "could not be completed. Try again."; `acceptOutcome` in `invitationClient.js` turns `updating` into failed; `SIGN_OUT_NOT_CONFIRMED` in `AccountMenu.jsx` says "You are still signed in", which is not known, and is used in three places; `FORGOT_MESSAGES.failed` says that the request could not be sent. Administrator recovery already keeps a used code apart after no answer (`afterNoAnswer`); the invitation and reset pages do not.
- The password change in My account is here, not in story 3, because E01-REQ-12 is one rule for every new password.
