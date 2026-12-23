---
ticket: 11
title: 'Story 1.14 whole-story review: fix the ruled findings'
type: 'bugfix'
created: '2026-12-10'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-14-activity-log/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.14's whole-story review (2026-12-10; 1 medium, 10 low, 4 nits; report `story-1-14-whole-review-report.md` in the orchestrator's notes folder) found: #1 `invitation_issued` says "It replaces the earlier invitation" when the earlier one was cancelled or expired; #2 the recovery-code route is never checked for its entry when the code names no active administrator; #3 three singulars are not in `wording.md` ("1 entries", "and 1 other account"); #4 "and ‹n› other accounts" counts failed attempts, not accounts; #5 an administrator recovery use cancels the account's reset link without saying so; #6 the deferred-work and accepted-limits records were not updated after the build; #7 two new deferred entries have no `owner:`; #8 the page says "check the connection" for a refused read; #9 the password change's integrity refusals are not checked for writing no entry; #10 the secrets test classifies tables, not columns; #14 the export repeats two values from `shared/activity.ts`.

**Approach:** As ruled on 2026-12-10.

Kevin's own (he accepted Claude's recommendation on each, 2026-12-10):
- #2 fix: one route-level test that a recovery code naming no active administrator (an unknown email, and a standard user) writes exactly one `admin_recovery_issued` entry with no subject and the email, and no used or failed entry. Test only; no production change.
- #3 fix: amend `wording.md` with the singulars "Exporting… 1 entry", "Exported 1 entry." and "and 1 other account", and make the code match.
- #4 fix by rewording: the count beyond the 20 named accounts is a count of failed attempts, so the text becomes "and ‹n› more failures on other accounts" (singular: "and 1 more failure on another account"). Amend `wording.md` and `shared/activity.ts`; what is counted or stored does not change. This replaces the "other accounts" wording, including #3's singular for that phrase.
- #5 fix: when an administrator recovery use cancels a live reset link for the account, its `admin_recovery_used` entry says so: a detail flag set only when a live link was cancelled, and the sentence "Their unused reset link was cancelled." in `wording.md` and `describeEntry`, as `password_changed` and `email_changed` already do.
- #10 defer to story 1.19 (classify columns, not only tables): a `deferred-work.md` entry with `owner: story 1.19`; no code change.

Claude's, accepted on Kevin's instruction, 2026-12-10:
- #1 fix: `invitation_issued`'s `replaced` is true only when a live earlier invitation existed (`cancelled_at IS NULL` and not expired at the deciding time); every earlier row is still deleted. One test each for a cancelled and an expired earlier invitation. This overturns build spec 3b's triage ruling B2/E2.
- #6 fix the records: in `deferred-work.md` and `accepted-limits.md`, update the entries the report lists (built updates and closed statuses for I1 to I7, I14, I5/I15; the two accepted-limits rows), leaving the parts later stories still own.
- #7 fix: `owner:` lines: E1 to stories 9.3 and 9.12 (noting this story added an optional `address` field to five operation inputs); the seed-guard entry to story 9.2.
- #8 defer to story 9.8: a `deferred-work.md` entry with `owner: story 9.8`.
- #9 fix, test only: the two activity-log tables join the `everything` snapshot in `server-tests/account-store.test.ts`.
- #14 fix: `src/admin/activityExport.js` imports the read's maximum and the "Network address not known" words from `shared/activity.ts`.
- #11, #12, #13, #15: accepted, no change (#11 is filed by the orchestrator as a post-proof-of-concept limit).

`wording.md` takes a dated amendment only; the frozen `SPEC.md`, `decisions.md` and build specs are not edited; no sprint-status change. No deploy, Wrangler or Cloudflare call; nothing pushed.

</frozen-after-approval>

## Implementation Notes

