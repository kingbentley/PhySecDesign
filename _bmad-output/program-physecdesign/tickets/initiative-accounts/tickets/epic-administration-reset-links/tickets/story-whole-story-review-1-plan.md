---
ticket: 9
title: 'Story 1.11 whole-story review: fix the ruled findings'
type: 'bugfix'
created: '2026-12-06'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.11's whole-story review (2026-12-06, 26 findings) left fifteen findings ruled "fix" by the orchestrator: #1 the page under the set-up-only dialog stays on its load failure after set-up (and the landing redirect to an only project is lost); #2 a stale waiting reset link after Deactivate and Reactivate; #3 the invite panel stays open under the set-up-only dialog (D-17); #4 removing a requirement logs a false `deployment_key_missing` and uses up the once-only line; #5 no test of the two-step dialogs' code failing to load; #6 D-8's order untested for reset links; #7 the reset page focuses a refused field before its error renders; #8 Unused links' Cancel uses `disabled`, its empty status line is `display:none`, and a refused cancel with no message leaves focus nowhere; #12 a promotion leaves the target's reset links live; #15 the no-answer line after Issue, Cancel or two-step Reset clears only on another version; #16 three rules for the set-up offer on the server; #18 the waiting link's Cancel is named only "Cancel"; #19 no test that a signed-in `/reset` sends no page-open ping; #22 dead code; #24 and #14's comment half: stale comments.

