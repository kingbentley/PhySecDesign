---
ticket: 11
title: 'Pull request 14, CodeRabbit review round 1: story 1.6 (my account and sessions)'
type: 'bugfix'
created: '2026-11-28'
status: 'done'
route: 'oneshot'
baseline_revision: '0237d1a8b2cbcb5af8db8e880871450c64f9312f'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/wording.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit reviewed pull request 14 (branch `story/1.6`, at `0237d1a8b2cbcb5af8db8e880871450c64f9312f`) on 2026-11-28 and posted 31 findings: 3 Major as line comments, and in the review body 2 "outside the diff" and 26 Minor. Kevin read the orchestrator's list on 2026-11-28 and said "Yes, start the fixes" with the orchestrator's recommended verdicts: 28 to fix, 3 to decline.

**Approach:** Verify every finding against the code, `decisions.md`, `wording.md` and each spec's frozen block before acting. Fix what holds, with a test written first and seen failing where a test can show it; for test-only findings, make the test able to fail for its claim. A finding that would need more than a contained change, or would change a ruled decision, goes to the orchestrator first. Declines are recorded here and in `deferred-work.md`. One commit on `story/1.6`, not pushed; nothing posted on GitHub.

</frozen-after-approval>

## Implementation Notes

- **Workflow.** `bmad-build`, one-shot route, as the orchestrator directed. This file is the round's spec, build record and triage log. `sprint-status.yaml` is not touched.
- **Collection.** The 3 line comments came from `gh api repos/kingbentley/PhySecDesign/pulls/14/comments --paginate`, and the review body (review `6099198564`, one review) from `.../pulls/14/reviews --paginate`. Both were fetched on 2026-11-28 against commit `0237d1a`. Line numbers below are CodeRabbit's.

## Findings

Severity is CodeRabbit's. "Holds?" is this round's check against the code at `0237d1a`. Numbering: 1 to 3 are the line comments, 4 and 5 the "outside the diff" ones, and 6 to 31 the Minor ones in the review body's order. "Seen failing" means the test was run against the code before its fix (or with the fix temporarily undone) and failed on its claim.

