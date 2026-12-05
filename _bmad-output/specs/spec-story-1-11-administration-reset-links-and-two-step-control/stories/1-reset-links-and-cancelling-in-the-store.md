---
title: "Story 1.11, spec 1: Reset links and cancelling in the store"
type: 'feature'
created: '2026-12-04'
status: 'draft'
route: 'dispatch'
baseline_commit: 'ab71555'
story_key: '1-11-administration-reset-links-and-two-step-control'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-11-administration-reset-links-and-two-step-control/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-11-administration-reset-links-and-two-step-control/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-11-administration-reset-links-and-two-step-control/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-11-administration-reset-links-and-two-step-control/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-11-administration-reset-links-and-two-step-control/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-11-administration-reset-links-and-two-step-control/deferred-intake.md'
---

> Builds to D-1, D-2, D-3 (no version on these routes), D-8 (cancelled codes), D-9, D-10, D-11 (data), D-12, D-19 (the detail's `resetLink`), D-21, D-22, D-24, D-25 and D-28 as ruled. Owns criteria 4, 17 and 20; supports 1, 2, 3, 13, 16, 18 and 21. Takes deferred rows R1 (text), R2, R4, R10, R11. **Every decision ruled 2026-12-04; not to be built until the orchestrator freezes the spec.** Kevin's decisions built here: D-3, D-9, D-22.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** No reset link exists, no single invitation can be cancelled, and a cancelled invitation answers the same refusal as a used one.

**Approach:** A `ResetLinkStore` on the invitation pattern (D-1); three administratorOnly routes beside story 1.10's (D-2, D-10); deactivation and an email change cancel reset links (D-21, D-22); the Users read lists both kinds with link ids (D-11). Covers CAP-1's server part, CAP-6's server part, CAP-7.

## Boundaries & Constraints

**Always:**
- New `shared/resetLink.ts`: `RESET_LINK_TTL_MS` (24 h), the secret shape (43 base64url characters, a well-formedness check as `isWellFormedInvitationSecret`), `LINK_ID` shape (22 base64url characters), inputs and replies of this spec's routes.
- New `server/installation/resetLinkStore.ts` with `password_resets` (D-1's columns, `secret_hash` UNIQUE, indexes on `expires_at` and `account_id`), created under data format 1, built after `SignInStore` in `Installation.ts`. Methods: `issue(accountId, issuer, now)` (cancels live links of the account, inserts, prunes at most 20 expired rows, answers secret once, `expiresAt`, `linkId`), `cancel(linkId, now)`, `cancelForAccount(accountId, now)`, `liveLinks(now, limit)` (by expiry, only links of active accounts, never the hash), `cancelIssuedBy(issuerId, now)`. The header comment states standing rule 14, the restore statement (D-25) and that spec 2 adds read and use.
- `invitations` gains `link_id TEXT NOT NULL UNIQUE`, set at create; `liveInvitations` answers it; `cancelOne(linkId, now)`; `liveInvitation` callers answer `invitation_cancelled` for a row with `cancelled_at` (read and accept), `invitation_unusable` otherwise.
- Routes (administratorOnly, `bindsAccount`, `countsAsUse`, origin-checked, never retried after a bare reset, in `route-classes.test.ts` and `signin-declarations.test.ts`): `accountResetLink` POST `/api/v1/accounts/reset-link` `{ accountId, userId }` → `{ link, expiresAt, linkId, replaced }` (link built by the Worker from `publicAddress`, `/reset#‹secret›`); `accountResetLinkCancel` POST `/api/v1/accounts/reset-link/cancel` `{ accountId, linkId }`; `invitationCancel` POST `/api/v1/invitations/cancel` `{ accountId, linkId }`; each cancel answers `{ cancelledAt }`. Order after the gate: `account_not_found` (issue), `account_is_yours` (issue on oneself, D-28), `account_deactivated` (issue), `link_gone` (cancel of a link not live).
- `AccountAdminStore.deactivate` calls `cancelForAccount` after the sessions end; `changeEmail` calls it in its step, active or not. `deactivate` and the demotion branch of `changeRole` also call `ResetLinkStore.cancelIssuedBy(issuerId, now)` (index on `issuer_id`), where `cancelSentBy` is called (D-22). Reactivation and promotion revive nothing.
- The Users read gains `invitations[].linkId`, `resetLinks` (capped at `USERS_READ_LIMIT` by expiry, `resetLinksTruncated`); `accountDetail` gains `resetLink: { linkId, expiresAt } | null`. Story 1.10's tests pinning the reply change as `brownfield.md` lists.
- New refusals `reset_link_cancelled`, `invitation_cancelled`, `link_gone`; `account_email_invited`'s new text; route summaries; all as `wording.md`.
- Refusal order for a link, the same on read, use and accept (D-8): malformed or unknown, cancelled (or account inactive), used, expired (`expires_at <= now`).
- The page's `src/admin/invitationClient.js` (`readOutcome`, `acceptOutcome`) maps `invitation_cancelled` to the existing unusable view with its message, with `tests/invitation-client.test.mjs`; `browser-tests/account-state.spec.mjs` "Demoted with link shown" and `browser-tests/user-detail.spec.mjs` (the `account_email_invited` expectation, line 46) take the new texts, and only those (reviews A4, S1).
- `server-tests/invitation-projects.test.ts` (234–247) and `account-deactivation.test.ts` (303–311) expect `invitation_cancelled` for a cancelled sender's invitation (review S2).

**Ask First:** keeping any secret beyond the issuing reply; any change to how an invitation is replaced.

**Never:** `src/` and browser files beyond the four named above; the reset read or use (spec 2); two-step (spec 3).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Issue | active account | `{ link, expiresAt = now + 24 h, linkId }`; row with the hash only; the secret 43 characters; no secret in any row or the log; password, sessions, two-step unchanged | N/A |
| Issue again | a live link exists | earlier row `cancelled_at` set; one live row | N/A |
| Issue, deactivated | inactive account | nothing written | `account_deactivated` |
| Cancel reset | live link | `cancelled_at` set; absent from `resetLinks` | N/A |
| Cancel invitation | live invitation | `cancelled_at` set, rows kept; read and accept `invitation_cancelled` | N/A |
| Cancel gone | used, cancelled, expired, replaced or unknown link id | nothing written | `link_gone` |
| Replaced invitation | invite again for the email, then cancel the old link id | new invitation untouched | `link_gone` |
| Deactivate | live reset link | cancelled in the step; reactivation leaves it cancelled | N/A |
| Deactivated sender | story 1.9's cancelled invitation | read and accept | `invitation_cancelled` |
| Email change | live reset link | cancelled in the step (active and deactivated account) | N/A |
| Email invited | change to an invited address | nothing written; new text | `account_email_invited` |
| Read fields | two invitations, one reset link | `linkId` on each; `resetLinks` without hash; detail's `resetLink` | N/A |
| Expiry | clock past 24 h | absent from lists; pruned by the next issue (at most 20) | N/A |
| Refusals | standard user; signed out; another page's account; no header; other origin; malformed id | nothing written | `administrator_only`; `not_signed_in`; `account_changed`; `origin_refused` ×2; `invalid_input` |
| Bare reset | a change through `callObject` on a reset | not retried | N/A |
| Self issue | the administrator's own account | nothing written | `account_is_yours` |
| Replaced flag | issue with no live link; with one | `replaced: false`; `replaced: true` | N/A |
| Issuer demoted or deactivated | the issuer's live reset links for other accounts | cancelled in the demoting or deactivating step | N/A |
| Expiry boundary | read and cancel at exactly issue + 24 h; 1 ms before | refused (`link_gone` for cancel); works | N/A |
| Order | a cancelled link past its expiry, before pruning | read and accept or use | `reset_link_cancelled` / `invitation_cancelled` |

</frozen-after-approval>

## Code Map

- `server/installation/invitationStore.ts` (SCHEMA 79–99, `createInvitation` 252, `cancelSentBy` 312, `liveInvitations` 324, `invitationInfo` 348, `acceptInvitation` 372); `server/auth/session.ts` `sha256Hex`, `toBase64Url`.
- `server/installation/accountAdminStore.ts` `accounts` 128, `detail` 161, `deactivate` 222, `changeEmail` 277.
- `shared/accounts.ts` 35–119; `shared/routes.ts` (beside story 1.10's routes); `shared/refusal.ts`.
- `server/installation/Installation.ts` (`ACCOUNT_ADMIN_ROUTES` 144, `INVITATION_ROUTES` 207, construction 242–271); `server/api/handlers.ts` (`invite` 518–531 for the link).
- Tests: new `server-tests/reset-links.test.ts`, `link-cancel.test.ts`; `route-classes.test.ts`, `signin-declarations.test.ts`; the spec-1 rows of `brownfield.md`'s table.
- Page and browser files of this spec: `src/admin/invitationClient.js` 128–160, `tests/invitation-client.test.mjs`, `browser-tests/account-state.spec.mjs` (467), `browser-tests/user-detail.spec.mjs` (46).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] Shapes, store, routes, refusals, cancels in deactivation and email change, read fields, handlers.

**Acceptance Criteria:**
- Criterion 4: → "Issue again". Criterion 17: → "Deactivate". Criterion 20: → "Issue", "Expiry".
- Supporting 2: → "Issue" (hash only, length, log). Supporting 13, 16: → "Cancel *". Supporting 18: → "Deactivated sender".
- Deferred R1 (text), R2: → "Email *". R4, R10: → "Cancel invitation", "Deactivated sender". R11: → "Deactivate".

**Deliberate breakages:** issue not cancelling the earlier link; deactivation not cancelling; cancel by email instead of link id; `liveLinks` answering the hash.

## Verification

`npm run typecheck`, `npm test` (the source sweep), `npm run test:server`, `npm run build`; `account-state.spec.mjs` and `user-detail.spec.mjs` in Chromium and WebKit iPhone, alone on the machine. Re-create every local installation (new table and column); say so in the build record.

## Done looks like

The matrix passes; story 1.9's and 1.10's tests pass with only `brownfield.md`'s listed changes.
