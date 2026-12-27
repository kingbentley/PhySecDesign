---
ticket: 3
title: 'Story 1.6, spec 3: Name and password change in the store'
type: 'feature'
created: '2026-11-26'
status: 'done'
baseline_revision: '323d78d5473ced79c238ef49df871c105f364b60'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/wording.md'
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
- [x] `site-studio/server-tests/account-store.test.ts` (new) -- the matrix, written first and seen failing.
- [x] `site-studio/server/installation/accountStore.ts` (new, or the same methods in `twoStepStore.ts` if that keeps the check in one place; the builder says which) -- profile, name, password completion.
- [x] `site-studio/server/installation/twoStepStore.ts`, `signInStore.ts`, `Installation.ts` -- the purpose and its table, the explicit lists, the floor, the operations.
- [x] `site-studio/shared/refusal.ts` -- `account_password_wrong`.
- [x] The four sweeps (only those lines).

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given a password change, every other session of the account ends and the current one stays (criterion 4, CA-16). → Test: `account-store.test.ts` "ends every other session of the account with its details, its pending sign-ins and tickets, and keeps the current one under a new token; answers the live others only (criterion 4)"; the rotation: "refuses the old cookie in every operation; the new one is live with the same sign-in time and expiry; the session read on the old one within 60 s answers signed out without clearing"
- Given an installation made by story 1.5, a password change works without touching `account_check_tickets` (finding 1). → Test: `account-store.test.ts` "on an installation whose account_check_tickets was made with story 1.5's schema, succeeds without touching that table (finding 1)"
- Given a sign-in, a second step or an account action begun before a change, it fails afterwards (row 9 (1)). → Test: `account-store.test.ts` "a sign-in counted before a change fails its completion afterwards (signin_failed), and the new hash is the one checked", "a second step pending before a change is gone afterwards: its pending row deleted and a right code refused second_step_expired", "an account action checked before a change fails its completion afterwards (two_step_password_wrong), two-step verification left on"
- Given a change, other browsers' markers stop counting and the changing browser's fresh one counts (row 2, D-6). → Test: `account-store.test.ts` "other browsers' markers from before the change stop counting (the email's wait applies), and the changing browser's fresh marker counts", "a fresh marker whose issue time equals the floor counts (the deciding clock ahead of the request's time)", "the changing session's pre-change marker on an account check while the email waits is refused signin_wait; its fresh one is not", "is compared inside the deciding step: a floor written after the reads and before the deciding step makes the marker not count, in an account check and in a sign-in attempt"
- Given the installation object's operations, none on the restore path changes the new rows (standing rule 9). → Test: `account-store.test.ts` "names, hashes, sessions, details, session rotations, password tickets and marker floors live only in the installation object, whose operations include none on the restore path, so a restore leaves them unchanged"; the four sweeps pin the same list

**Deliberate breakages:** the current session ended too; pending rows kept; the floor compared outside the deciding step (the "pre-change marker, own session" row fails); the `two_step_off` line left as "any purpose but `turn_on`" (the two-step-off row fails).

## Verification

In `site-studio/`, one at a time: `npm run typecheck`, `npm test`, `npm run test:server`.

## Done looks like

Criterion 4 and the standing-rule-9 statement proven; rows 2 and 9 (1) met; no earlier test changed beyond the four sweeps; the rotation built with its tombstone.

## Notes on the frozen block (dated; the block itself is unchanged)

