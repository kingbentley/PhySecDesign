---
tracker_id: "SCRUM-42"
type: epic
title: "Story 5.2: Find a device in the field"
parent: "initiative-field-work"
covers: ["R31"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.2: Find a device in the field

## Description

As a technician, I want to reach one device quickly by search, by list or by tapping the plan, so that I spend my time on the work and not on the app.

## Outcome

I spend my time on the work and not on the app.

## Source criteria

As a technician, I want to reach one device quickly by search, by list or by tapping the plan, so that I spend my time on the work and not on the app.

Covers: NFR-3 (equipment lookup), UX 8.2 (Find). Screens: S-F2.

**Core behaviour**
- A device can be found by search on identifier, label, name, room or area, or model, with recently opened devices listed first.
- A device can be found in a list filtered to the current floor.
- A device can be found by tapping its marker on the plan.
- All three ways open the same device sheet.
- A tap that lands near several devices opens a chooser listing them, and choosing one opens its device sheet.
- Opening a device from a search result requests that device and its floor only, not the other floors' plans or devices.

**Limits and values**
- Markers are at least 44 px.
- On the acceptance-size project, search returns results within 1 second in at least 19 of 20 trials.

**Evidence to record**
- The search timing on the acceptance-size project is recorded.
- The three ways of finding a device are checked on a real iPhone in Safari, a real iPad in Safari and a real Android phone in Chrome.

Notes: Left to later stories: the filtered lists "Not installed" (story 5.4), "Checks outstanding" (story 5.15) and the survey filters (story 6.6). The search timing is a development measurement; the acceptance run is story 10.2.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R31
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.2: Find a device in the field"
