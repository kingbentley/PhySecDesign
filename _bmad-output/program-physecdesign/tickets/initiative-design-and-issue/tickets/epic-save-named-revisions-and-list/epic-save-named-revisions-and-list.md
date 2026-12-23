---
tracker_id: "SCRUM-30"
type: epic
title: "Story 4.1: Save named revisions and list them in the Records timeline"
parent: "initiative-design-and-issue"
covers: ["R1", "R6", "R12", "R15", "R20"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.1: Save named revisions and list them in the Records timeline

## Description

As a designer, I want to save the design as a named revision that never changes afterwards, so that I can try alternatives without losing a version I may need again.

## Outcome

I can try alternatives without losing a version I may need again.

## Source criteria

As a designer, I want to save the design as a named revision that never changes afterwards, so that I can try alternatives without losing a version I may need again.

Covers: FR-1 (deletion guard for floors held in revisions), FR-22 (saving, prototype revisions), FR-34 (snapshots), FR-60 (historical references), NFR-1, AD-8. Screens: S-20.

**Core behaviour**
- An Editor saves a named revision of the active scope.
- The revision records its name, an identifier given by the server, its scope, the account that saved it and the time.
- Each named revision is listed as an entry on the Records timeline, which takes the place of the prototype's Revisions dialog.
- A revision opens read-only from the timeline.
- The snapshot is taken at one saved version of the project. Another person's edit that the server accepted after that version is not in it.
- After later edits to the working project, the revision's stored file has the same hash as when it was saved.
- Importing a version 1 or version 2 prototype project file that holds named revisions creates each as a named revision of the project's first scope, with its name and saved date, and each can be opened. (CC-04 · reading)
- After such an import the import review no longer lists named revisions as not imported.

**Refusals and edge cases**
- If any of the saving user's own edits is still Unsaved or in Conflict, the save is refused and those items are listed. Once none remain, the revision can be saved. (CC-02 · reading)
- A revision is listed only when its snapshot file is stored and its hash has been verified.
- A failed snapshot write shows as Failed with Retry and lists no revision.
- Saving a second revision with a name already used in the scope is refused with the reason. (CC-03 · decision)
- Deleting a floor that any saved revision contains is refused, and the refusal lists those revisions.
- A floor deletion sent from a page loaded before a revision containing that floor was saved is refused in the same way, and the floor is unchanged.

**Limits and values**
- Identifiers read "Rev A", "Rev B" and so on, in the order revisions are saved within the scope, and are never reused. (CC-01 · value)

Notes: Left to later stories: compare and restore (story 4.2); the timeline's other entries, each added by the story that creates the record; revisions of a later scope (story 6.15); revision content in portable backups (story 8.10).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R1, R6, R12, R15, R20
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.1: Save named revisions and list them in the Records timeline"