- **2026-11-26, orchestrator ruling (Claude, accepted on Kevin's instruction): the order in `changePassword`.** The frozen block contradicted itself. Its order put "a missing ticket … `account_password_wrong`" before "no live presented session … `not_signed_in`"; on success it deletes the account's other `account_password_tickets`; and its "Second change in flight" row (with D-5's re-ruling) expects `not_signed_in`. Built as written, the first success deleted the second ticket, so the second completion answered `account_password_wrong` (seen in the first run of the row). Ruled option (a): in the deciding step, after the ticket is consumed whatever follows: no live presented session → `not_signed_in`; then a missing ticket, one of another account, or `outcome: failure` → `account_password_wrong`; then a live session that is not the ticket's → `not_signed_in`; then `account_changed`; then the email. The success deletes stay as written. It matches `checkedAccount` (session first) in the two-step completions. Rows kept or added: second change in flight → `not_signed_in`; a wrong current password from a session ended meanwhile → `not_signed_in`, the ticket consumed and the counts left raised; a wrong current password on a live session → `account_password_wrong`.
- **2026-11-26, orchestrator ruling (Claude, accepted on Kevin's instruction): the "Second change in flight" count.** The row's "the second check's count stays raised until the next correct password" was imprecise. What holds: the first change's success clears the email's and the marker's counts (both checks share them, `clearCounts`); the second check's own address-failure row (a known address) stays raised and clears at its own time, as every check's address row does; a later correct password clears only its own address row. No change to `clearCounts` or story 1.3's counting rules (intake row 5). The test asserts this.
- **2026-11-26, orchestrator ruling (Claude, accepted on Kevin's instruction), relayed at the start of this build: a lost reply.** If the reply to a password change (or to "Sign out everywhere else") is lost, the browser keeps the rotated-away cookie and that device is signed out too. This is accepted as a stated cost of the rotation; there is no mechanism by which a repeat answers the same token, and none was built.

## Build record

2026-11-26, the building session (Opus 5.5), on `story/1.6` from `323d78d5473ced79c238ef49df871c105f364b60` (spec 2b). As for specs 1, 2a and 2b, the workflow's implementation step was done in this session, not handed to a fresh subagent, so the brief's rules (tests first, the breakages, one command at a time) stayed with the session that runs them. The workflow's `sprint-status.yaml` syncs were skipped: the build's brief excludes that file.

**Where the methods are** (the builder's choice the Code Map asks for): a new `server/installation/accountStore.ts` holds `accountProfile`, `changeName` and `changePassword`. The counted check stays in one place, the two-step store's `accountCheck`; the account store completes it through a new public `TwoStepStore.consumePasswordTicket`, built on the same private `consumeTicket`, which now takes the table. The account store owns no table.

**What was built** (outside the frozen block; these narrow nothing in it):
- `shared/refusal.ts`: `account_password_wrong` (403, wording.md's message).
- `server/installation/twoStepStore.ts`: `account_password_tickets` (the columns of `account_check_tickets` without `purpose`, created if absent, indexed on `expires_at`, in `TWO_STEP_TABLES` and the two-step prune); `accountCheckPurposeField` gains `change_password`; `accountCheckInput` gains an optional `accountId`, required for `change_password` (a refine naming `accountId`), compared in the deciding step right after the session check and before anything is counted (`account_changed`); the insert picks the table by purpose; the explicit lists (`needsKey`: the key status and `keyRefusal` only for `turn_on` and `fresh_codes`; `two_step_off` only for `turn_off` and `fresh_codes`); the marker floor compared in the deciding step; `deleteAccountChecks` now deletes the account's `account_password_tickets` too, so both `endOtherSessions` and the password change (through spec 2b's `endOthersAndRotate`) remove them (the orchestrator asked which: the existing helper was extended, not a new one added beside it). `account_check_tickets` and its CHECK are unchanged.
- `server/installation/signInStore.ts`: `marker_floors` (`account_id` primary key, `not_before`), created if absent, in `SIGNIN_TABLES`, never pruned; `markerAboveFloor(marker)` (issue time = expiry − `MARKER_MAX_AGE_MS`, at or after the floor counts) used in `attempt` after its last await; `setMarkerFloor(accountId, at)` keeps the larger value. `countingInputs` is unchanged and reads no storage.
- `server/installation/accountStore.ts`: `accountProfile({ cookies })` → `{ accountId, name, email }`, writes nothing; `changeName({ cookies, accountId, name })` with `personNameField`, one step, `not_signed_in` then `account_changed`, answers `{ name }` (trimmed); `changePassword({ cookies, accountId, ticket, outcome, email, newPasswordHash })` with `passwordHashInput` (set-up's `CurrentPasswordHash` shape) and `email` a string of 1–320 characters compared exactly with the stored email: `prepareSession` first, one deciding reading, the ticket consumed in its own committed step, then the deciding step in the ruled order (notes above); on success the new hash in story 1.2's columns, `clearCounts` with the ticket's bindings, `endOthersAndRotate` (other sessions with details, pending sign-ins, sign-in tickets, account-check and password tickets, the rotation and its tombstone), `setMarkerFloor(account, decideAt)`; answers `{ sessionsEnded, identifier, sessionToken, marker }`, the marker made with `makeMarker(…, decideAt)` under the ticket's marker identifier or a new one (as a completed sign-in does). No hash-identity refusal (the frozen block says none).
- `server/installation/Installation.ts`: `account` (the store) and the operations `accountProfile` (a read), `changeName` and `changePassword` (writes, never retried), each passed the real clock as its deciding clock.

**Runs** (server tests in `site-studio/`, the files with `npx vitest run --config server-tests/vitest.config.mjs …`):
- Run 0 (the new file, before any change): the suite failed to load (`accountStore` missing). The breakages below show the rows failing on their assertions.
- Run 1 (the implementation): 22 of 24 passed. One was the test's own fault (B's own check leaves B's email count raised; the assertion now names A's and B's email keys). The other was the frozen block's contradiction (notes above), brought to the orchestrator before any change.
- The five touched files after the sweeps: 147 of 148, the one being that row. After the ruling: `account-store.test.ts` 24 of 24 (the ruled rows added to an existing test). After the review patches: the five files 153 of 153 (`account-store.test.ts` 29).

**Earlier tests changed** (only the four sweeps, as the spec file lists):
- `setup-store.test.ts`, "live only in the installation object, …": `accountProfile`, `changeName`, `changePassword` added to the pinned list.
- `signin-store.test.ts`, the sessions sweep: the three added to the pinned list and the title; fixtures `accountProfile` (asserted to answer the account), `changeName` (asserted to answer the name), `changePassword` (a second session and a counted check first, run after `endOtherSessions` and before `endSession`, asserted to end exactly the live others counted before it; the sweep then uses the rotated cookie); the expected changed list and the tombstone list gain `changePassword`. A small `liveOthers` helper counts the live others for it.
- `invitation-store.test.ts`, the operations sweep: fixtures for the three (`changePassword` makes a second session and a counted check first and is asserted to end at least one); `sessionCookies` uses the token of the latest rotation. Its expected lists are unchanged.
- `two-step-store.test.ts`, the operations sweep: fixtures for the three; `done` takes `changePassword`'s token; the expected changed list and the title gain `changePassword` (it consumes its ticket from `account_password_tickets`, a two-step table).
- No other earlier test changed.

**Deliberate breakages**, each made from a backup copy, run with `account-store.test.ts`, then restored (SHA-256 checked equal after each); the final run against the ruled code:
1. The current session ended too (`endSessionByHash` on the new token after the rotation): 5 failed, among them criterion 4's test and the rotation test.
2. Pending rows kept (`endOthersAndRotate` without its `signin_pending` delete): 2 failed: criterion 4's test and "a second step pending before a change is gone afterwards: …".
3. The floor compared outside the deciding step, two ways: (a) not compared in `accountCheck` at all: 2 failed, among them "the changing session's pre-change marker on an account check while the email waits is refused signin_wait; its fresh one is not" (the row the spec names); (b) read before the deciding step (after the marker's signature, before the deciding clock): 1 failed: "is compared inside the deciding step: …". The named row alone cannot tell (b) from the right code, because the floor is already written when the check starts; the extra test writes the floor from the deciding clock, between the reads and the step.
4. The `two_step_off` line left as "any purpose but `turn_on`": 16 failed, among them "succeeds with two-step verification off, with no deployment key, and under a key mismatch: neither plays a part (finding 5)".

## Review Triage Log

Review round 1, 2026-11-26. Three layers, each a fresh subagent launched with model `opus` and effort `high`, as Kevin instructed. Each reported its model as Opus 5.5 (`claude-opus-5-5`); none could see its own effort level, and each said so. Codes: VG = Verification Gap (3 gaps, 1 other finding), BH = Blind Hunter (14 findings, floor N = 10 from a 107 kB diff), ECH = Edge Case Hunter (5). 23 findings in all. The diff reviewed was the code only, from `323d78d5473ced79c238ef49df871c105f364b60`; this spec file went to the Edge Case Hunter alone as the claims file.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | VG gap 1, BH7: `setMarkerFloor`'s `ON CONFLICT … MAX` never runs (no account changes its password twice); "never lowers" and another account's markers are untested | medium | Every test made at most one successful change per account. A plain `INSERT` would fail every second change, and `= excluded.not_before` would let the floor drop. Both were shown passing every test before the patch (extra breakages r1a, r1b). | patch (tests) |
| 2 | VG gap 2, BH6: the bounded prune of `account_password_tickets` is untested | low | The two-step prune test seeds only set-ups and account-check tickets. Taking the table out of the prune loop was shown passing (extra breakage r1c). | patch (test) |
| 3 | VG gap 3: clearing the changing browser's marker count is unverified | low | The only marker-count assertion was on a seeded session that had no marker. `markerId: null` in the success's `clearCounts` was shown passing (extra breakage r1d). | patch (test) |
| 4 | BH2, ECH2: the password ticket's `hash_identity` is stored but never compared | low (today unreachable) | Only a password change writes a hash, and it rotates the presenting session and ends every other one, so a stale check always meets `not_signed_in` first. The frozen block rules "No refusal for a hash changed since the check". A later writer that leaves sessions alive (story 1.11's reset link, CA-54) would make it reachable. | defer (`deferred-work.md`, owner story 1.11) |
| 5 | VG other, BH1: `changePassword`'s `account_changed` cannot be reached; a page showing another account got `account_password_wrong` | low | The ticket-account check compared with `input.accountId`, and the ticket is bound to the session, so by the `account_changed` line the two always matched. A page showing B on A's session was told "That password is not correct." instead of D-8's message. The ticket fault now compares with the session's account (still step 2 of the ruled order), so `account_changed` is reachable. The old comparison is shown failing the new row (extra breakage r1e). | patch (code and test) |
| 6 | BH3, ECH1: the check's reply has no email; the Worker reads it separately and could race an email change; bind the email to the ticket's `email_key` instead | low (rejected) | D-5 rules that the Worker reads the email with the read-only profile read and the object compares it with the stored email (finding 6). No email change exists before story 1.10, and `accountCheck` already refuses a changed email in its own step. ECH1's key comparison adds a guard for a state no story yet makes. | reject; noted for story 1.10 and spec 4b |
| 7 | ECH3 (and BH3's last point): `email` is compared without normalising | low (rejected) | The contract is the stored, normalised email answered by `accountProfile`, which spec 4b's handler passes unchanged. Normalising here would hide a Worker passing the typed value, which is a bug of its own. | reject; noted for spec 4b |
| 8 | BH4: a marker issued in the same millisecond as the change still counts | low (rejected) | It needs another browser's sign-in to complete in the same millisecond as the change's deciding time. The fix (a floor generation inside the marker) changes the marker format. | reject (unlikely; the fix adds a new design) |
| 9 | BH5: `marker_floors` is never pruned | low (rejected) | It holds one small row per account that has changed its password, and no account removal exists. Pruning after a year adds a statement for no named harm. | reject |
| 10 | BH8: no test for an account made inactive between the check and the completion | low | `liveSessionAccount` refuses an inactive account, but no row showed it for the new operations | patch (test) |
| 11 | BH9: a matching `accountId` on a two-step purpose is untested | low | Only a mismatch was tested. A regression sending such a ticket to the wrong table would have passed. | patch (test) |
| 12 | BH10: `ticketField` was copied into `accountStore.ts` | low | As cited | patch (exported from `twoStepStore.ts` and imported) |
| 13 | BH11: the sweeps' `changePassword` fixtures don't check that the second sign-in made a session (not a pending one) | low (rejected) | Two-step verification is off by then in both sweeps (`turnOffTwoStep` runs earlier). The fixture mirrors spec 2b's `endOtherSessions` fixture, and a pending result still fails the `sessionsEnded >= 1` assertion. | reject |
| 14 | BH12: the sign-in sweep's new `liveOthers` helper is not used by the `endOtherSessions` fixture | low | The same filter was defined twice | patch (both fixtures use it) |
| 15 | BH13: `changeName` is tested with ASCII names only | false | `personNameField` is story 1.2's field, unchanged here and tested with that story's rules. This diff adds no counting of its own. | reject |
| 16 | BH14: the two-step sweep's pinned list is hard to read | low | As cited | patch (a comment on which writes each operation is listed for) |
| 17 | ECH4: `handlers.ts` 173 passes the deployment key for `change_password` and no `accountId` | false | No handler calls `accountCheck` with `change_password` in this diff. Spec 4b's Boundaries own that line ("`checkAccountPassword` passes the deployment key only for `turn_on` and `fresh_codes`") and the route's `accountId`. | reject; noted for spec 4b's builder |
| 18 | ECH5: the "pre-change marker, own session" row cannot catch a floor read before the deciding step | low (claim, true) | Already recorded in the Build record (breakage 3b) with the extra test that catches it. The fix would edit this spec's breakage line. | reject (already recorded) |

Tally: 23 findings in 18 rows. Fixed: 9 rows, 12 findings (rows 1, 2, 3, 5, 10, 11, 12, 14, 16). Declined: 8 rows, 9 findings (rows 6, 7, 8, 9, 13, 15, 17, 18). Deferred: 1 row, 2 findings (row 4, to story 1.11). No intent_gap or bad_spec entry, so no loopback. The workflow's patch step re-engages the implementation subagent. There was none (this session built the spec itself), so this session applied the patches.

### Review round 1 patches (2026-11-26)

- `accountStore.ts`: the ticket fault compares the ticket's account with the session's (row 5); `ticketField` imported from `twoStepStore.ts` (row 12).
- `twoStepStore.ts`: `ticketField` exported (row 12).
- `account-store.test.ts` (now 29): "with a missing, reused or expired ticket, or another account's, is account_password_wrong and changes nothing; a page showing another account is account_changed" (row 5); in "other browsers' markers …" the marker count is asserted raised by the check and cleared by the change (row 3); new "leaves another account's markers counting (review round 1)" and "a second change raises the floor, and a change with an earlier deciding time never lowers it (review round 1)" (row 1); "an account made inactive between the check and the completion is not_signed_in in every new operation" (row 10); "a matching accountId on a two-step purpose still counts and writes an account-check ticket, not a password ticket" (row 11); "prunes at most 20 expired password tickets per write, in a check and in a refused completion, and leaves live ones" (row 2).
- `signin-store.test.ts`: the `endOtherSessions` fixture uses `liveOthers` (row 14). `two-step-store.test.ts`: a comment in the sweep (row 16).
- The reviewers' demonstrations were run as extra breakages, each failed as expected and was restored (SHA-256 checked): r1a, `setMarkerFloor` without `ON CONFLICT`; r1b, a floor that can go down (both: "a second change raises the floor, …"); r1c, password tickets left out of the prune ("prunes at most 20 expired password tickets …"); r1d, the success's `clearCounts` without the marker ("other browsers' markers from before the change …"); r1e, the ticket's account compared with `input.accountId` again ("with a missing, reused or expired ticket, or another account's, …").

### Verification (2026-11-26, in `site-studio/`, one at a time)

Before the review: `npm run typecheck` exit 0; `npm test` 353 passed, 0 failed; `npm run test:server` 42 files, 649 passed (the round 1 code patch was made while this run was going, so it was run again). After the round 1 patches: `npm run typecheck` exit 0; `npm test` 353 passed, 0 failed; `npm run test:server` 42 files, 654 passed, 0 failed (spec 2b's 625 plus this spec's 29).

Not run: the build, the self-hosted smoke suite and the browser suite (this spec's Verification section names none of them, and no route, handler or page changed). Nothing was deployed, and no Cloudflare or Wrangler call was made. The route side (spec 4b) is not built: no handler calls `accountCheck` with `change_password` yet.

## Note: a test that depended on the date (2026-11-27)

Sent back to spec 3 by the orchestrator's relay of Kevin's instruction ("Send it back to spec 3 to fix"). From 2026-11-27 12:00 UTC, `npm run test:server` failed 712 of 713. The failing test was `account-store.test.ts` "refuses account_changed when the page's account is not the session's, and not_signed_in without a live session, changing nothing". Its last step called `changeName` through `callObject`, which reads the real clock, on a session seeded at the fixed `T0` (2026-11-26 12:00 UTC). Once the real clock passed `T0` plus the 24-hour idle limit, the object answered `not_signed_in` (401) instead of `account_changed` (409). No server code was wrong.

Fixed in the tests only: every call through the object in this file now presents a session seeded at `Date.now()`, the refused step checks that every table is unchanged, and a comment beside `T0` states the rule. The sweep and the proof (the whole server suite run with every file's `T0` in 2020 and in 2040, 713 of 713 each after the fix; before it, 2020 failed only this test) are recorded in `_bmad-output/implementation-artifacts/spec-1-6-3-tests-no-longer-depend-on-the-date.md`, the `bmad-build` one-shot spec for this fix.
