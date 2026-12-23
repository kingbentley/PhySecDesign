---
ticket: 2
title: "Story 1.15, spec 2: The Installation group"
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

> Builds to D-2 (Kevin's), D-3, D-4 (Kevin's), D-11, D-12, D-13, D-19. Needs spec 1. Owns criterion 4; supports 2, 3, 11, 12. **Frozen 2026-12-10 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The name and public address are fixed at set-up.

**Approach:** One administrator-only save for the Installation group: version check, the name and address rules, the `settings` row updated, one entry per changed value, all in the gate's step.

## Boundaries & Constraints

**Always:**
- Route `settingsInstallation` (POST `/api/v1/settings/installation`, `administratorOnly`, `bindsAccount`, `countsAsUse: true`); input `{ accountId, version, installationName, publicAddress }`; reply the group as stored, its new version and `changes` (setting, from, to) for the page's status line.
- The route's `publicAddress` is spec 1's loose rule after `normalisePublicAddress` (an origin, `http:` or `https:`), so the router never refuses the stored address. In the save's step, after the version check and only when the normalised value differs from the stored one, the strict rule (D-4: `https:`, or `http:` for `localhost`, `*.localhost`, `127.0.0.1`, `[::1]`) refuses `invalid_input` on `publicAddress`.
- `SettingsStore.saveInstallation(input, actor, decideAt)` inside `gatedWithoutProject`, checking in D-2's order: a version other than the stored one → `settings_changed`, nothing written; then the strict address rule; then no change (compared on the parsed name and the normalised address) → answer `changes: []`, no version raise, no entry; otherwise `UPDATE settings`, raise `installation_version` (writing the `installation_settings` row with defaults if absent), and one `setting_changed` entry per changed value through `activityLog.append` at `decideAt`, `viaAdministration`.
- Tests first: `server-tests/settings-installation.test.ts` (store and route); the route-class, declaration and operations-list tests (`route-classes.test.ts`, `signin-declarations.test.ts`, `account-store.test.ts`).

**Ask First:** checking that an address is reachable.

**Never:** a path in a stored address; a request header used to build links; any change to the cookie identifier.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Rename (criterion 3 support) | a new name, version 1 | stored; version 2; one entry "Installation name: from ‹old› to ‹new›."; the session read answers the new name | N/A |
| New address (criterion 4) | `https://survey.example.test` | stored; an invitation issued afterwards answers it as `publicAddress` | N/A |
| Both | name and address | two entries, one change list of two | N/A |
| No change | the stored values, version 1 | `changes: []`, version 1, no entry | N/A |
| No change, padded or other form | ` ‹stored name› `; the stored address with a trailing `/` or in upper case | `changes: []`, no entry | N/A |
| Stale and no change | the stored values on an old version | refused | settings_changed |
| Address forms | `https://survey.example.test/`, `HTTPS://Survey.Example.test`, `https://survey.example.test:443`, an international host name | each stored as its origin (punycode for the last) | N/A |
| Stale | version 1 after another save | refused, nothing written, no entry | settings_changed |
| Name bounds | empty after trimming; 81 characters | refused, field `installationName` | invalid_input |
| Address rule | `http://survey.example.test`; `https://a.test/path`; `https://user@a.test`; `ftp://a.test` | refused, field `publicAddress`, value not in the reply | invalid_input |
| Loopback | `http://localhost:8787`; `http://127.0.0.1:8787` | accepted | N/A |
| Stored `http:` kept | set-up recorded `http://survey.example.test`; a rename sends it back unchanged, through the route | accepted, address unchanged, one entry (the name) | N/A |
| Stored `http:` corrected | that address changed to `https://survey.example.test` | accepted; one entry whose `from` is the `http:` address | N/A |
| Cookie identifier (Deferred I6) | a live session; the address changed | the identifier and the session unchanged; the session read still signed in | N/A |
| Standard user | a standard account saves | refused, nothing written | administrator_only |
| Other account's page | `accountId` of another account | refused | account_changed |

</frozen-after-approval>

## Code Map

- `setupStore.ts` 170 (`publicAddressField`), 453 (the set-up write); `invitationStore.ts` 277, 378; `resetLinkStore.ts` 188, 205; `handlers.ts` 471, 644–659; `Installation.ts` 978; story 1.3's identifier in `signInStore.ts` (`signin_identity`).

