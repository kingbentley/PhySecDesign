---
title: 'Story 1.6, spec 2a: Session limits, use and details in the store'
type: 'feature'
created: '2026-11-26'
status: 'ready-for-dev'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/brownfield.md'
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
- [ ] `site-studio/server-tests/session-store.test.ts` (new) and `server-tests/device-label.test.ts` (new) -- the matrix, written first and seen failing.
- [ ] `site-studio/shared/signin.ts` -- the idle limit.
- [ ] `site-studio/server/auth/device.ts` (new), `server/api/clientAddress.ts` -- `deviceLabel`, `canonicalAddress`, the place rule.
- [ ] `site-studio/server/installation/signInStore.ts`, `invitationStore.ts`, `Installation.ts` -- the table, the delete helper, the limits, `recordUse`.
- [ ] The four operation sweeps gain `recordUse` with a succeeding fixture that first ages `last_used_at`: `setup-store.test.ts` 607, `signin-store.test.ts` 812, `invitation-store.test.ts` 707, `two-step-store.test.ts` 975. The sessions sweep snapshots `session_details`.
- [ ] Earlier tests that find a session live more than 24 hours after its last use. `signin-store.test.ts` 705–711 ("is signed in just before 30 days after sign-in and not at 30 days") records use inside each 24 hours, so it still proves the 30-day limit. The review's reading found no other (`brownfield.md`). The builder runs the whole server suite with the idle limit and lists here every test it changed, changing the clock or the last use only, never what a test asserts.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given a session last used at t, it is refused at t + 24 h and live just before; with uses at t and t + 30 s, the limit runs from t + 30 s (criteria 8, 18). → Test:
- Given a session used every 23 hours, it is refused 30 days after its sign-in (criteria 9, 19). → Test:
- Given reads only, last use does not move; given `recordUse`, it moves every time (supporting criteria 10, 11). → Test:
- Given each delete path, no details row is left without its session; the raw `User-Agent` is in no table. → Test:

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
