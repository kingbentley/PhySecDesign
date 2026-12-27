---
ticket: 2
title: 'Story 1.17, spec 2: Sending a message, and the test message'
type: 'feature'
created: '2026-12-17'
status: 'done'
route: 'dispatch'
baseline_revision: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/wording.md'
---

> **Touches secrets and access rules: build with an Opus implementer. Owns criteria 3, 20 and 23.**
> **Frozen 2026-12-17 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** The server has never called an outside service.

**Approach:** One sender interface with two adapters, one guarded `fetch`, the installation's hourly count, and the test message as its first use. Builds to D-1, D-2, D-3, D-6 (the 100), D-11 (the mark), D-12, D-17, D-18.

## Boundaries & Constraints

**Always:**
- First task: show that the local test runtime lets the Worker reach a loopback address. If it does not, stop and report.
- `server/email/sender.ts`: `send(service, key, message)` answers `accepted`, `refused` (the status, and the service's raw words for the test alone) or `unconfirmed`. It holds the only outside `fetch` under `server/`: the fixed address, `redirect: "manual"`, a fixed `User-Agent`, one 10-second abort over connection, reply and body, at most 8 KB read. `unconfirmed`, because the message may have gone: a thrown `fetch`, an abort, a 200 whose body never ends, any other 2xx, and every 5xx but 503. `refused`: 503 and every other status, a 3xx included, and Postmark's 200 with an `ErrorCode` other than 0. `accepted`: any other 200. (Amended 2026-12-17 by the orchestrator's ruling: a 2xx other than 200 was `refused`.)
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
| Status | 400, 401, 403, 422, 429, 503; then 500, 502, 504 and, amended 2026-12-17, any 2xx but 200 | `refused`; then `unconfirmed`. The claim stays in every case | N/A |
| Another release calls during the send | the object stops itself | one message, one claim; the reply is `unconfirmed` | N/A |
| A later success | a failure recorded, then an accepted message | the last failure cleared | N/A |
| Group changed during the send | a save while waiting | the result does not mark the new details working | N/A |
| Names with line breaks, quotes, `<`, a comma, right-to-left marks, U+2028 | an installation and a person named so | one subject line; one valid sender; the body has only the message's own lines | N/A |
| Off, stale, not an administrator, key missing | each | nothing counted or sent | email_off, settings_changed, the gate's, deployment_key_* |

## Code Map

New `server/email/`; `server/env.ts`; `emailStore.ts`; `Installation.ts`; `handlers.ts`; `shared/routes.ts`; `shared/activity.ts` (`email_limit_reached`); `server/installation/keyGuard.ts` `decrypt`; `server/objects/call.ts`; `server-tests/vitest.config.mjs`.

## Tasks & Acceptance

- [x] Tests first, run failing.
- [x] The code above.
- [x] New `server-tests/email-send.test.ts` with a stand-in, `tests/outgoing-requests.test.mjs` (the one outside `fetch`; no host configuration or deploy script names `EMAIL_STAND_IN`); extend `activity-secrets.test.ts` (two tables), `activity-describe.test.mjs` (34 kinds), `call-retry.test.ts`, the exact lists of `brownfield.md` section 13.
- [x] `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 1 (2026-12-17)

- Decrypt the key only through `secretAssociatedData("email_service_key", service)`, with the service from the stored row (D-27). `KeyGuard` itself accepts any string.
- The sender's rule (set-up's email field) allows a comma, quotes and angle brackets: handle them when the From line is made. It refuses a line break.
- `last_failure` is JSON, `{"outcome":"refused","status":403}`, `{"outcome":"unconfirmed"}` or `{"outcome":"not_prepared"}` (`shared/email.ts`, `emailFailure`), written with `last_failure_at`.

## Review Triage Log

Review of 2026-12-17: four layers, each a subagent on `opus` (Opus 5.5) at medium effort: Blind Hunter (B, 16 findings), Edge Case Hunter (E, 8), Verification Gap (V, none) and an attacker of the outgoing request (A, its W1 to W12). M1 is the building session's own. None is `high`. "Spec" in the evidence means the Always list or the matrix above says it in words.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| M1 | The test's key refusal did not set the last failure | medium | Spec: an unreadable service key sets it; the refusal rolled the step back | patch: recorded as `not_prepared` in the step, the refusal thrown after it |
| B15 | The `fetch` sweep read `server/` only | low | `shared/` is bundled into the Worker. CI files and local `.env` files are not host configurations | patch: the sweep reads `shared/` too |
| B1, E1, A-W6 | When the test call itself makes the object stop, the reply is `unconfirmed` although nothing ran | low | True for the first call after a deployment. Spec: a stop thrown during the call is `unconfirmed` and never repeated; the reply says "not known", which is safe | ruled 2026-12-17 (Claude, accepted on Kevin's instruction): accepted as a limit |
| B3, E4, A-W4 | 201, 202 and 204 are `refused` | low | The spec said every other status but 200. Both services document 200 (D-1), but the message may have gone | ruled 2026-12-17 (Claude, accepted on Kevin's instruction): `unconfirmed`; fixed in a second commit |
| B4, E5, A-W4 | Postmark's 200 with an unreadable or cut body is `accepted` | low | Spec: the outcome by status, any other 200 is accepted. Not shown that Postmark sends such a reply | ruled 2026-12-17 (Claude, accepted on Kevin's instruction): accepted, as built |
| E2, A-W7 | A lost call that is neither a stop nor a reset answers `internal_error` | low | `wording.md` has the page's line for no answer, "Not known whether the message was sent" | rejected; note for build 7 |
| E3 | A stop while the Worker reads the object's reply escapes the option | maybe-false, low | The reply is a small finished body; whether the runtime can break it there was not shown | rejected; the same note covers it |
| B5, A-W11 | Two sends at one version are recorded in finishing order | low | True; the time shown is the finishing time, so the line stays true | rejected; note for build 4, which sends five at once |
| B2, E7, A-W11 | Email on with no key row answers `settings_changed` for good | low | Only a direct write to storage makes it; `EmailStore.save` writes both in one step | rejected |
| E8, A-W3 | Rows dated in the future, after a clock set back, keep counting | low | Needs a clock well ahead while messages were sent; it ends by itself | rejected; proposed deferred line |
| B6, A-W1 | A key echoed in pieces under 8 characters, or encoded, is shown | low | D-3 rules runs of 8 or more. Only the service could do it, in one reply to an administrator, who may replace that key; never logged or stored | rejected |
| B7, A-W10 | Formatting characters and look-alike letters in an address | low | The address rule refuses spaces and control characters; the value stays one JSON string and one mailbox. How a service normalises it cannot be shown here | rejected |
| B8 | Joiners in names are replaced too | low | D-17 rules formatting characters replaced by spaces | ruled 2026-12-17 (Claude, accepted on Kevin's instruction): accepted as a limit |
| B9, E6 | A name made only of `< > " \` gives an empty sender name | low | `"" <address>` is a valid sender | rejected |
| B10 | "for 1 hour" is written in the reset text | false | It is `wording.md`'s text and CA-38's value; build 3 sets the life | note for build 3 |
| B11 | The log's sentence repeats the number 100 | low | Both are fixed texts checked by tests | rejected |
| B12 | Resend has no tracking switch in the request | false | D-17 says so and rules it | rejected |
| B13 | The log line does not say why a `fetch` failed | false | Spec: event, service, outcome, status | rejected |
| B14 | `email_limit` gives no wait | false | Neither the spec nor `wording.md` has one | rejected |
| B16 | The stand-in's port could be taken between choice and use | low | Tests only; the run fails loudly | rejected |
| A-W2 | The group is read after the send without asking the gate again | low | Spec: the reply holds the group as stored after step two. At most 10 seconds later, and never more of the key than its last 4 characters | rejected |
| A-W5 | The key is decrypted before the gate decides | low | Declared behaviour of every save with a key (`gatedWithoutProject`); it writes nothing but the guard's once-only line. Whether email works is to be public anyway (D-11) | rejected |
| A-W8 | No idempotency key is sent | maybe-false, low | No layer was found that repeats a request | rejected |
| A-W9 | Encoded-word text in a name passes | low | A display trick at most; names are the installation's own | rejected |
| A-W12 | A reply sent a byte at a time allocates many small buffers | low | Bounded by 8 KB and 10 seconds | rejected |

## Build Record

Built 2026-12-17 by `bmad-build` (BMAD 6.12.4) on branch `claude/story-1-17-build-2-17a793`, from `story/1.17` at `f9143d0` (the review's diff starts there, not at the frontmatter's `baseline_commit`). Implementation and review fixes by one step-03 subagent on `opus` (Opus 5.5). `sprint-status.yaml` and `deferred-work.md` were not changed (the brief's rule).

- **First task:** the Worker's context and the installation object both reached a Node server on 127.0.0.1, and an abort cut off a body that never ended; shown with a throwaway test before any code.
- **Checks** in `site-studio/`, on the final code: `npm run typecheck` clean; `npm test` 1,278 passed; `npm run test:server` 92 files, 1,579 passed; `npm run build` passed. No browser test was run: none changes in this build.
- **Tests first** (the implementer's count): 11 of 1,278 unit tests failed; of 13 server files 11 failed, with 15 failing tests, `email-send` and `activity-secrets` not loading at all. M1's test failed before its fix; the widened sweep had no failing run, since `shared/` has no `fetch`.
- **`call.ts`:** one option, `stopped`, and one line that acts only when it is given. The earlier tests of `call-retry.test.ts` pass unedited, and a new one shows that only this route's handler gives it.
- **Reply after a stop:** only the outcome is known; the status, words, recipient and group are null. No failure is recorded.
- **Any status but 200 whose body hangs** is decided by its status alone; a 200 that hangs is `unconfirmed`.
- **The service's words** are the JSON reply's `message` or `Message`, else the whole text.
- **`messages.ts` holds all four messages** of `wording.md`, and `email_limit_reached` all four limits, so builds 4 to 6 need not add them.
- **The limit's entry** from the test carries the "Administrative change" mark (story 1.14's D-7).
- **Addresses:** an unusual part before the "@" is quoted, and unusual characters in a domain are percent-encoded, so an address is not read as two.
- **The key's ciphertext** is read by `EmailStore` in one query with the group's row; `SettingsStore` stays its only writer.
- **Earlier tests changed,** none weakened:
  - The new route or operation joins an exact list or sweep: `route-classes`, `signin-declarations`, `invitation-routes`, `invitation-store`, `account-store`, `setup-store`, `signin-store`, `two-step-everyone`, `two-step-routes`, `two-step-store`.
  - `activity-secrets`: two tables classified; a test message and one over the limit in its flows.
  - `activity-describe`: 34 kinds, four cases, the links group's list.
  - `call-retry`: tests added only.
- **Any other 2xx, changed after the review** by the ruling of 2026-12-17, in a second commit: `unconfirmed`, without the service's words. Its test ("Any other 2xx ...") failed before the change: 1 of 31 in `email-send.test.ts`.
- **Checks after that change:** `npm run typecheck` clean; `npm test` 1,278 passed; `npm run test:server` 92 files, 1,580 passed; `npm run build` passed.
- **Review of that change and of the two review fixes** by one read-only subagent on `opus` (Opus 5.5) at medium effort: no defect in the code or the tests. Two low findings on records: the sentence above on a body that hangs (corrected), and D-3 in `decisions.md`, which still defines unconfirmed without any other 2xx (the orchestrator's to amend).
