---
title: "SCRUM-321: the reset notice and the two-step offer belong to the account that signed in"
ticket: ""
status: built
interactive: false
review: high
review_model: opus
baseline_revision: "402f26a461a5573b63fdd0c637b0b35bc35c964b"
---

## Intent

A completed sign-in answers, once, the password-reset notice and the two-step offer. The reply names no account, so the page ties them to whichever account the next session read finds. When another account signs in from the session-ended dialog, the page reloads and both are lost, as the server has already cleared them.

## Invariants

- INV-1: No account but the one that signed in is ever shown the notice or the offer.
- INV-2: Nothing secret goes into browser storage (no password, code, cookie or token).
- INV-3: The data-format version and the stored tables are unchanged.

## Requirements

- REQ-01: A completed sign-in's reply, by password alone or by the second step, carries `accountId`, the signed-in account's identifier (`signedInReply` in `shared/routes.ts`, `signedInValue` in `server/api/handlers.ts`).
- REQ-02: The page binds the notice and the offer to that identifier at once. A session read for that account keeps them; for any other account it drops them. The guess from the count of messages (`messages` in `signInInfo`) goes, so a message from another tab no longer drops them when they were due.
- REQ-03: A reply without a string `accountId` (an older server) still completes the sign-in, and its notice and offer are dropped.
- REQ-04: When the page reloads because the session is now another account's, and the notice or the offer it holds belongs to that account, they are handed to the reloaded page: one `sessionStorage` entry `{ accountId, at, passwordReset?, offerTwoStep? }`, written just before the reload. The next page load takes it out of storage first of all, before anything is read or drawn and whatever the address, and holds it in memory bound to its account. An entry that is malformed, dated in the future or more than one minute old is removed and dropped. With storage unavailable nothing is handed over and the reload still happens.
- REQ-05: A held notice waits while the session "cannot be checked", and goes when the session is found signed out.

## Ruling

- 2026-12-26 (Claude, accepted on the product owner's instruction): the notice crosses the reload in `sessionStorage`, rather than the server holding it until shown. The server's way needs a new route that confirms the showing, and a session read that carries the notice on every load, for one rare path. The entry lives from the reload to the next load of the same tab, holds the issuer's name and a date, both of which the same person is about to be shown, and is removed before any account is known. Cost if wrong: a tab closed during that reload loses the notice, as a tab closed right after any sign-in does today.

## Verification

- Server tests: both paths answer the account's own identifier. Unit tests: the client's parser, with and without `accountId`; the handover's take, expiry, malformed and unavailable cases.
- Browser tests: a different account signs in from the session-ended dialog and sees its notice, then its offer, after the reload, and storage is empty; the notice of one account is not shown when the session read finds another; a `session-changed` message between the sign-in and its read does not drop them.
