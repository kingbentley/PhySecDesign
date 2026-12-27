---
ticket: 12
title: 'Story 1.17: pull request 34, review round 2'
type: 'bugfix'
created: '2026-12-18'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** On the Settings page a read that started before a test message was refused for the limit, refused as stale, or not answered can remove that test's line (CodeRabbit, pull request 34). And `browser-tests/invitation.spec.mjs` "a link opened at /invite/ shows the invitation…" failed once in CI in Chromium.

**Approach:**

1. Count every test answer, so a read begun before one keeps the line, without showing an older Email state than the read holds. A newer version still replaces the group. Round 1's two tests stay as they are and pass.
2. Find whether the failed test is flaky or a real fault, with evidence; fix a cause if there is one. No retry and no longer timeout.

**Out:** visible wording, security and access rules, Jira, `sprint-status.yaml`, the other deferred line (a read older than a Reload).

</frozen-after-approval>

## Implementation Notes

- **Workflow:** `bmad-build`, one-shot route, as in round 1.
- **Item 1:** two counts. `testedCount` (answers that say what became of the group) still decides whether a read is thrown away, here and in `readEmailState`. `testAnswerCount` (every answer) makes `read` keep the shown group but take the read's state. One count for both, as CodeRabbit suggested, would throw away the read after an earlier test, the case round 1's comment names.
- **Item 2, what CI shows:** the log holds no network error, and the trace was not downloaded. It shows 47 refused handshakes (`CertificateUnknown`) in that test, against 17 in the same test on the previous push; the last came 0.7 seconds in, and nothing after.
- **Item 2, locally:** `invitation.spec.mjs` in Chromium failed in two of three runs, at two other tests: once `net::ERR_NO_BUFFER_SPACE` on a script chunk at the first page, once `net::ERR_TOO_MANY_RETRIES` on `invitation-*.css` ("The invitation page could not be loaded"), with 39 refused handshakes where that test has 18. A probe that only opened `/invite/` failed the same way twice in 144 loads, with 42 and 58 refused handshakes where a load has about 20.
- **Item 2, the fix:** Chromium starts with `--ignore-certificate-errors`. The refused handshakes then fell from about 20 a load to none, which is the evidence; the probe also passed 70 of 70, too few on their own to show a rare failure gone. The servers are this machine's own and `ignoreHTTPSErrors` already accepted the certificate; only the test browser is affected.
- The invitation and reset pages still have no second try of their code, as the other pages have (`deferred-work.md`, story 10.1): not added, since the cause was elsewhere.

## Review Triage Log

One pass, asked for on `opus` at medium effort (the tool does not report what ran). Ten findings, none serious. The patches made after it were tested, not reviewed again.

- 1, 2 (low, defer): a read that arrives while a test is on its way, or after something was typed, leaves the older state shown. Older than this round; `deferred-work.md`. The comment now names the case.
- 3 (low, defer): a read can still remove the line of a save that was not answered `saved`. Older than this round; `deferred-work.md`.
- 4 (low, patch): the comment in `sendTest` claimed too much; it now names the read older than a Reload, which stays deferred.
- 5 (low, patch in part): the stale case now checks that Reload stays. The read older than a Reload's version and the other refusals have no test of their own: by reading they hold.
- 6 (false): the file's time limit is 180 seconds a test, not 30.
- 7, 8 (low, patch): the records say what was seen in CI and what was not, and rest on the handshake counts.
- 9 (low, patch): `style-capture.spec.mjs` now points to the cause found here.
- 10 (closed): this log.

## Orchestrator's verdicts (2026-12-18; Claude, accepted on Kevin's instruction)

Checked by reading the report and the whole diff of `01ed942`; the session's checks were not run again (the merged tree equals the tested tree).

- Item 1: accepted. Two counts instead of CodeRabbit's one is the right call: one count would discard the read that follows an earlier test. The new browser test was reported failing without the fix; not seen failing by me.
- Item 2: accepted. `--ignore-certificate-errors` reaches the test browser only, against this machine's own servers whose certificate `ignoreHTTPSErrors` already accepted; no retry and no timeout was added. The cause in CI is inferred from handshake counts; the CI trace was not read. The first whole Chromium run with the flag is CI's on this push.
- Review findings 1 to 3: deferral accepted; older than the story's pull request, corrected by the next read or Reload, recorded in `deferred-work.md`.
- Findings 4, 5, 7 to 10: accepted as patched. Finding 6: false, accepted.
- Not run: `npm run test:server` (no server code changed), the rest of the browser suite, `smoke:selfhost`.
