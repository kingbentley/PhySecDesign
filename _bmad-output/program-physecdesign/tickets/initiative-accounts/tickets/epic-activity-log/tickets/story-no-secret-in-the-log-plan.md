---
ticket: "3c"
title: "Story 1.14, spec 3c: No secret in the log"
type: 'feature'
created: '2026-12-09'
status: 'done'
route: 'dispatch'
baseline_revision: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/brownfield.md'
---

> Builds to D-15. Needs specs 2 to 3b (every flow writes its entries). Owns criterion 11. **Frozen 2026-12-09 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing shows that no entry holds a password, token, code or link.

**Approach:** One server test runs every secret-bearing flow, then searches both log tables for every secret, its stored forms and every secret-bearing value elsewhere in the installation.

## Boundaries & Constraints

**Always:**
- `server-tests/activity-secrets.test.ts`, through the routes, in this order: set-up with its code; a sign-in; a failed sign-in with another password; a failed sign-in with an unknown email; two-step set-up with the deployment key, a sign-in with a code and one with a recovery code, renewing codes; an invitation issued and accepted; a reset link issued and used; a password change; a wrong administrator recovery code and a use.
- The search set (D-15): every secret entered or answered (passwords, the unknown email entered, the set-up code, invitation and reset secrets and their full links, session, pending and marker cookie values, the two-step secret and codes, recovery codes as entered and normalised, the administrator recovery code, the deployment key); the SHA-256 hex of each and of each normalised form; the unknown email's HMAC key (`emailKey`); every value of every secret-bearing column read from the other tables after the flows (password hashes and salts, session, ticket and pending hashes, two-step ciphertexts and recovery-code hashes, administrator recovery fingerprints); each password's first 12 characters.
- The check: every text column of every row of `activity_log` and `activity_failure_accounts`, read through `runInDurableObject`; a value matches as a substring, except six-digit codes, which match only as whole tokens. The test also asserts the log holds the flows' entries, so an empty log cannot pass.
- The test prints no secret on failure: it names the column, the row id and which kind of secret matched.

**Ask First:** leaving any flow out.

**Never:** a secret in a test's output, a snapshot or a committed file.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Secrets (criterion 11) | every flow above | no stored column holds any value of the search set | N/A |
| Not empty | after the flows | at least one entry of each flow's kind | N/A |
| Planted (deliberate) | a test-only append whose detail copies a session hash (schema bypassed in a stub) | the test fails naming the column | N/A |

</frozen-after-approval>

## Code Map

- `server-tests/helpers.ts`, `signin-helpers.ts`, `two-step-fixtures.ts`, `totp-codes.ts`; the flows' existing route tests for set-up patterns.

## Tasks & Acceptance

**Execution:**
- [x] The test, run against the built entries; the planted case shown failing, then removed.

**Acceptance Criteria:**
- Criterion 11: → "Secrets", "Not empty".

**Deliberate breakages:** putting the reset link's secret hash in `password_reset`'s detail; storing the unknown email entered.

## Verification

`npm run typecheck`, `npm run test:server`.

## Done looks like

The matrix passes; the deliberate breakages each fail it.

## Build Record

