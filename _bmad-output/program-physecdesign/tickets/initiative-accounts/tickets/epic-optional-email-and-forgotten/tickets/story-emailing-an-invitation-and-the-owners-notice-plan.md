---
ticket: 6
title: 'Story 1.17, spec 6: Emailing an invitation, and the owner''s notice'
type: 'feature'
created: '2026-12-17'
status: 'done'
route: 'dispatch'
baseline_revision: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/wording.md'
---

> **Touches secrets and access rules: build with an Opus implementer. Owns criteria 10 and 14a.**
> **Frozen 2026-12-17 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** An invitation's link can only be copied, and an owner does not learn that a reset was issued.

**Approach:** One administrator-only route that sends a live invitation's own link, and a waiting notice written by the issuing step. Builds to D-8, D-10.

## Boundaries & Constraints

**Always:**
- Route `invitationEmail`: POST `/api/v1/invitations/email`, `administratorOnly`, `bindsAccount`, `countsAsUse`. Input `accountId` and `secret`. A malformed secret is refused without asking the object.
- One operation: the gate; working; `liveInvitation` by the secret's hash, its refusals passing through; the key; the claim; the send; the result. Reply: the outcome, the status and the recipient. The service's words are never answered (D-3).
- The route uses build 2's call option, so a send is never repeated. A send is counted whatever the service answers.
- Any administrator holding the link may send it. The message names the inviter, email, name and expiry from the stored row, and the link is built on the stored public address.
- `issueResetLink`'s step writes a `reset_notice` row (account, issuer id and name) when email is working, and nothing otherwise. Its reply does not change. The job of build 4 sends it, checking that the account is active. It counts in the 100 and not in the 3, which are reset messages. The 200-row cap does not hold it back.
- A notice that is not accepted (a limit, a refusal, no confirmation, 15 minutes, an unexpected error) writes one `reset_notice_not_sent` entry naming the account, so an administrator cannot hide a reset by using up the hour or changing the Email group.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Take a recipient, name or text from the request; store the invitation's secret; put a link in the notice.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Accepted | a live invitation | one message to its email; its link opens the invitation page | N/A |
| Again | pressed twice | two messages, two counts | N/A |
| Cancelled, used, replaced, expired, unknown | each | nothing counted or sent | invitation_cancelled / invitation_unusable |
| Over the limit (20) | 100 in the hour | nothing sent; the invitation still works; a notice then is dropped with its entry | email_limit |
| Every kind counts (20) | one test, reset, notice and invitation | four counts | N/A |
| Forged host | on `invitationEmail` | the link starts with the stored address | N/A |
| Refused, unconfirmed, another release's call during the send | the stand-in refuses or hangs; the object stops | the outcome and status; never repeated; words and link in no reply or log | N/A |
| Off or not tested | email not working | nothing sent | email_off |
| Standard user, another account's page, owing set-up, wrong origin | each | refused; the secret not repeated | the gate's; origin_refused |
| Notice (10) | an administrator issues a reset link | the owner's message names the administrator and holds no link; the administrator's link still works | N/A |
| Notice, account deactivated or email changed before the job | each | none; or sent to the new email | N/A |
| Notice, service down | 503 three times | dropped; the last failure and one entry; the issue unaffected | N/A |
| Notice, group saved while it waits | changed and tested again; changed and left | sent; dropped at 15 minutes with its entry | N/A |
| Email off (14a) | invite, issue, use, sign in | no waiting row, no outside request; replies as before | N/A |

## Code Map

`server/installation/invitationStore.ts` (260, 301), `accountAdminStore.ts` (455), `emailJob.ts`, `Installation.ts` (778, 798), `handlers.ts` (654, 1232), `shared/invitation.ts`, `shared/routes.ts` (573).

## Tasks & Acceptance

