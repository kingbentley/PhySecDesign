---
tracker_id: "SCRUM-34"
type: epic
title: "Story 6.2: Choose an inventory file and sheet"
parent: "initiative-existing-sites"
covers: ["R22"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.2: Choose an inventory file and sheet

## Description

As a designer, I want to load an equipment spreadsheet and pick the sheet and header row, so that an existing inventory does not have to be retyped.

## Outcome

An existing inventory does not have to be retyped.

## Source criteria

As a designer, I want to load an equipment spreadsheet and pick the sheet and header row, so that an existing inventory does not have to be retyped.

Covers: FR-62 (file and sheet selection, unsupported files), AD-10. Screens: S-09 step 1.

**Core behaviour**
- Inventory import is a four-step page with a visible step indicator. This story delivers step 1, File and sheet.
- An .xlsx file with a title row is read from the chosen sheet and header row, with a preview of the first rows.
- A CSV file is read after its delimiter and parsed columns are confirmed, with the same preview.
- The file is parsed in the browser.
- Formulas, macros and external links are never run. A cell with a stored formula result is read as that result.
- A sample template can be downloaded.

**Refusals and edge cases**
- A legacy .xls file, a macro-enabled file and a password-protected file are each refused at step 1 with a plain reason, and the saved inventory is unchanged.
- A file over the size limit, or with more data rows than the row limit, is refused at step 1 with the limit named.
- A file with no data rows under the chosen header row cannot go past step 1, and the reason is shown.
- A cell that holds an error, or a formula with no stored result, is flagged for review on its row.

**Limits and values**
- An inventory file can be at most 10 MiB.
- An inventory file can hold at most 5,000 data rows. (CE-01 · value)
- The shared parser refuses a workbook whose uncompressed contents are over 100 MiB, in the browser and on the server, before it parses the workbook. (CE-50 · value)

**Evidence to record**
- The fixture script of story 2.11 also produces a 600-row inventory as .xlsx and as .csv.
- While the 600-row file is parsed, Cancel and the step controls respond within 250 ms. (CE-02 · reading)
- The preview of the 600-row file appears within 30 seconds of choosing the file, in each of three runs, recorded as a development measurement.

Notes: Left for later: server-side enforcement of file limits and the usage display (story 8.14); the acceptance measurement of the 30-second target (story 10.2).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R22
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.2: Choose an inventory file and sheet"
