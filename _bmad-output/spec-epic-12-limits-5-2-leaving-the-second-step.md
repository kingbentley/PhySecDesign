---
title: "SCRUM-293, SCRUM-297: leaving the second step ends only its own sign-in"
ticket: ""
status: built
interactive: false
review: high
review_model: opus
baseline_revision: "402f26a461a5573b63fdd0c637b0b35bc35c964b"
---

## Intent

Leaving a second step in flight runs the ordinary sign-out, which ends whatever session the browser holds, also one made meanwhile in another tab. It can also miss the session it is meant for, when the browser dropped the reply with its cookie (story 1.6 row 24).

## Invariants

- INV-1: A session that no page shows is not left alive: if the abandoned second step made a session, or would still make one, that session ends or is never made.
- INV-2: A session made by any other sign-in is not ended, and its cookie is not cleared.
- INV-3: The data-format version stays; a new table is made if absent, as other stores do.
- INV-4: Nothing the page sends or the server stores lets someone sign in. The run identifier is stored only as a SHA-256, is never logged, and is not put in browser storage.

## Requirements

- REQ-01: At each password submit the page makes a run identifier: 16 random bytes from `crypto.getRandomValues`, as 32 hex digits. It is sent as an optional field `run` of the sign-in request.
- REQ-02: When the password step writes a pending sign-in and was given a run, it records in the same step a row in a new table: the run's hash, the pending token's hash, no session, and an expiry. The completing second step sets the session's hash on the row of its pending sign-in, in the step that writes the session. Rows are pruned with the other expired rows. The expiry is one hour after the password step, and one hour after the completion once completed.
- REQ-03: A new public route, `POST /api/v1/session/leave-sign-in` with `{ run }`, checked for origin as sign-out is, ends what that run made: in one step it deletes the run's own pending row, so a second step still being decided answers `second_step_expired`, and ends the session on the row if it is still stored, with one `signed_out` activity entry when that session was live. It touches no other session, pending sign-in or ticket, sets and clears no cookie, and is safe to repeat. It answers `{ sessionEnded: boolean }`: whether that run had made a session, also on a repeat. An unknown run answers `false` and writes nothing. It is retried once after a bare reset, as sign-out is.
- REQ-04: In `src/admin/SignInPage.jsx`, `endAbandonedSession` and `endLeftSession` use that route instead of the sign-out. An unconfirmed call is tried once more before the next submit, as now, for the run it belongs to. `onSessionEnded` is told only when the answer is `sessionEnded: true`. The dialog's own "Sign out" stays the ordinary sign-out.
- REQ-05: Comments that describe the old cost are corrected.
- REQ-06: A request to the sign-in or second-step route refused `invalid_input` by the router, after the origin check, clears this installation's pending cookie only when the cookie names nothing usable: no live row, or a row the second step would refuse as expired (an inactive account, a changed password, two-step verification off). A usable one is kept, and nothing is written. Without a pending cookie, no extra call is made.
- REQ-07: Turning off one's own two-step verification deletes the account's pending second steps in the same step (`deletePendingSignIns`).

## Ruling

- 2026-12-26 (Claude, accepted on the product owner's instruction): the run is named at the password step, not at the second step. The server then has exactly one row for each pending sign-in, so a leave that arrives before, during or after the second step's decision always finds what to end, needs no cookie, and an outsider cannot fill a table. A session from the run that another tab has since replaced by its own sign-in, or renewed by its own change, is shown in that tab, and stays.
- 2026-12-26 (same): the leave clears no cookie. A cookie left naming the ended session is cleared by the next session read, as any dead cookie is; clearing it here could take away another tab's newer one.
- 2026-12-26 (same): `server/objects/` is left untouched, so there is no new object operation: the `endSession` operation, already repeatable, takes a run as well as cookies.

## Verification

- Store and route tests for each order: leave before, and after, the second step; repeat; unknown run; another session present; a pending sign-in of another run present; expiry. The router refusal with a usable, a dead and no pending cookie. Turning off with a pending second step.
- Browser tests: a sign-in in another tab survives "Back to sign in" and a failed session read; the abandoned session does not.
- 2026-12-26: the second step carries the run too. A run that does not own the browser's pending sign-in (another tab has started its own) is refused `second_step_expired`, counts nothing, and leaves that sign-in and its cookie to the other tab.
- 2026-12-26: a run whose leaving the server has not confirmed, or whose second step got no answer, is kept in the page's memory and left again at the next submit or leave, until the server confirms it or the page goes.
- 2026-12-26: a page newer than its server (the server gone back to an older release under an open page) is refused at sign-in until it is reloaded, because the older server does not know `run`. Accepted as a limit.
- 2026-12-26 (Claude, accepted on the product owner's instruction), after the separate review: in the session-ended dialog, a leave that ended a session has the page check its own session again, so that it does not go on looking signed in when that session was its own. The review also asked that an app just opened from the sign-in page read its session before it reloads, and that unconfirmed leaves get one more try as the page goes; both were built, reviewed again and taken out, because they could end a session just made or reload a healthy page. The reload that stays comes only right after the app opened.
