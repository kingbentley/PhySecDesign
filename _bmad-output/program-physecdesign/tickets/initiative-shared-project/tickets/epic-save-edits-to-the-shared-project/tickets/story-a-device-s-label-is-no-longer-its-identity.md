---
tracker_id: "SCRUM-426"
id: 5
type: story
title: "A device's label is no longer its identity"
parent: "epic-save-edits-to-the-shared-project"
covers: ["E01-REQ-34", "E01-REQ-50"]
invariants: ["INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [4]
refined: true
hitl: false
risk: medium
---

# A device's label is no longer its identity

## Description

The prototype uses "C-01" as both a device's name and its identity. Two people who place a camera at once would make the same one, and routes and notes would name the wrong thing.

**Now.** In a shared project a device gets an identifier that never changes, and "C-01" is its label. People see the label wherever they saw the identifier.

**The report and the exported file** use labels too, so the file still opens in the build without a server.

Devices themselves are still lost when the page closes; story 6 saves them.

## Requirements

- **E01-REQ-34 — The label is what people see (parent R18):** The app shall show and search a device by its label wherever the prototype uses its identifier for that, the design report included.
- **E01-REQ-50 — The exported file (parent R18):** WHEN an Editor exports the project file, its devices, routes and notes shall name each device by its label, so that the file stays a version 2 prototype file.

## Invariants & Boundaries

- Binding invariants: INV-5, as the epic states them.
- Must not change: prototype files and the package with no server, where the identifier is still the label; how coverage is computed.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-34 | A camera, a switch and a reader: the map, lists, Equipment window and its search, Capacity, the route form, a note, coverage choices and messages | The label in each, and an identifier in none | Browser test that looks for the identifiers in the page's text and names |
| E01-REQ-34 | The same on the Google map | The label | Browser test with the stand-in for the map script |
| E01-REQ-34 | The design report with a note on a camera | Labels in the schedule, the plan and the note | Unit test of the report |
| E01-REQ-50 | Export a shared project with two cameras, a switch, a route between them and a note on a camera; open the file with no server | C-01, C-02 and SW-01 with their values; the route and the note name them | Unit test; browser test |
| E01-REQ-50 | A prototype file and a stored draft with no server | They open as before | The existing tests |
| INV-5 | Every step above | The browser's storage holds nothing of the project | Browser test |

Verify: Place a camera in a shared project: C-01 is shown on the map, in every list and in the report, and the exported file opens in the build without a server.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md, sections Items, Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 6 The status language
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-22; section 10)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. It touches many files and saves nothing; a missed place shows a long identifier to a person.
- The builder lists each use of a device's identifier in `src/`, as identity or as label, in the result file.
- Settled by the architecture, section 10: identifiers are random and never derived from names, and labels are data.
- `src/designReport.js` runs the project through `normalizeProject`, which drops a field it does not know; opening a shared project does too.
- The page numbers a new device itself (`place` in `src/App.jsx`) until story 6; alone on its page, it never gives one number to two devices at once.
