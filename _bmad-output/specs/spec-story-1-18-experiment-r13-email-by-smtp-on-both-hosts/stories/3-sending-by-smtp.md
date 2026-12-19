---
title: 'Story 1.18, spec 3: Sending by SMTP'
type: 'feature'
created: '2026-12-18'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/wording.md'
---

> **Touches secrets and security: build with an Opus implementer. Owns criteria 9 and 18.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** Saved SMTP details send nothing.

**Approach:** Every message of story 1.17 goes through the saved server, with its failures named, stored and, where safe, tried again. Builds to D-9, D-10, D-11, D-25.

## Boundaries & Constraints

**Always:**
- `EmailDetails` is one of two shapes. `readDetails` reads `email_settings`, `email_smtp` and the secret together and decrypts with the stored row's associated data. `deliver` chooses `sendBySmtp` or the HTTP `send`.
- One result type for both: the outcome, whether anything may have gone (`accepted`, `unconfirmed`) or certainly nothing did, and `later`. The HTTP sender sets `later` for 429 and 503 only. `emailJob.ts` uses these two facts and no longer looks at numbers; an SMTP 503 is not tried again.
- Everything that certainly sent nothing follows `refused`'s path in the job: the link withdrawn, the row tried again or dropped, an owner's notice logged when it ends.
- `emailFailure` gains the new outcomes, with the step for `timed_out` and whether a refusal was the sign-in. The stored text holds no words.
- The test's and the invitation's replies gain the new outcomes (one list in `shared/email.ts`); the test's also the step and the cleaned words. The invitation's reply names the outcome and number only.
- Cleaning (D-9): `cleanedWords` takes the secrets to hide and their word. For SMTP: the password, its base64, and the base64 of the two sign-in forms; every run of 8 or more of their characters becomes "[password]". For SMTP the lines are joined and their numbers removed first, and white space is ignored in the search, so that a wrapped echo is found. The HTTP services' result does not change.
- D-25: a 5xx at the sign-in clears `verified_at` in `recordOutcome`, at the version it was sent with, and drops the waiting resets; the HTTP services never do. It does so only if that send started after the mark was made, since a test does not raise the version. While there is no mark, an accepted message other than a test leaves the last failure as it is, so that the reason stays on the page. The stored failure says that it was a 5xx at the sign-in, which selects the page's line.
- The invite panel does not know the new outcomes before build 7 and says "not known" for them; nothing is merged before then.
- The log line of a send that was not accepted: the event, `smtp`, the outcome, the step, the number. Never the host, the words or an address.
- The head of `emailStore.ts` says what a 50-second send does to the waiting rows (D-10). Wait times on the page are builds 6 and 7.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Send inside a storage step.
- Change a message's text, the limits, or the HTTP path's results.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Each kind (18) | test, reset, invitation, notice; both forms | each arrives whole, from the sender, to the stored address; the reset link's secret works |
| Working | a test accepted by SMTP | email is working; a change of any detail ends it |
| Refused at each step, with its reply (9) | 535, 550, 552 | the test shows number and words; the invitation only the number; Settings the reason |
| The reply echoes secrets | the password, its base64, 8 of its characters, the password wrapped over two reply lines | "[password]"; nothing in any log or table |
| Later and never (18) | 421, 451, nothing listening, silent before the message; then 503, 550, a bad certificate | three tries with new secrets; then one |
| The sign-in refused later (D-25) | working email; the server now answers 535 to a "Forgot password"; then 454 | one attempt; email not working, its failure shown, the signed-out read says so; a test accepted restores it. 454: still working, tried again |
| Two results crossing (D-25) | a 535 and an acceptance in one run, in both orders; a late 535 from before a successful test | not working, the 535 still shown; still working |
| Cut off after the message (18) | the connection reset after the closing dot; the object stopped during a send | not confirmed, never repeated, the link still valid |
| Nothing sent | each such outcome for a reset | the link withdrawn, an administrator's earlier link still valid |
| Counting | each outcome | one of the hour's 100, whatever came of it |
| Saved meanwhile | the details changed during a slow send | the result marks nothing; waiting resets dropped |
| Five at once, one slow | six waiting rows | five sent together, the sixth after the slow one; other requests answered meanwhile |
| Password unreadable | another deployment key | 1.17's D-12, `not_prepared` |

## Code Map

`server/email/sender.ts`, `smtp.ts` (types only), `messages.ts` (the sender's bare address); `server/installation/emailStore.ts`, `emailJob.ts`, `Installation.ts`; `server/api/handlers.ts` (replies); `shared/email.ts`, `shared/settings.ts`, `shared/invitation.ts`; new `server-tests/email-smtp-send.test.ts`; `activity-secrets.test.ts`.

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Done:** every row passes; story 1.17's email tests pass, each change to one listed with its reason. Each change to an earlier test is listed in the build record with its reason.
