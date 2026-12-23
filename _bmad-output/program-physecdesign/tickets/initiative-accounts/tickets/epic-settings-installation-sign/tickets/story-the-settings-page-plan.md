---
ticket: 6
title: "Story 1.15, spec 6: The Settings page"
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
- [x] Tests first, run failing (in part: the address unit test failed first; the browser file was written after the page).
- [x] The address; the list item; the page, client and styles; the browser file.

**Acceptance Criteria:**
- Criterion 1: "List". Criterion 2: "Saves on its own", "Nothing changed". Criterion 3: "Name on sign-in". Criterion 12: "Bounds", "Server bounds". Criterion 17: "Notice".
- Supporting 5: "Saves on its own". Supporting 9, 10, 16: "Key". Supporting 11: "Activity".
- Deferred I7 (in part).

**Deliberate breakages:** one Save for all groups; the key left in the field after saving; the bounds sentence missing on a server refusal.

## Verification

`npm run typecheck`, `npm test`, `npm run build`; `npx playwright test --config browser-tests/playwright.config.mjs settings administration admin-projects project-members activity signin` in each project, together, alone on the machine.

## Done looks like

The matrix passes in Chromium and WebKit iPhone, the older Administration files still pass, and axe finds no serious or critical violation.

## Review Triage Log

Review run 2026-12-11 on the diff against `3b9ec0b` (`site-studio/` only, untracked files included): Blind Hunter (B), Edge Case Hunter (E) and Verification Gap (V), each a subagent on `opus` at medium effort. Same-root findings are grouped in the route column.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| V1 / B1 | `settingsClient.js`'s `readOutcome`, `saveOutcome`, `readSettings`, `sendSettingsSave` have no unit test; several kinds (adminOnly, accountChanged, signedOut, field outside group, malformed 2xx, deadline) are reached by no test | medium | No file in `tests/` imports `settingsClient.js`; the mocked browser replies use none of these codes or shapes | patch: `tests/settings-client.test.mjs` |
| V2 / B7 | The session-lost save path and the `refresh` merge re-read have no test | medium | No test in `settings.spec.mjs` ends the session or raises `refresh`; dropping `merge` or `isEntered` passes every test | patch: one browser test |
| B4 / E5 | A focus request whose element is missing stays pending and fires on a later render | low | The layout effect returns without clearing `focusAfter.current` when `element` is null; the fix is a direct correction | patch |
| E1 | Changing only the unit after a period out of bounds leaves the bounds sentence and `aria-invalid` | low | `edit('signIn', 'periodUnit', …)` deletes `errors.periodUnit`, not `errors.periodN`; direct correction | patch |
| B15 / E9 | `afterEach` throws a TypeError when `beforeAll` failed, hiding the real failure | low | `installationAtStart` stays null; a one-line guard | patch |
| B9 (part) | Escape on the remove dialog and Replace key are not exercised | low | No test presses Escape or saves over a saved key; adding them to the key test is direct | patch |
| B9 (rest) | Stale save on Installation and Maps, adminOnly/accountChanged saves, field outside the group untested in the browser | low | One stale path is tested in the browser; the mapping of the others is covered by V1's unit tests | rejected: covered by the V1 patch |
| B2 | A server `invalid_input` on `googleMapsKey` shows the bounds sentence on an emptied field | false | The frozen spec asks for both: the field emptied once a save is sent, success or refusal, and a server `invalid_input` on a field showing its sentence with focus on the field | rejected |
| B3 | A save refused `not_signed_in` leaves no "Not saved" line after the session-ended dialog | low | The entered values stay and no "Saved" line appears; a line after a same-account sign-in would need text `wording.md` does not give; unlikely in everyday use | rejected |
| B5 / E4 | `removeKey()` closes the dialog silently when a Maps save is in flight | false | Remove key opens the dialog only when Maps is not busy, and the modal dialog blocks Save and Reload while open, so the path cannot be reached | rejected |
| B6 | The key test does not search the read and save replies or the Activity page for the key | low | The server's spec-5 tests (`settings-maps.test.ts`, `activity-secrets.test.ts`) check that no reply or log holds the key; the frozen matrix row names the page text, DOM and storage, which this file checks | rejected |
| B8 | No test for a loopback `http:` address; the bounds sentence names only localhost | low | The rule is `shared/settings.ts`' `isStrictPublicAddress`, unit-tested in spec 2; the sentence is frozen wording | rejected |
| B10 | The period's unit select has the same accessible name as the number field | low | Both use the label "Sign out after this long without use"; axe passes; a distinct name needs text not in `wording.md` (Ask First) | patched after Kevin's ruling (2026-12-11, his "proceed using your recommendation"): a hidden name "Unit" read after the label, and the select described by the bounds sentence; recorded in `.memlog.md` |
| B11 | `ids.state` on the key state is unused | low | Harmless id; negligible | rejected |
| B12 | `readSettings` copies `activityClient.js`'s `getJson`; `GROUP_REPLY_KEYS` maps keys to themselves | low | The copy follows every admin client's pattern (story 1.21 consolidates); the identity map is negligible | rejected |
| B13 / E6 | A group Reload is not generation-guarded against a `refresh` merge read | low | Needs a same-account dialog close and a group Reload in flight together; the worst result is a stale refusal with Reload offered; the fix adds guards | rejected |
| B14 | During a removal the submit button reads "Saving…" | false | `wording.md`'s "While saving: Saving…" applies to the group's save, of which a removal is one | rejected |
| B15 (part) | The standard-user test waits on `networkidle` | low | The section never mounts for a standard user (latch), so no read can follow; the wait only adds margin | rejected |
| B16 | The spec file's changes are not in the diff | false | By design: the spec is the claims file, kept out of the diff | rejected |
| E2 | A removal refused `invalid_input` on `googleMapsKey` shows the bounds sentence | false | A removal sends `null`, which the route's schema accepts; the refusal cannot occur | rejected |
| E3 | A key typed in the field is discarded when a removal succeeds | low | Emptying a key from the field is in line with D-14 (the key never kept); no user harm | rejected |
| E7 | A save answered `administrator_only` leaves the forms editable | false | Story 1.10's D-17 latch: a role drop leaves the page as it is; the status reads "Not saved: …" and the session is read, as other sections do | rejected |
| E8 | The `showModal` fallback opens a non-modal dialog where Escape does nothing | low | Both test browsers and every supported browser have `showModal`; the fallback is defensive only | rejected |
