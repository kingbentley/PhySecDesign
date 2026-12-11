---
title: "Story 1.15, spec 6: The Settings page"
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

> Builds to D-4 (the page's comparison), D-9, D-10 (Kevin's), D-12, D-13, D-14, D-18 (Kevin's), D-19. Needs spec 5. Owns criteria 1, 2, 3, 12, 17; supports 5, 9, 10, 11, 16. Changes no server file. **Frozen 2026-12-10 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Administrators have no screen for the settings.

**Approach:** Administration's Settings section at `/administration/settings`, three groups each saving on its own through specs 2, 3 and 5's routes, with `wording.md`'s text.

## Boundaries & Constraints

**Always:**
- `administrationAddress.js`: `SETTINGS_PATH`; `administrationView` answers `{ view: 'settings' }` for it; an address under it is replaced by `/administration/users` as every other unknown address is. `tests/administration-address.test.mjs` gains the cases.
- `AdministrationPage.jsx`: the left-hand list Users, Projects, Settings, Activity; Settings with `aria-current="page"` when shown.
- `src/admin/SettingsPage.jsx` and `settingsClient.js` (the read and the three saves; GET with no input, POST with the app header, outcomes mapped as `activityClient.js` and `usersClient.js` do): loading, failure with Try again, the standard user's text, the session-ended dialog and `account_changed` handled as the other sections; three forms, each with its fields, Save, and a status line (`role="status"`) with `wording.md`'s sentences built from the save's `changes`.
- Each form checks `shared/settings.ts`' bounds before sending; a field out of bounds shows its sentence (`aria-describedby`, `aria-invalid`), focus moves to the first such field, nothing is sent; a server `invalid_input` on a field shows the same sentence.
- Stale save: "Not saved: …" with Reload, which reads the settings again and replaces only that group's fields and version; other groups keep their fields and versions; entered values are kept until then; focus moves to the group's heading after Reload. A save with no answer, or an unknown refusal code: "Not known whether this was saved…" with Reload. A failed Reload shows the read's failure line under the group. Focus moves to the field after a server `invalid_input`.
- The address field: the page's check applies D-4's strict rule only when the normalised value differs from the address it read; a stored `http:` address on a non-loopback host shows `wording.md`'s note.
- The Maps group: the lead, the notice with its icon and label beside the key field (CA-37), the key state, the key field (`type="password"`, `autocomplete="new-password"`), Save key or Replace key, Remove key with its dialog; the field is emptied once a save is sent (success or refusal), keeps its value when the page refuses it before sending, and its value never enters pending input or any browser storage.
- Durations shown by `largestUnit`; the period entered as a number and a unit.
- `browser-tests/settings.spec.mjs`, real actions on the served app; axe on the section in each state named below. Every test that changes a setting puts every setting back through the API in `afterEach`, re-reading the version first (D-19); the file ends by checking the defaults and the set-up name and address are back; it never changes the sign-in servers' settings.

**Ask First:** a field, group or text not in `wording.md`.

**Never:** one Save for the whole page; showing a key after it is sent; a second copy of the bounds.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| List (criterion 1) | an administrator opens Administration | items Users, Projects, Settings, Activity; Settings opens three groups headed Installation, Sign-in, Maps | N/A |
| Saves on its own (criterion 2) | change the period and Save in Sign-in | status "Saved. Session period changed from 1 day to 8 hours."; Installation and Maps fields and statuses unchanged | N/A |
| Nothing changed | Save with no change | "Nothing changed." | N/A |
| Name on sign-in (criterion 3) | rename to a test name; sign out | the sign-in page reads "Sign in to ‹new name›" | N/A |
| Address | a new `https:` address | saved; status names the change | N/A |
| Stored `http:` note | an installation whose stored address is `http:` on a test host name (set through the store in a server-prepared state, or mocked read) | the note under the field; a rename saves | N/A |
| Bounds (criterion 12) | period 10 minutes; invitation 31 days; a 5-character key; an `http:` address on a test host | each field shows its bounds sentence; no request sent (checked by the network log) | N/A |
| Server bounds | a request crafted past the page's check (mocked reply `invalid_input`, field `sessionIdleMinutes`) | the period's bounds sentence | N/A |
| Stale (D-12) | a save answered `settings_changed` (a second session saves first) | "Not saved: these settings were changed by someone else since you opened them." and Reload; Reload shows the other session's values in that group only; an unsaved edit in another group stays, and its save still carries that group's own version | N/A |
| No answer | a save with no answer (mocked) | "Not known whether this was saved…" and Reload; Reload shows the stored state | N/A |
| Unknown refusal | a save answered with an unknown code (mocked) | the no-answer line | N/A |
| Key (criteria 9, 10, 16 support) | save a test key | field emptied; "Saved key ending in ‹last4›, saved by ‹name› on ‹date and time›."; the page text, DOM and browser storage hold no other part of the key; the field is empty on load and has `autocomplete="new-password"` | N/A |
| Remove | Remove key, confirm | "Saved. Google Maps key removed."; "No Google Maps key is saved." | N/A |
| No deployment key | the served app without a deployment key (or a mocked refusal) | "Not saved: ‹story 1.5's message›" | N/A |
| Notice (criterion 17) | the Maps group | the notice beside the key field, with icon and label | N/A |
| Activity (criterion 11 support) | after the saves, Activity filtered to Settings | the entries with `wording.md`'s words and the Administrative change mark | N/A |
| Standard user | a standard user opens `/administration/settings` | story 1.10's standard user's text | N/A |
| Read failed | the read refused or no answer (mocked) | "Settings could not be loaded. …" and Try again | N/A |
| Accessibility | loaded; a bounds error shown; the remove dialog | axe: no serious or critical violation | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/AdministrationPage.jsx` 340–380; `administrationAddress.js`; `ActivityPage.jsx`, `activityClient.js` (a section that reads itself); `UserDetail.jsx`, `usersClient.js` (versioned saves, "not saved:"); `browser-tests/administration.spec.mjs`, `admin-projects.spec.mjs`, `project-members.spec.mjs`, `activity.spec.mjs` (older locators, `brownfield.md`).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] The address; the list item; the page, client and styles; the browser file.

**Acceptance Criteria:**
- Criterion 1: "List". Criterion 2: "Saves on its own", "Nothing changed". Criterion 3: "Name on sign-in". Criterion 12: "Bounds", "Server bounds". Criterion 17: "Notice".
- Supporting 5: "Saves on its own". Supporting 9, 10, 16: "Key". Supporting 11: "Activity".
- Deferred I7 (in part).

**Deliberate breakages:** one Save for all groups; the key left in the field after saving; the bounds sentence missing on a server refusal.

## Verification

`npm run typecheck`, `npm test`, `npm run build`; `npx playwright test --config browser-tests/playwright.config.mjs settings administration admin-projects project-members activity signin` in each project, together, alone on the machine.

## Done looks like

The matrix passes in Chromium and WebKit iPhone, the older Administration files still pass, and axe finds no serious or critical violation.
