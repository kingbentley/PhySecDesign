---
tracker_id: ""
id: 1
type: story
title: "A common password is refused at set-up and when accepting an invitation"
parent: epic-common-passwords-are-refused
covers: [E02-REQ-01, E02-REQ-02, E02-REQ-03, E02-REQ-04, E02-REQ-05, E02-REQ-06, E02-REQ-07, E02-REQ-08, E02-REQ-09, E02-REQ-13, E02-REQ-14, E02-REQ-15, E02-REQ-16, E02-REQ-17, E02-REQ-19]
invariants: [INV-1, INV-2]
context: [_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md]
after: []
refined: true
hitl: false
risk: medium
---

# A common password is refused at set-up and when accepting an invitation

## Description

The first administrator at set-up, and a person who accepts an invitation, can no longer choose a password that attackers try first.

**The list.** The server build holds at least 10,000 common passwords, made from one public file by a script. The epic's Notes name the file, its version, its licence, what is left out and why.

**The check.** The server refuses a password that is in the list, repeats one character or is a simple run. It does so before it hashes the password and before it uses up the code or the link.

**The page.** It shows the refusal at the password field, keeps what was typed and lets the person choose another.

## Requirements

- **E02-REQ-01 — In the list (parent R3):** WHEN a new password sent at one of the five places equals an entry of the list, the server shall refuse it.
- **E02-REQ-02 — One repeated character (parent R3):** WHEN every character of a new password is the same, the server shall refuse it.
- **E02-REQ-03 — A simple run (parent R3):** WHEN a new password is a simple run from its first character to its last, the server shall refuse it. A simple run is either of these, in one direction throughout:
  - the digits 0 to 9, each one more than the digit before it, or each one less, where 9 is followed by 0 or by 1 going up, and 0 or 1 is followed by 9 going down;
  - the letters a to z, each the next in the alphabet, or each the one before, where z is followed by a going up and a by z going down.
- **E02-REQ-04 — Compared as a whole (parent R3):** The server shall compare the whole password as it is hashed (NFKC), ignoring only the difference between capital and small letters.
- **E02-REQ-05 — Not refused for a part (parent R1):** IF only a part of a password is in the list, repeats a character or is a run, THEN the server shall not refuse it for that.
- **E02-REQ-06 — The list (parent R3):** The server build shall hold at least 10,000 different common passwords of 12 characters or more, counted as they are compared.
- **E02-REQ-07 — Shortest password (parent R1):** The server shall keep 12 characters as the shortest password allowed, whether or not two-step verification is on.
- **E02-REQ-08 — Set-up (parent R1):** WHEN set-up is refused for its password, the server shall count no attempt with the set-up code and leave the code usable.
- **E02-REQ-09 — Invitation (parent R1):** WHEN accepting an invitation is refused for its password, the server shall create no account and leave the invitation usable.
- **E02-REQ-13 — What no longer works is told first (parent R1):** IF set-up is already complete, or the session, invitation, reset link or recovery code no longer works, THEN the server shall answer that instead of the refusal of the password.
- **E02-REQ-14 — The refusal (parent R1):** WHEN a new password is refused by E02-REQ-01 to 03, the page shall show "This password is too easy to guess. Choose another." at the field of the new password.
- **E02-REQ-15 — Ready to correct (parent R1):** WHEN that refusal is shown, the page shall keep everything typed and put the focus in the field of the new password.
- **E02-REQ-16 — Announced (parent R1):** WHEN that refusal is shown, the page shall announce it to a screen reader, also when the focus was already in that field.
- **E02-REQ-17 — Set-up's hint (parent R1):** The set-up page shall not say that a password has no other rules than its length and the email.
- **E02-REQ-19 — Source and licence (parent R3):** The third-party notices shall name the list's source, version, licence and copyright line.

"The five places" are named in the epic. This story does set-up and accepting an invitation; story 2 does the others.

## Invariants & Boundaries