**Files in scope, added 2026-12-10 (orchestrator, from build 1's notes):**
- The sweeps that enumerate every route, operation or table and fail on a new one, for one entry each per new route or operation (`settingsInstallation`) and nothing else in them: `server-tests/activity-secrets.test.ts`, `invitation-routes.test.ts`, `two-step-routes.test.ts`, `invitation-store.test.ts`, `two-step-store.test.ts`, `setup-store.test.ts`, `signin-store.test.ts`; besides the three named above (`route-classes.test.ts`, `signin-declarations.test.ts`, `account-store.test.ts`).
- `server/installation/setupStore.ts`, for one change only: set-up's `publicAddressField` duplicates `shared/settings.ts`' loose rule (`isLoosePublicAddress`, `publicAddressValue`); point it at the shared rule with no change in what set-up accepts or records (set-up's existing tests pass unchanged). If that would change set-up's behaviour in any case, leave it and report the case.
- For the name input use set-up's `installationNameField` (`shared/setup.ts`: trims and applies NFC); `settingsVersionField` and `publicAddressInputField` are in `shared/settings.ts` (spec 1). `SettingsStore.row()` answers the defaults with no row: the first save inserts the row with the other groups' defaults and raises only `installation_version`. Spec 1's B2 note: test that a no-op writes no entry and raises no version.

**Files touched at build time beyond the list (2026-12-10, build session):** `server-tests/settings-store.test.ts` (spec 1's file), one line: its "No change of shape" test constructs `SettingsStore` directly, and the store now takes the activity log as its second argument. `server-tests/activity-secrets.test.ts` needed no entry: it enumerates tables, and this spec adds none.

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] The address field; the save; the route, handler and operation.

**Acceptance Criteria:**
- Criterion 4: "New address", "Address rule", "Loopback", "Stored `http:` kept".
- Supporting 2: "Both", "No change". Supporting 3: "Rename". Supporting 11: the entries. Supporting 12: "Name bounds", "Address rule".
- Deferred I3 (in part), I5, I6, I16 (its entries).

**Deliberate breakages:** skipping the version check; writing an entry for an unchanged value; accepting `http:` for any host.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; the route sweeps list `settingsInstallation` as administrator only.

## Review Triage Log

Review of 2026-12-10 against `97d4775` (the story branch where this build started; the frontmatter's `15bd21a` would include spec 1's reviewed code), three layers, each a subagent on `opus` at medium effort (Kevin's instruction): Blind Hunter (B, 12 findings), Edge Case Hunter (E, 1), Verification Gap (no gaps).

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1 | A stale page sending an address the loose rule refuses gets `invalid_input`, not `settings_changed` | false | D-4 rules the route's input as the loose rule after normalising, and D-2 orders only "the group's rules beyond the route schema" after the version; the refusal is the ruled behaviour | rejected |
| B2 | `*.localhost`, `[::1]` and near misses (`127.0.0.2`) untested | low | `tests/settings-rules.test.mjs` 219–223 (spec 1) tests `http://app.localhost`, `http://[::1]:8080` and `127.0.0.2` on the same `isStrictPublicAddress`/`isLoopbackHost` the save calls; the "accepting `http:` for any host" breakage fails three tests here | rejected (covered) |
| B3 | No test that a reset link issued after the change uses the new address | low | The matrix names invitations only; `resetLinkStore.ts` reads the same `settings.public_address` on each request, as `invitationStore.ts` does | rejected |
| B4 | The no-change tests check only `setting_changed` entries, so an entry of another kind would pass | low | True of the two "No change" tests; a direct assertion on the whole log's length closes it | patch: whole-log length compared |
| B5 | NFC never tested in the no-op comparison | low | The name is set-up's `installationNameField`, whose NFC is tested in `setup-routes.test.ts` 318–328; the save compares the parsed value by equality | rejected (covered) |
| B6 | Name bounds tested with ASCII only | low | Set-up's field; `setup-rules.test.ts` 85–86 counts characters outside the BMP | rejected (covered) |
| B7 | A version above the stored one is untested | low | The check is `!==`, so it is refused, but no test pins it | patch: test added |
| B8 | The reply's `changes` accepts settings this route never changes | low | A reply schema over values the store builds; no caller can make the store answer another setting | rejected (adds a narrower union for an unreached state) |
| B9 | A kept `http:` address is not flagged in the reply | false | D-4 and `wording.md` put the mark on the page, which applies the same comparison with the shared `isStrictPublicAddress` (spec 6) | rejected |
| B10 | The `settings` route is not read back after a save | low | The route answers `SettingsStore.read()`, which the "First save" test reads; the rename test reads the session route | rejected |
| B11 | The raw address input has no `.max` before trimming | low | `normalisePublicAddress` refuses a trimmed text over 2,048 characters and its pattern is linear; the router bounds the body | rejected |
| B12 | `activity-secrets.test.ts` untouched; the spec file not in the reviewed diff; no "built" lines in `deferred-work.md` | false | That test enumerates tables and this spec adds none (noted above); the spec's changes are build notes; the deferred lines were written at the freeze, and spec 1 added none either | rejected |
| E1 | `installation_version` at `Number.MAX_SAFE_INTEGER` would overflow the version schema | low | Unreachable: one raise per changing save | rejected |

## Build Record

Built 2026-12-10 by `bmad-build` (BMAD 6.12.4) on branch `claude/story-1-15-build-2-375cf5`, from `story/1.15` at `97d4775`. Implementation by a step-03 subagent (Opus 5.5), review patches B4 and B7 by the same subagent. Set-up's `publicAddressField` now is `shared/settings.ts`' `publicAddressValue`: the same rule (at most 2,048 characters, an `http:` or `https:` origin equal to the text), set-up's tests unchanged and passing. Checks in `site-studio/` after the patches: `npm run typecheck` clean; `npm test` 1,047 passed; `npm run test:server` 84 files, 1,406 tests passed; `npm run build` passed. No browser file is affected (no page change), so none was run. Deliberate breakages each fail the new file (version check skipped: 3; an entry for an unchanged value: 5; `http:` for any host: 3). `sprint-status.yaml` was not changed (Kevin's rule for spec builds).
