---
tracker_id: "SCRUM-35"
type: epic
title: "Story 8.2: Backup area, kept generations and rotation"
parent: "initiative-backups"
covers: ["R1"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.2: Backup area, kept generations and rotation

## Description

As an administrator, I want backups kept apart from live data and seven successful daily backups retained, so that losing the live store or one bad backup does not lose the project.

## Outcome

Losing the live store or one bad backup does not lose the project.

## Source criteria

As an administrator, I want backups kept apart from live data and seven successful daily backups retained, so that losing the live store or one bad backup does not lose the project.

Covers: FR-34, AD-13.

**Core behaviour**
- On Cloudflare the backup area is a second storage bucket, separate from the live bucket and created by the Cloudflare deployment.
- Self-hosted, backups are written to the backup folder set in the Compose file (story 2.25), and to nowhere else.
- Rotation removes a file from the backup area only when no kept generation lists it.
- Rotation removes nothing from a live project or from the activity log.

**Refusals and edge cases**
- A Cloudflare deployment without the second bucket fails with a message naming the missing bucket. (CF-02 · reading)
- When the backup area is full or cannot be written, the backup ends as Failed with that reason.
- While the backup area is full, live saves are still acknowledged.
- A failed backup damages and removes no earlier generation, and does not count as one of the seven.

**Limits and values**
- Seven successful daily generations are kept for each project and for the installation's data.
- The backup marked "before an update" of the last successful update is kept until the next successful update, and the one of an attempt under way is kept until that attempt ends; neither is removed by daily rotation. (CF-03 · reading)

**Access and restore**
- A revision restore changes no backup generation.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.2: Backup area, kept generations and rotation"
