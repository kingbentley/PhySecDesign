---
title: 'Story 1.6, spec 3: Name and password change in the store'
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

> Builds to D-5, D-6, D-7 and D-8 (store side) as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 1, 4, 5, 6, 10, 11, 13, 25, 27). The rotation uses spec 2b's helper and its tombstone (C1 as ruled 2026-11-26). `account_password_changed` was dropped by the ruling after the verification read. Needs spec 2b. Takes `deferred-intake.md` rows 2 and 9 (1).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing changes an account's name or password, and nothing ends the other sessions a password change must end (CA-16).

**Approach:** In the installation object: `accountProfile` (account identifier, name and email of the presented session's account; read-only); `changeName`; the password change as a counted account check with the purpose `change_password`, its ticket in a new table, completed by `changePassword` with the ticket, the outcome, the email the Worker checked and the new hash the Worker made; ending the account's other sessions, pending sign-ins and tickets; the current session's token rotation; and the marker floor (D-6). Covers CAP-1 (store), CAP-2 (store).

## Boundaries & Constraints

**Always:**
- `accountCheck` (story 1.5) is reused, not copied. Its input gains `accountId` (required for `change_password`), compared with the session's account inside its synchronous step, before counting: a mismatch is `account_changed` and nothing is counted (D-8). The zod enum `accountCheckPurposeField` (106) gains `change_password`; for that purpose the ticket is inserted into a new table `account_password_tickets` (the columns of `account_check_tickets` without `purpose`), created if absent; `consumeTicket` takes the table. `account_check_tickets` and its CHECK constraint (97) do not change (D-5, finding 1).
- The four lines that read "any purpose but X" become explicit lists: the key status read only for `turn_on` and `fresh_codes` (409); `two_step_off` only for `turn_off` and `fresh_codes` (421); `keyRefusal` only for `turn_on` and `fresh_codes` (422–423). For `change_password` the same counting (email key, usable marker, known address), no two-step or key condition.
- The marker floor is compared inside `accountCheck`'s `transactionSync` and in `attempt` after its last await; `countingInputs` stays free of storage reads (D-6).
- `changePassword({ cookies, accountId, ticket, outcome, email, newPasswordHash })`, one synchronous step after its cryptography (`prepareSession` for the new token first), with the deciding clock (spec 1). In order: the ticket consumed from `account_password_tickets` whatever the outcome; a missing ticket, one of another account, or `outcome: failure`, is `account_password_wrong` with the counts left raised; no live presented session, or one that is not the ticket's session (a rotation in between), is `not_signed_in`; `accountId` not the session's account is `account_changed`; the account's email not equal to `email` is `not_signed_in` (the rule was checked against another email, finding 6). On success: the new hash written (same columns as story 1.2), the counts cleared, every other session of the account deleted with its details through spec 2a's helper (counting only those live at the deciding time), the account's `signin_pending`, `signin_tickets`, `account_check_tickets` and other `account_password_tickets` deleted, the marker floor set to the deciding time; answers `{ sessionsEnded, identifier, sessionToken, marker }`, the marker signed with the deciding time (`makeMarker(…, decideAt)`, `marker.ts` 57–58) so it is never below its own floor.
- In the same step the presented session is rotated to the new token through spec 2b's helper, as `endOtherSessions` does (times kept, details moved, old hash deleted and written to `session_rotations` for 60 seconds, so a session read in flight on the old cookie answers signed out without clearing the new cookie).
- `endOtherSessions` (spec 2b) also deletes the account's unused `account_password_tickets`.
- `newPasswordHash` is validated like `createFirstAdministrator`'s (`CurrentPasswordHash`); the object never receives a password.
- Marker floor: `marker_floors` (`account_id` primary key, `not_before`), created if absent and added to `SIGNIN_TABLES` (`signInStore.ts` 91–99), with `account_password_tickets` in the two-step store's table list; a marker counts only if its issue time (expiry minus `MARKER_MAX_AGE_MS`) is at or after its account's floor.
- `changeName({ cookies, accountId, name })`: `personNameField`; for the presented live session's account; `account_changed` when `accountId` differs, in the same step; answers `{ name }`. Last write wins (standing rule 1 read as covering shared project records, `SPEC.md`).
- `account_password_wrong` (403) added to `shared/refusal.ts` with `wording.md`'s message. No refusal for a hash changed since the check: a second change in flight meets a rotated-away session first.
- Restore (standing rule 9): names, hashes, sessions, details, session rotations, password tickets and marker floors are installation rows; the pinned operation lists show no restore-path operation changes them.
- The four operation sweeps (`setup-store.test.ts` 607, `signin-store.test.ts` 812, `invitation-store.test.ts` 707, `two-step-store.test.ts` 975) gain `accountProfile`, `changeName`, `changePassword`, each with a succeeding fixture; `changePassword`'s first creates a second session.

**Ask First:** changing `users`' columns.

**Never:** a password in any operation input; routes or pages; copying `accountCheck`'s counting; changing `account_check_tickets`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Change, right password | A with sessions S1 (presented), S2, S3 (S3 idle); B with S4 | new hash; S1 and S4 live; S2, S3 and their details gone; answers 1 | N/A |
| Old installation | `account_check_tickets` created first with story 1.5's schema (CHECK without `change_password`) | the change succeeds; the ticket is in `account_password_tickets` | N/A |
| Two-step off, no key, key mismatch | each, in turn | the change succeeds | N/A |
| Wrong current | outcome failure | nothing changed; counts raised | `account_password_wrong` |
| Second change in flight | two checks on S1, the first completed with success (S1 rotated), then the second with success | the second changes nothing; the password is the first change's; the second check's count stays raised until the next correct password | `not_signed_in` |
| Ticket of another purpose | a `turn_off` ticket | nothing changed | `account_password_wrong` |
| Wrong account | `accountId` of B on S1, at the check | nothing counted | `account_changed` |
| Email changed | `email` not the account's | nothing changed | `not_signed_in` |
| Session gone between calls | S1 ended after the check | nothing changed | `not_signed_in` |
| Sign-in across a change | attempt, then change, then complete with success | completion refused | `signin_failed` |
| Second step across a change | pending row, then change | pending row gone; a code refused | `second_step_expired` |
| Account action across a change | `turn_off` check, then change, then turn-off completion | refused | `two_step_password_wrong` |
| Markers | B2 holds A's marker from before; S1's browser | B2's marker ignored (email wait applies); S1's fresh marker counts | N/A |
| Marker at the floor | the fresh marker's issue time equals the floor (deciding clock ahead of `now`) | it counts | N/A |
| Pre-change marker, own session | S1 presents its pre-change marker on an `accountCheck` while the email is in a wait | refused | `signin_wait` |
| Rotation | change | S1's old cookie refused by every operation; the new one live, same `signed_in_at`, `expires_at`; the old hash in `session_rotations`; `sessionInfo` on it within 60 s signed out with `clearSession: false` | N/A |
| Name | 1–80 characters after trimming | stored; session read answers it | N/A |
| Name, wrong account | `accountId` of B | nothing changed | `account_changed` |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/twoStepStore.ts` -- the ticket table (90–104), `accountCheckPurposeField` (106), `consumeTicket` (335), `checkedAccount` (356), `accountCheck` (404–453; the lines 409, 421, 422–423).
- `site-studio/server/installation/signInStore.ts` -- `clearCounts`, `countingInputs` (486–497), `attempt`'s marker read (595), `sessionMarker` (920–922), `hashIdentity` (357–359), specs 2a and 2b's session helpers.
- `site-studio/server/installation/setupStore.ts` -- `users` and how a hash is stored; `parseOperationInput`.
- `site-studio/server/auth/marker.ts` -- `readMarker` (64), `makeMarker` (57–61), `MARKER_MAX_AGE_MS`.
- `site-studio/shared/refusal.ts`, `shared/setup.ts` (`personNameField`).

## Tasks & Acceptance

**Execution:**
- [ ] `site-studio/server-tests/account-store.test.ts` (new) -- the matrix, written first and seen failing.
- [ ] `site-studio/server/installation/accountStore.ts` (new, or the same methods in `twoStepStore.ts` if that keeps the check in one place; the builder says which) -- profile, name, password completion.
- [ ] `site-studio/server/installation/twoStepStore.ts`, `signInStore.ts`, `Installation.ts` -- the purpose and its table, the explicit lists, the floor, the operations.
- [ ] `site-studio/shared/refusal.ts` -- `account_password_wrong`.
- [ ] The four sweeps (only those lines).

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given a password change, every other session of the account ends and the current one stays (criterion 4, CA-16). → Test:
- Given an installation made by story 1.5, a password change works without touching `account_check_tickets` (finding 1). → Test:
- Given a sign-in, a second step or an account action begun before a change, it fails afterwards (row 9 (1)). → Test:
- Given a change, other browsers' markers stop counting and the changing browser's fresh one counts (row 2, D-6). → Test:
- Given the installation object's operations, none on the restore path changes the new rows (standing rule 9). → Test:

**Deliberate breakages:** the current session ended too; pending rows kept; the floor compared outside the deciding step (the "pre-change marker, own session" row fails); the `two_step_off` line left as "any purpose but `turn_on`" (the two-step-off row fails).

## Verification

In `site-studio/`, one at a time: `npm run typecheck`, `npm test`, `npm run test:server`.

## Done looks like

Criterion 4 and the standing-rule-9 statement proven; rows 2 and 9 (1) met; no earlier test changed beyond the four sweeps; the rotation built with its tombstone.