**Approach:** As ruled in the orchestrator's brief of 2026-12-06: the pages read again when confinement ends, as when `ended` ends (ProjectsPage redoing a landing that never got its list); Deactivate (and a promotion, for #12) clears `resetLink` on the detail; the invite panel listens for `TWO_STEP_DIALOG_OPENED_EVENT`; the key status is read only for a requirement; focus on the reset page goes through a layout effect; Cancel uses `aria-disabled` with a guard, the empty status line is hidden visually, and focus goes to the Users heading when no message is set; `changeRole` cancels a promoted target's live links in the same step (extending D-22: the orchestrator's ruling, for the owner to confirm); the no-answer line also clears when a read shows the state asked for; `takeNotices` answers no offer for a required account; `aria-describedby` on the waiting Cancel; the tests named in the brief; dead code removed and comments corrected. No new user-visible text; the frozen spec folder is not touched. Not fixed: #9, #10, #11, #13, #17, #20, #21, #23, #25, #26. One local commit, nothing pushed.

</frozen-after-approval>

## Implementation Notes

- `bmad-quick-dev` is not in this install's catalog (`_bmad/_config/bmad-help.csv`); `bmad-build` took its one-shot route (no intent gaps, nothing irreversible, the brief names every fix), as story 1.10's review fix did. Worktree `story-1-11-review-fix-1-e42343`, cut from `story/1.11` at `a3e0152`. No sprint-status change: a review fix inside story 1.11.
- Every finding was checked against the code first; all fifteen held as the report describes them. Code comments and test titles cite the report's numbers ("whole-story review, finding N").
- Seen failing before the fix: #1 (criterion-11 test, list; new "Landing after set-up"), #2 ("The panel goes with its link"), #3 (new "Over the invite panel"), #4 (server "Remove, no key line"), #7 ("Use answered updating …", the field's description at focus), #8 ("Cancel reset", status line `display`), #12 (server "Promotion"), #15 (new "No answer on Issue, landed"), #16 (server "Offer, required"), #18 ("Cancel waiting", accessible description). Gap tests whose code was already right, so they passed first: #5 ("Dialogs not loaded") and #19 ("Signed in at /reset"); #6 (server "Order: …") was checked by a mutation (expiry checked before cancellation) and then failed, as it should.
- #1: `Signed` gets `confined` and passes it to ProjectsPage, ProjectPage and AdministrationPage, which read again when `ended || confined` goes from true to false. ProjectsPage keeps a landing owed when its landing read did not answer the list while confined, and makes the read after set-up a landing read, so an only project is still reached.
- #2 and #12 on the page: after a Deactivate, and after a promotion (the detail would otherwise keep a link #12 cancels), `resetLink` is set to null on the person, as the merged bare entry keeps it.
- #12 on the server: `changeRole` computes `promotes` as `role != ? AND ? = 'administrator'` (written like `demotesAny`; a first form with a literal tripped `tests/access-checks.test.mjs`'s role-test rule) and calls `cancelForAccount` in the same step. The earlier server test that pinned "a promotion cancels nothing" was narrowed to the refused demotion and deactivation; the new "Promotion" test covers promotion. This extends D-22 on the orchestrator's ruling, for the owner to confirm.
- #16: `takeNotices` answers no offer when `two_step_required` is 1 and clears the flag either way; `resetTwoStep` still sets the flag (D-13 says so). Spec 7's "Offer, required" browser test now expects `offerTwoStep` absent from the sign-in reply; its visible behaviour is unchanged.
- #15: the no-answer record for Issue, Cancel and two-step Reset carries a `landed(person)` check (a new link id; the cancelled id gone; two-step off). The browser test covers Issue and Cancel; two-step Reset's check is covered by reading only.
- #8: Cancel uses `aria-disabled` and its onClick does nothing while a cancel is out; the empty status line uses the `.sr-only` pattern; with no message, focus goes to the Users heading. That last path (a `not_signed_in` or `access_changed` refusal whose session read sets no line) has no browser test: the page is then under the session-ended dialog.
- #22: removed `twoStepText` (and its unit test), the `issueButton` ref, the three unused types in `shared/resetLink.ts`, and the `export` of `focusPageHeading`.
- #24 and #14's comment: `usersClient.js` (five changes), `signInClient.js` (`offerTwoStep`), `shared/refusal.ts` (group comment moved to the first reset entry, `account_is_yours` for two-step reset too, promotion added), `twoStepRequired.js` and `TwoStepRequiredDialog.jsx` (My account and the invite panel), `main.jsx` (the "You are signed in as" notice is the invitation page's only).
- No new user-visible text. Nothing under `_bmad-output/specs/` changed.
- After the review layer: ProjectsPage decides a landing is owed from the list read's own refusal (`listOutcome` now marks a `two_step_setup_required` failure `setupRequired: true`, with a unit test), not from whether the page is confined yet, since the session read that confines it may not have been applied (review finding 2). New browser test "Promoted" for the detail's half of #12, written after the fix (not seen failing first). Two entries added to `deferred-work.md`: the D-22 extension awaiting Kevin's confirmation, and the missing cue after a lost Issue that landed.

## Review Triage Log

One Blind Hunter layer, a subagent on `opus` (it reported Opus 5.5) at effort `medium`, the owner's instruction; 14 findings on the uncommitted diff.

| # | Finding | Verdict | Outcome |
|---|---|---|---|
| 1 | `Line`'s doc comment now sits above `landedCheck` | low, real | patched: moved back above `Line` |
| 2 | The landing is owed only if `confined` is already true when the refused read answers; a requirement set after the page's session read loses it | medium, real | patched: decided from the refusal code (`setupRequired`), unit-tested |
| 3 | The invite panel's close moves focus to the page beneath the dialog | false | the event is raised after the dialog makes the page inert and before it focuses its heading; My account closes the same way; the browser test sees the heading focused |
| 4 | The spec note says `role != ?` but the SQL has a literal | false | the reviewer read the diff before that change; the code is `role != ? AND ? = 'administrator'` |
| 5 | D-22's extension is tracked nowhere | low, real | patched: `deferred-work.md` entry for Kevin's confirmation, naming what to revert |
| 6 | The detail's half of #12 has no browser test | medium, real | patched: "Promoted" in `user-detail-security.spec.mjs` |
| 7 | #8's no-message focus path has no test | low | rejected: needs a refusal whose session read sets no line, which puts the page under the session-ended dialog; recorded in the notes |
| 8 | #15's two-step Reset case untested; `landedCheck` has no unit test | low | rejected: `landedCheck` lives in a `.jsx` file the unit runner cannot load; recorded in the notes |
| 9 | A lost Issue that landed leaves no cue that the link was never seen | low, real | deferred: needs a new text; `deferred-work.md` entry |
| 10 | A removal passes a made-up `"ready"` status | low | rejected: `setTwoStepRequired` reads the status only when requiring; the comment now says so |
| 11 | `usersClient.js` still says "Four changes" | low, real | patched |
| 12 | `shared/resetLink.ts` ends with a blank line | low, real | patched |
| 13 | Edited comments not reflowed | low, real | patched |
| 14 | "Signed in at /reset" waits a fixed second and does not check the form | false in part | `openForm` waits for the form's heading; the fixed wait follows the file's existing pattern (rejected) |

## Verification

On the final code, in `site-studio/`: typecheck passed; `npm test` 604 of 604; `npm run test:server` 1,152 of 1,152 (68 files); build passed. Playwright, one project at a time, `two-step-required reset-page user-detail-security user-detail users-links administration invitation`: chromium 148 of 148; webkit-iphone 147 of 148, the one failure the new "keeps focus" check in `users-links` "Cancel reset" (WebKit does not focus a clicked button). That check now presses Cancel from the keyboard; `users-links` then passed in chromium (12 of 12) and, after one rerun lost to the local server dropping connections (`ECONNRESET`, `ECONNREFUSED`), in webkit-iphone (12 of 12).

## Follow-up: whole-suite test faults (2026-12-06)

The orchestrator's whole-suite run on `4c85865` failed in tests outside the seven files run here. Both faults were in the tests, not the app, and are fixed in a second local commit:

- A bare `getByRole("status")` on the projects page now also matched the reset notice's live region, which is always rendered (`src/main.jsx`, story 1.11). `projects.spec.mjs` (four places) and `membership.spec.mjs` (one) now use a `projectsStatus` helper: the status role and `.projects-status` together. Every other bare status locator in `browser-tests/` is already scoped to a panel, dialog or section, or filtered by text. The empty live region is left as it is: a live region present before its text is the usual way to get an announcement, and nothing in the spec contradicts it.
- `getByLabel("Name")` is a substring match, so inside the invite panel it also matched projects' radiogroups that other files had named "… name". Every `getByLabel("Name")` in `browser-tests/` now passes `exact: true` (`users-invite`, `two-step-required`, `account-state`, `invitation`, `session-in-place`; 24 places).
- The one Chromium-only failure (`user-detail-security.spec.mjs:665`, "could not be loaded" at `openDetail`) had no test change; see the verification below.

Verification of the follow-up, in `site-studio/`: typecheck passed; `npm test` 604 of 604. The nine files `project-page projects membership users-invite two-step-required user-detail-security account-state invitation session-in-place` run together in one invocation per project (so other files' projects are present): chromium 176 of 176 (18.6 min), webkit-iphone 176 of 176 (15.5 min). `user-detail-security.spec.mjs:665` passed in both, so its earlier Chromium failure did not recur. The build was not rerun: no app source changed since the last build. The whole suite was not run here.
