# Story 1.19: spec review (2026-12-19)

Three read-only review subagents, each started with model `opus` at medium effort (the product owner's instruction, D-1). Each reported Opus 5.5 (`claude-opus-5-5`). Two could not see their effort level; R3 saw a number it could not match to a name. So medium is what was asked for, not something they confirmed. They read the first draft, which had 14 builds and 26 decisions.

- **R1**, an attacker: 14 findings (6 medium, 8 low). It found no way for a token to reach a person-only or administrator-only route, and none round the origin rule.
- **R2**, completeness and traceability: 14 findings (1 high, 6 medium, 7 low).
- **R3**, buildability: 13 findings (1 high, 7 medium, 5 low).

| Finding | Verdict | Where |
|---|---|---|
| R1-1 medium, R2-1 high, R3-1 high: at exactly 24 hours a retry could be applied twice | Applied: one clock reading for age, lookup and deletion; a row goes only after 24 hours | build 8; D-7 |
| R1-2 medium: self-hosted without an address, the forgeable header was believed again | Applied, in another way: the presence of `TRUSTED_PROXIES` says "self-hosted", and then the header is never read. Looking for Cloudflare's own data would have broken the tests that send the header | D-11; build 1 |
| R1-3 medium: a listed range lets every machine in it forge addresses | Applied: the con, single addresses as examples, a warning | D-11; build 1 |
| R1-4, R2-2 medium: D-3 hid that an intruder's token survives a password change | Applied: the con, a sentence beside the password change, and a new option with a box. The recommendation stays (a) | D-3; `wording.md` |
| R1-5 medium: nobody is told of a new token, without a decision | Applied as a ruling to make | D-27; limit 13 |
| R1-6 medium: a proxy's own bearer header would lock everybody out | Applied: beside a session cookie, a bearer that is not ours is ignored | D-8; build 5 |
| R1-7 low: refusals with no limit | Applied: limits before the two-step rule; the case of access off is limit 12 | D-7; build 7 |
| R1-8 low: revoking an expired, unrecorded token left its hash | Applied | builds 3, 4 |
| R1-9, R2-8 low: uses of the session missing from the list | Applied: one helper for every use (six, after C-5) | `brownfield.md`; build 5 |
| R1-10 low: the password ticket's checks not stated | Applied | build 3 |
| R1-11 low: the address check missed some server addresses; a token in the path | Applied; the path is limit 11 | D-12; build 5 |
| R1-12 low: a name that shows nothing or turns text round | Applied | D-16; builds 3, 10 |
| R1-13 low, R3-8 medium: a session's `operationId` undefined | Applied: refused (R1's answer; R3 would have ignored it) | D-13; build 8 |
| R1-14, R3-12 low: refusals without a code | Applied | D-7; build 5 |
| R2-3 medium: the reset and recovery pages do not say that tokens ended | Applied: two changed lines | `wording.md`; build 12 |
| R2-4 medium: D-10 is the product owner's | Applied, with its two departures | D-10 |
| R2-5 medium: no rename changes a criterion | Applied: Flag | D-5; trace 36 |
| R2-6 medium: build 10 depends on D-3 | Applied | build 10 |
| R2-7 medium: D-8 chooses between two criteria | Applied: Flag | D-8; trace 34 |
| R2-9 low: the number of new codes | Applied | D-7 |
| R2-10 low: the order of the screens | Applied: 10 after 9 | D-26 |
| R2-11, R2-12, R2-13 low: missing or unclear texts | Applied | `wording.md`; D-4 |
| R2-14 low: this file missing | Applied | this file |
| R3-2 medium: the test change ran inside a repeatable read | Applied: an operation of its own | build 8 |
| R3-3 medium: the Kind filter changes in build 3 and its test breaks | Applied | build 3 |
| R3-4 medium: actors and marks of entries not stated | Applied: a table | build 4; D-18 |
| R3-5 medium: the order of Create's checks needed an interface | Applied | build 3 |
| R3-6 medium: build 3 too large | Applied: the administrator's half is build 4b | build 4b |
| R3-7 medium: guards not named | Applied | build 8 |
| R3-9 low: the test address list | Applied | build 10 |
| R3-10 low: the alarm's known trap | Applied | build 4 |
| R3-11 low: 80 emoji would end in an error | Applied | build 3 |
| R3-13 low: a log line at every request | Applied | build 1 |

## Check review

One more read-only subagent, on `opus` at medium effort as asked, read the corrected parts against the code. It reported Opus 5.5 and saw an effort number without a name. It found the corrections in place but for two, and nine problems (3 medium, 1 low to medium, 5 low), all applied:

| Finding | Where |
|---|---|
| C-1 medium: a lower maximum could make an old token vanish from the list at once | build 4 |
| C-2 medium: who records a token found past its expiry; build 3 lacked the kind | builds 3, 4; D-18 |
| C-3 medium: nothing stored that an expiry was shortened | D-15; builds 3, 4 |
| C-4 low to medium: behind a proxy with its own bearer, an ended session goes unnoticed | stated: D-8, limit 14, README |
| C-5 low: a sixth use of the session | `brownfield.md`; build 5 |
| C-6 low: `null`, or a deleted line, would bring the forgeable header back | build 1 |
| C-7 low: the log's writer has its own list of actors | build 3 |
| C-8 low: a My account sentence under the wrong build | `wording.md` |
| C-9 low: `.memlog.md` behind | `.memlog.md` |

No reviewer has read these last nine corrections.
