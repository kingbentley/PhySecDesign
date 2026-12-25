---
title: "An interrupted change is made once and answered truthfully"
ticket: 1
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "56ddc8f75f7c35af718a7d14beee004c0ab2b482"
---

# An interrupted change is made once and answered truthfully: result

Paths are under `site-studio/`. Do not merge this story without stories 2 and 3: until then several pages say "Not saved" of the new reply (see "For stories 2 and 3").

## What was built

- `server/objects/operations.ts`: every operation of the two objects is declared as a `read`, a `repeatable` change, a `change`, a `step` before a change, a `sending`, or an `identified` change (a project's buildings and floors). `callObject` refuses to send one that is not declared.
- `server/objects/call.ts`: after a failed sending, what is sent again and what is answered follows from that declaration.
- `server/objects/versionGuard.ts`: `isStopFor` reads the caller's release from the stop's reason and compares it whole.
- `shared/refusal.ts`: the refusal `may_have_been_saved`, status 500: "The server stopped before it could answer, so this may have been saved. Check before you try again."
- `server/objects/ObjectBase.ts`: the object's own release is a field, so that a test can give a running object an earlier one. Its value in a build is unchanged.
- No page code, no stored data's shape, and no reply when nothing stops was changed.

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-01 | `server/objects/call.ts:77` to `:86` | `server-tests/interrupted-changes.test.ts:285` (seven changes, real object, two releases); `call-retry.test.ts:140` | Pass |
| E01-REQ-02 | `server/objects/call.ts:78`, `:92`, `:95` | `interrupted-routes.test.ts:149` (40 routes; a stop for another release, a stop with no reason, a failure without an answer; one call, two for a repeatable change after a stop); `:137` (these are all the changes the server offers); `call-retry.test.ts:140` (second sending); `interrupted-changes.test.ts:285` (refused, then stopped after the save), `:395` (nine more changes, real object) | Pass |
| E01-REQ-03 | `server/objects/call.ts:95` | `interrupted-changes.test.ts:285` (refused twice: "updating", nothing made); `call-retry.test.ts:140` | Pass |
| E01-REQ-04 | `server/objects/versionGuard.ts:62`, `server/objects/call.ts:77` | `interrupted-changes.test.ts:285` (refused once: two calls, one change, success); `call-retry.test.ts:65` (0.0.1 and 0.0.10), `:75` (a real stop gives both callers the same reason) | Pass |
| E01-REQ-05 | `server/objects/call.ts:85`; `server/api/handlers.ts:995`, `:1065`, `:1112`, `:1147`, `:1164` | `interrupted-changes.test.ts:409`, `:419` (real object: one attempt counted, no session, password unchanged); `interrupted-routes.test.ts:193` (eight routes), `:205` (admitting a token), `:215` (discarding a pending sign-in: stays busy), `:240` (five routes with a wrong password) | Pass |
| E01-REQ-06 | `server/objects/call.ts:86` | `interrupted-routes.test.ts:271`; `call-retry.test.ts:140`, `:266` | Pass |
| E01-REQ-07 | `server/objects/call.ts:73`; `server/api/handlers.ts:744`, `:1600` | `interrupted-routes.test.ts:257`; `call-retry.test.ts:227` | Pass |
| E01-REQ-10, the server's reply only | `server/api/handlers.ts:617` | `interrupted-routes.test.ts:165` (right and wrong password: same status, headers, body and calls) | Pass |
| INV-1 | `server/objects/call.ts` | `interrupted-changes.test.ts:285` | Pass |
| INV-2 | `server/objects/call.ts` | `interrupted-changes.test.ts:285`; `interrupted-routes.test.ts:149` | Pass for the server's replies; the pages are stories 2 and 3 |
| INV-3 | `server/api/router.ts:87` | `interrupted-routes.test.ts:149` (one line, with the route and the error's text; the error's text not in the reply) | Pass |
| Extra check for a high-risk story | `server/objects/operations.ts` | `call-retry.test.ts:170` (every operation the objects serve), `:181` (kinds written out), `:194` (every use of `callObject` in `server/`), `:215` | Pass |

### Interruptions counted

The object really stopped, by its own rule, each time. Only the moment was arranged: the change's operation was held as it started, or after it had saved, while another release called. Each run sent its request once and checked the reply, the number of calls, the activity log's entries and the change's own rows.

| Change | Stopped before the save | Stopped after the save | Stopped by its own call, before it began | Refused twice | Refused, then stopped after the save | Made more than once | Untrue replies |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Creating a project | 10 | 10 | 2 | 2 | 2 | 0 | 0 |
| Inviting a person | 10 | 10 | 2 | 2 | 2 | 0 | 0 |
| Adding a member | 10 | 10 | 2 | 2 | 2 | 0 | 0 |
| Changing a role | 10 | 10 | 2 | 2 | 2 | 0 | 0 |
| Resetting a password | 10 | 10 | 2 | 2 | 2 | 0 | 0 |
| Signing in | 10 | 10 | 2 | 2 | 2 | 0 | 0 |
| Accepting an invitation | 10 | 10 | 2 | 2 | 2 | 0 | 0 |

Replies: before the save, `may_have_been_saved` and not made; after it, `may_have_been_saved` and made once; stopped by its own call, success and made once; refused twice, `updating` and not made; refused and then stopped after the save, `may_have_been_saved`, two calls and made once. That is 26 interruptions for each change, 182 in all.

Nine more changes, whose own test files lose no reply, are stopped once each after the save, with the real object: the second sign-in step, starting, confirming and turning off two-step verification, new recovery codes, and the Installation, Sign-in, Maps and Agent access settings. Each answered `may_have_been_saved` after one call and was made once.

The file takes about 40 seconds to one minute.

### Faults put in and taken out again

Each made the new tests fail: releases compared by their start; any version stop repeating a change, as before; a call's own stop not repeated; a lost change answered "updating"; an earlier unknown sending forgotten; creating a project declared repeatable; an operation left undeclared; a wrong sign-in password told apart; a wrong password in My account not treated as a step. After the second review also: discarding a pending sign-in declared a read; every refusal after an unknown first sending hidden; only the first sending counted as one that may have saved.

### Commands

| Command | Result |
| --- | --- |
| `npm run typecheck` (`tsc -p tsconfig.json --noEmit`) | Pass |
| `npm run build` | Pass |
| `npm test` | 1,707 passed |
| `npm run test:sites` | 4 passed |
| `npm run test:server`, once, before the second review. No server code changed after it | 2,635 passed, 6 skipped, 0 failed, 6 min 46 s |
| `npm run test:browser:built -- signin invitation projects project-members --project=chromium` | 157 passed, 21.8 min |

Two earlier runs had email failures ("the service accepted the set-up's test message"), while other work loaded the computer. Those files passed when run again, and in the final run.

Existing tests changed because the contract did: those that expected `internal_error` for a change whose reply was lost now expect `may_have_been_saved`; those for a step (`signInAttempt`, `accountCheck`, `admitToken`) expect `updating`; a use of a session lost twice expects `may_have_been_saved`.

## Rulings

- Ruling: the status is 500, with no `Retry-After` - programs and libraries often send a 503 again by themselves, which could make the change twice; pages already treat any 5xx as unsettled - if wrong, one number to change.
- Ruling: no request with an access token can receive the new code today. The only change a token may make is to buildings and floors, which keeps its replies; a stop while a token is admitted answers `updating` (503, `Retry-After: 5`), where a stop without a reason was `internal_error`. The README's table of refusals for tokens is therefore unchanged - the first later route that lets a token make another change adds a row.
- Ruling: operations are declared in one table by name, not at each call, and an undeclared one is not sent - a table can be compared with what the objects serve - low cost if wrong.
- Ruling: a sixth kind, `identified`, for a project's buildings and floors - the epic leaves them out, and "updating" is safe to follow there because the identifier makes a repeat harmless; their replies are unchanged.
- Ruling: a sign-in's completion is a change whatever the password was, so both answer `may_have_been_saved`. E01-REQ-05 taken alone would answer "updating" for a wrong one, which would tell that the password was wrong; the last sentence of E01-REQ-10 decides. In My account, where the person is already signed in, the end of an attempt with a wrong password answers "updating", as E01-REQ-05 says.
- Ruling: a change whose operation fails inside the object also answers `may_have_been_saved`, even where the store undid it - the caller cannot know - the person checks once without need.
- Ruling: discarding a pending sign-in, for a sign-in refused as busy, is a step. It is not repeated, and the reply stays "busy".
- Ruling: a sending that fails with something other than a stop still answers `internal_error`, as before - the ticket keeps its replies, and the pages already say that it is not known.
- Ruling: `may_have_been_saved` is logged as `change_unanswered` with the route and the error's text, as `request_failed` already did for the same errors.

## Review

Medium, two passes, one independent reviewer on `opus`, started at medium effort. It reported its model as Opus 5.6 and could not tell its effort. Verdict: no blocking or high finding.

| Finding | Outcome |
| --- | --- |
| Low: the error behind a lost change was dropped from the log, and the comment saying the runtime logs it was not true for a lost connection or a malformed reply | Fixed: the router logs its text, once |

No finding was rejected. The fix was checked with the whole server suite and not reviewed again. No implementer subagent was used.

### Second review

A second review of commit `cb698d1`, asked for by the coordinator, found no fault in the server's code and six points in tests and records. It ran as a separate agent with two subagents, all asked for on `opus` at medium effort; each reported Opus 5.6 and none could confirm its effort. All six were taken up, and no server behaviour changed.

| Finding | Outcome |
| --- | --- |
| F1: the second D-11 entry of `deferred-work.md` still described the old rule | Fixed: a dated update, pointing to the first entry |
| F2: the records said that only the stop's reason lets a change be sent again, and left out the three repeatable changes | Fixed in both rows of `accepted-limits.md` and in the first entry of `deferred-work.md` |
| F3: a comment claimed real-object tests that nine changes did not have | Fixed: the nine cases were added (`interrupted-changes.test.ts:395`), and the comment is now true |
| F4: no real-object case where the first sending is refused and the second is saved and then stopped | Fixed: a fifth moment, for all seven changes |
| F5: the stop while a pending sign-in is discarded was not tested, though a comment said so | Fixed (`interrupted-routes.test.ts:215`); fails when it is declared a read |
| F6: the condition that passes on a refusal about the change itself was not tested | Fixed (a row of the cases at `call-retry.test.ts:140`); fails when the condition is only `mayBeSaved` |

Checked with `npm run typecheck` and the three changed test files: 121 passed. The whole suite was not run again.

## For stories 2 and 3

`may_have_been_saved` is now a known code, so pages that recognised an unknown outcome by `internal_error` or an unknown 5xx code lose more than wording until they are changed:

- `src/account/accessTokensClient.js:109`: the token list is not read again after making or ending a token.
- `src/account/twoStepClient.js:301`: turning two-step verification on no longer reads the session again.
- `src/admin/settingsClient.js:459`: "Not saved: ..." and no Reload.
- `src/admin/membersClient.js:200` and `changeOutcome` in `src/admin/usersClient.js`: "Not saved: ... this may have been saved".

Already right: `projectsClient.js:130`, `resetLinkClient.js:92`, `adminRecoveryClient.js:141`.

## Not verified

- Cloudflare: that a stop's reason reaches the caller there (D-11). Without it every reply is still true, but a change whose own call stopped the object is not sent again by itself. One the object refused as updating still is. Verdict (coordinator, 2026-12-24): stays recorded in `accepted-limits.md`, stories 1.1 and 1.2, row 1; a run on Cloudflare needs the product owner's go-ahead.
- The self-hosted runtime: `npm run smoke:selfhost` was not run. The tests use the same runtime (workerd) through the test plugin.
- Other browser files and Firefox or WebKit: left to CI.

## Leftover notes

- A reply that does not match its declaration, after a change was saved, still answers `internal_error` ("Try again."). It needs a fault in the server's own code, and no stop or lost call, so it is outside E01-REQ-02. Verdict (coordinator, 2026-12-24): accepted, no work follows; the route tests check each reply against its declaration.
