---
ticket: 5
title: 'Story 1.17, spec 5: The "Forgot password" request'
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

- [x] Tests first, run failing.
- [x] The code above.
- [x] New `server-tests/email-forgot.test.ts`; new `server-tests/email-overtaken.test.ts`, one test for each event, through its own route; extend `activity-secrets.test.ts` (the table, a typed unknown email), the session reply's tests and the exact lists of `brownfield.md` section 13.
- [x] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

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

## Review Triage Log

Five reviewers, each on Opus 5.5 (`opus`) at medium effort: blind hunter (BH), edge case hunter (EC), verification gap (VG), a stranger at the sign-in page (ST), a reader of D-26 (DR). Verdicts are this session's, after reading the code each finding cites.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| 1 | VG: an address over its limit is never shown to be named again after an hour, nor the 20-address cap to reopen | medium | patch | Deleting the prune in `noteAddressLimit` leaves every test green; the existence check runs before `noteLimit`'s own prune. Test added. |
| 2 | ST: the "Forged host" test builds its request on the real origin, so `request.url` never carries a forged host | medium | patch | The router reads `new URL(request.url)`; a forged `Host` header alone tests nothing. A request on a forged URL host with a matching origin added. |
| 3 | DR: "a started row is left to its run" is untested | low | patch | Removing `started_at IS NULL` from `dropResetRowsFor` left 92 of 92 email tests green; the row would lose its cut-off entry. Test added. |
| 4 | DR, BH: "rolled back" is shown only by refusals thrown before `cancelForAccount`; an administrator's cancel of one link is untested | low | patch | Both are right by construction today (one `transactionSync` each; `cancel` does not call it), but the matrix and the Always list name them. Tests added. |
| 5 | EC: the no-read test's cleanup deletes `exec` instead of restoring it | low | patch | Restores the prototype's method today; a direct correction. |
| 6 | BH: flow 8d of `activity-secrets.test.ts` leaves the email clock two hours ahead | low | patch | Later steps happen not to read it; a direct correction. |
| 7 | EC: `passwordResetByEmail` ignores the Worker's deployment key, so the page can offer the form and then be refused | false | rejected | D-11 defines the reply as "working" (configured and a test accepted); D-12 refuses the request for an unusable key and limit 12 accepts the minutes after the key is first set. The refusal's text is the page's "without email" line. |
| 8 | EC: `wake()` rejecting after the row is committed answers an error | false | rejected | `wake` only arms the alarm; a storage fault there answers the same error for every email that writes a row, and over-limit requests write none whatever the email. |
| 9 | BH (also the implementer's note): the `more_addresses` entry names the 21st address | low | rejected (raised to the orchestrator) | `ActivityLog.append` takes a network actor only with an address, and `wording.md` has no "Who" text for "many addresses". It names one address more than 20 at most once an hour. Changing it needs text not in `wording.md`: raised, not decided here. |
| 10 | BH: `noteAddressLimit` copies `noteLimit`'s key form and counts with `LIKE` | low | rejected | Both in one file; the notes table holds at most about 22 rows an hour. No named harm. |
| 11 | BH: the 200 cap drops a request without an entry | false | rejected | D-5 and D-15 give no entry for it; limit 5 accepts the silent drop. An entry would need new wording. |
| 12 | BH: no address limit for `unknown` | false | rejected | Story 1.3's D-11 and limit 6, by name. |
| 13 | BH: the email field checks only length | false | rejected | The spec says "by the sign-in's email field". |
| 14 | BH: no test of an event during a send | false | rejected | `email-job.test.ts` "Link cancelled during the send" and the deactivation case cover it (DR confirmed). |
| 15 | BH: the 100 ms timing bound is coarse | false | rejected | The bound is the matrix's; the statement-capture test is the structural guard and exists. |
| 16 | BH: client mocks and `readSession` lack `passwordResetByEmail` | false | rejected (note for build 8) | Nothing in `src/` validates the field yet; `npm test` passes. The page's use of it is build 8's. |
| 17 | BH: the route summary omits refusals and limits | false | rejected | `wording.md` gives the summary exactly. |
| 18 | BH: the request's entries use the email group's clock | low | rejected | The job's entries use the same clock (build 4); one clock in production. |
| 19 | BH: a stored email with capitals would not match | false | rejected | Accounts store emails normalised (`emailField`). |
| 20 | BH: three timeouts raised without a reason | false | rejected | Build 4's note asked for them; listed in the build record. |
| 21 | ST-A: one shared address (an office NAT) can be silenced for an hour by 10 requests | low | rejected (proposed limit line) | D-6's address limit as ruled; not in "Limits recorded" by this case. |
| 22 | ST-B, ST-C: IPv6 /64 keys multiply addresses; a stranger can use a person's 3 | false | rejected | Limits 5 and 4. |
| 23 | ST: the job does more work for a known email seconds later | low | rejected | Limit 14's kind; the reply leaves before the job starts. |
| 24 | ST: a look-alike such as U+212A lower-cases onto an account | false | rejected | The message goes to the stored email only. |
| 25 | DR: the `account_id = ?` arm is never needed by a test | low | rejected | Redundant backstop: only an email change re-keys a row, and it passes the former email. |
| 26 | DR: `cancelIssuedBy` drops no waiting row | false | rejected (recorded as intended) | No newer link exists to protect; the matrix does not list it, and the request becomes the person's only way. |
| 27 | DR: an accepted send whose link an event cancelled still arrives and logs as confirmed | false | rejected | "A started row is left to its run" (Always); its link is refused `reset_link_cancelled`. |
| 28 | DR: a request typed before the account exists can reach an account made within its 15 minutes | low | rejected (proposed limit line) | Only while the job cannot send (key unreadable); no link is cancelled by account creation, so D-26 does not apply. |

## Build Record (2026-12-17)

- **Base:** `d6476e0` on `story/1.17` (the frontmatter's `baseline_commit` names the spec's own base).
- **The request's one step, as built** (`Installation.ts`, operation `askPasswordReset`): the deployment key's state in its one await (it depends on no email); then one `transactionSync`: email working and the key `ready`, else `password_reset_email_off` with nothing counted; the address's count (rows an hour old pruned, at most 100), over 10 an hour from a known address the same `{}` with no row, and an `email_limit_reached` entry at most once an hour for that address, for at most 20 addresses an hour, then one `more_addresses`; the 200 waiting reset rows, which stop only the waiting row; `addWaiting` with the normalised email and the address key; then `wake()` awaited in the same turn before the reply. An `unknown` address writes its row and is never limited (story 1.3's D-11). No statement names `users`; a test captures every statement and fails if one does.
- **D-26:** `ResetLinkStore.cancelForAccount(accountId, now, formerEmail?)` calls `EmailStore.dropResetRowsFor` in the caller's step: reset rows not started, of the claimed account or typed with the account's stored email or the former one. Callers: an issue, a link's use (both in `resetLinkStore.ts`), a promotion, a deactivation and an email change (with the old email) in `accountAdminStore.ts`, the person's own password change (`accountStore.ts`), story 1.13's recovery (`adminRecoveryStore.ts`). `cancelIssuedBy`, `cancel` and `acceptedByEmail` drop nothing.
- **D-28's server part:** `liveLinkOf` puts an administrator's live link first, then the one that expires last, then the newest, with `issuedBy` (null for an emailed link).
- **Decided here:** the address note's key is `address:‹key›`, as build 4's account key. The `more_addresses` entry names the address that set it off, because `append` takes a network actor only with an address and `wording.md` has no "Who" for many addresses (raised to the orchestrator, finding 9). `emailJob.ts` and `src/` are unchanged.
- **Existing tests changed** (no assertion weakened):
  - Exact lists and sweeps that every new route or operation joins: `route-classes.test.ts`, `signin-declarations.test.ts`, `invitation-routes.test.ts` (its sweep turns email on and asks for an email with no account), `two-step-routes.test.ts` (refused `password_reset_email_off` there), `account-store.test.ts`, `setup-store.test.ts`, `signin-store.test.ts`, `invitation-store.test.ts`, `two-step-store.test.ts`.
  - The signed-out session reply's new field (`false`): `signin-routes.test.ts`, `account-deactivation.test.ts`, `second-step-routes.test.ts`, `signin-store.test.ts`.
  - D-28's `issuedBy`: `reset-links.test.ts`, `emailed-reset-links.test.ts`. The amended summaries: `account-users-read.test.ts`, `reset-link-use.test.ts`.
  - `activity-secrets.test.ts`: `email_requests` classified; flow 8d asks through the route for a known and an unknown email.
  - Build 4's note: the three sweep tests ("is changed only by completeSignIn…", "change the two-step tables only…", "change the invitations table only…") get a 30-second timeout and nothing else.
