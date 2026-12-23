---
tracker_id: "SCRUM-181"
type: epic
title: "Story 4.17: Design package: volumes, upload and verification"
parent: "initiative-design-and-issue"
covers: ["R11", "R12", "R22"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 4.17: Design package: volumes, upload and verification

## Description

As a designer, I want a large package split into volumes and uploaded reliably, so that a big property still produces one complete, checked edition.

## Outcome

A big property still produces one complete, checked edition.

## Source criteria

As a designer, I want a large package split into volumes and uploaded reliably, so that a big property still produces one complete, checked edition.

Covers: FR-33 (volumes, limits), FR-34 (failed generation visible and retryable), NFR-6, AD-4, AD-11, experiments R1 and R6. Screens: S-37.

**Core behaviour**
- All volumes of an edition come from the one revision.
- A volume is split at the page or size limit below, whichever comes first, and volumes are numbered.
- The manifest lists every volume and its hash.
- Each volume uploads in equal parts with progress and time remaining.
- Each volume is released from memory before the next is generated.
- The screen says the tab must stay open.
- The server checks each completed file's size and hash against the declared values.
- The edition is listed, in Packages and in the Records timeline, only when every volume and the manifest are stored and verified. Its cover no longer reads "Not retained".

**Refusals and edge cases**
- A size or hash mismatch shows Failed with Retry.
- A failed edition shows as Failed, is not listed as an edition, and can be retried.
- After a dropped connection the upload resumes from the last accepted part.
- When the volumes generated so far reach the edition limit, generation stops, the edition shows Failed with the reason, and the volumes already stored are discarded. (CC-32 · reading)
- That failure offers a smaller floor selection or fewer optional contents. Nothing is left out silently to fit.
- If the tab is closed during generation or upload, no edition is listed, generation can be started again, and the parts already stored are discarded as an unfinished upload under story 2.9.
- If the person's role changes to Viewer or their membership is removed during upload, the next part is refused, the stored parts are discarded and no edition is listed.
- If the session ends between parts, the stored parts are kept, and after the same account signs in again in the open tab the upload resumes from the last accepted part. (CC-33 · reading)

**Limits and values**
- A volume is at most 250 pages and 100 MiB.
- An edition is at most 1 GiB across its volumes and manifest.
- An upload in progress counts as use of the session, so an edition that takes longer than the 24-hour idle period is not cut off by it.

**Evidence to record**
- Generation time and upload time are reported separately.
- On the acceptance-size project from story 2.11, generating a complete edition takes no more than 5 minutes, not counting upload. (CC-34 · reading)

Notes: Experiments R1 and R6 were run early and their results are in the architecture. The 5-minute timing here is a development measurement; the acceptance run is story 10.4. Left to later stories: counting editions toward project storage usage, and abandoned parts not counting (story 8.14).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-design-and-issue/initiative-design-and-issue.md, section Requirements, R11, R12, R22
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 4.17: Design package: volumes, upload and verification"
