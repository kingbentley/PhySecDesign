# Story 1.17: spec review (2026-12-17)

Three read-only review subagents, each started with model `opus` at medium effort (the product owner's instruction). Each reported Opus 5.5 (`claude-opus-5-5`). None could see its effort level, so medium is what was asked for, not something they confirmed. They read the first draft, which had nine builds; the numbers below are the present ten. After the fixes the spec was checked by its author and was not reviewed a second time.

- **R1**, an attacker of "Forgot password", the reset links and the outgoing requests: 12 findings (2 high, 6 medium, 4 low).
- **R2**, completeness and traceability: 14 findings (3 high, 9 medium, 2 low).
- **R3**, edge cases and buildability: 13 findings (4 high, 7 medium, 2 low).

| Finding | Verdict | Where |
|---|---|---|
| R1-1, R2-1, R3-1 high: two messages in one run, or an administrator's link issued during a send, cancel each other and leave no working link | Applied: a link cancels only earlier ones and only while it is live; one message for an account in a run | D-7; builds 3, 4; criterion 11a |
| R1-2 high: an administrator's session can divert later reset links, its own account's included | Applied as a ruling: D-24. D-1's claim corrected. The review's point that this reaches the stolen account itself holds, but inviting a second administrator already does that | D-1, D-24, limit 15 |
| R1-3 medium: refused sends were uncounted, so calls were unlimited | Applied: a message is counted once and stays counted | D-6; builds 2, 4 |
| R1-4 medium: 200 junk requests block real ones | Applied: rows with no account are cleared first and take no place; notices are outside the cap; the rest is recorded | D-4, D-5, limit 5; build 4 |
| R1-5 medium: the owner's notice can be suppressed by using up the hour or saving the group | Applied: a notice not accepted writes an entry, and a save leaves notices waiting | D-8, D-13, D-15; build 6 |
| R1-6 medium: an administrator can flood one person | Recorded: CAP-7 now speaks of strangers | limit 11 |
| R1-7 medium: line breaks and commas in names | Applied | D-17; build 2 |
| R1-8 medium: one row's error stops the others; a null decrypt | Applied | D-12; build 4 |
| R1-9 low: "at most 15 minutes" is not certain | Applied, and recorded | D-5, limit 13 |
| R1-10 low: rolling back past build 3 | Applied: a default, and re-creation stated | D-19; build 3 |
| R1-11 low: the 5 minutes; a promise without a message | Applied in part. Not applied: a separate log event so that the guard's once-only line is not used up by the job, since the line says the same thing | D-4, D-12, limit 12 |
| R1-12 low: queue delay can show whether an email has an account to someone with an account | Recorded | limit 14 |
| R2-2 high: D-12, D-13 and the Sonnet question are the product owner's | Applied | D-12, D-13, D-25 |
| R2-3 high: build 4 too large | Applied: split into the job (4) and the request (5) | `stories.yaml` |
| R2-4 medium: retrying every 5xx breaks "never repeat a send that may have gone" | Applied: only 429 and 503 | D-3, D-4; builds 2, 4 |
| R2-5 medium: a link that may have arrived left no entry | Applied: logged as not confirmed | D-15; build 4 |
| R2-6 medium: "last accepted" and "last failure" undefined | Applied: one `recordOutcome` | build 2; `wording.md` |
| R2-7 medium: missing lines | Applied | `wording.md` |
| R2-8 medium: deferred rows 1375, 1387, 1397 | Applied | `deferred-intake.md` |
| R2-9 medium, R3-4 high: no next try when the key is unusable, so the job would loop | Applied: 60 seconds, no attempt counted | D-12; build 4 |
| R2-10 medium: "touches no secret" untrue for the Settings and invite screens | Applied: those two builds go to Opus | D-25; builds 7, 9 |
| R2-11 medium: the limits' log entries narrow CA-53 | Applied: said in D-15 | D-15, limit 16 |
| R2-12 medium: tests for criteria 20 and 7 too narrow | Applied | build 6; trace |
| R2-13 low: the Cancel button names no issuer | Applied | build 9 |
| R2-14 low: this file was missing | Applied | — |
| R3-2 high: a request late in a run can be lost | Applied: `wake` | build 4; brownfield section 7 |
| R3-3 high: `call.ts` can repeat an administrator's send across a deployment | Applied; checked in the code | builds 2, 6 |
| R3-5 medium: the server tests cannot reach a stand-in or stop a send as they are | Applied: a harness paragraph. Its parts are untried, so build 2 begins with them | build 2 |
| R3-6 medium: the sign-in page loses the boolean after a sign-out | Applied | build 8 |
| R3-7, R3-8 medium: exact-list tests not named | Applied. The list is from reading, not from a run | brownfield section 13; build 2 |
| R3-9 medium: the cap hid the "many addresses" case | Applied: the address is counted first | build 5 |
| R3-10 medium: late replies on the sign-in and invite screens | Applied | builds 8, 9 |
| R3-11 medium: "accepted" shown as "working" after a change | Applied: the reply carries the group as stored | builds 2, 7 |
| R3-12 low: retry times disagreed | Applied | D-4; build 4 |
| R3-13 low: the column value `administrator` trips the access sweep | Applied: `issued` | D-19; build 3 |

The author's own last pass found one more: a wake-up set for a retry up to 2 minutes away would have held back a new request. `wake` now takes the earlier time (build 4).
