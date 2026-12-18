---
title: 'Story 1.17, spec 6: Emailing an invitation, and the owner''s notice'
type: 'feature'
created: '2026-12-17'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/wording.md'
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

- [ ] Tests first, run failing.
- [ ] The code above.
- [ ] New `server-tests/email-invitation-and-notice.test.ts`; extend `activity-secrets.test.ts` (an emailed invitation's secret), `activity-describe.test.mjs`, the exact lists of `brownfield.md` section 13.
- [ ] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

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
