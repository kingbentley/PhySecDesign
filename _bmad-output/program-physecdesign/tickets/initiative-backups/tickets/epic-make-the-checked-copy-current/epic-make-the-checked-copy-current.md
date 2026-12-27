---
tracker_id: "SCRUM-68"
type: epic
title: "Story 8.5: Make the checked copy current"
parent: "initiative-backups"
covers: ["R1", "R5", "R6", "R7"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.5: Make the checked copy current

## Description

As an administrator, I want to switch to the restored copy only by a deliberate action after every check has passed, so that the working project is replaced knowingly and can be got back.

## Outcome

The working project is replaced knowingly and can be got back.

## Source criteria

As an administrator, I want to switch to the restored copy only by a deliberate action after every check has passed, so that the working project is replaced knowingly and can be got back.

Covers: FR-34, FR-70 (Backups), FR-71, NFR-1, AD-13. Screens: S-34, S-02, S-20.

**Core behaviour**
- "Make this copy current" is offered once every check of story 8.4 has passed.
- Before confirmation it states that this project's reviewer links are cancelled and must be issued again, and that nobody is signed out.
- When the administrator confirms, writes to the working project stop, and they stay stopped through the switch, so that no save falls between the backup and the switch.
- With writes stopped, a backup of the working project is taken and kept as "before restore". (CF-07 · reading)
- After the switch members open the restored project in place of the earlier one.
- After the switch every reviewer link of that project is refused.
- The switch ends no session.
- The switch changes no other project.
- The restored project shows its recovery point and the possible loss window on the Overview and Records.
- The restored project shows no revision, decision or issued designation made after its recovery point.
- The switch appears in the activity log.
- The switch is an entry in the project's Records timeline of story 4.1, naming the recovery point.

**Refusals and edge cases**
- "Make this copy current" is not offered for a copy with a failed check or an interrupted restore.
- If the "before restore" backup fails or the administrator cancels the switch, the switch does not happen, the working project is unchanged and writes to it resume.
- A save sent from a page that was open before the switch is refused and changes nothing in the restored project. (CF-08 · reading)
- That save stays visible on its page as "not saved: project was restored" and is not retried. (CF-08 · reading)

**Limits and values**
- The most recent "before restore" backup of each project is kept in addition to the seven daily generations. (CF-07 · reading)
- A later restore of the same project replaces it. (CF-07 · reading)
- An administrator can discard it. (CF-07 · reading)

**Access and restore**
- Only an administrator can make a copy current; a standard user's request is refused by the server.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R5, R6, R7
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.5: Make the checked copy current"
