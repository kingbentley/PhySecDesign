---
title: 'Story 1.19: pull request 39, round 2'
type: 'bugfix'
created: '2026-12-23'
status: 'done'
route: 'oneshot'
baseline_commit: 'fb32ab0'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** In CI run 51288383077, `user-detail.spec.mjs:594` failed in `webkit-iphone`: after a deactivation the Users list was read three times in all, where the test expects two.

**Approach:** Find which path makes the third read and whether the page or the test is at fault, show it by timing and not by a rerun, and fix that side, tests first.

- If the page is at fault: no change of what a person sees or reads, and the story that brought it in is named.
- The file's other tests, `user-detail-security.spec.mjs` and `user-tokens.spec.mjs` are checked for the same pattern, in the same commit.
- **Out:** any new readable sentence; the whole browser suite; pushing, and anything on GitHub.

</frozen-after-approval>

## Implementation Notes

- **Workflow:** `bmad-build`, one-shot route, read from the snapshot already rendered in the main checkout, so that nothing was written there.
- **The page was at fault.** After a deactivation, `send` in `UserDetail.jsx` asks for Users and then reads the person again. When the person answers first, they are inactive while the page's Users entry still says active. Deferred row R14 takes that for a change made elsewhere and asks for Users a second time, although the read under way already knows of the deactivation.
- **Where it came from:** R14 is story 1.11's (`5aa0cbe`). Reading the person after a deactivation is story 1.19's build 12 (`e1753ec`, for the revoked tokens), and joined the two. Before it no change of role or state was followed by a read of the person, unless it had no answer.
- **What a person noticed:** nothing on the screen. One request too many; the first answer was dropped for the second, so the count came slightly later. If the Users read after a deactivation fails, there is no accidental second try any more, as after every other change; the server stays the guard of the last administrator.
- **Shown in `webkit-iphone`, on the page as it was:** with its own timing the test passed 10 of 10. With only the second Users answer 300 ms late, 4 of 10 failed with CI's own error; the other six passed because the poll saw 2 before the third read came. The new test, which holds that answer until the person is shown, failed 10 of 10 with exactly one more Users read. With the fix, the slowed test passed 10 of 10. CI's trace and screenshot were not looked at.
- **The fix:** the page notes the version the change's reply gives as the one Users was asked for, in the mark R14 already keeps (`usersAskedFor`). Every change of role or state raises the version (`accountAdminStore.ts`), and that Users read starts after the reply, so it knows the version. R14 still asks for any other version whose role or state differs from the page's entry.
- **Tests:** the failed test is unchanged; its count of two is right, and the page now keeps to it. Two new tests stand beside it: one checks the whole order of requests with the person answering first; the other, that a role changed elsewhere before the person is read still has Users read once more. With the mark made by account alone, the second failed 2 of 2.
- **Other tests, no change needed:** the role change's exact count (`user-detail.spec.mjs:455`) has no read of the person after it; R14's own counts stand on held answers and one version; the two self tests expect no read at all; `user-tokens.spec.mjs` counts reads of the person only, or after a change that alters neither role nor state; `user-detail-security.spec.mjs` counts what is sent, and otherwise asks that a read came, not how many.
- **Left as it is, older than this story (story 1.11):** R14 can still ask once more than needed (a) after a change of role or state without an answer that did land, where the extra read has a use, since the change may land between the two reads; (b) when a link, two-step or token change made here meets a role or state changed elsewhere; (c) when a dialog closes over a person changed elsewhere. Each costs one request. No test counts reads there.
- **Checks on the final tree (Windows):** `npm ci`, `typecheck` and `build` passed; `npm test` 1696 of 1696. In `webkit-iphone` the failed test and the two new ones passed 60 of 60 (`--repeat-each=20`). `user-detail`, `user-detail-security`, `user-tokens` and `administration`: 99 of 99 in `webkit-iphone` and 99 of 99 in `chromium`. The whole browser suite and the server tests were not run.

## Review Triage Log

One pass, the route's only layer (blind hunter), on Opus 5.6 at high effort. The patches made after it were tested, not reviewed again.

- 1 The new test's title claimed that the held answer is applied, which it did not check: low, patched. The claim is gone.
- 2 The new test did not wait for the held answer, so its route could outlive the test: medium, a new source of chance failures. Patched: it waits for that answer.
- 3 The same second read after a link or two-step change when the person was changed elsewhere: true, older, one request. Low, not changed; named above.
- 4 The note said R14 sees every change made elsewhere: too strong, patched. It compares with the page's entry, so a person deactivated here and reactivated elsewhere at once is not asked for again. Older than this story.
- 5 No test that a later change elsewhere still has Users read: medium, patched with the second new test.
- 6 The note on what a person noticed left out the dropped answer and the lost second try: low, patched.
- 7 The list of what is left was incomplete: low, patched.
- 8 Three comments still described the old rule: low, patched.
- 9 The mark's key is built in two places: low, rejected. Both are in one file, and the first new test fails if they differ.
- 10 The note had no results with the fix: it was still being written. Filled in.
- 11 The failed test can still miss this fault: true, rejected. The new test beside it cannot.

## The orchestrator's verdicts (2026-12-23)

Checked by reading the session's report and the whole diff of `UserDetail.jsx`; a scan for token-shaped text found none. No check was run again: the merged tree is the tree the session tested.

- The cause (the person's read answering before the Users read after a deactivation, so that R14 asked for Users a second time; brought in by build 12) and the fix: accepted. Nothing a person sees changed.
- The failed test left unchanged, with two tests added beside it: accepted.
- The three review findings not changed: accepted for the reasons recorded.
- R14's three rarer cases of one extra Users read: left as they are, an older behaviour that costs one request. (Claude, accepted on the product owner's instruction, 2026-12-23.)
- Not verified by anyone: CI and the bots on this commit; that this order of answers caused CI's failure is concluded from the identical error, not seen in CI's trace.
