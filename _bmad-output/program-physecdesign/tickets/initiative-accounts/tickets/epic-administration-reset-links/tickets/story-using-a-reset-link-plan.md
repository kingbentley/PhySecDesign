---
ticket: 2
title: "Story 1.11, spec 2: Using a reset link"
type: 'feature'
created: '2026-12-04'
status: 'done'
route: 'dispatch'
baseline_revision: 'ab71555'
story_key: '1-11-administration-reset-links-and-two-step-control'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-reset-links/deferred-intake.md'
---

> Builds to D-1 (read and use), D-4, D-5, D-6, D-7 (the referrer paths), D-8 (`reset_link_unusable`), D-14 (the offer flag on use), D-22 (refusal at use; own password change cancels), D-23 and D-24 (prune on use) as ruled. Needs spec 1. Owns criteria 3, 5, 7, 14, 15 and 18; supports 2 and 6. Takes deferred rows R3, R6, R7, R8. **Frozen 2026-12-04 on the rulings (all option (a)); ready for `bmad-build`.** Kevin's decisions built here: D-6, D-22.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A reset link cannot be read or used, and nothing tells an account its password was reset.

**Approach:** Two public origin-checked routes (D-4) into `ResetLinkStore`; the use ends everything the old password opened (D-5); the notice rides on the next completed sign-in (D-6). Covers CAP-2's server part and CAP-3's.

## Boundaries & Constraints

