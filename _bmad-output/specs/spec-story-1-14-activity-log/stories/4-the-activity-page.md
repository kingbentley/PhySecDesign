---
title: "Story 1.14, spec 4: The Activity page"
type: 'feature'
created: '2026-12-09'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/wording.md'
---

> Builds to D-7, D-8 (unknown kinds), D-9, D-10, D-18, D-19. Needs specs 1 to 3b (real entries in its browser tests); it touches no server file. Owns criteria 1 and 9; supports 8, 10 (the filter form) and 13 (the page's text). **Frozen 2026-12-09 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An administrator cannot see the log.

**Approach:** A third Administration section at `/administration/activity` that reads the log through spec 1's route, shows it with `describeEntry`'s text and the marks, filters it and loads older entries.

## Boundaries & Constraints

**Always:**
- `administrationAddress.js`: `ACTIVITY_PATH` and `{ view: 'activity' }`; every other rule unchanged; `tests/administration-address.test.mjs` cases.
- `AdministrationPage.jsx`: the list Users, Projects, Activity, the current one `aria-current="page"`; the Users read runs only where it ran (the Activity section reads people itself for the Person filter, through `readUsers`).
- `src/admin/activityClient.js`: the GET with the applied filters and cursor; outcomes mapped as the other admin clients map theirs (`administrator_only`, `not_signed_in`, `access_changed`, `invalid_input`, `updating`, no answer).
- `src/admin/ActivityPage.jsx` and `activity.css`: `wording.md`'s page; the filter form applies on Apply filters (From as `new Date(y, m, d)` and To as `new Date(y, m, d + 1)` in the viewer's time zone, exclusive, never by adding 24 hours; "To" before "From" stopped on the page); Apply and Clear reset the rows and the cursor; every read carries a sequence number and an answer that is not the latest is dropped; Clear filters empties the form and reads again; 100 entries, then Show older entries with the cursor; each row's Time (D-19, assembled from `formatToParts`), Who, What (with its marks, icon and label) and Detail from `describeEntry`; the Person list from `readUsers`, and when that read fails or is refused, only Everyone with `wording.md`'s line while the table still loads; focus moves to the status line after a read, as the Projects section does; on a phone the table scrolls sideways.
- Browser tests (D-18): `browser-tests/activity.spec.mjs`, both projects; the older files of `brownfield.md` updated and run with it.

**Ask First:** any filter beyond D-9's; showing a count.

**Never:** a second copy of an entry's words outside `shared/activity.ts`; the export (spec 5); a server change.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Open | administrator opens Activity from the list | heading, lead, filters, table; Activity current | N/A |
| Entries (criterion 1) | the administrator signed in, invited a person, changed a role, created a project | rows newest first with Time, Who, What, Detail as `wording.md` | N/A |
| Marks (criterion 9) | a failed sign-in (made through the page from another context) and a role change | Failed and Administrative change marks with icon and label; a sign-in unmarked | N/A |
| Unknown address (criterion 8) | a failed sign-in with an unknown email | Who "Unknown address"; the entered text nowhere on the page | N/A |
| Person | filter to the invited person | only entries by or about them | N/A |
| Kind | Failed sign-ins | only failures | N/A |
| Dates | From today, To today; From tomorrow | today's entries; "No entries match these filters." | N/A |
| To before From | Apply | the page's line; no read | N/A |
| Clear | Clear filters | all entries again | N/A |
| Older (mocked) | first page with `next`; second page | 100 rows, then 200; the button goes when `next` is null | N/A |
| Read failed (mocked) | no answer; then Try again | the failure line, then the table | N/A |
| Bad filter (mocked) | `invalid_input` | its line | N/A |
| Standard user | a standard user opens the address | story 1.10's administrator-only text; no read of the log answered | `administrator_only` |
| Empty (mocked) | no entries | "Nothing has been recorded yet." | N/A |
| Stale answer (mocked) | Apply while the first read is slow, then the slow answer arrives | the table shows the second read's rows only | N/A |
| People unavailable (mocked) | the Users read fails | Person offers only Everyone with its line; the table loads | N/A |
| Unknown kind (mocked) | an entry of kind `unknown` | "Unknown entry" and its detail; the rest of the page intact | N/A |
| Daylight saving (unit) | From and To on a 23-hour and a 25-hour day in a fixed time zone | instants at local midnights | N/A |
| Time text (unit) | a time formatted in Chromium's and WebKit's parts | "9 December 2026, 14:03:22" in both | N/A |
| Accessibility | entries, filters | axe: no serious or critical violation | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/AdministrationPage.jsx` 340–390 (list and sections), `ProjectsAdmin.jsx` (a section reading itself), `usersClient.js` `readUsers`, `administrationAddress.js`, `postJson.js`; `src/admin/administration.css`.
- Tests: new `browser-tests/activity.spec.mjs`, `tests/activity-page-rules.test.mjs` (dates and time text); existing `administration.spec.mjs` (line 190's list of items becomes three), `admin-projects.spec.mjs`, `project-members.spec.mjs`, `tests/administration-address.test.mjs`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] The address and list; the client; the page; the browser tests.

**Acceptance Criteria:**
- Criterion 1: → "Open", "Entries". Criterion 9: → "Marks".
- Supporting 8: → "Unknown address". 10: → "Person", "Kind", "Dates", "Clear". 13: → "Standard user".

**Deliberate breakages:** reading the date fields as UTC; showing names from today's Users read instead of the entry's; dropping the label from a mark; loading older entries without the cursor.

## Verification

No server change, so `npm run test:server` is not needed: `npm run typecheck`, `npm test`, `npm run build`; `npx playwright test --config browser-tests/playwright.config.mjs activity administration admin-projects project-members` in each project, alone on the machine.

## Done looks like

The matrix passes in Chromium and WebKit iPhone; the older Administration files pass.
