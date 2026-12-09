---
title: "Story 1.14, spec 5: The CSV export"
type: 'feature'
created: '2026-12-09'
status: 'proposed'
route: 'dispatch'
baseline_commit: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/wording.md'
---

> Builds to D-11, D-16 (export), D-19. Needs spec 4. Owns criteria 10, 15 and 16; supports 17. Kevin's decision built here: D-11. **Proposed: awaiting rulings; build only after the freeze.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The filtered log cannot leave the page.

**Approach:** Export CSV pages through spec 1's route with the applied filters, 500 entries a request, builds the file in the browser with `describeEntry`'s text and the formula guard, and saves it.

## Boundaries & Constraints

**Always:**
- `src/admin/activityExport.js` (no imports beyond `shared/activity.ts`, so `tests/` loads it): `csvCell(text)` (D-11's guard, then RFC 4180 quoting), `csvRow`, `csvFile(entries)` (byte-order mark, header row of `wording.md`, CRLF; times ISO 8601 UTC with seconds), and `exportActivity(filters, readPage, onProgress, signal)` (cursor after cursor until `next` is null; stops on the first refusal or on `signal`).
- The page: Export CSV beside the filters, using the filters last applied; the status lines of `wording.md`; Cancel aborts; the file saved through an object URL and a temporary link, `activity-log-‹YYYY-MM-DD›.csv` in the viewer's date; nothing saved on failure or cancel.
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
| Download (browser) | real entries; an account renamed to begin with `=` | the file's rows match the table's; that cell begins `'=` | N/A |
| Filtered download (browser) | Kind = Failed sign-ins | only failures in the file | N/A |
| Accessibility | an export running (mocked slow read) | axe: no serious or critical violation | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/ActivityPage.jsx`, `activityClient.js` (spec 4); `shared/activity.ts` `describeEntry`, `marksOf`; downloads in `browser-tests/account.spec.mjs` (`waitForEvent('download')`).
- Tests: new `tests/activity-export.test.mjs`; `browser-tests/activity.spec.mjs` (spec 4's file, gains the export rows).

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] The builder; the paging; the button and status; the browser rows.

**Acceptance Criteria:**
- Criterion 10: → "Filters", "Filtered download" (filters: spec 4). Criterion 15: → "Guard", "Guard then quote", "Download". Criterion 16: → "Old entry" (listed: spec 1).
- Supporting 17: → "Paging".

**Deliberate breakages:** quoting before guarding; dropping the byte-order mark; ignoring `next`; saving after a failure.

## Verification

`npm run typecheck`, `npm test`, `npm run build`; `npx playwright test --config browser-tests/playwright.config.mjs activity` in each project.

## Done looks like

The matrix passes, in Chromium and WebKit iPhone for the browser rows.
