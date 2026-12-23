---
ticket: 1
title: "Story 1.11, spec 1: Reset links and cancelling in the store"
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

> Builds to D-1, D-2, D-3 (no version on these routes), D-8 (cancelled codes), D-9, D-10, D-11 (data), D-12, D-19 (the detail's `resetLink`), D-21, D-22, D-24, D-25 and D-28 as ruled. Owns criteria 4, 17 and 20; supports 1, 2, 3, 13, 16, 18 and 21. Takes deferred rows R1 (text), R2, R4, R10, R11. **Frozen 2026-12-04 on the rulings (all option (a)); ready for `bmad-build`.** Kevin's decisions built here: D-3, D-9, D-22.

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
- [ ] Tests first, run failing. (Not met as written: the tests were written after the code; see the Build Record, process gap. Each deliberate breakage was caught.)
- [x] Shapes, store, routes, refusals, cancels in deactivation and email change, read fields, handlers.

**Acceptance Criteria:**
- Criterion 4: → "Issue again". Criterion 17: → "Deactivate". Criterion 20: → "Issue", "Expiry".
- Supporting 2: → "Issue" (hash only, length, log). Supporting 13, 16: → "Cancel *". Supporting 18: → "Deactivated sender".
- Deferred R1 (text), R2: → "Email *". R4, R10: → "Cancel invitation", "Deactivated sender". R11: → "Deactivate".

**Deliberate breakages:** issue not cancelling the earlier link; deactivation not cancelling; cancel by email instead of link id; `liveLinks` answering the hash.

## Verification

`npm run typecheck`, `npm test` (the source sweep), `npm run test:server`, `npm run build`; `account-state.spec.mjs` and `user-detail.spec.mjs` in Chromium and WebKit iPhone, alone on the machine. Re-create every local installation (new table and column); say so in the build record.

## Done looks like

The matrix passes; story 1.9's and 1.10's tests pass with only `brownfield.md`'s listed changes.

## Build Record

Built 2026-12-04 on the worktree branch `claude/story-1-11-spec-1-2376a0`, cut from `story/1.11` at `49c3a02582e2e9c2ff08633bb260b7471773a072` (the frozen spec plus `develop` with pull request 22). The frontmatter's `baseline_commit` (`ab71555`, the story's code baseline) is left as written; the review diff was `site-studio/` against `49c3a02`, so the reviewers read only this spec's changes. The orchestrator froze the spec with the rulings, so it was taken as ready and step 2 was skipped (status `ready-for-dev` routes to step 3). `bmad-build` was rendered with the main checkout as its project root (BMAD is gitignored, not in the worktree); every output was written in the worktree. `sprint-status.yaml` was not synced: spec builds do not change it, on the orchestrator's instruction. One implementation subagent (`opus`, default effort) made the implementation and, re-engaged, the review patches; this session checked the diff, ran every check and triaged the review.

