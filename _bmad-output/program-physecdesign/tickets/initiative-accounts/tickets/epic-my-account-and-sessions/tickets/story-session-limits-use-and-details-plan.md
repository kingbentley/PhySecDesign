---
ticket: "2a"
title: 'Story 1.6, spec 2a: Session limits, use and details in the store'
type: 'feature'
created: '2026-11-26'
status: 'done'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
baseline_revision: '4fe29b0cf599a120a155ec0564365827495bbf74'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/brownfield.md'
---

> Builds to D-1 (store side), D-2, D-3 and D-4 (store side) as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 3, 9, 10, 12, 29). Spec 2 was split into 2a and 2b by the orchestrator's ruling of 2026-11-26 (size, as for 7a). Needs spec 1. Takes `deferred-intake.md` rows 3, 4 (store), 19 (the idle limit).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A session ends only 30 days after its sign-in; its last use is written only at sign-in; nothing records its device, address or place.

**Approach:** This spec works in the installation object:
- the idle limit in `liveSessionAccount` and `sessionInfo` (D-2);
- a `recordUse` operation that writes `last_used_at`, the address and the place of a live session on every counted use (D-1, no throttle);
- a `session_details` table, written with every new session, upserted by use and deleted through one helper on every delete path, with a bounded orphan sweep (D-3);
- the idle prune.

It also adds the device label rule in `server/auth/device.ts`, and the canonical address and place rules (D-4). The list, ending other sessions, the rotation and the tombstone are spec 2b's. Covers CAP-3 (store), CAP-5, CAP-6 (store).

## Boundaries & Constraints

**Always:**
- `IDLE_LIMIT_MS = 24 * 60 * 60_000` in `shared/signin.ts`. Live means `now < expires_at` and `now < last_used_at + IDLE_LIMIT_MS`, in one SQL condition that `liveSessionAccount` and `sessionInfo` both use.
- `recordUse({ cookies, client })` writes on every call for a live session, and never for one past either limit: `last_used_at = MAX(last_used_at, deciding time)`. The details row is upserted in the same step that found the session live: address and place replaced; device kept, or null for a session made before story 1.6. It answers whether the session was live (the use route answers from it, spec 4a).
- `session_details` has `token_hash` (primary key), `device`, `address` (nullable, at most 45), `city` and `country` (nullable). `writeSession` takes a `details` argument. Every operation that writes a session (`completeSignIn`, `secondStep`, `acceptInvitation`) accepts an optional `client` field `{ device, address, city, country }` in its input, validated by the rules below, so the Worker can pass it (spec 4a).
- Address: `canonicalAddress(text)` in `server/api/clientAddress.ts` returns the text rebuilt from the parsed value, or null: IPv4 as four decimal parts; IPv6 from `ipv6Groups`, zone dropped, lower case, the longest zero run compressed.
- Place: `country` only `/^[A-Z]{2}$/` and not `XX` or `T1`; `city` a string of at most 80 characters, kept only with a valid country.
- One delete helper for every session delete: `DELETE FROM sessions … RETURNING token_hash`, then the details rows of those hashes. Its callers are `writeSession`'s presented session (908), `secondStep`'s (853), `endSessionByHash` (983), the 30-day prune and the idle prune; spec 2b adds its own paths.
- `prune` also runs a bounded orphan sweep: `DELETE FROM session_details WHERE rowid IN (SELECT … WHERE token_hash NOT IN (SELECT token_hash FROM sessions) LIMIT ?)`. No foreign key or trigger.
- Idle pruning is its own bounded statement (`last_used_at <= now − IDLE_LIMIT_MS`, with an index on `last_used_at`), inside `SignInStore.prune` only. It is not in `acceptInvitation`, `writeSession` or the invitation store's prune, so `invitation-store.test.ts` 421–431 is unchanged.
- `session_details` is added to `SIGNIN_TABLES` (`signInStore.ts` 91–99), so "the session read writes nothing" covers it.
- `deviceLabel(userAgent)` in `server/auth/device.ts`: the rule list of D-4, input bounded to 512 characters, answer at most 60, tested with real browsers' strings. The raw header is never stored.
- Deciding clock as spec 1.

