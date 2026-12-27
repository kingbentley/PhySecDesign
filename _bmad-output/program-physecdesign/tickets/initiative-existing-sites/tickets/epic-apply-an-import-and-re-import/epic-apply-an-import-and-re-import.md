---
tracker_id: "SCRUM-64"
type: epic
title: "Story 6.5: Apply an import and re-import safely"
parent: "initiative-existing-sites"
covers: ["R17", "R18", "R19", "R22"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.5: Apply an import and re-import safely

## Description

As a designer, I want the rows I ticked applied once and reported clearly, so that repeating or interrupting an import never duplicates or damages records.

## Outcome

Repeating or interrupting an import never duplicates or damages records.

## Source criteria

As a designer, I want the rows I ticked applied once and reported clearly, so that repeating or interrupting an import never duplicates or damages records.

Covers: FR-58 (apply, re-import, concurrent changes), FR-62 (result, source and mapping kept), FR-56 (imported records as source-based inventory), FR-57 (Awaiting placement, base). Screens: S-09 step 4, S-08.

**Core behaviour**
- Confirming step 4 applies only the ticked rows and creates an import batch that records the actor, the time, the source file, the sheet and the confirmed mapping.
- The source file and the confirmed mapping can be opened from the import batch.
- A device created by a New row starts as Existing with condition Unknown.
- Imported values carry the Imported provenance.
- Each applied row stores a link to the device it created or matched, together with a fingerprint of the row's mapped values. The match for rows without identifiers uses this link.
- A created device with no confirmed floor or position is Awaiting placement. It is listed in the Awaiting placement segment of Equipment with its building, floor and room hints, and has no map marker.
- A blank cell erases nothing.
- A device missing from the file is neither deleted nor archived.
- A replaced Site-confirmed value is recorded with its reason, and the earlier value stays in the device's history.
- Applying a re-uploaded copy of the same inventory creates no extra devices, whether or not its rows have identifiers.
- The result reports imported, skipped, failed, conflicted and unresolved counts, with links to the records awaiting placement and to those needing review.

**Refusals and edge cases**
- An import sets no Installed or Configured mark and no check outcome, whatever the source columns say.
- A record changed by someone else since the preview comes back as a conflict, with the choice made for that row kept for review.
- When two people apply the same file at the same moment, every New row is matched again at the moment of applying, by identifier and by fingerprint, and each device is created once.
- An apply interrupted part-way reports which rows were applied. Continuing applies only the remaining rows and creates no duplicates.

**Access and restore**
- A revision restore leaves import batches, their source files, and imported devices and values unchanged.

**Evidence to record**
- The confirmed import of the 600-row fixture completes within 30 seconds in each of three runs, recorded as a development measurement.

Notes: Left for later: searching, verifying and placing records that await placement (story 6.6); cleaning up a mistaken batch (story 6.7); the acceptance measurement of the 30-second target (story 10.2).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R17, R18, R19, R22
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.5: Apply an import and re-import safely"
