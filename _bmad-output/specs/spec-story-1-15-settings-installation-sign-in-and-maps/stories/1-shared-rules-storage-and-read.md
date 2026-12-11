---
title: "Story 1.15, spec 1: Shared rules, storage and the read"
type: 'feature'
created: '2026-12-10'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '15bd21a'
story_key: '1-15-settings-installation-sign-in-and-maps'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-15-settings-installation-sign-in-and-maps/brownfield.md'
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

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] `shared/settings.ts`; the store and tables; the route, handler and operation; the kinds, group and words; the refusal.

**Acceptance Criteria:**
- Criterion 18: statement in `settingsStore.ts`'s header (no operation on a revision restore path; story 4.2 tests it); "No change of shape".
- Supporting 1, 4: "Defaults" (the read answers set-up's address). Supporting 11: "Words". Supporting 12, 14, 15: "Bounds", "Units".
- Deferred I16 (kinds and group).

**Deliberate breakages:** a default copied as a number instead of imported (a test compares to the constants); the read answering the ciphertext; a kind without a group.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; `npx playwright test --config browser-tests/playwright.config.mjs activity` in each project (the Kind list).

## Done looks like

The matrix passes; the route sweeps list `settings` as administrator only; nothing else changes behaviour.