**Ask First:** any change to `sessions`' columns.

**Never:** routes, router or handlers (specs 4a, 4b); the list, ending others and the rotation (spec 2b); the password change (spec 3); pages.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Idle boundary | last use t | live at t + 24 h − 1 ms; refused at t + 24 h by `liveSessionAccount` and `sessionInfo` (cookie cleared) | `not_signed_in` |
| Two uses | uses at t and t + 30 s | live at t + 24 h + 29 s; refused at t + 24 h + 30 s | `not_signed_in` |
| 30-day boundary | used every 23 h | live at 30 d − 1 ms; refused at 30 d | `not_signed_in` |
| Use never revives | `recordUse` at t + 24 h | nothing written; still refused | `not_signed_in` |
| Reads do not count | `sessionInfo`, two-step state read | `last_used_at` unchanged | N/A |
| Details | sign-in with a client | a details row with the device, canonical address and place | N/A |
| Address forms | `192.0.2.1`; `2001:DB8:0:0:0:0:0:1%eth0`; `fe80::1%anything here`; `not an address` | `192.0.2.1`; `2001:db8::1`; `fe80::1`; null | N/A |
| Place | `{ city: "Leeds", country: "GB" }`; `country: "XX"`; `"T1"`; `"gb"`; a city with no country | Leeds, GB; null; null; null; nothing | N/A |
| Older session | a session made before story 1.6 (no row), then a use | a row with device null, and the address and place of that use | N/A |
| No orphaned details | each delete path here: presented-session sign-in, a second step's presented session, sign-out, the 30-day prune, the idle prune | no `session_details` row without its session | N/A |
| Raw header not stored | sign-in and use with a distinctive `User-Agent` | the string is in no table of the installation | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/signInStore.ts`:
  - `SIGNIN_TABLES` (91–99), `SCHEMA`;
  - `prune` (437, the loop at 447);
  - `writeSession` (907–917), `liveSessionAccount` (940–952), `sessionInfo` (961–978), `endSessionByHash` (981–984);
  - `complete`, `secondStep` (853).
- `site-studio/server/installation/invitationStore.ts` -- `acceptInvitation`'s call of `writeSession` (240).
- `site-studio/server/installation/Installation.ts` -- the new operation `recordUse`.
- `site-studio/shared/signin.ts` -- `IDLE_LIMIT_MS`.
- `site-studio/server/api/clientAddress.ts` -- `ipv6Groups` (22), `canonicalAddress` (new).

## Tasks & Acceptance

**Execution:**
- [x] `site-studio/server-tests/session-store.test.ts` (new) and `server-tests/device-label.test.ts` (new) -- the matrix, written first and seen failing.
- [x] `site-studio/shared/signin.ts` -- the idle limit.
- [x] `site-studio/server/auth/device.ts` (new), `server/api/clientAddress.ts` -- `deviceLabel`, `canonicalAddress`, the place rule.
- [x] `site-studio/server/installation/signInStore.ts`, `invitationStore.ts`, `Installation.ts` -- the table, the delete helper, the limits, `recordUse`.
- [x] The four operation sweeps gain `recordUse` with a succeeding fixture that first ages `last_used_at`: `setup-store.test.ts` 607, `signin-store.test.ts` 812, `invitation-store.test.ts` 707, `two-step-store.test.ts` 975. The sessions sweep snapshots `session_details`.
- [x] Earlier tests that find a session live more than 24 hours after its last use. `signin-store.test.ts` 705–711 ("is signed in just before 30 days after sign-in and not at 30 days") records use inside each 24 hours, so it still proves the 30-day limit. The review's reading found no other (`brownfield.md`). The builder runs the whole server suite with the idle limit and lists here every test it changed, changing the clock or the last use only, never what a test asserts.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given a session last used at t, it is refused at t + 24 h and live just before; with uses at t and t + 30 s, the limit runs from t + 30 s (criteria 8, 18). → Test: `session-store.test.ts` "the idle limit (D-2; criteria 8, 18)" > "a session last used at t is live at t + 24 h − 1 ms and refused at t + 24 h by sessionInfo, which flags the cookie for clearing", "a session last used at t is live at t + 24 h − 1 ms and refused at t + 24 h by liveSessionAccount" and "with uses at t and t + 30 s, the session is live at t + 24 h + 29 s and refused at t + 24 h + 30 s"; inherited: "is inherited by the operations that find the account by its session (two-step state, an invitation)".
- Given a session used every 23 hours, it is refused 30 days after its sign-in (criteria 9, 19). → Test: `session-store.test.ts` "the 30-day limit with use (D-2; criteria 9, 19)" > "a session used every 23 hours is live at 30 days − 1 ms and refused at 30 days after its sign-in".
- Given reads only, last use does not move; given `recordUse`, it moves every time (supporting criteria 10, 11). → Test: `session-store.test.ts` "recording use (D-1 store side)" > "reads do not count: the session read and the two-step state read leave last use as it was", "moves last use on every call for a live session, never backward", "never revives a session past the idle limit: nothing is written and it stays refused", "decides with the deciding clock, read once after its cryptography" and "is an operation of the installation object, on the live clock".
- Given each delete path, no details row is left without its session; the raw `User-Agent` is in no table. → Test: `session-store.test.ts` "no details row without its session (D-3)" > "a sign-in that presents a session removes that session's details", "an accepted invitation that presents a session removes that session's details", "a second step removes the details of the session presented at the password step and of the one presented at the second step", "sign-out removes the session's details", "the 30-day prune removes the session's details", "the idle prune removes an idle session and its details, at the idle limit and not before", "the idle prune is bounded: one call removes at most PRUNE_BATCH idle sessions, with their details" and "the prune's orphan sweep removes details rows with no session, at most PRUNE_BATCH per call"; "the raw User-Agent (D-4)" > "is in no table of the installation after a sign-in and a use with a distinctive User-Agent".

**Deliberate breakages** (each seen failing):
- The idle condition dropped from `sessionInfo` only.
- `recordUse` reviving an idle session.
- The 30-day prune deleting sessions without the helper (the orphan row fails).

## Verification

In `site-studio/`, one at a time: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`.