**Always:**
- Routes, public and `appOriginOnly` (standing rule 13), secret only in the body, a malformed secret answered `reset_link_unusable` without the object: `resetLinkRead` POST `/api/v1/reset-links/read` `{ secret }` → `{ issuerName, installationName, email, name }` (idempotent, retried once, writes nothing); `resetLinkUse` POST `/api/v1/reset-links/use` `{ secret, password }` → `{}` (never retried after a bare reset, `countsAsUse: false`, sets no cookie). Both in `route-classes.test.ts`'s public list and `signin-declarations.test.ts`.
- The use's handler, in order: the hash queue's room check (`signin_busy`); shape; the read (refusals pass through); `passwordRules` with the account's email (`invalid_input`, field `password`); `hashPassword`; the account's email key made by the operation's await before its step (a public operation: no gate, no `prepare`); then one `transactionSync`, reading the clock again: link live (unused, uncancelled, unexpired) and account active, else `reset_link_unusable` / `reset_link_cancelled` (cancelled, or the account inactive, D-22); write the password hash; `used_at`; cancel the account's other live links; `SignInStore.endAllSessions(accountId)`; `clearEmailCount(emailKey)`; `setMarkerFloor(accountId, now)`; store `reset_notice_by` (the row's `issuer_name`) and `reset_notice_at` (now) on `users`; when two-step is off and not required set `two_step_offer = 1` (the column is created here; spec 3 uses it); prune at most 20 expired rows.
- `users` gains nullable `reset_notice_by TEXT` and `reset_notice_at INTEGER`, and `two_step_offer INTEGER NOT NULL DEFAULT 0` (`setupStore.ts`, data format 1). The sign-in completion that writes a session (password alone, and the second step) reads and clears both in its step and answers `passwordReset: { by, at }` (UTC ISO 8601) in `signInReply` / `secondStepReply`, omitted when null; a pending first step neither answers nor clears it.
- `AccountStore.changePassword` compares the ticket's `hash_identity` with the stored hash's; a difference is `account_password_wrong`, counts left as they are (D-23).
- `server/index.ts` adds `/reset` and `/reset/` to the paths answered `Referrer-Policy: no-referrer`.
- Two-step, recovery codes, memberships, role, version and the requirement are unchanged by the use.
- New refusal `reset_link_unusable`, route summaries, as `wording.md`.
- `AccountStore.changePassword` also cancels the account's live reset links in its step (D-22).
- `src/admin/signInClient.js` `signInOutcome` and `secondStepOutcome` (62–64, 109–110) accept, and ignore for now, the optional `passwordReset` and `offerTwoStep` fields, with `tests/signin-client.test.mjs`, so sign-in keeps working between specs 2 and 4 (review A3).

**Ask First:** creating a session on use; clearing address counts.

**Never:** `src/` beyond `signInClient.js`; browser files; any change to sign-in's counting rules.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Read | live link | issuer's name at issue, installation name, email, name; nothing written | N/A |
| Password still works | link issued, unused | old password signs in | N/A |
| Use | live link, valid password; three sessions, a pending second step, a ticket, an account check | `{}`; new hash; `used_at`; every listed row gone; old cookies `not_signed_in`; old password `signin_failed`, new one signs in | N/A |
| Wait cleared | email in a wait before | the new password signs in at once | N/A |
| Marker floor | a marker issued before | no longer skips the email's wait | N/A |
| Two-step kept | two-step on | next sign-in pending; a code completes it; recovery-code count unchanged | N/A |
| Notice | use, then sign in (password alone; and with a code) | reply has `passwordReset { by, at }`; a second sign-in has none | N/A |
| Notice, pending | password step only | no notice yet; it comes with the second step | N/A |
| Twice | used link, read and use | nothing written | `reset_link_unusable` |
| Expired | clock past 24 h | nothing written | `reset_link_unusable` |
| Cancelled | cancelled by a newer link or Cancel | nothing written | `reset_link_cancelled` |
| Deactivated | account deactivated (and a row left live by a direct write) | nothing written | `reset_link_cancelled` |
| Weak password | breaks a rule, or equals the email | nothing written | `invalid_input` (field `password`) |
| Busy | queue full | nothing written | `signin_busy` |
| Origin | read and use without the header; from another origin | nothing written | `origin_refused` ×4 |
| Malformed | secret of the wrong shape | the object not asked | `reset_link_unusable` |
| Ticket identity | a password ticket whose `hash_identity` differs (direct write) | nothing written | `account_password_wrong` |
| Bare reset | the use through `callObject` on a reset | not retried | N/A |
| Notice, recovery code | second step with a recovery code | notice answered once, then cleared | N/A |
| Offer on use | two-step off, not required | next sign-in answers `offerTwoStep: true` once | N/A |
| Expires during hash | link read live, clock past expiry inside the step | nothing written | `reset_link_unusable` |
| Own password change | a live reset link, then the person changes their password in My account | link cancelled | N/A |
| Page parser | sign-in reply with `passwordReset` | `signInOutcome` still answers signed in (unit test) | N/A |

</frozen-after-approval>

## Code Map

- `server/api/handlers.ts` `invitationRead` 537, `acceptInvite` 554 (the pattern); `signIn` 399, `secondStep` 454.
- `server/installation/signInStore.ts` `complete` 950, `secondStep` 1068, `endAllSessions` 1368, `clearEmailCount` 1383, `setMarkerFloor` 1486, `emailKey` 668; `SignInCompleted` 381–401.
- `server/installation/accountStore.ts` `changePassword`, `checkedAccount`; `setupStore.ts` `users` 82–98 and hash columns.
- `server/index.ts` `INVITE_PAGE_PATHS` 21, `withInvitePagePolicy` 38–44; `shared/routes.ts` `signInReply` 284.
- Tests: new `server-tests/reset-link-use.test.ts`; `signin-routes.test.ts`, `second-step-routes.test.ts` (optional field), route tests.
- `src/admin/signInClient.js` 62–64, 109–110; `tests/signin-client.test.mjs`; `server-tests/account-store.test.ts` (D-22, D-23 rows).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] Routes, store read and use, the notice columns and replies, `hash_identity`, referrer paths.

**Acceptance Criteria:**
- Criterion 3: → "Password still works", "Use". Criterion 5: → "Use", "Wait cleared", "Marker floor". Criterion 7: → "Two-step kept". Criterion 14: → "Twice". Criterion 15: → "Origin". Criterion 18: → "Deactivated".
- Supporting 6: → "Notice *". Supporting 2: the secret never in a row or the log on read and use.
- Deferred R3: → "Ticket identity". R6, R8: → "Marker floor". R7: → "Busy".

**Deliberate breakages:** the use not calling `endAllSessions`; not clearing the email count; the notice not cleared after it is answered; the use creating a session.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`. No browser file. Re-create every local installation (new `users` columns).

## Done looks like

The matrix passes; sign-in, second-step and password-change tests pass with only the optional reply field added.