- [x] Tests first, run failing.
- [x] The code above.
- [x] New `server-tests/email-invitation-and-notice.test.ts`; extend `activity-secrets.test.ts` (an emailed invitation's secret), `activity-describe.test.mjs`, the exact lists of `brownfield.md` section 13.
- [x] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 2 (2026-12-17)

- Send through `emailStore.ts`: `readDetails` before the deciding step, `detailsAt` and `claim` in it, `deliver` outside every step, then `recordOutcome`. Add your kinds to `EmailSendKind`. `detailsAt` answers a key refusal instead of throwing it, so record `not_prepared` and let the step commit before refusing.
- `server/email/messages.ts` already has all four messages of `wording.md`.
- Pass `stopped` to `callObject` for `invitationEmail` (`server/objects/call.ts`). The test in `server-tests/call-retry.test.ts` that only one handler gives it must then name both routes.

## Notes from build 4 (2026-12-17)

- The job already sends a `reset_notice` row (`EmailStore.addWaiting`, then `EmailJob.wake()` in the same turn). It writes no entry for a notice yet. Add `reset_notice_not_sent` on every path where the job ends a notice without an acceptance: over the 100, the account not active (`dropUnanswerable`), 15 minutes old (`dropAged`), refused, the third 429 or 503, not confirmed, cut off by a stop (`endCutOff`), and a row's unexpected error.
- A notice refused with 429 or 503 after the group changed is tried again when email works (D-13, as read after build 4). A test of build 4 shows it; keep it passing.
- Make the issuer's name required for a notice: the job falls back to an empty name today.
- Test a notice cut off by a stop: not sent again, and its entry written.

## Notes from build 5 (2026-12-17)

- A notice row written in the issuing step is safe from D-26 in either order: `cancelForAccount` deletes `reset` rows only.
- `ResetLinkStore` now receives `EmailStore` at construction, so the issuing step can write the notice through it.

## Review Triage Log

Five reviewers, each on Opus 5.5 (`opus`) at medium effort: blind hunter (BH), edge case hunter (EC), verification gap (VG), an attacker with and without an administrator's session (AT), an administrator who wants to hide a reset (HR). Verdicts are this session's, after reading the code each finding cites.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| 1 | VG, BH, EC: "Email it"'s refusal when the details were read at another version of the group has no test | medium | patch | Deleting the guard left every test green; the send would go with replaced details. Test added; it fails without the guard. |
| 2 | VG, HR: a notice's entry on the step-1 (`endCutOff` throws) and step-5 (`record` throws) fallbacks, and the group turned off, are untested | medium | patch | Deleting either `noticeNotSent` call left every test green. Three paths added; each fails without its call. |
| 3 | VG: nothing shows the entry and the message use the issuer's name stored at issue | low | patch | Swapping the operands of `notice.issuerName \|\| issuer.name` left every test green. A rename test added. |
| 4 | BH: flow 8f of `activity-secrets.test.ts` restores the clock on one path only | low | patch | A failure between the two calls would leave the clock patched. One `try`/`finally` now. |
| 5 | BH: expected counts hidden in a string comparison in "Notice not sent" | low | patch | Direct correction: each row carries its count. |
| 6 | BH, EC-7: no build record; `brownfield.md` section 13 unchanged | false | rejected | The record is written at the present step, below; a build edits no other spec file. Section 13's lists are the tests, which changed. |
| 7 | BH: the notice's entries hard-code `via: null`, losing an agent's mark | false | rejected (note for story 1.19) | The gate's actor is always `via: null` today (`gate.ts` 209); no token exists until story 1.19. |
| 8 | BH, EC-1: a failed `wake()` after the committed issue answers an error and loses the once-only secret | low | rejected | Only a storage fault arming the alarm; build 5's request awaits `wake` the same way (its finding 8). The administrator can issue again. |
| 9 | BH: `noticeWaiting` repeats `addNotice`'s check instead of being told | low | rejected | Same step, same read, one function; no caller can diverge today, and the fix changes `ResetLinkIssued`. |
| 10 | BH, EC-2: an empty issuer name makes `addWaiting` throw inside the issue | false | rejected | Names are 1 to 80 characters after trimming (`trimmedText`, `shared/setup.ts` 58). |
| 11 | BH, EC-4: `email_off` for a group changed and tested again during the await is misleading | low | rejected | `wording.md`'s invite panel has no line for `settings_changed`; a new code needs new text. Pressing again works. |
| 12 | BH: no cap for one invitee | false | rejected | Limit 11 (D-10) accepts it. |
| 13 | BH: `isNotice` copied into two test files by subject | low | rejected | Tests only; a changed subject fails loudly. |
| 14 | BH: a notice's third 429, a refused "Email it" and working, a press after a save but before a test | low | rejected | Same code path as 503 (`TRY_AGAIN_MS`); build 2 tests that a failure does not end "working"; a saved, untested group is the "never tested" case. |
| 15 | BH: the reply schema is looser than the reply | low | rejected | Strict object, no named harm. |
| 16 | BH: a stopped reply's null recipient is undocumented | false | rejected | `shared/invitation.ts` says so above `invitationEmailReply`. |
| 17 | EC-3: a notice row with no issuer from before the guard | false | rejected | No route wrote a notice before this build. |
| 18 | EC-5: `deliver` rejecting after the claim | false | rejected | `deliver` never throws for a service failure (`emailStore.ts` 385, `sender.ts` catches). |
| 19 | EC-6, AT-1: an invitation cancelled or used during the send still receives the message | low | rejected (proposed limit line) | The send happens after the deciding step by design (a send is never in a step); the link refuses on opening. |
| 20 | AT-2: an invitation whose email has since gained an account can be emailed | low | rejected (raised to the orchestrator) | The link refuses `invitation_email_taken` on acceptance; the spec's matrix does not list it. |
| 21 | AT-3: a version stop before the operation runs answers "unconfirmed" | low | rejected | Limit 18's kind: safe, the page says "not known". |
| 22 | AT-4: administrator-entered names in messages may hold link-like text | low | rejected | Cleaned of control characters (D-17); only administrators set them. |
| 23 | AT-5, HR-1: email off before issuing, or the owner's email changed before the job, avoids the notice | false | rejected | Limit 7; an email change cancels the link and is itself logged. |
| 24 | HR-3, HR-4: two overlapping runs; an entry that cannot be written | low | rejected | One alarm handler, never concurrent; only a corrupted row reaches the log-line fallback. |

## Build Record (2026-12-17)

- **Base:** `cf94267` on `story/1.17`, branch `claude/story-1-17-build-6-b95652` (the frontmatter's `baseline_commit` names the spec's own base). Implementation and review fixes by one step-03 subagent on `opus` (Opus 5.5); `sprint-status.yaml` and `deferred-work.md` not changed (the brief's rule).
- **`invitationEmail` as built:** the Worker refuses a malformed secret `invitation_unusable` without asking the object, and calls `emailInvitation` with `stopped` (answers `unconfirmed`, status and recipient null). In the object: the gate's one await, with the secret's hash and the decrypted details beside it (a key refusal captured); then one step: the gate's refusals; `email_off` when not working; `liveInvitation`'s refusals (`invitation_unusable`, `invitation_cancelled`); `email_off` when the details were read at another version; a key refusal recorded as `not_prepared`, committed, then thrown; the claim (kind `invitation`, no account), or `email_limit` with at most one `email_limit_reached` an hour naming the administrator, committed, then thrown; the message from the stored row and the stored public address. Nothing is counted before the claim. The send is outside every step, recorded by the group's version, and counted whatever the service answers. The reply is `{ outcome, status, recipient }`, never the service's words. The secret is held in the request body, the call's input and the message only.
- **The notice:** `ResetLinkStore.issue` calls `EmailStore.addNotice` in the issuing step, which writes a row only while email is working; the issue's reply is unchanged and the job is woken after the step (`wakingAfter`). A notice must name its account, issuer and issuer's name, at the write and at the send. Every end without an acceptance writes one `reset_notice_not_sent` (`emailJob.ts` `noticeNotSent`): over the 100, account not active, 15 minutes old, refused, the third 429 or 503, not confirmed, cut off by a stop, a row's fault in steps 1, 3 and 5. A notice refused with 429 or 503 after the group changed is still tried again (D-13 as read after build 4; build 4's test passes unchanged).
- **Decided here:**
  - The entry's actor is the issuing administrator by the name stored with the notice (the form of a notice's limit entry), the account its subject, marked Administrative change. No text outside `wording.md`.
  - The post-step wake is in a helper, `wakingAfter`, so `account-admin-store.test.ts`'s check that the account-administration operations hold no `await` still passes unedited. The decision is still one await then one synchronous step; only the wake follows it, as build 5's request awaits it. The orchestrator may prefer that test to name the wake instead.
  - The route list is its own constant, `INVITATION_EMAIL_ROUTES`, so `project-store.test.ts`'s exact `INVITATION_ROUTES` stays unchanged.
  - A group changed and tested again during the await answers `email_off` (no other line in `wording.md` fits the invite panel).