- `bmad-quick-dev` is not installed; `bmad-build` took its one-shot route (no intent gaps, nothing irreversible, the brief names every fix), as stories 1.10 to 1.13's review fixes did. Worktree `research-installer-checklists-4e6207`, branch `claude/story-1-14-review-fix-1-fd9001`, cut from `story/1.14` at `e5a323c`. No sprint-status change: a review fix inside story 1.14.
- #1: `invitationStore.ts` `create`: `earlier` now reads `cancelled_at` and `expires_at`; `replaced` is `replacedLive`, true only for a row with `cancelled_at IS NULL` and `expires_at > decideAt`; every earlier row is still deleted. Header and step comments updated. New tests in `server-tests/activity-administration.test.ts`: "Invitation issued after a cancelled earlier invitation" and "…after an expired earlier invitation" (`replaced: false`, no sentence, the earlier row gone). The existing "Invitation issued (I1)" test (a live earlier invitation, `replaced: true`) is unchanged and passes. This overturns build spec 3b's triage ruling B2/E2 (the ruling of 2026-12-10, Claude's, accepted on Kevin's instruction); spec 3b's frozen text is not edited.
- #2: test only, `server-tests/activity-recovery.test.ts` "No active administrator (whole-story review #2)" in the "through the routes" block, on two installations (an unknown email; a standard user): read and use each answer `admin_recovery_account_unusable`, and exactly one new entry, `admin_recovery_issued`, actor the host, no subject, the email; no code, hash or password in the log. It passes against today's code; a mutation (the handler asking `adminRecoveryInfo` before the attempt) makes it fail.
- #3 and #4: `src/admin/activityClient.js` `exportingText`/`exportedText` use "1 entry" for one; `shared/activity.ts` words the count beyond the 20 named accounts "and ‹n› more failures on other accounts" / "and 1 more failure on another account". Nothing counted or stored changed; old entries read the new words with their stored count. Tests: `tests/activity-describe.test.mjs` (the two `signin_failed` rows), `tests/activity-export.test.mjs` (singular and plural statuses; a CSV row with each new sentence), `server-tests/activity-log.test.ts` "Accounts tried: 25 accounts…". The browser file asserts only plural export statuses ("Exported 3 entries.", "Exporting… 0 entries") and no "other account" text, so it needed no change.
- #5: `adminRecoveryStore.ts` `use` keeps `cancelForAccount`'s count (live links only) and adds `resetLinkCancelled: true` to the detail only when it is above 0; `shared/activity.ts`'s schema takes `resetLinkCancelled: z.literal(true).optional()` (one optional flag; old entries validate and read as before) and `describeEntry` adds "Their unused reset link was cancelled." after "Every session ended.". Tests: `activity-recovery.test.ts` "Recovery use with a live reset link" (live link: flag and sentence, the link cancelled at the use's time; used, cancelled and expired links only: no flag) and the existing store use test now asserts no flag; a describe row with the flag.
- #9: `server-tests/account-store.test.ts`: `ACTIVITY_TABLES` (`activity_log`, `activity_failure_accounts`) join `everything` and also `everythingButPasswordTickets` (my choice: the ruling names `everything`; the second snapshot serves the same refusals, so adding it covers the ticket-consuming refusals too). All 98 tests of the four affected server files pass with it.
- #14: `shared/activity.ts` exports `NETWORK_ADDRESS_NOT_KNOWN`, used by `whoOf`; `activityExport.js` imports it and `ACTIVITY_READ_MAX` (`ACTIVITY_EXPORT_PAGE_SIZE = ACTIVITY_READ_MAX`, still exported, still 500). Pinned in `tests/activity-export.test.mjs`.
- #6, #7, #8, #10: records only. `deferred-work.md`: built updates on I13, I6, I7 (story 1.14's parts closed; the entries stay open for their other owners), I14, I1, I2, I3, I4/I5, I5/I15 (closed); `owner:` lines on E1 (stories 9.3 and 9.12) and the seed guard (story 9.2); two new entries, #8 (story 9.8) and #10 (story 1.19). `accepted-limits.md`: story 1.10 row 6 closed, story 1.6 row 8 marked post-proof-of-concept (story 1.14's limit 7). `wording.md`: a dated amendment at its end; no earlier text changed.
- Line endings: the Python edits wrote LF where the checkout had CRLF; the index stores LF (`core.autocrlf=true`), so the commit is unaffected.
- #5's precedent: the frozen Intent quotes the ruling ("as `password_changed` and `email_changed` already do"). The pattern followed is their conditional flag; the sentence itself is `email_changed`'s and `account_deactivated`'s ("Their unused reset link was cancelled.", placed after "Every session ended."), as the ruling gives it, not `password_changed`'s own-account "The unused reset link was cancelled.".
- Not added to `wording.md`: a line for #1. The ruling changes when `replaced` is written, not its words; entries written before this change with `replaced: true` for a cancelled or expired earlier invitation keep that sentence (the log is append-only). Recorded as a leftover note for Kevin, since `wording.md` takes only the ruled amendments.

