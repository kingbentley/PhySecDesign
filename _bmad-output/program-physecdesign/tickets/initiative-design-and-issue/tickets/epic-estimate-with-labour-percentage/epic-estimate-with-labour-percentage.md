---
tracker_id: "SCRUM-78"
type: epic
title: "Story 4.5: Estimate with labour, percentage lines and subsystems"
parent: "initiative-design-and-issue"
covers: ["R3", "R4", "R6"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.5: Estimate with labour, percentage lines and subsystems

## Description

As a designer, I want an estimate with equipment, cable, accessory, labour and percentage lines grouped by subsystem, so that I can give a budget figure that shows what it rests on.

## Outcome

I can give a budget figure that shows what it rests on.

## Source criteria

As a designer, I want an estimate with equipment, cable, accessory, labour and percentage lines grouped by subsystem, so that I can give a budget figure that shows what it rests on.

Covers: FR-17, FR-18, FR-22 (estimate lines in revisions and in the prototype file). Screens: S-14.

**Core behaviour**
- The estimate belongs to the active scope and is shown on the Costs and capacity page, where it replaces the prototype's Materials content.
- Equipment and cable lines carry an editable supply quantity, unit cost and allowance, and each category shows a subtotal.
- Manual accessory lines and labour lines can be added with a quantity, a unit and a rate.
- Every line has an inclusion tick.
- Equipment lines are grouped by type and model, so devices of different models are never counted under one name.
- The estimate states how many devices that need a cable have no route.
- Excluding labour lowers the included total by the labour amount and keeps the entered rates and quantities.
- A percentage line states its percentage and the categories it applies to, and shows its base and its amount.
- A 10% contingency on equipment and cable changes when that base changes, and excluding it returns the total to its earlier value.
- Each equipment, cable, accessory and labour line sits in exactly one subsystem, set from its equipment type by default and changeable.
- Percentage lines sit in their own section outside the subsystems.
- The subsystem subtotals plus the percentage lines add up to the same total as the ungrouped view.
- The estimate is labelled an estimate and states its assumptions.
- The estimate exports to CSV with the same lines, inclusion states, subtotals and total.
- Importing a prototype project file brings its costs in as estimate lines, and the import review no longer lists costs as not imported.

**Refusals and edge cases**
- An earlier percentage line is part of a later percentage line's base only when it is explicitly selected.
- A line with no price reads Unpriced, not zero.
- A total or percentage amount that includes an unpriced line reads Incomplete with the number of unpriced lines.
- A prototype cost the estimate cannot represent is listed for review in the import review.

**Access and restore**
- A named revision saved after this story holds the estimate lines, and a restore returns them.

Notes: Left to later stories: the cancelled group (story 4.14); retained equipment that is not purchased again (story 6.8); reusing rates or copying lines into a later scope (story 6.15); cable supply quantity from the length ledger (story 7.10).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R3, R4, R6
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.5: Estimate with labour, percentage lines and subsystems"
