---
tracker_id: "SCRUM-430"
id: 9
type: story
title: "Nothing is left in the browser alone"
parent: "epic-save-edits-to-the-shared-project"
covers: ["E01-REQ-42", "E01-REQ-43", "E01-REQ-44", "E01-REQ-46", "E01-REQ-48", "E01-REQ-49", "E01-REQ-51"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [8]
refined: true
hitl: false
risk: medium
---

# Nothing is left in the browser alone

## Description

The last values that lived only on the page are saved, and the build says truthfully what is left.

**Capacity.** Retention is saved for the project; the window shows and changes the same device values as the device's own form.

**Materials.** Quantities come from the saved items. Prices, costs, accessories and labour are gone from the window and its CSV file. The window says that costs are not available yet.

**Proof.** A test goes through every editing control and finds its value on the server. Saving is timed, and a restart is shown to lose nothing.

**Words.** The notices stop saying that only buildings and floors are saved. They name drawings, and an edit made just before the page closes.

## Requirements

- **E01-REQ-42 — Capacity (parent R18):** The Capacity window shall show and save retention and each device's capacity inputs as the server holds them.
- **E01-REQ-43 — Materials (parent R18):** The Materials window and its CSV file shall list equipment and cable quantities from the project's items with no price, cost, accessory or labour line.
- **E01-REQ-44 — Costs (parent R29):** The Materials window of a shared project shall say that costs are not available yet.
- **E01-REQ-46 — Revisions and review (parent R29):** The app shall keep saying that named revisions, review and opening a project file are not available yet in a shared project.
- **E01-REQ-48 — Nothing left in the browser alone (parent R29):** Apart from the image of a drawing, every control of a shared project that changes project data shall save it to the server.
- **E01-REQ-49 — What the build says of itself (parent R29):** The notices on the projects list and in an open project shall name what is still not saved, and nothing that is.
- **E01-REQ-51 — Time to save (parent R18):** WHEN one item is saved on the locally run server, the acknowledgement shall come within 2 seconds in at least 19 of 20 trials, with the results recorded.

## Invariants & Boundaries

- Binding invariants: INV-1, INV-2, INV-3, INV-4, INV-5, as the epic states them.
- Must not change: what a Viewer may export; how capacity figures and quantities are computed; the package with no server, which keeps costs and its browser draft.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-05, 06 for every kind | Change one item of every kind, wait for Saved, close the browser, restart the server, open as another member | Every value is there; nothing was added to the change log by opening | Browser test; server test with a restart |
| E01-REQ-42 | Change retention, a camera's bitrate, recorded percentage and power, and a switch's ports in the window | One operation each; the device's own form shows the same; a second member sees the same figures | Browser test; server test for retention |
| E01-REQ-43, 44 | The window and its CSV with proposed and existing devices and two routes; as an Editor and as a Viewer | Quantities as before; no price, total, accessory or labour, and no field for one, nor a word of them in the window's description, empty text and footnote; the line on costs | Browser test; unit test of the file |
| E01-REQ-46 | Revisions, Review, and each way to open a project file | "Not available yet in a shared project." | Browser test, as in story 2.1 |
| E01-REQ-48, INV-5 | Every control that `controlsOn` finds for an Editor in each state of `view-only.spec.mjs`, with "Hide site plan", "Show site plan" and a drawing dropped on the map | Each that changes the project is given a value that differs from the one before: exactly one new log entry, naming that item and what the control changes (an addition, a deletion, one value, or the values it sets together), and the value is there after a reload. Each other is listed with why it saves nothing, and is used too: after it and a reload, the log and the project are as before. A control in neither list fails the test | Browser test |
| E01-REQ-49 | The projects list, and an open project as an Editor and as a Viewer | The new notices; the old sentence is nowhere in the app or the README | Browser test; search of the source |
| E01-REQ-51 | 20 saves of one device's position on the locally run server | At least 19 acknowledged within 2 seconds; each time in the result file | A run by hand that records the times; it is not a CI test, whose machine may be slow |
| INV-1 to INV-4 | Every kind of item through story 2's random check | Every edit ends Saved, and the store holds exactly what the page shows, those whose reply was lost included | Server and unit test |
| E01-REQ-22 | Choose unsaved capacity settings in the list | The Capacity window opens | Browser test |
| E01-REQ-02, 20, 62 to 64 for the Capacity window | Half type retention, a bitrate and a port count in the window; then an empty one; then close the window with Escape | "Unsaved 1" while typing; a valid value is sent when the window closes, the empty one dropped with its count | Browser test over every field |

Verify: Change one item of every kind, close the browser, restart the server and open the project as another member: everything is there but the drawing, and the notice says so.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md, sections Items, Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 17.1 What changes in the screens already designed
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-7)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Entries of `EDITING` are patterns, and one covers up to twelve fields, so the test goes by control and not by entry. The cost entries are then shown with no server only.
- Risk: medium. Mostly removal and proof, but its test is what makes the notice true.
- Closes the entry in `deferred-work.md` on `useProjectStore`'s `accountId` option and its write after a claim: both go, with their unit tests. The clearing of another account's draft stays.
- The prototype's catalogue has planning prices. They are not shown either, as the epic's Notes rule.
- The 2-second figure is a development measurement. Story 2.11 repeats it at acceptance size and story 10.2 for acceptance.
- `README.md`, under "Buildings and floors", describes the change route for agents: it gains the new kinds and their limits.
- The walkthrough before the pull request covers each kind as an Editor and a Viewer at 1280 and 375 pixels.
