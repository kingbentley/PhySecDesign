# Story 1.11: spec review (2026-12-04)

`bmad-review` (BMAD 6.12.4) on the draft spec folder before its commit. Content class: docs (a behaviour-defining spec). Lenses run, each as an independent subagent on the `opus` model at **medium** effort, set explicitly on Kevin's instruction: **adversarial** (A1–A17), **edge-case hunter** (E1–E23), **structure** (S1–S23). Not run: verification-gap (code only), prose (not asked). The adversarial and edge-case lenses read the code at `ab71555`; this session re-checked A3 (`signInClient.js` 62–64, 109–110 accept only one-key replies), A8 (`decide` sees only the route), E1/A1 (`startTwoStep` refuses the key states) and E2 (`signedInAgain`, `main.jsx` 276, 1368) against the survey and the code before accepting them. Verdicts are this session's; the decisions they change remain recommendations awaiting rulings. Overlaps are noted, not deduplicated.

Counts: 63 findings. **Accepted: 56** (applied), **accepted as a recorded limit: 4** (A16, E13, E16, and E20 made moot by E1's fix), **accepted in part: 2** (S23, E3's per-combination tests limited to two), **rejected: 1** (A11's split of spec 3, with a fallback).

The fixes added D-27 (criterion 9's reading, Kevin's) and D-28 (no reset link or two-step reset on one's own account, Flag), extended D-2, D-4, D-6, D-8, D-11, D-13 to D-20 and D-22, added six limits, renamed `resetLinkCancel` to `accountResetLinkCancel`, moved the invitation page's `invitation_cancelled` mapping and two browser expectations from spec 6 to spec 1, and replaced the ‡ row markers with a "Kevin's decisions built here" line in each build spec's header.

## Adversarial

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| A1 | A requirement where set-up is impossible (no or mismatched key), or on oneself, can confine an administrator for good | Accepted (= E1) | D-15: refused with the key's refusal while set-up is impossible, and `two_step_self_required` on oneself while off; limit for a key lost later; spec 3 rows; wording |
| A2 | Reset links issued by a later demoted or deactivated administrator stay live | Accepted (= E6b) | D-22 (c) option and (a) extension: `cancelIssuedBy` where `cancelSentBy` is called; spec 1 row; CAP-7 |
| A3 | The page's sign-in parsers reject replies with extra fields | Accepted (checked) | Spec 2 changes `signInClient.js` to accept them; specs 4 and 7 return them; brownfield |
| A4 | Spec 1 breaks browser tests it may not touch (`invitation_cancelled` unmapped; `account_email_invited` text pinned) | Accepted (= S1) | Spec 1 maps the code in `invitationClient.js` and updates the two expectations; D-8; spec 6 trimmed |
| A5 | An administrator's own reset link or two-step reset skips My account's password re-check | Accepted | New D-28 (Flag): refused `account_is_yours`; wording; specs 1, 3, 5 |
| A6 | UX S-27 offers two-step after a reset; the draft did not | Accepted | D-4 and D-14: the use flags the offer when two-step is off; spec 2 row |
| A7 | The reused offer reloads the page, losing the notice and the address | Accepted (= E3, S4) | D-14: offer extracted to `TwoStepOffer.jsx` with `onContinue`; D-6 order; spec 7 |
| A8 | `decide` cannot see the account check's purpose | Accepted (checked) | D-16 and spec 3: allowed set by `gate.route`, the turn-on check under `twoStepStart` |
| A9 | Reused invitation texts on the reset page; missing lines | Accepted | wording: reset-specific can-not-check, updating, busy; invitation truncation line; order line |
| A10 | Spec 7's shared helper names no files and reaches files other specs own | Accepted (= E4, S3) | D-17: one hook in the shared request layer raising an event; spec 7 file list; SPEC shared files |
| A11 | Spec 3 too large; spec 5 borderline | **Rejected**, with a fallback | Not split: comparable to story 1.10's spec 2 and the sweep change is one pattern; spec 3's code map tells the build session to stop after the routes and report if it proves too large |
| A12 | No order between cancelled, used and expired | Accepted (= E10) | D-8: fixed order; spec 1 row "Order" |
| A13 | `accountId` means the target in `resetLinks` | Accepted | D-11: `userId` |
| A14 | Unused links mixes two orders and caps | Accepted (= E17) | D-11 and spec 6: merged and sorted on the page; both truncation lines |
| A15 | The set-up-only test lists five routes | Accepted | D-16 and spec 3: a loop over every gated route, the allowed set asserted exactly |
| A16 | The notice goes to whoever signs in first | Accepted as a limit | D-6 cons; Limits recorded |
| A17 | My account lacks the UX 17.5 chip; `complete` starts at 950 | Accepted | D-18 and spec 7: the chip; brownfield and specs 2, 3 anchors |

## Edge-case hunter

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| E1 | Required without a usable key confines, possibly the last administrator | Accepted (= A1) | D-15; dialog text unnecessary now that requiring is refused; limit for a key lost later |
| E2 | Sign-in inside the session-ended dialog not wired for the notice, offer or dialog | Accepted (checked) | D-6, D-14; specs 4 and 7 rows "Notice in place", "In place" |
| E3 | No order when notice, offer and dialog arrive together | Accepted in part | D-6 order; spec 7 row "Notice and offer" (one combined test, not one per combination) |
| E4 | `two_step_setup_required` unhandled by the clients; spec 5's re-read refused first | Accepted (= A10) | D-17 hook; self-require refused while off (D-15) removes spec 5's case |
| E5 | The issue reply cannot say a link was replaced | Accepted | D-2 `replaced`; wording; specs 1 and 5; limit for another administrator's open panel |
| E6 | Reset link survives the person's own password change and the issuer's demotion | Accepted (b = A2) | D-22: own password change cancels (spec 2), issuer's links cancelled (spec 1) |
| E7 | The dialog never closes if set-up happens elsewhere or the requirement is removed | Accepted | D-17: closes on `two_step_already_on`, focus, `visibilitychange`; restart on `two_step_setup_expired`; spec 7 rows |
| E8 | Reset confirm wrong for a required account | Accepted | wording's required variant; D-13, D-20; spec 5 row |
| E9 | The dialog can open over My account | Accepted | D-17: other dialogs close first; spec 7 row with axe |
| E10 | Refusal order depends on pruning | Accepted (= A12) | D-8 |
| E11 | The 24-hour boundary untested; expiry during the hash | Accepted | D-8 (`expires_at <= now`), D-4 (clock read in the step); spec 1 and 2 rows |
| E12 | The notice through a recovery code untested | Accepted | Spec 2 and 4 rows |
| E13 | The offer missed while the session stays open | Accepted as a limit | D-14 cons; Limits recorded |
| E14 | Focus after the detail's new actions | Accepted | D-19; spec 5 row "Focus" |
| E15 | Remove row expects Off for a set-up account | Accepted | Spec 5 row |
| E16 | Users hides "required" once set up | Accepted as a limit | D-19; Limits recorded |
| E17 | Unused links orders and caps | Accepted (= A14) | D-11 |
| E18 | The read can list links of inactive accounts | Accepted | D-11 and spec 1 `liveLinks`: active accounts only |
| E19 | Reset or requirement change mid-set-up | Accepted (with E7) | D-17; spec 7 row |
| E20 | The self-require warning and the immediate refusal | Accepted, moot | Self-require allowed only with two-step on (D-15); the self sentence removed |
| E21 | Matrix rows for refused set-up-adjacent routes; `sessionUse` keeps a session alive | Accepted | D-16; spec 3 loop row |
| E22 | `/reset` with a query string or a hash change | Accepted | D-7; spec 4 row "Query" |
| E23 | The detail does not re-read after `link_gone` | Accepted | D-19; spec 5 row |

## Structure

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| S1 | `user-detail.spec.mjs` 46 pins the old `account_email_invited` text, owned by no spec | Accepted (= A4) | Spec 1; brownfield |
| S2 | `invitation-projects.test.ts` and `account-deactivation.test.ts` pin `invitation_unusable` for cancelled rows | Accepted | Spec 1; brownfield; trace criterion 17 |
| S3 | Spec 7's file list open-ended | Accepted (= A10) | Spec 7; brownfield; SPEC shared files |
| S4 | `Offer` is file-local in `InvitationPage.jsx` | Accepted (= A7) | Spec 7 extracts it |
| S5 | The shared-files sentence incomplete | Accepted | SPEC Always lists every shared file with its specs |
| S6 | brownfield tables disagree with stories.yaml | Accepted | Both tables rewritten; spec 6's `administration.css` named in its story file |
| S7 | ‡ markers inconsistent and new | Accepted | Markers dropped; each header names the Kevin's decisions it builds |
| S8 | Criterion 9's reading made without a decision | Accepted | New D-27 (Kevin's) |
| S9 | `twoStepStateReply.required` undecided and unworded | Accepted | D-18; wording route summary; brownfield |
| S10 | No wording for the invitation page's cancelled view | Accepted | wording "Invitation page (spec 1)" |
| S11 | Reused codes missing from wording | Accepted | wording Reused table |
| S12 | R23, R24 "Taken" with no spec | Accepted | Spec column "rulings (dated line)" |
| S13 | R11 overstated; R5 cell garbled; R22 no line | Accepted | deferred-intake rows and counts |
| S14 | "supports" lists drop criteria 3 and 21 | Accepted | stories.yaml and headers of specs 1, 3 |
| S15 | Headers omit decisions they build | Accepted | Headers of specs 1, 2, 5; stories.yaml |
| S16 | CAP-7 drops criterion 18's invitation half | Accepted | SPEC CAP-7 |
| S17 | The gated-wrapper constraint does not fit the public use | Accepted | SPEC Constraints; D-4; spec 2 |
| S18 | Route naming inconsistent; the account check is not a route | Accepted | `accountResetLinkCancel`; D-16 allowed set by route id |
| S19 | Companions omit stories 1.4 and 1.8 | Accepted | SPEC frontmatter |
| S20 | Status shape differs from 1.10's draft | Accepted | SPEC frontmatter status and status line |
| S21 | "four new changes" | Accepted | D-3's Kevin's line: five routes |
| S22 | The notice's second sentence not in D-6 | Accepted | D-6 carries it, ruled with it |
| S23 | stories.yaml descriptions too long; file lists in three places | Accepted in part | Descriptions trimmed to two sentences; `invoke_dev_with` points to each story file's list; brownfield keeps its table as the full list |
