---
ticket: 7
title: 'Story 1.16: pull request 33, review round 1'
type: 'bugfix'
created: '2026-12-17'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit left nine minor comments on pull request 33, all about tests. Eight tests or test helpers could pass, or fail, for the wrong reason, or could print a reply in a failure message. Each comment was checked against the code, and the product owner approved fixing eight and declining one on 2026-12-17.

**Approach:** Change only tests and the story's records, in one commit.

1. `session-use.spec.mjs`, "Set-up elsewhere": wait until the held reply has reached the page before the assertions that rely on it.
2. `two-step-everyone.spec.mjs`, "Own two-step off": compare the stored invitation life with the value read before the save, not with 7, and type a different valid value.
3. `two-step-everyone.spec.mjs`, "Open page, other tab": the project list must answer 200 before the typed name is looked for, and a failure must not print the body.
4. `two-step-required.spec.mjs`, "Session really ended" (nine cases): before the confirm is released, prove a signed-out session read for "refused" and "no answer", and no session read at all for "no answer, no read".
5. `settings-require-two-step.test.ts`: a 200 reply's raw body and headers are checked for secrets too, and no failure message prints a reply or a secret.
6. `two-step-everyone.test.ts`, "Exact set": the four set-up-only routes must succeed through the Worker for the confined account, not merely avoid one refusal.
7. `two-step-everyone.test.ts`, `codesChecked`: only `signin_wait` may end the count or refuse the password; any other code fails the test. The count stays as it is, because the code answered `signin_wait` was itself checked.
8. `access-checks.test.mjs`, the two-step sweep: a column name quoted straight after a dot counts as a column.

**Declined:** stripping `//` comments after code in the same sweep. `codeLines` reads them on purpose: they can only cause a false alarm, and stripping them risks hiding code.

**Out:** application code, weaker assertions, longer limits, `sprint-status.yaml`.

</frozen-after-approval>

## Implementation Notes

- **Route:** one-shot. The product owner had ruled on every comment and nothing is irreversible. No sprint-status sync, as briefed.
- **Who wrote what:** a subagent on `sonnet` (Sonnet 5.5) wrote fixes 1 to 4 and one on `opus` wrote fixes 5 to 8, both at medium effort. The build session (Opus 5.5) read every diff, made the patches the review and the plants led to, ran every plant and check, and wrote the records.
- **Fix 4, two changes after the first draft:** the count of session reads starts at the confirm's own request event, so no read is missed in between; and every case checks that the page had not given the confirm up, because its own read after 15 seconds could otherwise satisfy the wait.
- **Fix 1 goes a little further than the comment:** see S1 and S2 below.
- The plants and the checks are in `evidence.md`, section "Pull request 33, review round 1 (2026-12-17)".

## Review Triage Log

Two passes on `opus` at medium effort: the Blind Hunter (BH1 to BH13, in its order) and a reader of the tests' soundness and secrets (S1 to S6). None was high or medium. The patches made after the review were not reviewed again; the plants and the final runs cover them.

- BH1, S3 (low, patch): a refusal that is not JSON would be quoted by the parser's error in `refusalOf`. `save` now checks that the text parses first.
- BH2 (low, reject): most saves pass no secrets to search for. The one test that owns criterion 15 passes them all, for refusals and for the success.
- BH3 (low, reject): a schema mismatch no longer names the field. Wanted: the message says only which check failed.
- BH4 (low, reject): "Exact set" does not check that the confirm ends the confinement. "Set up, then free" in the same file does.
- BH5 (low, reject): `codesChecked`'s precondition is only in its comment. Every caller compares an exact count, so a misuse fails there.
- BH6 (low, patch): the comment now says what the cap on tries answers.
- BH7, S4 (low, patch to the comment): `row["two_step_required"]` is not seen; listed as a limit. Nothing in `server/` or `shared/` uses it, and widening the pattern goes past the ruling; passed on as a note.
- BH8 (false): the skipped forms are tested, in "does not read the rule's own file, a comment, a name quoted alone…".
- BH9 (low, patch): "Own two-step off" compares the whole stored group.
- BH10 (low, patch in part): the wait has a 10-second limit, so it fails on its own line.
- BH11 (low, patch): the result of `finished()` is checked.
- BH12 (closed): the records were still to be written.
- BH13 (low, patch): the comment re-wrapped.
- S1 (low, patch): the held read outlived the page's 5-second limit on a slow machine. It is held across the confirm alone, and the test names the cause.
- S2 (low, patch): the session-ended checks could run before the follow-up read's answer. They now come after the set-up dialog has closed.
- S5 (low, reject): a column quoted with escapes inside a double-quoted string is seen, although the comment's plain form is not. It errs on the safe side.
- S6 (low, reject): a sentence that ends just before a quoted name, in a string or a comment after code, is now a false alarm. It fails loudly, and no such text exists.