- **Existing tests changed** (no assertion weakened):
  - Required by the spec: `activity-describe.test.mjs` (the new kind, 35 kinds become 36, the group list, a detail schema); `activity-secrets.test.ts` (flow 8d2, an emailed invitation, its link and secret searched; flow 8f, a notice dropped at the limit, one `try`/`finally`; the new kind expected); `call-retry.test.ts` (`stopped:` once in each of the two handlers).
  - Exact lists of `brownfield.md` section 13 that each new route or operation joins: `route-classes`, `signin-declarations`, `two-step-everyone`, `two-step-routes`, `invitation-routes`, `account-store`, `setup-store`, `signin-store`, `invitation-store`, `two-step-store`.
  - Because an administrator's issue now writes a notice while email works: `email-job.test.ts`, 4 tests ("An administrator issues during the send", "Earlier administrator's link…" for 200, 403 and 502, "Link cancelled during the send" for 429 and 503): the notice is sent or counted apart, and reset messages are told from notices by subject. `email-overtaken.test.ts`, 6 tests, the same way. Each now also asserts the notice's count.
- **Checks on the final tree** (full output outside the repository): tests first, 24 of 36 server tests and 4 of 101 in `activity-describe` failing before the code; each review test failed with its guard removed. `npm run typecheck` passed; `npm test` 1,287 of 1,287; `npm run test:server` 97 files, 1,744 of 1,744, no timeout raised; `npm run build` passed; the new file with `email-job.test.ts` 94 of 94, three times. Browser tests not run: no file under `src/` changed.
- **Notes for later builds:**
  - Build 9: the reply's `recipient` is null only when the object stopped during the send; `email_off` also answers a group changed during the press.
  - Story 1.19: the notice's entries take `via: null`; a token's issue will need the issuer's `via` stored on the row.

