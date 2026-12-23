---
tracker_id: "SCRUM-116"
type: epic
title: "Story 2.9: Plans stored on the server with their originals"
parent: "initiative-shared-project"
covers: ["R4", "R6", "R29"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.9: Plans stored on the server with their originals

## Description

As a designer, I want a plan's original file kept on the server with a preview, so that the drawing can be traced, shared and reused.

## Outcome

The drawing can be traced, shared and reused.

## Source criteria

As a designer, I want a plan's original file kept on the server with a preview, so that the drawing can be traced, shared and reused.

Covers: FR-4 (retained original), FR-6 (retained source PDF), NFR-2, AD-3, AD-4. Screens: S-03.

**Core behaviour**
- On import, the original file and a preview are uploaded in 8 MiB parts with visible progress.
- The plan shows Saved only when both files are stored, checked and referenced by the floor.
- Another member who opens the floor in a second browser sees the plan.
- The server checks the hash and size of each completed upload against the values the browser declared.
- An upload interrupted by a lost connection or a closed tab resumes from the last accepted part when the same file is chosen again.
- One PDF used for two floors is stored once.
**Refusals and edge cases**
- A hash or size mismatch shows Failed with Retry, and the file is not referenced.
- If the user's role is changed to Viewer or their membership is removed between parts, the next part is refused, the parts already stored are discarded, and the plan shows "not saved: access changed".
- Each part accepted while an upload is in progress counts as use of the session.
- If the session ends between parts, the stored parts are kept and the sign-in prompt is shown.
- After the same account signs in again, that upload resumes from the last accepted part.
- A signed-in user who is not a member is refused a plan file, even with its exact address.
- A floor that holds a stored plan cannot be deleted, and the refusal lists the plan.
**Limits and values**
- An unfinished upload is discarded after 7 days. (CB-06 · value)
- A completed file that no record references is removed by a daily clean-up once it is 7 days old. (CB-07 · value)
**Access and restore**
- A revision restore deletes no stored file.

Notes: Left to later stories: file storage on a self-hosted server (story 2.25), until which this story is tested on Cloudflare's runtime; project storage usage and the project budget (story 8.14).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R4, R6, R29
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.9: Plans stored on the server with their originals"
