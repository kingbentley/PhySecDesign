---
tracker_id: "SCRUM-91"
type: epic
title: "Story 4.6: Capacity estimates"
parent: "initiative-design-and-issue"
covers: ["R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.6: Capacity estimates

## Description

As a designer, I want storage and bandwidth estimates that follow the recorded streams, so that I can size the recorder and the network.

## Outcome

I can size the recorder and the network.

## Source criteria

As a designer, I want storage and bandwidth estimates that follow the recorded streams, so that I can size the recorder and the network.

Covers: FR-19 (base). Screens: S-14.

**Core behaviour**
- Storage follows each recorded stream's bitrate, recording percentage and retention. Changing retention or bitrate changes storage.
- Bandwidth follows the streams sent. Changing the recording percentage changes storage and leaves bandwidth unchanged.
- Each figure states its units, its inputs and its overhead assumptions, and is labelled an estimate.
- The capacity figures are shown on the Costs and capacity page, where they replace the prototype's Capacity content.

**Refusals and edge cases**
- A camera with no bitrate recorded is listed as unknown demand, and no camera is counted as zero.
- With any such camera the total reads Incomplete with the count of those cameras. (CC-11 · reading)

**Access and restore**
- A revision holds the bitrate, recording percentage and retention inputs, and a restore returns them. (CC-12 · reading)

Notes: Left to later stories: multi-head cameras and display-only views (story 7.1); port and power capacity, and demand with no assigned switch (story 7.7).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.6: Capacity estimates"
