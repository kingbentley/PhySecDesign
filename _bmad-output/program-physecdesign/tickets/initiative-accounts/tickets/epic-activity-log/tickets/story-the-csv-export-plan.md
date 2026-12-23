---
ticket: 5
title: "Story 1.14, spec 5: The CSV export"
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
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/brownfield.md'
---

> Builds to D-11, D-16 (export), D-19. Needs spec 4. Owns criteria 10, 15 and 16; supports 17. It changes no server file; it adds one server test. Kevin's decision built here: D-11. **Frozen 2026-12-09 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The filtered log cannot leave the page.

**Approach:** Export CSV pages through spec 1's route with the applied filters, 500 entries a request, builds the file in the browser with `describeEntry`'s text and the formula guard, and saves it.

## Boundaries & Constraints

**Always:**
- `src/admin/activityExport.js` (no imports beyond `shared/activity.ts`, so `tests/` loads it): `csvCell(text)` (D-11's guard, then RFC 4180 quoting), `csvRow`, `csvFile(entries)` (byte-order mark, header row of `wording.md`, CRLF; times ISO 8601 UTC with seconds), and `exportActivity(filters, readPage, onProgress, signal)` (cursor after cursor until `next` is null; stops on the first refusal or on `signal`).
- The page: Export CSV beside the filters, taking a copy of the filters applied when it starts; disabled while an export runs; Cancel, and leaving the section, abort the running request (the signal passed to `fetch`); an abort reads as cancelled, never as failed; the status lines of `wording.md`; Cancel aborts; the file saved through an object URL and a temporary link, `activity-log-‹YYYY-MM-DD›.csv` in the viewer's date; nothing saved on failure or cancel.
- Unit tests in `tests/activity-export.test.mjs`; browser download test in `activity.spec.mjs`.

**Ask First:** a streamed or server-built export; other columns.

**Never:** a second copy of the entry words; reading without the applied filters; saving a partial file.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Guard (criterion 15) | cells beginning `=`, `+`, `-`, `@`, tab, CR; `a=b` | first six prefixed `'`; `a=b` unchanged | N/A |
| Quoting | a comma, a quote, a line break | quoted, quotes doubled | N/A |
| Guard then quote | `=1,2` | `"'=1,2"` | N/A |
| File | two entries | byte-order mark, header, two rows, CRLF | N/A |
| Old entry (criterion 16) | an entry dated five years back | exported with its UTC time | N/A |
| Paging | a reader answering 500, 500, 37 entries | 1,037 rows; three reads with the cursor; progress 500, 1000, 1037 | N/A |
| Filters (criterion 10) | applied person and kind | every read carries them | N/A |
| Failure | the second read refused | stops; nothing saved; the message | N/A |
| Cancel | aborted after one read | stops; "Export cancelled. Nothing was saved." | N/A |
| Snapshot | Apply pressed during an export | every read carries the filters of the start | N/A |
| Abort | Cancel during a read | the request aborted; "Export cancelled. Nothing was saved." | N/A |
| Old entry through the route (criterion 16) | spec 1's dated entry in the object; `exportActivity` with a reader calling the real route (`server-tests/activity-export-route.test.ts`) | the file holds it with its UTC time | N/A |
| Download (browser) | real entries; an account renamed to begin with `=` | the file's rows match the table's; that cell begins `'=` | N/A |
| Filtered download (browser) | Kind = Failed sign-ins | only failures in the file | N/A |
| Accessibility | an export running (mocked slow read) | axe: no serious or critical violation | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/ActivityPage.jsx`, `activityClient.js` (spec 4); `shared/activity.ts` `describeEntry`, `marksOf`; downloads in `browser-tests/account.spec.mjs` (`waitForEvent('download')`).
- Tests: new `tests/activity-export.test.mjs`, `server-tests/activity-export-route.test.ts`; `browser-tests/activity.spec.mjs` (spec 4's file, gains the export rows).

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] The builder; the paging; the button and status; the browser rows.

**Acceptance Criteria:**
- Criterion 10: → "Filters", "Filtered download" (filters: spec 4). Criterion 15: → "Guard", "Guard then quote", "Download". Criterion 16: → "Old entry", "Old entry through the route" (listed: spec 1).
- Supporting 17: → "Paging".

**Deliberate breakages:** quoting before guarding; dropping the byte-order mark; ignoring `next`; saving after a failure.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server` (for its one route test), `npm run build`; `npx playwright test --config browser-tests/playwright.config.mjs activity` in each project.

## Done looks like

The matrix passes, in Chromium and WebKit iPhone for the browser rows.

## Build Record

Built 2026-12-10 with `bmad-build` on branch `claude/story-1-14-build-5-c1a1bc` (cut from `story/1.14` at `d5ae2f6`, builds 1 to 4 merged). Implemented directly in this session rather than by an implementation subagent: the orchestrator's brief asked this session to write the tests first, run the breakages and report, and Kevin's standing rule keeps each spec's build in its own session. The three review layers ran on `opus` at medium effort (Kevin's instruction). The sprint-status sync was skipped: the brief and SPEC.md forbid a spec build to change `sprint-status.yaml`. `baseline_commit` (`f51009d`) predates the story's own commits, so the reviewed diff was taken against `d5ae2f6` and holds `site-studio/` only.

