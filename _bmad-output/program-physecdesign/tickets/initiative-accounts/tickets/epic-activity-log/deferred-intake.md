# Story 1.14: deferred-work intake (frozen 2026-12-09)

Every piece of deferred work found for story 1.14, with a verdict. Kevin's rule (2026-12-04) applies: deferred work due during the proof of concept is completed in the story that owns it; only limits no later story will fix go to Jira's Epic 12. Numbers are each entry's first line (`source_spec`) in `_bmad-output/implementation-artifacts/deferred-work.md` (DW) as it stands with this draft's lines added (1,157 lines; searched at `f51009d`, 1,132 lines, before they were added), or its row in `accepted-limits.md` (AL, 644 lines, stories 1.1 to 1.10 only). Every decision cited was ruled on 2026-12-09 as its option (a), so each verdict holds as written.

## What was searched

- `deferred-work.md`, all lines: for `1.14`, `activity log`, `Activity`, `activity-log`, `audit`, `logged`, `no log`, `leave no trace`.
- `accepted-limits.md`, all lines: for `1.14`, `activity`, `logged` (story 1.3 row 3, story 1.6 row 8, story 1.10 row 6).
- Earlier spec folders under `_bmad-output/specs/` for `story 1.14` and `Story 1.14`: the SPEC non-goals of stories 1.2 to 1.6 and 1.9; the decisions, limits and intakes of stories 1.6, 1.9 to 1.13.
- `epics.md` for `1.14` and `activity log`: the Notes lines of stories 1.3, 1.10 and 1.13; the later stories that add their own events (1.15, 1.17, 1.19, 4.10, 4.11, 6.16, Epic 8, Epic 9).
- The shared notes folder of this session group: the reports of stories 1.11 to 1.13 name story 1.14 only for the items below (story 1.11 spec 3's B8, story 1.13 spec 2's finding 14, story 1.13's limit 10).

Counts: **20 items**. **Taken: 12** (I1–I12), **taken in part: 1** (I13), **closed: 2** (I14, I15), **handed on: 0**, **not this story's: 5** (I16–I20).

## Items

| # | Entry | Summary | Owner today | Verdict | Spec |
|---|---|---|---|---|---|
| I1 | DW 904 (story 1.10's D-13; AL 1.10 row 6) | The email change's entry with the earlier and new address; the administrator's rename, sign out everywhere, an invitation's projects and the memberships its acceptance adds | story 1.14 | **Taken** (D-2): `email_changed`, `name_changed`, `signed_out_everywhere`, `invitation_issued`'s projects in spec 3b; `invitation_accepted`'s memberships in spec 2b | 3b (2b) |
| I2 | DW 981 (story 1.11's D-26, limit 7) | Reset link issued, used and cancelled; invitation cancelled; two-step reset, required and no longer required | story 1.14 | **Taken** (D-2): `reset_link_issued`, `reset_link_cancelled` (spec 3b), `password_reset` (spec 3, actor the link's holder), `invitation_cancelled`, `two_step_reset`, `two_step_required`, `two_step_not_required` | 3b (3) |
| I3 | DW 1049 (story 1.12's D-16, limit 6) | Project creation and membership add, role change and removal from Administration, with the project's name and the roles before and after | story 1.14 | **Taken** (D-2): `project_created`, `member_added`, `member_role_changed`, `member_removed` | 3b |
| I4 | DW 1088 (story 1.13's D-17, limit 7) | The administrator recovery code's issue (from the host, with the account it names, written when the object first sees it) and use | story 1.14 | **Taken** (D-12): `admin_recovery_issued`, `admin_recovery_used`, and wrong codes and waits as `admin_recovery_failed` | 2b |
| I5 | story 1.13's limit 10 | Whoever controls the Cloudflare account can take over any administrator with no trace in the app until story 1.14 | story 1.14 (the trace) | **Taken** with I4: every use is logged with its network address; the power itself stays by design (CA-51) | 2b |
| I6 | DW 224 (story 1.3's CAP-5, D-13) | Sign-out entries in the activity log | 1.6, 1.14, 9.3 | **Taken**: `signed_out` for a live session ended (a repeat of an ended one writes none), `signed_out_elsewhere`; owners 1.6 and 9.3 keep theirs | 2 |
| I7 | DW 244 (story 1.3's applied corrections, item 1) | The ticket's stand-in flag tells story 1.14 whether a failed sign-in's email matched an account (CA-32) | 1.6, 1.9, 1.5, 1.14 | **Taken** (D-3): the failure for an unknown email and for a deactivated account is written in the attempt's step, where the account is known; an active account's in `complete`'s | 2 |
| I8 | story 1.2 SPEC non-goal | "activity-log entries" for set-up | story 1.14 | **Taken**: `setup_completed` | 2b |
| I9 | story 1.3 SPEC non-goal | Activity-log entries for sign-in | story 1.14 | **Taken**: `signed_in`, `signin_failed` | 2 |
| I10 | story 1.4 SPEC non-goal | Activity-log entries for invitations | story 1.14 | **Taken**: issue and cancel in spec 3b; acceptance in spec 2b | 3b (2b) |
| I11 | story 1.5 SPEC non-goal | Activity-log entries for two-step events | story 1.14 | **Taken**: on, off and renewed codes in spec 3; second-step sign-ins and failures in spec 2 | 3 (2) |
| I12 | story 1.6 and 1.9 SPEC non-goals | Entries for password changes and sign-outs (1.6); role changes and deactivation (1.9) | story 1.14 | **Taken**: password changes in spec 3; sign-outs in spec 2; role changes and deactivation in spec 3b (reads by network address: I14) | 3b (2, 3) |
| I13 | DW 179 (story 1.3's assumption on `clientAddressKey`; AL 1.3 row 3) | Stories 1.14, 1.17, 1.6 and 1.19 must treat an unknown network address the same way where they count or show addresses | 2.21, 2.22 (also 1.14, 1.17, 1.19) | **Taken in part** (D-4, D-5): the unknown key groups failures as any other key and shows "Network address not known"; D-4's installation cap bounds a client that changes its header; a trustworthy address self-hosted stays stories 2.21 and 2.22's (limit 5) | 2 |
| I14 | DW 514 (story 1.6's finding 28; AL 1.6 row 8) | Whether reads by network address are logged, or why not | story 1.14 | **Closed** (D-13, Kevin's): not logged; GETs write nothing by design; the limit stands as a post-proof-of-concept limit (limit 7) | — |
| I15 | story 1.13 review A4 | No notice reaches other administrators when one is recovered | none (no channel before 1.14) | **Closed**: the log is that record (I5); a notice to other administrators is not in story 1.14's criteria and none is added | — |
| I16 | DW 1094 (story 1.13's D-17, limit 6) | A recovery leaves the account's access tokens and refresh grants | story 1.19 | **Not this story's** | — |
| I17 | DW 835 (story 1.8 spec 4's review finding B5, `viaText`; story 1.9's intake row on it) | Stores record no actor on their changes; `via` widens in 1.19 | story 1.19 | **Not this story's**: this story stores each entry's actor with `viaText` (null today), so story 1.19 needs no change of shape here (D-1) | — |
| I18 | epics story 1.3 Notes | "The activity log ... cannot supply the failure count" | none (information) | **Not this story's**: the log counts nothing for the waits; it only shows failures | — |
| I19 | epics stories 1.15, 1.17, 1.19, 4.10, 4.11, 6.16, Epic 8, Epic 9 | Later stories' own events, and the log in backups | each story | **Not this story's**: each adds its kinds through `activityLog.ts`'s `append` (D-20) | — |
| I20 | epics story 1.19 criteria 783–801 | Token creation, revocation and expiry; "via agent"; the Agent actions filter | story 1.19 | **Not this story's**; D-20 adds one line: the `activity` route refuses every token | — |

## Dated lines (written with the draft, ruled at the freeze, 2026-12-09)

Written to `deferred-work.md` with the draft and turned into ruled lines at the freeze; no line was added or removed at the freeze, so the numbers above still hold:

- Updates on DW 904 (I1), 981 (I2), 1049 (I3), 1088 (I4, I5), 224 (I6), 244 (I7), 179 (I13), 514 (I14): "update (2026-12-09, story 1.14 spec, frozen, deferred-intake.md row I‹n›): ‹verdict›, D-‹n› ruled (a) …"
- A new section "Deferred from: story 1.14 spec, frozen (2026-12-09)" with D-20's lines for story 1.19 (the read route with tokens) and story 4.2 (its restore leaves the log unchanged), and a line for I5 (story 1.13's limit 10 has no entry of its own) and I15.
