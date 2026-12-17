---
title: 'Story 1.17, spec 5: The "Forgot password" request'
type: 'feature'
created: '2026-12-17'
status: 'draft'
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

> **Touches secrets and access rules: build with an Opus implementer. Owns criteria 6, 12, 16, 19b and 21.**
> Draft, awaiting rulings: not ready for `bmad-build`.

## Intent

**Problem:** Nobody but an administrator can start a reset.

**Approach:** One public request that counts, writes a waiting row for build 4's job and answers the same for every email. Builds to D-5, D-6 (the address limit), D-11, D-12, D-15.

## Boundaries & Constraints

**Always:**
- Route `passwordForgot`: POST `/api/v1/password/forgot`, `public`, `appOriginOnly`, no session cookie. Input `{ email }` by the sign-in's email field. Reply `{}`.
- The operation receives the normalised email, the address key and the Worker's deployment key. Its one step: working and key ready, else `password_reset_email_off`; the address limit, a row in `email_requests` for each request admitted; the cap of 200 waiting reset rows, which stops only the waiting row; the row; `wake`. It contains no read of `users`, and a test fails if it does.
- Rows older than an hour are pruned from `email_requests`, at most 100 a request.
- `email_limit_reached` for `address`: at most one an hour for each address, at most 20 an hour in all, then one more saying so.
- The signed-out session reply gains `passwordResetByEmail`.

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
| Sign-in counts | 10 requests for one email | no wait, no count raised or cleared | N/A |
| Origin, header, a malformed email, a long one | each | refused before anything is counted | origin_refused, invalid_input |

## Code Map

`server/installation/emailStore.ts`, `Installation.ts`, `shared/routes.ts` (289, 504), `handlers.ts` (492), `server/installation/signInStore.ts` (`sessionInfo` 1794).

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The code above.
- [ ] New `server-tests/email-forgot.test.ts`; extend `activity-secrets.test.ts` (the table, a typed unknown email), the session reply's tests and the exact lists of `brownfield.md` section 13.
- [ ] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.
