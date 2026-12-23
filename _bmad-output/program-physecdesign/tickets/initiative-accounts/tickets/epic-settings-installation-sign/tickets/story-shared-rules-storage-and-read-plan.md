---
ticket: 1
title: "Story 1.15, spec 1: Shared rules, storage and the read"
type: 'feature'
created: '2026-12-10'
status: 'done'
route: 'dispatch'
baseline_revision: '15bd21a'
story_key: '1-15-settings-installation-sign-in-and-maps'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-15-settings-installation-sign-in-and-maps/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/brownfield.md'
---

> Builds to D-1, D-2 (Kevin's), D-11 (the kinds and words), D-12 (the refusal), D-13 (the shared bounds), D-16, D-19. Owns criterion 18; supports 1, 4, 11, 12, 14, 15. No save exists after this spec; no setting changes behaviour. **Frozen 2026-12-10 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing stores or answers the settings this story adds, and the log has no words for their changes.

**Approach:** The shared rules module, the two new tables with their one owner, the administrator-only read, the two activity kinds in a Settings group, and the new refusal.

## Boundaries & Constraints

**Always:**
- `shared/settings.ts`: setting names (`installation_name`, `public_address`, `session_idle_minutes`, `invitation_days`, `standard_users_create`; secret `google_maps_key`); defaults equal to `IDLE_LIMIT_MS` / 60,000 and `INVITATION_TTL_MS` / 86,400,000 (imported, not copied) and `false`; bounds (period 15–43,200 minutes; invitation 1–30 days; key 20–200 visible ASCII without spaces); `toMinutes(n, unit)` (null unless `n` is a safe integer above 0), `largestUnit(minutes)`; the server schemas are whole numbers (`z.number().int()`); `normalisePublicAddress(text)` and the loose and strict address rules (D-4; spec 2 uses them); the read's reply schema; value words for `wording.md`'s ‹duration›.
- `server/installation/settingsStore.ts`: creates `installation_settings` and `settings_secrets` if absent (D-1); `read()` (the `settings` row's name and address, every value or its default, the three versions, each secret as `null` or `{ last4, savedAt, savedByName }`); `idleMinutes()`, `invitationDays()`, `standardUsersCreate()`, synchronous, defaults when no row. Built in the constructor right after the set-up store and before the sign-in store (it reads only its own tables and `settings`).
- Route `settings` (GET `/api/v1/settings`, `administratorOnly`, summary from `wording.md`); operation `settingsRead` through `gatedWithoutProject`, writes nothing, `idempotent` in its handler.
- `shared/activity.ts`: `setting_changed`, `setting_secret_changed` with strict detail schemas (D-11; `public_address`'s `from` and `to` by set-up's loose rule, never the strict one), the eighth group `settings` labelled "Settings", their `describeEntry` words and the Administrative change mark (`viaAdministration`).
- `shared/refusal.ts`: `settings_changed` (409) with `wording.md`'s text.
- Tests first: `tests/settings-rules.test.mjs`, `tests/activity-describe.test.mjs` rows, `server-tests/settings-store.test.ts`; the route-class, declaration and operations-list tests (`route-classes.test.ts`, `signin-declarations.test.ts`, `account-store.test.ts`) gain the route and operation; `browser-tests/activity.spec.mjs`' Kind list (38–41, seven labels) gains Settings, so that file stays green.

**Ask First:** a third table; caching a value.

**Never:** a column added to `settings`; a write in the read; a key or ciphertext in the reply.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Defaults | an installation after set-up, no settings row | read answers set-up's name and address, 1,440 minutes, 7 days, creation off, versions 1, no key | N/A |
| Readers' defaults | same | `idleMinutes()` 1,440, `invitationDays()` 7, `standardUsersCreate()` false | N/A |
| Stored row | a row written directly in the test | read answers its values and versions | N/A |
| Stored secret | a `settings_secrets` row written directly | read answers `last4`, `savedAt`, `savedByName`; nothing else of the row | N/A |
| Standard user | a standard account reads | `administrator_only`, nothing written | administrator_only |
| Signed out | no session | `not_signed_in` | not_signed_in |
| No change of shape (criterion 18 support) | the `settings` table's columns before and after the constructor | unchanged | N/A |
| Units | `toMinutes(1, 'days')`, `largestUnit(90)`, `largestUnit(1440)`, `largestUnit(43200)` | 1,440; 90 minutes; 1 day; 30 days | N/A |
| Not whole | `toMinutes(1.5, 'hours')`, `toMinutes(0, 'minutes')`, `toMinutes(NaN, 'days')`, `toMinutes(1e400, 'days')`; a server period of 90.5 | null each; the server refuses the field | invalid_input |
| Address normalised | ` HTTPS://Survey.Example.test:443/ `; `https://bücher.example`; `https://a.test/path` | `https://survey.example.test`; the punycode origin; not an origin (null) | N/A |
| Bounds | 14, 15, 43,200, 43,201 minutes; 0, 1, 30, 31 days; a 19-, 20-, 200-, 201-character key; a key with a space | accepted exactly at 15, 43,200, 1, 30, 20 and 200 characters | N/A |
| Words | each new kind and variant through `describeEntry` | `wording.md`'s What and Detail; Administrative change mark | N/A |
| Kinds and groups | `ACTIVITY_KINDS`, `ACTIVITY_GROUPS` | 33 kinds, 8 groups, each kind in exactly one; the read's `group` filter accepts `settings` | N/A |

</frozen-after-approval>

## Code Map

- `server/installation/setupStore.ts` 100–129 (`SETTINGS_TABLE`), `Installation.ts` 326–366 (constructor), 978 (`gatedWithoutProject`), `shared/routes.ts` 1054 (`activity`, the pattern), `shared/activity.ts` (kinds, groups, details, `describeEntry` 611), `shared/signin.ts` 48, `shared/invitation.ts` 34.

**Files in scope, added 2026-12-10 (orchestrator, for the lead text of D-11):** `src/admin/activityClient.js` (the `lead` line only) and `browser-tests/activity.spec.mjs`' `LEAD` constant, for Activity's amended lead in `wording.md`.

**Files touched at build time beyond the list (2026-12-10, build session; one entry each, so existing sweeps pass):** `server-tests/activity-secrets.test.ts` (`settings_secrets`' `ciphertext` and `last4` classified secret-bearing and not yet written by its flows, `installation_settings` secret-free, as D-15 classifies them; spec 5 adds the flow and drops the not-written lines), `invitation-routes.test.ts`, `two-step-routes.test.ts`, `invitation-store.test.ts`, `two-step-store.test.ts`, `setup-store.test.ts`, `signin-store.test.ts` (the route or operation sweeps).

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] `shared/settings.ts`; the store and tables; the route, handler and operation; the kinds, group and words; the refusal.

**Acceptance Criteria:**
- Criterion 18: statement in `settingsStore.ts`'s header (no operation on a revision restore path; story 4.2 tests it); "No change of shape".
- Supporting 1, 4: "Defaults" (the read answers set-up's address). Supporting 11: "Words". Supporting 12, 14, 15: "Bounds", "Units".
- Deferred I16 (kinds and group).

**Deliberate breakages:** a default copied as a number instead of imported (a test compares to the constants); the read answering the ciphertext; a kind without a group.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; `npx playwright test --config browser-tests/playwright.config.mjs activity` in each project (the Kind list).

## Done looks like

The matrix passes; the route sweeps list `settings` as administrator only; nothing else changes behaviour.

## Review Triage Log

Review of 2026-12-10, three layers, each a subagent on `opus` at medium effort (Kevin's instruction): Blind Hunter (B, 12 findings), Edge Case Hunter (E, 3), Verification Gap (no gaps).

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1 | `setting_changed` and `setting_secret_changed` take `viaAdministration` as optional, so an entry without it parses and gets no Administrative change mark | medium | `settingChange` and `settingSecretChanged` reuse `z.literal(true).optional()`; `marksOf` marks only on the flag; D-11 says every settings entry is marked, and specs 2, 3 and 5 write them | patch: flag required in both kinds, tests for an entry without it |
| B2, E1 | `setting_changed` accepts `from` equal to `to` | low | True of the schema, but D-2 has the save write no entry when nothing changed (specs 2, 3 test it); a refine on a discriminated union's members adds a guard for a state no writer reaches | rejected (low, unreached, adds a guard); spec 2 and 3 sessions should test the no-op writes no entry |
| B3 | `savedSecretState.savedByName` is `max(200)` with no minimum | low | It equals the log's `ACTIVITY_NAME_MAX`; the value is an account name stored by the save, never empty (`personNameField` is 1–80) | rejected |
| B4 | `installationNameValue` does not trim, unlike set-up's field | low | It is a reply and log schema over a value already normalised when stored (set-up, and spec 2's save with `installationNameField`); a transforming schema in a reply would change what is answered | rejected |
| B5 | The secret kind is fixed to Google Maps | false | D-9 rules one secret, `google_maps_key`, and D-11 gives the detail as `setting: "google_maps_key"` and the words "Google Maps key …"; a later provider's story adds its own | rejected |
| B6, E3 | `installation_settings` has no CHECK on the period, invitation life or versions; `settings_secrets` none on name or `last4` | low | Reachable only by a direct database write: no save exists in spec 1, and specs 2, 3 and 5 validate through the shared schemas before writing; an out-of-bounds row would make the read fail loudly at the reply schema, not silently | rejected (unreached); noted for specs 2, 3, 5 |
| B7 | Untested branches: no `settings` row, an unknown secret name, a secret with no settings row | low | No `settings` row means no administrator exists, so the gate admits nobody; `secretState` selects by name, so other names are never read; "Stored secret" runs with no `installation_settings` row and answers version 1 | rejected |
| B8 | Nothing pins `settings_changed`'s 409 and its `wording.md` text | low | `api.test.ts` checks only that every refusal has a status of 400 or more and some text; the refusal is a deliverable of this spec | patch: assertion in `tests/settings-rules.test.mjs` |
| B9 | `largestUnit` and `durationWords` accept 0, negative or fractional minutes | low | Every caller passes a value bounded by `sessionIdleMinutesField` (the reply schema and the log detail); the page's entry goes through `toMinutes` | rejected |
| B10, E2 | `isLoopbackHost` refuses `localhost.` (trailing dot) | false | D-4 lists the loopback hosts exactly: `localhost`, a name ending `.localhost`, `127.0.0.1`, `[::1]`; `localhost.` is not among them, so refusing it is the ruled behaviour | rejected |
| B11 | The handler rebuilds the reply field by field | false | The same pattern as the `activity` and `accounts` handlers; a group missing from the reply fails the router's strict reply schema loudly, not silently | rejected |
| B12 | The build-time note says "one entry each" and lists files in one parenthesis | low | Cosmetic; its fix edits this build's spec | rejected (edits this spec) |

## Build Record

Built 2026-12-10 by `bmad-build` (BMAD 6.12.4) on branch `claude/story-1-15-build-1-bd9fbb`, from `story/1.15` at `8651e43`. Implementation by a step-03 subagent, review fixes B1 and B8 by the same subagent. Checks in `site-studio/` after the fixes: `npm run typecheck` clean; `npm test` 1,047 passed; `npm run test:server` 83 files, 1,382 tests passed; `npm run build` passed; `browser-tests/activity.spec.mjs` alone, Chromium 39 passed, WebKit iPhone 37 passed and 2 skipped. `sprint-status.yaml` was not changed (Kevin's rule for spec builds).