- **What was built.**
  - New `shared/resetLink.ts`: `RESET_LINK_TTL_MS` (24 h), `RESET_LINK_SECRET_LENGTH` (43), `isWellFormedResetLinkSecret`, `LINK_ID_LENGTH` (22), `linkIdField`, `accountResetLinkInput`, `accountResetLinkReply` `{ link, expiresAt, linkId, replaced }`, `resetLinkCancelInput`, `linkCancelReply` `{ cancelledAt }`.
  - New `server/installation/resetLinkStore.ts`: `password_resets` (D-1's columns; `link_id` primary key, `secret_hash` unique; indexes on `expires_at`, `account_id`, `issuer_id`); `prepareResetLink` (secret, SHA-256 and link id, made in the gate's one await because hashing is async), `newLinkId`, `issue(accountId, issuer, now, link)` (cancels live links of the account, inserts the hash only, prunes at most 20 expired rows, answers the secret once with `replaced`), `cancel`, `cancelForAccount`, `cancelIssuedBy`, `liveLinks(now, limit)` (active accounts only, by expiry, no hash), `liveLinkOf` (the detail's link). The header states standing rule 14, the restore statement (D-25) and that spec 2 adds read and use. `issue` takes a fourth argument, the link prepared before the step, so the check and the write stay in one step.
  - `invitationStore.ts`: `link_id TEXT NOT NULL UNIQUE` set at create; `liveInvitations` answers it; `cancelOne(linkId, now)` (`link_gone` unless live; rows kept); `liveInvitation` refuses in D-8's order: unknown `invitation_unusable`, cancelled `invitation_cancelled` (expired or not), expired `invitation_unusable`.
  - `accountAdminStore.ts`: `issueResetLink` (`account_not_found`, `account_is_yours`, `account_deactivated`, then issue); `deactivate` cancels the account's links after the sessions end, and the links it issued beside `cancelSentBy`; a demotion cancels the links it issued; `changeEmail` cancels the account's links, active or not; the Users read gains `resetLinks` and `resetLinksTruncated`; `detail` gains `resetLink`.
  - `Installation.ts`: `ResetLinkStore` built after `SignInStore`; operations `issueResetLink` and `cancelResetLink` (`ACCOUNT_ADMIN_ROUTES`), `cancelInvitation` (`INVITATION_ROUTES`), each through `gatedWithoutProject`.
  - `handlers.ts`: `accountResetLink` builds `‹publicAddress›/reset#‹secret›`; the two cancels; the Users read and the detail copy the new fields field by field. None of the three is retried after a bare reset.
  - `shared/routes.ts`: the three routes (administratorOnly, `bindsAccount`, `countsAsUse`) with `wording.md`'s summaries; the `accounts` and `accountDetail` summaries amended. `wording.md` gives the amended summaries only as "as story 1.10's, adding …", so their text was composed from that line and covers only what spec 1 adds (spec 3 adds the requirement).
  - `shared/refusal.ts`: `invitation_cancelled`, `reset_link_cancelled`, `link_gone`, `account_is_yours`, and `account_email_invited`'s new text, as `wording.md` gives them.
  - `shared/accounts.ts`: `usersReadInvitation.linkId`, `usersReadResetLink`, `accountResetLinkEntry`; `accountsReply` and `accountDetailReply` extended. Link ids there are `z.string()`, because `resetLink.ts` imports `accounts.ts`. `shared/invitation.ts`: `invitationCancelInput` (listed for spec 1 in `brownfield.md`).
  - Page: `src/admin/invitationClient.js` maps `invitation_cancelled` on read and accept to `{ kind: 'unusable', message }`, tested in `tests/invitation-client.test.mjs`.
- **Spec deviation: `src/admin/InvitationPage.jsx`.** The spec's Never line allows no `src/` file but the four it names, yet its Always line asks that `invitation_cancelled` show "the existing unusable view with its message", and `account-state.spec.mjs` expects the cancelled heading. The unusable view printed a fixed message chosen at module load, so the client alone could not show it. The build stopped and asked. The orchestrator ruled (a) on 2026-12-04 ("Claude, accepted on Kevin's instruction", not Kevin's own): keep the change and record it here. Reason: SPEC.md's shared-files list names `InvitationPage.jsx` for spec 1, and review A4's intent is that no build shows the wrong text for a cancelled invitation; (b) would defer the text, (c) would leave a failing test. The change is only this: `Unusable` takes an optional `message` (story 1.4's text by default), and the view state carries the client's message on the read and the accept path. The two-step offer in that file is untouched. `invitation.spec.mjs` was run unchanged in both browsers and passes.
- **Process gap: tests were written after the code.** The task list asked for tests first, run failing. The implementation subagent wrote the code first. All four deliberate breakages were then made and each was caught (table below). The orchestrator asked for no rework (2026-12-04).
- **Deliberate breakages.** Each was made alone by a script, the named test run against it, and the files restored (`git diff --stat` identical before and after).

| Breakage | Seen failing |
|---|---|
| Issue not cancelling the earlier link | `reset-links.test.ts` "Issue again and Replaced flag" |
| Deactivation not cancelling the account's links | `reset-links.test.ts` "Deactivate" |
| Cancel an invitation by email instead of link id (input, operation and store switched) | 9 tests in `link-cancel.test.ts`, "Replaced invitation" among them |
| `liveLinks` answering the hash | `reset-links.test.ts` "Read fields" (a store-level check: the handler's field-by-field copy would hide the hash from a route-level one) |

- **Matrix.** Every row is covered by a test in `reset-links.test.ts` or `link-cancel.test.ts` that ran and passed. Three rows involve spec 2's reset read or use (the Expiry boundary's "read", the Order row's "use", and criteria 4's and 20's read and use). Spec 1 has no reset read or use, so here they are tested at the store: cancel is refused `link_gone` at exactly issue + 24 h and works 1 ms before; the earlier link's `cancelled_at` is set; the link leaves the list and the detail. The invitation half is tested through the real read and accept. Spec 2's `reset-link-use.test.ts` owns the reset read and use answers.
- **Earlier stories' tests changed.**
  - From `brownfield.md`'s list:
    - `account-users-read.test.ts`: the new fields and summaries, and `link_id` on directly inserted rows.
    - `account-admin-changes.test.ts`: `account_email_invited`'s new text.
    - `account-deactivation.test.ts`, `invitation-projects.test.ts`, `account-demotion-invitations.test.ts`: a cancelled sender's invitation answers `invitation_cancelled`.
    - `invitation-routes.test.ts`: `invitation_cancelled`, and the three routes in its route sweep.
    - `invitation-store.test.ts`: `link_id` in the row, and `cancelInvitation` among the operations that write invitations.
    - `route-classes.test.ts`, `signin-declarations.test.ts`: the new routes.
    - `tests/invitation-client.test.mjs`: the mapping.
    - `browser-tests/account-state.spec.mjs` "Demoted with link shown" and `browser-tests/user-detail.spec.mjs` line 46: the new texts, and only those.
  - Not in that list. Each was forced by a sweep over every operation or route, and none changes what an earlier test asserts:
    - `account-admin-store.test.ts`: the route map and inputs for the two new operations.
    - `project-store.test.ts`: its `INVITATION_ROUTES` pin, and `cancelInvitation` in its route-acceptance sweep (review V1).
    - `two-step-routes.test.ts`: the reply sweep.
    - `account-store.test.ts`, `setup-store.test.ts`, `signin-store.test.ts`, `two-step-store.test.ts`: the operation lists; the last two also gain fixtures for the new operations.
- **Checks** (targeted local checks; the whole browser suite runs in CI on the story's pull request). After the review patches, each run alone: `npm run typecheck` clean; `npm test` 556 passed, 0 failed; `npm run test:server` 66 files, 1,096 tests passed; `npm run build` passed. Before the patches the same four passed (556 unit tests; 66 files, 1,096 server tests).
  - Browser, each project alone on the machine, on the tree before the review patches (the patches touched only three server test files): `account-state.spec.mjs`, `user-detail.spec.mjs`, and `invitation.spec.mjs` (added by the orchestrator's ruling, run unchanged).
  - Chromium: 79 passed (8.3 min). WebKit iPhone: 79 passed (6.7 min).
  - Playwright output went to a scratch folder outside the repository.
- **Not run:** the rest of the browser suite, `npm run smoke:selfhost`, `npm run test:sites`. No Wrangler, Cloudflare, GitHub or Jira call was made. `npm ci` installed `node_modules` from the lockfile; no dependency changed.
- **Local installations must be re-created.** `password_resets` is a new table and `invitations.link_id` a new `NOT NULL` column, with no conversion (standing rule 8). An installation made before this build has no `link_id`, so every invite fails, and it has no reset link table. Delete `site-studio/.wrangler/` in each checkout and set the installation up again; CI servers are fresh each run. This worktree had no `.wrangler/` state; nothing was deleted.
- **Leftover notes for the orchestrator:**
  1. For spec 2: `ResetLinkStore.cancel` uses the live condition without the active-account join that `liveLinks` and `liveLinkOf` use. A link of an inactive account left live by a direct write could therefore be cancelled though no list shows it; the routes cannot reach this, because deactivation cancels such links. Spec 2's read and use refuse an inactive account's link `reset_link_cancelled` (D-22); keep the conditions in step there (review B12).
  2. For spec 6: the accept path's cancelled view has no page-level test (deferred in `deferred-work.md`, 2026-12-04; review V2/B2).
  3. `newLinkId` lives in `resetLinkStore.ts`, and `invitationStore.ts` imports it from there. It is harmless; noted for whoever adds a third kind of link (review B6).
  4. The amended `accounts` and `accountDetail` summaries were composed from `wording.md`'s "as story 1.10's, adding …" lines; Kevin has not seen their exact text.

## Review Triage Log

Three review layers ran, each a fresh subagent on `opus` at **medium** effort (Kevin's explicit instruction): Blind Hunter (13 findings), Edge Case Hunter (2 findings), Verification Gap (2 gaps and 2 other findings). There was one round. The re-engaged implementation subagent applied the four patches; one finding was deferred and the rest rejected. No breakage was in place while the reviewers read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| V1 / V-other-1 / B11 | gap, blind | `cancelInvitation` dropped from `project-store.test.ts`'s route-acceptance sweep; the comment there claimed a sweep elsewhere that does not exist | medium | Patch: `cancelInvitation` back in the sweep with a live invitation's link id, `invitationCancel` and `accountResetLinkCancel` among the other routes; comment corrected |
| V2 / B2 | gap, blind | The accept path's cancelled view (`onUnusable(result.message)`) has no page-level test | medium | Defer: the fix is a test in `browser-tests/invitation.spec.mjs`, which the frozen Never line excludes from spec 1; `deferred-work.md` entry, owner spec 6 |
| V-other-2 / B8 | gap, blind | Dangling comment "An invitation's link id is not a reset link's." with no entry after it in `link-cancel.test.ts` | low | Patch: comment deleted (the case is in the own-kind test) |
| B10 | blind | `link-cancel.test.ts` "Cancel gone" title names a replaced case its loop lacks | low | Patch: the title now points to the separate "Replaced invitation" test |
| B9 | blind | The boundary test's comment in `reset-links.test.ts` says an issue 1 ms before the boundary replaces a link; the code does not do that | low | Patch: the comment now describes the code (the second issue finds no live link; the third at T + 24 h finds the second expired and prunes) |
| B1 | blind | `InvitationPage.jsx` changed outside the spec's Never list | false | Ruled (a) by the orchestrator, 2026-12-04; recorded above as a deviation |
| B3 | blind | The title of `account-state.spec.mjs:443`, "the link then no longer works", is stale | false | A cancelled link does no longer work; the title stays true |
| B4 / E1 | blind, edge | `headingAndDetail` splits refusal prose on ". "; a one-sentence message would show ".." and an empty detail | low | Rejected: both messages passed (`invitation_unusable`, `invitation_cancelled`) have two sentences; story 1.4's code split the same way; a guard adds a branch for a case nothing reaches |
| B5 | blind | Reply schemas type link ids as `z.string()` rather than `linkIdField` | low | Rejected: every id comes from `newLinkId`, which checks its length; the import would be circular (`resetLink.ts` imports `accounts.ts`) |
| B6 | blind | `invitationStore.ts` imports `newLinkId` from `resetLinkStore.ts` | low | Rejected: no caller diverges; leftover note 3 |
| B7 | blind | Duplicated cancel input schemas and test helpers | low | Rejected: two identical one-line schemas for D-10's two routes; no named drift |
| B12 | blind | `cancel` uses "live" without the active-account join of the lists | low | Rejected: the routes cannot reach it (deactivation cancels the links); leftover note 1 for spec 2 |
| B13 | blind | `cancelResetLink` filed under `ACCOUNT_ADMIN_ROUTES` but calls the store directly; `cancelInvitation` under `INVITATION_ROUTES` | low | Rejected: each sits with its kind's routes; the sweep gap this made easy to miss (V1) is patched |
| E2 | edge | The sweep in `invitation-routes.test.ts` would throw a TypeError, not an assertion, if no invitation existed | low | Rejected: test ergonomics only; the fixture always creates one |
