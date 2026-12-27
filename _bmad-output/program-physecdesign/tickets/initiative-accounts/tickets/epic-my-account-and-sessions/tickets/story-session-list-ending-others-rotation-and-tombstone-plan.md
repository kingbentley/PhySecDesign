---
ticket: "2b"
title: 'Story 1.6, spec 2b: The session list, ending others, rotation and the tombstone'
type: 'feature'
created: '2026-11-26'
status: 'done'
baseline_revision: '4da04524f57f4215582bc6e21a941e02797c40bb'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/wording.md'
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
- [x] `site-studio/server-tests/session-list-store.test.ts` (new) -- the matrix, written first and seen failing.
- [x] `site-studio/shared/refusal.ts` -- `account_changed`.
- [x] `site-studio/server/installation/signInStore.ts`, `twoStepStore.ts` (the ticket delete only), `Installation.ts` -- the list, ending others, the rotation and the tombstone.
- [x] The four operation sweeps gain `accountSessions` and `endOtherSessions`, each with a succeeding fixture (`endOtherSessions`' first creates a second session). The sessions sweep and the read-only sweep (`signin-store.test.ts` 747–761: the session read writes nothing) cover `session_rotations` (C1 test 4).

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given the list and end others, only live sessions are listed (none past 30 days), and only the current one remains (supporting criteria 5, 7; row 9 (2), row 19). → Test: `session-list-store.test.ts` "lists only the presented account's sessions live under both limits, current first, then by last use, with device, canonical address and place" and "leaves only the presented session; deletes the account's pending sign-in, sign-in ticket and account-check ticket; answers the live others only"
- Given a replaced or rotated-away hash, the session read within 60 s answers signed out without clearing, at 60 s it clears, and every other operation on it is `not_signed_in` (C1 test 1). → Test: `session-list-store.test.ts` "the session read on a rotated-away hash answers signed out without clearing until 60 s after the rotation, and clears from then (C1 test 1)", "every other operation treats a rotated-away hash within 60 s as a dead session: no use written, nothing listed, nothing ended (C1 test 1)", and for the replaced hashes "is written for the presented session a sign-in completion replaces, 60 s after its deciding time", "… an accepted invitation replaces", "… a second step replaces: …"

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

## Build record

2026-11-26, the building session (Opus 5.5), on `story/1.6` from `4da04524f57f4215582bc6e21a941e02797c40bb` (spec 2a). As for specs 1 and 2a, the workflow's implementation step was done in this session, not handed to a fresh subagent, so the brief's rules (tests first, the breakages, one command at a time) stayed with the session that runs them. The workflow's `sprint-status.yaml` syncs were skipped: the build's brief excludes that file.

**What was built** (outside the frozen block; these narrow nothing in it):
- `shared/refusal.ts`: `account_changed` (409, wording.md's message).
- `server/installation/signInStore.ts`:
  - `session_rotations` (`old_hash` primary key, `until`), created if absent, with an index on `until`; in the schema list and in `SIGNIN_TABLES`. `SESSION_ROTATION_TTL_MS = 60 000`. An index `sessions_user_id` on `sessions (user_id)` for the list and the end (an index, not a column; `sessions` keeps its shape).
  - `replaceSession(oldHash, now)` (private): spec 2a's `deleteSessions` for the hash, then the tombstone, `until = now + 60 000` (kept at its maximum on a repeat). `writeSession`'s presented session and `secondStep`'s presented session go through it. It is written whether or not the presented hash still named a stored session: the browser held that cookie either way, so a read in flight on it must not clear the new cookie (the reading of "replaces a presented session").
  - `rotateSession(oldHash, newHash, now)` (public, for spec 3): the new row copies the old one's account, `signed_in_at`, `last_used_at` and `expires_at`; the details row is moved to the new hash; then `replaceSession` on the old hash.
  - `endOthersAndRotate(accountId, keptHash, newHash, now)` (public, for spec 3): counts the other sessions live at `now`, deletes every other session of the account through `deleteSessions`, the account's `signin_pending` and `signin_tickets`, its account-check tickets (through `TwoStepAccess.deleteAccountChecks`), then `rotateSession`.
  - `accountSessions({ cookies }, now, decidingClock)`: one deciding reading after the cookie's hash; `not_signed_in` without a live presented session; answers `{ identifier, accountId, sessions: [{ current, device, lastUsedAt (ISO 8601), address, city, country }] }`, live sessions only, `current DESC, last_used_at DESC, signed_in_at DESC, token_hash`; no hash or token; writes nothing. A null device is shown "Unknown device" by the page (spec 6).
  - `endOtherSessions({ cookies, accountId }, now, decidingClock)`: `prepareSession` first, one deciding reading, then one synchronous step: `not_signed_in`, then `account_changed`, then `endOthersAndRotate`; answers `{ sessionsEnded, identifier, sessionToken }`.
  - `sessionInfo`: a presented, well-formed hash with a tombstone whose `until` is after `now` answers `clearSession: false`; at or after `until`, `true` as before.
  - `prune`: `session_rotations` by `until <= now`, at most PRUNE_BATCH, with the other bounded batches.
  - `accountIdField`, `accountSessionsInput`, `endOtherSessionsInput`; types `AccountSession`, `AccountSessionsListed`, `OtherSessionsEnded`.
- `server/installation/twoStepStore.ts`: `deleteAccountChecks(accountId)` only (every stored ticket is unused, since a completion consumes its ticket).
- `server/installation/Installation.ts`: the operations `accountSessions` and `endOtherSessions`, each passed the real clock as its deciding clock.
- The restore statement (`SPEC.md`, Constraints, standing rule 9) already names session rotations; spec 3 states and tests it, as `SPEC.md` says. Nothing for it in code here.

**Runs** (server tests in `site-studio/`, the files with `npx vitest run --config server-tests/vitest.config.mjs …`):
- Run 0 (the new file, before any change): 24 of 24 failed (the exports, the table and `account_changed` missing). No separate signature-stub run was made; the three deliberate breakages below show the rows failing on their assertions.
- Run 1 (the implementation): 24 of 24 passed; `npm run typecheck` exit 0.
- The five changed and new store files after the sweep changes: one failure, `invitation-store.test.ts` "while signed in as another account ends that session …", changed as listed below; then 28 of 28 in that file.
- The whole server suite: 41 files, 621 tests, one failure, `signin-routes.test.ts` "signing in while carrying session X …", changed as listed below; then it passed.

**Earlier tests changed:**
- `setup-store.test.ts`, "live only in the installation object, …": `"accountSessions"` and `"endOtherSessions"` added to the pinned operation list.
- `signin-store.test.ts`, the sessions sweep: both added to the pinned list and the title; `accountSessions`' fixture presents the live session (asserted to answer its account); `endOtherSessions`' fixture first completes a second sign-in, is run after the two-step operations and before `endSession`, is asserted to end exactly the account's other sessions counted before it, and the sweep then uses the rotated cookie; the expected changed list gains `"endOtherSessions"`; a second list records which operations change `session_rotations` and expects `["endOtherSessions"]` (C1 test 4).
- `signin-store.test.ts`, "writes nothing: last use, expired rows and every table stay as they were" (the read-only sweep): a sign-in presenting the first session first writes a tombstone (asserted); the two reads then present the replaced cookie, within the 60 seconds and long after; the unchanged-tables assertion is the same and now covers the tombstone. The title gains "tombstones".
- `invitation-store.test.ts`, the operations sweep: fixtures for both (the end makes a second session first and is asserted to end at least one); `sessionCookies` uses the rotated token once the end has run. Its expected lists are unchanged.
- `two-step-store.test.ts`, the operations sweep: fixtures for both (the end makes a second session and an unused `turn_on` account-check ticket first); `done` takes the rotated token; the end deletes that ticket, so the expected changed list and the title gain `endOtherSessions`. The sweep's key is held in `sweepKey` for the new fixture.
- **Not in this spec file's list:** `invitation-store.test.ts`, "while signed in as another account ends that session and starts one for the new account, with a fresh marker (D-4)": it read the replaced session one second after the accept and expected `clearSession: true`, which C1 as ruled makes `false` within 60 seconds. The read is moved to `T0 + SECOND + SESSION_ROTATION_TTL_MS` (the clock only); the assertion is unchanged.
- **Not in this spec file's list:** `signin-routes.test.ts`, "signing in while carrying session X issues a new token Y; X then reads as not signed in and is cleared (V-8)": on the real clock its read of X fell inside X's 60-second tombstone. It now ends the tombstone through storage (`UPDATE session_rotations SET until = 0`) before the read; every assertion is unchanged. The route row for the read within the 60 seconds is spec 4a's ("the read after a replacing sign-in").

**Deliberate breakages**, each made from a backup copy of `signInStore.ts`, run with `session-list-store.test.ts`, then restored (SHA-256 checked equal after each):
1. `writeSession` deleting the presented session without the tombstone: 3 failed: "is written for the presented session a sign-in completion replaces, 60 s after its deciding time", "is written for the presented session an accepted invitation replaces", "is written for the sessions a second step replaces: …".
2. `endOtherSessions` counting every deleted row: 1 failed: "leaves only the presented session; deletes the account's pending sign-in, sign-in ticket and account-check ticket; answers the live others only".
3. `recordUse` treating a tombstoned hash within its 60 seconds as live: 1 failed: "every other operation treats a rotated-away hash within 60 s as a dead session: no use written, nothing listed, nothing ended (C1 test 1)".

### Review round 1 patches (2026-11-26)

- **One live-session condition** (row 5): `liveSessionCondition(alias)` and `liveSessionBindings(now)` hold the 30-day and 24-hour time condition; `liveSessionAccount`, the session list and the count of sessions ended use them.
- **Guards on the public rotation helpers** (row 6): `rotateSession` inserts with `RETURNING` and throws when no session is stored under the old hash (answering the account otherwise); `endOthersAndRotate` throws when the kept session is not the account's. Thrown inside the caller's step, so it rolls back. New row: "refuse, writing nothing, to rotate a hash with no session or to keep a session of another account".
- **Tests** (rows 1–3, 7–9, 11, 12, 14): the end-others row now gives B a pending sign-in, a sign-in ticket and an account-check ticket (checked before and after) and A a second dead row past 30 days though used within 24 hours; new rows "written again for a hash that already has one keeps one row with the later time, and the sign-in succeeds (review round 1)", "is written for a presented cookie that names no stored session, so a read in flight on it does not clear the new cookie either", "refuses an input that is not one: …"; `account_changed` through the object as a 409 with its message, and the replayed-cookie variable renamed; the sign-in sweep counts live other sessions only and declares its counter before the fixtures; the invitation and two-step sweeps both assert at least one ended; the project-room check covers `session_rotations`; the `void` bindings dropped; the `AccountSession.device` comment reworded.
- Two of the reviewers' demonstrations were run as extra breakages and failed as expected, then restored (SHA-256 checked): the account-check delete without its `WHERE` (the end-others row failed) and the tombstone insert without `ON CONFLICT` (the "written again" row failed).

## Review Triage Log

Review round 1, 2026-11-26. Three layers, each a fresh subagent launched with model `opus` and effort `high`. Each reported its model as Opus 5.5 (`claude-opus-5-5`); none could see its own effort level (each said so). Codes: VG = Verification Gap (3 gaps), BH = Blind Hunter (12 findings), ECH = Edge Case Hunter (8). 23 findings in all.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | VG gap 1: no test that ending A's other sessions spares another account's pending sign-ins and account-check tickets | medium | The end-others row gave B only a session and a sign-in ticket; an unscoped delete would have passed (shown by the extra breakage) | patch (test) |
| 2 | VG gap 2, BH4: the `ON CONFLICT … MAX` branch of the tombstone write is never run | medium | Every test tombstoned a fresh hash; without the clause a sign-in presenting a cookie rotated away within 60 s fails on the primary key (shown by the extra breakage) | patch (test) |
| 3 | VG gap 3: the count of sessions ended is not tested against a session past 30 days | low | The only dead row was idle; dropping `expires_at > ?` from the count passed | patch (test) |
| 4 | BH1: the accepted invitation's tombstone is dated from the request time, not a deciding time | low (rejected) | `acceptInvitation` has no deciding clock (spec 1 did not give it one); its `now` dates the new session, the invitation check and now the tombstone alike. The gap is the time of two hashes, so the tombstone can end a few milliseconds early. The fix adds a clock parameter to an operation spec 1 left as it is | reject |
| 5 | BH2: the live-session time condition was copied into the list and the count | low | Copies of `expires_at > ? AND last_used_at > ?` would drift if D-2's limits changed; `u.active` is implied (every listed session is the presented, active account's) | patch |
| 6 | BH3, ECH3: `rotateSession` and `endOthersAndRotate` are public and trust their caller | low | With no row under the old hash, `INSERT … SELECT` inserted nothing and a token naming no session would be answered; spec 3 will call both | patch |
| 7 | BH5: a tombstone is written for a presented cookie naming no stored session, untested | low | As built (`replaceSession`); C1's ruling says the tombstone "removes the race at sign-in too", which a dead cookie needs as much as a live one | patch (test); reading noted for the orchestrator |
| 8 | BH6: `session_rotations` not checked against project rooms; the restore statement | low | The room check named `sessions` only. The restore statement is `SPEC.md`'s (Constraints), which already names session rotations; spec 3 states and tests it | patch (room check) |
| 9 | BH7: `account_changed` tested only as a constant; a misnamed variable | low | No call through the object showed the 409 | patch |
| 10 | BH8, ECH1: a lost `endOtherSessions` reply leaves the browser with the rotated-away cookie, so the current device is signed out too | medium | The rotation commits before the reply; the op is not retried (correctly), and the old cookie grants nothing. The person signs in again. Not recorded for the route or page | defer (`deferred-work.md`, owner story 1.6 spec 4b); question for the orchestrator |
| 11 | BH9, ECH5, ECH6: the sweeps' checks of `sessionsEnded` are inconsistent; the sign-in sweep compared live with all rows | low | The sign-in sweep counted dead rows too; its counter was declared after the fixtures; the two-step sweep checked no count | patch |
| 12 | BH10: the new inputs' validation is not tested | low | No test sent a missing, empty, over-long `accountId` or an extra key | patch (test) |
| 13 | BH11: nothing at the HTTP layer shows the read leaving the cookie during the 60 s | false | Spec 4a's file names that row (Boundaries: "The session read: for a presented hash in `session_rotations` within its 60 seconds …, the handler sends no clearing `Set-Cookie`"); routes are out of this spec's scope | reject; the `signin-routes.test.ts` change is noted for spec 4a's builder |
| 14 | BH12: `void` bindings, B's ticket not checked before the end, an unclear comment | low | As cited | patch |
| 15 | ECH2: a sign-in as another account, counted presenting X, completes after X is rotated to X'; X' stays live with no browser holding it | low (rejected) | Needs a two-tab race with a sign-in as a different account during "Sign out everywhere else"; X' is listed and ends at the idle limit within 24 hours. The fix rewrites `presented_session_hash` in two tables | reject (unlikely; adds statements); noted for the orchestrator |
| 16 | ECH4: the account's unconfirmed two-step set-up survives the end | low (rejected) | D-7's delete list is explicit and does not include it; a set-up expires 10 minutes after its start, and confirming needs a live session of the account and a code from that set-up's secret, so no ended session can finish it | reject; noted for the orchestrator |
| 17 | ECH7: the setup-store sweep adds the names but runs no fixture | false | That sweep pins the operation list only and runs no operation's fixture (as for spec 2a's `recordUse`); the sign-in, invitation and two-step sweeps run both with succeeding fixtures | reject |
| 18 | ECH8: `recordUse` and `endSession` on a tombstoned hash answer `live: false` / `ended: false`, not `not_signed_in` | false | `recordUse`'s contract (spec 2a) is `live: false`, which spec 4a's route turns into `not_signed_in`; the matrix's row tests exactly that. `endSession` is not in the row, and ending a dead session succeeds by design (D-13) | reject |

Tally: 23 findings in 18 rows. Fixed: 11 rows, 15 findings (rows 1–3, 5–9, 11, 12, 14). Declined: 6 rows, 6 findings (rows 4, 13, 15–18). Deferred: 1 row, 2 findings (row 10). No intent_gap or bad_spec entry, so no loopback. The workflow's patch step re-engages the implementation subagent; there was none (the session built the spec itself), so the session applied the patches.

### Verification (2026-11-26, in `site-studio/`, one at a time, before the review)

`npm run typecheck` exit 0; `npm test` 353 passed, 0 failed; `npm run test:server` 41 files, 621 passed; `npm run build` exit 0 (Vite's usual chunk-size warning); `npm run smoke:selfhost` passed.

After the round 1 patches: the five touched server files 152 of 152 (`session-list-store.test.ts` now 28); the two extra breakages above seen failing and restored; `npm run typecheck` exit 0; `npm test` 353 passed, 0 failed; `npm run test:server` 41 files, 625 passed (621 plus the four new round 1 rows); `npm run build` exit 0; `npm run smoke:selfhost` passed.

Not run: the browser suite (no page changes; the Verification list does not name it). Nothing was deployed and no Cloudflare or Wrangler call was made.
