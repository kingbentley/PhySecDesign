---
title: 'Story 1.17, spec 5: The "Forgot password" request'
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

> **Touches secrets and access rules: build with an Opus implementer. Owns criteria 6, 11b, 12, 16, 19b and 21.**
> **Frozen 2026-12-17 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** Nobody but an administrator can start a reset.

**Approach:** One public request that counts, writes a waiting row for build 4's job and answers the same for every email. It also drops a waiting request that something newer overtakes. Builds to D-5, D-6 (the address limit), D-11, D-12, D-15, D-26.

## Boundaries & Constraints

**Always:**
- Route `passwordForgot`: POST `/api/v1/password/forgot`, `public`, `appOriginOnly`, no session cookie. Input `{ email }` by the sign-in's email field. Reply `{}`.
- The operation receives the normalised email, the address key and the Worker's deployment key. Its one step: working and key ready, else `password_reset_email_off`; the address limit, a row in `email_requests` for each request admitted; the cap of 200 waiting reset rows, which stops only the waiting row; the row; `wake`. It contains no read of `users`, and a test fails if it does.
- Rows older than an hour are pruned from `email_requests`, at most 100 a request.
- `email_limit_reached` for `address`: at most one an hour for each address, at most 20 an hour in all, then one more saying so.
- The signed-out session reply gains `passwordResetByEmail`.
- D-26, in one place: `ResetLinkStore.cancelForAccount`, which every event below already calls in its own step, also deletes the account's reset rows in `email_waiting` that are not started. The store receives `EmailStore` at construction, which is built before it. Its answer still counts links only, so no entry changes.
- The rows hold a typed email, so they are found by email, compared exactly as stored (`normaliseEmail`): the account's stored email at that moment. An email change stores the new email before it calls `cancelForAccount`, so it also passes the old one, and rows for both go: the old one's, and any made for the new address before the account had it.
- A started row is left to its run: its link is cancelled by the same event, and build 4 does not try it again. A row between tries is not started, so it is deleted. Claims already made stay counted. Owners' notices are never dropped by this.
- `acceptedByEmail` and an administrator's cancel of one link by its identifier do not call `cancelForAccount` and drop nothing.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Log or answer a typed email; read an account; raise or clear a sign-in count.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Same status, headers, body and row (16) | known, unknown, deactivated, invited only | identical replies; one row each with the same filled columns | N/A |
| Median times (6) | 20 known, 20 unknown, alternating, on addresses of their own | medians within 100 ms; the stand-in has received nothing when each reply arrives | N/A |
| Sent to the mailbox only (12) | a known email in another case, with spaces | the message goes to the stored email; the reply holds nothing | N/A |
| Forged host | forged `Host`, `X-Forwarded-Host`, `Forwarded`, through the route and the job | the link is the same as without them | N/A |
| Eleventh from one address (19b) | 11 requests | the same reply; no 11th row; one entry | N/A |
| Unknown address | 15 requests with none | none refused by address; the account's 3 holds | N/A |
| Many addresses (21) | 25 addresses over the limit | 20 entries and one more | N/A |
| 201st waiting | 200 reset rows waiting | the same reply; counted for its address; no waiting row | N/A |
| Refused when not working (13) | off, or saved and never tested, or the key not ready | the same for every email | password_reset_email_off |
| Overtaken (11b): an administrator's issue | a waiting row, and one between tries | both gone; the administrator's link works after 30 seconds and 2 minutes | N/A |
| Overtaken: an email change | rows typed with the old email and with the new one | both gone; nothing sent to either address | N/A |
| Overtaken: a deactivation; a promotion | a waiting row each | gone; a reactivation brings none back | N/A |
| Overtaken: the person's own password change | a waiting row | gone; no message | N/A |
| Overtaken: the use of an administrator's link, and of an emailed one | a waiting row each | gone; no message after the new password | N/A |
| Overtaken: story 1.13's recovery | a waiting row for that administrator | gone | N/A |
| Not overtaken | another account's row; an owner's notice; a role change that is not a promotion; a rename; a change refused or rolled back | each still there, and sent | N/A |
| Pressed again after the administrator's issue | a new request | a message, and the administrator's link cancelled once it is accepted (D-7) | N/A |
| Sign-in counts | 10 requests for one email | no wait, no count raised or cleared | N/A |
| Origin, header, a malformed email, a long one | each | refused before anything is counted | origin_refused, invalid_input |

## Code Map

`server/installation/emailStore.ts`, `Installation.ts`, `shared/routes.ts` (289, 504), `handlers.ts` (492), `server/installation/signInStore.ts` (`sessionInfo` 1794); for D-26 `server/installation/resetLinkStore.ts` (`cancelForAccount` 247) and its callers: `resetLinkStore.ts` 191, 383, `accountAdminStore.ts` 308, 351, 417 (which passes the old email too), `accountStore.ts` 259, `adminRecoveryStore.ts` 378.

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The code above.
- [ ] New `server-tests/email-forgot.test.ts`; new `server-tests/email-overtaken.test.ts`, one test for each event, through its own route; extend `activity-secrets.test.ts` (the table, a typed unknown email), the session reply's tests and the exact lists of `brownfield.md` section 13.
- [ ] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 2 (2026-12-17)

- `noteLimit` takes the limit's name only, and `email_limit_reached` already has all four limits. D-15 needs one note for each account or network address: give it a key for each.

## Notes from build 3 (2026-12-17)

- In scope, D-28's server part: the user detail's link entry (`accountResetLinkEntry` in `shared/accounts.ts`, `liveLinkOf` in `resetLinkStore.ts`) gains `issuedBy: string | null`, and an administrator's live link comes before an emailed one, then the one that expires last, then the newest. Tested with both kinds live, in either order.
- In scope: the two amended route summaries at the end of `wording.md` (the reset read and the accounts read).
- In scope, a comment only: the header of `server/installation/setupStore.ts` (story 1.11's notice columns) says every reset link's use writes the notice. An emailed link's does not.

## Notes from build 4 (2026-12-17)

- Write the row with `EmailStore.addWaiting` and call `EmailJob.wake()` in the same turn, then await it before replying. The row's own due time is 2 seconds on.
- The job matches a row's email to `users.email` byte for byte, so write the normalised email exactly as accounts store it. A different form matches no account and is dropped without a message.
- Always give the address key. A reset row with none fails when its entry is written, and is dropped.
- The limit note's key for an account is `account:‹account id›` (`noteLimit(limit, at, whose)`). Use the same form for an address.
- `ActivityLog.append` takes a network actor only for `reset_link_emailed` and `email_limit_reached`, and only with a network address.
- The job's test of the public address goes to the object directly. This build's forged-host row goes through the route.
- In scope, tests only: the three sweep tests that read every operation ("is changed only by completeSignIn…" in `signin-store.test.ts`, "change the two-step tables only…" in `two-step-store.test.ts`, "change the invitations table only…" in `invitation-store.test.ts`) take 3 to 6 seconds under the full server run and time out at the 5-second default, on the code before build 4 too. Give each a timeout of 30 seconds, change no assertion, and list it in the build record. Then the full run must be green.
