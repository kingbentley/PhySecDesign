---
title: "Story 1.13, spec 2: Recovery in the installation object"
type: 'feature'
created: '2026-12-07'
status: 'draft'
route: 'dispatch'
baseline_commit: 'b86911a'
story_key: '1-13-recovery-when-the-only-administrator-is-locked-out'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/deferred-intake.md'
---

> Builds to D-3 (parsing and the clock), D-4, D-5, D-6, D-7, D-16 as ruled. Needs spec 1. Owns criteria 3, 5, 6 and 9; supports 4, 7, 8, 12. Takes deferred rows I2, I3, I5. **Draft, awaiting rulings.**

## Intent

**Problem:** The installation object has no way to count, check, use or remember an administrator recovery code.

**Approach:** `shared/adminRecovery.ts` parses the secret; `server/installation/adminRecoveryStore.ts` keeps the current, replaced and used fingerprints and does the use in one step; set-up's counting is extracted so both share it (D-5).

## Boundaries & Constraints

**Always:**
- `shared/adminRecovery.ts`: `adminRecoverySecret` (strict zod: `v` literal 1, `email` via `emailField`, `codeHash` 64 lower-case hex, `expiresAt` safe positive integer); `parseAdminRecoverySecret(text)` → parsed or null (never throws, never echoes the text); `ADMIN_RECOVERY_TTL_MS` 3,600,000 and `ADMIN_RECOVERY_CLOCK_TOLERANCE_MS` 600,000. A unit test parses spec 1's real output (stand-in put) with it.
- Tables (data format 1, created if absent): `admin_recovery_current (id = 1, fingerprint, expires_at)`, `admin_recovery_replaced (fingerprint PK, replaced_at)`, `admin_recovery_used (fingerprint PK, account_id, used_at)`.
- `SetupStore`: the counting step of `attempt` (address and installation waits, raise, ticket) and `clearCounts` become functions both stores call; set-up's `attempt` keeps its own checks (`setup_closed`, D-7 fingerprints) and every existing test passes unchanged. Tickets carry the fingerprint they were issued under.
- Operations (registered in `Installation.ts` as `setupAttempt` is): `adminRecoveryAttempt { address, fingerprint, expiresAt }` → `{ ticket }`: clock check (`admin_recovery_clock` when `expiresAt > now + TTL + tolerance`), D-4's current/replaced rule (`admin_recovery_replaced`, nothing written), a new later fingerprint replaces and clears counts and tickets, then the shared counting (`admin_recovery_wait` with seconds). `adminRecoveryInfo { fingerprint, email, expiresAt }` (after the Worker matched the code): used → `admin_recovery_used`; `expiresAt <= now` → `admin_recovery_expired`; no active administrator with that email → `admin_recovery_account_unusable`; else `{ name, email, installationName, expiresAt }`; writes nothing. `adminRecoveryUse { fingerprint, ticket, email, expiresAt, passwordHash }`: the email key in its one await, then one `transactionSync` reading the clock again: ticket consumed (fingerprint must match; else `admin_recovery_code_wrong`), fingerprint still current, the info checks again, then D-6's writes in full, `admin_recovery_used` row, counts and tickets cleared; answers `{}`.
- No operation receives or stores a code. No refusal carries a value.

**Ask First:** any change to set-up's observable behaviour or counts.

**Never:** routes, handlers or pages (spec 3, 4); reading `env` in the object; starting a session.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Parse | spec 1's output; a missing key; an extra key; bad hex; not JSON | parsed; null ×4 | N/A |
| First code | no current; attempt | current set; counted; ticket | N/A |
| New code | address in a wait; later fingerprint | counts and tickets cleared; counted from 1 | N/A |
| Old copy | the replaced fingerprint; or a never-seen earlier one | nothing written; the earlier one recorded replaced | `admin_recovery_replaced` |
| Clock | `expiresAt` 71 min ahead | nothing written | `admin_recovery_clock` |
| Wait | 5 counted attempts from one address | sixth refused with seconds, not counted | `admin_recovery_wait` |
| Cap | 100 counted in an hour across addresses | refused | `admin_recovery_wait` |
| Shared tables | recovery attempts | rows in `setup_failures_by_address` and `setup_failures`; set-up tests unchanged | N/A |
| Info | active administrator | name, email, installation, expiry; nothing written | N/A |
| Account | no such email; deactivated; standard user; no users at all | nothing written | `admin_recovery_account_unusable` |
| Use | two-step on, three sessions, a pending second step, tickets, account checks, a live reset link, email in a wait, a marker issued before | `{}`; new hash; two-step row, set-ups, two-step recovery codes gone; every session, pending and ticket gone; email count gone; marker floor set; reset link cancelled; `two_step_offer` 1; used row; counts cleared | N/A |
| Required | `two_step_required` 1 | as Use, but offer left 0 and requirement kept | N/A |
| Twice | used fingerprint | nothing written | `admin_recovery_used` |
| Expired | clock at `expiresAt`; and passing it during the email-key await | nothing written | `admin_recovery_expired` |
| Replaced during | a newer code seen between attempt and use | nothing written | `admin_recovery_replaced` |
| Ticket | wrong, used or another fingerprint's ticket | nothing written | `admin_recovery_code_wrong` |
| Untouched | other administrators, role, memberships, version, address counts | unchanged | N/A |

## Code Map

- `server/installation/setupStore.ts` 47–80, 296–390; `resetLinkStore.ts` 211, 313–352; `signInStore.ts` 686, 1416, 1440, 1543; `twoStepStore.ts` 447; `Installation.ts` 334–350, 694–710.
- New: `shared/adminRecovery.ts`, `server/installation/adminRecoveryStore.ts`, `server-tests/admin-recovery-store.test.ts`, `tests/admin-recovery-secret.test.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] Parser, tables, extracted counting, three operations.

**Acceptance Criteria:**
- Criterion 3: → "Use", "Twice". Criterion 5: → "Use". Criterion 6: → "New code", "Old copy". Criterion 9: → "Wait", "Cap", "Shared tables".
- Supporting 4: → "Use", "Required". Supporting 7, 8, 12: → "Twice", "Expired". Deferred I2, I5: → "Use" (marker floor). I3: → "Shared tables".

**Deliberate breakages:** counting after the check; an earlier never-seen fingerprint replacing the current; the use leaving the two-step row; the use not setting the marker floor; info writing a row.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`. Re-create every local installation (new tables).

## Done looks like

The matrix passes; `setup-store.test.ts`, `setup-routes.test.ts`, `reset-link-use.test.ts` and `two-step-admin.test.ts` pass unchanged.
