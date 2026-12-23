---
tracker_id: "SCRUM-186"
type: epic
title: "Story 2.19: Delete an accidental draft device"
parent: "initiative-shared-project"
covers: ["R23"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.19: Delete an accidental draft device

## Description

As a designer, I want to remove a device I placed by mistake in one step, with a way back, so that the design stays clean without risking real records.

## Outcome

The design stays clean without risking real records.

## Source criteria

As a designer, I want to remove a device I placed by mistake in one step, with a way back, so that the design stays clean without risking real records.

Covers: FR-55 (Delete draft).

**Core behaviour**
- Delete draft replaces the plain delete of story 2.10.
- An accidental proposed device that has no survey entry, no route and was never recorded as Existing can be removed with Delete draft.
- The device disappears at once with an Undo notice and no confirmation dialog.
- A deleted draft leaves the equipment list, coverage results and cable totals.
- Undoing a draft deletion returns the device with the same identifier.
- The device's change history is kept whether it stays deleted or is returned.
- Delete draft on a proposed device that has routes first shows a preview listing each route affected.
- On confirmation the device is deleted and each route is kept with that end shown as unassigned and marked for review.
- In that preview a route is deleted with the device only if the user selects it, and only if the route has no survey entry and its other end is also unassigned or on the same device. (CB-22 · reading)
**Refusals and edge cases**
- Delete draft is not offered for a device that has a survey entry or photo, or that is or has been Existing.
- For such a device a "Why can't I delete this?" link lists the reasons.
- A Delete draft sent from a stale view, after someone else added a survey entry or a route to the device, is refused with the reason, and the device is unchanged.
- A floor whose only devices are deleted drafts counts as unused under story 2.6. (CB-23 · reading)
- Undoing a draft deletion is refused, with the reason, if the device's floor has since been deleted.
- A retried Delete draft is applied once only.

Notes: Left to later stories: cancelling a proposal that cannot be deleted, and correcting a record (story 4.14). Later stories add their own conditions that make a device ineligible for Delete draft: inclusion in an issued design (story 4.12); an Installed or Configured mark (story 5.4); a test attempt (story 5.10); an issue (story 5.17); a Current installation port assignment (story 7.8). A floor held in a saved revision stays undeletable even when its only devices are deleted drafts (story 4.1).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R23
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.19: Delete an accidental draft device"
