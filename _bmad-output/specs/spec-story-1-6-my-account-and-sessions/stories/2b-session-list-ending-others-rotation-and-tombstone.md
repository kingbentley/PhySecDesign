---
title: 'Story 1.6, spec 2b: The session list, ending others, rotation and the tombstone'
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

> Builds to D-4 (the order), D-7 and D-8 (store side) as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 4, 13, 25, 26, 29). It also builds collision C1's tombstone as ruled on 2026-11-26. Split from spec 2 by the orchestrator's ruling of 2026-11-26. Needs spec 2a. Takes `deferred-intake.md` rows 9 (2) and 19 (listed and ended).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After spec 2a, sessions have limits and details, but there is no list of an account's sessions and no way to end the others. A session replaced at sign-in, or by a rotation, leaves an in-flight session read free to clear the new cookie (C1).

**Approach:** The installation object gains:
- `accountSessions`: the list for the presented session's account, live sessions only, current first;
- `endOtherSessions`, with the current session's token rotation (D-7);
- `session_rotations`, a 60-second tombstone of every replaced or rotated-away hash (C1 as ruled). A session read still in flight on the old cookie then does not clear the new one, and the old hash opens nothing;
- `account_changed`.

Covers CAP-3 (store), CAP-4 (store).

## Boundaries & Constraints

**Always:**
- `accountSessions` lists sessions live under both limits at the deciding time: current first, then `last_used_at DESC, signed_in_at DESC, token_hash`.
- `endOtherSessions({ cookies, accountId })` runs in one synchronous step after `prepareSession`, which makes the new token first.
  - It refuses `account_changed` when the presented session's account is not `accountId`.
  - It deletes, through spec 2a's helper, every other session of the account with its details, and deletes the account's `signin_pending`, `signin_tickets` and unused `account_check_tickets` rows (spec 3 adds `account_password_tickets`).
  - It answers `{ sessionsEnded, identifier, sessionToken }`, counting only sessions live at the deciding time; dead rows are deleted anyway.
  - In the same step it replaces the presented session with the new token: `signed_in_at`, `last_used_at` and `expires_at` kept, the details row moved to the new hash, the old hash deleted and written to `session_rotations`.
- `session_rotations` (C1 as ruled 2026-11-26, Claude, accepted on Kevin's instruction) is a table created if absent (`old_hash` primary key, `until`). It never holds a raw token.
  - Every step that replaces or rotates away a session writes the old hash with `until = deciding time + 60 000 ms`, in the same synchronous step. These steps are `writeSession`'s replacement of a presented session (sign-in completion, the accepted invitation), `secondStep`'s presented session (853), `endOtherSessions`' rotation, and spec 3's `changePassword` rotation.
  - `sessionInfo` on a presented hash found there with `now < until` answers not signed in with `clearSession: false`, so the session read sends no clearing line. At or after `until` it clears as today.
  - Every other operation treats such a hash exactly as a dead session: `not_signed_in`, no use recorded, nothing listed, nothing revived.
  - Rows are deleted by `prune`'s bounded batches (`until <= now`).
  - The table is in `SIGNIN_TABLES` and the restore statement (standing rule 9). It grants nothing: a copied old cookie opens no route.
- `account_changed` (409) is added to `shared/refusal.ts` with `wording.md`'s message.
- Deciding clock as spec 1.

**Ask First:** any change to `sessions`' columns.

**Never:** routes, router or handlers (specs 4a, 4b); the password change (spec 3); pages.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| List | three live sessions of A, one idle, one past 30 days though used within 24 h, one of B | the three of A, current first, then by last use; device, canonical address and place from spec 2a's rows; "Unknown device" for a session without one | N/A |
| Same-millisecond order | two sessions with equal `last_used_at` | ordered by `signed_in_at DESC, token_hash`, the same on every read | N/A |
| End others | A with three sessions (one idle), a pending sign-in, a counted sign-in ticket, an account-check ticket | only the presented one remains; the pending sign-in, the ticket and the account-check ticket are gone; answers 1 (the live other) | N/A |
| Sign-in across end others | an attempt counted, then end others, then its completion | completion refused | `signin_failed` |
| End others, wrong account | `accountId` of another account | nothing changed | `account_changed` |
| Rotation | end others | the old cookie refused; the new one live with the same `signed_in_at` and `expires_at`; details on the new hash | N/A |
| Tombstone, read | `sessionInfo` on the rotated-away hash at t + 59 999 ms; then at t + 60 000 ms | signed out with `clearSession: false`; then signed out with `clearSession: true` | N/A |
| Tombstone, other operations | `recordUse`, `accountSessions`, `endOtherSessions` and a two-step state read on the rotated-away hash within 60 s | each `not_signed_in`; no use written; nothing listed | `not_signed_in` |
| Tombstone, sign-in replacement | a sign-in completion, a second step and an accepted invitation that each replace a presented live session | the old hash in `session_rotations`, with `until` 60 s after the deciding time | N/A |
| Tombstone pruned | `prune` after `until` | the row gone | N/A |
| Orphaned session | a session never used after its sign-in | listed; ended by `endOtherSessions`; refused 24 h after its sign-in | N/A |
| No orphaned details | end others; the rotation | no `session_details` row without its session | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/signInStore.ts` -- `writeSession` (907–917), `secondStep` (853), `sessionInfo` (961–978), `prune` (437), `SIGNIN_TABLES` (91–99), spec 2a's helper.
- `site-studio/server/installation/twoStepStore.ts` -- the account-check ticket table, for the delete.
- `site-studio/server/installation/Installation.ts` -- the new operations `accountSessions`, `endOtherSessions`.
- `site-studio/shared/refusal.ts` -- `account_changed`.

## Tasks & Acceptance

**Execution:**
- [ ] `site-studio/server-tests/session-list-store.test.ts` (new) -- the matrix, written first and seen failing.
- [ ] `site-studio/shared/refusal.ts` -- `account_changed`.
- [ ] `site-studio/server/installation/signInStore.ts`, `twoStepStore.ts` (the ticket delete only), `Installation.ts` -- the list, ending others, the rotation and the tombstone.
- [ ] The four operation sweeps gain `accountSessions` and `endOtherSessions`, each with a succeeding fixture (`endOtherSessions`' first creates a second session). The sessions sweep and the read-only sweep (`signin-store.test.ts` 747–761: the session read writes nothing) cover `session_rotations` (C1 test 4).

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given the list and end others, only live sessions are listed (none past 30 days), and only the current one remains (supporting criteria 5, 7; row 9 (2), row 19). → Test:
- Given a replaced or rotated-away hash, the session read within 60 s answers signed out without clearing, at 60 s it clears, and every other operation on it is `not_signed_in` (C1 test 1). → Test:

**Deliberate breakages** (each seen failing):
- The tombstone not written by `writeSession`'s replacement (the sign-in replacement row fails).
- `endOtherSessions` counting dead rows (the end-others row fails).
- A tombstoned hash allowed by `recordUse` (the other-operations row fails).

## Verification

In `site-studio/`, one at a time: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`.

## Done looks like

- The list, ending others, the rotation and the tombstone are proven by named tests.
- The sweeps cover the new operations and the new table.
- The breakages were seen failing.
