---
title: 'Story 1.6, spec 4b: Name, password and sign-out-others routes'
type: 'feature'
created: '2026-11-26'
status: 'ready-for-dev'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/wording.md'
---

> Builds to D-5, D-7, D-8 and D-9 as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 5, 6, 13, 21, 38). It includes C1's tombstone rows, as ruled. Split from spec 4 by the orchestrator's ruling of 2026-11-26. Needs spec 4a. Takes `deferred-intake.md` rows 6 and 18 (reply).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The store can rename, change the password and end other sessions, but no route reaches these, and the fresh-codes reply carries no email.

**Approach:**
- Declare and handle `POST /api/v1/account/name`, `POST /api/v1/account/password` and `POST /api/v1/account/sessions/sign-out-others` (D-8).
- Give fresh codes their own reply with `email` (D-9), and map it in `twoStepClient.js`.
- Extend the smoke suite.

Covers CAP-1 (route), CAP-2 (routes), CAP-4.

## Boundaries & Constraints

**Always:**
- Each new route is `readsSessionCookie`, `appOriginOnly` and `countsAsUse: true`, and is commented "Route class (story 1.8): person only".
- Each takes `accountId`, which is passed to the store; the store refuses `account_changed` in its step (D-8).
- The password route runs in this order:
  1. A full queue answers `signin_busy` before anything else.
  2. `accountProfile` is read (retried once) for the email.
  3. `newPassword` is checked with `passwordField` and must not equal that email (`passwordEqualsEmail`); otherwise `invalid_input` naming `newPassword`, before any counting.
  4. `accountCheck` with purpose `change_password` and `accountId`.
  5. `verifyPassword` through `hashQueue`.
  6. On failure: `changePassword` with `outcome: failure`, and no second hash.
  7. On success: `hashPassword` through `hashQueue`, then `changePassword` with `email` and the hash.
- More password-route rules:
  - A busy second hash completes the ticket with `outcome: failure` and answers `signin_busy` (C2 as ruled).
  - `checkAccountPassword` passes the deployment key only for `turn_on` and `fresh_codes` (`handlers.ts` 173).
  - `currentPassword` uses `signInPasswordField`.
  - Never retried.
  - The reply `{ sessionsEnded }` sets the fresh marker and the new session cookie.
- Sign out others: `{ accountId }` → `{ sessionsEnded }`, with the new session cookie.
- `twoStepRecoveryCodes`' reply is `{ recoveryCodes, email }`. `codesOutcome` accepts it for fresh codes, and still accepts the plain shape for confirm.
- Smoke suite (`npm run smoke:selfhost`): a name change, then the account read across a restart (place null, self-hosted).
- **Clock (ruling 7):** the origin row ages `last_used_at` through `runInDurableObject` before the request, and compares it after.

**Ask First:** any other reply shape change.

**Never:** pages other than `twoStepClient.js`'s mapping; `browser-tests/playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Origin | each of the three without `Origin` or the header; `last_used_at` aged first | nothing changed or recorded | `origin_refused` |
| No session | each of the three | — | `not_signed_in` |
| Name | 81 characters | — | `invalid_input` `name` |
| Name, wrong account | `accountId` of another account | nothing changed | `account_changed` |
| Password, wrong current | — | counted; one hash run | `account_password_wrong` |
| Password, rules | 11 characters; 129 characters; equal to the email | nothing counted (five equal-to-email refusals raise no count) | `invalid_input` `newPassword` |
| Password, busy | full queue | nothing counted | `signin_busy` |
| Password, busy second hash | the verify let through, then `holdHashSlot` plus 20 waiting | count raised, password unchanged, ticket consumed | `signin_busy` |
| Password, two runs | success | exactly two `hashQueue` runs | N/A |
| Password, two-step off / no key / key mismatch | `withKey(installed, null)` as `two-step-routes.test.ts` 225; a changed key | the change succeeds | N/A |
| Password, success | other sessions | the old password refused at sign-in, the new one accepted; the other sessions' next read signed out | N/A |
| Second change in flight | two password changes sent on the same cookie; the first completes | the second answers `not_signed_in`; the password is the first change's | `not_signed_in` |
| Rotation | password change; sign out others | the old cookie's next request refused; the new cookie works | N/A |
| Tombstone through the read | `GET /api/v1/session` with the old cookie within 60 s after a password change, and after "Sign out everywhere else" | `{ signedIn: false }` and no clearing `Set-Cookie`; after 60 s the clearing line again | N/A |
| Sign out others | two others | their next session read signed out, cookie cleared; their next two-step read `not_signed_in`; the current one works | N/A |
| Fresh codes | right password and code | `{ recoveryCodes, email }` | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/shared/routes.ts` -- declarations (170–350).
- `site-studio/server/api/handlers.ts` -- `checkAccountPassword` (161–186, the key at 173), `twoStepRecoveryCodes` (527).
- `site-studio/src/account/twoStepClient.js` -- `codesOutcome` (191).
- `site-studio/server-tests/signin-helpers.ts` -- `holdHashSlot` (320).
- `site-studio/deploy/selfhost/smoke.mjs` (`npm run smoke:selfhost`) and its unit test `tests/selfhost-smoke.test.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] `site-studio/server-tests/account-change-routes.test.ts` (new) -- the matrix, written first and seen failing.
- [ ] Existing tests changed (only these):
  - `signin-declarations.test.ts` -- the three routes in the pinned list;
  - `two-step-routes.test.ts` 430 -- the fresh-codes reply only;
  - `two-step-page-text.test.ts` 152–153 -- `codesOutcome(200, { recoveryCodes })` for fresh codes only.
- [ ] `site-studio/shared/routes.ts`, `server/api/handlers.ts` -- the three routes and the fresh-codes reply.
- [ ] `site-studio/src/account/twoStepClient.js` -- the fresh-codes mapping only.
- [ ] The smoke suite step.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given a wrong current password, the rules and a full queue, each is refused as listed, and a right one changes the password (criterion 3). → Test:
- Given "Sign out everywhere else", each other session is refused on its next request (criterion 7). → Test:
- Given each of the three routes without the app's origin and header, it is refused (standing rule 13). → Test:
- Given the old cookie after a password change or "Sign out everywhere else", the session read answers without clearing the new cookie (C1 test 2). → Test:

**Deliberate breakages** (each with the test that catches it):
- The new hash made outside the queue: caught by the "two runs" row.
- `appOriginOnly` dropped from the password route: caught by the declarations sweep.
- The email rule checked after counting: caught by the rules row (the count rises).

## Verification

In `site-studio/`, one at a time: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`, `npm run test:browser` (nothing in a page uses the new routes yet except the fresh-codes mapping).

## Done looks like

- Criteria 3 and 7 are proven.
- Standing rules 2, 7 and 13 are shown.
- The rotation and tombstone rows pass.
- The existing browser suite passes.