| # | File and line | Severity | Finding | Holds? Evidence | Verdict | What changed, or why not | Proving test |
|---|---|---|---|---|---|---|---|
| 1 | `server/api/handlers.ts:659` | Major | A late rotation reply restores the cookie after a sign-out | Yes. `endSession` deletes only the presented hash; after `endOtherSessions` or the password change has rotated it, a sign-out on the old cookie deletes nothing, and the late `Set-Cookie` writes the live successor back. | fix (Kevin's decision, option (a)) | Every contained server fix changes D-5's ruled C1, so the options went to the orchestrator first; Kevin chose (a). `session_rotations.new_hash` names each tombstone's successor (every replacement and rotation writes it); `endSession` (with a deciding clock) ends the successor of a tombstoned hash before `until`, following up to 4 replacements. See "Finding 1" below. | `session-list-store.test.ts`, "a sign-out on a replaced or rotated-away cookie ends its successor …" (6 tests); `account-change-routes.test.ts`, "a sign-out on the rotated-away cookie ends the rotation's session …" (2); `session-store.test.ts`, the operation-level clock test. All seen failing. |
| 2 | `src/account/MyAccount.jsx:713` | Major | Bind My account to the account the page shows | Yes. `shownAccountId` started as `null`, so the first read was accepted for any account, and Profile then drew the page's pending name beside B's account. | fix | `main.jsx` gives the app `accountId`; `App` → `AccountMenu` → `MyAccount` (`accountId` prop). `shownAccountId` starts as it; `showAccount` refuses a read naming another account and calls `wrongAccount` (the page reads the session and reloads as B). | `pending-input.spec.mjs`, "Round 1, first open bound to the page's account: …" |
| 3 | `src/account/MyAccount.jsx:935` | Major | Close and Escape stay blocked until every request settles | Yes. `onBusy(false)` from the first request to settle cleared the one flag. | fix | `onBusy` counts the requests in flight (`busyCount`); Close and Escape act only at 0; `busy` shows `count > 0`. Every caller already calls `onBusy(false)` in `finally`. | `account.spec.mjs`, "Round 1, two requests at once: …" |
| 4 | `server/installation/signInStore.ts:1386` (outside the diff) | Minor | The session read decides with the request's time | Yes. `sessionInfo` used `now` after hashing the cookie. | fix | `sessionInfo(cookies, now, decidingClock)`: one reading after `presentedSession`, `max(now, reading)`, used for the live check and the tombstone; `Installation` passes the real clock. | `session-store.test.ts`, "the session read and an invitation decide with the deciding clock …" (seen failing) |
| 5 | `server/installation/invitationStore.ts:182` (outside the diff) | Minor | An invitation's inviter check uses the request's time | Yes. Same pattern. | fix | `createInvitation(input, now, decidingClock)`: read after the cryptography; the check, `issued_at`, the expiry and the prune use it; `Installation` passes the real clock. | Same test as row 4 (seen failing) |
| 6 | spec 8, triage row 19 | Minor | A's name is transmitted under B's cookie | Yes, as described: the save sends A's name with A's `accountId` and is refused. | decline (no code change) | The page cannot know the cookie changed before it sends; row 2 closes the first-open case. Spec 8 gets a dated note correcting row 19 ("sent and refused", not "false"); `deferred-work.md` entry. | — |
| 7 | `server-tests/account-store.test.ts:622` | Minor | Assert the invalid-input refusals echo no password | Yes: only `code` was matched. | fix (test) | Each made-up password is kept in a variable; the whole refusal is checked not to contain it. | Bites: with the object's refusal message temporarily made to carry the raw input of a password-bearing call, the test failed on `not.toContain`. |
| 8 | `server-tests/account-store.test.ts:763` (`accountStore.ts:26`) | Minor | Sign the reply's marker at or above the stored floor | Yes. A change deciding before an earlier floor signed its marker below that floor, so the marker did not count; the file comment was false. | fix | `setMarkerFloor` answers the floor as stored (`RETURNING`); the reply's marker is signed with it. The module comment and `PasswordChanged.marker`'s comment corrected. | The out-of-order case now asserts the marker's issue time equals the floor and that the marker counts in an attempt while the email waits (seen failing: the marker was issued 30 s below the floor). |
| 9 | `server-tests/session-store.test.ts:260` | Minor | Assert the place in the out-of-order use | Yes. Only the time was asserted. Decision: the place follows the newest decided use (with row 10). | fix (test) | The out-of-order use now sends another place; the stored address, city and country are asserted to stay the newer use's. A new test covers a use at the stored time, a newer use, and an older session with no details row. | Seen failing before row 10's fix. |
| 10 | `server/installation/signInStore.ts:1424` | Minor | Keep a session's place and last use from the same use | Yes. The upsert always ran. | fix | `recordUse` reads the stored `last_used_at` in the same step; a use deciding before it writes nothing (still `live: true`); otherwise both the time and the details row are written. Header comment and doc comment updated. | Row 9's tests. |
| 11 | `server-tests/signin-store.test.ts:763` | Minor | The read-only test reads no live session | Yes. Every read presented the replaced cookie. | fix (test) | The replacement's cookies are kept and read inside the idle limit (signed in), bracketed by the snapshot. | Bites: with `sessionInfo` temporarily writing `last_used_at` for a live session, the test failed on the snapshot. |
| 12 | `browser-tests/account.spec.mjs:665` | Minor | Gate the rotation until the session read is held | Yes. It relied on the two hashes' timing. | fix (test) | The password POST is held at the network (`holdRoute`) until the visibility read is held, then released; the body hold stays. | Browser run (below). |
| 13 | `server/api/handlers.ts:594` | Minor | Check the page's account before the email rule | Yes. A password equal to the cookie account's email answered `invalid_input` instead of `account_changed`. | fix | `accountPassword` refuses `account_changed` when the profile's account is not `input.accountId`, before the email rule; the deciding step still checks. | `account-change-routes.test.ts`, "… a new password equal to the session's own email is refused 409 account_changed …" (seen failing: 400). |
| 14 | `browser-tests/pending-input.spec.mjs:613` | Minor | Test timer activity apart from the clock jump | Yes. `fastForward` fires each due timer at most once. | fix (test) | While hidden, `page.clock.runFor(2 min)` runs past the seeded entry's expiry (60 s), and nothing is purged; then the 7-day jump as before. | Browser run (below). |
| 15 | `browser-tests/pending-input.spec.mjs:200` | Minor | Include cookie headers in the request audit | Yes. `headers()` leaves `Cookie` out. | fix (test) | `watchRequests` keeps the requests and reads `allHeaders()` before asserting (falling back to `headers()` if it cannot be read); a match reports the path only. | Browser run (below). |
| 16 | `server-tests/account-page-text.test.ts:179` | Minor | Assert the GET method | Yes. | fix (test) | `expect(seen.init?.method ?? "GET").toBe("GET")`. | Bites: with `readAccount` temporarily sending `POST`, the test failed. |
| 17 | `src/account/MyAccount.jsx:110` | Minor | Keep edits typed while Save name is pending | Yes. The edit was compared with the old saved name, and the reply then overwrote the field. | fix | While a save is pending, an edit is held whatever it is; once it settles, the pending value goes only if it equals what was sent or the name as stored (saved), or the saved name (not saved). | `account.spec.mjs`, "Round 1, an edit while Save name is pending: …" |
| 18 | `src/account/MyAccount.jsx:730` | Minor | Keep a two-step form opened during the session check | Yes. `kept` was decided before `await sessionLost()`. | fix | Decided again after the wait (`keptNow`). | `session-in-place.spec.mjs`, "Round 1, a form opened while the resume's session check runs stays: …" |
| 19 | `src/account/MyAccount.jsx:744` | Minor | Compare the session and two-step replies with the account read | Yes. | fix | The load requires `session.accountId` and the two-step state's `email` to match the account read; otherwise nothing is committed, `wrongAccount` runs, and the failure with Try again shows. `two-step.spec.mjs:1070`'s mocked state read named another account, so it was changed (build record). | `account.spec.mjs`, "Round 1, replies of two accounts (mocked): …" |
| 20 | `src/account/accountClient.js:76` | Minor | No "Last used now" for a future time | Yes. | fix | `0 <= now - at < 60 s`. | `account-page-text.test.ts` (seen failing). |
| 21 | `browser-tests/session-in-place.spec.mjs:664` | Minor | Trigger the session check in the `/invite` test | Partly. This file's `endSessionUnderPage` already hides and shows the page, so the check does run; but the test asserted after a fixed wait, not after that read. | fix (test) | The show's session read is awaited and must answer signed out before the assertions. | Browser run (below). |
| 22 | `browser-tests/session-in-place.spec.mjs:703` | Minor | Observe the older reply's arrival before asserting | Yes. | fix (test) | The older read's request must give `requestfinished` (its reply received whole; an aborted one gives `requestfailed` and the wait times out) before the winner is asserted. Network-level, not in-page body consumption. | Browser run (below). |
| 23 | `browser-tests/session-use.spec.mjs:868` | Minor | Isolate the refused ping from My account's read | Yes. | fix (test) | My account's account GET is held for the whole test; the ping's reply must be 401 `not_signed_in`, then the dialog. | Browser run (below). |
| 24 | `browser-tests/session-use.spec.mjs:265` | Minor | Keep the second opening inside the 60 seconds | Yes. Time kept running between the steps. | fix (test) | `page.clock.setFixedTime` at the first deliberate opening and at exactly 59 s after it (timers keep running). | Browser run (below). |
| 25 | `src/account/pendingInput.js:87` | Minor | Read the clock after reading each entry | Yes. | fix | `purgePending`'s `now` may be a clock, read after each `getItem`; both callers in `main.jsx` pass one. A fixed time still works. | `tests/pending-input.test.mjs`, "the purge reads the clock after reading each entry …" (seen failing with one reading). |
| 26 | `src/account/pendingInput.js:133` | Minor | Make compare and delete atomic | Yes. | decline | Needs cross-tab locking; the window is milliseconds on one display-name field. `deferred-work.md` entry. | — |
| 27 | `src/account/pendingInput.js:144` | Minor | Report a failed removal on sign-out | Yes. | decline | Only when storage throws, where the spec rules no warning; the entry is offered only to its own account and is purged at 7 days. `deferred-work.md` entry. | — |
| 28 | `browser-tests/signin.spec.mjs:319` | Minor | Assert the session-ended dialog keeps the existing app | Yes. A remount would also give one `account-name`. | fix (test) | The app's account name node and the open menu's node are marked before; both must be the same nodes after. | Browser run (below). |
| 29 | `src/main.jsx:447` | Minor | Clear the draft only when the removed record is this draft | Yes. Text alone was compared. | fix | `removedEntryHolds(oldValue, draft)` (value and `changedAt`) in `pendingInput.js`; the `storage` listener uses it. | `tests/pending-input.test.mjs` (seen failing: export missing); `pending-input.spec.mjs`, "Round 1, the storage event: …" |
| 30 | `src/main.jsx:838` | Minor | Keep a `signed-out` message that came during the same-account read | Yes. | fix | `signedOutMessages` counts the `signed-out` messages; when the read closes the dialog as the same account and one came while that read was out, the message's own read runs right after (`checkSession("signed-out")`), after the ping as before. A message from before the read was sent is covered by it, as spec 7b rules (first built on the deferred value alone, which broke `session-use.spec.mjs`'s "Deferred, in the dialog …", then narrowed). | `session-in-place.spec.mjs`, "Round 1, a signed-out message during the dialog's same-account read: …" |
| 31 | `src/main.jsx:892` | Minor | Retire an older sign-in-page read after a newer signed-out answer | Yes. | fix | `sessionObserved` counts the conclusive answers of the visibility and message reads (applied or not); `signedInFromPage` applies only if neither it nor `sessionApplied` moved. | `session-in-place.spec.mjs`, "Round 1, the sign-in page's own read made stale …" |

