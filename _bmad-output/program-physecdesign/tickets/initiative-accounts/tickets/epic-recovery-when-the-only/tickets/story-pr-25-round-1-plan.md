---
ticket: 6
title: 'Story 1.13, pull request 25, review round 1: fix the ruled findings'
type: 'bugfix'
created: '2026-12-09'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/wording.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/.memlog.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Review round 1 on pull request 25 (story 1.13, SCRUM-119, `story/1.13` at `549bb46` into `develop`) left nine threads (Codacy and CodeRabbit) and nine Codacy static annotations. The high one: the recovery use checks the password's rules with the secret's email before the code is compared, uncounted, so a caller without the code can confirm the administrator's email, against D-8. Also: the deployed acceptance runner can report PASS after an interrupt during its final sign-in, can stay alive on a descendant's pipe after a kill, measures its 60-second window on the wall clock, and can print one exit code and return another; future run records do not name the commit; the shared new-password form leaves its fields editable while sending; and Codacy reads several patterns as object-injection, timing-attack and non-literal RegExp risks.

**Approach:** As ruled by the orchestrator ("Claude, accepted on Kevin's instruction, 2026-12-09"; Kevin approved starting the round). Fix, each with tests: the use's order (no password rule before the code is matched; a correct code with a refused password still uncounted); the runner's four threads; the run record's commit and local-changes fields (the two committed records unchanged); read-only password fields while sending on both pages; each Codacy static issue by a rewrite at least as clear, or listed for Kevin to mark ignored. Rejected: the "Use a different code" action staying active while a use is in flight; the RegExp unless the rewrite keeps the length's one source. Look at the one CI failure and fix it only on a real cause in this story. One commit, nothing pushed, no thread touched, no Cloudflare call.

</frozen-after-approval>

## Implementation Notes

- Workflow: `bmad-build`, one-shot route (`bmad-quick-dev` is not in this install's catalog), as story 1.13's earlier fix round. Worktree `story-1-13-pr-round-1-c8b0fc`, cut from `story/1.13` at `549bb46`. No sprint-status change: a review fix inside story 1.13.
- Use order (`server/api/handlers.ts` `adminRecoveryMatched`, `shared/adminRecovery.ts`): the use's schema now takes the sign-in password's field (present, at most 1,024 UTF-16 units, NFKC), with no strength rule; the handler checks `passwordRules` with the secret's email only when the code matched. Final order and the D-5 reading are in the function's comment and `.memlog.md`. Route tests: "Weak password" (correct code; email, either case and spacing, too short, too long) and new "No email probe (D-8)" (wrong code with each, and a good password: the same counted refusal, one attempt each, no hash). Mutation check: with the old order the probe test fails.
- Runner (`deploy/acceptance/admin-recovery.mjs`, `admin-recovery-record.mjs`): interrupt checked in `finish`; grace expiry detaches the collectors and destroys both pipes; `clock` (monotonic) for every interval, `now` only for timestamps; exit code computed once (also in `finish`); `createSourceRevision` (git with no shell) and a `Source:` line. `two-step.mjs` is not changed. Tests in `tests/admin-recovery-acceptance.test.mjs`: interrupt during the sign-in and during the clean-up, the grace release and a normal close, the monotonic window (seen failing with wall time), an unwritable record, the source revision.
- `NewPasswordForm.jsx`: `readOnly={sending}` on both fields. Browser tests: `recover.spec.mjs` "Held password…" and "Held password, then a refused password…"; `reset-page.spec.mjs` "Held password…".
- Codacy: rewritten `scripts/recover-administrator.mjs` 108 and 122 (a `Map` and a token queue), `server/auth/setupCode.ts` 43 (`Uint8Array.from`), `src/admin/adminRecoveryClient.js` 111 (destructuring), `server/api/handlers.ts` 152 (`!secret`; and `typeof password === "string"` in the new check), `shared/adminRecovery.ts` 68 (a literal symbol pattern and a length check against `ADMIN_RECOVERY_CODE_LENGTH`). Left for Kevin: `recover-administrator.mjs` 249 ("unhandled errors in an async function": `main` catches all and prints one fixed line). No suppression comments: the repository uses none.
- CI failure (`browser-tests/invitation.spec.mjs` 392, Chromium shard 1): the run's trace shows `/assets/account-*.css` failing with `net::ERR_TOO_MANY_RETRIES`, so the invitation page showed its load failure. The known machine or runner limit in `deferred-work.md` (story 10.1); update line added. Not caused by this story; no code change.

## Review Triage Log

One Blind Hunter layer (the one-shot route's review), a subagent started on model `opus` at effort `medium`, Kevin's instruction; the effort was set at launch. 13 findings on the uncommitted diff (65.9 kB, floor 9).

1. A spent, expired or replaced code still matches the secret's hash, so its holder can learn whether a password equals the email, uncounted — **low, rejected**: whoever holds such a code already holds the email. The command prints the code on the line "Administrator recovery code for ‹email›", is run with `--email ‹email›`, and the read answered the email while the code was live. Closing it would need the object's liveness check before the password rules, which costs a correct code with a weak password an attempt, against the ruling. Recorded for Kevin in the round's report.
   - Later: reopened and fixed in pull request 25's review round 2 (`spec-1-13-pr-25-round-2.md`).
2. "Whatever the password is" overstates it: the schema still refuses an empty or over-long password, uncounted, before the compare — **low, patched**: the comments in `handlers.ts` and `shared/adminRecovery.ts` and the `.memlog.md` entry now say "every password the schema accepts". The probe test pins that the schema's refusal is the same for a wrong code and the right one.
3. D-5 (Kevin's) is changed in effect without his item-by-item ruling, and the frozen `decisions.md` has no pointer — **real, not a code fix**: the frozen files are not edited (the brief's rule). The change is in `.memlog.md` and is put to Kevin in the round's report.
4. The exit code is computed twice under a comment that says once — **low, patched**: `runFromCommandLine` prints and returns `record.exitCode`, which `finish` computes.
5. The run's `clock` fell back to wall time while the real recovery command reads the monotonic clock — **low, patched**: the default is `monotonicNow`; the stand-in world passes its own clock.
6. "Local changes" covered the whole repository, so an earlier run's uncommitted record made the next run say yes — **medium, patched**: `git status --porcelain -- . ':(exclude)deploy/acceptance/runs'` from site-studio/, and the record says what the flag covers.
7. After the grace period the child's own handle could still hold the event loop — **low, patched**: `child.unref()` in `letGo`; the test checks it.
8. Nothing showed a weak password with the correct code leaves the code usable — **low, patched**: "Weak password" then uses the code with a good password and signs in.
9. The reset-page test typed only into the second field — **low, patched**: it types into both and checks both.
10. No `aria-busy` on the form while sending — **rejected**: the button's label already changes, and `aria-busy` on the form could hold back the rules' live region; no change to the two pages' accessible behaviour beyond the read-only state.
11. The deferred-work line left the retry proposal without an owner — **low, patched**: proposed in this round's report; until ruled it stays with story 10.1's entry.
12. Two blank lines left in `adminRecoveryClient.js` — **low, patched**.
13. `parseRecoverArgs` does not type-check a value taken from the queue — **false**: the old code threw on the same input (`argv[index + 1].startsWith`), and argv from Node is always strings.
