---
tracker_id: "SCRUM-41"
type: epic
title: "Story 4.2: Compare revisions and restore one into the working design"
parent: "initiative-design-and-issue"
covers: ["R6"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.2: Compare revisions and restore one into the working design

## Description

As a designer, I want to compare two revisions and restore an earlier one, so that I can see what changed and go back without losing the record of what happened since.

## Outcome

I can see what changed and go back without losing the record of what happened since.

## Source criteria

As a designer, I want to compare two revisions and restore an earlier one, so that I can see what changed and go back without losing the record of what happened since.

Covers: FR-22 (compare, restore), AD-7. Screens: S-20, S-21.

**Core behaviour**
- Two revisions can be compared side by side at one scale.
- The comparison lists the devices and settings that were added, removed or changed.
- A revision imported from a prototype file can be compared like any other.
- Before a restore is confirmed, a dialog states what will change (design content) and what will not (everything else in the project), and lists each item the restore will leave as it is, with the reason.
- A restore replaces the working design content with the content held in the snapshot: proposed devices and their planned positions, proposed routes, zones, obstructions and analysis settings return to the revision's values.
- A restore leaves unchanged the recorded attributes of every device whose lifecycle is Existing, and every survey note and photo.
- A draft device deleted since the revision returns with its original identifier.
- A restore deletes no revision. Revisions saved after the restored one stay in the timeline with unchanged hashes.
- The person who restored can undo the restore in the same session. (CC-05 · reading)

**Refusals and edge cases**
- A restore is one versioned operation. A save that another person based on the state before the restore is returned to them as a conflict, with their value kept on their page.
- The undo is refused with an explanation if any restored item has been changed since.
- Restore is not offered for a revision imported from a prototype file. (CC-06 · decision)

**Access and restore**
- A restore changes no installation record: accounts, sessions, invitations, project members, settings and the activity log's earlier entries are the same before and after.

Notes: This story sets the principle that a restore replaces design content only; each later story that adds a kind of record says what a restore does to it. Left to later stories: a camera moved in the field after the revision (story 5.6) or removed after it (story 6.11); the test that an earlier scope's revision cannot be restored (story 6.15).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R6
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.2: Compare revisions and restore one into the working design"
