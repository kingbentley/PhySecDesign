---
tracker_id: "SCRUM-179"
type: epic
title: "Story 2.17: Survey photos kept with their originals"
parent: "initiative-shared-project"
covers: ["R17", "R29"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.17: Survey photos kept with their originals

## Description

As a designer, I want photos attached to a device or a point on the floor with the original kept, so that visual evidence can be trusted later.

## Outcome

Visual evidence can be trusted later.

## Source criteria

As a designer, I want photos attached to a device or a point on the floor with the original kept, so that visual evidence can be trusted later.

Covers: FR-20 (photos), NFR-2, AD-3. Screens: S-04 Evidence tab.

**Core behaviour**
- A photo is added to a device or to a point on a floor as its own entry, with its author's name, the time and the active scope.
- The photo's original and a preview are stored.
- The entry shows Uploading, then Saved only after the upload and the entry have both succeeded.
- A photo upload interrupted by a lost connection resumes from the last accepted part.
**Refusals and edge cases**
- A photo added to an entry being written is kept or asked about under the same rule as the entry (story 2.16).
- A failed upload shows Failed with Retry and is never shown as Saved.
- A photo that is not JPEG, PNG or WebP, or is empty or unreadable, is refused with a plain reason and no entry is added.
- A retried addition does not create a duplicate entry.
- A signed-in user who is not a member is refused a photo file, even with its exact address.
**Limits and values**
- A photo over 25 MiB is refused with the limit named, and no entry is added.
**Access and restore**
- A revision restore leaves every photo entry unchanged and deletes no stored file.
**Evidence to record**
- A photo's preview is shown within 10 seconds of its upload completing, recorded as a development measurement.
- The fixture script from story 2.11 also generates survey notes and photos, in numbers it declares.

Notes: Left to later stories: photo capture on phones over poor connections, experiment R4 (story 5.12).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R17, R29
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.17: Survey photos kept with their originals"
