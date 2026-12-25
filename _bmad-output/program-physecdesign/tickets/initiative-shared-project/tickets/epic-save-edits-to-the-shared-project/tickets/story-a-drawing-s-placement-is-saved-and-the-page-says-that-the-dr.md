---
tracker_id: "SCRUM-429"
id: 8
type: story
title: "A drawing's placement is saved, and the page says that the drawing is not"
parent: "epic-save-edits-to-the-shared-project"
covers: ["E01-REQ-37", "E01-REQ-38", "E01-REQ-39", "E01-REQ-40", "E01-REQ-56"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [7]
refined: true
hitl: false
risk: medium
---

# A drawing's placement is saved, and the page says that the drawing is not

## Description

Where a drawing lies on the map is shared; the drawing itself is not yet.

**Saved.** Position, scale, rotation, opacity, lock and the drawing's names go to the server as one item for the floor, made when a drawing is first imported.

**Not saved.** The image is in the open page alone until version 6 story 2.9 stores files. The page says so where the drawing is shown, and names a drawing that is missing after a reload or for another member.

**Coming back.** Importing the same file again puts it at its saved place, with its name, opacity, lock and shown or hidden state, so aligning is done once and nothing is sent.

**Same results.** Coverage measures the drawing's extent by default, so it uses the saved extent with or without the image.

## Requirements

- **E01-REQ-37 — Placement without the image (parent R18):** WHEN an Editor imports, moves, aligns or changes a drawing, the app shall save its placement and say that the drawing itself is not saved.
- **E01-REQ-38 — The drawing is missing (parent R29):** WHILE a floor has a saved placement and its image is not on the page, the app shall name the drawing and say that it is not saved and, to an Editor, to import it again.
- **E01-REQ-39 — Imported again (parent R18):** WHEN an Editor imports the same file and page on such a floor, the app shall take the saved placement, plan name, opacity, lock and shown or hidden state, and shall send nothing unless its proportions differ from the saved ones by more than rounding.
- **E01-REQ-40 — One analysis area (parent R29):** WHILE a floor has a saved placement and no custom analysis area, the app shall use the placement's extent as the default area whether or not the image is on the page.
- **E01-REQ-56 — Nothing to move (parent R29):** WHILE a floor has no saved placement, the app shall not offer moving its drawing.

## Invariants & Boundaries

- Binding invariants: INV-1, INV-2, INV-3, INV-4, INV-5, as the epic states them.
- Must not change: how a file is read, a page chosen and two points matched; a PDF's password, which is in no request; the package with no server.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-37, INV-2 | Import an image, drag it, change rotation, width and opacity, lock it | One operation each; "Position saved. The drawing itself is not saved yet." beside it | Browser test that counts requests |
| E01-REQ-37 | Match two points and apply; then "Undo last alignment" | One operation for each, the second with the earlier position | Browser test |
| E01-REQ-37, INV-5 | Every request and the browser's storage while a drawing is imported, a PDF with a password included | No image data and no password in either | Browser test |
| E01-REQ-38 | Reload; open as another Editor and as a Viewer | The drawing's file name and the line for each, in the floor list, the inspector and the report too, and nowhere "No drawing"; the Viewer is not asked to import | Browser test, with an axe check |
| E01-REQ-39 | Reload, then import the same image again; the same PDF and page; another page; another file | The first two with the saved place, name, opacity and lock, and no request; the others placed as a new drawing is today, with one request each. One saved as hidden stays hidden, with "Show plan" | Browser test that counts requests |
| E01-REQ-39 | The same file name with other proportions | Placed at the saved position, rotation and width, with the height of the new image and one request for it; a difference of rounding alone sends nothing | Unit test |
| E01-REQ-22 | Choose an unsaved placement in the list, from another floor | Its floor, with the drawing's properties open | Browser test |
| E01-REQ-02, 20, 62 to 64 for placements | Half type the plan's name, rotation, width, latitude and longitude; then a value that is not valid; then select a device; move the opacity slider by keys | "Unsaved 1" while typing; as in story 2 for each field; one request for the slider | Browser test over every field |
| E01-REQ-40 | One floor with a placement and a camera, on the page with the image and on one without | The same default area, its name and the same percentages | Unit test; browser test |
| E01-REQ-56 | Search an address on a floor with no drawing | No "Bring plan here"; it is there on a floor with a placement | Browser test |
| E01-REQ-41 for placements | Open a floor with a placement far from the map's usual start | The map shows that place | Browser test |
| E01-REQ-14 | Names read from an image's file, from a PDF and its page label; then a member types another plan name | Source file name, file name and PDF text; then member | Server test |
| E01-REQ-11, 15 to 18 for placements, INV-1, INV-3, INV-4 | As in story 1; two pages import the first drawing of one floor at once | As in story 1; the second import is refused as changed, and stays on its page as Unsaved | Server test |

Verify: Import a drawing, align it and reload: the page names the drawing and asks for it again, and importing the same file puts it back where it was.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-save-edits-to-the-shared-project/epic-save-edits-to-the-shared-project.md, sections Items, Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 6 The status language; section 7.1 Plan workspace (S-03)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-3, AD-5, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. No file is stored; the danger is a page that seems to have saved a drawing.
- Settled by the source criteria: plan images are the one thing left in the browser, and version 6 story 2.9 stores them. Where in the browser is the conflict in the epic's Notes.
- `plan.url` is what the page takes for "this floor has a drawing", also in `coverageArea.js` and `normalizePlan`, which hides a plan with no image. A placement without an image needs its own test there.
- Hiding a drawing and its opacity change for everyone, as the epic's Notes rule.
- Files are compared by name and page alone: the page has nothing else to compare until story 2.9 keeps a hash.
