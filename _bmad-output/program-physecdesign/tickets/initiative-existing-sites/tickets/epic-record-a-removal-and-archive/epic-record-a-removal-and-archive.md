---
tracker_id: "SCRUM-126"
type: epic
title: "Story 6.11: Record a removal and archive the device"
parent: "initiative-existing-sites"
covers: ["R1", "R4", "R11", "R19", "R21", "R26"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.11: Record a removal and archive the device

## Description

As a technician, I want to record that a device has actually been taken out, so that the record matches the site and nothing about the device is lost.

## Outcome

The record matches the site and nothing about the device is lost.

## Source criteria

As a technician, I want to record that a device has actually been taken out, so that the record matches the site and nothing about the device is lost.

Covers: FR-35, FR-8 (historical records), FR-42, FR-58 (archived match), FR-60 (archived device references), NFR-1. Screens: S-04.

**Core behaviour**
- The device menu of story 4.14 offers Record removal for an Existing device.
- Recording a removal, with its date and an optional reason and replacement link, makes the device Removed and archives it in the same step. The actor and time are recorded.
- The archived device keeps its identity, model, settings, last location, connections, work marks, checks and attempts, notes and photos.
- No field has to be filled in to archive a device.
- A removed device leaves the active plan and schedule, coverage, equipment totals and capacity demand.
- Earlier revisions and packages are unchanged by a removal.
- A removed device is found by search under Historical in Equipment, labelled Removed, with its evidence.
- An optional historical layer shows a removed device on the plan at its last location.
- A recorded removal completes a planned Remove: its "Removal not recorded" row leaves the remaining-work list, and no Installed mark is asked for.
- For a planned Replace, the work shows as done only when the successor's installation and the predecessor's removal are both recorded.
- The predecessor's notes, photos and passes stay with the predecessor.

**Refusals and edge cases**
- With no scope active, Record removal is refused with "not saved: no active scope — reopen first".
- A save onto a removed device from a stale tab or a reconnecting phone is refused and kept for review as "not saved: device removed". It is not applied and not discarded. (CE-16 · value)
- A re-imported row that matches a removed device goes to Needs review. It does not reactivate the device and creates no new one.
- A floor that holds a removed device's last location cannot be deleted, and the refusal lists the device.

**Access and restore**
- A revision restore leaves a removed device archived, and lists for review a removed device that the revision still holds.

Notes: Left for later: the removal review, cable ends and what stays outstanding (story 6.12); restoring the device (story 6.13); port dispositions (story 7.8); a door link on a removed component (story 7.4).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R1, R4, R11, R19, R21, R26
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.11: Record a removal and archive the device"
