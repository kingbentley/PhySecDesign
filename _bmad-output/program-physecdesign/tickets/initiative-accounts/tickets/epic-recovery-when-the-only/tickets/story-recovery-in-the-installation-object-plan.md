---
ticket: 2
title: "Story 1.13, spec 2: Recovery in the installation object"
type: 'feature'
created: '2026-12-07'
status: 'done'
route: 'dispatch'
baseline_revision: 'b86911a'
story_key: '1-13-recovery-when-the-only-administrator-is-locked-out'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-recovery-when-the-only/deferred-intake.md'
---

> Builds to D-3 (parsing and the clock), D-4, D-5, D-6, D-7, D-16 as ruled. Needs spec 1. Owns criteria 3, 5, 6 and 9; supports 4, 7, 8, 12. Takes deferred rows I2, I3, I5. Kevin's decisions built here: D-3, D-4, D-5, D-6, D-7, D-19 (the object's part). **Frozen 2026-12-07 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The installation object has no way to count, check, use or remember an administrator recovery code.

**Approach:** `shared/adminRecovery.ts` parses the secret; `server/installation/adminRecoveryStore.ts` keeps the current, replaced and used fingerprints and does the use in one step; set-up's counting is extracted so both share it (D-5).

## Boundaries & Constraints

**Always:**
- `shared/adminRecovery.ts`: `adminRecoverySecret` (strict zod: `v` literal 1, `email` via `emailField`, `codeHash` 64 lower-case hex, `expiresAt` safe positive integer); `parseAdminRecoverySecret(text)` → parsed or null (never throws, never echoes the text); `ADMIN_RECOVERY_TTL_MS` 3,600,000 and `ADMIN_RECOVERY_CLOCK_TOLERANCE_MS` 600,000. A unit test parses spec 1's real output (stand-in put) with it.
- Tables (data format 1, created if absent): `admin_recovery_current (id = 1, fingerprint, expires_at)`, `admin_recovery_replaced (fingerprint PK, replaced_at)`, `admin_recovery_used (fingerprint PK, account_id, used_at)`.
- `SetupStore`: the counting step of `attempt` (address and installation waits, raise, ticket) and `clearCounts` become functions both stores call; set-up's `attempt` keeps its own checks (`setup_closed`, D-7 fingerprints) and every existing test passes unchanged. Tickets carry the fingerprint they were issued under.
- Operations (registered in `Installation.ts` as `setupAttempt` is): `adminRecoveryAttempt { address, fingerprint, email, expiresAt, matched }` → `{ ticket }`: no account yet → `admin_recovery_account_unusable` uncounted; clock (`admin_recovery_clock` when `expiresAt > now + TTL + tolerance`, or a never-seen fingerprint already expired); D-4's rule in its order (`admin_recovery_replaced`; a new fingerprint replacing and clearing counts and tickets; a same fingerprint with another email or expiry → replaced; the current one used or expired → `admin_recovery_not_issued`), none counted; then the shared counting, the waits refusing only when `matched` is false (D-19; `admin_recovery_wait` with seconds); a ticket. The `matched` flag only lifts the waits: the ticket is still checked by the use. `adminRecoveryInfo { fingerprint, email, expiresAt }` (after the Worker matched the code): used → `admin_recovery_used`; `expiresAt <= now` → `admin_recovery_expired`; no active administrator with that email → `admin_recovery_account_unusable`; else `{ name, email, installationName, expiresAt }`; writes nothing. `adminRecoveryUse { fingerprint, ticket, email, expiresAt, passwordHash }`: the email key in its one await, then one `transactionSync` reading the clock again, in this order (review E2): fingerprint still current (`admin_recovery_replaced`), not used (`admin_recovery_used`), not expired (`admin_recovery_expired`), ticket consumed under this fingerprint (`admin_recovery_code_wrong`), the account checks again (`admin_recovery_account_unusable`); then D-6's writes in full (with `reset_notice_*` cleared), the `admin_recovery_used` row, counts and tickets cleared; answers `{}`.
- No operation receives or stores a code. No refusal carries a value.

**Ask First:** any change to set-up's observable behaviour or counts.

**Split point, if the spec proves too large for one session:** part one is the parser, the three tables, the extracted counting and `adminRecoveryAttempt` with every matrix row through "Set-up open" (counting, D-4's order, the clock, D-19's waits), with `setup-store.test.ts` and `account-store.test.ts` passing; commit and stop there, recording it. Part two is `adminRecoveryInfo` and `adminRecoveryUse` with the rest of the matrix ("Info" onward). The orchestrator then starts a second session for part two; the spec id stays "2".

