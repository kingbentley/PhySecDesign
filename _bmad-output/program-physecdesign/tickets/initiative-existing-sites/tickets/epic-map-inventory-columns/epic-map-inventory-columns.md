---
tracker_id: "SCRUM-46"
type: epic
title: "Story 6.3: Map inventory columns"
parent: "initiative-existing-sites"
covers: ["R22"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.3: Map inventory columns

## Description

As a designer, I want to say which column means what, so that a spreadsheet with its own headings fills the right fields.

## Outcome

A spreadsheet with its own headings fills the right fields.

## Source criteria

As a designer, I want to say which column means what, so that a spreadsheet with its own headings fills the right fields.

Covers: FR-62 (column mapping, identifiers, remembered mapping), UX decision D9. Screens: S-09 step 2.

**Core behaviour**
- Step 2 lists one row per source column: its heading, three sample values, the suggested field, and a choice to change or ignore it.
- Columns can be mapped to source asset ID, existing Site Survey Design ID, name, type, manufacturer, model, serial number, IP address, MAC address, building, floor and room hints, and notes.
- Equipment-type values found in the file are mapped to equipment types in the same way.
- A default equipment type, including Unknown, can be set for rows whose type is missing or not recognised.
- Unmapped and ignored columns are listed, with their count, before the next step.
- Asset ID 00042 stays 00042.
- A value whose conversion is uncertain, such as a long number or a date-like identifier, is flagged on its row.
- The project's last confirmed mapping is offered only when the headings fit, and can be edited before it is used.

**Refusals and edge cases**
- A header row with duplicate headings stops at mapping with a plain reason.
- Two columns mapped to one field stop at mapping with a plain reason.
- Leaving the page at this step changes nothing in the project.

**Access and restore**
- A revision restore leaves the remembered mapping unchanged.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R22
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.3: Map inventory columns"
