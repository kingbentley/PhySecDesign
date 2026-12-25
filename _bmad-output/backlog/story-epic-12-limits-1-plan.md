---
ticket: "story-epic-12-limits-1"
title: 'SCRUM-279, SCRUM-285, SCRUM-309 (first item): one-time tickets hashed, a stricter gate check, superseded CI runs cancelled'
type: 'bugfix'
created: '2026-12-25'
status: 'done'
route: 'oneshot'
review_loop_iteration: 1
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Three accepted limits of Epic 12. (1) SCRUM-279: one-time tickets are stored as the value itself, so someone who could read the store could use a live one. (2) SCRUM-285: the check that no access decision is made outside the access gate reads text, and misses joined strings, renamed constants, regular expressions, nested templates and `shared/`. (3) SCRUM-309, first item: a new commit on a pull request does not cancel the CI run of the commit before it.

**Approach:** (1) Store and match only a SHA-256, with the helper the repository has, in every ticket table; the caller's value, the binding, the single use and the lifetime stay; the data format stays 1; anything asynchronous comes before the storage step. (2) Read the parsed code with the TypeScript compiler, with a sample of each evasion, a narrow list of allowed places and a reason for each; report a real check found outside the gate. (3) A `concurrency` group for each pull request; a push to `main` or `develop` is never cancelled. One pull request into `develop`, one commit for each limit.

</frozen-after-approval>

## Implementation Notes

- All five ticket tables held the ticket itself; none was hashed already: `setup_tickets` (set-up, and administrator recovery, which shares it), `signin_tickets`, `account_check_tickets`, `account_password_tickets`, `account_access_token_tickets`. Session, pending sign-in, invitation, reset-link and access-token secrets were already hashed.
- `newTicket` and `hashTicket` are in `site-studio/server/auth/ticket.ts`, on `sha256Hex`. The three set-up and recovery operations that were synchronous (`SetupStore.attempt`, `SetupStore.createFirstAdministrator`, `AdminRecoveryStore.attempt`) now wait for the hash first, then read the deciding clock once and decide in one synchronous step, as the other stores do.
- The stricter check found no access check outside the gate. It found two new places to allow: the table of refusals in `shared/refusal.ts`, which declares each code as a key, and `TokenStore.end`, where "administrator" is a reason a token ended, not a role.

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-25)

1. The hash is of the ticket's text, not of its 32 bytes, as for sessions, links and access tokens.
2. The column keeps its name `ticket`: a new column would need a changed table on every existing installation. A comment at each table says what it holds.
3. Nothing converts or deletes tickets an earlier build stored: they are refused, and leave with the pruning within minutes of the next attempt.
4. The two-step sweep in the same test file still reads text. SCRUM-285 is about the access gate's check, and the two-step sweep has its own limits, listed above its tests.
5. A role compared with a single `=`, `IN` or `IS` inside an SQL statement, or passed to it as a parameter, stays outside the check, as before, and is named as a limit: the stores' rules on the last administrator and on the account a recovery code names are written so.
6. A constant's value and each use of it both count, so a code kept in an allowed place cannot be used elsewhere unseen.
7. A push to `main` or `develop` gets a CI group of its own run, not a shared one with cancelling off: in a shared group a waiting run is still dropped when a newer one arrives.

## Review Triage Log

One fresh, read-only agent ran `bmad-code-review` (BMAD 7.3.0, medium depth) on the whole diff at `31a3bad`, 2026-12-25. No high finding. No fix changes stored state, so no second review was needed.

- F1 the new check lost two forms the text sweep caught: a joined text with one part the source does not fix, and a regular expression with the code in quotes. Medium, real; fixed, with samples. A role or code from a constant beside an unknown part is read too.
- F2 a frozen object, an enum's member in brackets and a module imported whole were not followed. Low, real; fixed, with samples.
- F3 some evasions were neither caught nor listed as limits. Low, real; a beginning or an end of a role or code and a zod enumeration's names are now caught; items of a loop or callback, and SQL's `IN`, `IS` and parameters, are listed as limits.
- F4 the deciding clock added to set-up's attempt and create and to the recovery attempt had no test. Low, real; three tests added.
- F5 the open-row counts in `accepted-limits.md` were not updated. Low, real; fixed.
