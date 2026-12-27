---
tracker_id: "SCRUM-99"
type: epic
title: "Story 6.8: Planned actions on existing equipment"
parent: "initiative-existing-sites"
covers: ["R9", "R16"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 6.8: Planned actions on existing equipment

## Description

As a designer, I want to say what will happen to each existing device, so that an upgrade is planned without rewriting the record of what is there.

## Outcome

An upgrade is planned without rewriting the record of what is there.

## Source criteria

As a designer, I want to say what will happen to each existing device, so that an upgrade is planned without rewriting the record of what is there.

Covers: FR-40, FR-55 (reversal on equipment that was already existing), device state model (planned action, relocation, work recorded). Screens: S-04 Work tab.

**Core behaviour**
- The inspector's Work tab shows and sets the device's planned action for the active scope.
- An Existing device can be planned as Retain, Relocate, Service or reconfigure, Replace or Remove. A new device is Add new. A device with no decision shows None.
- Choosing Replace creates a new Proposed device with its own identifier, linked to its predecessor.
- Planning a relocation records a planned position and leaves the current position unchanged.
- Recording Installed on a device with a planned Relocate makes the planned position its recorded location, and the earlier location stays in its history.
- A planned Service or reconfigure holds the intended work and settings as text. Recording Installed for the scope records that work as done and changes neither the device's lifecycle nor its location. (CE-10 · reading)
- Retained equipment and retained cable create no purchase line and appear in the estimate under "Retained, not purchased".
- Relocation, service and replacement costs are entered as explicit estimate lines.
- The device sheet's one-sentence instruction begins with the planned action for Retain, Relocate, Service or reconfigure, Replace and Remove, as it does for Add new.

**Refusals and edge cases**
- A choice the state model forbids is disabled with its reason: any action except Add new on a Proposed device, Add new on an Existing device, and any new action on a removed, cancelled or corrected device.
- Replace cannot be saved without the link to its successor.
- Planning an action changes no recorded location, archives nothing and sets no mark.
- From this story on, "Reverse installed mark" of story 5.5 is also offered for a device that was Existing before the scope. It clears the mark for the scope and leaves the device Existing. (CE-11 · reading)
- Reversing a mistaken Installed mark on a relocated device also returns it to its earlier recorded location.

**Access and restore**
- Planned actions and planned positions are saved in a named revision and returned by a revision restore.

Notes: Left for later: the Changes basis and how each basis shows planned actions (story 6.9); recording a removal (story 6.11).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-existing-sites/initiative-existing-sites.md, section Requirements, R9, R16
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 6.8: Planned actions on existing equipment"
