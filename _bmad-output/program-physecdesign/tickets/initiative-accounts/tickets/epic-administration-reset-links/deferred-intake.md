# Story 1.11: deferred-work intake (frozen 2026-12-04)

Every piece of deferred work found for story 1.11, with a verdict. Kevin's rule (2026-12-04) applies: deferred work due during the proof of concept is completed in the story that owns it, not left as a known limit; only limits no later story will fix go to Jira's Epic 12. Line numbers are each entry's line in `_bmad-output/program-physecdesign/deferred-work.md` (DW) or its row in `accepted-limits.md` (AL), as read on 2026-12-04 at `ab71555` (`develop`). Every decision cited was ruled on 2026-12-04 as its option (a), so each verdict holds as written. The dated lines listed last were written to `deferred-work.md` with the freeze, dated 2026-12-04; nothing is written to `accepted-limits.md` until the story is finished.

## What was searched

- `deferred-work.md`, all 945 lines: for `1.11` (5 entries: 171, 208, 541, 876, 888), then for `reset`, `required`, `marker count`, `cancel`, `invitation`, `UserDetail.jsx`, `Kevin's to rule`, `a later story touching`.
- `accepted-limits.md`, all 645 lines: for `1.11` (AL 1.6 row 30, 1.9 row 6, 1.10 rows 9 and 10), `reset`, `invitation`, `UserDetail`, and the story 1.9 and 1.10 tables row by row.
- Every earlier spec folder under `_bmad-output/specs/` for `1.11`: 47 lines in 22 files; each is a row below or listed under "Checked, not applicable".
- `_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/tickets/story-demotion-cancels-invitations-plan.md` (AL 1.9 row 16's source).

Counts: **24 items**. **Taken: 12** (R1–R3, R6–R9, R12–R14, R23, R24), **taken in part: 4** (R4, R10, R11, R19), **not needed: 1** (R5: (a) not needed, (b) not taken under D-9 as ruled), **not this story's or left with owners: 6** (R15–R18, R21, R22), **already done: 1** (R20).

## The five rows named by the orchestrator

| # | Entry | Summary | Owner today | Verdict | Spec |
|---|---|---|---|---|---|
| R1 | AL 1.10 row 9 (story 1.10 D-11's cost; not in DW) | An email change is refused while a live invitation exists for the new address | story 1.11 | **Taken** (D-21): the refusal stays (story 1.10's D-11 (b), auto-cancelling, was rejected), Users can now cancel the invitation (D-10, D-11), and `account_email_invited` says so: "Cancel it in Users first." | 1 (text), 6 (cancel) |
| R2 | DW 888; AL 1.10 row 10 | An email change cancels the account's unused reset links (story 1.10's D-14, Kevin's) | story 1.11 | **Taken** (D-21): `changeEmail` marks them cancelled in its step, active or deactivated; the person's own password change does too (D-22). Closes the entry | 1, 2 |
| R3 | DW 541; AL 1.6 row 30 | `changePassword` stores the ticket's `hash_identity` but never compares it; reachable once a second writer of hashes exists | story 1.11 | **Taken** (D-23): compared, refused `account_password_wrong`; tested by a direct write. The reset itself ends every ticket in its step, so the case stays unreachable from it. Closes the entry | 2 |
| R4 | AL 1.9 row 6 (story 1.9's D-8; not in DW) | Invitees of a deactivated or demoted administrator must be invited again, and see the general "no longer works" | story 1.11 (wording) | **Taken in part** (D-8): their links now show `invitation_cancelled`'s "was cancelled and is no longer valid". Being invited again stays: it is Kevin's D-8 ruling, not this story's to change | 1, 6 |
| R5 | AL 1.9 row 16 (demotion fix record, notes 7 and 8) | (a) invitations left live by demotions before the fix are not swept; (b) accept does not check the sender is still an administrator, "left for Kevin" | none ("one point left for Kevin") | (a) **Not needed**: this story's new shapes re-create every installation (standing rule 8), so no row from before the fix can exist; recorded in D-9. (b) **Not taken: D-9 ruled (a)** (Kevin, 2026-12-04): no check; story 1.9's cancellations cover it | |

## Other entries in `deferred-work.md` and `accepted-limits.md`

| # | Entry | Summary | Owner today | Verdict | Spec |
|---|---|---|---|---|---|
| R6 | DW 171 (story 1.3 D-2 v) | Stories 1.11, 1.13, 1.17 clear the marker count wherever they clear the account's sign-in wait | 1.11, 1.13, 1.17 | **Taken** (D-5) for story 1.11: marker failure rows have no account column, so the reset sets the marker floor, which stops every earlier marker counting; the email count is cleared | 2 |
| R7 | DW 208 (story 1.3 D-5) | Every story that hashes a password uses the one queue and its `signin_busy` | 1.4–1.17 | **Taken** (constraint; D-4): the reset use checks room first and hashes through the queue | 2 |
| R8 | Story 1.3 `.memlog.md` 87 (not in DW) | Whether a reset invalidates markers was left open | stories 1.11, 1.17 | **Taken** (D-5): yes, by the floor, as story 1.6's D-6 did for a password change | 2 |
| R9 | Story 1.4 `review-spec.md` 238 (not in DW) | AD-12 "always available for an administrator to copy" versus links shown once; "story 1.11 lists pending invitations, and it will have no link to show" | story 1.11 (by mention) | **Taken** as a reading (D-12): no link is shown again; issue or invite anew | 6 |
| R10 | Story 1.4 `SPEC.md` 104; story 1.10 intake B4 | Pending invitations listed and cancellable | story 1.11 | **Taken in part**: listing was story 1.10's; cancelling (and reset links) here (D-10, D-11) | 1, 6 |
| R11 | Story 1.9 `SPEC.md` 90; story 1.9 D-8 | Cancelling a deactivated account's own invitation and reset links (CA-28) | story 1.11 | **Taken in part** (D-22, Kevin's): reset links cancelled; the account's own invitation is always used, so its half is read as the invitations it sent, already cancelled by story 1.9 | 1 |
| R12 | DW 905–909 (story 1.10 whole-story review, finding 10) | After a change with no answer that landed, the no-answer line stays after a later read | "a later story touching `UserDetail.jsx`" | **Taken** (Kevin's rule; spec 5 touches the file): the line clears once a read answers after it | 5 |
| R13 | DW 929–933 (finding 6e) | A refused sign out everywhere has no browser test | same | **Taken**: one browser test in spec 5's file | 5 |
| R14 | DW 941–945; AL 1.10 row 31 | "Last administrator" combines the detail's role with an older `activeAdministrators`, wrongly disabling controls for a moment | same | **Taken**: the detail reads Users again whenever it installs a person whose role or active state differs from the Users read's entry | 5 |
| R15 | DW 899–903 (finding 8) | `projectCount` counts removed projects | the story that removes projects, or 1.12 | **Not this story's** | |
| R16 | DW 911–915 (finding 16) | More than 200 projects refused without a reason | story 1.10's owner, wording for Kevin | **Not this story's**: the invite panel is untouched; still waiting for Kevin's wording | |
| R17 | DW 917–921 (finding 13) | Dates in `en-GB` for every viewer | Kevin (product) | **Not this story's**: new dates follow the current rule | |
| R18 | DW 923–927 (finding 12) | An administrator's explicit memberships hidden behind All projects | Kevin (product) | **Not this story's** | |
| R19 | DW 860 (story 1.9 V2, narrowed by story 1.10) | After `access_changed` with an unchecked session read, most forms' fallback is untested, two-step set-up among them | "a later story touching those forms" | **Taken in part**: spec 7 reuses two-step set-up in the dialog and adds its browser test; My account's other forms, Create project and the project reads stay with the same owner | 7 |
| R20 | AL 1.10 row 26 | Untested browser paths of story 1.10's specs 6 and 7 | whole-story review | **Already done** by story 1.10's whole-story review (ruling 6), except 6e, which is R13 | |
| R21 | AL 1.10 row 24 | The last administrator's controls are enabled while Users loads | none | **Not this story's** (accepted limit; the server guards) | |
| R22 | DW 867 (story 1.9 whole-story review, (a), (c), (d)) | No index on `inviter_id`; pruning of `sessions_deactivated`; deactivating an inactive account sweeps nothing | Epic 8, story 1.19 | **Left with their owners**: for (d), a reset link of an inactive account is refused at read and use (D-22) and cannot be issued (D-2), so a deactivation that sweeps nothing leaves no usable reset link | |
| R23 | DW 892–895 | Story 1.10's administrator routes untested with tokens | story 1.19 | **Taken** as a hand-off: this story's new routes join the same line (D-26) | rulings (dated line) |
| R24 | DW 786 (tables created before the data-format check) | Each new table is added to Epic 9's list | Epic 9 | **Taken** as a hand-off: `password_resets` joins the list (D-26) | rulings (dated line) |

## Checked, not applicable

- **DW 876** (the invite panel showing a cancelled link after a demotion): closed 2026-12-03.
- **DW 215–217** (sign-out idempotence), **DW 177** (unknown address bucket): no new sign-out or address count.
- **DW 531–534** (a lost reply to a rotation): the reset rotates nothing.
- **AL 1.10 rows 14 and 28** (own email change answers without clearing the cookie; wording self-variants): no owner named and nothing this story touches.

## Dated lines written with the freeze (2026-12-04)

- DW 888: closed by spec 1 (an email change cancels the account's unused reset links).
- DW 541: closed by spec 2 (`hash_identity` compared).
- DW 171 and 208: met for story 1.11 by spec 2 (marker floor; the queue).
- DW 905, 929, 941: closed by spec 5.
- DW 860: two-step set-up's part taken by spec 7; the rest unchanged.
- DW 786: `password_resets` added.
- AL 1.10 rows 9, 10, 31; AL 1.6 row 30; AL 1.9 rows 6 and 16: closed or narrowed as above.
- New, for story 1.14: reset link issued, used and cancelled; invitation cancelled; two-step reset, required and no longer required (D-26).
- New, for story 1.19: `accountResetLink`, `accountResetLinkCancel`, `invitationCancel`, `accountTwoStepReset`, `accountTwoStepRequire` tested with tokens; whether a set-up-only account's tokens are refused (D-26).
