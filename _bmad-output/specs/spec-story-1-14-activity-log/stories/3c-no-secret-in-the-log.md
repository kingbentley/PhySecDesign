---
title: "Story 1.14, spec 3c: No secret in the log"
type: 'feature'
created: '2026-12-09'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/brownfield.md'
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
- [ ] The test, run against the built entries; the planted case shown failing, then removed.

**Acceptance Criteria:**
- Criterion 11: → "Secrets", "Not empty".

**Deliberate breakages:** putting the reset link's secret hash in `password_reset`'s detail; storing the unknown email entered.

## Verification

`npm run typecheck`, `npm run test:server`.

## Done looks like

The matrix passes; the deliberate breakages each fail it.