## Done looks like

- Criteria 8, 9, 18 and 19 are proven by named tests.
- The four sweeps and the listed idle-limit tests are updated, and nothing else in earlier tests.
- The breakages were seen failing.

## Build record

2026-11-26, the building session (Opus 5.5), on `story/1.6` from `4fe29b0`. The workflow's implementation step was done in this session, not handed to a fresh subagent (as for spec 1), so the brief's rules (tests first, the breakages, one command at a time) stayed with the one session that runs them. The workflow's `sprint-status.yaml` syncs (steps 3 and 5) were skipped: the build's brief excludes that file.

**What was built** (outside the frozen block, these narrow nothing in it):
- `shared/signin.ts`: `IDLE_LIMIT_MS = 24 h`.
- `server/auth/device.ts` (new): `deviceLabel`, the rule lists in wording.md's order (browsers Edge, Opera, Firefox, Samsung Internet, Chrome, Safari; systems iPhone, iPad, Android, ChromeOS, Windows, macOS, Linux; first match wins), input sliced to 512 characters, null for a missing or blank header; `DEVICE_LABEL_PATTERN`, every label it can answer and nothing else.
- `server/api/clientAddress.ts`: `canonicalAddress` (IPv4 rebuilt from its four parts; IPv6 from `ipv6Groups`, zone dropped, lower case, no leading zeros, the longest run of two or more zero groups compressed, the first of equal runs; an IPv4-mapped address in hex groups, `::ffff:c000:201`) and `sessionPlace(city, country)`.
- `server/installation/signInStore.ts`: `session_details` (no CHECK constraints; the bounds are in the input schemas) and an index `sessions_last_used_at`; both in the schema list, the table in `SIGNIN_TABLES`. `sessionClientField` (device must match `DEVICE_LABEL_PATTERN`, so a raw header is refused `invalid_input`; address and place made canonical, never refused for their content) and `useClientField` (no device). `completeSignInInput` and `secondStepOperationInput` take an optional `client`; `complete` takes it as a new last parameter. `writeSession(…, details)` writes a details row with every new session, a row of nulls when there is no client. One helper, `deleteSessions(where, …)`, for every session delete: `writeSession`'s presented session, `secondStep`'s presented session, `endSessionByHash`, the 30-day prune and the idle prune. `prune` runs the bounded orphan sweep first, then the two bounded session prunes, so a delete that skips the helper leaves a row the test sees (deliberate breakage 3). `liveSessionAccount` gains `s.last_used_at > now − IDLE_LIMIT_MS`; `sessionInfo` and every operation that finds an account by its session go through it. `recordUse(input, now, decidingClock)`: the cookie's hash, then one deciding reading and one synchronous step (live check, `MAX` update, details upsert keeping the device).
- `invitationStore.ts`: `acceptInvitationInput` takes an optional `client`, passed to `writeSession`. The idle prune is not added to `acceptInvitation`, `writeSession` or the invitation store's prune.
- `Installation.ts`: the `recordUse` operation, with the real clock as its deciding clock; `completeSignIn` passes `input.client`.

