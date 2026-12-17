---
title: 'Story 1.17, spec 2: Sending a message, and the test message'
type: 'feature'
created: '2026-12-17'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/wording.md'
---

> **Touches secrets and access rules: build with an Opus implementer. Owns criteria 3, 20 and 23.**
> **Frozen 2026-12-17 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** The server has never called an outside service.

**Approach:** One sender interface with two adapters, one guarded `fetch`, the installation's hourly count, and the test message as its first use. Builds to D-1, D-2, D-3, D-6 (the 100), D-11 (the mark), D-12, D-17, D-18.

## Boundaries & Constraints

**Always:**
- First task: show that the local test runtime lets the Worker reach a loopback address. If it does not, stop and report.
- `server/email/sender.ts`: `send(service, key, message)` answers `accepted`, `refused` (the status, and the service's raw words for the test alone) or `unconfirmed`. It holds the only outside `fetch` under `server/`: the fixed address, `redirect: "manual"`, a fixed `User-Agent`, one 10-second abort over connection, reply and body, at most 8 KB read. `unconfirmed`, because the message may have gone: a thrown `fetch`, an abort, a 200 whose body never ends, and every 5xx but 503. `refused`: 503 and every other status but 200, a 3xx included, and Postmark's 200 with an `ErrorCode` other than 0. `accepted`: any other 200.
- `resend.ts` and `postmark.ts` build the request only (`TrackLinks: "None"` for Postmark). `messages.ts` builds the texts of `wording.md` from given values, with D-17's cleaning of every name, in the subject, the body and the sender, and the sender's name always in double quotes. Text only.
- `EMAIL_STAND_IN` (`server/env.ts`): D-18's rule, `http://` on `127.0.0.1` or `[::1]` with a port.
- `emailStore.ts` gains `email_sends` (time, kind, account or none) and `email_limit_notes`, and one synchronous `claim` used by every later build: fewer than 100 rows in the last hour, then a row. A claim is never given back (D-6). Expired rows are pruned as a claim is made.
- `recordOutcome`, also used by every later build, is the one writer of the group's state after a send, and does nothing if the group's version changed meanwhile. Accepted sets `accepted_at` and clears the last failure; a test also sets `verified_at`. Refused, unconfirmed and an unreadable service key set the last failure. A limit sets nothing: Activity shows it.
- Route `settingsEmailTest`: POST `/api/v1/settings/email/test`, the same class and flags, input `accountId` and `version`. Step one: gate, version, on, decrypted key ready, claim. Then the send. Step two is `recordOutcome`. Reply: the outcome, the status, the cleaned words, the recipient, and the group as stored after step two.
- `server/objects/call.ts` runs an operation again when the object stopped for another release, on the rule that the stop came before any write. A send breaks that rule. A new call option, used by this route and build 6's, answers a stop thrown during the call as `unconfirmed` and never repeats it; a plain `updating` refusal is still repeated, since nothing ran.
- Test harness (this build sets it up for builds 2 to 6). The stand-in is a small HTTP server started by a `globalSetup` in `server-tests/vitest.config.mjs`, with a control address that sets its answers and reads its messages by recipient, so files running side by side do not meet. The config binds `EMAIL_STAND_IN` for the object as well as the Worker. The sender takes its `fetch` and clock from the store that calls it, so a test can replace both. A stop during a send uses the object's abort, not `evictDurableObject`, which waits for requests to finish. Tests of a hung service set their own time limit.
- The recipient is the administrator's stored email, never input.
- The limit's entry (D-15) is written in the step that refuses, once an hour.
- One log line for each send that was not accepted: event, service, outcome, status.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Call `fetch` inside `transactionSync`; follow a redirect; put the key anywhere but the one header.
- Let a service's failure throw out of the operation.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Accepted | the stand-in answers 200 | one request with the right header, body and text; `working` true | N/A |
| Address (23) | each service | the fixed host and path exactly; with `EMAIL_STAND_IN` only the host and scheme differ | N/A |
| `EMAIL_STAND_IN` not loopback, `https:`, no port, a name, or absent | a send | ignored, logged once without the value; the fixed address is used (seen through an injected `fetch`, never a real call) | N/A |
| Redirect | 302 to another stand-in | refused; the second stand-in receives nothing | N/A |
| Slow and hung | no reply; headers, then a body that never ends | `unconfirmed` at 10 seconds; other requests are answered meanwhile | N/A |
| Key echoed back | a 401 whose text holds the key, or 8 or more of its characters in a row | "[key]" in its place, at most 200 characters, no control character; nothing of it in the log | N/A |
| Huge or binary reply | 1 MB; not UTF-8; not JSON | the outcome by status; at most 8 KB read | N/A |
| Hundred and first (20) | 100 claims in the hour | not sent; one entry; a second refusal in the hour writes none; allowed again when the oldest is an hour old | email_limit |
| Status | 400, 401, 403, 422, 429, 503; then 500, 502, 504 | `refused`; then `unconfirmed`. The claim stays in every case | N/A |
| Another release calls during the send | the object stops itself | one message, one claim; the reply is `unconfirmed` | N/A |
| A later success | a failure recorded, then an accepted message | the last failure cleared | N/A |
| Group changed during the send | a save while waiting | the result does not mark the new details working | N/A |
| Names with line breaks, quotes, `<`, a comma, right-to-left marks, U+2028 | an installation and a person named so | one subject line; one valid sender; the body has only the message's own lines | N/A |
| Off, stale, not an administrator, key missing | each | nothing counted or sent | email_off, settings_changed, the gate's, deployment_key_* |

## Code Map

New `server/email/`; `server/env.ts`; `emailStore.ts`; `Installation.ts`; `handlers.ts`; `shared/routes.ts`; `shared/activity.ts` (`email_limit_reached`); `server/installation/keyGuard.ts` `decrypt`; `server/objects/call.ts`; `server-tests/vitest.config.mjs`.

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The code above.
- [ ] New `server-tests/email-send.test.ts` with a stand-in, `tests/outgoing-requests.test.mjs` (the one outside `fetch`; no host configuration or deploy script names `EMAIL_STAND_IN`); extend `activity-secrets.test.ts` (two tables), `activity-describe.test.mjs` (34 kinds), `call-retry.test.ts`, the exact lists of `brownfield.md` section 13.
- [ ] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 1 (2026-12-17)

- Decrypt the key only through `secretAssociatedData("email_service_key", service)`, with the service from the stored row (D-27). `KeyGuard` itself accepts any string.
- The sender's rule (set-up's email field) allows a comma, quotes and angle brackets: handle them when the From line is made. It refuses a line break.
- `last_failure` is JSON, `{"outcome":"refused","status":403}`, `{"outcome":"unconfirmed"}` or `{"outcome":"not_prepared"}` (`shared/email.ts`, `emailFailure`), written with `last_failure_at`.
