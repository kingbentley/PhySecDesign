---
title: "Story 1.15, spec 2: The Installation group"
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

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] The address field; the save; the route, handler and operation.

**Acceptance Criteria:**
- Criterion 4: "New address", "Address rule", "Loopback", "Stored `http:` kept".
- Supporting 2: "Both", "No change". Supporting 3: "Rename". Supporting 11: the entries. Supporting 12: "Name bounds", "Address rule".
- Deferred I3 (in part), I5, I6, I16 (its entries).

**Deliberate breakages:** skipping the version check; writing an entry for an unchanged value; accepting `http:` for any host.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

## Done looks like

The matrix passes; the route sweeps list `settingsInstallation` as administrator only.