**Runs** (server tests in `site-studio/`, the new files with `npx vitest run --config server-tests/vitest.config.mjs …`):
- Run 0 (the two new files, before any change): both failed to load, on the missing `server/auth/device` module.
- Run 1 (signature-only stubs: the exports, `recordUse` answering not live, no table, no rule): 52 of 54 failed, each on its assertion (or on the missing `session_details` table); the two that passed are "answers null when no header was sent" and "answers not live, writing nothing, for an ended, unknown or absent session, or an inactive account", guard rows the stubs satisfy as they stand (breakage 2 below shows the second one failing). The stubs were then replaced by the implementation.
- Run 2 (the implementation): 54 of 54 passed; `npm run typecheck` exit 0.
- The whole server suite with the idle limit, before any earlier test was changed: 40 files, 595 tests, 10 failed: the four sweeps (the new operation), `signin-store.test.ts` "is signed in just before 30 days after sign-in and not at 30 days", and five rows of spec 1's `deciding-clock.test.ts` that seed a session signed in about 30 days earlier and never used, so the idle limit ended it first (listed below).
- Run 3 (the seven affected and new files after the changes below): 203 of 203 passed.

**Earlier tests changed** (the clock or the last use only, except where the spec's Execution list says otherwise):
- `setup-store.test.ts`, "live only in the installation object, which offers no restore, so a restore leaves them unchanged": `"recordUse"` added to the pinned operation list.
- `signin-store.test.ts`, "is changed only by … endSession and the bounded pruning; sessionInfo changes nothing": `"recordUse"` added to the pinned list, to the title and to the expected changed list; a fixture that ages every session's `last_used_at` by a minute and then records a use of the live session, asserted to answer `live: true`; the before/after snapshot now holds the sessions and the `session_details` rows (as the Execution list asks).
- `signin-store.test.ts`, "is signed in just before 30 days after sign-in and not at 30 days": records a use every 23 hours from the sign-in before the two assertions, which are unchanged.
- `invitation-store.test.ts` and `two-step-store.test.ts`, the operation sweeps: a `recordUse` fixture before `discardPending` that ages `last_used_at` by a minute, then uses the sweep's session; each sweep already requires every operation's result to be `ok`. Their expected changed lists are unchanged (a use changes neither invitations nor two-step tables).
- `deciding-clock.test.ts` (spec 1's), not in `brownfield.md`'s list because it did not exist then: the helpers `signedInAccount` and `twoStepAccount` take an optional last-use time (default: the sign-in time, as before). "accountCheck: a session that ends while the counting inputs are made is not_signed_in, counting nothing" seeds its session last used at the real clock's now; the four rows of "the session check at the deciding time (review round 1)" seed theirs last used an hour before the 30-day end. Each still proves the 30-day end at the deciding clock; no assertion changed.

**Deliberate breakages**, each made from a backup copy of `signInStore.ts`, run with `session-store.test.ts`, then restored (the file's SHA-256 checked equal after each):
1. The idle condition dropped from `sessionInfo` only (it read with its own query without it): 4 failed: "a session last used at t is live at t + 24 h − 1 ms and refused at t + 24 h by sessionInfo, …", "with uses at t and t + 30 s, …", "never revives a session past the idle limit: …" and "reads do not count: …"; the `liveSessionAccount` row still passed.
2. `recordUse` reviving an idle session (the live check removed): 4 failed: "a session used every 23 hours is live at 30 days − 1 ms and refused at 30 days after its sign-in", "decides with the deciding clock, read once after its cryptography", "never revives a session past the idle limit: …" and "answers not live, writing nothing, for an ended, unknown or absent session, or an inactive account".
3. The 30-day prune deleting sessions without the helper: 1 failed: "the 30-day prune removes the session's details".

### Review round 1 patches (2026-11-26)

- **Orphan sweep bounded in reads** (row 1): `prune` reads the next PRUNE_BATCH `session_details` rows by rowid after an in-memory cursor (`orphanSweepAfter`), deletes those of them with no session (`NOT EXISTS` on the sessions key, so no scan of `sessions`), and starts again from the beginning after a short window. New row in `session-store.test.ts`: "an attempt's work is the same with 1,000 live sessions and their details as with a few (A-14; review round 1)". The orphan-sweep row now asserts that one call leaves some orphans and two leave none, since the window counts the live row too.
- **Oversized client text stored as none** (row 2): the address over 100 characters, the city over 320 and the country over 2 are treated as none before parsing; nothing in the address or place is refused. New row: "stores an address or a place too long to be one as none, never refusing the sign-in (review round 1)".
- **Sweeps** (rows 3, 4): `invitation-store.test.ts` and `two-step-store.test.ts` assert `recordUse` answered `live: true`, and the `recordUse` entry now sits above the `discardPending` comment, not under it.
- **Wording and constants** (rows 5–8): `DEVICE_LABEL_MAX` used in the schema; the iPadOS limit stated in `device.ts`; `canonicalAddress`'s comment says the IPv4-mapped form departs from RFC 5952 section 5; `sessionInfo`'s comment rewrapped.

## Review Triage Log

Review round 1, 2026-11-26. Three layers, each a fresh subagent launched with model `opus` and effort `high`. Each reported its model as Opus 5.5 (`claude-opus-5-5`); none could see its own effort level (the Blind Hunter said the launch prompt set none; the other two said they could not tell). Codes: BH = Blind Hunter (15 findings), ECH = Edge Case Hunter (6), VG = Verification Gap (1 gap, 2 other findings). 24 findings in all.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | VG gap, VG other 1, BH1, ECH1: the orphan sweep's `LIMIT` bounds its deletes, not its reads; with no orphans it reads every details row on each attempt, completion and second step, and no work test covers sessions | medium | `prune`'s first statement as built scanned `session_details` with `NOT IN (SELECT token_hash FROM sessions)`; the only work test (`signin-store.test.ts` "leaves one attempt's work unchanged with 1,000 distinct live email rows") seeds no sessions | patch: windowed sweep with a cursor and `NOT EXISTS`; work row with 1,000 sessions |
| 2 | ECH3: an address, city or country over the schema's `max` refuses the whole sign-in, second step, accept or use `invalid_input` | low | `clientPlaceFields` used `z.string().max(…)`; self-hosted, a client chooses its `CF-Connecting-IP`, and spec 4a passes it, so a long header would stop its own sign-in | patch: oversized text treated as none |
| 3 | BH4, ECH6, VG other 2 (first half): the invitation and two-step sweeps assert only `ok`, which `recordUse` answers for a dead session too | low | Both loops checked `result.ok` only; `signin-store.test.ts` alone asserted `live: true` | patch: assert `live: true` |
| 4 | BH5, VG other 2 (second half): the `recordUse` entry was inserted under the `discardPending` comment | low | As cited, in both sweep files | patch: entry moved above the comment |
| 5 | BH11: the device bound `max(60)` repeats `DEVICE_LABEL_MAX` | low | `sessionClientField` | patch |
| 6 | BH13: iPadOS 13 and later send a Mac's header, so most iPads are "Safari on macOS"; not stated | low | A property of the header; the rule list cannot tell them apart | patch: the limit stated in `device.ts` |
| 7 | BH9: IPv4-mapped addresses are shown in hex while the comment cites RFC 5952, whose section 5 recommends the mixed form | low | The frozen rule rebuilds IPv6 from `ipv6Groups`; Cloudflare sends an IPv4 client's address as IPv4, so a mapped address is rare. The comment overstated the RFC | patch: comment corrected; behaviour kept (changing the form adds a branch for a rare case) |
| 8 | BH15: `sessionInfo`'s doc comment not rewrapped | low | As cited | patch |
| 9 | BH2: the Verification list's commands are not in the build record | low | They were run (`typecheck`, `npm test` 353, `test:server` 595, `build`, `smoke:selfhost`, all passing) after the record was written and before the review; the record had not been updated | patch: recorded below |
| 10 | BH7, ECH2: two uses decided out of order keep the later time but the earlier use's address and place | low (rejected) | With the real clock, operations in one object are serialised and each deciding reading is no earlier than the last, so the stored last use is never later than a new deciding time; only injected clocks reach it. The fix adds a branch | reject (unlikely; adds complexity) |
| 11 | ECH4: deployed before spec 4a calls `recordUse`, every session ends 24 hours after sign-in | low (rejected) | Specs 2a to 8 land in one pull request for story 1.6 (SPEC.md); nothing is deployed between specs, and spec 4a comes before the merge. On an upgrade, a session not used in the last 24 hours ends once, which is CA-18 | reject; noted for the orchestrator |
| 12 | ECH5, BH10: a city with control, bidi or zero-width characters is stored and shown | false | The city comes only from `request.cf`, set by Cloudflare; self-hosted workerd supplies no `request.cf` (`server/httpsRedirect.ts` 4–5), so no client chooses it; the page shows it as text | reject |
| 13 | BH3: changing `deciding-clock.test.ts` departs from "nothing else in earlier tests" | low (rejected) | The Execution item tells the builder to run the whole suite and list every test it changes, the clock or the last use only; the five rows are listed, each changed only in its seeded last use, no assertion changed. The file postdates `brownfield.md`'s reading | reject; noted for the orchestrator |
| 14 | BH6: the sweeps' ageing has no `WHERE` and a literal `60000` | low (rejected) | Every session there is the sweep's own; ageing all of them a minute changes no outcome | reject (cosmetic) |
| 15 | BH8: `deleteSessions` takes a raw SQL fragment and deletes details one hash at a time | low (rejected) | Private, every caller passes a constant; at most 2 × PRUNE_BATCH extra statements per prune | reject |
| 16 | BH12: no test of `secondStep` or `acceptInvitation` without a client, or of a pending completion dropping it | low (rejected) | Both pass `input.client ?? null` into `writeSession`, whose null path "a sign-in without a client still writes a details row, with nothing in it" covers; a pending completion writes no session | reject |
| 17 | BH14: the two new `deferred-work.md` lines do not set `Status: closed` or change `owner:` | false | The build's brief gave both lines verbatim and said to add nothing else to those entries | reject; noted for the orchestrator |

Tally: 24 findings in 17 rows. Fixed: 9 rows, 14 findings (rows 1–9). Declined: 8 rows, 10 findings (rows 10–17). Deferred: none. No intent_gap or bad_spec entry, so no loopback. The workflow's patch step re-engages the implementation subagent; there was none (the session built the spec itself), so the session applied the patches.

### Verification (2026-11-26, in `site-studio/`, one at a time)

Before the review: `npm run typecheck` exit 0; `npm test` 353 passed, 0 failed; `npm run test:server` 40 files, 595 passed; `npm run build` exit 0 (Vite's usual chunk-size warning); `npm run smoke:selfhost` passed.

After the round 1 patches: the five touched server files 158 of 158; deliberate breakage 3 repeated against the new sweep, failing only "the 30-day prune removes the session's details" (1 failed, 31 passed), then restored; `npm run typecheck` exit 0; `npm test` 353 passed, 0 failed; `npm run test:server` 40 files, 597 passed (595 plus the two round 1 rows; `session-store.test.ts` has 32, `device-label.test.ts` 24); `npm run build` exit 0; `npm run smoke:selfhost` passed.

Not run: the browser suite (no page changes; the spec's Verification list does not name it). Nothing was deployed and no Cloudflare or Wrangler call was made.