- **Checks on the final tree:** tests first, 23 of 23 failing before the code; `npm run typecheck` passed; `npm test` 1,285 of 1,285; `npm run test:server` 96 files, 1,719 of 1,719; `npm run build` passed; the two new files 28 of 28 three times; the median-times test five times, medians (known, unknown) 3/3, 2/2, 3/3, 2/2, 2/3 ms. Browser tests not run: no file under `src/` changed.
- **Notes for later builds:**
  - Build 6: the notice row written in the issuing step is safe from D-26 in either order (the delete is limited to `reset` rows).
  - Build 8: `readSession` in `src/admin/setupState.js` does not yet carry `passwordResetByEmail`, and the client mocks of the signed-out reply (`tests/signin-client.test.mjs`, `tests/acceptance-*.test.mjs`, three browser specs) lack it.

## Orchestrator's verdicts (2026-12-17; Claude, accepted on Kevin's instruction)

- Finding 9, the `more_addresses` entry names the address that set it off: kept as built. It is true of that request, needs no text outside `wording.md`, and Activity names at most one address beyond the 20 an hour.
- Findings 21 and 28: accepted as limits 23 and 24 of `decisions.md`.
- Finding 26, `cancelIssuedBy` drops no waiting row: agreed, as intended.
- `server-tests/forgot-helpers.ts`, a shared harness the spec did not name: accepted.
- Every other rejection in the log above: agreed after reading the code.