## Orchestrator's verdicts (2026-12-17; Claude, accepted on Kevin's instruction)

- The `reset_notice_not_sent` entry names the issuing administrator by the name stored at issue, the account as its subject, marked Administrative change: kept as built. It is the form of a notice's limit entry, and its words are `wording.md`'s.
- `wakingAfter`: kept as built. The deciding step is untouched and `account-admin-store.test.ts` is unedited; the wake-up follows the step as build 5's request does.
- The changes to `email-job.test.ts` (4 tests) and `email-overtaken.test.ts` (6 tests), outside the brief's named scope: accepted. Each follows from the issue now writing a notice; every removed line was read, none weakens an assertion, and each test now also counts the notices.
- Finding 19 (cancelled, used or replaced during the send) and finding 20 (the invited email has since become an account's): accepted as limits 25 and 26 of `decisions.md`. No refusal is added for finding 20: the link already refuses on acceptance.
- Finding 7 (`via: null` on the notice's entries): deferred to story 1.19 in `deferred-work.md`.
- Finding 8 (a failed wake-up after a committed issue answers an error): agreed as low; the administrator can issue again, which replaces the link.
- Not separately tested, accepted: a notice's third 429 (the path of the tested third 503) and an error outside any row's step (the step rolls back and the next run writes the entry).
- Every other rejection in the log above: agreed after reading the code.
