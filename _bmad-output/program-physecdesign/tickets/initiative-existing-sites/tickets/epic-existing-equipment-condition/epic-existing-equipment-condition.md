---
tracker_id: "SCRUM-24"
type: epic
title: "Story 6.1: Existing equipment, condition, provenance and the surveyed baseline"
parent: "initiative-existing-sites"
covers: ["R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.1: Existing equipment, condition, provenance and the surveyed baseline

## Description

As a designer, I want to record the equipment and cable already on site with what is known about it and how it is known, so that planning starts from the real building and not from guesses.

## Outcome

Planning starts from the real building and not from guesses.

## Source criteria

As a designer, I want to record the equipment and cable already on site with what is known about it and how it is known, so that planning starts from the real building and not from guesses.

Covers: FR-39, device state model (condition and provenance).

**Core behaviour**
- A device can be added as Existing during a survey and is placed on a plan like any other device.
- A device added as Existing creates no purchase line, no Installed mark and no test result.
- A known cable route can be drawn as existing. It keeps a stable run identifier and creates no purchase quantity.
- An Existing device has a condition of Working, Faulty or Unknown. It starts as Unknown and a person sets it.
- The condition is shown as a chip in the inspector header and on the device sheet.
- A device record gains optional fields for manufacturer, source asset ID and installation date. An empty one reads "Not recorded".
- Each recorded value can carry a provenance of Imported, Old document, Estimate or Site-confirmed, shown as a chip beside the field with the source detail on demand.
- A camera whose model or installation date is unknown can be saved with those fields empty. Recording it today does not set its installation date.
- The label already used on site is recorded as the device's label, beside its unchanged internal identifier, and search finds the device by either.
- A surveyed baseline can be saved as a fixed named revision, marked as the baseline in Records.

**Refusals and edge cases**
- A test outcome never changes a device's condition.
- A baseline is listed only when its snapshot is stored and its hash verified. A failed save is shown and can be retried.

**Access and restore**
- Later edits leave the baseline's stored file unchanged, checked by its hash.
- A revision restore leaves the condition, provenance and recorded field values of an Existing device unchanged.

Notes: Left for later: spreadsheet intake (story 6.2, story 6.3, story 6.4 and story 6.5); planned work on existing devices (story 6.8); recording a removal (story 6.11).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.1: Existing equipment, condition, provenance and the surveyed baseline"
