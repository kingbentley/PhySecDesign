---
ticket: 7
title: 'Story 1.13, pull request 25, review round 2: a spent code learns nothing about the email'
type: 'bugfix'
created: '2026-12-09'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/.memlog.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/tickets/story-pr-25-round-1-plan.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Review round 2 on pull request 25 (story 1.13, `story/1.13` at `e9b29b6` into `develop`) has one CodeRabbit finding, minor, security, which Kevin ruled to fix. In `adminRecoveryMatched` (`site-studio/server/api/handlers.ts`) the email-dependent password rule runs whenever the entered code matches the secret's stored hash. A used, expired or replaced code still matches that hash, so its holder can send a password equal to the account's email and get the uncounted `invalid_input` for `password`, while any other password reaches the attempt and gets the spent-code refusal. That tells a spent-code holder, uncounted, whether a guess equals the email, which D-8 does not allow.

**Approach:** A matched code that is not live gets its liveness refusal, as the store answers it today with a good password, before any password rule is looked at, whatever the password. Keep: a live correct code with a weak password is refused `invalid_input` for `password`, costs no attempt and leaves the code usable (D-5); a wrong code answers the same counted `admin_recovery_code_wrong` for every password the schema accepts (round 1); a matched attempt is never held by a wait or the cap (D-19); the hash queue's room is checked first; nothing after the attempt runs for an unmatched code; a spent code's weak-password and good-password answers are the same code and the same count. Update the comments on `adminRecoveryMatched` and `adminRecoveryUse`; add route tests for a used, an expired and a replaced code (the email and a good password: the same answer and count); show by a mutation check that the new test fails on the old order. One commit, nothing pushed, no thread touched, no Cloudflare call.

</frozen-after-approval>

## Implementation Notes

- Workflow: `bmad-build`, one-shot route, as rounds 1 and the whole-story fix. Worktree `story-1-13-pr-round-2-941e57`, branch `claude/story-1-13-pr-round-2-941e57`, cut from `story/1.13` at `e9b29b6abfc68de47ab7d85f5cd7b1684f106bd1`. No sprint-status change: a review fix inside story 1.13.
- **Choice: the password's refusal moved into the object's attempt, after every liveness refusal.** The handler still runs `passwordRules` with the secret's email only for a matched code (round 1), but now passes the result to `adminRecoveryAttempt` as `passwordRefused` instead of answering from it. In `adminRecoveryStore.ts` `attempt` (new step 4 in the header) the flag is checked after the set-up, clock, replaced (both D-4 paths), mismatch and used-or-expired refusals, and before the new code is made current and before `countAttempt`; it answers `invalid_input` naming `password`, uncounted, writing nothing. Why this one: (a) running the attempt first and the rules after was ruled out because `countAttempt` counts a matched attempt too, so a weak password would cost an attempt (D-5); (b) a separate read-only liveness call would add an object round trip to every matched use, in one branch only; (c) expiry from the secret alone cannot tell used or replaced. With the flag, every matched use makes the same one attempt call, as a good password does, so a spent code's answer, count and calls are the same for every password.
- Rollout and backstop (review findings 1 and 2): the key is sent only when true, so the read, a good password and a wrong code send the input an object on the previous code accepts while it keeps running for minutes after a deployment (R11, AD-20); the schema takes it as optional. After an attempt that answered a ticket, the handler still refuses a flagged password itself, so a password breaking the rules never reaches the hash even if an object ignored the flag.
- Behaviour changes, accepted: a weak password with a correct, live code now costs one non-retried attempt call (still uncounted and writing nothing), where round 1 asked no object, so a bare reset there gives a transient error instead of the password's refusal; a never-seen live code refused for its password does not become current (the current code stays); with set-up open the attempt's `admin_recovery_account_unusable` answers before the password's refusal. During an old object's rollout window, a weak password is refused by that object's strict schema as `invalid_input` (the unknown key), for minutes only.
- Timing left: for a spent code every password follows the same path (the compare, `passwordRules`, one attempt call that refuses before reading the flag); the only password-dependent work is `passwordRules` itself (length and email comparisons on the entered text, microseconds against a Durable Object round trip). Live code: a weak password answers after one call, a good one after the attempt, info, hash and use; only a holder of the live code can see that, and the read already shows that holder the account.
- Files: `site-studio/server/api/handlers.ts` (`adminRecoveryMatched` and its comment, `adminRecoveryUse`'s comment), `site-studio/server/installation/adminRecoveryStore.ts` (header step 4, the input schema, `attempt`), `site-studio/server-tests/admin-recovery-routes.test.ts` ("Weak password" now expects the one attempt call and nothing written, for a never-seen and for a current code; new "No email probe with a spent code": used, replaced, expired never seen, expired after seen; four passwords each, the same answer, one attempt call each, nothing counted or written), `site-studio/server-tests/admin-recovery-store.test.ts` (new "Password refused": live never seen, live during a wait, unmatched ignores the flag and gets the wait, the D-4 never-seen older code with the same one write, used, replaced, expired, clock; `refusedOr` now keeps a refusal's field).
- Mutation checks: with round 1's order put back in the handler, the new spent-code route test fails ("used: password 0", 400 `invalid_input` instead of 409 `admin_recovery_not_issued`), as does "Weak password"; with the object's flag check removed, "Password refused" and "Weak password" fail. Code restored after each.

## Review Triage Log

One Blind Hunter layer (the one-shot route's review), a subagent started on model `opus` at effort `medium`, Kevin's instruction; the model and effort were set at launch. Floor 5 (21.9 kB); 11 findings.

1. The Worker no longer enforces the password rule itself: an object answering a ticket despite the flag would let a weak password be hashed and written — **medium, patched**: backstop `if (passwordRefused) return invalidField("password")` after a successful attempt.
2. Rollout: the strict schema of an object still on the previous code refuses the new key, so every recovery read and use fails for minutes — **medium, patched**: the key is sent only when true; the reason is in the schema's comment.
3. The D-4 path (a never-seen code expiring no later than the live current one) is untested with the flag — **low, patched**: store test case, the same refusal and the same single write whatever the flag.
4. The handler comment's "every path makes the same one attempt call" was wrong, and the new cost of a weak password (one non-retried call) was hidden — **low, patched**: reworded, trade-off stated.
5. Two behaviour changes not recorded (set-up open answers first; a refused never-seen code does not become current) — **low, patched**: in the store header and above; the route test already shows nothing is written for the never-seen code.
6. The live-code route test's second loop did not check the object calls — **low, patched**.
7. The unmatched-flag store check was thin — **low, patched**: a wait case added (`ticketAt` already fails on a refusal, so the ticket was checked).
8. No test of the schema refusing a non-boolean flag or of an absent key — **low, rejected**: every existing attempt test sends no key; a non-boolean comes only from code this Worker does not have.
9. Assertion labels carried the first three characters of a test password — **low, patched**: labels use the index (no password material in output).
10. The "expired after seen" route test waits about 3 s of real time — **low, rejected**: the file's "Expired" test already does the same; a controllable clock in route tests is a larger change.
11. The spec record was thin and still in progress — **false at commit**: it was mid-workflow; finalised here.