**Never:** routes, handlers or pages (spec 3, 4); reading `env` in the object; starting a session.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Parse | spec 1's output; a missing key; an extra key; bad hex; not JSON | parsed; null ×4 | N/A |
| First code | no current; attempt | current set; counted; ticket | N/A |
| New code | address in a wait; later fingerprint | counts and tickets cleared; counted from 1 | N/A |
| Old copy | the replaced fingerprint; or a never-seen earlier one while the current is live and unused | nothing written; the earlier one recorded replaced; not counted | `admin_recovery_replaced` |
| Spent current | old copy presents the current fingerprint, already used; or expired | nothing written, not counted | `admin_recovery_not_issued` |
| Replaces a spent one | current used, or expired; a never-seen fingerprint with an earlier expiry | it becomes current; counts cleared | N/A |
| Same hash, other details | current fingerprint presented with another email or expiry | nothing written | `admin_recovery_replaced` |
| First seen expired | never-seen fingerprint with `expiresAt <= now` | nothing written | `admin_recovery_clock` |
| Clock boundary | `expiresAt` exactly now + 70 min; and 70 min + 1 ms | counted; refused | `admin_recovery_clock` (second) |
| Matched during a wait (D-19) | address in a wait; `matched` true | counted; ticket | N/A |
| Unmatched during a wait | `matched` false | not counted | `admin_recovery_wait` |
| Set-up open | no account | nothing counted, set-up's tickets untouched | `admin_recovery_account_unusable` |
| Two uses at once | two tickets, two uses | one `{}`; the other nothing written | `admin_recovery_used` |
| Changed during the await | the account demoted, deactivated or its email changed during the email key | nothing written | `admin_recovery_account_unusable` |
| Email moved | the email now belongs to another active administrator | that account recovered | N/A |
| Notice cleared | `reset_notice_*` set by an earlier reset | cleared by the use | N/A |
| Inputs hold a hash | every operation's recorded input | no 24-symbol value; only `codeHash` | N/A |
| Only the attempt writes current | every other operation | never writes `admin_recovery_current` | N/A |
| Restore and operations list | `account-store.test.ts` | the three operations and three tables listed; a revision restore leaves them unchanged (D-16) | N/A |
| Wait | 5 counted unmatched attempts from one address | sixth (unmatched) refused with seconds, not counted | `admin_recovery_wait` |
| Cap | 100 counted in an hour across addresses | the next unmatched refused | `admin_recovery_wait` |
| Shared tables | recovery attempts | rows in `setup_failures_by_address` and `setup_failures`; set-up tests unchanged | N/A |
| Info | active administrator | name, email, installation, expiry; nothing written | N/A |
| Account | no such email; deactivated; standard user; no users at all | nothing written | `admin_recovery_account_unusable` |
| Use | two-step on, three sessions, a pending second step, tickets, account checks, a live reset link, email in a wait, a marker issued before | `{}`; new hash; two-step row, set-ups, two-step recovery codes gone; every session, pending and ticket gone; email count gone; marker floor set; reset link cancelled; `two_step_offer` 1; used row; counts cleared | N/A |
| Required | `two_step_required` 1 | as Use, but offer left 0 and requirement kept | N/A |
| Twice | used fingerprint | nothing written | `admin_recovery_used` |
| Expired | clock at `expiresAt`; and passing it during the email-key await; a millisecond before | nothing written; accepted (last) | `admin_recovery_expired` (first two) |
| Replaced during | a newer code seen between attempt and use | nothing written | `admin_recovery_replaced` |
| Ticket | wrong, used or another fingerprint's ticket | nothing written | `admin_recovery_code_wrong` |
| Untouched | other administrators, role, memberships, version, address counts | unchanged | N/A |

</frozen-after-approval>

## Code Map

- `server/installation/setupStore.ts` 47–80, 296–390; `server-tests/account-store.test.ts` 1190–1258 (operations list, restore); `resetLinkStore.ts` 211, 313–352; `signInStore.ts` 686, 1416, 1440, 1543; `twoStepStore.ts` 447; `Installation.ts` 334–350, 694–710.
- New: `shared/adminRecovery.ts`, `server/installation/adminRecoveryStore.ts`, `server-tests/admin-recovery-store.test.ts`, `tests/admin-recovery-secret.test.mjs`.

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] Parser, tables, extracted counting, three operations.

**Acceptance Criteria:**
- Criterion 3: → "Use", "Twice", "Inputs hold a hash", "Spent current". Criterion 5: → "Use". Criterion 6: → "New code", "Old copy", "Replaces a spent one". Criterion 9: → "Wait", "Cap", "Shared tables", "Matched during a wait". D-16: → "Restore and operations list".
- Supporting 4: → "Use", "Required". Supporting 7, 8, 12: → "Twice", "Expired". Deferred I2, I5: → "Use" (marker floor). I3: → "Shared tables".

