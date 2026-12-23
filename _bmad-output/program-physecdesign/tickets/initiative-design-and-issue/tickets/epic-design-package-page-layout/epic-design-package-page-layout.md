---
tracker_id: "SCRUM-176"
type: epic
title: "Story 4.16: Design package: page layout and options"
parent: "initiative-design-and-issue"
covers: ["R11", "R22"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.16: Design package: page layout and options

## Description

As a designer, I want the package laid out on readable pages with clear options for what is included, so that it prints well and nothing is left out without saying so.

## Outcome

It prints well and nothing is left out without saying so.

## Source criteria

As a designer, I want the package laid out on readable pages with clear options for what is included, so that it prints well and nothing is left out without saying so.

Covers: FR-33 (layout, options, omission labels), NFR-6, AD-11 (smaller pages), experiment R15. Screens: S-37.

**Core behaviour**
- Coverage and DORI sheets are separate from the plan sheets and optional.
- Each coverage or DORI sheet shows zone targets, results and shortfalls with the basis, assumptions and limits of the analysis.
- A table or note that runs over a page continues with its heading repeated, and no row is cut off.
- Each photo is captioned with its device or note identifier, floor and date.
- Prices and labour costs can be turned on for a package. Turning them on changes no saved record and no one's access.
- Photos can be left out, and the package then names what was omitted.
- Schedule and table pages are written as real text that can be selected and searched.
- Plan and photo pages are images at the JPEG quality chosen in experiment R15.

**Refusals and edge cases**
- A selection of some floors is labelled Partial before generation and on every page, and the manifest lists the floors included.
- A plan background that is not included, such as a live map, is named as omitted.

**Limits and values**
- Pages are Letter or A4 landscape.
- Photos are two to a page.
- Prices and labour costs are off by default, and all floors are selected by default.

**Evidence to record**
- Experiment R15 is run and recorded: plan and photo pages printed at JPEG quality 0.94, 0.85 and 0.75 and compared by a person, with the chosen quality and the reason written down.

Notes: Experiment R1 found the prototype's pages at 570 to 710 KiB each, which reaches 100 MiB at about 150 pages; text pages and the R15 quality bring that down.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R11, R22
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.16: Design package: page layout and options"
