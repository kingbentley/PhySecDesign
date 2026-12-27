---
tracker_id: "SCRUM-427"
id: 6
type: story
title: "Devices are saved, and the server numbers them"
parent: "epic-save-edits-to-the-shared-project"
covers: ["E01-REQ-32", "E01-REQ-33", "E01-REQ-35", "E01-REQ-36", "E01-REQ-41", "E01-REQ-59", "E01-REQ-60"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [5]
refined: true
hitl: false
risk: high
---

# Devices are saved, and the server numbers them

## Description

Every device a person places is kept on the server as its own record.

**Values.** Position, optics, mounting, texts, status and capacity inputs are saved as they are changed, by the rules the prototype has, checked on the server too.

**The number.** The server gives the label, so two people who place a camera at once get C-01 and C-02. Until the server has answered, the number is marked as provisional, and the project file and the report wait.

**Not offered.** Removing a saved device waits for version 6 story 2.10, which guards it.

**The map** opens where the floor's items are.

## Requirements

- **E01-REQ-32 — Identity and label (parent R18):** The project's store shall hold each device under a random identifier that never changes, with its label as a value of its own.
- **E01-REQ-33 — The next number (parent R18):** WHEN a device is added, the project's store shall give it the label with the next number for its type in the project, so that no two devices share one.
- **E01-REQ-35 — Line breaks (parent R29):** The project's store shall keep the line breaks of a device's design intent and notes and of a note's text.
- **E01-REQ-36 — Not offered yet (parent R29):** The app shall not offer removing a device or a note of a shared project, except one whose addition the project's store refused or that was never sent.
- **E01-REQ-41 — Where the map opens (parent R18):** WHEN a floor is shown, the map shall open at its saved placement or, with none, at its saved items.
- **E01-REQ-59 — A number not final yet (parent R29):** WHILE a device's addition is not saved, the app shall show its number as provisional and shall give it another when a device the server answers has that number.
- **E01-REQ-60 — No file with a number not final (parent R29):** WHILE a device's number is provisional, the app shall not make the project file or the design report and shall say why.

## Invariants & Boundaries

- Binding invariants: INV-1, INV-2, INV-3, INV-4, as the epic states them.
- Must not change: how coverage is computed; what the equipment catalogue offers; the package with no server, which still removes devices.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-32, 33 | Two pages each add a camera at the same moment; then a reader; then a camera by a token | C-01, C-02, R-01, C-03; four different identifiers; the same after a reload | Server test; browser test with two members |
| E01-REQ-33, 59 | Place two cameras with both answers held back, another member having placed one meanwhile; let the answers come one by one | C-01 and C-02, both marked provisional, never one number twice on the page; after the first answer (C-02) the other shows C-03; at the end C-02 and C-03 without the mark, the selected camera still selected, and no message named a provisional number | Browser test with two members |
| E01-REQ-60 | The project file and the design report while a camera is provisional, and after it is saved | Neither is made, with the line that names the camera; then both are | Browser test |
| E01-REQ-36, 58 | A camera whose addition was refused; one whose addition had no answer | The first can be removed, and nothing is sent; the second cannot until it is known | Browser test |
| E01-REQ-02, 20, 62 to 64 for devices | Half type each number of a camera and of its and a switch's capacity, then a value that is not valid, then select another device | "Unsaved 1" while typing; as in story 2 for each field | Browser test over every field |
| E01-REQ-01, 02, 03, 07 for devices | Drag a camera, aim it, move the bearing slider by pointer and by keys, change the lens, type a note, change status and a switch's ports | One operation each; the lens and its angle in one; the rest unchanged | Browser test that counts requests |
| E01-REQ-11 for devices | A target height above the mounting height, a lens that does not fit the angle, more powered ports than ports, a text one character too long, a position out of range | Each refused with the field named | Server test on the shared rules, with the prototype's cases |
| E01-REQ-13 to 18 for devices, INV-1 | As in story 1, each kind of caller included | As in story 1 | Server test |
| E01-REQ-35 | Notes and design intent of three lines, saved and opened again | Three lines, in the field and in the store | Server test; browser test |
| E01-REQ-36 | A device selected in a shared project; the same with no server | No "Remove device" for a saved one; with no server it is there | Browser test |
| E01-REQ-41 | Open a project whose only device is far from the map's usual start; switch between two such floors | The map shows the device each time | Browser test |
| INV-2, INV-3, INV-4 | Another member moved the camera first | "not saved: someone else changed this." with the person's position kept | Browser test |

Verify: Two members each place a camera at the same time: after a reload both see C-01 and C-02, each where it was placed.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md, sections Items, Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 6 The status language
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-22; section 10)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. Routes, notes, evidence and revisions will name these records for the life of a project.
- Extra check for a high-risk story: the random check of story 2 over devices, by two members at once.
- `normalizeProject` refuses a project with one device identifier twice, and the exported file uses labels as identifiers (story 5), so two equal guesses would make the export fail.
- The architecture does not say who gives the number; the epic's Notes rule that the server does.
- The number is one above the highest of its type in the project. Never using a deleted number again is story 2.10's.
- Left to story 2.10: lifecycle rules, "Room or area", search by more fields, a position past the 180 degree line. Until then such a position is refused and shown as not saved.
- Capacity inputs of a device are saved here with the device; the Capacity window and retention are story 9.