**Deliberate breakages:** counting after the check; an earlier never-seen fingerprint replacing the current; the use leaving the two-step row; the use not setting the marker floor; info writing a row.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`. The new tables are created if absent, so no installation is re-created.

## Done looks like

The matrix passes; `setup-store.test.ts`, `setup-routes.test.ts`, `call-retry.test.ts`, `reset-link-use.test.ts` and `two-step-admin.test.ts` pass unchanged; `account-store.test.ts` changes only by the new operations and tables.

## Build Record

- Built whole (2026-12-07), not split: the parser, the three tables, the extracted counting and all three operations. Implementation by a subagent on `opus`; the review layers (Blind Hunter, Edge Case Hunter, Verification Gap) each ran on `opus` at medium effort, as Kevin instructed.
- `admin_recovery_current` has an `email` column beside `fingerprint` and `expires_at`. The frozen table list names only those two, but D-3 (Kevin's) says the object "stores the email and expiry with the fingerprint when it first sees it", and the matrix row "Same hash, other details" cannot be met without it. Flagged to the orchestrator for confirmation.
- Existing tests changed only by the three new operation names or their sweep fixtures: `setup-store.test.ts` (its operations list, three names added, nothing else), `account-store.test.ts` (operations list, restore tables), and the operation sweeps in `signin-store.test.ts`, `invitation-store.test.ts` and `two-step-store.test.ts` (a fixture each, and `adminRecoveryUse` in their "changes sessions / two-step tables" lists).
- Review diff base: `1945ef4` (spec 1's merge, this build's starting point), not the frontmatter's `b86911a`, so spec 1's already-reviewed work was not reviewed again.
- The object throws `admin_recovery_*` codes not yet in `shared/refusal.ts`; spec 3 adds them with the routes.
- The five deliberate breakages were each applied by the implementer and caught by the store tests.

## Review Triage Log

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| 1 | Edge, Blind | `info` does not check that the fingerprint is current or unreplaced, nor the clock | low | D-11: each request runs the attempt first, which refuses replaced, non-current and clock cases; only a newer code seen between the attempt and the info of one request reaches it, and the use then refuses `admin_recovery_replaced`. The spec's info rule lists exactly used, expired, account | rejected |
| 2 | Edge | A second code from a clock behind is recorded replaced for good | false | D-4 and the "Old copy" row require recording it; its expiry is at or before the live code's, so by the time that one expires the second has expired too | rejected |
| 3 | Edge | A replaced fingerprint with a far-future expiry answers `admin_recovery_clock`, not replaced | false | D-8 and the spec put the clock check before D-4's rule | rejected |
| 4 | Edge | A missing settings row throws a plain Error | false | Set-up writes the settings row in the same transaction as the first account; the attempt refuses when no account exists. Same guard as `ResetLinkStore.info` | rejected |
| 5 | Blind | The page can show one account and the use reset another when the email moves | false | Ruled behaviour: D-7 (Kevin's, review E11) and the matrix row "Email moved" | rejected |
| 6 | Blind | An expired-before-first-use code is reported as a wrong clock | false | Ruled: D-3 (Kevin's) refuses a never-seen expired code as `admin_recovery_clock` | rejected |
| 7 | Blind | Correct codes raise the counts; `clearCounts` says "wrong-code" | low | D-19 (Kevin's) rules that every attempt counts; the wording is set-up's own, unchanged | rejected |
| 8 | Blind | The new-code transaction and the counting are two steps | false | No await between them and the object runs one call at a time; the only throw after the clear is a wait, impossible with the counts just cleared | rejected |
| 9 | Blind | `expiresAt` and the hash rule are defined twice | low | The secret's schema and the operation inputs could drift, so the object would refuse what the Worker parsed | patch |
| 10 | Blind | `ADMIN_RECOVERY_TABLES` exported and unused | low | No reference anywhere | patch |
| 11 | Blind | `admin_recovery_replaced` and `_used` grow without limit | false | Fingerprints come only from the Worker secret, so rows grow by one or two per command run by the operator | rejected |
| 12 | Blind | No test of a deciding clock behind `now` | low | `Math.max(now, clock)` copied from the reset-link use; test-only gap, unlikely to break | rejected |
| 13 | Blind | "Two uses at once" may not overlap | maybe-false | Would need proof both uses reach the email-key await before either commits; at most low | rejected |
| 14 | Blind | A recovery leaves no notice | false | Ruled: D-6 (Kevin's) stores no notice; the log is story 1.14's (D-17, dated line exists) | rejected |
| 15 | Blind | Test helpers copied across files | low | Refactor beyond a direct correction; no defect | rejected |
| 16 | Blind | The info fixture depends on sweep order | low | The sweep's order is fixed in the file | rejected |
| 17 | Blind | Parser test title; no whitespace case | false | `JSON.parse` accepts surrounding whitespace; the parser never includes the text in its result | rejected |
| 18 | Verification | The registered `adminRecoveryUse`'s real deciding clock is never tested | low (gap, pre-verified) | Dropping `() => Date.now()` from the registration fails no test | patch |
| 19 | Verification | `createFirstAdministrator` keeps an inline ticket delete beside `consumeTicket` | low | The header claims one shared function | patch |