Built 2026-12-09 with `bmad-build` on branch `claude/story-1-14-build-3c-2bc3ff` (cut from `story/1.14` at `653875e`, spec 3b merged). Implementation by a subagent on `opus` (the session's model), re-engaged for the review's patches; the three review layers on `opus` at medium effort (Kevin's instruction). The sprint-status sync was skipped: SPEC.md forbids a spec build to change `sprint-status.yaml`. `baseline_commit` (`f51009d`) predates the spec's own commits, so the reviewed diff was taken against `653875e` and holds `site-studio/` only. Beside the workflow's handoff, the dispatch to the implementing subagent carried the orchestrator's binding constraints (no production code, stop on a real secret, never print a secret, no commit).

- **What was built.** One new file, `site-studio/server-tests/activity-secrets.test.ts` (one test). No helper changed. No sweep allowance was needed: `tests/activity-append-only-sweep.test.mjs` scans `server/`, `shared/`, `src/`, `scripts/` and `deploy/` only, and the test reads the log tables inside `runInDurableObject`, as the earlier activity server tests do. Nothing under `server/`, `shared/` or `src/` changed.
- **Flows, through the routes, in the spec's order:**
  1. Set-up with its code, entered in lower case with spaces.
  2. A sign-in.
  3. A failed sign-in with another password.
  4. A failed sign-in with an unknown email, in mixed case.
  5. Two-step set-up with the deployment key. Then a sign-in with a code from the signed-in browser, with one wrong code and one wrong recovery code tried at that second step first. Then a sign-in with a recovery code, then renewing codes.
  6. A project created, then an invitation (with that project) issued and accepted.
  7. A reset link issued and used.
  8. A password change. The new password holds full-width letters that NFKC changes.
  9. A wrong administrator recovery code, then a use.
- **Search set (D-15):**
  - **Passwords:** each one, its NFKC form and its first 12 characters.
  - **Emails and codes:** the unknown email as entered and normalised; the set-up code as made, as entered and normalised; the deployment key.
  - **Administrator recovery:** the code, right and wrong, as entered and normalised; the `ADMIN_RECOVERY` secret.
  - **Two-step:** the secret (base32, lower case, hex, base64), its authenticator address, and every code used or entered.
  - **Recovery codes:** as shown, as entered (right and wrong) and normalised, and the renewed ones.
  - **Links and cookies:** the invitation and reset secrets and their full links; every session, pending and marker cookie set.
  - **Derived forms:** the SHA-256 hex of each value and of each normalised form; the unknown email's `emailKey`; each value's JSON-escaped and URI-encoded forms, where they differ.
  - **Stored values:** every value ever written to a secret-bearing column during the flows, plus the values stored at the end. The writes are captured by test-only SQLite `AFTER INSERT` and `AFTER UPDATE` triggers into a test-only table.
- **Secret-bearing columns included:**
  - **Accounts:** `users` (password_salt, password_hash); `signin_identity` (marker_key, email_key).
  - **Sessions:** `sessions`, `sessions_deactivated` and `session_details` (token_hash); `session_rotations` (old_hash, new_hash).
  - **Sign-in counting:** `signin_email_failures` (email_key); `signin_marker_failures` (marker_id); `signin_tickets` and `signin_pending` (ticket or token_hash, email_key, marker_id, hash_identity, presented_session_hash).
  - **Two-step:** `two_step` and `two_step_setups` (secret_ciphertext); `recovery_codes` (code_hash); `account_check_tickets` and `account_password_tickets` (ticket, session_hash, email_key, marker_id, hash_identity).
  - **Links:** `invitations` (secret_hash); `invitation_projects` (invitation_hash); `password_resets` (secret_hash).
  - **Fingerprints:** `setup_code` and `setup_code_replaced` (fingerprint); `setup_tickets` (ticket, fingerprint); `admin_recovery_current`, `_replaced` and `_used` (fingerprint); `deployment_key` (fingerprint).
  - Each must hold a value after the flows, except three that no flow writes: `sessions_deactivated` (no account is deactivated), `setup_code_replaced` and `admin_recovery_replaced` (no code is replaced).
- **Judged not secret-bearing:**
  - **Tables:** `settings`, `projects`, `project_members`, `marker_floors`, `signin_address_failures`, `setup_failures_by_address`, `setup_failures`, `_meta` and `_alarm_schedule`. They hold names, ids, roles, network address keys, counts and times.
  - **Columns in searched tables:** `invitations.link_id` and `password_resets.link_id` (public link ids); `two_step_setups.setup_id`; `signin_identity.installation_id` (in every cookie's name); `admin_recovery_current.email`.
  - Every table the object holds must be classified, or the test fails.
- **The check:** every text column of every row of `activity_log` and `activity_failure_accounts`, matched as a substring, except six-digit codes, which match only as whole tokens. A failure names only the table, column, row id and kind of secret.
- **Not empty:** at least one entry of each of these kinds:
  - `setup_completed`; `signed_in`, with all three methods;
  - `signin_failed`, with reasons `wrong_password`, `unknown_address`, `wrong_code` and `wrong_recovery_code`, and Dana among its accounts;
  - `two_step_on`, `recovery_codes_renewed`;
  - `project_created`, `invitation_issued`, `invitation_accepted`;
  - `reset_link_issued`, `password_reset`, `password_changed`;
  - `admin_recovery_issued`, `admin_recovery_failed` (reason `wrong_code`), `admin_recovery_used`.
- **Control search:** a search for a known non-secret value (Dana's email) must find it in an email column, so a search that reads nothing cannot pass.
- **Planted (matrix row).** Run by this session before and again after the review's patches, then removed, with the checksum compared. A raw-SQL append to `activity_log` whose detail copies a stored session hash made the test fail with `{table: activity_log, column: detail, rowId, kind: "SHA-256 of session cookie"}`, and no value.
- **Deliberate breakages.** Each was planted in production code by this session and run before and after the review's patches, then restored, with checksums compared:
  - **The reset link's secret hash in `password_reset`'s detail** (`resetLinkStore.ts`, in the schema's `issuerName` field): failed on `activity_log.detail`, kind "SHA-256 of reset secret".
  - **The unknown email entered, stored** (`signInStore.ts`, passed as the failure's account): failed on `activity_failure_accounts.email`, kind "unknown email, normalised".
- **Checks after the review's patches** (in `site-studio/`, one at a time, after `npm ci`):
  - `npm run typecheck`: passed.
  - `npm test`: 885 of 885.
  - `npm run test:server`: 1,349 of 1,349 in 80 files.
  - `npm run build`: passed, with the usual chunk-size warning.
  - No browser test: nothing under `src/` changed.

## Review Triage Log

Layers: Blind Hunter (B, 13 findings), Edge Case Hunter (E, 3), Verification Gap (V, 1 gap and 1 other), each on `opus` at medium effort. None was skipped.

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| B2, E1, E3, V1, V-other | all | Rows made and removed within one request never reached the search set: sign-in, pending, account-check, password and set-up tickets, and the two-step set-up ciphertext. The header comment overstated coverage | high | `addStoredSecrets` ran only between requests; `setupStore.ts` and `signInStore.ts` delete those rows in the same request | patch: test-only capture triggers on every secret column; every written column required; comment corrected |
| B3 | Blind | `kindsWanted` left out many stored columns | medium | session rotations, session details, marker failures and tickets were not required | patch: every secret column the flows write is required; the three unwritten ones are listed with reasons |
| B4 | Blind | JSON-escaped and URI-encoded forms not searched | low | `detail` is JSON text; the `ADMIN_RECOVERY` secret holds quotes | patch: both forms added when they differ |
| B5 | Blind | The NFKC path for passwords never ran | low | `madePassword` is ASCII | patch: the changed password holds full-width letters |
| B6 | Blind | The set-up code entered equalled its normalised form | low | entered exactly as made | patch: entered in lower case with spaces |
| B7 (part) | Blind | A wrong second-step code and a wrong recovery code were not exercised, though each writes `signin_failed` (D-3) | medium | flow 5 tried only right codes | patch: one of each at the second step, with reasons asserted |
| B11 | Blind | `admin_recovery_failed`'s reason not checked | low | its existence only was asserted | patch: `reasons.wrong_code` asserted |
| B1 | Blind | No lasting test shows the search can detect anything | medium | a broken read would pass vacuously | patch, in part: a control search for a known non-secret value must find it. A permanent planted row was rejected: the spec says the planted case is shown failing, then removed |
| B7 (rest) | Blind | A wrong invitation or reset secret, and a wrong password in renewal or change, not exercised | false | D-1 and D-2: a refused change writes no entry, and wrong passwords in account checks write none, so no entry can hold them | reject |
| B8 | Blind | Sign-out, two-step off, cancellations and sign out everywhere left out | false | not on D-15's ruled list; they take no secret beyond session cookies, which are already searched; spec 3b's tests check cancellation entries for secrets and link ids | reject |
| B9 | Blind | An empty stored value would crash the run | false | it fails loudly, not silently, and no such value occurred | reject |
| B10 | Blind | Unknown cookie names are labelled "session cookie" | low | the value is still searched; only the label differs | reject: cosmetic |
| B12 | Blind | SHA-256 not searched as base64 or by prefix | false | D-15 defines the hex form, and no store writes another | reject |
| B13 | Blind | The whole test is one long `it` | false | the flows are sequential, and each request's failure names its step | reject |
| E2 | Edge | Secrets of a two-step set-up that the helper abandons are not added | low | a one-in-a-hundred-thousand retry; the stored ciphertext is now captured | reject: rare, and the fix adds helper surface |

Nothing was deferred. No intent-gap or bad-spec finding came up, so there was no loopback.