- **What was built** (all under `site-studio/`): new `src/admin/activityExport.js` (`csvCell`, `csvRow`, `csvFile`, `exportFileName`, `exportActivity`, `ACTIVITY_CSV_HEADER`, `ACTIVITY_EXPORT_PAGE_SIZE`), importing only `shared/activity.ts`; `activityClient.js` gains `limit` and `signal` on `readActivity` (the signal aborts the request and answers at once), the export's words and `exportingText`, `exportedText`, `exportFailedText`; `ActivityPage.jsx` gains Export CSV, Cancel and the export's status line under the filters; `activity.css` styles them. Nothing under `server/` or `shared/` changed.
- **Tests first.** `tests/activity-export.test.mjs` ran against a stub module: 22 of 23 failed ("not built", or `exportFailedText` missing; the 23rd checks only that its fixture entries are valid read answers). `server-tests/activity-export-route.test.ts` failed against the same stub ("not built").
- **Choices where the spec was silent.** `exportActivity` passes `{ limit: 500, signal }` to the reader, so the page hands it `readActivity` itself; a `next` that repeats the cursor, or a page with no entries but a `next`, stops the export as failed; a failed read's message is the refusal's own, `invalid_input` gives the page's refused-filter line, and anything the page shows as its failure line (a 5xx, `updating`, a changed account, no answer) gives the no-answer sentence; counts are written with `en-GB` grouping ("1,037"), as wording.md writes "2,000"; focus moves to Cancel as the export starts and back to Export CSV when it ends while focus was on Cancel; a refused export read is handled as the table's read handles it (the session-ended dialog for a lost session, the standard user's text and the session read for `administrator_only`); the standard user's text replacing the section aborts a running export, as leaving the section does.
- **Deliberate breakages** (each planted, run, then restored, checksum compared): quoting before guarding (unit: Guard and Guard then quote failed); dropping the byte-order mark (unit: File and Paging failed); ignoring `next` (unit: Paging, Filters, Snapshot, Failure failed); saving after a failure, in `exportActivity` (unit: Failure failed) and in the page (browser: Failure (mocked) failed, one download).

## Review Triage Log

Layers: Blind Hunter (B, 13 findings), Edge Case Hunter (E, 6), Verification Gap (V, 1 gap), each on `opus` at medium effort (Kevin's instruction). None was skipped. Nothing was deferred, so `deferred-work.md` is unchanged.

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| B2, E1 | Blind, Edge | An export read refused `administrator_only` left the section, its rows and Export CSV in place | medium | the table's read sets `adminOnly` for the same refusal; the export only read the session | patch: the export sets `adminOnly` too; browser test "Refused export, demoted" |
| V1, B9 | Verification Gap, Blind | The page's handling of a refused export read (session-ended dialog, session read) was untested, and `exportFailedText` was never tested with the session read's line or a changed account | medium | no browser test answered an export read with a refusal; the unit test called `exportFailedText` with one argument only | patch: browser tests "Refused export, signed out" and "Refused export, demoted"; unit assertions added |
| E3 | Edge | While a lost session was read, the status stayed `running`, so Cancel showed and did nothing | low | `exportRun` was cleared before the `sessionLostNow` await, with the state still `running` | patch: the failed status is set before the await, and replaced by the session read's line if it gives one |
| B6, B13 | Blind | No test paged through the real route, and the route test's row check failed as a bare `undefined` | low | only mocked readers paged; `rows.find(...)` repeated the expected value | patch: route test "Paging through the route" (1,001 entries, three reads of 500, each entry once); `toContain` used |
| B1 | Blind | The spec file's change is not in the reviewed diff | false | the diff is deliberately `site-studio/` only; the spec file's change is its status and this record | rejected |
| B3 | Blind | Export CSV stays enabled when the applied filters were refused | low | the export then stops with "The filters could not be used. Clear them and try again.", which says what to do | rejected: low, and the fix adds a state rule |
| B4 | Blind | The export's last status stays after a later Apply | low | the line reports the last export truthfully ("Exported 3 entries.") and sits with Export CSV, not the table | rejected: low |
| B5 | Blind | "1 entries" for a count of one | low | wording.md gives only "‹n› entries"; a builder adds no text | rejected here; raised for the wording owner |
| B7, E4 | Blind, Edge | A cursor cycle longer than one step would loop | false | spec 1's cursor is `‹at›.‹id›` of the last entry and each answer reads only older entries, so the route cannot cycle | rejected |
| B8, E5 | Blind, Edge | No cap on the export's memory | false | accepted limit 15 (D-11): the browser holds the whole filtered file | rejected |
| B10 | Blind | "Nothing was saved" is checked after a fixed one-second wait | low | the page decides to save before it sets the status the tests wait for, so a save would already have begun | rejected: low |
| B11 | Blind | The object URL is revoked after a fixed second | maybe-false | the download starts on the synchronous `click()`; the same one-second revoke is used by `TwoStepSetup.jsx` | rejected: low if real |
| B12 | Blind | Progress updates a live status region after each read; the empty export status has no hidden rule | low | polite announcements every 500 entries; an empty block takes no visible space | rejected: low |
| E2 | Edge | A section replaced mid-export and restored by a promotion shows "Export cancelled. Nothing was saved." | low | the export was stopped and nothing was saved, so the line is true | rejected: low |
| E6 | Edge | The Account cells omit a failure entry's count of other accounts | false | wording.md's Account cells are "the named accounts' names, or emails"; the Detail cell carries "and ‹n› other accounts" | rejected |
