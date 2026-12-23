---
ticket: 4
title: "Story 1.14, spec 4: The Activity page"
type: 'feature'
created: '2026-12-09'
status: 'done'
route: 'dispatch'
baseline_revision: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md'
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
- [x] Tests first, run failing.
- [x] The address and list; the client; the page; the browser tests.

**Acceptance Criteria:**
- Criterion 1: → "Open", "Entries". Criterion 9: → "Marks".
- Supporting 8: → "Unknown address". 10: → "Person", "Kind", "Dates", "Clear". 13: → "Standard user".

**Deliberate breakages:** reading the date fields as UTC; showing names from today's Users read instead of the entry's; dropping the label from a mark; loading older entries without the cursor.

## Verification

No server change, so `npm run test:server` is not needed: `npm run typecheck`, `npm test`, `npm run build`; `npx playwright test --config browser-tests/playwright.config.mjs activity administration admin-projects project-members` in each project, alone on the machine.

## Done looks like

The matrix passes in Chromium and WebKit iPhone; the older Administration files pass.

## Build Record

Built 2026-12-09 and 2026-12-10 with `bmad-build` on branch `claude/story-1-14-build-4-2d3850` (cut from `story/1.14` at `36a1c3f`, spec 3c merged). Implementation by a subagent on `opus` (the session's model), re-engaged for the review's patches; the three review layers on `opus` at medium effort (Kevin's instruction). The sprint-status sync was skipped: SPEC.md forbids a spec build to change `sprint-status.yaml`. `baseline_commit` (`f51009d`) predates the spec's own commits, so the reviewed diff was taken against `36a1c3f` and holds `site-studio/` only. Beside the workflow's handoff, the dispatch carried the orchestrator's binding constraints (no server or shared change, tests first, browser runs one file and one project at a time with output outside the repository, no commit).

- **What was built** (all under `site-studio/`): `ACTIVITY_PATH` and `{ view: 'activity' }` in `administrationAddress.js`; the list Users, Projects, Activity in `AdministrationPage.jsx` (`aria-current="page"` on the current one; the page's own Users read unchanged); new `activityClient.js` (the GET with filters, cursor and `limit=100`, outcomes mapped as the other admin clients map theirs, the page's words from `wording.md`); new `activityRules.js`, a module the spec's file list does not name, holding the pure date and time rules so they can be unit-tested (From and To by `setFullYear` on a local midnight, To as day + 1; time text from `formatToParts`); new `ActivityPage.jsx` and `activity.css`. Every word of an entry comes from `describeEntry`, `marksOf` and `ACTIVITY_MARK_LABELS`; the Kind choices from `ACTIVITY_GROUPS`. `test-addresses.mjs` gives `activity.spec.mjs` address number 11. Nothing under `server/` or `shared/` changed; no sweep allowance was needed.
- **Tests first.** Both unit files failed (`ERR_MODULE_NOT_FOUND`, missing `ACTIVITY_PATH`) and the Open and Empty browser tests timed out on the heading before any page code existed.
- **Matrix rows and their tests.** Browser (`activity.spec.mjs`, each named after its row): Open; Entries (criterion 1); Marks (criterion 9); Unknown address (criterion 8); Person; Kind; Dates; To before From; Clear; Older (mocked); Read failed (mocked); Bad filter (mocked); Standard user; Empty (mocked); Stale answer (mocked); People unavailable (mocked); Unknown kind (mocked); Accessibility (axe). Unit (`tests/activity-page-rules.test.mjs`): Daylight saving (New York 8 March and 1 November 2026, London 29 March and 25 October 2026, `TZ` set and checked); Time text (Chromium's and WebKit's parts give "9 December 2026, 14:03:22"). Added at review: Older failed, People capped, Signed out then the dialog closes, Demoted Try again, Promoted before a stale refusal, Promoted before a refusal refused again; focus assertions; the phone region scroll; the client's outcomes and transport.
- **Focus after a read.** To the status line when it holds a line; when rows load it is empty, so to the table's region, named by its caption; after older entries, to Show older entries while more remain, else the region; after older entries fail, to their Try again. The spec does not say where focus goes when the status line is empty; this is the builder's reading.
- **Deliberate breakages.** Each planted by this session, run, then restored with checksums compared, before and again after the review's patches: dates read as UTC (unit: 4 then 6 tests failed); names from today's Users read instead of the entry's (Person failed: the role change's detail showed the new name); the label dropped from a mark (Marks failed); older entries loaded without the cursor (Older (mocked) failed: row 200 held entry 100).
- **Checks after the review's patches** (in `site-studio/`, one at a time, after `npm ci`): `npm run typecheck` passed; `npm test` 907 of 907; `npm run build` passed with the usual chunk-size warning; `activity administration admin-projects project-members` 101 of 101 in `chromium` (24, 13, 24, 41) and 101 of 101 in `webkit-iphone`, no retries, nothing flaky; `npm run test:server` 1,349 of 1,349 in 80 files (not required by the spec; run to confirm nothing server-side moved).

## Review Triage Log

Layers: Blind Hunter (B, 13 findings), Edge Case Hunter (E, 3), Verification Gap (V, 4 gaps and 2 others), each on `opus` at medium effort (Kevin's instruction). None was skipped. Nothing was deferred, so `deferred-work.md` is unchanged.

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| V-other1 | Verification Gap | The promotion effect lacked ProjectsAdmin's stale-refusal fix: a promotion seen while a standard user's read is out, then answered `administrator_only`, left the standard user's text until a reload | medium | `ProjectsAdmin.jsx` keeps `promotedUnseen` (pull request 24, review round 1); the page reacted only to a rise while already showing `adminOnly` | patch: `promotedUnseen` copied; browser tests "Promoted before a stale refusal" and "Promoted before a refusal, refused again (mocked)" |
| B7, E1 | Blind, Edge | A focus request whose element is not drawn (after an `adminOnly` answer) stayed pending and fired on a later render | low | the layout effect returned without clearing `focusAfter` when no element was found | patch: the request is cleared whenever the effect runs |
| V1, B8 | Verification Gap, Blind | No test ran the page's session-lost, administrator-only and `refresh` branches | gap | pre-verified; no test sent `not_signed_in` or raised `refresh` | patch: "Signed out, then the dialog closes" (real sign out everywhere; re-read carries the applied filters) and "Demoted, Try again" |
| V2, B8 | Verification Gap, Blind | A failed Show older entries read was never tested | gap | pre-verified | patch: "Older failed (mocked)" (rows stay, line, focus on Try again, Try again appends) |
| V3, B8 | Verification Gap, Blind | Focus after a successful read was never asserted | gap | pre-verified | patch: `toBeFocused` on the table region after Clear and Try again, on Show older entries while more remain, on the region when `next` is null |
| V4, B4, B8 | Verification Gap, Blind | The 2,000-people line was untested and not in the Person field's accessible description | low | no `id`, not in `aria-describedby` | patch: id and `aria-describedby`; "People capped (mocked)" test. V4's filed disposition was defer; patched instead because the fix was one line and a mocked test |
| B4 (second part) | Blind | "2,000" hard-coded rather than taken from the server's cap | false | the sentence is frozen text in `wording.md`; the page may not compose it | reject |
| E2 | Edge | Years 0000 to 0099 read as 19xx by `new Date(y, m, d)`, so a chosen date was dropped | low | `fieldDate` rejected them as not real dates | patch: `setFullYear` on a local midnight; unit cases. Five-digit years: rejected, as showing them needs text `wording.md` lacks and date fields rarely give them |
| B11 | Blind | The Person test did not check which person was sent | low | it asserted only a truthy `person` | patch: equals the account's id from the accounts answer |
| B10 | Blind | The phone layout was untested | low | the Open test runs in `webkit-iphone` and checked the page does not scroll sideways, but not that the table's region does | patch: on a narrow viewport the region's `scrollWidth` exceeds its `clientWidth` |
| B2 | Blind | No unit test for the `refused` branch or the client's transport | low | the injectable `fetcher`, `loadRules` and `timeoutMs` were unused by tests | patch: cases modelled on `users-client.test.mjs` |
| B12 | Blind | Stale `signIn` JSDoc in the browser file; `administrationView` JSDoc wrapped mid-phrase | low | as described | patch |
| B1, E3, V-other2 | all | A known refusal other than the mapped ones shows the generic failure line, not its own message | low | real, but `wording.md` gives the read only its failure line ("anything missing is raised, not invented"), and `ProjectsAdmin.jsx` does the same | reject: kept consistent with the Projects section and the frozen wording |
| B3 | Blind | `getJson` copied a third time | low | the house pattern (`projectsAdminClient.js` copies `usersClient.js`'s); moving it touches files outside this spec | reject |
| B5 | Blind | The Person list does not re-read after a failure until a reload | low | the spec's rule (only Everyone with the line, the table still loads) is met; a reload recovers | reject |
| B6 | Blind | Focus stays on Apply filters on "To" before "From"; the line stays until the next Apply | low | the line is `role="alert"` and To is `aria-invalid` and described by it, so it is announced | reject |
| B9 | Blind | The viewer's time zone is not varied in a browser test; the Dates test could fail across midnight | low | the rules are unit-tested in fixed zones (New York, London) and the page calls them; a run across midnight is rare | reject |
| B13 | Blind | The viewer's-zone formatter is cached, so a zone change mid-session could make Time cells and date limits disagree | low | needs the device's zone to change while the page is open | reject |
