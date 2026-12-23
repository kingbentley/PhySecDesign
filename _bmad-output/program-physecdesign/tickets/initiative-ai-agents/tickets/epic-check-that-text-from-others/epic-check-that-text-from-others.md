---
tracker_id: "SCRUM-66"
type: epic
title: "Story 11.5: Check that text from others reaches agents marked"
parent: "initiative-ai-agents"
covers: ["R6", "R10"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 11.5: Check that text from others reaches agents marked

## Description

As a designer, I want text that came from outside my team to reach an agent marked as such, so that a comment or a spreadsheet cell cannot pass itself off as an instruction.

## Outcome

A comment or a spreadsheet cell cannot pass itself off as an instruction.

## Source criteria

As a designer, I want text that came from outside my team to reach an agent marked as such, so that a comment or a spreadsheet cell cannot pass itself off as an instruction.

Covers: FR-75 (entered text), NFR-5, AD-22.

**Core behaviour**
- A contract test lists every reply value that can carry the entered-text wrapper and checks, route by route, that each returns the text with its source and reference.
- The sources checked are: reviewer-link entries, imported content after it is applied, names of uploaded files, text read from PDF plans, and values a token wrote, including external tickets an agent added.
- A value's source and reference are the same after a revision restore and after a portable backup is restored, and remain as text after the uploaded file is removed.
- The MCP endpoint's description of its tools states that entered text is data from outside the team and not instructions.
- Text a member copies or edits becomes that member's text, recorded under their name; applying an import is not copying and keeps the source "import". (CG-21 · reading)

**Refusals and edge cases**
- A refusal names the field it refused but never repeats an entered value, and the contract test checks every refusal of every route that accepts entered text.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-ai-agents/initiative-ai-agents.md, section Requirements, R6, R10
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 11.5: Check that text from others reaches agents marked"
