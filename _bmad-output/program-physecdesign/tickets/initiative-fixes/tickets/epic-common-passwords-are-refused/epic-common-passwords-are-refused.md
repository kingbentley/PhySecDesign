---
tracker_id: "SCRUM-413"
type: epic
title: "Story 12.2: Common passwords are refused"
parent: "initiative-fixes"
covers: ["R1", "R3"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/app-review-2026-12-23/app-review-2026-12-23.md", "_bmad-output/program-physecdesign/sprint-change-proposal-2026-12-23-fixes-from-review/sprint-change-proposal-2026-12-23-fixes-from-review.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md"]
companions: []
after: []
invariants: ["INV-1", "INV-2"]
refined: true
risk: medium
status: done
---

# Story 12.2: Common passwords are refused

## Description

As an administrator, I want passwords that attackers try first to be refused, so that a person cannot protect an account with one of them.

## Outcome

A person cannot protect an account with one of them.

## Invariants

- **INV-1 — Never repeated:** The server shall put no part of a refused password in a reply, a log line, an activity entry or an error.
- **INV-2 — Never sent out:** The server shall check a password without a request to any other service.

## Requirements

"The five places" are every place where the password of an account is set, found by reading the code on 2026-12-27: set-up, accepting an invitation, changing it in My account, a reset link (an administrator's or an emailed one), and administrator recovery. Nothing else makes a password hash for an account.

**What is refused**

- **E02-REQ-01 — In the list (parent R3):** WHEN a new password sent at one of the five places equals an entry of the list, the server shall refuse it.
- **E02-REQ-02 — One repeated character (parent R3):** WHEN every character of a new password is the same, the server shall refuse it.
- **E02-REQ-03 — A simple run (parent R3):** WHEN a new password is a simple run from its first character to its last, the server shall refuse it. A simple run is either of these, in one direction throughout:
  - the digits 0 to 9, each one more than the digit before it, or each one less, where 9 is followed by 0 or by 1 going up, and 0 or 1 is followed by 9 going down;
  - the letters a to z, each the next in the alphabet, or each the one before, where z is followed by a going up and a by z going down.
- **E02-REQ-04 — Compared as a whole (parent R3):** The server shall compare the whole password as it is hashed (NFKC), ignoring only the difference between capital and small letters.
- **E02-REQ-05 — Not refused for a part (parent R1):** IF only a part of a password is in the list, repeats a character or is a run, THEN the server shall not refuse it for that.
- **E02-REQ-06 — The list (parent R3):** The server build shall hold at least 10,000 different common passwords of 12 characters or more, counted as they are compared.
- **E02-REQ-07 — Shortest password (parent R1):** The server shall keep 12 characters as the shortest password allowed, whether or not two-step verification is on.

**The refusal spends nothing**

- **E02-REQ-08 — Set-up (parent R1):** WHEN set-up is refused for its password, the server shall count no attempt with the set-up code and leave the code usable.
- **E02-REQ-09 — Invitation (parent R1):** WHEN accepting an invitation is refused for its password, the server shall create no account and leave the invitation usable.
- **E02-REQ-10 — Password change (parent R1):** WHEN a password change is refused for the new password, the server shall count no sign-in attempt, end no session and leave the old password in force.
- **E02-REQ-11 — Reset link (parent R1):** WHEN the use of a reset link is refused for its password, the server shall leave the link usable, the old password in force, and every session and access token as it was.
- **E02-REQ-12 — Administrator recovery (parent R1):** WHEN the use of a live, correct recovery code is refused for its password, the server shall count no attempt and leave the code usable, and the old password, two-step verification, every session and every access token as they were.
- **E02-REQ-13 — What no longer works is told first (parent R1):** IF set-up is already complete, or the session, invitation, reset link or recovery code no longer works, THEN the server shall answer that instead of the refusal of the password.

**What the person sees**

- **E02-REQ-14 — The refusal (parent R1):** WHEN a new password is refused by E02-REQ-01 to 03, the page shall show "This password is too easy to guess. Choose another." at the field of the new password.
- **E02-REQ-15 — Ready to correct (parent R1):** WHEN that refusal is shown, the page shall keep everything typed and put the focus in the field of the new password.
- **E02-REQ-16 — Announced (parent R1):** WHEN that refusal is shown, the page shall announce it to a screen reader, also when the focus was already in that field.
- **E02-REQ-17 — Set-up's hint (parent R1):** The set-up page shall not say that a password has no other rules than its length and the email.

**What stays**

- **E02-REQ-18 — Passwords in use (parent R1):** The server shall accept a password already in use, whether or not it is in the list, wherever a present password is asked for.

**Records**

- **E02-REQ-19 — Source and licence (parent R3):** The third-party notices shall name the list's source, version, licence and copyright line.
- **E02-REQ-20 — Manual (parent R1):** The user manual shall say, for each of the five places, that a password that is easy to guess is refused and what to do then.

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | Common passwords are refused at set-up and when accepting an invitation | E02-REQ-01 to 09, 13 to 17, 19 | INV-1, INV-2 |
| 2 | Common passwords are refused when a password is changed, reset or recovered | E02-REQ-01, 10 to 16, 18, 20 | INV-1, INV-2 |

E02-REQ-01 and 13 to 16 are in both stories, each for its own places.

## Source criteria

As an administrator, I want passwords that attackers try first to be refused, so that a person cannot protect an account with one of them.

Covers: FR-67, NFR-5 (accounts).

**Core behaviour**
- A new password found in a list of common passwords is refused at set-up, when accepting an invitation, when changing a password, when using a reset link and in administrator recovery.
- The refusal reads "This password is too easy to guess. Choose another."
- A password made of one repeated character, or of a simple run such as 123456789012, is refused in the same way.
- The comparison ignores the difference between capital and small letters.
- The check runs on the server with a list held in the build, and nothing about the password is sent to another service.

**Refusals and edge cases**
- A password already in use keeps working until it is changed.
- A refused password is not repeated in the reply and is not logged.

**Limits and values**
- The list holds at least 10,000 common passwords of 12 characters or more. (CH-03 · value)
- The shortest password allowed stays 12 characters, whether or not two-step verification is on. (CH-04 · value)

**Evidence to record**
- The source and licence of the list, and the size it adds to the server build.

Notes: Found by the [app review of 2026-12-23](../../../../app-review-2026-12-23/app-review-2026-12-23.md): the finished screens accept passwordpassword and 123456789012.

## Done when

- At each of the five places, `passwordpassword`, `PASSWORDPASSWORD` and `123456789012` are refused with the fixed line, and the same request with another password then succeeds with the same code, link or session.
- A person whose password is in the list, chosen before the list came, still signs in and uses it where the present password is asked for.
- The refusal at set-up is shown once under the self-hosted runtime, with the built server.
- The number of entries, their source and licence, and the size they add to the server build are recorded in story 1's result file.
- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- Non-goal: a check against the person's name, the installation's name or the product's name, or a wider check against the email. The sources ask only for the list, a repeated character and a run. "Not the same as your email" stays as it is.
- Non-goal: a rule for keyboard rows (`qwertyuiopas`), repeated blocks (`abcabcabcabc`) or a run with something added (`123456789012!`). They are refused only when the list holds them.
- Non-goal: a strength meter, a new rule in the pages' live "Password rules", or a check in the browser. The list never reaches the browser.
- Non-goal: finding or ending passwords already in use, or asking anyone to change one.
- Non-goal: the mail server's password in Settings and a PDF's password. They protect no account here.
- Non-goal: the self-hosted recovery command (story 2.23). The refusal is in the route that both hosts share, so that command needs nothing more. A recovery command sets no password: it makes a code.
- Must not change: how long a password may be, how it is normalised and hashed, the order of the other refusals, any limit on attempts, and what the present recovery command does.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-fixes/initiative-fixes.md, section Requirements, R1, R3
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 12.2: Common passwords are refused"
- source — _bmad-output/program-physecdesign/app-review-2026-12-23/app-review-2026-12-23.md, the row on passwords
- source — _bmad-output/program-physecdesign/sprint-change-proposal-2026-12-23-fixes-from-review/sprint-change-proposal-2026-12-23-fixes-from-review.md, "Shortest password (CH-04)"
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-12
- limits — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/cloudflare-limits.md
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, S-25, S-27 and My account
- list — https://github.com/danielmiessler/SecLists/tree/2026.2/Passwords/Common-Credentials
- guidance — https://pages.nist.gov/800-63-4/sp800-63b.html, passwords

## Notes

Every decision below dated 2026-12-27 is Claude's, on the product owner's instruction of that day to weigh the options, take the recommended one and carry on. The product owner can overrule any of them.

- Decision: 2026-12-27, refined on the settled path. The criteria, architecture AD-12 and the pages of stories 1.2 to 1.13 settle the rules, and no screen is added, so no epic PRD, UX or architecture is written.

**The list**

- Decision: 2026-12-27, the source is `xato-net-10-million-passwords-1000000.txt` in SecLists, folder `Passwords/Common-Credentials`, release 2026.2, commit `145f1f45ba7bc5fd6b3966d3a79bf95654deb20e`: https://raw.githubusercontent.com/danielmiessler/SecLists/145f1f45ba7bc5fd6b3966d3a79bf95654deb20e/Passwords/Common-Credentials/xato-net-10-million-passwords-1000000.txt. GitHub states 8,557,632 bytes and the Git blob `e5e73232c8f4f53edfe9c0fd699f415da8a336e3`. That blob id is the pinned hash (`git hash-object --no-filters`); the builder also records the file's SHA-256. SecLists is under the MIT licence (copyright 2018 Daniel Miessler), which permits redistribution with its notice. The passwords were collected by Mark Burnett, who by press reports released them to the public domain in 2015; his own page could not be opened.
- Finding: 2026-12-27, a project that sorts the SecLists "Top 1000000" list by policy counts 44,149 entries of 12 characters or more in it, and only 1,404 in the NCSC's list of 100,000 (https://github.com/gsuberland/commonpasswordsbypolicy, 2021). It does not name the file it counted, so that it is this one is an inference. Nothing was downloaded or counted here.
- Decision: 2026-12-27, the fallback is `Pwdb_top-1000000.txt` of the same folder and commit: 8,755,171 bytes, blob `99665aeb16c221dfb9a258e39dd58fa37116cfdd`, made by the project Pwdb-Public (ignis-sec), MIT. Its number of entries of 12 characters or more is not documented; its average line is slightly longer than the first file's. If the first file gives fewer than 10,000, the builder adds entries from this one in the order of its lines, which its project does not describe, and records the count from each. Entries are never made up to reach the number.
- Decision: 2026-12-27, the first 20,000 entries that qualify are taken, in the order of its lines. The source says that its whole list runs from most to least common; that this file does too is an inference from its name. That is twice the criterion, and NIST says that a very long list adds little when attempts are limited, as they are here. Fewer than 20,000 is accepted down to 10,000; below that the script fails. The source says that 755,995 passwords of its whole list occurred more than once, so the builder records the line of the last entry taken: beyond about that line the entries may be passwords that only one person used.
- Changed: 2026-12-27, after the reviews of what was built, the count of 20,000 above no longer holds. The source is read up to a pinned last line, 755,994, the line before the source's last, least frequent group, cut off in the middle, begins (the order of the lines shows where). Nothing of that group is used. Why: a password so rare adds little against guessing where attempts are limited, and many entries there look like private people's names, which a repository should not carry.
- Decision: 2026-12-27, also left out, and counted under a reason of its own, is an entry that is two runs of letters joined by one "." or "_", the shape of a person's name or user name. It refuses a few harmless entries too. These rules and those below find shapes only, so an entry can still be personal.
- Finding: 2026-12-27, the list made so has 15,402 entries, above the 10,000 needed, `passwordpassword` among them from the source. The fallback, if ever needed, is now read only until there are 10,000.
- Decision: 2026-12-27, an entry qualifies when it is valid UTF-8, has 12 to 128 characters after NFKC and small letters, was not taken already, and does not look like a person's data: no "@", no web address (`http`, `www.`, or an ending such as `.com`), and not 13 to 19 digits that pass the check of a payment card number. The data was cleaned by its author, but real people chose these passwords.
- Decision: 2026-12-27, offensive entries stay. Attackers try them, and removing them would let them be used. The list is shown nowhere, and a comment or a file beside it says what it is.
- Decision: 2026-12-27, `passwordpassword` must be refused, because the review found it accepted. If the source lacks it, it is added by hand and recorded as added.
- Decision: 2026-12-27, the finished list is committed, one entry a line, made by a committed script that takes the downloaded file's path and refuses a file whose hash is not the pinned one. The downloaded file is not committed, and neither the build nor CI downloads anything. Hashes in place of readable entries were weighed: they would hide offensive words, but nobody could then check the length or the source of an entry, and the source is public anyway.
- Size: 15,402 entries, 216,226 bytes (the first list, of 20,000, was 284,161). The server build is 901,863 bytes today. Cloudflare's limits page, read on 2026-12-27, allows a Worker of 64 MiB uncompressed, 1 second to start and 128 MB of memory. The list is made ready at its first use, not while the server starts.
- The builder has to download the one file named above (8.6 MB), and the fallback (8.8 MB) only if it falls short. That needs the product owner's yes; story 1 holds the question.

**The rules**

- Decision: 2026-12-27, the comparison uses what is hashed. The present code already normalises a password to NFKC before it is measured or hashed, so full-width letters and digits are compared as plain ones. Then small letters are made, one character at a time, so that a letter with a special form at the end of a word (Σ) is treated the same everywhere. A character is a Unicode code point, as the present length rule counts. Spaces count, also at the ends, as they do in the hash.
- Decision: 2026-12-27, a run may wrap, because the criterion's own example does (…9012). After 9 both 0 and 1 are taken, so that 123456789123 is refused as well. Going down is a run too. Only a password that is a run from end to end is refused, so no passphrase of words can be.
- Decision: 2026-12-27, keyboard rows and repeated blocks get no rule. The criteria name two shapes, and every further rule refuses more than the sources ask. The list has the ones that people used most.

**Where the check runs**

- Decision: 2026-12-27, always on the server and before the new password's hash.
  - Set-up: after the busy answer and before the attempt with the code is counted, so with a common password the refusal comes before a wait, a replaced code or a wrong code is told, and none of these is counted. It says nothing about the code, since the list is public. When the password is refused, set-up's state is read, which counts nothing, and a completed set-up is told instead (E02-REQ-13).
  - An invitation, a reset link and a password change: beside the present comparison with the email. The link or session was then found good, and nothing has been counted, hashed or used up. The read of a link counts one look, as every read of it does (300 a minute for invitations and 120 for reset links, from one address).
  - Recovery: with the present password rules, which are judged only for a correct code. The installation refuses without counting, and only after it has found the code live. A wrong code stays a counted wrong code whatever the password, as pull request 25's ruling has it. A live code whose account has since stopped being an active administrator is told of the password first, as with any refused password today, and of the account at the next use.
  - Everywhere: a password that breaks a present rule (its length, or equal to the email) keeps its present refusal. The new one is given only to a password that passes those.
- Decision: 2026-12-27, the refusal has a code of its own, `password_too_common`, status 400, with the fixed line as its message and the name of the field. `invalid_input` would not tell the page which line to show. A page still open from the release before does not know the code. Its reset and recovery forms then say that the password may have been changed, though it was not; its invitation form that the password may not have been set; My account that the server could not be reached; set-up that it could not be completed. That lasts until the page or the link is opened again, so it is accepted.
- Decision: 2026-12-27, two releases. While a new release spreads, a request that reaches the old server is judged by the old rules, so a common password can still be accepted for those minutes. It then counts as one already in use.
- Decision: 2026-12-27, repeating a request. Nothing is saved by a refusal, so the same request again gets the same refusal. When an earlier request ended without an answer, the page still remembers that across this refusal, as story 12.1 has it for a refused field.

**What the pages show**

- Decision: 2026-12-27, the live "Password rules" list stays as it is and may say "Met" twice before the refusal: the page cannot know the list. The set-up page's hint is reworded to "12 to 128 characters, and not your email. A password that is easy to guess is refused."
- Decision: 2026-12-27, the line is at the field, as for every other refused password, and stays until the person types there. Moving the focus reads it out, but not when Enter was pressed in the same field, so E02-REQ-16 asks for more than the present pages do.

**Slicing**

- Decision: 2026-12-27, two stories in one lane, one pull request. The first proves the risky part, the list in the build, from set-up to the page; the second takes the places left. A story for the list alone would show nobody anything. Story 1 can be merged without story 2: the other places then behave as today.
- Decision: 2026-12-27, no closing refactor story: the stories add one list and one check, and no structure to clean up.
- Decision: 2026-12-27, story 1 adds one dated sentence to AD-12 (a new password is checked against a list held in the build) and a row for the size and start-up time of a Worker to `cloudflare-limits.md`.

**Check**

- Checked: 2026-12-27, the two stories were checked by a separate agent (Opus 5.6, started at high effort) against the sources and the code: 7 corrections and 9 suggestions. All were taken up except one: requirements that join two results with "and" stay as they are, as in story 12.1. Its question, the download, is in story 1. The corrected text was not checked again.