## Review Triage Log

One Blind Hunter layer (the one-shot route's review), a subagent started on model `opus` at effort `medium` (Kevin's instruction; set at launch). 13 findings on the uncommitted diff plus this spec (about 67 kB, floor 9).

1. An orphaned doc comment above `ACTIVITY_TABLES` in `account-store.test.ts`, no longer describing `everything` — **low, patched**: the constant moved above, the comment reads "Every account, sign-in, two-step and activity-log table".
2. #14's export test read the Who column (index 2), which comes from `whoOf`, not the export's own Network address cell — **low, patched**: the row's first and last cells are checked against `NETWORK_ADDRESS_NOT_KNOWN` without splitting a row whose Detail holds commas.
3. `wording.md`'s amendment says nothing of #1, and older entries keep the sentence for a dead earlier invitation — **low, rejected for this round**: #1 changes no words, `wording.md` takes only the ruled amendments, and the log is append-only; leftover note for Kevin.
4. The #8 deferral named only the table's line; the Show older line ("Older entries could not be loaded. Check the connection and try again.") has the same defect — **low, patched** in the `deferred-work.md` entry (records only; story 9.8 owns both).
5. The #2 test lacks a deactivated administrator — **false as a gap**: `administrator()` is one query (`active = 1 AND role = 'administrator'`), no separate branch; the ruling names the two cases tested.
6. `resetLinkCancelled` as an optional literal differs from the other kinds' required boolean — **false as a defect**: the ruling asks for a flag "set only when a live link was cancelled"; an optional flag keeps every earlier entry valid and reading as before.
7. I14's built update cited "Route sweep", which does not show a read writes nothing — **low, patched**: it now cites "answers an administrator the entries newest first, with the reply's shape, and writes nothing" (compares the log before and after a read) as well.
8. #1's tests miss the expiry boundary and a mix of dead and live rows, and the expiry `UPDATE` had no `WHERE` — **`WHERE` patched; the rest rejected**: a create deletes every earlier row for the email, so at most one row per email exists and a mix cannot occur; the boundary follows the same `expires_at > now` rule as `cancelSentBy` and the reads, and the route test cannot set the deciding clock.
9. The "live" rule now appears a fourth time in `invitationStore.ts` — **low, rejected**: a refactor beyond the ruled fix; the new check sits beside its comment.
10. `otherAccounts` itself still reads as a count of accounts — **low, patched**: a comment at the field.
11. The live-link test hard-codes `password_resets` — **low, patched**: it uses `PASSWORD_RESETS_TABLE`; the insert stays direct, as the store's issue path needs an administrator's gate and a clock the store test does not use.
12. The spec records no verification and is still `in-progress` — **false at commit**: set `done` here; the check totals are in the report to the orchestrator, as for earlier review fixes.
13. The spec's precedent for #5 contradicts itself — **low, patched**: the note above.