- Binding invariants: INV-1 (never repeated), INV-2 (never sent out).
- Must not change: the live "Password rules" list; the line for a password that is too short or equals the email; the order of the other refusals; the limits on set-up codes and on looks at an invitation; the three places of story 2.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-01, 04 | An entry of the list as it is, in capitals, in mixed letters and in full-width letters | Refused each time | Server test of the check, and through both routes |
| E02-REQ-02 | `aaaaaaaaaaaa`, `AAAAaaaaAAAA`, 12 spaces, 128 times `é`, 12 times `Σ`, 12 times one emoji | Refused, also with the list empty | Server test of the check |
| E02-REQ-03 | `123456789012`, `012345678901`, `123456789123`, `098765432109`, `987654321987`, `abcdefghijkl`, `UVWXYZABCDEF`, `lkjihgfedcba`, `cbazyxwvutsr`, a run of 128 digits | Refused, also with the list empty | Server test of the check |
| E02-REQ-05 | With the list empty: `123456789012!`, `1234567890ab`, `abcabcabcabc`, `qwertyuiopas`, `121212121212`, `135791357913`, `aaaaaaaaaaab`, `correct horse battery staple`. With a list of one made-up entry: that entry with one more character | Not refused | Server test of the check |
| E02-REQ-06 | The committed list | At least 10,000 different entries, each the same after NFKC and small letters, each of 12 to 128 characters; `passwordpassword` among them | Server test that counts them |
| E02-REQ-06 | The script, given a file with another hash, and given one with fewer than 10,000 entries that qualify | It stops, says why and writes nothing | Unit test with small made files |
| E02-REQ-07 | 11 and 12 characters that are not common, on both routes | The first refused as today, the second accepted | Server test |
| E02-REQ-08 | More refused passwords in a row, with the right code, than wrong codes are allowed; then another password with the same code | Each refused, no wait; then set-up is done | Server test through the route |
| E02-REQ-09 | A refused password, then another one, with the same invitation | No account and no session after the first; joined after the second | Server test and browser test |
| E02-REQ-08, 09 | A refused password on either route | No password hash was made | Server test that counts hashes |
| E02-REQ-13 | A common password when set-up is complete, and with a used, expired or cancelled invitation | "Already complete", or that the link no longer works or was cancelled | Server test |
| E02-REQ-14, 15 | `PasswordPassword` in both fields, on set-up and on the invitation page | "This password is too easy to guess. Choose another." at the password field and tied to it; every field as typed; focus in the password field; the line goes when typing there | Browser test on each page, and client test |
| E02-REQ-16 | The form sent with Enter from the password field, then sent again and refused again | A live region that was on the page before the reply takes the line anew each time | Browser test on each page |
| E02-REQ-17 | The set-up page | The hint reads as the epic's Notes give it | Browser test |
| E02-REQ-19 | `THIRD_PARTY_NOTICES.md` | The list's source, commit, licence and copyright line | Read |
| E02-REQ-14, after no answer | Accepting with no answer; then a refused password; then an answer that the link no longer works | At the end, that the account may already exist, not that the link no longer works | Browser test |
| INV-1 | A refused password that appears nowhere else, such as a run of 20 letters from q, sent on both routes | Found in no reply, runtime log line or activity entry, in any letter case | Server test, with the present ones that look for secrets |
| INV-2, and the epic's boundary on the browser | The server while it refuses; the files built for the browser | No outgoing request; the list is in no browser file: neither `passwordpassword` nor any of ten entries that the test names, chosen because the app's own text does not use them | Server test; test of the built files |
| Set-up on a self-hosted server | The built server under workerd: a common password, then the usual one | Refused with the fixed line, then set-up is done | `npm run smoke:selfhost` |

Verify: On a fresh installation, set-up with the right code refuses passwordpassword and 123456789012 with the fixed line, then finishes with another password and the same code; an invited person is refused in the same way and then joins with the same link.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-fixes/tickets/epic-common-passwords-are-refused/epic-common-passwords-are-refused.md, sections Requirements, Boundaries and Notes (the rulings)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-12)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md (S-25, S-27 and My account)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)
- list — https://github.com/danielmiessler/SecLists/tree/2026.2/Passwords/Common-Credentials

## Notes

- Risk: medium. A fault here could keep a person from setting any password, or use up a set-up code; no stored data changes.
- Open question: may the builder download the one file that the epic names (8.6 MB, from GitHub), and the fallback (8.8 MB) only if the first falls short? For the product owner, before the build. No agent downloads a file without that yes. The builder then puts the file outside the repository and checks its size and hash before use.
- Where a password is set, for this story: the handlers `setup` and `acceptInvite` in `site-studio/server/api/handlers.ts`; the pages `SetupPage.jsx` with `setupClient.js`, and `InvitationPage.jsx` with `invitationClient.js` and `invitationRules.js`.
- `passwordField` in `site-studio/shared/setup.ts` also runs in the browser, so the list must not be reached from `shared/` or `src/`. The browser needs only the refusal's code and message in `shared/refusal.ts`.
- Git writes text files with Windows line ends on this computer, so whatever reads the list must not leave a carriage return on each entry.
- The pages show a refused password only for `invalid_input` today. For a code it does not know, set-up says "could not be completed", and the invitation page says that the password may not have been set.
- Set-up and the invitation page move the focus before the error line is drawn; `NewPasswordForm.jsx` waits for it. A live region may go into the shared `Field`, but only for the pages that ask for it.
- Existing tests: `setup-rules.test.ts` expects the shared field to take `abcdefghijkl`, `123456789012` and 12 spaces. That stays right, because that field still does; add a comment that the server refuses them. `invitation-page-text.test.ts` and `invitation.spec.mjs` type `abcdefghijkl` only to see the live rules, and a few use 12 or 128 of one letter (`setup-rules.test.ts`, `invitation-page-text.test.ts`, `setup-client.test.ts`) only on the shared field or the page. The other tests, the smoke scripts, the acceptance runs and the manual's scripts use passphrases or random values that neither shape rule refuses. The builder runs every fixed one, `correct horse battery staple` first, against the finished list, changes any that it holds, and says so.
- To record in the result file: the source, licence and hash; entries read, left out by each rule and taken; the line of the last one taken; the size of `dist/worker/index.js` before and after, also compressed; and the time the first check takes.
- The two records named in the epic's last decision (AD-12 and `cloudflare-limits.md`) are changed here.
