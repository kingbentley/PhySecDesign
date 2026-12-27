---
ticket: 10
title: 'Story 1.18: pull request 35, review round 1'
type: 'bugfix'
created: '2026-12-19'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Pull request 35's first CI run (50557654629) failed in two jobs, CodeRabbit left 14 threads, and Codacy reports 48 new issues.

**Approach:** Find each CI failure's cause and fix it; judge every thread and issue, fix the real ones together in one commit, and give a reason for the rest.

**Out:** product behaviour, access rules and visible sentences beyond what a finding needs; accepted limits; Codacy settings; any reply on GitHub; Jira.

</frozen-after-approval>

## Implementation Notes

- **Workflow:** `bmad-build`, one-shot route; `bmad-quick-dev` is not installed.
- **CI, the self-hosted email check:** reproduced under Linux (WSL, Ubuntu 24.04, workerd 1.20261117.1). The log comes in time, in other words. Windows: `invalid peer certificate: NotValidForName`. Linux: `invalid peer certificate: certificate not valid for name "127.0.0.1"; certificate is only valid for DnsName("other.test")`. `UnknownIssuer` and `InvalidContentType` are the same on both. The check, and the acceptance script's search of workerd's log, now take either wording, and the check prints the words it saw. The README names only `NotValidForName`: a question for the product owner.
- **CI, the masked fields:** reproduced in Chromium 1243 on the same Linux. Pictures of one field differ now and then by 1 of 255 in 7 colour values, all within 8 points of the left edge, where the rounded border is. It happens with the same value drawn twice, so it is neither the value, the discs nor the font. The test now compares the decoded pictures: alike is at most 2 of 255 apart, and unmasked text must be more than 100 apart by the same measure.
- **`AUTH PLAIN`:** a command that would pass 512 bytes is sent in two lines (RFC 4954, section 4). A 5xx reply to its first line counts as a refused sign-in, as for `AUTH LOGIN`, so it stops email (D-25).
- **Ruled already, not changed:** an address with other than ASCII characters is sent as it is (D-12); email shown as working with damaged SMTP details (deferred to Epic 9); Settings' fields and its teal notice keep their own markup (story 1.21, `shared-components.md` and `class-map.md` section 7).

## Review Triage Log

One pass, the route's only layer (blind hunter), asked for on `opus` at medium effort. It reported Opus 5.5 and could not see its effort. The patches made after it were tested, not reviewed again.

- 1 README names only the Windows wording: real; the product owner's.
- 2 `sendEmailTest` waits for the rules without a limit: false in use. The page shows no test button before the same module has loaded for its read.
- 3 The question about Cloudflare's log offers only `NotValidForName`: low, rejected. Cloudflare's log gave no reason in the real run (limit 15).
- 4 Nothing asks about a message that should not arrive: low, rejected. Its subject says so, and the attempt's outcome is in the record.
- 5 A failed rename costs the attempts after it: low, rejected. The run then is not a pass, as with the two renames before it.
- 6 A connection lost on the bare `AUTH PLAIN` is not tried again: low, rejected. `AUTH LOGIN` does the same, and D-11 counts from the sign-in.
- 7 A server that refuses the two-line form stops email: accepted as `AUTH LOGIN`'s rule; such a server refused the long line too. Noted above.
- 8 No test of a cut-off two-line sign-in: low, patched.
- 9 The reply's rule ties only the step to the outcome: low, rejected. The server's types hold the rest, and the finding was about the step.
- 10 An assertion in the request-limits test was swallowed: medium, patched.
- 11 Failed raw mode reads "The terminal was closed.": low, rejected. An operator's script, and nothing is asked or shown.
- 12 A late interrupt was recorded at the wrong place: low, patched, with an assertion.
- 13 The stand-in's comments were out of date, and it took a command of any length: low, patched; it now refuses a line over 512 bytes.
