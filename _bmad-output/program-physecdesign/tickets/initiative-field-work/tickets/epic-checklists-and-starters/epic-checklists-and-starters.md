---
tracker_id: "SCRUM-93"
type: epic
title: "Story 5.7: Checklists and starters"
parent: "initiative-field-work"
covers: ["R10", "R17"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.7: Checklists and starters

## Description

As a designer, I want editable checklists with starters for each device type, so that technicians know what to check and what result is expected.

## Outcome

Technicians know what to check and what result is expected.

## Source criteria

As a designer, I want editable checklists with starters for each device type, so that technicians know what to check and what result is expected.

Covers: FR-29, FR-42 (checklist definitions). Screens: S-16.

**Core behaviour**
- A new project has a common checklist covering identity and location, mounting, cable labels and connections, intended settings and system associations, and observed function.
- Starters exist for camera (dome or bullet), reader, door contact or motion detector, intercom, switch, and cabinet or light, plus a generic starter.
- A device type with no dedicated starter gets the common checklist and the generic starter.
- Every check belongs to Installation, Configuration or Testing and states its task, its method or conditions, and its expected result, with a value and tolerance where the check is measured.
- The applicable core checks are required by default for each in-scope device (story 5.4), and stay required after the device is marked Installed.
- A project Editor can change, per check, whether it applies, whether it is required or optional, its expected result, and whether a photo or measurement is required.
- The four optional camera checks (direct sun at sunrise or sunset, bright sources at night, a person at the far end of the view, a person behind or in the shadow of a named obstruction) are listed and off by default.
- A far-end or obstruction check can name the zone, range or obstruction it verifies.
- Each change to a checklist definition is saved as a new version with actor and time, and earlier wording and expected results remain readable.

**Refusals and edge cases**
- A check with no expected result shows Needs definition. Needs definition is shown as a flag, not as an outcome.
- When two Editors change the same check definition, the first save is accepted and the second becomes a conflict.

**Limits and values**
- No starter contains a pass threshold supplied by the application. Values and tolerances are entered by the project.

**Access and restore**
- A revision restore leaves the working checklist definitions unchanged.

Notes: Left to later stories: checklist expectations in revisions and the Design package (story 5.8); recording results (story 5.9); what a definition change does to recorded results (story 5.14); applicability by planned action and scope category (story 6.8 and story 6.10); the pan/tilt/zoom starter (story 7.2).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R10, R17
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.7: Checklists and starters"
