---
tracker_id: "SCRUM-53"
type: epic
title: "Story 6.4: Review import rows and match them to devices"
parent: "initiative-existing-sites"
covers: ["R19", "R22"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.4: Review import rows and match them to devices

## Description

As a designer, I want to see what an import would add or change before it happens, so that a spreadsheet cannot overwrite what was confirmed on site or create duplicates.

## Outcome

A spreadsheet cannot overwrite what was confirmed on site or create duplicates.

## Source criteria

As a designer, I want to see what an import would add or change before it happens, so that a spreadsheet cannot overwrite what was confirmed on site or create duplicates.

Covers: FR-58 (matching and preview), FR-62 (row review). Screens: S-09 step 3.

**Core behaviour**
- Step 3 groups rows as New, Changed, Unchanged and Needs review, with counts.
- A Changed row shows the current and incoming values side by side, with the source of each.
- A row matches an existing device by a valid Site Survey Design ID for this property, or by a source asset ID that is unique in the file and in the project. (CE-03 · reading)
- A row with neither identifier matches the device that an earlier import of this project created from a row with identical mapped values. With no such device it is listed as New. (CE-04 · reading)
- A row matched this way is listed as Unchanged only when its mapped values equal the device's current record. Otherwise it is listed as Changed and shows the differences, like any other matched row. (CE-04 · reading)
- Names, addresses and location hints never establish identity by themselves.
- Re-uploading the same inventory when no device has changed since the import lists every row as Unchanged, including rows that have no identifier.
- Rows are ticked explicitly. A group-level select is offered for New and Unchanged rows without errors. (CE-05 · reading)
- Site-confirmed values are locked by default. Replacing one takes a deliberate choice on that row, with a reason.

**Refusals and edge cases**
- A row whose name is already used by another row or by a device it does not match goes to Needs review.
- Duplicate rows in the file, including two identical rows without identifiers, go to Needs review.
- Rows with conflicting identifiers go to Needs review.
- A row with neither a usable name nor a source asset ID is shown as an error and cannot be imported until it is corrected or skipped.
- A row error is shown inline with Fix and Skip.
- Nothing in the project changes at this step.

Notes: Left for later: applying the ticked rows (story 6.5); a row that matches a removed device (story 6.11).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R19, R22
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.4: Review import rows and match them to devices"