Tally: 31 findings. Fix: 28, of which 16 change application code (1, 2, 3, 4, 5, 8, 10, 13, 17, 18, 19, 20, 25, 29, 30, 31) and 12 change tests only (7, 9, 11, 12, 14, 15, 16, 21, 22, 23, 24, 28). Decline: 3 (6, 26, 27). Not valid: none (row 21 holds in part).

## Finding 1: Kevin's decision (2026-11-28)

The options went to the orchestrator on 2026-11-28: (a) the tombstone names its successor and a sign-out on it ends that session, (a') the same for rotations only, (b) the page discards a late cookie (not workable: the browser applies `Set-Cookie` first), (c) decline. Kevin chose (a); his reply was "a". This is Kevin's decision, not a Claude ruling. It is recorded as a dated amendment to D-5's C1 in `decisions.md`.

- `session_rotations` gains the nullable `new_hash` in its `CREATE TABLE`, with no migration (the table is new in this story). `replaceSession(oldHash, now, successorHash)` writes it. Written again for the same hash, a tombstone keeps the later `until` and that replacement's successor. (Superseded on 2026-11-28 by "Finding 1's review" below: one row per successor.)
- `endSession(cookies, now, decidingClock)`: if the presented hash names a stored session, only that session is ended, as before. Otherwise, while the hash has a tombstone whose `until` is after the deciding time, its successor is ended, up to `SUCCESSOR_CHAIN_LIMIT` (4) steps, stopping at the first session ended. It is one synchronous step after the hashing, and safe to repeat.
- **The 60-second limit:** a sign-out 60 s or more after the replacement committed reaches nothing. Every other route still treats a tombstoned hash as a dead session.
- **Callers checked.** `replaceSession` is called from `writeSession`, which serves the sign-in completion (`complete`), the second step's own session and an accepted invitation (`invitationStore.acceptInvitation`). It is also called from the second step's replacement of the cookie presented at that step (`secondStep`), and from `rotateSession`, which `endOthersAndRotate` calls for `endOtherSessions` and `changePassword`. Each now names its new session as the successor. `endSession` is called only by the `endSession` operation, which serves `POST /api/v1/session/sign-out`. That route is used by the account menu's and the session-ended dialog's sign-out, and by the sign-in page's `endAbandonedSession` and `endLeftSession`. Each sends the cookie the browser holds. A tombstoned cookie on one of them now also ends the session that replaced it, which is the decision's intent. The server tests that call `endSession(cookies)` with no time keep their behaviour: they present stored sessions, and the time defaults to the real clock.
- Changed earlier assertions (the finding asks for the column): `session-list-store.test.ts`, "is a sign-in table holding hashes and times only, never a raw token". Old: `rows` equal `[{ old_hash, until }]`. New: `[{ old_hash, until, new_hash: <the rotated session's hash> }]`. Also "written again for a hash that already has one keeps one row with the later time …". Old: `[{ old_hash, until: later + TTL }]`. New: the same with `new_hash` (a 64-hex hash), plus an assertion that the earlier-decided replacement leaves `new_hash` unchanged.


## Review Triage Log

One review layer ran, as the one-shot step defines it: the **Blind Hunter**, started on Opus at medium effort (Kevin's instruction of 2026-11-27, "I'm ok with reviews using Opus Medium"). It reported "Claude Opus 5.5 (claude-opus-5-5), at low reasoning effort as I understand it". The dispatch route's Edge Case Hunter and Verification Gap layers are not part of the one-shot step and were not run. The layer reviewed the diff before finding 1 was built, while this file's table was still being written. Finding 1's code was not reviewed by a layer.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| R1 | The round's file has no findings table, verdicts or build record | false | The table, the declines and the record were written while the layer ran; they are in this file now. | reject |
| R2 | D-5's order (email rule before `account_changed`) changed with no amendment | low (record) | True: finding 13 reverses the order D-5 states. It was the orchestrator's recommended verdict, which Kevin accepted, but nothing in `decisions.md` said so. | patch: dated amendment in `decisions.md` |
| R3 | D-15's operations list and D-6's marker signing changed with no note | low (record) | True, for findings 4, 5 and 8. | patch: dated amendments in `decisions.md` |
| R4 | The deciding-clock test calls the stores directly; nothing checks `Installation.ts`'s wiring | medium | True: D-15 asks for an operation-level test. | patch: `session-store.test.ts`, "the deciding clock through the installation object's operations …". It wraps `presentedSession` and `loadKeys` to move the clock after the hash, then runs `instance.ops` for `sessionInfo`, `createInvitation` and `endSession`. Seen failing with the wiring removed from all three. |
| R5 | `main.jsx`'s comment says the signed-out read waits for a show; the code runs it at once | low | True. | patch: comment corrected |
| R6 | `removedName` is no longer used by the app | low | True; it is still covered by its unit test. Deleting it would change an earlier test. | patch: doc comment says so |
| R7 | The session-`accountId` arm of the three-way check, the `wrongAccount` read and `refreshAccount`'s mismatch are untested | low | True (test gap). The paths reuse tested ones. A mocked session reply naming another account drives the page's own reload, so a test needs its own fixtures. | defer (`deferred-work.md`) |
| R8 | Save name's failure-path settle and the normalised-name settle are untested | low | True (test gap). | defer (same entry) |
| R9 | The resume test waits a fixed 500 ms | medium | True: a slow load read would make it hold the wrong read and hang. | patch: the refusal waits until the load's own session request has finished or failed (request events, in issue order) |
| R10 | The signed-out-message test asserts only the end state; the channel name is hard-coded | low | True for the first part. The name is the module's constant and is written the same way in `session-use.spec.mjs`'s `postFrom`. | patch: the test waits for the sign-in-in-place ping (the same-account close) before the sign-in page; name: reject |
| R11 | `recordUse` can leave an older session with no place when its first use decides out of order | low | True, only when a use decides before the stored last use (the clock going back). The fix is one `INSERT OR IGNORE`. | patch: test first (seen failing), then the insert |
| R12 | The busy count's comment example is wrong; the clamp hides an unmatched `onBusy(false)` | false / false | The comment: the claim does not hold. The fresh-codes form replaces only the two-step section's overview; Profile stays mounted beside it, so "Save name beside fresh codes" is a real case (CodeRabbit's own). The comment was reworded anyway to name Change password too. The clamp: no unmatched call exists; every caller pairs the calls in `finally`. | reject (comment reworded only) |
| R13 | A comment line in `handlers.ts` is over-long | low | True. | patch: rewrapped |

Tally: 13 findings. Patched 9 (R2, R3, R4, R5, R6, R9, R10's first part, R11, R13). Deferred 2 (R7, R8). Rejected 2 (R1, R12), plus R10's second part (the channel name). No HALT.

## Finding 1's review (2026-11-28, after commit `09d35e9`)

The orchestrator asked for review layers on finding 1's code alone, since no layer had looked at it. The diff given to both was `0237d1a..09d35e9` for `signInStore.ts`, `Installation.ts`, `invitationStore.ts` and the two test files. Each layer was started on `opus` at medium (Kevin's instruction of 2026-11-27).

- **Blind Hunter** (diff only): said it ran on "Opus 5.5 (claude-opus-5-5), low reasoning effort".
- **Edge Case Hunter** (diff and project): said "Opus 5.5 (claude-opus-5-5), at low reasoning effort as far as I can tell".

| # | Finding (layer) | Verdict | Evidence | Route |
|---|---|---|---|---|
| F1 | A tombstone names one successor; a second replacement of the same hash within 60 s overwrote it, so a sign-out left the earlier successor live (both; BH medium, ECH low) | true | The upsert kept only the later `new_hash`. The case is real: test 682 sets it up (a rotation, then another tab's sign-in, both presenting the same cookie). The new test "ends every successor of one cookie …" failed against `09d35e9`: the rotation's session stayed signed in. | patch: `session_rotations` keyed by `(old_hash, new_hash)`, with `new_hash` NOT NULL, one row per replacement. The upsert keeps a pair's later `until`. `endSession` walks breadth-first, ending every stored successor and following only the replaced ones, at most 4 replacements from the presented hash. Dated note in `decisions.md`. |
| F2 | `CREATE TABLE IF NOT EXISTS` adds no column to an existing table (both; BH medium, ECH low) | false | The table is new in story 1.6, which is not merged. The only deployment (spec 9) deleted its Worker and confirmed it gone (`9-acceptance-on-cloudflare.md`, check 5). Every test server starts empty. | reject; the schema comment now says why |
| F3 | Someone holding a copy of the old cookie can sign out the successor within 60 s, including after a password change (both, low) | true, by design | It follows from decision (a). It is a forced sign-out only: no access is gained, and the new password still holds. | record: dated "known limit" note in `decisions.md`; changing it is Kevin's call |
| F4 | `ended: true` now also means "a successor was ended" (BH, low) | false | The sign-out route ignores `ended` (`handlers.ts:463-465`); no caller reads it. | reject |
| F5 | Untested: the second step's and the invitation's successors, fan-out, and the route's repeat checked by status only (both, low) | true | — | patch: tests for the second step (both presented cookies), an accepted invitation (the new account's session, same browser) and fan-out. The route repeat now asserts the sessions and tombstones are unchanged. |
| F6 | No test of a successor of another account (BH, low) | covered | The invitation test's successor is another account's session, presented from the same browser. | — |

Answers to the orchestrator's questions, checked against the code:

- **A chain past the bound:** the walk stops after 4 replacements, and the session at the end stays live. That needs 5 or more replacements within 60 s; it is tested.
- **A successor itself replaced, or already ended:**
  - Replaced: its own tombstones are followed.
  - Already ended: it has no tombstone, so nothing more happens.
- **`until` equal to the deciding time:** not followed (`until > decideAt`). This is the same rule as the session read and the complement of the prune; it is tested.
- **Two sign-outs racing:** each awaits only before one `transactionSync`, so the object runs them one after the other. The second ends nothing and writes nothing; it is tested.
- **A token that is both a live session and a tombstone:** this cannot be made, because a tombstoned hash is deleted first and new tokens are random. If it were, only that session would be ended.
- **Another route reaching a successor:** none. Only `endSession` reads `new_hash`; the "only the sign-out" test covers the other routes.
- **Another account or another browser:**
  - Another account: yes, but only through a cookie the same browser presented, which is the decision's intent.
  - Another browser: only by someone holding a copied cookie (F3).

Earlier tests changed, both because of F1's new key:

- `session-list-store.test.ts`, test 682.
  - Old: "keeps one row with the later time"; `[{ old_hash, until: later + TTL, new_hash }]`; a replacement written earlier leaves `new_hash` unchanged.
  - New: "adds a row naming the new successor"; two rows, the rotation's at `t + TTL` and the sign-in's at `later + TTL`; the same pair written again at an earlier time keeps two rows and the later `until`.
- The same file's helper `rotationOf` now reads `MAX(until)`, and the prune-bound test seeds its rows with a `new_hash`, which the new schema requires.

Checks after the fix are under "After finding 1's review" in the build record. No browser tests were run: the orchestrator's own run held the ports and will cover them.

## Build record (2026-11-28)

Run in `site-studio/`, on the final tree, with test output in a temporary folder outside the repository.

| Command | Result |
|---|---|
| `npm run type-check` | clean |
| `npm test` | 422 passed |
| `npm run test:server` | 743 passed, 46 files |
| `npm run build` | passes |
| `npm run smoke:selfhost` | passes |
| `npm run test:browser`, whole suite (workers 1, retries 0, serial, ports 8791 to 8796) | 456 passed, 4 failed, 8 did not run (1.3 h) |
| The 3 failed tests alone, after the fix below, both projects | 6 passed |
| `session-in-place.spec.mjs:1357` and `:1582`, `--repeat-each=5`, both projects | 20 passed |
| `two-step.spec.mjs` whole, both projects (its 8 tests that did not run, plus the rest) | 36 passed (18 tests in each project) |

The 4 failures in the whole-suite run:

- `two-step.spec.mjs:1070`, "Round 1, mocked replies: the set-up's codes file names the start reply's account, not the state read's", failed in both projects. Finding 19 caused it. The test's state read named another account than the account read, and since finding 19 that closes the load as the wrong account. The test was changed, as finding 19 requires (below). That file runs in serial mode, so its 4 later tests did not run in each project: these are the 8.
- `session-in-place.spec.mjs:1357`, "Two refusals at once …" (Chromium only), counted 2 session reads instead of 1. Its own comment notes that the held read gives up after 5 seconds. It is an earlier test, untouched this round. It passed alone, and 10 times out of 10 with `--repeat-each`: a flake under load.
- `session-in-place.spec.mjs:1582`, this round's "Round 1, a signed-out message during the dialog's same-account read …" (WebKit only), timed out waiting for the sign-in-in-place ping. The trace shows the machine was heavily loaded: opening the second tab took about 33 s. It passed alone, and 10 times out of 10 with `--repeat-each`. Why the ping was not seen in that run is not established.

Seen failing first:

- Server: the finding 1 tests failed against HEAD (7 store, 2 route), then passed. So did the tests for findings 4, 5, 8, 10 and 13, and R11's legacy `recordUse` test. R4's operation-level test failed with the `Installation.ts` wiring removed.
- Unit: findings 25 and 29.
- Browser: the new tests for the application fixes of findings 2, 3, 17, 18, 19, 29, 30 and 31 all failed in Chromium against a build with `MyAccount.jsx` and `main.jsx` at HEAD, in three runs. The files were then restored and checked by sha1.
- Test-only findings: the server and unit ones (7, 9, 11, 16) were shown to bite under a temporary breakage. The browser ones (findings 12, 14, 15, 21, 22, 23, 24, 28) were not run against broken code. That they would catch a regression is not shown.

Earlier tests changed (old → new), each where a finding asks for it:

- `session-list-store.test.ts`, two assertions (finding 1): listed in "Finding 1: Kevin's decision" above.
- `session-store.test.ts`, "recording use" (finding 9). Old: the out-of-order use `recordUseAt(name, cookies, T0 + SECOND)` had no place. New: it carries Paris/FR, and the test asserts the stored place stays York/GB beside the kept later time.
- `session-use.spec.mjs`, the invite-panel opening (finding 24). Old: `moveClock(page, 60_000)`, then `moveClock(page, 59_000)`. New: `page.clock.setFixedTime(firstOpeningAt)`, then `setFixedTime(firstOpeningAt + 59_000)`.
- `pending-input.spec.mjs`, criterion 14 (finding 15). Old: `watchBodies` used `request.headers()`, with one `not.toContain(typed)` per text. New: `watchRequests` uses `allHeaders()`, which carries `Cookie`; each request's text must not include the typed name, and only its address is reported.
- `session-in-place.spec.mjs`, the row-10 test (finding 22). Old: the held first read was continued once released (`route.continue()`). New: the test also waits for that request's `requestfinished` before asserting the winner.
- `two-step.spec.mjs:1070` (finding 19's consequence). Old: the state read named `someone.else@…` and the start reply named the account, with the file expected to name `account.email`. New: the state read names the account and the start reply names `someone.else@…`, with the file expected to name the start reply's email. The test's point is unchanged: the file names the start reply's account, not the state read's. `mockSetUpReplies` gains an optional `startEmail`, defaulting to the account's email, so its other caller is unchanged.
- Assertions only added, none changed: `account-store.test.ts` (the refusal does not echo the password; the marker issued at the floor), `signin-store.test.ts` (the live replacement cookie read), and `account.spec.mjs:665` (gated on the held POST).

Leftover notes:

- Deferred: R7 and R8 (test gaps), and findings 6, 26 and 27 (declined), each in `deferred-work.md`.
- The two whole-suite flakes above, one in this round's own test.
- Finding 1's code was not reviewed by a review layer.
- `sprint-status.yaml` was not changed, as the brief asks.

### After finding 1's review (2026-11-28)

On the fixed tree:

| Command | Result |
|---|---|
| `npm run typecheck` | clean |
| `npm test` | 422 passed |
| `npm run test:server` | 746 passed, 46 files (3 tests added) |
| build | passes |
| `smoke:selfhost` | passes |

Before the fix, the fan-out test failed against `09d35e9` and the other new tests passed. Browser tests were not run in this step, as the orchestrator asked: its own run will cover them.

Not run: no deployed or Cloudflare check (no Wrangler or Cloudflare calls, as the brief asks), and no CodeRabbit review.
