---
ticket: 6
title: 'Story 1.16: whole-story review fixes'
type: 'bugfix'
created: '2026-12-16'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The whole-story review of story 1.16 (`3bac743`) found no way past the access rule and kept 16 findings: 2 medium and 14 low. The main one (finding 1): browser markers collected with the password alone survive the set-up confirm, so someone who has the password gets extra guesses at the authenticator code.

**Approach:** Apply the product owner's rulings of 2026-12-16 and the report's proposed fixes, in one commit.

- **Finding 1, option (a), new decision D-21:** every confirm that turns two-step verification on, owed or not, sets the account's marker floor in the deciding step and gives the confirming browser a fresh marker cookie, as the password change does. It signs nobody out. D-19 otherwise stands: a confirm that was not owed keeps its session token and the other sessions, and now sets one cookie, the marker. A refused confirm changes no floor and sets no cookie. The marker goes only into `Set-Cookie`.
- **Finding 9, yes:** the report's wording for the summaries of `twoStepConfirm`, `accounts` and `accountDetail`, added to `wording.md`.
- **Findings 2 to 8, 10 to 13 and 15:** as the report proposes. The wider wording of limit 3 says the same set-up also ends the owner's other sessions.
- **Records:** the corrected dated lines of `evidence.md` are applied to `deferred-work.md` and `accepted-limits.md`; `evidence.md` gains a dated section for this round.
- **Out:** findings 14 and 16 (no action), the story's deferred items, the page's retry code, any new screen text or style, `sprint-status.yaml`.

</frozen-after-approval>

## Implementation Notes


The finding numbers are those of the whole-story review report, kept outside the repository (`<side-session-notes>/story-1-16-whole-review-report.md`). What changed per finding, the plants and every check's result are in `evidence.md`, section "Whole-story review fixes (2026-12-16)".

- **Route:** one-shot. The rulings settle every choice; nothing is irreversible. No sprint-status sync.
- **Who wrote what:** a subagent on `opus` wrote finding 1's server change and its tests (the access rule). Subagents on `sonnet` wrote findings 2 to 10 and 15, the records, and the fixes of this round's review. All ran at medium effort, one writer at a time per set of files. The build session (Opus 5.5) wrote this file and the final run results, and read every diff.
- **Finding 1 grew by one part.** This round's attacker showed that a confirm that was not owed left earlier markers inside sign-ins already under way: 21 tickets gave 84 code guesses, against 4 without a marker. The confirm now also clears `marker_id` in the account's tickets and pending second steps (`dropMarkersUnderWay`) and deletes no row. It carries out ruling (a), that the earlier markers end; it is recorded in D-21 as Claude's reading of the ruling.
- **Finding 3:** the assertions of every test file this story changed were read, not only the places listed. More were found and fixed in `settings-require-two-step.test.ts` and `two-step-everyone.test.ts`.
- **Finding 7:** 20 allowed uses, each with its file, its place, an exact count and a reason. The sweep reads text, so a flag copied to a variable first is not seen; its limits are listed in the test file.
- **Finding 9:** the three summaries are the ruled words exactly (see BH1 and BH2 below).

## Review Triage Log

Four passes on `opus` at medium effort, as set at launch: the Blind Hunter (BH1 to BH14, in its order), an attacker of D-21 in two passes (T1 to T5, then U1 to U3), and a reader of the records, test guards and secrets (R1 to R10). None found anything high or medium.

- BH1 (low, left): the `twoStepConfirm` summary does not mention the marker that every confirm now gives. The text is the product owner's ruled wording; passed on as a note.
- BH2 (low, left): "whether it is required for everyone" in the `accounts` summary has no clear subject. Ruled wording; passed on with BH1.
- BH3, T5 (low, no code change): the fresh marker is signed after the step has committed, so a failure there loses the reply, as a lost reply already does. It is signed at the stored floor, known only inside the step. Recorded in D-21's cons.
- BH4, R1 (low, patch): the sweep missed the setting's reader called as a method, and brackets. Widened; planted.
- BH5 (low, patch): the flag alone in `if (…)` or `while (…)` is now read too, with no false hit.
- BH6 (low, patch): "Offer, cancel" now proves the read said set-up is owed.
- BH7 (low, patch): `requirementReaches` waits briefly after the proven read, so the page has applied it.
- BH8 (low, reject): no browser test of the marker cookie after a confirm. The server tests assert the `Set-Cookie` lines, and the same cookie helper is covered in browsers by `signin.spec.mjs`.
- BH9 (low, reject): no browser case for a 5xx reply to the confirm. The page acts on `noAnswer` alone, which the lost-reply cases cover; which replies carry it is tested at the client function.
- BH10, R10 (closed by the runs): the final results are in `evidence.md`.
- BH11, R3, R4 (low, patch): stale titles, a wrong count and two false statements in `evidence.md`'s new section.
- BH12, R7, R8 (low, patch): rows 14b and 15 of `acceptance-trace.md`.
- BH13 (low, patch): the build count in `SPEC.md`, and limit 3's decisions in `decisions.md`.
- BH14 (closed): these notes.
- T1 (low, patch): earlier markers in sign-ins under way; see above. T2 (pending second steps kept across turning two-step off and on again): closed by the same change.
- T3 (low, no change): an account that turned two-step on before this change has no marker floor until its next password change, reset, recovery or confirm. Local and test installations are made again for this story (D-2, standing rule 8).
- T4 (low, reject): a marker made in the confirm's own millisecond still counts. Nobody can aim for it, the password change is the same, and the fresh marker needs the comparison as it is.
- U1 (low, reject): pending second steps saved up before the confirm allow 2 more guesses to someone who waits out each wait. An older rule, not about markers.
- U2 (low, accepted): an honest sign-in under way can now meet the email's wait. It follows from the ruling; recorded in D-21's cons.
- U3 (no change): T4 again.
- R2 (low, patch): one more assertion could print an invitation link; 11 refusal checks now compare the status and code only.
- R5 (low, patch): the README sentence claimed too much. R6 (low, patch): the comment in `MyAccount.jsx`.
- R9 (low, left): an update at the very moment of a confirm could answer `updating` although the confirm was done, with no `noAnswer`. By reading only. The next press, focus or visibility read corrects it; passed on as a note.
