---
tracker_id: "SCRUM-147"
type: epic
title: "Story 5.16: Site checks"
parent: "initiative-field-work"
covers: ["R18", "R24"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.16: Site checks

## Description

As a technician, I want checks that belong to the whole project or a floor, so that end-to-end operation and handover are tested and recorded, not assumed from device results.

## Outcome

End-to-end operation and handover are tested and recorded, not assumed from device results.

## Source criteria

As a technician, I want checks that belong to the whole project or a floor, so that end-to-end operation and handover are tested and recorded, not assumed from device results.

Covers: FR-43, FR-60 (a floor with site-check history is not deletable). Screens: S-16.

**Core behaviour**
- A project or floor checklist can be edited and covers end-to-end operation and final records: named devices and events reach the intended systems, scoped recordings can be retrieved, identity, time and location records align, and drawings and evidence reflect the recorded installation.
- Each site check records the endpoints, scope and conditions actually tested.
- Site checks use the same outcomes, attempts, evidence, flags and Needs definition rule as device checks.
- Optional starters cover alarm-to-camera call-up, including whether the view or recording is available quickly enough for the project's purpose, and handover of manuals, training, as-built records and the programming list. They are off until enabled.
- A handover check records that an item was delivered. It accepts no file and asks for no judgement of the item.
- Site checks appear as their own row in progress, not inside any device's counts.

**Refusals and edge cases**
- Passing a sampled site check changes no device's check, and a device with no attempt still reads Not tested.
- A required site check with no attempt stays Not tested and stays in the remaining-work list when every device check has passed.
- A floor that has a floor-level site check with an attempt cannot be deleted, and the refusal lists the check.

**Access and restore**
- A revision restore leaves site-check definitions, attempts and flags unchanged.

Notes: Left to later stories: the reliability period, a site check with its own page (story 5.19).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R18, R24
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.16: Site checks"
