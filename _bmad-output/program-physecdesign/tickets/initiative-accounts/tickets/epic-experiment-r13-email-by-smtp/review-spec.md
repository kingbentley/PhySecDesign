# Story 1.18: spec review (2026-12-18)

Three read-only review subagents, each started with model `opus` at medium effort (the product owner's instruction). Each reported Opus 5.5 (`claude-opus-5-5`). None could see its effort level, so medium is what was asked for, not something they confirmed. They read the first draft, which had eight builds and 23 decisions; build 1 is now 1a and 1b.

- **R1**, an attacker of the connection, the mail server, the saved password and the real run: 11 findings (2 high, 6 medium, 1 low to medium, 2 low).
- **R2**, completeness and traceability: 15 findings (3 high, 8 medium, 4 low).
- **R3**, edge cases and buildability: 14 findings (4 high, 7 medium, 3 low).

| Finding | Verdict | Where |
|---|---|---|
| R1-1, R3-4 high: an odd reply after the closing dot counted as "nothing sent" | Applied: from then on only a whole 250, 4xx or 5xx counts; a surplus reply before it ends the attempt | SPEC.md; build 1b |
| R1-2 high: the gate could pass on Cloudflare with no certificate checking | Applied: refusing a wrong certificate, for both forms, is a condition of the pass, tried with a made-up password. An untrusted authority on Cloudflare stays not shown | D-1; build 4 |
| R1-3 medium: the point of no return was not defined for the write itself | Applied: the moment before that write starts | SPEC.md; build 1b |
| R1-4 medium: the self-hosted half leaves the mailbox password on disk | Applied: temporary folder, email saved Off and all deleted, also on an interrupt; the "memory only" sentence corrected | D-1; build 4 |
| R1-5 medium: a typing mistake in the host gives the password away | Applied: the host is fixed by D-2's ruling | D-1; build 4 |
| R1-6 medium: words from before encryption shown as the server's | Applied: only its number is shown. This is narrower than the story's line, and D-9 says so | D-3, D-9; build 1b |
| R1-7, R3-11 medium: a password can slip past the cleaning | Applied: such characters are refused in a password; lines joined, numbers and spaces ignored in the search. Not applied: showing only the number for a refused sign-in, which would lose the story's most useful answer | D-7, D-9; builds 2, 3 |
| R1-8 medium: anyone can drive repeated bad sign-ins | Applied as a ruling to make | D-25; D-11 |
| R1-9 low to medium: the account-timing hint grows | Recorded. `Date` is not rounded: the receiving server stamps its own time | D-10, limit 12 |
| R1-10 low: the line break rule missing from its build | Applied | builds 1a, 1b |
| R1-11 low: a password can outlive the choice of SMTP | Applied: every save deletes what is not its own | D-14; build 2 |
| R2-1 high: the failed gate has no build | Applied | D-1, D-22; build 4b |
| R2-2 high: D-11 changes the product owner's ruling; D-15 a standing rule | Applied: both are theirs now | D-11, D-15 |
| R2-3 high: sockets are outside AD-16's list | Applied as a ruling to make | D-24 |
| R2-4 medium, R3-12 low: a dropped connection reads "could not be reached"; every refused sign-in blames the password | Applied: a new outcome, "connection lost", and the sign-in line only for 535 | D-9; `wording.md`; build 1b |
| R2-5 medium: evidence lines 3 and 4 dropped after a failure | Applied: made once and recorded | trace; build 4b |
| R2-6 medium: the account's plan is recorded | Applied; checked in story 1.2's acceptance record | D-1 |
| R2-7 medium, R3-1 high: leaving an unknown service cannot be logged | Applied: "Unknown service", as an earlier value only | D-14; `wording.md`; build 2 |
| R2-8 medium: the invite panel's key line speaks of a service key | Applied: one line for every service, which changes an approved line of story 1.17 | `wording.md`; build 7 |
| R2-9 medium: D-1 does not name everything used | Applied | D-1 |
| R2-10 medium: no plan if Cloudflare's log lacks the reason | Applied: a ruling before build 6, with the proposed text | `wording.md`; build 4 |
| R2-11 medium: criterion 15's test has no page | Applied: two halves named | trace; D-20 |
| R2-12 low: no starting form of encryption | Applied: from the start, port 465 | D-4; build 6 |
| R2-13 low: the real `HOST_KIND` never checked | Applied | builds 4, 5 |
| R2-14 low: the `EHLO` name in no decision | Applied, with a neutral name and a fallback | D-12; build 1b |
| R2-15 low: this file missing; two verdicts not logged | Applied | this file; `.memlog.md` |
| R3-2 high: a committed save can answer an error | Applied: up to 7 changes, in a stated order | build 2 |
| R3-3 high: "not working" needs more than the reply | Applied: one place in the store, five users named | build 2; `brownfield.md` |
| R3-5 medium: build 1 needed a part of build 3 | Applied: in build 1a | build 1a |
| R3-6 medium: the HTTP cases cannot work on the delivered network | Applied | build 5 |
| R3-7 medium: two files that break were not named | Applied; the page hides SMTP until build 6, with a test | build 2 |
| R3-8 medium: the given clock cannot be cancelled | Applied | build 1b |
| R3-9 medium: build 1 too large | Applied: split | builds 1a, 1b |
| R3-10 medium: the tests' start and stop left open | Applied | build 1b |
| R3-13 low: the sweep of host names undefined | Applied | build 1b |
| R3-14 low: the invite panel wrong until build 7 | Applied: said in build 3; nothing is merged before then | build 3 |

## Check review

One more read-only subagent, on `opus` at medium effort as asked, read the corrected parts against the code. It reported Opus 5.5 and could not see its effort level. It found every finding marked Applied where the table says, and ten new problems (2 high, 5 medium, 3 low), all applied:

| Finding | Where |
|---|---|
| C-1 high: D-11 forbade a retry that builds 1b and 3 make (a 4xx at the sign-in) | D-11 |
| C-2 high: a secret this version cannot name would roll the save back | D-14; builds 2, 4b |
| C-3 medium: a refused certificate could count where that form never worked | D-1; build 4 |
| C-4 medium: no rule when only one form delivers | D-1; build 4 |
| C-5 medium: an acceptance could erase why email stopped, and a late refusal undo a good test | build 3 |
| C-6 medium: no true line for email that stopped | `wording.md` |
| C-7 medium: Cloudflare's log looked at after the Workers are gone; log lines that stay | D-1; build 4 |
| C-8 low: D-1 promised too much about the clean-up | D-1; build 4 |
| C-9 low: two rules collide for a leftover secret | build 2 |
| C-10 low: `HOST_KIND` missing from 4b's removal | build 4b |

No reviewer has read these last ten corrections.
